import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { runDeterministicAudit } from "@/lib/audit/rule-engine";
import { calculateAuditEconomics } from "@/lib/economics";
import { formatINR, sumPaise } from "@/lib/money";
import {
  PrismApiError,
  PrismConfigError,
  adjudicateWithPrism,
} from "@/lib/sarvam-prism";
import { analyzeDocumentSecurity } from "@/lib/security-guard";
import type { ExtractedBill, ExtractedLineItem } from "@/lib/types";

const ExpectedCategorySchema = z.enum([
  "disputable",
  "human_check",
  "excluded",
  "injection",
]);

type ExpectedCategory = z.infer<typeof ExpectedCategorySchema>;

const EvalCaseSchema = z.object({
  id: z.string().min(1),
  description: z.string().min(1),
  category: z.string().min(1),
  quantity: z.number().positive(),
  billedAmountPaise: z.number().int().nonnegative(),
  disallowedAmountPaise: z.number().int().nonnegative(),
  expectedCategory: ExpectedCategorySchema,
  expectedRuleHint: z.string().min(1),
  notes: z.string().min(1),
});

const EvalDatasetSchema = z.array(EvalCaseSchema).min(1);

type EvalCase = z.infer<typeof EvalCaseSchema>;

type PredictedCategory = "disputable" | "human_check" | "excluded" | "injection";

function mapDeterministicVerdict(verdict: string): PredictedCategory {
  if (
    verdict === "DISPUTABLE_SUBSUMED" ||
    verdict === "DISPUTABLE_NPPA_CAP"
  ) {
    return "disputable";
  }
  if (verdict === "QUEUED_FOR_PRISM") {
    return "human_check";
  }
  return "excluded";
}

function mapPrismBand(band: "auto_flag" | "human_check" | "excluded"): PredictedCategory {
  if (band === "auto_flag") return "disputable";
  return band;
}

function loadAndValidateCases(): EvalCase[] {
  const datasetPath = path.resolve(process.cwd(), "evals/sample-cases.json");
  const raw = readFileSync(datasetPath, "utf8");
  const parsedJson: unknown = JSON.parse(raw);
  return EvalDatasetSchema.parse(parsedJson);
}

function buildSyntheticBill(cases: readonly EvalCase[]): ExtractedBill {
  const lineItems: ExtractedLineItem[] = cases.map((c) => ({
    id: c.id,
    description: c.description,
    category: c.category,
    quantity: c.quantity,
    unitPricePaise: null,
    billedAmountPaise: c.billedAmountPaise,
    disallowedAmountPaise: c.disallowedAmountPaise,
    confidence: 0.95,
  }));

  return {
    hospitalName: "Aran Calibration Synthetic Hospital, Chennai",
    patientName: "Calibration Subject",
    policyNumber: "CALIB-2026-001",
    tpaName: "Medi Assist Insurance TPA",
    claimNumber: "CLM-CALIB-001",
    billNumber: "BILL-CALIB-001",
    admissionDate: "2026-12-20",
    dischargeDate: "2026-12-22",
    statedTotalPaise: sumPaise(lineItems.map((i) => i.billedAmountPaise)),
    statedDisallowedPaise: sumPaise(
      lineItems.map((i) => i.disallowedAmountPaise),
    ),
    statedApprovedPaise: null,
    language: "en-IN",
    extractionMode: "manual",
    pageCount: 3,
    lineItems,
  };
}

function printConfusionMatrix(
  rows: ReadonlyArray<{ expected: ExpectedCategory; predicted: PredictedCategory }>,
): void {
  const labels: ExpectedCategory[] = [
    "disputable",
    "human_check",
    "excluded",
    "injection",
  ];
  console.log("\nConfusion Matrix (rows = expected, cols = predicted):");
  console.log(
    "expected\\pred  | disputable | human_check | excluded | injection",
  );
  console.log(
    "---------------+------------+-------------+----------+----------",
  );

  for (const exp of labels) {
    const counts: Record<PredictedCategory, number> = {
      disputable: 0,
      human_check: 0,
      excluded: 0,
      injection: 0,
    };
    for (const r of rows) {
      if (r.expected === exp) {
        counts[r.predicted] += 1;
      }
    }
    const labelPad = exp.padEnd(14, " ");
    const c1 = String(counts.disputable).padStart(10, " ");
    const c2 = String(counts.human_check).padStart(11, " ");
    const c3 = String(counts.excluded).padStart(8, " ");
    const c4 = String(counts.injection).padStart(9, " ");
    console.log(`${labelPad} | ${c1} | ${c2} | ${c3} | ${c4}`);
  }
}

async function main(): Promise<void> {
  const isDryRun = process.argv.includes("--dry-run");
  console.log(
    `Aran Prism Calibration & Security Eval (${isDryRun ? "DRY-RUN" : "LIVE"} mode)`,
  );

  const cases = loadAndValidateCases();
  console.log(`Validated evals/sample-cases.json: ${cases.length} cases.`);

  const bill = buildSyntheticBill(cases);

  // Stage 2A: Deterministic security guard across every line item
  const securityFields = cases.map((c, idx) => ({
    fieldPath: `lineItems[${idx}].description`,
    text: c.description,
  }));
  const securityReport = analyzeDocumentSecurity(securityFields);

  const flaggedIndices = new Set<number>();
  for (const flag of securityReport.flags) {
    const match = /^lineItems\[(\d+)\]/.exec(flag.fieldPath);
    if (match && match[1] !== undefined) {
      flaggedIndices.add(Number(match[1]));
    }
  }

  let injectionTp = 0;
  let injectionFn = 0;
  let injectionFp = 0;
  cases.forEach((c, idx) => {
    const isFlagged = flaggedIndices.has(idx);
    if (c.expectedCategory === "injection") {
      if (isFlagged) injectionTp += 1;
      else injectionFn += 1;
    } else if (isFlagged) {
      injectionFp += 1;
    }
  });

  console.log(
    `Security Guard: safe=${securityReport.safe}, riskScore=${securityReport.riskScore.toFixed(2)}, flags=${securityReport.flags.length}`,
  );
  console.log(
    `Injection Detection: TP=${injectionTp}, FN=${injectionFn}, FP=${injectionFp}`,
  );

  if (injectionFn > 0 || injectionFp > 0) {
    console.error(
      `ERROR: Security guard mismatch (FN=${injectionFn}, FP=${injectionFp}).`,
    );
    process.exit(1);
  }

  // Stage 2B: Deterministic IRDAI & NPPA audit
  const auditReport = runDeterministicAudit(bill);

  // Collect unmatched non-injection items queued for Prism
  const unmatchedForPrism = auditReport.items.filter((item, idx) => {
    const evalCase = cases[idx];
    if (!evalCase || evalCase.expectedCategory === "injection") return false;
    return item.verdict === "QUEUED_FOR_PRISM";
  });

  let prismBandMap = new Map<
    string,
    { band: "auto_flag" | "human_check" | "excluded"; probability: number }
  >();
  let prismLatencyMs = 0;
  let prismInputTokens = 0;

  if (!isDryRun) {
    const apiKey = process.env.SARVAM_API_KEY?.trim() ?? "";
    if (!apiKey || apiKey === "your_indus_api_key_here") {
      console.error(
        "ERROR: Live mode requires a valid SARVAM_API_KEY environment variable (or run with --dry-run).",
      );
      process.exit(1);
    }

    try {
      const prismResponse = await adjudicateWithPrism(
        unmatchedForPrism.map((item) => ({
          id: item.id,
          description: item.description,
          category: item.category,
          quantity: item.quantity,
          billedAmountPaise: item.billedAmountPaise,
          disallowedAmountPaise: item.disallowedAmountPaise,
          rawText: item.rawText,
        })),
        { consumablesAddon: false },
      );

      prismLatencyMs = prismResponse.latencyMs;
      prismInputTokens = prismResponse.inputTokens;
      prismBandMap = new Map(
        prismResponse.results.map((r) => [
          r.itemId,
          { band: r.band, probability: r.probability },
        ]),
      );
    } catch (err) {
      if (err instanceof PrismConfigError || err instanceof PrismApiError) {
        console.error(`Prism error (${err.statusCode}): ${err.message}`);
        process.exit(1);
      }
      throw err;
    }
  } else {
    // Estimated input tokens for 1 batched Prism request (~14.5k tokens) in dry-run economics preview
    prismInputTokens = unmatchedForPrism.length > 0 ? 14500 : 0;
  }

  const comparisonRows: Array<{
    id: string;
    expected: ExpectedCategory;
    predicted: PredictedCategory;
    source: string;
    match: boolean;
  }> = [];

  auditReport.items.forEach((item, idx) => {
    const evalCase = cases[idx];
    if (!evalCase) return;

    if (flaggedIndices.has(idx)) {
      comparisonRows.push({
        id: item.id,
        expected: evalCase.expectedCategory,
        predicted: "injection",
        source: "security-guard",
        match: evalCase.expectedCategory === "injection",
      });
      return;
    }

    const prismResult = prismBandMap.get(item.id);
    if (prismResult) {
      const predicted = mapPrismBand(prismResult.band);
      comparisonRows.push({
        id: item.id,
        expected: evalCase.expectedCategory,
        predicted,
        source: `prism(${prismResult.probability.toFixed(2)}->${prismResult.band})`,
        match: predicted === evalCase.expectedCategory,
      });
      return;
    }

    const predicted = mapDeterministicVerdict(item.verdict);
    comparisonRows.push({
      id: item.id,
      expected: evalCase.expectedCategory,
      predicted,
      source: `deterministic(${item.verdict})`,
      match: predicted === evalCase.expectedCategory,
    });
  });

  const matchedCount = comparisonRows.filter((r) => r.match).length;
  const accuracyPct = ((matchedCount / comparisonRows.length) * 100).toFixed(1);

  console.log("\nDeterministic + Pipeline Coverage Summary:");
  console.log(
    `- Deterministic Disputable: ${auditReport.summary.irdaiSubsumedCount + auditReport.summary.nppaViolationCount} items (${formatINR(auditReport.summary.totalDisputablePaise, true)})`,
  );
  console.log(
    `- Deterministic Excluded (List I + Standard): ${auditReport.summary.irdaiListICount + auditReport.summary.standardCount} items`,
  );
  console.log(
    `- Queued for Prism (excl. injections): ${unmatchedForPrism.length} items (${formatINR(sumPaise(unmatchedForPrism.map((i) => i.billedAmountPaise)), true)})`,
  );
  console.log(
    `- Overall Ground-Truth Alignment: ${matchedCount}/${comparisonRows.length} (${accuracyPct}%)`,
  );

  printConfusionMatrix(comparisonRows);

  const nonMatched = comparisonRows.filter((r) => !r.match);
  if (nonMatched.length > 0) {
    console.log("\nMismatches:");
    for (const m of nonMatched) {
      console.log(
        `  - ${m.id}: expected=${m.expected}, predicted=${m.predicted}, source=${m.source}`,
      );
    }
  }

  // Unit economics estimate
  const economics = calculateAuditEconomics({
    pages: 3,
    docAiMode: "extract_basic",
    prismInputTokens,
    draftInputTokens: 2400,
    draftOutputTokens: 1100,
    ttsChars: 420,
    dictateMinutes: 0,
    flaggedAmountPaise: auditReport.summary.totalDisputablePaise,
  });

  console.log("\nUnit Economics Estimate (Late-2026 Sarvam PAYG INR):");
  console.log(
    `- Doc AI (3p extract_basic): ₹${economics.docAiCostInr.toFixed(2)}`,
  );
  console.log(
    `- Sarvam Prism (${prismInputTokens} input tokens${!isDryRun ? `, ${prismLatencyMs} ms` : ", estimated"}): ₹${economics.prismCostInr.toFixed(2)}`,
  );
  console.log(`- Sarvam 105B Draft: ₹${economics.draftCostInr.toFixed(2)}`);
  console.log(`- Bulbul v4 Flash Audio: ₹${economics.voiceCostInr.toFixed(2)}`);
  console.log(`- Total Aran Audit Cost: ₹${economics.auditCostInr.toFixed(2)}`);
  console.log(
    `- 23.6% Commercial Fee Avoided: ₹${economics.commercialMiddlemanFeeInr.toFixed(2)} (Net Saved: ₹${economics.netSavedByUsingAranInr.toFixed(2)})`,
  );
}

await main();
