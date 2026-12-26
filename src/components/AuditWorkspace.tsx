"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDownRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Info,
  Lock,
  Pause,
  Play,
  Radio,
  Scale,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import {
  BillProofViewer,
  type RawPreviewData,
} from "@/components/BillProofViewer";
import { BillingDeskCoach } from "@/components/BillingDeskCoach";
import { EscalationPanel } from "@/components/EscalationPanel";
import {
  RBI_DARK_PATTERN_RULES,
  RBI_PACK_META,
  type RulePackId,
} from "@/lib/audit/rule-engine";
import { formatINR } from "@/lib/money";

export type AuditBand = "auto_flag" | "human_check" | "excluded";
export type HumanDecision = "confirmed_disputable" | "kept_excluded" | null;
export type PacketType =
  | "hospital_desk"
  | "gro_complaint"
  | "bima_bharosa"
  | "ombudsman";
export type BriefLang = "en" | "ta" | "hi";
export type ActionPanelTab = "packet" | "coach";

export interface WorkbenchLineItem {
  id: string;
  description: string;
  category?: string;
  quantity: number;
  billedAmountPaise: number;
  disallowedAmountPaise: number;
  disputablePaise: number;
  band: AuditBand;
  userDecision: HumanDecision;
  prismConfidence: number | null;
  matchedRule: string;
  citation: string;
  explanation: string;
  pageNum?: number;
  bbox?: {
    pageNum: number;
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface AuditWorkspaceProps {
  activePack: RulePackId;
  items: WorkbenchLineItem[];
  activeItemId: string | null;
  onSelectItem: (id: string | null) => void;
  hospitalName: string;
  patientName: string | null;
  policyNumber: string | null;
  tpaName: string | null;
  claimNumber: string | null;
  billNumber: string | null;
  admissionDate: string | null;
  dischargeDate: string | null;
  pageCount: number;
  totalBilledPaise: number;
  totalDisallowedPaise: number;
  flaggedDisputablePaise: number;
  rawPreview: RawPreviewData | null;
  isLiveUpload: boolean;
  scenarioTitle?: string;
  filedDateIso: string;
  onChangeFiledDateIso: (nextDateIso: string) => void;
  isLoading: boolean;
  loadingLabel?: string;
  errorBanner: string | null;
  prismWarning?: string | null;
  onDismissError: () => void;
  onDismissPrismWarning?: () => void;
  onDecideHumanCheck: (id: string, decision: HumanDecision) => void;
  // Audio Brief
  audioLang: BriefLang;
  onChangeAudioLang: (lang: BriefLang) => void;
  audioSummaryText: string;
  audioLoading: boolean;
  audioError: string | null;
  audioBase64: string | null;
  audioMimeType: string | null;
  onRequestAudio: (lang: BriefLang) => void;
  // Dispute Packet
  activePacketTab: PacketType;
  onChangePacketTab: (tab: PacketType) => void;
  draftLetters: Partial<Record<PacketType, string>>;
  draftSourceNote: Partial<Record<PacketType, string>>;
  draftLoading: boolean;
  draftError: string | null;
  onGeneratePacket: (packetType: PacketType) => void;
}

const PACKET_TABS: ReadonlyArray<{
  id: PacketType;
  label: string;
  sublabel: string;
}> = [
  { id: "hospital_desk", label: "Hospital Desk", sublabel: "Billing Pushback" },
  { id: "gro_complaint", label: "GRO · 14d", sublabel: "Insurer Grievance" },
  { id: "bima_bharosa", label: "Bima Bharosa", sublabel: "IRDAI Portal" },
  { id: "ombudsman", label: "Ombudsman · ₹50L", sublabel: "Binding Award" },
];

const LANG_OPTIONS: ReadonlyArray<{ id: BriefLang; label: string }> = [
  { id: "en", label: "EN" },
  { id: "ta", label: "தமிழ்" },
  { id: "hi", label: "हिन्दी" },
];

const PLAYBACK_SPEEDS: ReadonlyArray<1 | 0.85> = [1, 0.85];

function effectiveStatus(item: WorkbenchLineItem) {
  if (item.band === "auto_flag") {
    return {
      key: "auto_flag" as const,
      label: "Auto-Flagged",
      pillClass: "border-[#FFC7B8] bg-[#FFF1ED] text-[#C83416]",
      dotClass: "bg-[#FF5A36]",
    };
  }
  if (item.band === "human_check") {
    if (item.userDecision === "confirmed_disputable") {
      return {
        key: "confirmed" as const,
        label: "Confirmed",
        pillClass: "border-[#FFC7B8] bg-[#FFF1ED] text-[#C83416]",
        dotClass: "bg-[#FF5A36]",
      };
    }
    if (item.userDecision === "kept_excluded") {
      return {
        key: "kept" as const,
        label: "Kept Standard",
        pillClass: "border-[#C9D3DE] bg-[#EDF1F5] text-[#5B6F82]",
        dotClass: "bg-[#5B6F82]",
      };
    }
    return {
      key: "pending_check" as const,
      label: "Check Needed",
      pillClass: "border-[#11161D] bg-white text-[#11161D]",
      dotClass: "bg-[#11161D]",
    };
  }
  return {
    key: "excluded" as const,
    label: "Excluded",
    pillClass: "border-[#DCE3EB] bg-[#F6F8FA] text-[#5B6F82]",
    dotClass: "bg-[#94A3B8]",
  };
}

export function AuditWorkspace({
  activePack,
  items,
  activeItemId,
  onSelectItem,
  hospitalName,
  patientName,
  policyNumber,
  tpaName,
  claimNumber,
  billNumber,
  admissionDate,
  dischargeDate,
  pageCount,
  totalBilledPaise,
  totalDisallowedPaise,
  flaggedDisputablePaise,
  rawPreview,
  isLiveUpload,
  scenarioTitle,
  filedDateIso,
  onChangeFiledDateIso,
  isLoading,
  loadingLabel = "Running deterministic rule engine & Sarvam Prism adjudication…",
  errorBanner,
  prismWarning = null,
  onDismissError,
  onDismissPrismWarning,
  onDecideHumanCheck,
  audioLang,
  onChangeAudioLang,
  audioSummaryText,
  audioLoading,
  audioError,
  audioBase64,
  audioMimeType,
  onRequestAudio,
  activePacketTab,
  onChangePacketTab,
  draftLetters,
  draftSourceNote,
  draftLoading,
  draftError,
  onGeneratePacket,
}: AuditWorkspaceProps) {
  const [highlightedRowId, setHighlightedRowId] = useState<string | null>(null);
  const [copiedTab, setCopiedTab] = useState<PacketType | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [playbackRate, setPlaybackRate] = useState<1 | 0.85>(1);
  const [actionTab, setActionTab] = useState<ActionPanelTab>("packet");
  const [showRbiCatalog, setShowRbiCatalog] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const pendingCheckItems = items.filter(
    (item) => item.band === "human_check" && item.userDecision === null,
  );
  const flaggedItems = items.filter(
    (item) =>
      item.band === "auto_flag" ||
      (item.band === "human_check" &&
        item.userDecision === "confirmed_disputable"),
  );
  const firstPendingItem = pendingCheckItems[0] ?? null;
  const exportLocked = pendingCheckItems.length > 0;

  const activeLetter = draftLetters[activePacketTab] ?? "";
  const activeNote = draftSourceNote[activePacketTab] ?? null;

  // Clean up audio element when base64 changes or unmounts
  useEffect(() => {
    if (!audioBase64) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      return;
    }

    const mime = audioMimeType || "audio/wav";
    const audio = new Audio(`data:${mime};base64,${audioBase64}`);
    audio.playbackRate = playbackRate;
    audioRef.current = audio;

    const handlePlay = () => {
      setPlaybackError(null);
      setIsPlaying(true);
    };
    const handlePause = () => setIsPlaying(false);
    const handleEnded = () => setIsPlaying(false);
    const handleError = () => {
      setIsPlaying(false);
      setPlaybackError("Unable to decode returned audio stream in this browser.");
    };

    audio.addEventListener("play", handlePlay);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("error", handleError);

    audio.play().catch(() => {
      setIsPlaying(false);
    });

    return () => {
      audio.pause();
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("error", handleError);
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
    };
  }, [audioBase64, audioMimeType, playbackRate]);

  const effectiveIsPlaying = Boolean(audioBase64) && isPlaying;

  function handleChangePlaybackRate(nextRate: 1 | 0.85) {
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  }

  function handleJumpToFirstPending() {
    if (!firstPendingItem) return;
    onSelectItem(firstPendingItem.id);
    const el = document.getElementById(`audit-row-${firstPendingItem.id}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    setHighlightedRowId(firstPendingItem.id);
    window.setTimeout(() => {
      setHighlightedRowId((prev) =>
        prev === firstPendingItem.id ? null : prev,
      );
    }, 1800);
  }

  function handleAudioAction() {
    setPlaybackError(null);
    if (audioBase64 && audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
      if (effectiveIsPlaying) {
        audioRef.current.pause();
      } else {
        audioRef.current
          .play()
          .catch(() => setPlaybackError("Browser blocked audio playback."));
      }
      return;
    }
    onRequestAudio(audioLang);
  }

  async function handleCopyLetter() {
    if (!activeLetter) return;
    try {
      await navigator.clipboard.writeText(activeLetter);
      setCopiedTab(activePacketTab);
      window.setTimeout(() => {
        setCopiedTab((prev) => (prev === activePacketTab ? null : prev));
      }, 2000);
    } catch {
      setPlaybackError("Clipboard write blocked by browser permissions.");
    }
  }

  return (
    <section className="space-y-4">
      {/* Top Inline Error Banner */}
      {errorBanner && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 border border-[#FFC7B8] bg-[#FFF1ED] px-4 py-3 text-[13px] text-[#11161D]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF5A36]" />
            <div>
              <span className="font-semibold">Audit Notice: </span>
              <span className="text-[#334659]">{errorBanner}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error"
            className="swiss-focus shrink-0 p-0.5 text-[#5B6F82] hover:text-[#11161D]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Non-blocking Prism Degraded Fallback Banner */}
      {prismWarning && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 border border-[#C9D3DE] bg-[#F6F8FA] px-4 py-2.5 text-[12.5px] text-[#11161D]"
        >
          <div className="flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#334659]" />
            <span className="text-[#334659]">{prismWarning}</span>
          </div>
          {onDismissPrismWarning && (
            <button
              type="button"
              onClick={onDismissPrismWarning}
              aria-label="Dismiss warning"
              className="swiss-focus shrink-0 p-0.5 text-[#5B6F82] hover:text-[#11161D]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {/* Calm Skeleton Loading State */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="border border-[#11161D] bg-[#11161D] p-3 lg:col-span-5">
            <div className="mb-3 h-4 w-40 animate-pulse bg-[#1A222D]" />
            <div className="aspect-[1/1.22] w-full animate-pulse bg-[#FFFFFF]/90" />
          </div>
          <div className="space-y-5 lg:col-span-7">
            <div className="swiss-paper p-5">
              <div className="mb-4 flex items-center justify-between border-b border-[#C9D3DE] pb-3">
                <div className="h-4 w-48 animate-pulse bg-[#E6EBF0]" />
                <span className="font-mono text-[11px] text-[#5B6F82]">
                  {loadingLabel}
                </span>
              </div>
              <div className="space-y-3">
                {[0, 1, 2, 3, 4, 5].map((idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-3 border-b border-[#EEF2F6] pb-3"
                  >
                    <div className="col-span-5 h-4 animate-pulse bg-[#E6EBF0]" />
                    <div className="col-span-3 h-4 animate-pulse bg-[#EDF1F5]" />
                    <div className="col-span-2 h-4 animate-pulse bg-[#E6EBF0]" />
                    <div className="col-span-2 h-4 animate-pulse bg-[#EDF1F5]" />
                  </div>
                ))}
              </div>
            </div>
            <div className="swiss-paper p-5">
              <div className="mb-3 h-4 w-44 animate-pulse bg-[#E6EBF0]" />
              <div className="h-32 w-full animate-pulse bg-[#F6F8FA]" />
            </div>
          </div>
        </div>
      ) : (
        /* IMPORTANT: Never place overflow:hidden on ancestors of sticky BillProofViewer */
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* LEFT (5 cols): Sticky Grounded Bill Proof Viewer */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 lg:self-start">
            <BillProofViewer
              items={items}
              activeItemId={activeItemId}
              onSelectItem={onSelectItem}
              hospitalName={hospitalName}
              patientName={patientName}
              policyNumber={policyNumber}
              tpaName={tpaName}
              claimNumber={claimNumber}
              billNumber={billNumber}
              admissionDate={admissionDate}
              dischargeDate={dischargeDate}
              pageCount={pageCount}
              totalBilledPaise={totalBilledPaise}
              totalDisallowedPaise={totalDisallowedPaise}
              flaggedDisputablePaise={flaggedDisputablePaise}
              pendingCheckCount={pendingCheckItems.length}
              firstPendingItemId={firstPendingItem?.id ?? null}
              rawPreview={rawPreview}
              isLiveUpload={isLiveUpload}
            />
          </div>

          {/* RIGHT (7 cols): Line-Item Audit Ledger + Audio Brief + Action/Escalation/Coach Panel */}
          <div className="space-y-5 lg:col-span-7">
            {/* 1. Line-Item Audit Ledger */}
            <div className="swiss-paper overflow-x-clip">
              <div className="swiss-hairline-b flex flex-wrap items-center justify-between gap-2 bg-[#F6F8FA] px-4 py-3">
                <div>
                  <h2 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#11161D]">
                    {activePack === "rbi_preview"
                      ? "RBI Dark-Pattern Statement Ledger"
                      : "Line-Item Audit Ledger"}
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[#5B6F82]">
                    {hospitalName}
                    {tpaName ? ` · TPA: ${tpaName}` : ""}
                    {billNumber ? ` · Ref ${billNumber}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-[#334659]">
                  <span>{items.length} items</span>
                  {pendingCheckItems.length > 0 && (
                    <span className="border border-[#11161D] bg-white px-2 py-0.5 font-medium text-[#11161D]">
                      {pendingCheckItems.length} check needed
                    </span>
                  )}
                </div>
              </div>

              {items.length === 0 ? (
                <div className="px-6 py-12 text-center text-[13px] text-[#5B6F82]">
                  Upload a hospital bill or select one of the three audit
                  scenarios above to inspect line-by-line IRDAI &amp; NPPA
                  findings.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="swiss-hairline-b bg-white text-[10px] font-semibold uppercase tracking-[0.08em] text-[#5B6F82]">
                        <th className="px-4 py-2.5">Line Item &amp; Citation</th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-3 py-2.5 text-right">Billed</th>
                        <th className="px-4 py-2.5 text-right">Disputable</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE3EB] text-[13px]">
                      {items.map((item) => {
                        const status = effectiveStatus(item);
                        const isHighlighted =
                          activeItemId === item.id ||
                          highlightedRowId === item.id;
                        const isPendingCheck =
                          item.band === "human_check" &&
                          item.userDecision === null;
                        const effectiveDisputable =
                          item.band === "auto_flag" ||
                          (item.band === "human_check" &&
                            item.userDecision !== "kept_excluded")
                            ? item.disputablePaise
                            : 0;

                        return (
                          <tr
                            key={item.id}
                            id={`audit-row-${item.id}`}
                            onMouseEnter={() => onSelectItem(item.id)}
                            onMouseLeave={() => {
                              if (activeItemId === item.id) onSelectItem(null);
                            }}
                            onClick={() => onSelectItem(item.id)}
                            className={`cursor-pointer transition-colors ${
                              isHighlighted
                                ? "bg-[#FFF1ED]"
                                : isPendingCheck
                                  ? "bg-[#F9FAFB]"
                                  : "bg-white hover:bg-[#F6F8FA]"
                            }`}
                          >
                            {/* Description + Rule + Citation */}
                            <td className="px-4 py-3 align-top">
                              <div className="font-medium text-[#11161D]">
                                {item.description}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className="border border-[#C9D3DE] bg-[#F6F8FA] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#334659]">
                                  {item.matchedRule}
                                  {item.prismConfidence !== null &&
                                    ` · p=${item.prismConfidence.toFixed(2)}`}
                                </span>
                                {item.pageNum ? (
                                  <span className="font-mono text-[10px] tabular-nums text-[#5B6F82]">
                                    p.{item.pageNum}
                                  </span>
                                ) : null}
                                <span className="text-[#5B6F82]">
                                  {item.citation}
                                </span>
                              </div>
                              {item.explanation && (
                                <p className="mt-1 text-[11.5px] leading-snug text-[#5B6F82]">
                                  {item.explanation}
                                </p>
                              )}

                              {/* 1-Tap Confirm / Keep controls for human_check */}
                              {item.band === "human_check" && (
                                <div
                                  className="mt-2.5 flex flex-wrap items-center gap-2"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {item.userDecision === null ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onDecideHumanCheck(
                                            item.id,
                                            "confirmed_disputable",
                                          )
                                        }
                                        className="swiss-focus inline-flex cursor-pointer items-center gap-1 border border-[#FF5A36] bg-[#FF5A36] px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#E54826]"
                                      >
                                        <Check className="h-3 w-3" />
                                        Confirm Disputable
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onDecideHumanCheck(
                                            item.id,
                                            "kept_excluded",
                                          )
                                        }
                                        className="swiss-focus inline-flex cursor-pointer items-center gap-1 border border-[#C9D3DE] bg-white px-2.5 py-1 text-[11px] font-medium text-[#334659] transition-colors hover:border-[#11161D] hover:text-[#11161D]"
                                      >
                                        Keep Excluded
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onDecideHumanCheck(item.id, null)
                                      }
                                      className="swiss-focus cursor-pointer text-[11px] font-medium text-[#5B6F82] underline underline-offset-2 hover:text-[#11161D]"
                                    >
                                      Reset decision
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>

                            {/* Status Pill */}
                            <td className="px-3 py-3 align-top whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 border px-2 py-0.5 text-[11px] font-medium ${status.pillClass}`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${status.dotClass}`}
                                  aria-hidden="true"
                                />
                                {status.label}
                              </span>
                            </td>

                            {/* Billed */}
                            <td className="px-3 py-3 text-right align-top font-mono text-[12.5px] tabular-nums text-[#334659] whitespace-nowrap">
                              {formatINR(item.billedAmountPaise)}
                            </td>

                            {/* Disputable */}
                            <td
                              className={`px-4 py-3 text-right align-top font-mono text-[12.5px] font-semibold tabular-nums whitespace-nowrap ${
                                effectiveDisputable > 0
                                  ? item.band === "human_check" &&
                                    item.userDecision === null
                                    ? "text-[#11161D]"
                                    : "text-[#FF5A36]"
                                  : "text-[#94A3B8]"
                              }`}
                            >
                              {effectiveDisputable > 0
                                ? formatINR(effectiveDisputable)
                                : "₹0"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* RBI Dark Pattern Rule Pack Catalog Inspector (when activePack === "rbi_preview") */}
              {activePack === "rbi_preview" && (
                <div className="border-t border-[#C9D3DE] bg-[#F6F8FA] px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => setShowRbiCatalog((prev) => !prev)}
                    className="swiss-focus flex w-full cursor-pointer items-center justify-between text-left"
                  >
                    <div className="text-[11.5px] font-semibold text-[#11161D]">
                      Inspect RBI Jan 1, 2027 Rule Pack (
                      {RBI_DARK_PATTERN_RULES.length} rules · v
                      {RBI_PACK_META.version})
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#5B6F82]">
                      {showRbiCatalog ? "Hide" : "Show"}
                      {showRbiCatalog ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </span>
                  </button>

                  {showRbiCatalog && (
                    <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {RBI_DARK_PATTERN_RULES.map((rule) => (
                        <div
                          key={rule.id}
                          className="border border-[#DCE3EB] bg-white p-2.5 text-[11px]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] font-semibold text-[#C83416]">
                              {rule.id}
                            </span>
                            <span className="font-mono text-[9.5px] text-[#5B6F82]">
                              {rule.patternType}
                            </span>
                          </div>
                          <div className="mt-0.5 font-semibold text-[#11161D]">
                            {rule.canonicalName}
                          </div>
                          <p className="mt-0.5 text-[#5B6F82]">
                            {rule.explanation}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 2. Family Audio Brief (Bulbul v4 Flash + Elder-Friendly Speed Toggle) */}
            <div className="swiss-paper">
              <div className="swiss-hairline-b flex flex-wrap items-center justify-between gap-2 bg-[#F6F8FA] px-4 py-3">
                <div className="flex items-center gap-2">
                  <Volume2 className="h-4 w-4 text-[#11161D]" />
                  <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#11161D]">
                    Family Audio Brief
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  {/* Elder-friendly 1.0x / 0.85x speed toggle */}
                  <div
                    className="inline-flex border border-[#C9D3DE] bg-white"
                    role="group"
                    aria-label="Audio playback speed"
                    title="Elder-friendly playback speed"
                  >
                    {PLAYBACK_SPEEDS.map((rate) => {
                      const active = playbackRate === rate;
                      return (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => handleChangePlaybackRate(rate)}
                          className={`swiss-focus cursor-pointer px-2 py-1 font-mono text-[10.5px] font-medium tabular-nums transition-colors ${
                            active
                              ? "bg-[#FF5A36] text-white"
                              : "text-[#334659] hover:bg-[#F6F8FA]"
                          }`}
                        >
                          {rate === 1 ? "1.0x" : "0.85x"}
                        </button>
                      );
                    })}
                  </div>

                  {/* Language Switcher */}
                  <div
                    className="inline-flex border border-[#C9D3DE] bg-white"
                    role="group"
                    aria-label="Audio language"
                  >
                    {LANG_OPTIONS.map((opt) => {
                      const active = audioLang === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeAudioLang(opt.id)}
                          className={`swiss-focus cursor-pointer px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? "bg-[#11161D] text-white"
                              : "text-[#334659] hover:bg-[#F6F8FA]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-3 p-4">
                <p className="text-[12.5px] leading-relaxed text-[#334659]">
                  {audioSummaryText ||
                    "Three-sentence plain-language summary of your bill audit will appear here."}
                </p>

                {(audioError || playbackError) && (
                  <div className="border border-[#FFC7B8] bg-[#FFF1ED] px-3 py-2 text-[11.5px] text-[#334659]">
                    {audioError || playbackError}
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="font-mono text-[10.5px] tabular-nums text-[#5B6F82]">
                    Bulbul v4 Flash · ₹2 / 1k chars · Speed{" "}
                    {playbackRate === 1 ? "1.0x" : "0.85x"}
                  </span>
                  <button
                    type="button"
                    disabled={audioLoading || !audioSummaryText}
                    onClick={handleAudioAction}
                    className="swiss-focus inline-flex cursor-pointer items-center gap-1.5 border border-[#11161D] bg-[#11161D] px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#232D3B] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {audioLoading ? (
                      <>
                        <Sparkles className="h-3.5 w-3.5 animate-pulse text-[#FF5A36]" />
                        Synthesizing…
                      </>
                    ) : effectiveIsPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5 text-[#FF5A36]" />
                        Pause Audio
                      </>
                    ) : audioBase64 ? (
                      <>
                        <Play className="h-3.5 w-3.5 text-[#FF5A36]" />
                        Play Audio
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 text-[#FF5A36]" />
                        Generate / Play Audio
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* 3. Action Panel: Statutory Dispute Packet + Escalation Clock / Export + Practice Pushback */}
            <div className="swiss-paper">
              <div className="swiss-hairline-b flex flex-wrap items-center justify-between gap-2 bg-[#F6F8FA] px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Scale className="h-4 w-4 text-[#11161D]" />
                  <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#11161D]">
                    ₹0 Statutory Escalation &amp; Action Panel
                  </h3>
                </div>

                {/* Top-Level Action Panel Tabs: Packet & Clock | Practice Pushback */}
                <div
                  className="inline-flex border border-[#C9D3DE] bg-white"
                  role="tablist"
                  aria-label="Action panel mode"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={actionTab === "packet"}
                    onClick={() => setActionTab("packet")}
                    className={`swiss-focus cursor-pointer px-3 py-1 text-[11px] font-semibold transition-colors ${
                      actionTab === "packet"
                        ? "bg-[#11161D] text-white"
                        : "text-[#334659] hover:bg-[#F6F8FA]"
                    }`}
                  >
                    Packet &amp; Clock
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={actionTab === "coach"}
                    onClick={() => setActionTab("coach")}
                    className={`swiss-focus inline-flex cursor-pointer items-center gap-1.5 px-3 py-1 text-[11px] font-semibold transition-colors ${
                      actionTab === "coach"
                        ? "bg-[#FF5A36] text-white"
                        : "text-[#334659] hover:bg-[#F6F8FA]"
                    }`}
                  >
                    <Radio className="h-3 w-3" />
                    Practice Pushback
                  </button>
                </div>
              </div>

              {actionTab === "coach" ? (
                <div className="p-4">
                  <BillingDeskCoach
                    flaggedItems={flaggedItems}
                    hospitalName={hospitalName}
                    scenarioTitle={scenarioTitle}
                    language={audioLang}
                  />
                </div>
              ) : (
                <div>
                  {/* 4 Escalation Ladder Tabs (IRDAI mode) */}
                  {activePack === "irdai" && (
                    <div className="swiss-hairline-b grid grid-cols-2 sm:grid-cols-4">
                      {PACKET_TABS.map((tab) => {
                        const active = activePacketTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => onChangePacketTab(tab.id)}
                            className={`swiss-focus flex cursor-pointer flex-col border-b-2 px-3 py-2.5 text-left transition-colors ${
                              active
                                ? "border-[#FF5A36] bg-white text-[#11161D]"
                                : "border-transparent bg-[#F6F8FA] text-[#5B6F82] hover:bg-white hover:text-[#11161D]"
                            }`}
                          >
                            <span className="text-[11.5px] font-semibold">
                              {tab.label}
                            </span>
                            <span className="text-[10px] text-[#5B6F82]">
                              {tab.sublabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="space-y-4 p-4">
                    {/* Soft Lock Banner if human_check items remain unconfirmed */}
                    {exportLocked && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#11161D] bg-[#F6F8FA] px-3 py-2.5 text-[12px]">
                        <div className="flex items-center gap-2 text-[#11161D]">
                          <Lock className="h-3.5 w-3.5 shrink-0 text-[#FF5A36]" />
                          <span>
                            Confirm{" "}
                            <strong className="font-mono tabular-nums">
                              {pendingCheckItems.length}
                            </strong>{" "}
                            queued{" "}
                            {pendingCheckItems.length === 1
                              ? "item"
                              : "items"}{" "}
                            to unlock formal packet generation.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleJumpToFirstPending}
                          className="swiss-focus inline-flex cursor-pointer items-center gap-1 font-medium text-[#FF5A36] hover:underline"
                        >
                          Jump to item
                          <ArrowDownRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    {draftError && (
                      <div className="border border-[#FFC7B8] bg-[#FFF1ED] px-3 py-2 text-[12px] text-[#334659]">
                        {draftError}
                      </div>
                    )}

                    {/* Sarvam 105B Draft Toolbar & Letter Preview */}
                    {activePack === "irdai" && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={
                              exportLocked || draftLoading || items.length === 0
                            }
                            onClick={() => onGeneratePacket(activePacketTab)}
                            className="swiss-focus inline-flex cursor-pointer items-center gap-1.5 border border-[#FF5A36] bg-[#FF5A36] px-3.5 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#E54826] disabled:cursor-not-allowed disabled:border-[#C9D3DE] disabled:bg-[#E6EBF0] disabled:text-[#5B6F82]"
                          >
                            {exportLocked ? (
                              <>
                                <Lock className="h-3.5 w-3.5" />
                                Generate Packet (Locked)
                              </>
                            ) : draftLoading ? (
                              <>
                                <Sparkles className="h-3.5 w-3.5 animate-pulse" />
                                Drafting with Sarvam 105B…
                              </>
                            ) : (
                              <>
                                <FileText className="h-3.5 w-3.5" />
                                Generate Packet
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={!activeLetter}
                            onClick={handleCopyLetter}
                            className="swiss-focus inline-flex cursor-pointer items-center gap-1.5 border border-[#C9D3DE] bg-white px-3 py-1.5 text-[12px] font-medium text-[#11161D] transition-colors hover:border-[#11161D] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {copiedTab === activePacketTab ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-[#17663A]" />
                                Copied ✓
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5 text-[#5B6F82]" />
                                Copy Letter
                              </>
                            )}
                          </button>
                        </div>

                        {activeNote && (
                          <p className="text-[11px] text-[#5B6F82]">
                            {activeNote}
                          </p>
                        )}

                        <div className="border border-[#C9D3DE] bg-[#F6F8FA] p-3.5">
                          {activeLetter ? (
                            <pre className="max-h-[340px] overflow-y-auto whitespace-pre-wrap font-mono text-[11.5px] leading-relaxed text-[#11161D]">
                              {activeLetter}
                            </pre>
                          ) : (
                            <div className="py-8 text-center font-mono text-[11.5px] text-[#5B6F82]">
                              {exportLocked
                                ? "Resolve all Check Needed rows above, then click Generate Packet."
                                : "Click Generate Packet to draft a verified zero-placeholder statutory letter (or export directly below)."}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Statutory Escalation Clock + .txt / Print PDF / WhatsApp Export */}
                    <div className="border-t border-[#C9D3DE] pt-4">
                      <EscalationPanel
                        activePack={activePack}
                        filedDateIso={filedDateIso}
                        onChangeFiledDateIso={onChangeFiledDateIso}
                        hospitalName={hospitalName}
                        patientName={patientName}
                        policyNumber={policyNumber}
                        claimNumber={claimNumber}
                        billNumber={billNumber}
                        totalBilledPaise={totalBilledPaise}
                        flaggedItems={flaggedItems}
                        pendingCheckItems={pendingCheckItems}
                        audioLang={audioLang}
                        activePacketTab={activePacketTab}
                        activeLetter={activeLetter}
                        onJumpToFirstPending={handleJumpToFirstPending}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
