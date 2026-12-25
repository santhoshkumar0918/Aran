import { z } from "zod";

export const SupportedLanguageSchema = z.enum([
  "en-IN",
  "ta-IN",
  "hi-IN",
  "kn-IN",
  "te-IN",
  "ml-IN",
  "mr-IN",
  "bn-IN",
  "gu-IN",
]);

export type SupportedLanguage = z.infer<typeof SupportedLanguageSchema>;

export const BBoxNormSchema = z.tuple([
  z.number().min(0).max(1),
  z.number().min(0).max(1),
  z.number().min(0).max(1),
  z.number().min(0).max(1),
]);

export type BBoxNorm = z.infer<typeof BBoxNormSchema>;

export const SourceAnchorSchema = z.object({
  pageNum: z.number().int().min(1),
  filename: z.string().min(1),
  bboxNorm: BBoxNormSchema.optional(),
  regionNorm: BBoxNormSchema.optional(),
});

export type SourceAnchor = z.infer<typeof SourceAnchorSchema>;

export const ExtractedLineItemSchema = z.object({
  id: z.string().min(1),
  description: z.string().min(1),
  category: z.string().optional(),
  quantity: z.number().positive().default(1),
  unitPricePaise: z.number().int().nonnegative().nullable().default(null),
  billedAmountPaise: z.number().int().nonnegative(),
  disallowedAmountPaise: z.number().int().nonnegative().default(0),
  confidence: z.number().min(0).max(1).default(1),
  source: SourceAnchorSchema.optional(),
  rawText: z.string().optional(),
});

export type ExtractedLineItem = z.infer<typeof ExtractedLineItemSchema>;

export const ExtractedBillSchema = z.object({
  hospitalName: z.string().default("Unknown Hospital"),
  patientName: z.string().nullable().default(null),
  policyNumber: z.string().nullable().default(null),
  tpaName: z.string().nullable().default(null),
  claimNumber: z.string().nullable().default(null),
  billNumber: z.string().nullable().default(null),
  admissionDate: z.string().nullable().default(null),
  dischargeDate: z.string().nullable().default(null),
  statedTotalPaise: z.number().int().nonnegative().nullable().default(null),
  statedDisallowedPaise: z.number().int().nonnegative().nullable().default(null),
  statedApprovedPaise: z.number().int().nonnegative().nullable().default(null),
  language: SupportedLanguageSchema.default("en-IN"),
  extractionMode: z.enum(["extract", "parse", "sample", "manual"]),
  jobId: z.string().optional(),
  filename: z.string().optional(),
  pageCount: z.number().int().positive().default(1),
  lineItems: z.array(ExtractedLineItemSchema).min(1),
  rawDocumentText: z.string().optional(),
  extractedAtIso: z.string().optional(),
});

export type ExtractedBill = z.infer<typeof ExtractedBillSchema>;

export type IrdaiListType =
  | "LIST_I"
  | "LIST_II"
  | "LIST_III"
  | "LIST_IV"
  | "NPPA_CAP";

export type LineVerdict =
  | "DISPUTABLE_SUBSUMED"
  | "DISPUTABLE_NPPA_CAP"
  | "NON_PAYABLE_LIST_I"
  | "QUEUED_FOR_PRISM"
  | "STANDARD_PAYABLE";

export interface AuditRuleMatch {
  ruleId: string;
  ruleSource: "IRDAI" | "NPPA";
  listType: IrdaiListType;
  canonicalName: string;
  matchedKeyword: string;
  citation: string;
  explanation: string;
  ceilingPerUnitPaise?: number;
  ceilingWithGstPerUnitPaise?: number;
  totalCeilingWithGstPaise?: number;
  gstRateBps?: number;
  excessAboveCapPaise?: number;
  recoverablePaise: number;
  conditionalNote?: string;
}

export interface ArithmeticIssue {
  code: "QTY_PRICE_MISMATCH" | "LOW_OCR_CONFIDENCE";
  message: string;
  expectedPaise?: number;
  actualPaise?: number;
  deltaPaise?: number;
}

export interface AuditedLineItem extends ExtractedLineItem {
  normalizedDescription: string;
  verdict: LineVerdict;
  disputablePaise: number;
  ruleMatches: AuditRuleMatch[];
  arithmeticIssues: ArithmeticIssue[];
}

export interface InjectionFinding {
  ruleId: string;
  severity: "low" | "medium" | "high";
  label: string;
  excerpt: string;
  fieldPath: string;
}

export interface InjectionFenceReport {
  clean: boolean;
  riskLevel: "none" | "low" | "medium" | "high";
  strippedControlChars: number;
  flaggedCount: number;
  findings: InjectionFinding[];
  sanitizedText: string;
}

export interface AuditSummaryMetrics {
  totalLineItems: number;
  computedTotalPaise: number;
  statedTotalPaise: number | null;
  totalReconciliationDeltaPaise: number | null;
  totalDisallowedPaise: number;
  totalDisputablePaise: number;
  irdaiSubsumedCount: number;
  irdaiSubsumedPaise: number;
  irdaiListICount: number;
  irdaiListIPaise: number;
  nppaViolationCount: number;
  nppaExcessPaise: number;
  queuedForPrismCount: number;
  queuedForPrismPaise: number;
  standardCount: number;
  standardPaise: number;
  lowConfidenceCount: number;
  qtyPriceMismatchCount: number;
  recoveryPlatformFeeAvoidedPaise: number; // 23.6% (20% + 18% GST) benchmark
}

export interface AuditReport {
  bill: Omit<ExtractedBill, "lineItems">;
  summary: AuditSummaryMetrics;
  items: AuditedLineItem[];
  injectionFence: InjectionFenceReport;
  engineVersion: string;
  rulePackVersions: {
    irdai: string;
    nppa: string;
  };
  auditedAtIso: string;
}
