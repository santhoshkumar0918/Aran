"use client";

import { ShieldAlert, ShieldCheck } from "lucide-react";
import {
  calculateAuditEconomics,
  calculateAuditEconomicsPaise,
  type DocAiPricingMode,
} from "@/lib/economics";
import { formatINR } from "@/lib/money";

export interface KpiAndEconomicsBarProps {
  totalBilledPaise: number;
  totalItemsCount: number;
  flaggedDisputablePaise: number;
  flaggedItemsCount: number;
  needsCheckPaise: number;
  needsCheckCount: number;
  // Telemetry & Economics inputs
  pages: number;
  docAiMode?: DocAiPricingMode;
  prismInputTokens: number;
  draftInputTokens?: number;
  draftOutputTokens?: number;
  ttsChars?: number;
  dictateMinutes?: number;
  prismLatencyMs?: number | null;
  securitySafe: boolean;
  securityFlagCount?: number;
}

export function KpiAndEconomicsBar({
  totalBilledPaise,
  totalItemsCount,
  flaggedDisputablePaise,
  flaggedItemsCount,
  needsCheckPaise,
  needsCheckCount,
  pages,
  docAiMode = "parse",
  prismInputTokens,
  draftInputTokens = 0,
  draftOutputTokens = 0,
  ttsChars = 0,
  dictateMinutes = 0,
  prismLatencyMs = null,
  securitySafe,
  securityFlagCount = 0,
}: KpiAndEconomicsBarProps) {
  const econInput = {
    pages,
    docAiMode,
    prismInputTokens,
    draftInputTokens,
    draftOutputTokens,
    ttsChars,
    dictateMinutes,
    flaggedAmountPaise: flaggedDisputablePaise,
  };

  const economics = calculateAuditEconomics(econInput);
  const economicsPaise = calculateAuditEconomicsPaise(econInput);

  return (
    <section
      aria-label="Audit KPIs and Unit Economics"
      className="swiss-paper overflow-hidden"
    >
      {/* 4-Cell Architectural KPI Grid */}
      <div className="grid grid-cols-1 divide-y divide-[#C9D3DE] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {/* Cell 1: Total Billed */}
        <div className="border-[#C9D3DE] p-4 sm:border-b sm:border-r lg:border-b-0 lg:border-r-0">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#5B6F82]">
            Total Billed
          </div>
          <div className="mt-1.5 font-mono text-[24px] font-semibold tracking-tight tabular-nums text-[#11161D]">
            {formatINR(totalBilledPaise)}
          </div>
          <div className="mt-1 font-mono text-[11px] tabular-nums text-[#5B6F82]">
            {totalItemsCount} extracted line{" "}
            {totalItemsCount === 1 ? "item" : "items"}
          </div>
        </div>

        {/* Cell 2: Flagged Disputable */}
        <div className="border-[#C9D3DE] p-4 sm:border-b lg:border-b-0">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#5B6F82]">
              Flagged Disputable
            </span>
            <span className="inline-block h-2 w-2 bg-[#FF5A36]" />
          </div>
          <div className="mt-1.5 font-mono text-[24px] font-semibold tracking-tight tabular-nums text-[#FF5A36]">
            {formatINR(flaggedDisputablePaise)}
          </div>
          <div className="mt-1 font-mono text-[11px] tabular-nums text-[#334659]">
            {flaggedItemsCount}{" "}
            {flaggedItemsCount === 1 ? "line" : "lines"} verified disputable
          </div>
        </div>

        {/* Cell 3: Needs Your Check */}
        <div className="border-[#C9D3DE] p-4 sm:border-r lg:border-r-0">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#5B6F82]">
            Needs Your Check
          </div>
          <div className="mt-1.5 font-mono text-[24px] font-semibold tracking-tight tabular-nums text-[#11161D]">
            {formatINR(needsCheckPaise)}
          </div>
          <div className="mt-1 font-mono text-[11px] tabular-nums text-[#5B6F82]">
            {needsCheckCount > 0 ? (
              <span className="font-medium text-[#11161D]">
                {needsCheckCount}{" "}
                {needsCheckCount === 1 ? "item" : "items"} awaiting 1-tap confirm
              </span>
            ) : (
              <span className="text-[#17663A]">All queued items verified ✓</span>
            )}
          </div>
        </div>

        {/* Cell 4: Est. Savings vs. 23.6% Fee */}
        <div className="p-4">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#5B6F82]">
            Est. Savings vs. 23.6% Fee
          </div>
          <div className="mt-1.5 font-mono text-[24px] font-semibold tracking-tight tabular-nums text-[#11161D]">
            {formatINR(economicsPaise.netSavedByUsingAranPaise)}
          </div>
          <div className="mt-1 font-mono text-[11px] tabular-nums text-[#5B6F82]">
            23.6% commercial fee:{" "}
            {formatINR(economicsPaise.commercialMiddlemanFeePaise)}
          </div>
        </div>
      </div>

      {/* Midnight Charcoal Telemetry Strip */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-[#11161D] bg-[#11161D] px-4 py-2 font-mono text-[11.5px] tabular-nums text-[#CBD5E1]">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span>
            Prism{" "}
            <strong className="font-semibold text-white">
              {formatINR(economicsPaise.prismCostPaise, true)}
            </strong>
            {prismLatencyMs !== null && prismLatencyMs > 0 && (
              <span className="text-[#94A3B8]"> ({prismLatencyMs}ms)</span>
            )}
          </span>
          <span className="text-[#475569]">·</span>
          <span>
            Total Audit{" "}
            <strong className="font-semibold text-white">
              {formatINR(economicsPaise.auditCostPaise, true)}
            </strong>
            <span className="hidden text-[#94A3B8] sm:inline">
              {" "}
              (₹{economics.auditCostInr.toFixed(2)})
            </span>
          </span>
          <span className="text-[#475569]">·</span>
          <span>
            Middleman Fee Saved{" "}
            <strong className="font-semibold text-[#FF5A36]">
              {formatINR(economicsPaise.netSavedByUsingAranPaise)}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {securitySafe ? (
            <>
              <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" />
              <span>
                Security Guard:{" "}
                <strong className="font-semibold text-white">Clean</strong>
              </span>
            </>
          ) : (
            <>
              <ShieldAlert className="h-3.5 w-3.5 text-[#FF5A36]" />
              <span>
                Security Guard:{" "}
                <strong className="font-semibold text-[#FF5A36]">
                  {securityFlagCount > 0
                    ? `${securityFlagCount} Flagged`
                    : "Injection Blocked"}
                </strong>
              </span>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
