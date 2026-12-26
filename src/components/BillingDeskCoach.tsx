"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Loader2,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
} from "lucide-react";
import type { BriefLang, WorkbenchLineItem } from "@/components/AuditWorkspace";
import { formatINR, sumPaise } from "@/lib/money";

export interface BillingDeskCoachProps {
  flaggedItems: WorkbenchLineItem[];
  hospitalName: string;
  scenarioTitle?: string;
  language: BriefLang;
}

interface CoachSessionResponse {
  configured: boolean;
  reason?: string;
  error?: string;
  agentId?: string;
  sessionToken?: string;
  expiresAtIso?: string;
  systemContext?: string;
  fallbackScript?: string[];
  sdkPackage?: string;
}

export function BillingDeskCoach({
  flaggedItems,
  hospitalName,
  scenarioTitle,
  language,
}: BillingDeskCoachProps) {
  const [loading, setLoading] = useState(false);
  const [sessionData, setSessionData] = useState<CoachSessionResponse | null>(
    null,
  );
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | "all" | null>(null);

  // Mic rehearsal state (browser getUserMedia only; no static SDK import)
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);

  const totalFlaggedPaise = sumPaise(
    flaggedItems.map((item) => item.disputablePaise),
  );
  const sessionKey = `${language}|${hospitalName}|${scenarioTitle ?? ""}|${flaggedItems
    .map((i) => `${i.id}:${i.disputablePaise}`)
    .join(",")}`;

  const stopMicStream = useCallback(() => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
    }
    setMicActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopMicStream();
    };
  }, [stopMicStream]);

  const requestCoachSession = useCallback(
    async (signal?: AbortSignal) => {
      const res = await fetch("/api/coach/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal,
        body: JSON.stringify({
          flaggedItems: flaggedItems.map((item) => ({
            id: item.id,
            description: item.description,
            billedAmountPaise: item.billedAmountPaise,
            disputablePaise: item.disputablePaise,
            matchedRule: item.matchedRule,
            citation: item.citation,
          })),
          scenarioTitle,
          hospitalName,
          language,
        }),
      });

      const data = (await res.json()) as CoachSessionResponse;
      return { res, data };
    },
    [flaggedItems, hospitalName, scenarioTitle, language],
  );

  async function handleManualSync() {
    if (flaggedItems.length === 0) return;
    setLoading(true);
    setFetchError(null);
    try {
      const { res, data } = await requestCoachSession();
      if (res.ok || res.status === 503 || res.status === 502) {
        setSessionData(data);
        setLoadedKey(sessionKey);
        if (res.status === 502 && data.error) {
          setFetchError(data.error);
        }
        return;
      }
      throw new Error(data.error || "Unable to initialize pushback coach.");
    } catch (err) {
      setFetchError(
        err instanceof Error
          ? err.message
          : "Unable to connect to Billing Desk Coach.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (flaggedItems.length === 0) return;

    const controller = new AbortController();
    let cancelled = false;

    requestCoachSession(controller.signal)
      .then(({ res, data }) => {
        if (cancelled) return;
        if (res.ok || res.status === 503 || res.status === 502) {
          setSessionData(data);
          setLoadedKey(sessionKey);
          setFetchError(
            res.status === 502 && data.error ? data.error : null,
          );
          return;
        }
        setFetchError(data.error || "Unable to initialize pushback coach.");
        setLoadedKey(sessionKey);
      })
      .catch((err) => {
        if (cancelled) return;
        setFetchError(
          err instanceof Error
            ? err.message
            : "Unable to connect to Billing Desk Coach.",
        );
        setLoadedKey(sessionKey);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [flaggedItems.length, requestCoachSession, sessionKey]);

  const isBusy =
    loading || (flaggedItems.length > 0 && loadedKey !== sessionKey);

  async function handleToggleMicRehearsal() {
    setMicError(null);
    if (micActive) {
      stopMicStream();
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setMicError(
        "Microphone access is unavailable in this browser. Read the 3 verified pushback scripts below directly.",
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      setMicActive(true);
    } catch {
      setMicError(
        "Microphone permission denied. You can still rehearse using the 3 clause-cited scripts below.",
      );
    }
  }

  async function handleCopyScript(text: string, key: number | "all") {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(key);
      window.setTimeout(() => {
        setCopiedIdx((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      setMicError("Clipboard permission blocked by browser.");
    }
  }

  if (flaggedItems.length === 0) {
    return (
      <div className="border border-[#DCE3EB] bg-[#F6F8FA] p-6 text-center text-[12.5px] text-[#5B6F82]">
        Flag or confirm at least one disputable line item in the ledger to
        generate clause-cited Billing Desk pushback scripts.
      </div>
    );
  }

  const scripts = sessionData?.fallbackScript ?? [];
  const isConfigured = Boolean(
    sessionData?.configured && sessionData?.sessionToken,
  );

  return (
    <div className="space-y-3.5">
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#C9D3DE] bg-[#F6F8FA] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Radio
            className={`h-4 w-4 ${
              isConfigured ? "text-[#17663A]" : "text-[#FF5A36]"
            }`}
          />
          <div>
            <div className="text-[12px] font-semibold text-[#11161D]">
              Billing Desk Pushback Coach
            </div>
            <div className="font-mono text-[10.5px] tabular-nums text-[#5B6F82]">
              {flaggedItems.length} verified{" "}
              {flaggedItems.length === 1 ? "clause" : "clauses"} ·{" "}
              {formatINR(totalFlaggedPaise)} disputable
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isConfigured && (
            <button
              type="button"
              onClick={handleToggleMicRehearsal}
              className={`swiss-focus inline-flex cursor-pointer items-center gap-1.5 border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                micActive
                  ? "border-[#FF5A36] bg-[#FF5A36] text-white"
                  : "border-[#11161D] bg-[#11161D] text-white hover:bg-[#232D3B]"
              }`}
            >
              {micActive ? (
                <>
                  <MicOff className="h-3.5 w-3.5" />
                  Stop Mic Rehearsal
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5 text-[#FF5A36]" />
                  Mic Rehearsal
                </>
              )}
            </button>
          )}

          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleManualSync()}
            aria-label="Refresh coach session"
            className="swiss-focus inline-flex cursor-pointer items-center gap-1 border border-[#C9D3DE] bg-white px-2.5 py-1 text-[11px] font-medium text-[#11161D] hover:border-[#11161D] disabled:opacity-50"
          >
            {isBusy ? (
              <Loader2 className="h-3 w-3 animate-spin text-[#FF5A36]" />
            ) : (
              <RefreshCw className="h-3 w-3 text-[#5B6F82]" />
            )}
            Sync
          </button>
        </div>
      </div>

      {/* Live Connection State vs Calm 503 Fallback Banner */}
      {isConfigured ? (
        <div className="border border-[#BCE3CA] bg-[#EFFAF3] px-3.5 py-2.5 text-[12px] text-[#11161D]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-medium text-[#17663A]">
              <span className="h-2 w-2 rounded-full bg-[#17663A]" />
              <span>
                Live Coach Connected · Agent{" "}
                <span className="font-mono">{sessionData?.agentId}</span>
              </span>
            </div>
            {sessionData?.expiresAtIso && (
              <span className="font-mono text-[10px] text-[#334659]">
                Session active
              </span>
            )}
          </div>
          <p className="mt-1 text-[11.5px] text-[#334659]">
            {micActive
              ? "Microphone live for counter rehearsal. Read or adapt any of the 3 verified scripts below."
              : "Toggle Mic Rehearsal above to practice your counter conversation, or read the 3 verified scripts below."}
          </p>
        </div>
      ) : (
        <div className="border border-[#C9D3DE] bg-white px-3.5 py-2.5 text-[12px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#11161D]">
              Script Mode · Deterministic IRDAI/NPPA Pushback
            </span>
            <span className="border border-[#DCE3EB] bg-[#F6F8FA] px-2 py-0.5 font-mono text-[10px] text-[#5B6F82]">
              Offline Ready
            </span>
          </div>
          <p className="mt-1 text-[11.5px] text-[#5B6F82]">
            Add <code className="font-mono text-[#11161D]">SARVAM_COACH_AGENT_ID</code>{" "}
            to enable live voice rehearsal.
          </p>
        </div>
      )}

      {(fetchError || micError) && (
        <div className="border border-[#FFC7B8] bg-[#FFF1ED] px-3 py-2 text-[11.5px] text-[#334659]">
          {fetchError || micError}
        </div>
      )}

      {/* 3 Clause-Cited Billing Desk Pushback Scripts */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#5B6F82]">
            Billing Desk Pushback Scripts ({scripts.length})
          </span>
          {scripts.length > 0 && (
            <button
              type="button"
              onClick={() => void handleCopyScript(scripts.join("\n\n"), "all")}
              className="swiss-focus inline-flex cursor-pointer items-center gap-1 font-mono text-[10.5px] font-medium text-[#334659] hover:text-[#11161D]"
            >
              {copiedIdx === "all" ? (
                <>
                  <Check className="h-3 w-3 text-[#17663A]" />
                  <span className="text-[#17663A]">Copied All ✓</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Copy All 3</span>
                </>
              )}
            </button>
          )}
        </div>

        {isBusy && scripts.length === 0 ? (
          <div className="space-y-2">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-16 animate-pulse border border-[#DCE3EB] bg-[#F6F8FA]"
              />
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {scripts.map((line, index) => (
              <div
                key={index}
                className="border border-[#C9D3DE] bg-white p-3 transition-colors hover:border-[#11161D]"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 shrink-0 bg-[#11161D] px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-white">
                      0{index + 1}
                    </span>
                    <p className="text-[12px] leading-relaxed text-[#11161D]">
                      {line}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyScript(line, index)}
                    aria-label={`Copy pushback line ${index + 1}`}
                    className="swiss-focus shrink-0 cursor-pointer border border-[#DCE3EB] bg-[#F6F8FA] p-1 text-[#5B6F82] hover:border-[#11161D] hover:text-[#11161D]"
                  >
                    {copiedIdx === index ? (
                      <Check className="h-3.5 w-3.5 text-[#17663A]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
