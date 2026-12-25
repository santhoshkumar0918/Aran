import { NextRequest, NextResponse } from "next/server";
import { runDeterministicAudit } from "@/lib/audit/rule-engine";
import { ExtractedBillSchema } from "@/lib/types";

export const runtime = "nodejs";

/**
 * Pure deterministic audit endpoint (no LLM calls, no DB).
 * Used for the illustrative sample bill, manual edits, and re-auditing verified OCR rows.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = ExtractedBillSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid bill payload.",
          issues: parsed.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
        { status: 400 },
      );
    }

    const report = runDeterministicAudit(parsed.data);
    return NextResponse.json({ report });
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }
}
