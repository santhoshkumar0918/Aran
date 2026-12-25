"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileSearch,
  FileText,
  Info,
  Loader2,
  Plus,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import sampleBillJson from "@/data/samples/sample-cardiac-bill.json";
import { formatINR, formatRatioPercent, rupeesToPaise } from "@/lib/money";
import type {
  AuditReport,
  AuditedLineItem,
  ExtractedBill,
  InjectionFenceReport,
  SupportedLanguage,
} from "@/lib/types";

interface HealthInfo {
  sarvamConfigured: boolean;
  engineVersion: string;
  irdaiVersion: string;
  irdaiCount: number;
  nppaVersion: string;
  nppaCount: number;
}

interface ParseBlock {
  pageNum: number;
  blockId: string;
  layoutTag: string;
  readingOrder: number;
  text: string;
  bboxNorm?: number[];
}

interface ParseResponse {
  jobId: string;
  jobStatus: string;
  language: SupportedLanguage;
  blockCount: number;
  blocks: ParseBlock[];
  injectionFence: InjectionFenceReport;
}

type FilterKey =
  | "all"
  | "disputable"
  | "nppa"
  | "list_i"
  | "prism_queue"
  | "issues";

const LANGUAGE_OPTIONS: ReadonlyArray<{
  value: SupportedLanguage;
  label: string;
}> = [
  { value: "en-IN", label: "English (en-IN) — Recommended for bills" },
  { value: "ta-IN", label: "Tamil (ta-IN)" },
  { value: "hi-IN", label: "Hindi (hi-IN)" },
  { value: "kn-IN", label: "Kannada (kn-IN)" },
  { value: "te-IN", label: "Telugu (te-IN)" },
  { value: "ml-IN", label: "Malayalam (ml-IN)" },
  { value: "mr-IN", label: "Marathi (mr-IN)" },
  { value: "bn-IN", label: "Bengali (bn-IN)" },
  { value: "gu-IN", label: "Gujarati (gu-IN)" },
];

function verdictBadge(item: AuditedLineItem) {
  switch (item.verdict) {
    case "DISPUTABLE_NPPA_CAP":
      return {
        label: "NPPA Cap Exceeded",
        className:
          "bg-[var(--accent-dispute-bg)] text-[var(--accent-dispute)] border-[var(--accent-dispute-border)]",
      };
    case "DISPUTABLE_SUBSUMED": {
      const list = item.ruleMatches.find((m) => m.ruleSource === "IRDAI")?.listType;
      const shortList =
        list === "LIST_II"
          ? "List II · Room"
          : list === "LIST_III"
            ? "List III · Procedure"
            : "List IV · Treatment";
      return {
        label: `Subsumed (${shortList})`,
        className:
          "bg-[var(--accent-dispute-bg)] text-[var(--accent-dispute)] border-[var(--accent-dispute-border)]",
      };
    }
    case "NON_PAYABLE_LIST_I":
      return {
        label: "List I · Optional",
        className:
          "bg-[var(--accent-neutral-bg)] text-[var(--ink-secondary)] border-[var(--border-hairline)]",
      };
    case "QUEUED_FOR_PRISM":
      return {
        label: "Phase 2 Prism Queue",
        className:
          "bg-[var(--accent-review-bg)] text-[var(--accent-review)] border-[var(--accent-review-border)]",
      };
    default:
      return {
        label: "Standard / Clear",
        className:
          "bg-[var(--accent-safe-bg)] text-[var(--accent-safe)] border-[var(--accent-safe-border)]",
      };
  }
}

export function AuditLedgerClient({
  health,
  initialReport,
}: {
  health: HealthInfo;
  initialReport: AuditReport;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [language, setLanguage] = useState<SupportedLanguage>("en-IN");
  const [docAiOp, setDocAiOp] = useState<"extract" | "parse">("extract");
  const [extractMode, setExtractMode] = useState<"basic" | "advanced">("basic");

  const [report, setReport] = useState<AuditReport | null>(initialReport);
  const [activeBillDraft, setActiveBillDraft] = useState<ExtractedBill>(
    sampleBillJson as unknown as ExtractedBill,
  );
  const [parseResult, setParseResult] = useState<ParseResponse | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(
    initialReport.items[1]?.id ?? null,
  );
  const [filter, setFilter] = useState<FilterKey>("all");

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Manual quick-add line item state
  const [newDesc, setNewDesc] = useState("");
  const [newQty, setNewQty] = useState("1");
  const [newBilled, setNewBilled] = useState("");
  const [newDisallowed, setNewDisallowed] = useState("0");

  const selectedItem = useMemo(
    () => report?.items.find((i) => i.id === selectedItemId) ?? null,
    [report, selectedItemId],
  );

  const filteredItems = useMemo(() => {
    if (!report) return [];
    switch (filter) {
      case "disputable":
        return report.items.filter(
          (i) =>
            i.verdict === "DISPUTABLE_NPPA_CAP" ||
            i.verdict === "DISPUTABLE_SUBSUMED",
        );
      case "nppa":
        return report.items.filter((i) => i.verdict === "DISPUTABLE_NPPA_CAP");
      case "list_i":
        return report.items.filter((i) => i.verdict === "NON_PAYABLE_LIST_I");
      case "prism_queue":
        return report.items.filter((i) => i.verdict === "QUEUED_FOR_PRISM");
      case "issues":
        return report.items.filter((i) => i.arithmeticIssues.length > 0);
      default:
        return report.items;
    }
  }, [report, filter]);

  async function runSampleAudit() {
    setErrorMsg(null);
    setParseResult(null);
    setLoading(true);
    try {
      const sample = sampleBillJson as unknown as ExtractedBill;
      const res = await fetch("/api/audit/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sample),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to audit sample bill.");
      }
      setActiveBillDraft(sample);
      setReport(data.report as AuditReport);
      setSelectedItemId((data.report as AuditReport).items[1]?.id ?? null);
      setFilter("all");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Sample audit failed.");
    } finally {
      setLoading(false);
    }
  }

  async function runDocumentAiUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg("Choose a hospital bill PDF or image scan first.");
      return;
    }

    setErrorMsg(null);
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("language", language);
      if (docAiOp === "extract") {
        formData.append("mode", extractMode);
      }

      const endpoint =
        docAiOp === "extract" ? "/api/audit/extract" : "/api/audit/parse";
      const res = await fetch(endpoint, { method: "POST", body: formData });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || `Document AI request failed (${res.status}).`);
      }

      if (docAiOp === "extract") {
        const nextReport = data.report as AuditReport;
        setParseResult(null);
        setReport(nextReport);
        setSelectedItemId(nextReport.items[0]?.id ?? null);
        setFilter("all");
      } else {
        setParseResult(data as ParseResponse);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Document AI upload failed.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleAddManualItem(e: React.FormEvent) {
    e.preventDefault();
    const desc = newDesc.trim();
    const qty = Number(newQty);
    const billedPaise = rupeesToPaise(newBilled);
    const disallowedPaise = rupeesToPaise(newDisallowed) ?? 0;

    if (!desc || !Number.isFinite(qty) || qty <= 0 || billedPaise === null) {
      setErrorMsg(
        "Enter a line-item description, positive quantity, and valid rupee amount.",
      );
      return;
    }

    setErrorMsg(null);
    setLoading(true);
    try {
      const baseItems = report?.items ?? activeBillDraft.lineItems;
      const updatedBill: ExtractedBill = {
        ...activeBillDraft,
        ...(report?.bill ?? {}),
        extractionMode: "manual",
        lineItems: [
          ...baseItems.map((item) => ({
            id: item.id,
            description: item.description,
            category: item.category,
            quantity: item.quantity,
            unitPricePaise: item.unitPricePaise,
            billedAmountPaise: item.billedAmountPaise,
            disallowedAmountPaise: item.disallowedAmountPaise,
            confidence: item.confidence,
            source: item.source,
            rawText: item.rawText,
          })),
          {
            id: `manual-${Date.now()}`,
            description: desc,
            category: "Manual Check",
            quantity: qty,
            unitPricePaise: qty === 1 ? billedPaise : null,
            billedAmountPaise: billedPaise,
            disallowedAmountPaise: disallowedPaise,
            confidence: 1,
          },
        ],
      };

      const res = await fetch("/api/audit/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedBill),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to re-audit bill.");
      }

      const nextReport = data.report as AuditReport;
      setActiveBillDraft(updatedBill);
      setReport(nextReport);
      setSelectedItemId(nextReport.items[nextReport.items.length - 1]?.id ?? null);
      setNewDesc("");
      setNewQty("1");
      setNewBilled("");
      setNewDisallowed("0");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not add item.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Header */}
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-paper)]">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--ink-primary)] text-white">
              <Scale className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-[var(--ink-primary)]">
                  Aran <span className="font-normal text-[var(--ink-muted)]">(அரண்)</span>
                </h1>
                <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--ink-secondary)]">
                  Phase 1
                </span>
              </div>
              <p className="text-xs text-[var(--ink-muted)]">
                Deterministic Hospital Bill &amp; TPA Disallowance Auditor · Exact Integer-Paise Engine
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 font-mono text-[11px] text-[var(--ink-secondary)]">
              IRDAI {health.irdaiCount} rules
            </span>
            <span className="inline-flex items-center gap-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 font-mono text-[11px] text-[var(--ink-secondary)]">
              NPPA {health.nppaCount} caps
            </span>
            {health.sarvamConfigured ? (
              <span className="inline-flex items-center gap-1.5 rounded border border-[var(--accent-safe-border)] bg-[var(--accent-safe-bg)] px-2.5 py-1 font-medium text-[var(--accent-safe)]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Document AI Connected
              </span>
            ) : (
              <span
                title="Add SARVAM_API_KEY in .env.local to enable live Document AI uploads"
                className="inline-flex items-center gap-1.5 rounded border border-[var(--accent-review-border)] bg-[var(--accent-review-bg)] px-2.5 py-1 font-medium text-[var(--accent-review)]"
              >
                <Info className="h-3.5 w-3.5" />
                Demo Mode (No API Key)
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] space-y-5 px-5 py-5">
        {/* Error Banner */}
        {errorMsg ? (
          <div className="flex items-start gap-2.5 rounded-md border border-[var(--accent-dispute-border)] bg-[var(--accent-dispute-bg)] px-4 py-3 text-sm text-[var(--accent-dispute)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex-1">{errorMsg}</div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-xs font-medium underline underline-offset-2"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* Top Control Grid: Intake + Invariant Summary */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <form
            onSubmit={runDocumentAiUpload}
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 lg:col-span-8"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSearch className="h-4 w-4 text-[var(--accent-primary)]" />
                <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                  Document AI Intake (Sarvam Vision 2.1)
                </h2>
              </div>
              <button
                type="button"
                onClick={runSampleAudit}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-paper)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--accent-neutral-bg)] disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5" />
                Reset Demo Cardiac Bill
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-5">
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Hospital Bill / TPA Sheet (PDF, PNG, JPG, TIFF)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full items-center gap-2 rounded border border-dashed border-[var(--border-hairline)] bg-[var(--bg-paper)] px-3 py-2 text-left text-xs text-[var(--ink-secondary)] hover:border-[var(--accent-primary)]"
                >
                  <Upload className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                  <span className="truncate">
                    {selectedFile
                      ? `${selectedFile.name} (${(selectedFile.size / 1024).toFixed(0)} KB)`
                      : "Select PDF or scan (max 25 MB)"}
                  </span>
                </button>
              </div>

              <div className="md:col-span-4">
                <label
                  htmlFor="doc-language"
                  className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
                >
                  Explicit Language (Mandatory)
                </label>
                <select
                  id="doc-language"
                  value={language}
                  onChange={(e) =>
                    setLanguage(e.target.value as SupportedLanguage)
                  }
                  className="w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-paper)] px-2.5 py-2 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="doc-operation"
                  className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
                >
                  Pipeline Mode
                </label>
                <select
                  id="doc-operation"
                  value={docAiOp}
                  onChange={(e) =>
                    setDocAiOp(e.target.value === "parse" ? "parse" : "extract")
                  }
                  className="w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-paper)] px-2.5 py-2 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                >
                  <option value="extract">Extract (Structured Audit)</option>
                  <option value="parse">Parse (Blocks + Fence)</option>
                </select>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--ink-muted)]">
                <span>
                  <strong className="text-[var(--ink-secondary)]">Gotcha guarded:</strong>{" "}
                  <code>language=&quot;{language}&quot;</code> is always sent explicitly.
                </span>
                {docAiOp === "extract" ? (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[var(--ink-secondary)]">
                    <input
                      type="checkbox"
                      checked={extractMode === "advanced"}
                      onChange={(e) =>
                        setExtractMode(e.target.checked ? "advanced" : "basic")
                      }
                      className="rounded border-[var(--border-hairline)]"
                    />
                    Advanced multi-page mode
                  </label>
                ) : null}
              </div>

              <button
                type="submit"
                disabled={loading || !selectedFile}
                className="inline-flex items-center gap-2 rounded bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileSearch className="h-3.5 w-3.5" />
                )}
                {docAiOp === "extract"
                  ? "Extract & Run Audit"
                  : "Parse & Scan Fence"}
              </button>
            </div>
          </form>

          {/* Injection Fence + Phase Boundary Card */}
          <div className="flex flex-col justify-between rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 lg:col-span-4">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                  Prompt-Injection Fence
                </span>
                {report?.injectionFence.clean ? (
                  <span className="inline-flex items-center gap-1 rounded border border-[var(--accent-safe-border)] bg-[var(--accent-safe-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-safe)]">
                    <ShieldCheck className="h-3 w-3" />
                    Clean
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded border border-[var(--accent-dispute-border)] bg-[var(--accent-dispute-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-dispute)]">
                    <ShieldAlert className="h-3 w-3" />
                    {report?.injectionFence.riskLevel.toUpperCase()} RISK
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                Pre-flight untrusted document sanitizer runs deterministically before any downstream AI stage. Zero-width control chars stripped:{" "}
                <strong className="font-mono text-[var(--ink-primary)]">
                  {report?.injectionFence.strippedControlChars ?? 0}
                </strong>
                . Suspicious instructions flagged:{" "}
                <strong className="font-mono text-[var(--ink-primary)]">
                  {report?.injectionFence.flaggedCount ?? 0}
                </strong>
                .
              </p>
            </div>

            <div className="mt-3 border-t border-[var(--border-hairline)] pt-2.5 text-[11px] text-[var(--ink-muted)]">
              <strong className="text-[var(--ink-secondary)]">Invariant:</strong>{" "}
              Zero generative LLM math in Phase 1. Prism (Phase 2), 105B letters (Phase 3), and Bulbul audio (Phase 4) are intentionally staged out.
            </div>
          </div>
        </div>

        {/* Exact Integer-Paise Summary KPI Strip */}
        {report ? (
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-paper)] p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                Computed Bill Total
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
                {formatINR(report.summary.computedTotalPaise, true)}
              </p>
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                {report.summary.totalLineItems} lines ·{" "}
                {report.summary.totalReconciliationDeltaPaise === null ? (
                  "No stated total printed"
                ) : report.summary.totalReconciliationDeltaPaise === 0 ? (
                  <span className="font-medium text-[var(--accent-safe)]">
                    Matches stated total exactly
                  </span>
                ) : (
                  <span className="font-medium text-[var(--accent-dispute)]">
                    Delta {formatINR(report.summary.totalReconciliationDeltaPaise, true)}
                  </span>
                )}
              </p>
            </div>

            <div className="rounded-md border border-[var(--accent-dispute-border)] bg-[var(--accent-dispute-bg)] p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--accent-dispute)]">
                Verified Disputable Now
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--accent-dispute)]">
                {formatINR(report.summary.totalDisputablePaise, true)}
              </p>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                {formatRatioPercent(
                  report.summary.totalDisputablePaise,
                  report.summary.computedTotalPaise,
                )}{" "}
                of bill · NPPA {formatINR(report.summary.nppaExcessPaise)} + IRDAI II–IV{" "}
                {formatINR(report.summary.irdaiSubsumedPaise)}
              </p>
            </div>

            <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-paper)] p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                Queued for Phase 2 Prism
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--accent-review)]">
                {report.summary.queuedForPrismCount} items
              </p>
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                {formatINR(report.summary.queuedForPrismPaise, true)} ambiguous ·{" "}
                {report.summary.irdaiListICount} List I optional excluded
              </p>
            </div>

            <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-paper)] p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                23.6% Fee Avoided (vs ₹0 Ladder)
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--accent-safe)]">
                {formatINR(report.summary.recoveryPlatformFeeAvoidedPaise, true)}
              </p>
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                GRO → Bima Bharosa → Ombudsman (₹0)
              </p>
            </div>
          </section>
        ) : null}

        {/* Parse Blocks View (when user runs Parse mode) */}
        {parseResult ? (
          <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-paper)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                  Document AI Parse Output ({parseResult.blockCount} blocks)
                </h2>
                <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                  job_id={parseResult.jobId} · language={parseResult.language} · status={parseResult.jobStatus}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setParseResult(null)}
                className="text-xs font-medium text-[var(--accent-primary)] underline"
              >
                Hide Parse Output
              </button>
            </div>
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {parseResult.blocks.map((block) => (
                <div
                  key={`${block.pageNum}-${block.blockId}`}
                  className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5 text-xs"
                >
                  <div className="mb-1 flex flex-wrap items-center gap-2 font-mono text-[10px] text-[var(--ink-muted)]">
                    <span className="rounded bg-[var(--bg-paper)] px-1.5 py-0.5 text-[var(--ink-secondary)]">
                      p.{block.pageNum}
                    </span>
                    <span>{block.layoutTag}</span>
                    {block.bboxNorm ? (
                      <span>
                        bbox [{block.bboxNorm.map((n) => n.toFixed(2)).join(", ")}]
                      </span>
                    ) : null}
                  </div>
                  <p className="whitespace-pre-wrap text-[var(--ink-primary)]">
                    {block.text}
                  </p>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* Main Split Ledger + Evidence Inspector */}
        {report ? (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* Paper Sheet Audit Ledger */}
            <section className="overflow-hidden rounded-md border border-[var(--border-hairline)] bg-[var(--bg-paper)] xl:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 py-3">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                    {report.bill.hospitalName}
                  </h2>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    {report.bill.tpaName ? `${report.bill.tpaName} · ` : ""}
                    {report.bill.billNumber ? `Bill #${report.bill.billNumber} · ` : ""}
                    Mode: <span className="font-mono">{report.bill.extractionMode}</span>
                    {report.bill.jobId ? (
                      <>
                        {" "}
                        · Job: <span className="font-mono">{report.bill.jobId}</span>
                      </>
                    ) : null}
                  </p>
                </div>

                {/* Filter Pills */}
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["all", `All (${report.summary.totalLineItems})`],
                      [
                        "disputable",
                        `Disputable (${report.summary.nppaViolationCount + report.summary.irdaiSubsumedCount})`,
                      ],
                      ["nppa", `NPPA (${report.summary.nppaViolationCount})`],
                      ["list_i", `List I (${report.summary.irdaiListICount})`],
                      [
                        "prism_queue",
                        `Prism Queue (${report.summary.queuedForPrismCount})`,
                      ],
                      [
                        "issues",
                        `Checks (${report.items.filter((i) => i.arithmeticIssues.length > 0).length})`,
                      ],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                        filter === key
                          ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-white"
                          : "border-[var(--border-hairline)] bg-[var(--bg-paper)] text-[var(--ink-secondary)] hover:bg-[var(--accent-neutral-bg)]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-card)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                      <th className="px-4 py-2.5 font-medium">Line Item</th>
                      <th className="px-3 py-2.5 text-right font-medium">Qty</th>
                      <th className="px-3 py-2.5 text-right font-medium">Billed</th>
                      <th className="px-3 py-2.5 text-right font-medium">Disallowed</th>
                      <th className="px-3 py-2.5 font-medium">Rule Verdict</th>
                      <th className="px-4 py-2.5 text-right font-medium">Disputable</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {filteredItems.map((item) => {
                      const badge = verdictBadge(item);
                      const isSelected = item.id === selectedItemId;
                      return (
                        <tr
                          key={item.id}
                          onClick={() => setSelectedItemId(item.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-[var(--accent-primary-soft)]"
                              : "hover:bg-[var(--bg-card)]"
                          }`}
                        >
                          <td className="max-w-[280px] px-4 py-2.5">
                            <div className="font-medium text-[var(--ink-primary)]">
                              {item.description}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[var(--ink-muted)]">
                              {item.source ? <span>p.{item.source.pageNum}</span> : null}
                              <span>conf {(item.confidence * 100).toFixed(0)}%</span>
                              {item.arithmeticIssues.length > 0 ? (
                                <span className="inline-flex items-center gap-0.5 rounded border border-[var(--accent-review-border)] bg-[var(--accent-review-bg)] px-1 text-[var(--accent-review)]">
                                  <AlertTriangle className="h-2.5 w-2.5" />
                                  {item.arithmeticIssues.length} flag
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--ink-secondary)]">
                            {item.quantity}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--ink-primary)]">
                            {formatINR(item.billedAmountPaise, true)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--ink-secondary)]">
                            {item.disallowedAmountPaise > 0
                              ? formatINR(item.disallowedAmountPaise, true)
                              : "—"}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-block whitespace-nowrap rounded border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${
                              item.disputablePaise > 0
                                ? "text-[var(--accent-dispute)]"
                                : "text-[var(--ink-muted)]"
                            }`}
                          >
                            {item.disputablePaise > 0
                              ? formatINR(item.disputablePaise, true)
                              : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Manual Quick-Add Line Tester */}
              <form
                onSubmit={handleAddManualItem}
                className="border-t border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 py-3"
              >
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  Test Any Line Item Deterministically
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <input
                    type="text"
                    placeholder="e.g. Drug-Eluting Stent (DES) or Hand Wash"
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    className="rounded border border-[var(--border-hairline)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-xs focus:border-[var(--accent-primary)] focus:outline-none sm:col-span-5"
                  />
                  <input
                    type="number"
                    min="0.1"
                    step="any"
                    placeholder="Qty"
                    value={newQty}
                    onChange={(e) => setNewQty(e.target.value)}
                    className="rounded border border-[var(--border-hairline)] bg-[var(--bg-paper)] px-2.5 py-1.5 font-mono text-xs tabular-nums focus:border-[var(--accent-primary)] focus:outline-none sm:col-span-1"
                  />
                  <input
                    type="text"
                    placeholder="Billed ₹"
                    value={newBilled}
                    onChange={(e) => setNewBilled(e.target.value)}
                    className="rounded border border-[var(--border-hairline)] bg-[var(--bg-paper)] px-2.5 py-1.5 font-mono text-xs tabular-nums focus:border-[var(--accent-primary)] focus:outline-none sm:col-span-2"
                  />
                  <input
                    type="text"
                    placeholder="Disallowed ₹"
                    value={newDisallowed}
                    onChange={(e) => setNewDisallowed(e.target.value)}
                    className="rounded border border-[var(--border-hairline)] bg-[var(--bg-paper)] px-2.5 py-1.5 font-mono text-xs tabular-nums focus:border-[var(--accent-primary)] focus:outline-none sm:col-span-2"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex items-center justify-center gap-1 rounded bg-[var(--ink-primary)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50 sm:col-span-2"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add &amp; Audit
                  </button>
                </div>
              </form>
            </section>

            {/* Right Evidence & Rule Citation Inspector */}
            <aside className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 xl:col-span-4">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                Grounded Evidence &amp; Citation
              </h3>

              {selectedItem ? (
                <div className="space-y-4">
                  <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-paper)] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-[var(--ink-primary)]">
                        {selectedItem.description}
                      </p>
                      <span
                        className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-medium ${verdictBadge(selectedItem).className}`}
                      >
                        {verdictBadge(selectedItem).label}
                      </span>
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--border-hairline)] pt-2.5 text-xs">
                      <div>
                        <dt className="text-[11px] text-[var(--ink-muted)]">Quantity</dt>
                        <dd className="font-mono font-medium tabular-nums">
                          {selectedItem.quantity}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[var(--ink-muted)]">Unit Rate</dt>
                        <dd className="font-mono font-medium tabular-nums">
                          {selectedItem.unitPricePaise !== null
                            ? formatINR(selectedItem.unitPricePaise, true)
                            : "Not stated"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[var(--ink-muted)]">Billed Amount</dt>
                        <dd className="font-mono font-semibold tabular-nums">
                          {formatINR(selectedItem.billedAmountPaise, true)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[var(--ink-muted)]">Disputable Amount</dt>
                        <dd className="font-mono font-semibold tabular-nums text-[var(--accent-dispute)]">
                          {formatINR(selectedItem.disputablePaise, true)}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Rule Matches */}
                  {selectedItem.ruleMatches.length > 0 ? (
                    <div className="space-y-2">
                      {selectedItem.ruleMatches.map((match) => (
                        <div
                          key={match.ruleId}
                          className="rounded border border-[var(--border-hairline)] bg-[var(--bg-paper)] p-3 text-xs"
                        >
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] font-semibold uppercase text-[var(--accent-primary)]">
                              {match.ruleId} · {match.ruleSource}
                            </span>
                            <span className="rounded bg-[var(--accent-neutral-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
                              match: &quot;{match.matchedKeyword}&quot;
                            </span>
                          </div>
                          <p className="font-semibold text-[var(--ink-primary)]">
                            {match.canonicalName}
                          </p>
                          <p className="mt-1 leading-relaxed text-[var(--ink-secondary)]">
                            {match.explanation}
                          </p>
                          <p className="mt-2 border-t border-[var(--border-hairline)] pt-2 font-mono text-[10px] text-[var(--ink-muted)]">
                            {match.citation}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : selectedItem.verdict === "QUEUED_FOR_PRISM" ? (
                    <div className="rounded border border-[var(--accent-review-border)] bg-[var(--accent-review-bg)] p-3 text-xs text-[var(--accent-review)]">
                      <p className="font-semibold">Unmatched — Queued for Phase 2 Prism</p>
                      <p className="mt-1 leading-relaxed">
                        No exact deterministic rule matched this item. In Phase 2, Sarvam Prism (<code>/v2/systemone</code>) will adjudicate it through the 3-band confidence router instead of letting a generative LLM guess.
                      </p>
                    </div>
                  ) : (
                    <div className="rounded border border-[var(--accent-safe-border)] bg-[var(--accent-safe-bg)] p-3 text-xs text-[var(--accent-safe)]">
                      No IRDAI List I–IV or NPPA ceiling violation matched deterministically.
                    </div>
                  )}

                  {/* Arithmetic & OCR Confidence Warnings */}
                  {selectedItem.arithmeticIssues.length > 0 ? (
                    <div className="space-y-2">
                      {selectedItem.arithmeticIssues.map((issue) => (
                        <div
                          key={`${issue.code}-${issue.message}`}
                          className="flex items-start gap-2 rounded border border-[var(--accent-review-border)] bg-[var(--accent-review-bg)] p-3 text-xs text-[var(--accent-review)]"
                        >
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <div>
                            <p className="font-mono text-[10px] font-semibold uppercase">
                              {issue.code}
                            </p>
                            <p className="mt-0.5 leading-relaxed">{issue.message}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {/* Grounded Source Anchor */}
                  <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-paper)] p-3 text-xs">
                    <p className="mb-1.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
                      Source Anchor (Document AI Bounding Box)
                    </p>
                    {selectedItem.source ? (
                      <div className="space-y-1 font-mono text-[11px] text-[var(--ink-muted)]">
                        <div>File: {selectedItem.source.filename}</div>
                        <div>Page: {selectedItem.source.pageNum}</div>
                        <div>
                          Confidence: {(selectedItem.confidence * 100).toFixed(1)}%
                        </div>
                        {selectedItem.source.bboxNorm ? (
                          <div>
                            bbox_norm: [
                            {selectedItem.source.bboxNorm
                              .map((n) => n.toFixed(3))
                              .join(", ")}
                            ]
                          </div>
                        ) : (
                          <div>bbox_norm: not returned</div>
                        )}
                      </div>
                    ) : (
                      <p className="text-[var(--ink-muted)]">
                        Manual entry — no OCR page anchor attached.
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[var(--ink-muted)]">
                  Select any row in the ledger to inspect its deterministic rule match, integer-paise arithmetic check, and source bounding box.
                </p>
              )}
            </aside>
          </div>
        ) : null}

        {/* Footer — Phase Discipline */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3 text-[11px] text-[var(--ink-muted)]">
          <span>
            Aran Phase 1 · Rule Packs: IRDAI <code className="font-mono">{health.irdaiVersion}</code> · NPPA{" "}
            <code className="font-mono">{health.nppaVersion}</code> · Engine{" "}
            <code className="font-mono">{health.engineVersion}</code>
          </span>
          <span>
            Illustrative sample bill figures included for Day-1 verification. Not legal or medical advice.
          </span>
        </footer>
      </main>
    </div>
  );
}
