import { NextRequest, NextResponse } from "next/server";
import { runDeterministicAudit } from "@/lib/audit/rule-engine";
import {
  ALLOWED_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  SarvamApiError,
  SarvamConfigError,
  fetchJobResults,
  mapExtractResultsToBill,
  pollJobUntilComplete,
  submitExtractJob,
  type DocAiExtractResultsResponse,
} from "@/lib/server/sarvam-doc-ai";
import { SupportedLanguageSchema } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "Upload a non-empty PDF, PNG, JPEG, or TIFF bill file." },
        { status: 400 },
      );
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "File exceeds the 25 MB Phase 1 upload limit." },
        { status: 413 },
      );
    }

    if (file.type && !ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        {
          error: `Unsupported file type "${file.type}". Upload PDF, PNG, JPEG, or TIFF.`,
        },
        { status: 415 },
      );
    }

    // Explicitly resolve and validate BCP-47 language (default en-IN)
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
    const mode = rawMode === "advanced" ? "advanced" : "basic";

    const job = await submitExtractJob({
      file,
      language: parsedLanguage.data,
      mode,
    });

    const finalStatus = await pollJobUntilComplete(job.job_id);
    const results = await fetchJobResults<DocAiExtractResultsResponse>(job.job_id);

    const bill = mapExtractResultsToBill(results, {
      filename: file.name || "hospital-bill.pdf",
      language: parsedLanguage.data,
    });

    const report = runDeterministicAudit(bill);

    return NextResponse.json({
      report,
      jobId: job.job_id,
      jobStatus: finalStatus.status,
      usage: results.usage ?? finalStatus.usage ?? null,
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
        { status: error.statusCode >= 400 && error.statusCode < 600 ? error.statusCode : 502 },
      );
    }
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unexpected server error during extraction.",
      },
      { status: 500 },
    );
  }
}
