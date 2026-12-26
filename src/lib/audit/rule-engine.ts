import irdaiPack from "@/data/rules/irdai-consumables.json";
import nppaPack from "@/data/rules/nppa-ceilings.json";
import rbiDarkPatternsPack from "@/data/rbi-dark-patterns.json";
import {
  addGstPaise,
  computeRatePaise,
  formatINR,
  multiplyQtyByUnitPaise,
  sumPaise,
} from "@/lib/money";
import { scanUntrustedDocumentText } from "@/lib/security/injection-fence";
import type {
  ArithmeticIssue,
  AuditReport,
  AuditRuleMatch,
  AuditSummaryMetrics,
  AuditedLineItem,
  ExtractedBill,
  ExtractedLineItem,
  InjectionFenceReport,
  IrdaiListType,
  LineVerdict,
} from "@/lib/types";

export const AUDIT_ENGINE_VERSION = "1.0.0-phase1";
export const LOW_CONFIDENCE_THRESHOLD = 0.8;
/** Commercial claim-recovery benchmark: 20% + 18% GST = 23.6% (2360 bps). */
export const RECOVERY_PLATFORM_FEE_BPS = 2360;

export interface IrdaiRuleItem {
  id: string;
  listType: Exclude<IrdaiListType, "NPPA_CAP">;
  canonicalName: string;
  keywords: string[];
  explanation: string;
  citation: string;
  conditionalNote?: string;
}

export interface NppaRuleItem {
  id: string;
  canonicalName: string;
  category: string;
  keywords: string[];
  ceilingExclGstPaise: number;
  gstRateBps: number;
  unitLabel: string;
  orderRef: string;
  legalBasis: string;
}

export type RulePackId = "irdai" | "rbi_preview";

export interface RbiDarkPatternRuleItem {
  id: string;
  patternType: string;
  canonicalName: string;
  keywords: string[];
  explanation: string;
  citation: string;
}

export interface RbiRuleMatch {
  ruleId: string;
  ruleSource: "RBI";
  patternType: string;
  canonicalName: string;
  matchedKeyword: string;
  citation: string;
  explanation: string;
  recoverablePaise: number;
}

export interface RbiAuditedLineItem extends ExtractedLineItem {
  normalizedDescription: string;
  verdict: LineVerdict;
  disputablePaise: number;
  ruleMatches: RbiRuleMatch[];
  arithmeticIssues: ArithmeticIssue[];
}

export interface RbiPreviewAuditReport {
  pack: "rbi_preview";
  effectiveDate: string;
  firstResortWarning: string;
  bill: Omit<ExtractedBill, "lineItems">;
  summary: AuditSummaryMetrics;
  items: RbiAuditedLineItem[];
  injectionFence: InjectionFenceReport;
  engineVersion: string;
  rulePackVersions: {
    irdai: string;
    nppa: string;
    rbiPreview: string;
  };
  auditedAtIso: string;
}

export type RulePackAuditResult = AuditReport | RbiPreviewAuditReport;

export const IRDAI_RULES: readonly IrdaiRuleItem[] = irdaiPack.items as IrdaiRuleItem[];
export const NPPA_RULES: readonly NppaRuleItem[] = nppaPack.items as NppaRuleItem[];
export const RBI_DARK_PATTERN_RULES: readonly RbiDarkPatternRuleItem[] =
  rbiDarkPatternsPack.items as RbiDarkPatternRuleItem[];
export const RBI_PACK_META = {
  version: rbiDarkPatternsPack.version,
  sourceTitle: rbiDarkPatternsPack.sourceTitle,
  effectiveDate: rbiDarkPatternsPack.effectiveDate,
  firstResortWarning: rbiDarkPatternsPack.firstResortWarning,
} as const;

/**
 * Produces a compact summary of IRDAI Annexure I (Lists I–IV) for Sarvam Prism
 * single-state batching so ambiguous/unmatched hospital line items are classified
 * against exact statutory categories.
 */
export function getCondensedIrdaiRulesForPrism(options: {
  consumablesAddon?: boolean;
} = {}): string {
  const consumablesAddon = Boolean(options.consumablesAddon);
  const byList = {
    LIST_II: IRDAI_RULES.filter((r) => r.listType === "LIST_II").map((r) => r.canonicalName),
    LIST_III: IRDAI_RULES.filter((r) => r.listType === "LIST_III").map((r) => r.canonicalName),
    LIST_IV: IRDAI_RULES.filter((r) => r.listType === "LIST_IV").map((r) => r.canonicalName),
    LIST_I: IRDAI_RULES.filter((r) => r.listType === "LIST_I").map((r) => r.canonicalName),
  };

  return [
    `IRDAI Circular ${irdaiPack.circularRef}:`,
    `DISPUTABLE_SUBSUMED_LIST_II (Subsumed into Room Charges — hospitals cannot unbundle): ${byList.LIST_II.join("; ")}.`,
    `DISPUTABLE_SUBSUMED_LIST_III (Subsumed into Procedure/Surgery Charges — hospitals cannot unbundle): ${byList.LIST_III.join("; ")}.`,
    `DISPUTABLE_SUBSUMED_LIST_IV (Subsumed into Costs of Treatment — hospitals cannot unbundle): ${byList.LIST_IV.join("; ")}.`,
    `NON_PAYABLE_LIST_I (Optional personal/non-medical items): ${byList.LIST_I.join("; ")}.`,
    consumablesAddon
      ? "POLICY_CONTEXT: Consumables Add-on rider IS ACTIVE (consumablesAddon=true). List I consumables/non-medical items disallowed by TPA may also be disputable."
      : "POLICY_CONTEXT: Base indemnity policy WITHOUT Consumables Add-on (consumablesAddon=false). List I personal/comfort items are excluded (NOT disputable); only Lists II-IV subsumed items or wrongly disallowed clinical/procedure consumables are disputable.",
  ].join("\n");
}

const ABBREVIATION_MAP: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bdispos\.?\b/g, "disposable"],
  [/\bsteril\.?\b/g, "sterillium"],
  [/\belect\.?\b/g, "electrode"],
  [/\bregn\.?\b/g, "registration"],
  [/\badmn\.?\b/g, "admission"],
  [/\bchg\.?\b|\bchgs\.?\b/g, "charges"],
  [/\bexam\.?\b/g, "examination"],
  [/\bsurg\.?\b/g, "surgical"],
  [/\bneb\.?\b/g, "nebulisation"],
  [/\bglucomtr\.?\b/g, "glucometer"],
  [/\bqty\.?\b/g, "quantity"],
  [/\bo2\b/g, "oxygen"],
];

export function normalizeItemText(input: string): string {
  let text = input
    .toLowerCase()
    .replace(/[/\\(),:;[\]{}"'`]+/g, " ")
    .replace(/[-–—]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  for (const [regex, replacement] of ABBREVIATION_MAP) {
    text = text.replace(regex, replacement);
  }

  return text.replace(/\s+/g, " ").trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesKeyword(normalizedText: string, keyword: string): boolean {
  const normalizedKeyword = normalizeItemText(keyword);
  if (!normalizedKeyword) return false;
  const pattern = new RegExp(`(?:^|\\s)${escapeRegExp(normalizedKeyword)}(?:$|\\s)`);
  return pattern.test(normalizedText);
}

/**
 * Words that strongly signal an unbundled consumable, kit, or administrative
 * charge that our deterministic pack didn't match with certainty — queued for
 * Phase 2 Sarvam Prism adjudication (never guessed by a generative LLM).
 */
const AMBIGUOUS_CONSUMABLE_CUE_REGEX =
  /\b(consumables?|kit|bundle|pack|disposable|dressing|misc|miscellaneous|cath\s*lab\s*accessories|ot\s*consumables?|ward\s*consumables?|handling|admin\s*fee|nursing\s*misc|pharmacy\s*misc|implant\s*accessories|catheter|balloon|guide\s*wire)\b/i;

function matchNppaRule(
  normalizedText: string,
  quantity: number,
  billedAmountPaise: number,
): AuditRuleMatch | null {
  let bestRule: NppaRuleItem | null = null;
  let bestKeyword = "";

  for (const rule of NPPA_RULES) {
    for (const kw of rule.keywords) {
      if (matchesKeyword(normalizedText, kw)) {
        if (kw.length > bestKeyword.length) {
          bestRule = rule;
          bestKeyword = kw;
        }
      }
    }
  }

  if (!bestRule) return null;

  const ceilingPerUnitInclGstPaise = addGstPaise(
    bestRule.ceilingExclGstPaise,
    bestRule.gstRateBps,
  );
  const totalCeilingInclGstPaise = multiplyQtyByUnitPaise(
    quantity,
    ceilingPerUnitInclGstPaise,
  );
  const excessPaise = Math.max(0, billedAmountPaise - totalCeilingInclGstPaise);

  if (excessPaise <= 0) {
    return null;
  }

  return {
    ruleId: bestRule.id,
    ruleSource: "NPPA",
    listType: "NPPA_CAP",
    canonicalName: bestRule.canonicalName,
    matchedKeyword: bestKeyword,
    citation: `${bestRule.orderRef} (${bestRule.legalBasis})`,
    explanation: `Billed ${formatINR(billedAmountPaise)} exceeds the statutory NPPA ceiling of ${formatINR(bestRule.ceilingExclGstPaise)} excl. GST (${formatINR(ceilingPerUnitInclGstPaise)} incl. 5% GST) per ${bestRule.unitLabel} × ${quantity} = ${formatINR(totalCeilingInclGstPaise)}. Overcharge of ${formatINR(excessPaise)} is legally recoverable.`,
    ceilingPerUnitPaise: bestRule.ceilingExclGstPaise,
    ceilingWithGstPerUnitPaise: ceilingPerUnitInclGstPaise,
    totalCeilingWithGstPaise: totalCeilingInclGstPaise,
    gstRateBps: bestRule.gstRateBps,
    excessAboveCapPaise: excessPaise,
    recoverablePaise: excessPaise,
  };
}

function matchIrdaiRule(
  normalizedText: string,
  billedAmountPaise: number,
  disallowedAmountPaise: number,
): AuditRuleMatch | null {
  let bestRule: IrdaiRuleItem | null = null;
  let bestKeyword = "";

  // Prefer longest specific keyword match; tie-break toward subsumed lists (II/III/IV)
  // over List I so e.g. "oxygen mask" matches List II rather than generic "mask"
  for (const rule of IRDAI_RULES) {
    for (const kw of rule.keywords) {
      if (!matchesKeyword(normalizedText, kw)) continue;

      const isLonger = kw.length > bestKeyword.length;
      const isSameLengthBetterList =
        kw.length === bestKeyword.length &&
        bestRule?.listType === "LIST_I" &&
        rule.listType !== "LIST_I";

      if (isLonger || isSameLengthBetterList) {
        bestRule = rule;
        bestKeyword = kw;
      }
    }
  }

  if (!bestRule) return null;

  // For IRDAI Lists II–IV, the hospital should not have unbundled the item
  // separately — whether the insurer disallowed it or billed it directly to
  // the patient, the full billed amount is disputable against hospital/TPA.
  const recoverablePaise =
    bestRule.listType === "LIST_I"
      ? 0
      : Math.max(billedAmountPaise, disallowedAmountPaise);

  return {
    ruleId: bestRule.id,
    ruleSource: "IRDAI",
    listType: bestRule.listType,
    canonicalName: bestRule.canonicalName,
    matchedKeyword: bestKeyword,
    citation: bestRule.citation,
    explanation: bestRule.explanation,
    recoverablePaise,
    conditionalNote: bestRule.conditionalNote,
  };
}

function deriveVerdict(
  ruleMatches: readonly AuditRuleMatch[],
  normalizedText: string,
  disallowedAmountPaise: number,
): { verdict: LineVerdict; disputablePaise: number } {
  const nppaMatch = ruleMatches.find((m) => m.listType === "NPPA_CAP");
  if (nppaMatch && nppaMatch.recoverablePaise > 0) {
    return {
      verdict: "DISPUTABLE_NPPA_CAP",
      disputablePaise: nppaMatch.recoverablePaise,
    };
  }

  const subsumedMatch = ruleMatches.find(
    (m) =>
      m.listType === "LIST_II" ||
      m.listType === "LIST_III" ||
      m.listType === "LIST_IV",
  );
  if (subsumedMatch) {
    return {
      verdict: "DISPUTABLE_SUBSUMED",
      disputablePaise: subsumedMatch.recoverablePaise,
    };
  }

  const listIMatch = ruleMatches.find((m) => m.listType === "LIST_I");
  if (listIMatch) {
    return {
      verdict: "NON_PAYABLE_LIST_I",
      disputablePaise: 0,
    };
  }

  // Queue unmatched TPA deductions or ambiguous consumable/kit lines for Phase 2 Prism
  if (
    disallowedAmountPaise > 0 ||
    AMBIGUOUS_CONSUMABLE_CUE_REGEX.test(normalizedText)
  ) {
    return {
      verdict: "QUEUED_FOR_PRISM",
      disputablePaise: 0,
    };
  }

  return {
    verdict: "STANDARD_PAYABLE",
    disputablePaise: 0,
  };
}

function matchRbiDarkPatternRule(
  normalizedText: string,
  billedAmountPaise: number,
  disallowedAmountPaise: number,
): RbiRuleMatch | null {
  let bestRule: RbiDarkPatternRuleItem | null = null;
  let bestKeyword = "";

  for (const rule of RBI_DARK_PATTERN_RULES) {
    for (const kw of rule.keywords) {
      if (matchesKeyword(normalizedText, kw) && kw.length > bestKeyword.length) {
        bestRule = rule;
        bestKeyword = kw;
      }
    }
  }

  if (!bestRule) return null;

  const recoverablePaise = Math.max(billedAmountPaise, disallowedAmountPaise);

  return {
    ruleId: bestRule.id,
    ruleSource: "RBI",
    patternType: bestRule.patternType,
    canonicalName: bestRule.canonicalName,
    matchedKeyword: bestKeyword,
    citation: bestRule.citation,
    explanation: bestRule.explanation,
    recoverablePaise,
  };
}

function scanBillInjectionFence(bill: ExtractedBill): InjectionFenceReport {
  const untrustedFields: Array<{ fieldPath: string; text: string }> = [
    { fieldPath: "hospitalName", text: bill.hospitalName },
    ...(bill.rawDocumentText
      ? [{ fieldPath: "rawDocumentText", text: bill.rawDocumentText }]
      : []),
    ...bill.lineItems.map((item, idx) => ({
      fieldPath: `lineItems[${idx}].description`,
      text: `${item.description} ${item.rawText ?? ""}`.trim(),
    })),
  ];

  return scanUntrustedDocumentText(untrustedFields);
}

function checkItemArithmeticAndConfidence(
  item: ExtractedLineItem,
): ArithmeticIssue[] {
  const arithmeticIssues: ArithmeticIssue[] = [];

  if (item.unitPricePaise !== null && item.unitPricePaise > 0) {
    const expectedPaise = multiplyQtyByUnitPaise(
      item.quantity,
      item.unitPricePaise,
    );
    const deltaPaise = item.billedAmountPaise - expectedPaise;
    if (Math.abs(deltaPaise) > 1) {
      arithmeticIssues.push({
        code: "QTY_PRICE_MISMATCH",
        message: `${item.quantity} × ${formatINR(item.unitPricePaise, true)} = ${formatINR(expectedPaise, true)}, but billed ${formatINR(item.billedAmountPaise, true)} (delta ${deltaPaise > 0 ? "+" : ""}${formatINR(deltaPaise, true)}).`,
        expectedPaise,
        actualPaise: item.billedAmountPaise,
        deltaPaise,
      });
    }
  }

  if (item.confidence < LOW_CONFIDENCE_THRESHOLD) {
    arithmeticIssues.push({
      code: "LOW_OCR_CONFIDENCE",
      message: `Document AI extraction confidence is ${(item.confidence * 100).toFixed(0)}% (below 80% threshold). Verify against original scan.`,
    });
  }

  return arithmeticIssues;
}

/**
 * Deterministic preview audit against the Jan 1, 2027 RBI Dark-Pattern & Card
 * Fee Transparency rule pack in integer paise.
 */
export function runRbiPreviewAudit(bill: ExtractedBill): RbiPreviewAuditReport {
  const injectionFence = scanBillInjectionFence(bill);

  const auditedItems: RbiAuditedLineItem[] = bill.lineItems.map((item) => {
    const normalizedDescription = normalizeItemText(item.description);
    const arithmeticIssues = checkItemArithmeticAndConfidence(item);
    const rbiMatch = matchRbiDarkPatternRule(
      normalizedDescription,
      item.billedAmountPaise,
      item.disallowedAmountPaise,
    );

    const ruleMatches: RbiRuleMatch[] = rbiMatch ? [rbiMatch] : [];
    const verdict: LineVerdict = rbiMatch
      ? "DISPUTABLE_SUBSUMED"
      : "STANDARD_PAYABLE";
    const disputablePaise = rbiMatch ? rbiMatch.recoverablePaise : 0;

    return {
      ...item,
      normalizedDescription,
      verdict,
      disputablePaise,
      ruleMatches,
      arithmeticIssues,
    };
  });

  const computedTotalPaise = sumPaise(
    auditedItems.map((i) => i.billedAmountPaise),
  );
  const totalReconciliationDeltaPaise =
    bill.statedTotalPaise !== null
      ? bill.statedTotalPaise - computedTotalPaise
      : null;
  const totalDisallowedPaise = sumPaise(
    auditedItems.map((i) => i.disallowedAmountPaise),
  );
  const flaggedItems = auditedItems.filter((i) => i.disputablePaise > 0);
  const standardItems = auditedItems.filter((i) => i.disputablePaise === 0);
  const totalDisputablePaise = sumPaise(
    flaggedItems.map((i) => i.disputablePaise),
  );

  const summary: AuditSummaryMetrics = {
    totalLineItems: auditedItems.length,
    computedTotalPaise,
    statedTotalPaise: bill.statedTotalPaise,
    totalReconciliationDeltaPaise,
    totalDisallowedPaise,
    totalDisputablePaise,
    irdaiSubsumedCount: flaggedItems.length,
    irdaiSubsumedPaise: totalDisputablePaise,
    irdaiListICount: 0,
    irdaiListIPaise: 0,
    nppaViolationCount: 0,
    nppaExcessPaise: 0,
    queuedForPrismCount: 0,
    queuedForPrismPaise: 0,
    standardCount: standardItems.length,
    standardPaise: sumPaise(standardItems.map((i) => i.billedAmountPaise)),
    lowConfidenceCount: auditedItems.filter((i) =>
      i.arithmeticIssues.some((iss) => iss.code === "LOW_OCR_CONFIDENCE"),
    ).length,
    qtyPriceMismatchCount: auditedItems.filter((i) =>
      i.arithmeticIssues.some((iss) => iss.code === "QTY_PRICE_MISMATCH"),
    ).length,
    recoveryPlatformFeeAvoidedPaise: computeRatePaise(
      totalDisputablePaise,
      RECOVERY_PLATFORM_FEE_BPS,
    ),
  };

  const { lineItems: _discarded, ...billMeta } = bill;
  void _discarded;

  return {
    pack: "rbi_preview",
    effectiveDate: RBI_PACK_META.effectiveDate,
    firstResortWarning: RBI_PACK_META.firstResortWarning,
    bill: billMeta,
    summary,
    items: auditedItems,
    injectionFence,
    engineVersion: AUDIT_ENGINE_VERSION,
    rulePackVersions: {
      irdai: irdaiPack.version,
      nppa: nppaPack.version,
      rbiPreview: RBI_PACK_META.version,
    },
    auditedAtIso: new Date().toISOString(),
  };
}

/**
 * Pure deterministic audit pipeline (Stage 2).
 * Runs exact integer-paise arithmetic, IRDAI Lists I–IV & NPPA ceiling checks
 * (or the Jan 1, 2027 RBI Dark-Pattern preview pack when `pack === "rbi_preview"`),
 * and the untrusted-document prompt-injection fence.
 */
export function runDeterministicAudit(bill: ExtractedBill): AuditReport;
export function runDeterministicAudit(
  bill: ExtractedBill,
  options: { pack?: "irdai" },
): AuditReport;
export function runDeterministicAudit(
  bill: ExtractedBill,
  options: { pack: "rbi_preview" },
): RbiPreviewAuditReport;
export function runDeterministicAudit(
  bill: ExtractedBill,
  options?: { pack?: RulePackId },
): RulePackAuditResult;
export function runDeterministicAudit(
  bill: ExtractedBill,
  options?: { pack?: RulePackId },
): RulePackAuditResult {
  if (options?.pack === "rbi_preview") {
    return runRbiPreviewAudit(bill);
  }

  const injectionFence = scanBillInjectionFence(bill);

  const auditedItems: AuditedLineItem[] = bill.lineItems.map((item) => {
    const normalizedDescription = normalizeItemText(item.description);
    const ruleMatches: AuditRuleMatch[] = [];
    const arithmeticIssues = checkItemArithmeticAndConfidence(item);

    // 3. Deterministic NPPA statutory ceiling check
    const nppaMatch = matchNppaRule(
      normalizedDescription,
      item.quantity,
      item.billedAmountPaise,
    );
    if (nppaMatch) ruleMatches.push(nppaMatch);

    // 4. Deterministic IRDAI Lists I–IV consumable check
    const irdaiMatch = matchIrdaiRule(
      normalizedDescription,
      item.billedAmountPaise,
      item.disallowedAmountPaise,
    );
    if (irdaiMatch) ruleMatches.push(irdaiMatch);

    const { verdict, disputablePaise } = deriveVerdict(
      ruleMatches,
      normalizedDescription,
      item.disallowedAmountPaise,
    );

    return {
      ...item,
      normalizedDescription,
      verdict,
      disputablePaise,
      ruleMatches,
      arithmeticIssues,
    };
  });

  // Exact integer-paise summary reconciliation
  const computedTotalPaise = sumPaise(
    auditedItems.map((i) => i.billedAmountPaise),
  );
  const totalReconciliationDeltaPaise =
    bill.statedTotalPaise !== null
      ? bill.statedTotalPaise - computedTotalPaise
      : null;

  const totalDisallowedPaise = sumPaise(
    auditedItems.map((i) => i.disallowedAmountPaise),
  );
  const totalDisputablePaise = sumPaise(
    auditedItems.map((i) => i.disputablePaise),
  );

  const subsumedItems = auditedItems.filter(
    (i) => i.verdict === "DISPUTABLE_SUBSUMED",
  );
  const listIItems = auditedItems.filter(
    (i) => i.verdict === "NON_PAYABLE_LIST_I",
  );
  const nppaItems = auditedItems.filter(
    (i) => i.verdict === "DISPUTABLE_NPPA_CAP",
  );
  const prismItems = auditedItems.filter(
    (i) => i.verdict === "QUEUED_FOR_PRISM",
  );
  const standardItems = auditedItems.filter(
    (i) => i.verdict === "STANDARD_PAYABLE",
  );

  const summary: AuditSummaryMetrics = {
    totalLineItems: auditedItems.length,
    computedTotalPaise,
    statedTotalPaise: bill.statedTotalPaise,
    totalReconciliationDeltaPaise,
    totalDisallowedPaise,
    totalDisputablePaise,
    irdaiSubsumedCount: subsumedItems.length,
    irdaiSubsumedPaise: sumPaise(subsumedItems.map((i) => i.disputablePaise)),
    irdaiListICount: listIItems.length,
    irdaiListIPaise: sumPaise(listIItems.map((i) => i.billedAmountPaise)),
    nppaViolationCount: nppaItems.length,
    nppaExcessPaise: sumPaise(nppaItems.map((i) => i.disputablePaise)),
    queuedForPrismCount: prismItems.length,
    queuedForPrismPaise: sumPaise(prismItems.map((i) => i.billedAmountPaise)),
    standardCount: standardItems.length,
    standardPaise: sumPaise(standardItems.map((i) => i.billedAmountPaise)),
    lowConfidenceCount: auditedItems.filter((i) =>
      i.arithmeticIssues.some((iss) => iss.code === "LOW_OCR_CONFIDENCE"),
    ).length,
    qtyPriceMismatchCount: auditedItems.filter((i) =>
      i.arithmeticIssues.some((iss) => iss.code === "QTY_PRICE_MISMATCH"),
    ).length,
    recoveryPlatformFeeAvoidedPaise: computeRatePaise(
      totalDisputablePaise,
      RECOVERY_PLATFORM_FEE_BPS,
    ),
  };

  const { lineItems: _discarded, ...billMeta } = bill;
  void _discarded;

  return {
    bill: billMeta,
    summary,
    items: auditedItems,
    injectionFence,
    engineVersion: AUDIT_ENGINE_VERSION,
    rulePackVersions: {
      irdai: irdaiPack.version,
      nppa: nppaPack.version,
    },
    auditedAtIso: new Date().toISOString(),
  };
}
