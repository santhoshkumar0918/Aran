import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  PrismApiError,
  PrismConfigError,
  runPhase2AuditPipeline,
} from "@/lib/sarvam-prism";
import {
  ExtractedBillSchema,
  SourceAnchorSchema,
  SupportedLanguageSchema,
} from "@/lib/types";

export const runtime = "nodejs";

const LenientLineItemSchema = z.object({
  id: z.string().min(1).optional(),
  description: z.string().min(1),
  category: z.string().optional(),
  quantity: z.number().positive().optional().default(1),
  unitPricePaise: z.number().int().nonnegative().nullable().optional().default(null),
  billedAmountPaise: z.number().int().nonnegative(),
  disallowedAmountPaise: z.number().int().nonnegative().optional().default(0),
  confidence: z.number().min(0).max(1).optional().default(1),
  source: SourceAnchorSchema.optional(),
  rawText: z.string().optional(),
});

const AuditRequestSchema = z.object({
  items: z.array(LenientLineItemSchema).min(1),
  consumablesAddon: z.boolean().optional().default(false),
  rawText: z.string().optional(),
  hospitalName: z.string().optional().default("Unknown Hospital"),
  patientName: z.string().nullable().optional().default(null),
  policyNumber: z.string().nullable().optional().default(null),
  tpaName: z.string().nullable().optional().default(null),
  claimNumber: z.string().nullable().optional().default(null),
  billNumber: z.string().nullable().optional().default(null),
  admissionDate: z.string().nullable().optional().default(null),
  dischargeDate: z.string().nullable().optional().default(null),
  statedTotalPaise: z.number().int().nonnegative().nullable().optional().default(null),
  language: SupportedLanguageSchema.optional().default("en-IN"),
});

export async function POST(req: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const parsed = AuditRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid audit request payload.",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const bill = ExtractedBillSchema.parse({
    hospitalName: data.hospitalName,
    patientName: data.patientName,
    policyNumber: data.policyNumber,
    tpaName: data.tpaName,
    claimNumber: data.claimNumber,
    billNumber: data.billNumber,
    admissionDate: data.admissionDate,
    dischargeDate: data.dischargeDate,
    statedTotalPaise: data.statedTotalPaise,
    language: data.language,
    extractionMode: "manual",
    rawDocumentText: data.rawText,
    lineItems: data.items.map((item, idx) => ({
      ...item,
      id: item.id ?? `li-${idx + 1}`,
    })),
  });

  try {
    const result = await runPhase2AuditPipeline(bill, {
      consumablesAddon: data.consumablesAddon,
      rawText: data.rawText,
    });

    return NextResponse.json({
      items: result.items,
      audit: result.audit,
      security: {
        safe: result.security.safe,
        riskScore: result.security.riskScore,
        flags: result.security.flags,
        prismRiskScore: result.security.prismRiskScore,
      },
      telemetry: result.telemetry,
    });
  } catch (error) {
    if (error instanceof PrismConfigError) {
      return NextResponse.json(
        { error: error.message, code: "SARVAM_NOT_CONFIGURED" },
        { status: 503 },
      );
    }
    if (error instanceof PrismApiError) {
      return NextResponse.json(
        {
          error: error.message,
          code: "PRISM_API_ERROR",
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
            : "Unexpected server error during audit.",
      },
      { status: 500 },
    );
  }
}
