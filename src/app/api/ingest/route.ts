import { NextRequest, NextResponse } from "next/server";
import {
  AUDIT_ENGINE_VERSION,
  RECOVERY_PLATFORM_FEE_BPS,
  runDeterministicAudit,
} from "@/lib/audit/rule-engine";
import { computeRatePaise, formatINR, sumPaise } from "@/lib/money";
import {
  type EnrichedAuditedLineItem,
  type Phase2AuditSummaryTotals,
  type PrismBand,
  runPhase2AuditPipeline,
} from "@/lib/sarvam-prism";
import {
  analyzeDocumentSecurity,
  type SecurityFlag,
  type SecurityInputField,
} from "@/lib/security-guard";
import {
  ALLOWED_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  SarvamApiError,
  SarvamConfigError,
  fetchJobResults,
  isSarvamConfigured,
  mapExtractResultsToBill,
  pollJobUntilComplete,
  submitExtractJob,
  type DocAiExtractResultsResponse,
} from "@/lib/server/sarvam-doc-ai";
import {
  type AuditReport,
  type AuditedLineItem,
  type ExtractedBill,
  type IrdaiListType,
  SupportedLanguageSchema,
} from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

const ALLOWED_EXTENSIONS = /\.(pdf|png|jpe?g|tiff?)$/i;

export interface IngestRawPreviewExcerpt {
  id: string;
  pageNum: number;
  description: string;
  amountInr: string;
}

export interface IngestRawPreview {
  hospitalName: string;
  billNumber: string | null;
  tpaName: string | null;
  excerpts: IngestRawPreviewExcerpt[];
}

export type IngestAuditedLineItem = Omit<
  EnrichedAuditedLineItem,
  "prismConfidence"
> & {
  prismConfidence: number | null;
};

function parseBooleanFormField(value: FormDataEntryValue | null): boolean {
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "true" || normalized === "1" || normalized === "on";
}

function parseRunPrismField(value: FormDataEntryValue | null): {
  shouldRun: boolean;
  explicitlySkipped: boolean;
} {
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "false" || normalized === "0" || normalized === "off") {
      return { shouldRun: false, explicitlySkipped: true };
    }
  }
  return {
    shouldRun: isSarvamConfigured(),
    explicitlySkipped: false,
  };
}

function formatIrdaiListLabel(listType: IrdaiListType): string {
  switch (listType) {
    case "LIST_I":
      return "IRDAI List I";
    case "LIST_II":
      return "IRDAI List II";
    case "LIST_III":
      return "IRDAI List III";
    case "LIST_IV":
      return "IRDAI List IV";
    case "NPPA_CAP":
      return "NPPA Cap";
  }
}

function toBboxPct(
  source: AuditedLineItem["source"],
): IngestAuditedLineItem["bbox"] | undefined {
  const b = source?.bboxNorm;
  if (!source || !b) return undefined;
  return {
    pageNum: source.pageNum,
    x: Number((b[0] * 100).toFixed(2)),
    y: Number((b[1] * 100).toFixed(2)),
    width: Number(((b[2] - b[0]) * 100).toFixed(2)),
    height: Number(((b[3] - b[1]) * 100).toFixed(2)),
  };
}

function buildRawPreview(bill: ExtractedBill): IngestRawPreview {
  return {
    hospitalName: bill.hospitalName,
    billNumber: bill.billNumber,
    tpaName: bill.tpaName,
    excerpts: bill.lineItems.map((item) => ({
      id: item.id,
      pageNum: item.source?.pageNum ?? 1,
      description: item.description,
      amountInr: formatINR(item.billedAmountPaise),
    })),
  };
}

function mapDeterministicFallback(params: {
  bill: ExtractedBill;
  deterministicReport: AuditReport;
  securityAnalysis: {
    safe: boolean;
    riskScore: number;
    flags: SecurityFlag[];
  };
  consumablesAddon: boolean;
  prismWarning: string;
}): {
  items: IngestAuditedLineItem[];
  audit: Omit<AuditReport, "items"> &
    Phase2AuditSummaryTotals & { items: IngestAuditedLineItem[] };
  security: {
    safe: boolean;
    riskScore: number;
    flags: SecurityFlag[];
    prismRiskScore: null;
  };
  telemetry: {
    prismLatencyMs: number;
    prismInputTokens: number;
    batchedItems: number;
    prismWarning: string;
  };
} {
  const {
    bill,
    deterministicReport,
    securityAnalysis,
    consumablesAddon,
    prismWarning,
  } = params;

  const items: IngestAuditedLineItem[] = deterministicReport.items.map(
    (item): IngestAuditedLineItem => {
      const bbox = toBboxPct(item.source);
      const primaryMatch = item.ruleMatches[0];

      if (item.verdict === "DISPUTABLE_NPPA_CAP") {
        return {
          ...item,
          prismBand: "auto_flag" satisfies PrismBand,
          prismConfidence: 1,
          matchedRule: "NPPA Cap",
          citation: primaryMatch?.citation ?? "NPPA Ceiling Order (DPCO 2013)",
          explanation: primaryMatch?.explanation ?? "",
          bbox,
        };
      }

      if (item.verdict === "DISPUTABLE_SUBSUMED") {
        return {
          ...item,
          prismBand: "auto_flag",
          prismConfidence: 1,
          matchedRule: primaryMatch
            ? formatIrdaiListLabel(primaryMatch.listType)
            : "IRDAI List II-IV",
          citation:
            primaryMatch?.citation ?? "IRDAI/HLT/REG/CIR/176/09/2019",
          explanation: primaryMatch?.explanation ?? "",
          bbox,
        };
      }

      if (item.verdict === "NON_PAYABLE_LIST_I") {
        if (consumablesAddon && item.disallowedAmountPaise > 0) {
          return {
            ...item,
            verdict: "DISPUTABLE_SUBSUMED",
            disputablePaise: item.disallowedAmountPaise,
            prismBand: "auto_flag",
            prismConfidence: 1,
            matchedRule: "IRDAI List I (Add-on)",
            citation:
              primaryMatch?.citation ??
              "IRDAI/HLT/REG/CIR/176/09/2019, List I + Consumables Add-on",
            explanation: `${primaryMatch?.explanation ?? ""} Consumables Add-on rider is active, making this TPA disallowance disputable.`,
            bbox,
          };
        }
        return {
          ...item,
          prismBand: "excluded",
          prismConfidence: 1,
          matchedRule: "IRDAI List I",
          citation:
            primaryMatch?.citation ?? "IRDAI/HLT/REG/CIR/176/09/2019, List I",
          explanation: primaryMatch?.explanation ?? "",
          bbox,
        };
      }

      if (item.verdict === "QUEUED_FOR_PRISM") {
        const candidateDisputablePaise =
          item.disallowedAmountPaise > 0
            ? item.disallowedAmountPaise
            : item.billedAmountPaise;
        return {
          ...item,
          verdict: "QUEUED_FOR_PRISM",
          disputablePaise: candidateDisputablePaise,
          prismBand: "human_check",
          prismConfidence: null,
          matchedRule: "Pending Human Check",
          citation: "IRDAI/HLT/REG/CIR/176/09/2019 (1-Tap Check Needed)",
          explanation:
            "Queued for 1-tap human confirmation under deterministic fallback; confirm whether this charge is subsumed or covered before generating dispute packets.",
          bbox,
        };
      }

      return {
        ...item,
        prismBand: "excluded",
        prismConfidence: 1,
        matchedRule: "Standard Payable",
        citation: "Standard Clinical Charge",
        explanation:
          "Payable clinical or room charge; no IRDAI unbundling or NPPA ceiling violation detected.",
        bbox,
      };
    },
  );

  // Exact integer-paise totals
  const totalBilledPaise = sumPaise(items.map((i) => i.billedAmountPaise));
  const autoFlaggedItems = items.filter((i) => i.prismBand === "auto_flag");
  const humanCheckItems = items.filter((i) => i.prismBand === "human_check");
  const excludedItems = items.filter((i) => i.prismBand === "excluded");

  const autoFlaggedPaise = sumPaise(
    autoFlaggedItems.map((i) => i.disputablePaise),
  );
  const humanCheckPaise = sumPaise(
    humanCheckItems.map((i) => i.disputablePaise),
  );
  const excludedPaise = sumPaise(
    excludedItems.map((i) => i.billedAmountPaise),
  );
  const totalDisputablePaise = autoFlaggedPaise;
  const totalDisallowedPaise = sumPaise(
    items.map((i) => i.disallowedAmountPaise),
  );

  const nppaItems = items.filter((i) => i.verdict === "DISPUTABLE_NPPA_CAP");
  const subsumedItems = items.filter(
    (i) => i.verdict === "DISPUTABLE_SUBSUMED",
  );
  const listIItems = items.filter((i) => i.verdict === "NON_PAYABLE_LIST_I");
  const standardItems = items.filter((i) => i.verdict === "STANDARD_PAYABLE");

  const updatedSummary = {
    ...deterministicReport.summary,
    computedTotalPaise: totalBilledPaise,
    totalReconciliationDeltaPaise:
      bill.statedTotalPaise !== null
        ? bill.statedTotalPaise - totalBilledPaise
        : null,
    totalDisallowedPaise,
    totalDisputablePaise,
    irdaiSubsumedCount: subsumedItems.length,
    irdaiSubsumedPaise: sumPaise(subsumedItems.map((i) => i.disputablePaise)),
    irdaiListICount: listIItems.length,
    irdaiListIPaise: sumPaise(listIItems.map((i) => i.billedAmountPaise)),
    nppaViolationCount: nppaItems.length,
    nppaExcessPaise: sumPaise(nppaItems.map((i) => i.disputablePaise)),
    queuedForPrismCount: humanCheckItems.length,
    queuedForPrismPaise: humanCheckPaise,
    standardCount: standardItems.length,
    standardPaise: sumPaise(standardItems.map((i) => i.billedAmountPaise)),
    recoveryPlatformFeeAvoidedPaise: computeRatePaise(
      totalDisputablePaise,
      RECOVERY_PLATFORM_FEE_BPS,
    ),
  };

  return {
    items,
    audit: {
      ...deterministicReport,
      engineVersion: `${AUDIT_ENGINE_VERSION}+deterministic-fallback`,
      summary: updatedSummary,
      items,
      totalBilledPaise,
      totalDisputablePaise,
      autoFlaggedPaise,
      humanCheckPaise,
      excludedPaise,
      totalBilledInr: formatINR(totalBilledPaise),
      flaggedDisputableInr: formatINR(totalDisputablePaise),
      humanCheckInr: formatINR(humanCheckPaise),
      excludedInr: formatINR(excludedPaise),
      consumablesAddon,
    },
    security: {
      safe: securityAnalysis.safe,
      riskScore: securityAnalysis.riskScore,
      flags: securityAnalysis.flags,
      prismRiskScore: null,
    },
    telemetry: {
      prismLatencyMs: 0,
      prismInputTokens: 0,
      batchedItems: 0,
      prismWarning,
    },
  };
}

export async function POST(req: NextRequest) {
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Request body must be multipart/form-data." },
      { status: 400 },
    );
  }

  try {
    const file = formData.get("file");

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "Upload a non-empty PDF, PNG, JPEG, or TIFF bill file." },
        { status: 400 },
      );
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "File exceeds the 25 MB upload limit." },
        { status: 413 },
      );
    }

    const hasAllowedMime = file.type
      ? ALLOWED_MIME_TYPES.has(file.type)
      : ALLOWED_EXTENSIONS.test(file.name || "");

    if (!hasAllowedMime) {
      return NextResponse.json(
        {
          error: `Unsupported file type "${file.type || file.name}". Upload PDF, PNG, JPEG, or TIFF.`,
        },
        { status: 415 },
      );
    }

    // Explicitly enforce non-empty BCP-47 language (default en-IN)
    // so Sarvam Document AI never silently falls back to Indic OCR mode.
    const rawLanguage = formData.get("language");
    const parsedLanguage = SupportedLanguageSchema.safeParse(
      typeof rawLanguage === "string" && rawLanguage.trim()
        ? rawLanguage.trim()
        : "en-IN",
    );

    if (!parsedLanguage.success) {
      return NextResponse.json(
        { error: "Invalid BCP-47 language code." },
        { status: 400 },
      );
    }

    const rawMode = formData.get("mode");
    if (
      typeof rawMode === "string" &&
      rawMode.trim() !== "" &&
      rawMode !== "basic" &&
      rawMode !== "advanced"
    ) {
      return NextResponse.json(
        { error: 'Invalid mode. Expected "basic" or "advanced".' },
        { status: 400 },
      );
    }
    const mode = rawMode === "advanced" ? "advanced" : "basic";
    const consumablesAddon = parseBooleanFormField(
      formData.get("consumablesAddon"),
    );
    const { shouldRun: runPrism, explicitlySkipped } = parseRunPrismField(
      formData.get("runPrism"),
    );

    const job = await submitExtractJob({
      file,
      language: parsedLanguage.data,
      mode,
    });

    const finalStatus = await pollJobUntilComplete(job.job_id);
    const results = await fetchJobResults<DocAiExtractResultsResponse>(
      job.job_id,
    );

    const bill = mapExtractResultsToBill(results, {
      filename: file.name || "hospital-bill.pdf",
      language: parsedLanguage.data,
    });

    // Always execute deterministic security guard + deterministic rule engine first
    const rawText = bill.rawDocumentText ?? "";
    const securityFields: SecurityInputField[] = [
      { fieldPath: "hospitalName", text: bill.hospitalName },
      ...(rawText ? [{ fieldPath: "rawText", text: rawText }] : []),
      ...bill.lineItems.map((item, idx) => ({
        fieldPath: `items[${idx}].description`,
        text: `${item.description} ${item.rawText ?? ""}`.trim(),
      })),
    ];
    const securityAnalysis = analyzeDocumentSecurity(securityFields);
    const deterministicReport = runDeterministicAudit({
      ...bill,
      rawDocumentText: rawText || bill.rawDocumentText,
    });

    const rawPreview = buildRawPreview(bill);
    const usage = results.usage ?? finalStatus.usage ?? null;

    if (runPrism) {
      try {
        const audited = await runPhase2AuditPipeline(bill, {
          consumablesAddon,
          rawText: bill.rawDocumentText,
        });

        return NextResponse.json({
          source: "live" as const,
          bill,
          items: audited.items,
          audit: audited.audit,
          security: {
            safe: audited.security.safe,
            riskScore: audited.security.riskScore,
            flags: audited.security.flags,
            prismRiskScore: audited.security.prismRiskScore,
          },
          telemetry: {
            ...audited.telemetry,
            prismWarning: null,
          },
          rawPreview,
          jobId: job.job_id,
          jobStatus: finalStatus.status,
          usage,
        });
      } catch (prismError) {
        const reason =
          prismError instanceof Error
            ? prismError.message
            : "Sarvam Prism adjudication failed unexpectedly.";
        const fallback = mapDeterministicFallback({
          bill,
          deterministicReport,
          securityAnalysis,
          consumablesAddon,
          prismWarning: `Sarvam Prism degraded (${reason}); returned deterministic IRDAI/NPPA audit with manual review queue.`,
        });

        return NextResponse.json({
          source: "live" as const,
          bill,
          items: fallback.items,
          audit: fallback.audit,
          security: fallback.security,
          telemetry: fallback.telemetry,
          rawPreview,
          jobId: job.job_id,
          jobStatus: finalStatus.status,
          usage,
        });
      }
    }

    const skipReason = explicitlySkipped
      ? "Sarvam Prism skipped (runPrism=false); returned deterministic IRDAI/NPPA audit with manual review queue."
      : "Sarvam Prism skipped because SARVAM_API_KEY is not configured; returned deterministic IRDAI/NPPA audit.";

    const fallback = mapDeterministicFallback({
      bill,
      deterministicReport,
      securityAnalysis,
      consumablesAddon,
      prismWarning: skipReason,
    });

    return NextResponse.json({
      source: "live" as const,
      bill,
      items: fallback.items,
      audit: fallback.audit,
      security: fallback.security,
      telemetry: fallback.telemetry,
      rawPreview,
      jobId: job.job_id,
      jobStatus: finalStatus.status,
      usage,
    });
  } catch (error) {
    if (error instanceof SarvamConfigError) {
      return NextResponse.json(
        { error: error.message, code: "SARVAM_NOT_CONFIGURED" },
        { status: 503 },
      );
    }
    if (error instanceof SarvamApiError) {
      return NextResponse.json(
        {
          error: error.message,
          code: "SARVAM_API_ERROR",
          detail: error.detail ?? null,
        },
        {
          status:
            error.statusCode >= 400 && error.statusCode < 600
              ? error.statusCode
              : 502,
        },
      );
    }
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unexpected server error during document ingestion.",
      },
      { status: 500 },
    );
  }
}
