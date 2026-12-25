"use client";

import { useEffect, useRef, useState } from "react";
import {
  FileUp,
  Loader2,
  Mic,
  Square,
  X,
} from "lucide-react";
import type { SupportedLanguage } from "@/lib/types";

export interface ScenarioOption {
  id: string;
  label: string;
  sublabel?: string;
}

export interface IntakeStripProps {
  scenarios: ReadonlyArray<ScenarioOption>;
  activeScenarioId: string | null;
  onSelectScenario: (scenarioId: string) => void;
  onUploadFile: (file: File, language: SupportedLanguage) => void;
  isUploading: boolean;
  uploadedFilename: string | null;
  onDictateAudio: (audioBlob: Blob, language: SupportedLanguage) => Promise<void>;
  isDictating: boolean;
  voiceContextText: string | null;
  voiceError: string | null;
  onClearVoiceContext: () => void;
  onDismissVoiceError: () => void;
}

const UPLOAD_LANGUAGES: ReadonlyArray<{
  value: SupportedLanguage;
  label: string;
}> = [
  { value: "en-IN", label: "en-IN" },
  { value: "ta-IN", label: "ta-IN" },
  { value: "hi-IN", label: "hi-IN" },
];

export function IntakeStrip({
  scenarios,
  activeScenarioId,
  onSelectScenario,
  onUploadFile,
  isUploading,
  uploadedFilename,
  onDictateAudio,
  isDictating,
  voiceContextText,
  voiceError,
  onClearVoiceContext,
  onDismissVoiceError,
}: IntakeStripProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const [isDragging, setIsDragging] = useState(false);
  const [uploadLang, setUploadLang] = useState<SupportedLanguage>("en-IN");
  const [localError, setLocalError] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function handleFileSelected(file: File | undefined | null) {
    if (!file) return;
    setLocalError(null);

    const allowedTypes = new Set([
      "application/pdf",
      "image/png",
      "image/jpeg",
      "image/jpg",
    ]);
    const lowerName = file.name.toLowerCase();
    const hasValidExtension =
      lowerName.endsWith(".pdf") ||
      lowerName.endsWith(".png") ||
      lowerName.endsWith(".jpg") ||
      lowerName.endsWith(".jpeg");

    if (!allowedTypes.has(file.type) && !hasValidExtension) {
      setLocalError("Unsupported format. Upload a PDF, PNG, or JPG hospital bill.");
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setLocalError("File exceeds 25 MB limit.");
      return;
    }

    onUploadFile(file, uploadLang);
  }

  async function handleToggleRecording() {
    setLocalError(null);
    onDismissVoiceError();

    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setLocalError(
        "Microphone capture is unavailable in this browser. Select a scenario or upload a PDF/image instead.",
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mimeType });
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        if (blob.size > 0) {
          void onDictateAudio(blob, uploadLang);
        }
      };

      recorder.start();
      setIsRecording(true);
    } catch {
      setLocalError(
        "Microphone permission denied or unavailable. You can still run any scenario or upload a bill.",
      );
    }
  }

  const inlineNotice = localError || voiceError;

  return (
    <section
      aria-label="Bill Intake and Demo Scenarios"
      className="swiss-paper p-3 sm:p-4"
    >
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-center">
        {/* Part 1: Compact File Dropzone + Language + Mic */}
        <div className="flex flex-wrap items-stretch gap-2 lg:col-span-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFileSelected(e.dataTransfer.files?.[0]);
            }}
            onClick={() => !isUploading && fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && !isUploading) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`swiss-focus flex min-w-[210px] flex-1 cursor-pointer items-center gap-2.5 border border-dashed px-3 py-2 transition-colors ${
              isDragging
                ? "border-[#FF5A36] bg-[#FFF1ED]"
                : "border-[#94A3B8] bg-[#F6F8FA] hover:border-[#11161D] hover:bg-white"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,image/png,image/jpeg,application/pdf"
              className="hidden"
              onChange={(e) => {
                handleFileSelected(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {isUploading ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#FF5A36]" />
            ) : (
              <FileUp className="h-4 w-4 shrink-0 text-[#11161D]" />
            )}
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-[12px] font-semibold text-[#11161D]">
                {isUploading
                  ? "Extracting with Document AI…"
                  : uploadedFilename
                    ? uploadedFilename
                    : "Upload Bill (PDF / PNG / JPG)"}
              </div>
              <div className="text-[10.5px] text-[#5B6F82]">
                Drop file or click · Vision 2.1 grounded
              </div>
            </div>
          </div>

          {/* Explicit BCP-47 Bill Language Selector */}
          <label className="flex flex-col justify-center border border-[#C9D3DE] bg-[#F6F8FA] px-2 py-1">
            <span className="text-[9px] font-semibold uppercase tracking-[0.06em] text-[#5B6F82]">
              OCR Lang
            </span>
            <select
              value={uploadLang}
              onChange={(e) => setUploadLang(e.target.value as SupportedLanguage)}
              aria-label="Document OCR Language"
              className="swiss-focus bg-transparent font-mono text-[11px] font-medium text-[#11161D] focus:outline-none"
            >
              {UPLOAD_LANGUAGES.map((lang) => (
                <option key={lang.value} value={lang.value}>
                  {lang.label}
                </option>
              ))}
            </select>
          </label>

          {/* Optional Microphone / Voice Context Button */}
          <button
            type="button"
            disabled={isDictating}
            onClick={handleToggleRecording}
            title="Record optional TPA / discharge context via Sarvam Dictate"
            className={`swiss-focus inline-flex cursor-pointer items-center gap-1.5 border px-2.5 py-2 text-[11.5px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
              isRecording
                ? "border-[#FF5A36] bg-[#FF5A36] text-white"
                : "border-[#C9D3DE] bg-white text-[#11161D] hover:border-[#11161D]"
            }`}
          >
            {isDictating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FF5A36]" />
            ) : isRecording ? (
              <Square className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Mic className="h-3.5 w-3.5 text-[#334659]" />
            )}
            <span className="hidden sm:inline">
              {isDictating
                ? "Transcribing…"
                : isRecording
                  ? "Stop"
                  : "Voice Note"}
            </span>
          </button>
        </div>

        {/* Part 2: 3 Segmented Scenario Selector Buttons */}
        <div className="lg:col-span-7">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#5B6F82]">
                Verified Audit Scenarios
              </span>
              <span className="font-mono text-[10px] text-[#5B6F82]">
                Click to inspect 3-band Prism + IRDAI/NPPA ledger
              </span>
            </div>
            <div
              className="grid grid-cols-1 divide-y divide-[#C9D3DE] border border-[#C9D3DE] sm:grid-cols-3 sm:divide-x sm:divide-y-0"
              role="group"
              aria-label="Demo Audit Scenarios"
            >
              {scenarios.map((scenario) => {
                const active = activeScenarioId === scenario.id;
                return (
                  <button
                    key={scenario.id}
                    type="button"
                    onClick={() => onSelectScenario(scenario.id)}
                    className={`swiss-focus relative flex cursor-pointer flex-col px-3 py-2 text-left transition-colors ${
                      active
                        ? "bg-[#11161D] text-white"
                        : "bg-[#F6F8FA] text-[#11161D] hover:bg-white"
                    }`}
                  >
                    {active && (
                      <span
                        className="absolute inset-x-0 top-0 h-[2px] bg-[#FF5A36]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="text-[12px] font-semibold leading-snug">
                      {scenario.label}
                    </span>
                    {scenario.sublabel && (
                      <span
                        className={`mt-0.5 truncate text-[10.5px] ${
                          active ? "text-[#CBD5E1]" : "text-[#5B6F82]"
                        }`}
                      >
                        {scenario.sublabel}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Optional Voice Context Chip or Inline Error */}
      {(voiceContextText || inlineNotice) && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE3EB] pt-2.5 text-[12px]">
          {voiceContextText ? (
            <div className="flex flex-1 items-center justify-between gap-2 border border-[#C9D3DE] bg-[#F6F8FA] px-3 py-1.5">
              <div className="min-w-0">
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wide text-[#5B6F82]">
                  Voice Context:{" "}
                </span>
                <span className="text-[#11161D]">{voiceContextText}</span>
              </div>
              <button
                type="button"
                onClick={onClearVoiceContext}
                aria-label="Clear voice context"
                className="swiss-focus shrink-0 text-[#5B6F82] hover:text-[#11161D]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {inlineNotice ? (
            <div className="flex flex-1 items-center justify-between gap-2 border border-[#FFC7B8] bg-[#FFF1ED] px-3 py-1.5 text-[#334659]">
              <span>{inlineNotice}</span>
              <button
                type="button"
                onClick={() => {
                  setLocalError(null);
                  onDismissVoiceError();
                }}
                aria-label="Dismiss notice"
                className="swiss-focus shrink-0 text-[#5B6F82] hover:text-[#11161D]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
