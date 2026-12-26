"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileSearch,
  ScanLine,
} from "lucide-react";
import type { WorkbenchLineItem } from "@/components/AuditWorkspace";
import { formatINR } from "@/lib/money";

export interface RawPreviewExcerpt {
  id: string;
  pageNum: number;
  description: string;
  amountInr: string;
}

export interface RawPreviewData {
  hospitalName?: string;
  billNumber?: string | null;
  tpaName?: string | null;
  excerpts: RawPreviewExcerpt[];
}

export interface BillProofViewerProps {
  items: WorkbenchLineItem[];
  activeItemId: string | null;
  onSelectItem: (id: string | null) => void;
  hospitalName: string;
  patientName?: string | null;
  policyNumber?: string | null;
  tpaName?: string | null;
  claimNumber?: string | null;
  billNumber?: string | null;
  admissionDate?: string | null;
  dischargeDate?: string | null;
  pageCount: number;
  totalBilledPaise: number;
  totalDisallowedPaise: number;
  flaggedDisputablePaise: number;
  pendingCheckCount: number;
  firstPendingItemId?: string | null;
  rawPreview?: RawPreviewData | null;
  isLiveUpload?: boolean;
}

function scrollToAuditRow(id: string) {
  const row = document.getElementById(`audit-row-${id}`);
  if (row) {
    row.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

function getBoxVisualStyle(
  item: WorkbenchLineItem,
  isActive: boolean,
): {
  frameClass: string;
  tagLabel: string | null;
  tagClass: string;
} {
  const isFlagged =
    item.band === "auto_flag" ||
    (item.band === "human_check" &&
      item.userDecision === "confirmed_disputable");
  const isPendingCheck =
    item.band === "human_check" && item.userDecision === null;

  if (isFlagged) {
    return {
      frameClass: isActive
        ? "border-2 border-[#FF5A36] bg-[#FF5A36]/18 text-[#11161D] ring-2 ring-[#FF5A36]/40 animate-pulse"
        : "border-[1.5px] border-[#FF5A36] bg-[#FFF1ED]/90 text-[#11161D] hover:bg-[#FF5A36]/15",
      tagLabel: item.matchedRule.startsWith("NPPA")
        ? "NPPA"
        : item.band === "auto_flag"
          ? "FLAG"
          : "CONFIRMED",
      tagClass: "bg-[#FF5A36] text-white",
    };
  }

  if (isPendingCheck) {
    return {
      frameClass: isActive
        ? "border-2 border-dashed border-[#FF5A36] bg-[#FFF1ED] text-[#11161D] ring-2 ring-[#FF5A36]/40 animate-pulse"
        : "border-[1.5px] border-dashed border-[#FF5A36] bg-[#FFF8F6]/95 text-[#11161D] hover:bg-[#FFF1ED]",
      tagLabel: "CHECK",
      tagClass: "bg-[#11161D] text-white",
    };
  }

  return {
    frameClass: isActive
      ? "border-[1.5px] border-[#11161D] bg-[#E6EBF0]/80 text-[#11161D] ring-1 ring-[#11161D]/30"
      : "border border-[#DCE3EB] bg-white/90 text-[#5B6F82] hover:border-[#94A3B8] hover:text-[#11161D]",
    tagLabel: null,
    tagClass: "",
  };
}

export function BillProofViewer({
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
  pendingCheckCount,
  firstPendingItemId = null,
  rawPreview = null,
  isLiveUpload = false,
}: BillProofViewerProps) {
  const [selectedPage, setSelectedPage] = useState<number>(1);

  const itemsWithBBox = items.filter(
    (item): item is WorkbenchLineItem & { bbox: NonNullable<WorkbenchLineItem["bbox"]> } =>
      Boolean(item.bbox),
  );
  const hasBBoxes = itemsWithBBox.length > 0;

  // Derive total pages from explicit pageCount or bbox page numbers
  const maxItemPage = items.reduce(
    (max, item) => Math.max(max, item.bbox?.pageNum ?? item.pageNum ?? 1),
    1,
  );
  const totalPages = Math.max(1, pageCount, maxItemPage);

  // Follow active item's page automatically when user hovers/clicks a row in the audit table
  const activeItem = activeItemId
    ? items.find((item) => item.id === activeItemId) ?? null
    : null;
  const activeItemPage = activeItem
    ? (activeItem.bbox?.pageNum ?? activeItem.pageNum ?? 1)
    : null;
  const effectivePage = Math.min(
    totalPages,
    Math.max(1, activeItemPage ?? selectedPage),
  );

  const pageItems = itemsWithBBox.filter(
    (item) => item.bbox.pageNum === effectivePage,
  );

  function handlePageChange(nextPage: number) {
    const clamped = Math.min(totalPages, Math.max(1, nextPage));
    setSelectedPage(clamped);
    if (activeItemId) {
      onSelectItem(null);
    }
  }

  function handleBoxClick(id: string) {
    onSelectItem(id);
    scrollToAuditRow(id);
  }

  return (
    <aside
      aria-label="Grounded Bill Proof Viewer"
      className="border border-[#11161D] bg-[#11161D] text-white lg:sticky lg:top-20 lg:self-start"
    >
      {/* Top Midnight Charcoal Frame Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#25303D] px-3 py-2.5">
        <div className="flex items-center gap-2">
          <ScanLine className="h-3.5 w-3.5 text-[#FF5A36]" />
          <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-white">
            {hasBBoxes
              ? `Bill Proof · Page ${effectivePage}/${totalPages}`
              : "Live OCR Excerpt"}
          </span>
        </div>

        {/* Page Switcher (shown whenever multiple pages exist) */}
        {totalPages > 1 && hasBBoxes ? (
          <div
            className="flex items-center gap-1"
            role="group"
            aria-label="Bill pages"
          >
            <button
              type="button"
              onClick={() => handlePageChange(effectivePage - 1)}
              disabled={effectivePage <= 1}
              aria-label="Previous page"
              className="swiss-focus inline-flex h-6 w-6 cursor-pointer items-center justify-center border border-[#2B3746] bg-[#1A222D] text-[#CBD5E1] hover:border-[#FF5A36] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
              (pageNum) => {
                const isCurrent = pageNum === effectivePage;
                const pageHasFlag = itemsWithBBox.some(
                  (i) =>
                    i.bbox.pageNum === pageNum &&
                    (i.band === "auto_flag" ||
                      (i.band === "human_check" && i.userDecision === null)),
                );
                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => handlePageChange(pageNum)}
                    className={`swiss-focus relative inline-flex h-6 min-w-[26px] cursor-pointer items-center justify-center border px-1.5 font-mono text-[10.5px] font-medium tabular-nums transition-colors ${
                      isCurrent
                        ? "border-[#FF5A36] bg-[#FF5A36] text-white"
                        : "border-[#2B3746] bg-[#1A222D] text-[#CBD5E1] hover:border-[#94A3B8] hover:text-white"
                    }`}
                  >
                    P{pageNum}
                    {pageHasFlag && !isCurrent && (
                      <span
                        className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-[#FF5A36]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              },
            )}
            <button
              type="button"
              onClick={() => handlePageChange(effectivePage + 1)}
              disabled={effectivePage >= totalPages}
              aria-label="Next page"
              className="swiss-focus inline-flex h-6 w-6 cursor-pointer items-center justify-center border border-[#2B3746] bg-[#1A222D] text-[#CBD5E1] hover:border-[#FF5A36] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <span className="font-mono text-[10px] text-[#94A3B8]">
            {isLiveUpload ? "Vision 2.1 Extract" : "Normalized BBox Overlay"}
          </span>
        )}
      </div>

      {/* Tactile Paper Sheet Wrapper (tight padding, zero dead black void) */}
      <div className="p-2.5">
        {hasBBoxes ? (
          <div className="relative aspect-[1/1.22] w-full border border-[#C9D3DE] bg-white text-[#11161D]">
            {/* Reconstructed Hospital Invoice Header + Column Guide (Top 17%) */}
            <div className="flex h-[17%] flex-col justify-between border-b border-[#C9D3DE] bg-[#F6F8FA] px-3 pt-2 pb-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-bold uppercase tracking-tight text-[#11161D]">
                    {hospitalName}
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[9.5px] text-[#5B6F82]">
                    {billNumber ? `BILL ${billNumber}` : "INPATIENT BILL"}
                    {claimNumber ? ` · CLAIM ${claimNumber}` : ""}
                  </div>
                </div>
                <span className="shrink-0 border border-[#C9D3DE] bg-white px-1.5 py-0.5 font-mono text-[9px] font-semibold tabular-nums text-[#334659]">
                  PG {effectivePage}/{totalPages}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-x-2 border-t border-[#DCE3EB] pt-1 font-mono text-[8.5px] text-[#334659]">
                <span className="truncate">
                  {patientName ? `PT: ${patientName}` : "PATIENT RECORD"}
                  {policyNumber ? ` · ${policyNumber}` : ""}
                </span>
                <span className="shrink-0 tabular-nums text-[#5B6F82]">
                  {admissionDate && dischargeDate
                    ? `${admissionDate} → ${dischargeDate}`
                    : tpaName || "CASHLESS / TPA"}
                </span>
              </div>

              <div className="flex items-center justify-between font-mono text-[8px] font-semibold uppercase tracking-[0.06em] text-[#5B6F82]">
                <span>Line Item Description</span>
                <span>Billed / Disputed</span>
              </div>
            </div>

            {/* Clickable Normalized Bounding Boxes Overlay */}
            {pageItems.map((item) => {
              const { bbox } = item;
              const isActive = activeItemId === item.id;
              const visual = getBoxVisualStyle(item, isActive);
              const showDisputable =
                item.disputablePaise > 0 &&
                item.userDecision !== "kept_excluded";
              // Expand narrow description-column OCR boxes (e.g. Vision 2.1) to a full readable row
              const isNarrowColumnBox = bbox.width < 55;
              const boxLeft = isNarrowColumnBox ? 5 : bbox.x;
              const boxWidth = isNarrowColumnBox ? 90 : bbox.width;
              const boxTop = Math.max(18, bbox.y);
              const boxHeight = isNarrowColumnBox
                ? Math.max(bbox.height, 3.0)
                : bbox.height;

              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => onSelectItem(item.id)}
                  onMouseLeave={() => {
                    if (activeItemId === item.id) onSelectItem(null);
                  }}
                  onClick={() => handleBoxClick(item.id)}
                  style={{
                    left: `${boxLeft}%`,
                    top: `${boxTop}%`,
                    width: `${boxWidth}%`,
                    height: `${boxHeight}%`,
                  }}
                  aria-label={`${item.description} — ${formatINR(item.billedAmountPaise)}`}
                  className={`swiss-focus group absolute flex cursor-pointer items-center justify-between gap-2 overflow-hidden px-2 text-left transition-colors ${visual.frameClass}`}
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    {visual.tagLabel && (
                      <span
                        className={`shrink-0 px-1 py-[1px] font-mono text-[8px] font-semibold uppercase tracking-wider ${visual.tagClass}`}
                      >
                        {visual.tagLabel}
                      </span>
                    )}
                    <span className="truncate text-[10px] font-medium leading-none">
                      {item.description}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 font-mono text-[9.5px] tabular-nums">
                    <span>{formatINR(item.billedAmountPaise)}</span>
                    {showDisputable && (
                      <span className="font-semibold text-[#C83416]">
                        ({formatINR(item.disputablePaise)})
                      </span>
                    )}
                  </div>
                </button>
              );
            })}

            {/* Reconstructed Bottom Bill Totals & Grounded Stamp (Bottom ~32%) */}
            <div className="absolute inset-x-0 bottom-0 border-t border-[#C9D3DE] bg-[#F6F8FA] px-3 py-2.5">
              <div className="grid grid-cols-3 gap-2 font-mono text-[9.5px] tabular-nums">
                <div>
                  <div className="text-[8.5px] uppercase tracking-wider text-[#5B6F82]">
                    Total Billed
                  </div>
                  <div className="mt-0.5 font-semibold text-[#11161D]">
                    {formatINR(totalBilledPaise)}
                  </div>
                </div>
                <div>
                  <div className="text-[8.5px] uppercase tracking-wider text-[#5B6F82]">
                    TPA Disallowed
                  </div>
                  <div className="mt-0.5 font-semibold text-[#334659]">
                    {formatINR(totalDisallowedPaise)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[8.5px] uppercase tracking-wider text-[#5B6F82]">
                    Verified Flagged
                  </div>
                  <div className="mt-0.5 font-bold text-[#FF5A36]">
                    {formatINR(flaggedDisputablePaise)}
                  </div>
                </div>
              </div>

              <div className="mt-2 flex items-center justify-between border-t border-[#DCE3EB] pt-1.5 font-mono text-[8.5px] text-[#5B6F82]">
                <span>
                  Hover or click any coral box to jump to ledger row
                </span>
                <span className="font-semibold uppercase tracking-wider text-[#334659]">
                  Grounded BBox
                </span>
              </div>
            </div>
          </div>
        ) : (
          /* Graceful Live-Upload Excerpt Strip when uploaded file lacks bounding boxes */
          <div className="border border-[#C9D3DE] bg-white text-[#11161D]">
            <div className="border-b border-[#C9D3DE] bg-[#F6F8FA] px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <FileSearch className="h-3.5 w-3.5 shrink-0 text-[#FF5A36]" />
                  <span className="truncate text-[11.5px] font-semibold text-[#11161D]">
                    {rawPreview?.hospitalName || hospitalName}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-[9.5px] text-[#5B6F82]">
                  {totalPages} {totalPages === 1 ? "page" : "pages"}
                </span>
              </div>
              <div className="mt-0.5 truncate font-mono text-[10px] text-[#5B6F82]">
                {rawPreview?.billNumber || billNumber
                  ? `Bill ${rawPreview?.billNumber || billNumber}`
                  : "Structured OCR Excerpts"}
                {rawPreview?.tpaName || tpaName
                  ? ` · ${rawPreview?.tpaName || tpaName}`
                  : ""}
              </div>
            </div>

            <div className="max-h-[420px] divide-y divide-[#DCE3EB] overflow-y-auto">
              {(rawPreview?.excerpts && rawPreview.excerpts.length > 0
                ? rawPreview.excerpts
                : items.map((i) => ({
                    id: i.id,
                    pageNum: i.pageNum ?? 1,
                    description: i.description,
                    amountInr: formatINR(i.billedAmountPaise),
                  }))
              ).map((excerpt) => {
                const matchedItem = items.find((i) => i.id === excerpt.id);
                const isActive = activeItemId === excerpt.id;
                const isFlagged =
                  matchedItem &&
                  (matchedItem.band === "auto_flag" ||
                    (matchedItem.band === "human_check" &&
                      matchedItem.userDecision !== "kept_excluded"));

                return (
                  <button
                    key={excerpt.id}
                    type="button"
                    onMouseEnter={() => onSelectItem(excerpt.id)}
                    onMouseLeave={() => {
                      if (activeItemId === excerpt.id) onSelectItem(null);
                    }}
                    onClick={() => handleBoxClick(excerpt.id)}
                    className={`swiss-focus flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                      isActive
                        ? "bg-[#FFF1ED]"
                        : isFlagged
                          ? "border-l-2 border-l-[#FF5A36] bg-white hover:bg-[#FFF8F6]"
                          : "bg-white hover:bg-[#F6F8FA]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11.5px] font-medium text-[#11161D]">
                        {excerpt.description}
                      </div>
                      <div className="font-mono text-[9.5px] text-[#5B6F82]">
                        p.{excerpt.pageNum}
                        {matchedItem ? ` · ${matchedItem.matchedRule}` : ""}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[#11161D]">
                      {excerpt.amountInr}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="border-t border-[#C9D3DE] bg-[#F6F8FA] px-3 py-2 font-mono text-[9.5px] text-[#5B6F82]">
              Live upload extracted without page coordinates — click any excerpt
              to highlight its ledger row.
            </div>
          </div>
        )}
      </div>

      {/* Tight Confidence-Gate Summary Bar anchored directly beneath paper */}
      <div className="flex items-center justify-between gap-2 border-t border-[#25303D] bg-[#1A222D] px-3 py-2 text-[11.5px]">
        {pendingCheckCount > 0 ? (
          <>
            <div className="flex items-center gap-2 font-medium text-[#FF5A36]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="tabular-nums">
                {pendingCheckCount}{" "}
                {pendingCheckCount === 1 ? "item needs" : "items need"}{" "}
                confirmation
              </span>
            </div>
            {firstPendingItemId && (
              <button
                type="button"
                onClick={() => handleBoxClick(firstPendingItemId)}
                className="swiss-focus cursor-pointer font-mono text-[10.5px] font-semibold text-white underline decoration-[#FF5A36] underline-offset-2 hover:text-[#FF5A36]"
              >
                Review →
              </button>
            )}
          </>
        ) : (
          <div className="flex w-full items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-medium text-[#34D399]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>All items verified ✓</span>
            </div>
            <span className="font-mono text-[10px] text-[#94A3B8]">
              Export Unlocked
            </span>
          </div>
        )}
      </div>
    </aside>
  );
}
