import { NextRequest, NextResponse } from "next/server";
import {
  DictateLanguageSchema,
  MAX_DICTATE_AUDIO_BYTES,
  transcribeWithDictate,
} from "@/lib/sarvam-voice";
import { SarvamApiError, SarvamConfigError } from "@/lib/server/sarvam-doc-ai";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Transcribes uploaded audio (Tamil / Hindi / English / Hinglish) via Sarvam Dictate
 * with preloaded Indian TPA & IRDAI/NPPA vocabulary.
 */
export async function POST(req: NextRequest) {
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Request must be multipart/form-data containing an audio file." },
      { status: 400 },
    );
  }

  const audioEntry = formData.get("audio") ?? formData.get("file");
  if (!(audioEntry instanceof Blob) || audioEntry.size === 0) {
    return NextResponse.json(
      { error: "Upload a non-empty audio file under field 'audio' or 'file'." },
      { status: 400 },
    );
  }

  if (audioEntry.size > MAX_DICTATE_AUDIO_BYTES) {
    return NextResponse.json(
      { error: "Audio recording exceeds the 10 MB limit." },
      { status: 400 },
    );
  }

  const rawLanguage = formData.get("language");
  const languageInput =
    typeof rawLanguage === "string" && rawLanguage.trim()
      ? rawLanguage.trim()
      : "auto";

  const parsedLanguage = DictateLanguageSchema.safeParse(languageInput);
  if (!parsedLanguage.success) {
    return NextResponse.json(
      { error: "Unsupported language code. Use en-IN, ta-IN, hi-IN, or auto." },
      { status: 400 },
    );
  }

  const filename =
    audioEntry instanceof File && audioEntry.name
      ? audioEntry.name
      : "voice-note.webm";

  try {
    const result = await transcribeWithDictate({
      audio: audioEntry,
      filename,
      language: parsedLanguage.data,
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
            : "Unexpected server error during voice transcription.",
      },
      { status: 502 },
    );
  }
}
