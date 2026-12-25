import { NextRequest, NextResponse } from "next/server";
import { scanUntrustedDocumentText } from "@/lib/security/injection-fence";
import {
  ALLOWED_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  SarvamApiError,
  SarvamConfigError,
  fetchJobResults,
  pollJobUntilComplete,
  submitParseJob,
  type DocAiParseResultsResponse,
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

    // Explicitly enforce BCP-47 language (default en-IN)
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

    const job = await submitParseJob({
      file,
      language: parsedLanguage.data,
    });

    const finalStatus = await pollJobUntilComplete(job.job_id);
    const results = await fetchJobResults<DocAiParseResultsResponse>(job.job_id);

    const blocks: Array<{
      pageNum: number;
      blockId: string;
      layoutTag: string;
      readingOrder: number;
      text: string;
      bboxNorm?: number[];
    }> = [];

    for (const doc of results.documents ?? []) {
      for (const page of doc.pages ?? []) {
        const sortedBlocks = [...(page.blocks ?? [])].sort(
          (a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0),
        );
        for (const block of sortedBlocks) {
          if (!block.text?.trim()) continue;
          blocks.push({
            pageNum: page.page_num,
            blockId: block.block_id ?? `p${page.page_num}-${blocks.length + 1}`,
            layoutTag: block.layout_tag ?? "paragraph",
            readingOrder: block.reading_order ?? blocks.length + 1,
            text: block.text,
            bboxNorm: block.bbox_norm,
          });
        }
      }
    }

    const injectionFence = scanUntrustedDocumentText(
      blocks.map((block) => ({
        fieldPath: `page[${block.pageNum}].${block.blockId}`,
        text: block.text,
      })),
    );

    return NextResponse.json({
      jobId: job.job_id,
      jobStatus: finalStatus.status,
      language: parsedLanguage.data,
      usage: results.usage ?? finalStatus.usage ?? null,
      blockCount: blocks.length,
      blocks,
      injectionFence,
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
            : "Unexpected server error during parsing.",
      },
      { status: 500 },
    );
  }
}
