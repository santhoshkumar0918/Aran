import { z } from "zod";
import { SarvamApiError, SarvamConfigError } from "@/lib/server/sarvam-doc-ai";

const DEFAULT_BASE_URL = "https://api.sarvam.ai";
const VOICE_TIMEOUT_MS = 45_000;

export const MAX_DICTATE_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MiB

export const ARAN_TPA_VOCABULARY = [
  "Medi Assist",
  "Vidal Health",
  "Raksha TPA",
  "FHPL",
  "MDIndia",
  "Paramount",
  "IRDAI",
  "Bima Bharosa",
  "NPPA",
] as const;

export const DictateLanguageSchema = z.enum(["en-IN", "ta-IN", "hi-IN", "auto"]);
export type DictateLanguage = z.infer<typeof DictateLanguageSchema>;

export const SpeakLanguageSchema = z.enum(["ta-IN", "hi-IN", "en-IN"]);
export type SpeakLanguage = z.infer<typeof SpeakLanguageSchema>;

export const BULBUL_DEFAULT_SPEAKERS: Record<SpeakLanguage, string> = {
  "en-IN": "simran_en_customer",
  "ta-IN": "simran_ta_conversational",
  "hi-IN": "simran_hi_narration",
};

export interface DictateResult {
  rawTranscript: string;
  cleanedTranscript: string;
  language: string;
}

export interface SpeakResult {
  audioBase64: string;
  mimeType: string;
  language: SpeakLanguage;
  charCount: number;
}

interface SarvamDictateResponse {
  transcript?: string;
  raw_transcript?: string;
  text?: string;
  cleaned_transcript?: string;
  language_code?: string;
  language?: string;
}

interface SarvamTtsResponse {
  audios?: string[];
  audio?: string;
  mime_type?: string;
}

function getSarvamConfig(): { apiKey: string; baseUrl: string } {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey || apiKey === "your_indus_api_key_here") {
    throw new SarvamConfigError(
      "SARVAM_API_KEY is not configured on the server. Add your Sarvam API key to .env.local and restart the dev server.",
    );
  }
  const baseUrl = (process.env.SARVAM_API_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");
  return { apiKey, baseUrl };
}

/**
 * Transcribes short patient/family voice context via Sarvam Dictate (`dictate-v1`)
 * with preloaded Indian TPA & IRDAI/NPPA domain vocabulary.
 */
export async function transcribeWithDictate(params: {
  audio: Blob;
  filename?: string;
  language?: DictateLanguage;
}): Promise<DictateResult> {
  const { apiKey, baseUrl } = getSarvamConfig();
  const languageCode = params.language ?? "auto";
  const filename = params.filename?.trim() || "voice-note.webm";

  const form = new FormData();
  form.append("file", params.audio, filename);
  form.append("model", "dictate-v1");
  form.append("language_code", languageCode);
  form.append(
    "vocabulary",
    JSON.stringify(ARAN_TPA_VOCABULARY.map((word) => ({ word }))),
  );

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), VOICE_TIMEOUT_MS);

  try {
    const response = await fetch(`${baseUrl}/v2/dictate`, {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
      },
      body: form,
      signal: controller.signal,
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new SarvamApiError(
        `Sarvam Dictate failed with status ${response.status}.`,
        response.status,
        text.slice(0, 500),
      );
    }

    const data = (await response.json()) as SarvamDictateResponse;
    const rawTranscript = (
      data.transcript ??
      data.raw_transcript ??
      data.text ??
      ""
    ).trim();
    const cleanedTranscript = (
      data.text ??
      data.cleaned_transcript ??
      rawTranscript
    ).trim();

    if (!rawTranscript && !cleanedTranscript) {
      throw new SarvamApiError(
        "Sarvam Dictate returned an empty transcript.",
        502,
        data,
      );
    }

    return {
      rawTranscript,
      cleanedTranscript,
      language: data.language_code ?? data.language ?? languageCode,
    };
  } catch (error) {
    if (error instanceof SarvamConfigError || error instanceof SarvamApiError) {
      throw error;
    }
    if (error instanceof Error && error.name === "AbortError") {
      throw new SarvamApiError("Sarvam Dictate request timed out.", 504);
    }
    throw new SarvamApiError(
      error instanceof Error ? error.message : "Failed to call Sarvam Dictate.",
      502,
    );
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Synthesizes plain-language family audio briefs via Sarvam Bulbul v4 Flash.
 */
export async function synthesizeWithBulbul(params: {
  text: string;
  language: SpeakLanguage;
  speaker?: string;
}): Promise<SpeakResult> {
  const { apiKey, baseUrl } = getSarvamConfig();
  const speaker = params.speaker?.trim() || BULBUL_DEFAULT_SPEAKERS[params.language];

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), VOICE_TIMEOUT_MS);

  try {
    const response = await fetch(`${baseUrl}/text-to-speech`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": apiKey,
      },
      body: JSON.stringify({
        text: params.text,
        target_language_code: params.language,
        model: "bulbul:v4-flash",
        speaker,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new SarvamApiError(
        `Sarvam Bulbul TTS failed with status ${response.status}.`,
        response.status,
        text.slice(0, 500),
      );
    }

    const data = (await response.json()) as SarvamTtsResponse;
    const audioBase64 = (data.audios?.[0] ?? data.audio ?? "").trim();

    if (!audioBase64) {
      throw new SarvamApiError(
        "Sarvam Bulbul TTS returned no audio payload.",
        502,
        data,
      );
    }

    return {
      audioBase64,
      mimeType: data.mime_type || "audio/wav",
      language: params.language,
      charCount: params.text.length,
    };
  } catch (error) {
    if (error instanceof SarvamConfigError || error instanceof SarvamApiError) {
      throw error;
    }
    if (error instanceof Error && error.name === "AbortError") {
      throw new SarvamApiError("Sarvam Bulbul TTS request timed out.", 504);
    }
    throw new SarvamApiError(
      error instanceof Error ? error.message : "Failed to call Sarvam Bulbul TTS.",
      502,
    );
  } finally {
    clearTimeout(timeout);
  }
}
