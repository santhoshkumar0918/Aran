import { computeRatePaise, rupeesToPaise } from "@/lib/money";

/**
 * Late-2026 Sarvam AI PAYG rates in INR (excluding GST), plus the
 * commercial claim-recovery benchmark fee (20% success fee + 18% GST = 23.6%).
 */
export const SARVAM_RATES_INR = {
  docAiParsePerPage: 0.5,
  docAiExtractBasicPerPage: 1.0,
  prismInputPer1MTokens: 4.0,
  prismOutputPer1MTokens: 0.0,
  draftInputPer1MTokens: 10.0,
  draftOutputPer1MTokens: 25.0,
  bulbulV4FlashPer1KChars: 2.0,
  dictatePerMinute: 0.5,
  commercialMiddlemanFeeRate: 0.236,
} as const;

/** Integer-paise equivalents (100 paise = ₹1) for zero-drift arithmetic. */
export const SARVAM_RATES_PAISE = {
  docAiParsePerPagePaise: 50,
  docAiExtractBasicPerPagePaise: 100,
  prismInputPer1MTokensPaise: 400,
  prismOutputPer1MTokensPaise: 0,
  draftInputPer1MTokensPaise: 1000,
  draftOutputPer1MTokensPaise: 2500,
  bulbulV4FlashPer1KCharsPaise: 200,
  dictatePerMinutePaise: 50,
  commercialMiddlemanFeeBps: 2360,
} as const;

export type DocAiPricingMode = "parse" | "extract_basic";

export interface AuditEconomicsParams {
  pages?: number;
  docAiMode?: DocAiPricingMode;
  prismInputTokens?: number;
  draftInputTokens?: number;
  draftOutputTokens?: number;
  ttsChars?: number;
  dictateMinutes?: number;
  flaggedAmountPaise?: number;
  flaggedAmountInr?: number;
}

export interface AuditEconomicsPaiseResult {
  docAiCostPaise: number;
  prismCostPaise: number;
  draftCostPaise: number;
  voiceCostPaise: number;
  auditCostPaise: number;
  commercialMiddlemanFeePaise: number;
  netSavedByUsingAranPaise: number;
}

export interface AuditEconomicsResult {
  docAiCostInr: number;
  prismCostInr: number;
  draftCostInr: number;
  voiceCostInr: number;
  auditCostInr: number;
  commercialMiddlemanFeeInr: number;
  netSavedByUsingAranInr: number;
}

function clampNonNegativeFinite(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return value;
}

/** Round non-negative BigInt numerator/denominator half-up to nearest integer. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): number {
  if (numerator <= BigInt(0)) return 0;
  const quotient = (numerator + denominator / BigInt(2)) / denominator;
  return Number(quotient);
}

function paiseToInr(paise: number): number {
  return Math.trunc(paise) / 100;
}

/**
 * Pure integer-paise calculation of Aran audit unit economics vs. the
 * 23.6% (20% + 18% GST) commercial claim-recovery middleman fee.
 */
export function calculateAuditEconomicsPaise(
  params: AuditEconomicsParams,
): AuditEconomicsPaiseResult {
  const pages = clampNonNegativeFinite(params.pages);
  const docAiRatePaise =
    params.docAiMode === "extract_basic"
      ? SARVAM_RATES_PAISE.docAiExtractBasicPerPagePaise
      : SARVAM_RATES_PAISE.docAiParsePerPagePaise;
  const pagesMilli = BigInt(Math.round(pages * 1000));
  const docAiCostPaise = divRoundHalfUp(
    pagesMilli * BigInt(docAiRatePaise),
    BigInt(1000),
  );

  const prismTokens = Math.trunc(clampNonNegativeFinite(params.prismInputTokens));
  const prismCostPaise = divRoundHalfUp(
    BigInt(prismTokens) * BigInt(SARVAM_RATES_PAISE.prismInputPer1MTokensPaise),
    BigInt(1_000_000),
  );

  const draftInTokens = Math.trunc(
    clampNonNegativeFinite(params.draftInputTokens),
  );
  const draftOutTokens = Math.trunc(
    clampNonNegativeFinite(params.draftOutputTokens),
  );
  const draftMicroPaise =
    BigInt(draftInTokens) * BigInt(SARVAM_RATES_PAISE.draftInputPer1MTokensPaise) +
    BigInt(draftOutTokens) * BigInt(SARVAM_RATES_PAISE.draftOutputPer1MTokensPaise);
  const draftCostPaise = divRoundHalfUp(draftMicroPaise, BigInt(1_000_000));

  const ttsChars = Math.trunc(clampNonNegativeFinite(params.ttsChars));
  const dictateMinutes = clampNonNegativeFinite(params.dictateMinutes);
  const dictateMilli = BigInt(Math.round(dictateMinutes * 1000));
  const voiceMilliPaise =
    BigInt(ttsChars) * BigInt(SARVAM_RATES_PAISE.bulbulV4FlashPer1KCharsPaise) +
    dictateMilli * BigInt(SARVAM_RATES_PAISE.dictatePerMinutePaise);
  const voiceCostPaise = divRoundHalfUp(voiceMilliPaise, BigInt(1000));

  const auditCostPaise =
    docAiCostPaise + prismCostPaise + draftCostPaise + voiceCostPaise;

  let flaggedPaise = 0;
  if (params.flaggedAmountPaise !== undefined) {
    flaggedPaise = Math.trunc(clampNonNegativeFinite(params.flaggedAmountPaise));
  } else if (params.flaggedAmountInr !== undefined) {
    flaggedPaise = Math.max(0, rupeesToPaise(params.flaggedAmountInr) ?? 0);
  }

  const commercialMiddlemanFeePaise = computeRatePaise(
    flaggedPaise,
    SARVAM_RATES_PAISE.commercialMiddlemanFeeBps,
  );

  const netSavedByUsingAranPaise = Math.max(
    0,
    commercialMiddlemanFeePaise - auditCostPaise,
  );

  return {
    docAiCostPaise,
    prismCostPaise,
    draftCostPaise,
    voiceCostPaise,
    auditCostPaise,
    commercialMiddlemanFeePaise,
    netSavedByUsingAranPaise,
  };
}

/**
 * Deterministic unit economics calculator returning exact INR values (2-decimal
 * paise precision) using late-2026 Sarvam PAYG INR rates.
 */
export function calculateAuditEconomics(
  params: AuditEconomicsParams,
): AuditEconomicsResult {
  const paise = calculateAuditEconomicsPaise(params);
  return {
    docAiCostInr: paiseToInr(paise.docAiCostPaise),
    prismCostInr: paiseToInr(paise.prismCostPaise),
    draftCostInr: paiseToInr(paise.draftCostPaise),
    voiceCostInr: paiseToInr(paise.voiceCostPaise),
    auditCostInr: paiseToInr(paise.auditCostPaise),
    commercialMiddlemanFeeInr: paiseToInr(paise.commercialMiddlemanFeePaise),
    netSavedByUsingAranInr: paiseToInr(paise.netSavedByUsingAranPaise),
  };
}
