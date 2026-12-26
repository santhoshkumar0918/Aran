"use client";

import { ShieldCheck } from "lucide-react";
import type { RulePackId } from "@/lib/audit/rule-engine";

export interface HeaderBarProps {
  sarvamConfigured: boolean;
  consumablesAddon: boolean;
  onToggleConsumablesAddon: (next: boolean) => void;
  activePack: RulePackId;
  onChangePack: (pack: RulePackId) => void;
  isAuditing?: boolean;
}

export function HeaderBar({
  sarvamConfigured,
  consumablesAddon,
  onToggleConsumablesAddon,
  activePack,
  onChangePack,
  isAuditing = false,
}: HeaderBarProps) {
  const isRbiPreview = activePack === "rbi_preview";

  return (
    <header className="sticky top-0 z-30 border-b border-[#25303D] bg-[#11161D] text-white">
      <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand Wordmark + Coral Mark + Track Badge */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="inline-block h-2.5 w-2.5 shrink-0 bg-[#FF5A36]"
              aria-hidden="true"
            />
            <span className="text-[15px] font-semibold tracking-tight text-white">
              Aran <span className="font-normal text-[#94A3B8]">·</span>{" "}
              <span className="font-medium text-[#E2E8F0]">அரண்</span>
            </span>
          </div>

          <span className="hidden h-4 w-px bg-[#2A3544] sm:inline-block" />

          <span className="inline-flex items-center gap-1.5 border border-[#2B3746] bg-[#18202A] px-2.5 py-0.5 text-[11px] font-medium tracking-wide text-[#CBD5E1]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#FF5A36]" />
            Save More Money · ₹0 Statutory Escalation
          </span>
        </div>

        {/* Right Controls: Rule Pack Switcher + Document AI Status + Consumables Add-on */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {/* Compact Rule Pack Pill Switcher */}
          <div
            className="inline-flex border border-[#2B3746] bg-[#0B0F14] p-0.5"
            role="group"
            aria-label="Rule Pack Switcher"
          >
            <button
              type="button"
              onClick={() => onChangePack("irdai")}
              className={`swiss-focus cursor-pointer px-2.5 py-1 text-[11px] font-medium transition-colors ${
                activePack === "irdai"
                  ? "bg-[#FF5A36] text-white"
                  : "text-[#CBD5E1] hover:text-white"
              }`}
            >
              IRDAI Hospital Bill
            </button>
            <button
              type="button"
              onClick={() => onChangePack("rbi_preview")}
              className={`swiss-focus cursor-pointer px-2.5 py-1 text-[11px] font-medium transition-colors ${
                isRbiPreview
                  ? "bg-[#FF5A36] text-white"
                  : "text-[#CBD5E1] hover:text-white"
              }`}
            >
              RBI Dark Pattern · Preview
            </button>
          </div>

          {/* Document AI Status Pill */}
          <div
            className="inline-flex items-center gap-2 border border-[#2B3746] bg-[#18202A] px-2.5 py-1 text-[11px] font-medium text-[#CBD5E1]"
            title={
              sarvamConfigured
                ? "Sarvam Document AI & Prism live keys configured on server"
                : "Demo & deterministic rule engine active; configure SARVAM_API_KEY on server for live Vision/Prism"
            }
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                sarvamConfigured ? "bg-[#34D399]" : "bg-[#FF5A36]"
              }`}
              aria-hidden="true"
            />
            <span>
              Document AI:{" "}
              <span className="font-mono text-white">
                {sarvamConfigured ? "Live" : "Demo / Offline"}
              </span>
            </span>
          </div>

          {/* Consumables Add-on Toggle (active in IRDAI mode) */}
          <div
            className={`flex items-center gap-2.5 border border-[#2B3746] bg-[#18202A] px-3 py-1 ${
              isRbiPreview ? "opacity-50" : ""
            }`}
            title={
              isRbiPreview
                ? "Consumables Add-on applies to IRDAI Hospital Bill mode"
                : "Toggle IRDAI List I Consumables Add-on rider"
            }
          >
            <div className="flex flex-col leading-none">
              <span className="text-[11px] font-medium text-white">
                Consumables Add-on
              </span>
              <span className="mt-0.5 text-[10px] text-[#94A3B8]">
                {consumablesAddon
                  ? "Policy covers List II–IV"
                  : "Standard (List II–IV subsumed)"}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={consumablesAddon}
              aria-label="Toggle Consumables Add-on"
              disabled={isAuditing || isRbiPreview}
              onClick={() => onToggleConsumablesAddon(!consumablesAddon)}
              className={`swiss-focus relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                consumablesAddon
                  ? "border-[#FF5A36] bg-[#FF5A36]"
                  : "border-[#3B4A5C] bg-[#0B0F14]"
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 bg-white transition-transform ${
                  consumablesAddon ? "translate-x-[18px]" : "translate-x-[2px]"
                }`}
              />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
