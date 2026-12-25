import { NextRequest, NextResponse } from "next/server";
import { formatINR } from "@/lib/money";
import { DraftRequestSchema, generateDisputeDraft } from "@/lib/sarvam-draft";
import { SarvamApiError, SarvamConfigError } from "@/lib/server/sarvam-doc-ai";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Generates a statutory dispute letter (`sarvam-105b`) and 3-sentence audio summary
 * strictly from pre-verified flagged items and deterministic INR totals.
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const parsed = DraftRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid draft request payload.",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 },
    );
  }

  try {
    // Pre-format verified integer paise values deterministically before LLM call
    const verifiedTotalsFormatted = {
      totalBilledINR: formatINR(parsed.data.totals.totalBilledPaise),
      totalFlaggedINR: formatINR(parsed.data.totals.totalFlaggedPaise),
      totalDisallowedINR:
        parsed.data.totals.totalDisallowedPaise !== undefined
          ? formatINR(parsed.data.totals.totalDisallowedPaise)
          : null,
    };

    const draft = await generateDisputeDraft(parsed.data);

    return NextResponse.json({
      ...draft,
      verifiedTotals: verifiedTotalsFormatted,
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
          upstreamStatus: error.statusCode,
          detail: error.detail ?? null,
        },
        { status: 502 },
      );
    }
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unexpected server error while generating dispute draft.",
      },
      { status: 502 },
    );
  }
}
