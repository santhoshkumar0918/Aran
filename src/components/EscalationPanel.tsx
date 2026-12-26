"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  CalendarClock,
  Check,
  Download,
  Lock,
  MessageSquareShare,
  Printer,
  ShieldCheck,
} from "lucide-react";
import type {
  BriefLang,
  PacketType,
  WorkbenchLineItem,
} from "@/components/AuditWorkspace";
import {
  buildEscalationTimeline,
  type EscalationPack,
} from "@/lib/escalation";
import {
  buildWhatsAppFamilySummary,
  formatDownloadablePacketText,
  openPrintPacket,
  triggerTextDownload,
  type ExportPacketInput,
} from "@/lib/export-packet";
import { formatINR, sumPaise } from "@/lib/money";

export interface EscalationPanelProps {
  activePack: EscalationPack;
  filedDateIso: string;
  onChangeFiledDateIso: (nextDateIso: string) => void;
  hospitalName: string;
  patientName: string | null;
  policyNumber: string | null;
  claimNumber: string | null;
  billNumber: string | null;
  totalBilledPaise: number;
  flaggedItems: WorkbenchLineItem[];
  pendingCheckItems: WorkbenchLineItem[];
  audioLang: BriefLang;
  activePacketTab: PacketType;
  activeLetter: string;
  onJumpToFirstPending: () => void;
}

const PACKET_TITLES: Record<PacketType, string> = {
  hospital_desk: "Hospital Billing Desk Pushback",
  gro_complaint: "Insurer GRO Formal Grievance (14-Day Clock)",
  bima_bharosa: "IRDAI Bima Bharosa Portal Submission",
  ombudsman: "Insurance Ombudsman Statutory Complaint",
};

function buildDeterministicPacketFallbackLetter(params: {
  packetTitle: string;
  hospitalName: string;
  patientName: string | null;
  policyNumber: string | null;
  claimNumber: string | null;
  billNumber: string | null;
  totalBilledPaise: number;
  totalFlaggedPaise: number;
  flaggedItems: WorkbenchLineItem[];
}): string {
  const lines = [
    `Subject: ${params.packetTitle} — ${params.hospitalName}`,
    "",
    `Patient / Account: ${params.patientName || "Policyholder"}${params.policyNumber ? ` | Policy/Ref: ${params.policyNumber}` : ""}${params.claimNumber ? ` | Claim: ${params.claimNumber}` : ""}${params.billNumber ? ` | Bill: ${params.billNumber}` : ""}`,
    `Total Billed: ${formatINR(params.totalBilledPaise)} | Verified Disputable Claim: ${formatINR(params.totalFlaggedPaise)}`,
    "",
    "Verified Statutory Line-Item Objections:",
    ...params.flaggedItems.map(
      (item, idx) =>
        `${idx + 1}. ${item.description} — Disputable ${formatINR(item.disputablePaise)} (Billed ${formatINR(item.billedAmountPaise)}) [${item.matchedRule} | ${item.citation}]`,
    ),
    "",
    "Requested Action: Immediate line-by-line credit/reversal or reasoned written response within the statutory turnaround window.",
  ];
  return lines.join("\n");
}

export function EscalationPanel({
  activePack,
  filedDateIso,
  onChangeFiledDateIso,
  hospitalName,
  patientName,
  policyNumber,
  claimNumber,
  billNumber,
  totalBilledPaise,
  flaggedItems,
  pendingCheckItems,
  audioLang,
  activePacketTab,
  activeLetter,
  onJumpToFirstPending,
}: EscalationPanelProps) {
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  const confirmedFlaggedPaise = useMemo(
    () => sumPaise(flaggedItems.map((i) => i.disputablePaise)),
    [flaggedItems],
  );
  const pendingPaise = useMemo(
    () => sumPaise(pendingCheckItems.map((i) => i.disputablePaise)),
    [pendingCheckItems],
  );

  const disputedInr = confirmedFlaggedPaise / 100;
  const exportLocked = pendingCheckItems.length > 0;
  const hasFlagged = flaggedItems.length > 0;

  const timeline = useMemo(() => {
    const safeIso = /^\d{4}-\d{2}-\d{2}$/.test(filedDateIso)
      ? filedDateIso
      : "2026-12-26";
    return buildEscalationTimeline(safeIso, activePack, disputedInr);
  }, [filedDateIso, activePack, disputedInr]);

  function buildExportPayload(): ExportPacketInput {
    const packetTitle =
      activePack === "rbi_preview"
        ? "RBI Dark-Pattern & Card Fee Nodal/ORBIO Packet"
        : PACKET_TITLES[activePacketTab];

    const letterText =
      activeLetter.trim() ||
      buildDeterministicPacketFallbackLetter({
        packetTitle,
        hospitalName,
        patientName,
        policyNumber,
        claimNumber,
        billNumber,
        totalBilledPaise,
        totalFlaggedPaise: confirmedFlaggedPaise,
        flaggedItems,
      });

    return {
      packetTitle,
      hospitalName,
      patientName,
      policyNumber,
      claimNumber,
      billNumber,
      totalBilledPaise,
      totalFlaggedPaise: confirmedFlaggedPaise,
      flaggedItems: flaggedItems.map((item) => ({
        description: item.description,
        quantity: item.quantity,
        billedAmountPaise: item.billedAmountPaise,
        disputablePaise: item.disputablePaise,
        matchedRule: item.matchedRule,
        citation: item.citation,
      })),
      letterText,
      timeline,
    };
  }

  function handleDownloadTxt() {
    if (exportLocked || !hasFlagged) return;
    const payload = buildExportPayload();
    const content = formatDownloadablePacketText(payload);
    const slug = (billNumber || hospitalName || "aran-packet")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 32);
    triggerTextDownload(`aran-${slug}-${activePack}.txt`, content);
    setExportFeedback("Downloaded .txt packet");
    window.setTimeout(() => setExportFeedback(null), 2200);
  }

  function handlePrintPdf() {
    if (exportLocked || !hasFlagged) return;
    const payload = buildExportPayload();
    openPrintPacket(payload);
  }

  async function handleCopyWhatsApp() {
    if (exportLocked) return;
    const card = buildWhatsAppFamilySummary({
      language: audioLang,
      hospitalName,
      totalBilledPaise,
      confirmedFlaggedPaise,
      pendingCount: pendingCheckItems.length,
      pendingPaise,
    });
    try {
      await navigator.clipboard.writeText(card);
      setCopiedWhatsApp(true);
      window.setTimeout(() => setCopiedWhatsApp(false), 2200);
    } catch {
      setExportFeedback("Clipboard permission blocked by browser.");
      window.setTimeout(() => setExportFeedback(null), 2500);
    }
  }

  return (
    <div className="space-y-4">
      {/* RBI First-Resort Mandatory 30-Day Warning Banner */}
      {activePack === "rbi_preview" && timeline.firstResortWarning && (
        <div
          role="note"
          className="flex items-start gap-2.5 border border-[#FFC7B8] bg-[#FFF1ED] px-3.5 py-2.5 text-[12px] text-[#11161D]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF5A36]" />
          <div>
            <span className="font-semibold text-[#C83416]">
              RBI First-Resort Gate:{" "}
            </span>
            <span className="leading-snug text-[#334659]">
              {timeline.firstResortWarning}
            </span>
          </div>
        </div>
      )}

      {/* Statutory Escalation Clock Header + Filing Date */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#C9D3DE] bg-[#F6F8FA] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-[#11161D]" />
          <div>
            <div className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#11161D]">
              Statutory Escalation Clock
            </div>
            <div className="font-mono text-[10.5px] tabular-nums text-[#5B6F82]">
              {activePack === "rbi_preview"
                ? "RB-IOS 30-Day Bank Window -> ORBIO"
                : "Day 0 Desk/GRO -> Day 15 Bima Bharosa -> Day 30 Ombudsman"}
            </div>
          </div>
        </div>

        <label className="flex items-center gap-2 border border-[#C9D3DE] bg-white px-2.5 py-1">
          <span className="font-mono text-[10px] font-semibold uppercase text-[#5B6F82]">
            Filed
          </span>
          <input
            type="date"
            value={filedDateIso}
            onChange={(e) => {
              if (e.target.value) onChangeFiledDateIso(e.target.value);
            }}
            aria-label="Complaint filing date"
            className="swiss-focus bg-transparent font-mono text-[11px] font-medium tabular-nums text-[#11161D] focus:outline-none"
          />
        </label>
      </div>

      {/* Escalation Clock Rail */}
      <ol className="relative space-y-2.5 pl-4">
        <span
          className="absolute top-2 bottom-2 left-[5px] w-px bg-[#C9D3DE]"
          aria-hidden="true"
        />
        {timeline.stages.map((stage, idx) => {
          const isFirst = idx === 0;
          return (
            <li
              key={`${stage.dayOffset}-${stage.title}`}
              className="relative border border-[#DCE3EB] bg-white px-3.5 py-2.5"
            >
              <span
                className={`absolute top-3.5 -left-[15px] h-2.5 w-2.5 border ${
                  isFirst
                    ? "border-[#FF5A36] bg-[#FF5A36]"
                    : "border-[#11161D] bg-white"
                }`}
                aria-hidden="true"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                      isFirst
                        ? "bg-[#FF5A36] text-white"
                        : "bg-[#11161D] text-white"
                    }`}
                  >
                    Day +{stage.dayOffset}
                  </span>
                  <span className="font-mono text-[11px] font-medium tabular-nums text-[#334659]">
                    {stage.formattedDate}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-[#5B6F82]">
                  ₹0 Statutory Fee
                </span>
              </div>

              <div className="mt-1.5 text-[12.5px] font-semibold text-[#11161D]">
                {stage.title}
              </div>
              <p className="mt-0.5 text-[11.5px] leading-snug text-[#334659]">
                {stage.summary}
              </p>
              <p className="mt-1 border-t border-[#EEF2F6] pt-1 text-[10.5px] text-[#5B6F82]">
                {stage.statutoryNote}
              </p>
            </li>
          );
        })}
      </ol>

      {/* Ombudsman Jurisdiction Status Chip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#DCE3EB] bg-[#F6F8FA] px-3 py-2 font-mono text-[10.5px] tabular-nums text-[#334659]">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-[#17663A]" />
          <span>
            Disputed:{" "}
            <strong className="text-[#11161D]">
              {formatINR(confirmedFlaggedPaise)}
            </strong>
          </span>
        </div>
        <span>
          {timeline.ombudsmanEligible
            ? `Within ₹50,00,000 Ombudsman jurisdiction`
            : disputedInr === 0
              ? "Flagged amount ₹0"
              : "Exceeds ₹50,00,000 Ombudsman cap"}
        </span>
      </div>

      {/* Soft Lock Banner if pending human_check items remain */}
      {exportLocked && (
        <div className="flex flex-wrap items-center justify-between gap-2 border border-[#11161D] bg-[#FFF1ED] px-3 py-2.5 text-[12px]">
          <div className="flex items-center gap-2 text-[#11161D]">
            <Lock className="h-3.5 w-3.5 shrink-0 text-[#FF5A36]" />
            <span>
              Export softly locked:{" "}
              <strong className="font-mono tabular-nums">
                {pendingCheckItems.length}
              </strong>{" "}
              unconfirmed{" "}
              {pendingCheckItems.length === 1 ? "item" : "items"} remaining.
            </span>
          </div>
          <button
            type="button"
            onClick={onJumpToFirstPending}
            className="swiss-focus inline-flex cursor-pointer items-center gap-1 font-semibold text-[#FF5A36] hover:underline"
          >
            Jump to unconfirmed item
            <ArrowDownRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Packet Export Controls */}
      <div className="space-y-2 border-t border-[#DCE3EB] pt-3">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#5B6F82]">
            Packet Export Controls
          </span>
          {exportFeedback && (
            <span className="font-mono text-[10.5px] font-medium text-[#17663A]">
              {exportFeedback}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            type="button"
            disabled={exportLocked || !hasFlagged}
            onClick={handleDownloadTxt}
            className="swiss-focus inline-flex cursor-pointer items-center justify-center gap-1.5 border border-[#11161D] bg-[#11161D] px-3 py-2 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#232D3B] disabled:cursor-not-allowed disabled:border-[#C9D3DE] disabled:bg-[#E6EBF0] disabled:text-[#5B6F82]"
          >
            <Download className="h-3.5 w-3.5 text-[#FF5A36]" />
            Download .txt
          </button>

          <button
            type="button"
            disabled={exportLocked || !hasFlagged}
            onClick={handlePrintPdf}
            className="swiss-focus inline-flex cursor-pointer items-center justify-center gap-1.5 border border-[#C9D3DE] bg-white px-3 py-2 text-[11.5px] font-semibold text-[#11161D] transition-colors hover:border-[#11161D] disabled:cursor-not-allowed disabled:bg-[#F6F8FA] disabled:text-[#94A3B8]"
          >
            <Printer className="h-3.5 w-3.5 text-[#334659]" />
            Print / Save PDF
          </button>

          <button
            type="button"
            disabled={exportLocked}
            onClick={handleCopyWhatsApp}
            className="swiss-focus inline-flex cursor-pointer items-center justify-center gap-1.5 border border-[#C9D3DE] bg-white px-3 py-2 text-[11.5px] font-semibold text-[#11161D] transition-colors hover:border-[#11161D] disabled:cursor-not-allowed disabled:bg-[#F6F8FA] disabled:text-[#94A3B8]"
          >
            {copiedWhatsApp ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#17663A]" />
                <span>Copied ✓</span>
              </>
            ) : (
              <>
                <MessageSquareShare className="h-3.5 w-3.5 text-[#FF5A36]" />
                <span>
                  WhatsApp ({audioLang.toUpperCase()})
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
