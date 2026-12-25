import { NextRequest, NextResponse } from "next/server";
import {
  PrismApiError,
  PrismConfigError,
  runPhase2AuditPipeline,
} from "@/lib/sarvam-prism";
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

const ALLOWED_EXTENSIONS = /\.(pdf|png|jpe?g|tiff?)$/i;

function parseBooleanFormField(value: FormDataEntryValue | null): boolean {
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "true" || normalized === "1" || normalized === "on";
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

    const audited = await runPhase2AuditPipeline(bill, {
      consumablesAddon,
      rawText: bill.rawDocumentText,
    });

    return NextResponse.json({
      bill,
      items: audited.items,
      audit: audited.audit,
      security: {
        safe: audited.security.safe,
        riskScore: audited.security.riskScore,
        flags: audited.security.flags,
        prismRiskScore: audited.security.prismRiskScore,
      },
      telemetry: audited.telemetry,
      jobId: job.job_id,
      jobStatus: finalStatus.status,
      usage: results.usage ?? finalStatus.usage ?? null,
    });
  } catch (error) {
    if (
      error instanceof SarvamConfigError ||
      error instanceof PrismConfigError
    ) {
      return NextResponse.json(
        { error: error.message, code: "SARVAM_NOT_CONFIGURED" },
        { status: 503 },
      );
    }
    if (error instanceof SarvamApiError || error instanceof PrismApiError) {
      return NextResponse.json(
        {
          error: error.message,
          code:
            error instanceof PrismApiError
              ? "PRISM_API_ERROR"
              : "SARVAM_API_ERROR",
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
