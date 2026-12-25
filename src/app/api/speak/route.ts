import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SpeakLanguageSchema, synthesizeWithBulbul } from "@/lib/sarvam-voice";
import { SarvamApiError, SarvamConfigError } from "@/lib/server/sarvam-doc-ai";

export const runtime = "nodejs";
export const maxDuration = 60;

const SpeakRequestSchema = z.object({
  text: z.string().trim().min(1, "Text is required.").max(2500, "Text must not exceed 2500 characters."),
  language: SpeakLanguageSchema,
});

/**
 * Synthesizes plain-language Tamil / Hindi / English audio briefs using Bulbul v4 Flash.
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

  const parsed = SpeakRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid speech synthesis payload.",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 },
    );
  }

  try {
    const result = await synthesizeWithBulbul({
      text: parsed.data.text,
      language: parsed.data.language,
    });

    return NextResponse.json(result);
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
            : "Unexpected server error during speech synthesis.",
      },
      { status: 502 },
    );
  }
}
