"use client";

import { useMemo, useState } from "react";
import {
  AuditWorkspace,
  type AuditBand,
  type BriefLang,
  type HumanDecision,
  type PacketType,
  type WorkbenchLineItem,
} from "@/components/AuditWorkspace";
import { HeaderBar } from "@/components/HeaderBar";
import { IntakeStrip, type ScenarioOption } from "@/components/IntakeStrip";
import { KpiAndEconomicsBar } from "@/components/KpiAndEconomicsBar";
import {
  DEMO_SCENARIOS,
  type DemoScenario,
  type DemoScenarioItem,
} from "@/data/demo-scenarios";
import type { DocAiPricingMode } from "@/lib/economics";
import { formatINR, sumPaise } from "@/lib/money";
import type { EnrichedAuditedLineItem } from "@/lib/sarvam-prism";
import type { ExtractedLineItem, SupportedLanguage } from "@/lib/types";

export interface AranWorkbenchProps {
  sarvamConfigured: boolean;
}

interface BillMetadataState {
  hospitalName: string;
  patientName: string | null;
  policyNumber: string | null;
  tpaName: string | null;
  claimNumber: string | null;
  billNumber: string | null;
  admissionDate: string | null;
  dischargeDate: string | null;
  language: SupportedLanguage;
  pages: number;
  docAiMode: DocAiPricingMode;
}

interface TelemetryState {
  prismLatencyMs: number | null;
  prismInputTokens: number;
  draftInputTokens: number;
  draftOutputTokens: number;
  ttsChars: number;
  dictateMinutes: number;
  securitySafe: boolean;
  securityFlagCount: number;
}

function deriveBandFromScenarioItem(item: DemoScenarioItem): AuditBand {
  if (item.prismBand) return item.prismBand;
  if (
    item.verdict === "DISPUTABLE_NPPA_CAP" ||
    item.verdict === "DISPUTABLE_SUBSUMED"
  ) {
    return "auto_flag";
  }
  if (item.verdict === "QUEUED_FOR_PRISM") {
    return "human_check";
  }
  return "excluded";
}

function mapScenarioItemToWorkbench(
  item: DemoScenarioItem,
  consumablesAddon: boolean,
): WorkbenchLineItem {
  const baseBand = deriveBandFromScenarioItem(item);
  const isListI = item.matchedRule.includes("List I");
  if (consumablesAddon && isListI && item.disallowedAmountPaise > 0) {
    return {
      id: item.id,
      description: item.description,
      category: item.category,
      quantity: item.quantity,
      billedAmountPaise: item.billedAmountPaise,
      disallowedAmountPaise: item.disallowedAmountPaise,
      disputablePaise: item.disallowedAmountPaise,
      band: "auto_flag",
      userDecision: null,
      prismConfidence: item.prismConfidence,
      matchedRule: "IRDAI List I (Add-on)",
      citation: `${item.citation} + Consumables Add-on`,
      explanation: `${item.explanation} Consumables Add-on rider is enabled, making this disallowed charge disputable.`,
      pageNum: item.bbox.pageNum,
    };
  }

  return {
    id: item.id,
    description: item.description,
    category: item.category,
    quantity: item.quantity,
    billedAmountPaise: item.billedAmountPaise,
    disallowedAmountPaise: item.disallowedAmountPaise,
    disputablePaise: item.disputablePaise,
    band: baseBand,
    userDecision: null,
    prismConfidence: item.prismConfidence,
    matchedRule: item.matchedRule,
    citation: item.citation,
    explanation: item.explanation,
    pageNum: item.bbox.pageNum,
  };
}

function mapApiItemToWorkbench(item: EnrichedAuditedLineItem): WorkbenchLineItem {
  return {
    id: item.id,
    description: item.description,
    category: item.category,
    quantity: item.quantity,
    billedAmountPaise: item.billedAmountPaise,
    disallowedAmountPaise: item.disallowedAmountPaise,
    disputablePaise: item.disputablePaise,
    band: item.prismBand,
    userDecision: null,
    prismConfidence: item.prismConfidence,
    matchedRule: item.matchedRule,
    citation: item.citation,
    explanation: item.explanation,
    pageNum: item.source?.pageNum ?? item.bbox?.pageNum,
  };
}

function buildDeterministicSummaryText(
  hospitalName: string,
  totalBilledPaise: number,
  flaggedPaise: number,
  pendingCount: number,
  pendingPaise: number,
): string {
  const billedStr = formatINR(totalBilledPaise);
  const flaggedStr = formatINR(flaggedPaise);
  if (pendingCount > 0) {
    return `Out of ${billedStr} billed by ${hospitalName}, ${flaggedStr} is verified as disputable under IRDAI and NPPA rules. ${pendingCount} additional line ${pendingCount === 1 ? "item" : "items"} totalling ${formatINR(pendingPaise)} need your one-tap confirmation before generating a formal packet. You can escalate verified charges at ₹0 cost via the hospital desk, insurer GRO, or IRDAI Bima Bharosa.`;
  }
  return `Out of ${billedStr} billed by ${hospitalName}, ${flaggedStr} is verified as disputable under IRDAI and NPPA statutory rules. All queued items have been reviewed and locked into your verified ledger. You can now generate and copy your ₹0 statutory dispute packet below.`;
}

function toSpeakLanguage(lang: BriefLang): "en-IN" | "ta-IN" | "hi-IN" {
  if (lang === "ta") return "ta-IN";
  if (lang === "hi") return "hi-IN";
  return "en-IN";
}

const SCENARIO_OPTIONS: ReadonlyArray<ScenarioOption> = DEMO_SCENARIOS.map(
  (s) => ({
    id: s.id,
    label:
      s.id === "unbundled-consumables"
        ? "Unbundled Consumables"
        : s.id === "room-rent-proportionate"
          ? "Room-Rent Proportionate"
          : "Cashless Delay >3h",
    sublabel: s.subtitle,
  }),
);

export function AranWorkbench({ sarvamConfigured }: AranWorkbenchProps) {
  const initialScenario = DEMO_SCENARIOS[0] as DemoScenario;

  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(
    initialScenario.id,
  );
  const [consumablesAddon, setConsumablesAddon] = useState<boolean>(
    initialScenario.consumablesAddon,
  );
  const [uploadedFilename, setUploadedFilename] = useState<string | null>(null);

  const [billMeta, setBillMeta] = useState<BillMetadataState>({
    hospitalName: initialScenario.hospitalName,
    patientName: initialScenario.patientName,
    policyNumber: initialScenario.policyNumber,
    tpaName: initialScenario.tpaName,
    claimNumber: initialScenario.claimNumber,
    billNumber: initialScenario.billNumber,
    admissionDate: initialScenario.admissionDate,
    dischargeDate: initialScenario.dischargeDate,
    language: initialScenario.language,
    pages: initialScenario.telemetry.pages,
    docAiMode: "parse",
  });

  const [items, setItems] = useState<WorkbenchLineItem[]>(() =>
    initialScenario.items.map((i) =>
      mapScenarioItemToWorkbench(i, initialScenario.consumablesAddon),
    ),
  );

  // Preserve raw extracted items for live /api/audit re-runs (e.g. Consumables Add-on toggle)
  const [liveRawItems, setLiveRawItems] = useState<ExtractedLineItem[] | null>(
    null,
  );
  const [liveRawText, setLiveRawText] = useState<string | undefined>(undefined);

  const [telemetry, setTelemetry] = useState<TelemetryState>({
    prismLatencyMs: initialScenario.telemetry.prismLatencyMs,
    prismInputTokens: initialScenario.telemetry.prismInputTokens,
    draftInputTokens: 0,
    draftOutputTokens: 0,
    ttsChars: 0,
    dictateMinutes: 0,
    securitySafe: true,
    securityFlagCount: 0,
  });

  // Loading & Error states
  const [isAuditing, setIsAuditing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  // Voice Context (Dictate)
  const [isDictating, setIsDictating] = useState(false);
  const [voiceContextText, setVoiceContextText] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Audio Brief (Bulbul)
  const [audioLang, setAudioLang] = useState<BriefLang>("en");
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [audioMimeType, setAudioMimeType] = useState<string | null>(null);
  const [liveAudioSummaries, setLiveAudioSummaries] = useState<
    Partial<Record<BriefLang, string>>
  >({});

  // Dispute Packet Generator (Sarvam 105B)
  const [activePacketTab, setActivePacketTab] =
    useState<PacketType>("hospital_desk");
  const [draftLetters, setDraftLetters] = useState<
    Partial<Record<PacketType, string>>
  >({});
  const [draftSourceNote, setDraftSourceNote] = useState<
    Partial<Record<PacketType, string>>
  >({});
  const [draftLoading, setDraftLoading] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);

  const activeScenario = useMemo(
    () => DEMO_SCENARIOS.find((s) => s.id === activeScenarioId) ?? null,
    [activeScenarioId],
  );

  // Exact integer-paise live totals reactive to 1-tap Confirm/Keep
  const computedTotals = useMemo(() => {
    const totalBilledPaise = sumPaise(items.map((i) => i.billedAmountPaise));
    const totalDisallowedPaise = sumPaise(
      items.map((i) => i.disallowedAmountPaise),
    );

    const flaggedItems = items.filter(
      (i) =>
        i.band === "auto_flag" ||
        (i.band === "human_check" &&
          i.userDecision === "confirmed_disputable"),
    );
    const pendingCheckItems = items.filter(
      (i) => i.band === "human_check" && i.userDecision === null,
    );

    const flaggedDisputablePaise = sumPaise(
      flaggedItems.map((i) => i.disputablePaise),
    );
    const needsCheckPaise = sumPaise(
      pendingCheckItems.map((i) => i.disputablePaise),
    );

    return {
      totalBilledPaise,
      totalDisallowedPaise,
      flaggedItems,
      flaggedDisputablePaise,
      pendingCheckCount: pendingCheckItems.length,
      needsCheckPaise,
    };
  }, [items]);

  const currentSummaryText = useMemo(() => {
    if (liveAudioSummaries[audioLang]) {
      return liveAudioSummaries[audioLang] as string;
    }
    if (activeScenario) {
      return activeScenario.summaries[audioLang];
    }
    return buildDeterministicSummaryText(
      billMeta.hospitalName,
      computedTotals.totalBilledPaise,
      computedTotals.flaggedDisputablePaise,
      computedTotals.pendingCheckCount,
      computedTotals.needsCheckPaise,
    );
  }, [
    liveAudioSummaries,
    audioLang,
    activeScenario,
    billMeta.hospitalName,
    computedTotals,
  ]);

  function resetTransientOutputs() {
    setAudioBase64(null);
    setAudioMimeType(null);
    setAudioError(null);
    setLiveAudioSummaries({});
    setDraftLetters({});
    setDraftSourceNote({});
    setDraftError(null);
    setAuditError(null);
  }

  function loadScenario(scenarioId: string, addonOverride?: boolean) {
    const scenario = DEMO_SCENARIOS.find((s) => s.id === scenarioId);
    if (!scenario) return;

    const nextAddon =
      addonOverride !== undefined ? addonOverride : scenario.consumablesAddon;

    resetTransientOutputs();
    setActiveScenarioId(scenario.id);
    setUploadedFilename(null);
    setLiveRawItems(null);
    setLiveRawText(undefined);
    setConsumablesAddon(nextAddon);

    setBillMeta({
      hospitalName: scenario.hospitalName,
      patientName: scenario.patientName,
      policyNumber: scenario.policyNumber,
      tpaName: scenario.tpaName,
      claimNumber: scenario.claimNumber,
      billNumber: scenario.billNumber,
      admissionDate: scenario.admissionDate,
      dischargeDate: scenario.dischargeDate,
      language: scenario.language,
      pages: scenario.telemetry.pages,
      docAiMode: "parse",
    });

    setItems(
      scenario.items.map((item) => mapScenarioItemToWorkbench(item, nextAddon)),
    );

    setTelemetry({
      prismLatencyMs: scenario.telemetry.prismLatencyMs,
      prismInputTokens: scenario.telemetry.prismInputTokens,
      draftInputTokens: 0,
      draftOutputTokens: 0,
      ttsChars: 0,
      dictateMinutes: 0,
      securitySafe: true,
      securityFlagCount: 0,
    });
  }

  async function handleToggleConsumablesAddon(nextAddon: boolean) {
    setConsumablesAddon(nextAddon);
    setDraftLetters({});
    setDraftSourceNote({});
    setDraftError(null);

    if (activeScenario) {
      setItems(
        activeScenario.items.map((item) =>
          mapScenarioItemToWorkbench(item, nextAddon),
        ),
      );
      return;
    }

    if (!liveRawItems || liveRawItems.length === 0) return;

    setIsAuditing(true);
    setAuditError(null);
    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: liveRawItems,
          consumablesAddon: nextAddon,
          rawText: liveRawText,
          hospitalName: billMeta.hospitalName,
          patientName: billMeta.patientName,
          policyNumber: billMeta.policyNumber,
          tpaName: billMeta.tpaName,
          claimNumber: billMeta.claimNumber,
          billNumber: billMeta.billNumber,
          admissionDate: billMeta.admissionDate,
          dischargeDate: billMeta.dischargeDate,
          language: billMeta.language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to re-run audit with add-on.");
      }

      setItems((data.items as EnrichedAuditedLineItem[]).map(mapApiItemToWorkbench));
      setTelemetry((prev) => ({
        ...prev,
        prismLatencyMs: data.telemetry?.prismLatencyMs ?? prev.prismLatencyMs,
        prismInputTokens:
          data.telemetry?.prismInputTokens ?? prev.prismInputTokens,
        securitySafe: Boolean(data.security?.safe ?? true),
        securityFlagCount: Array.isArray(data.security?.flags)
          ? data.security.flags.length
          : 0,
      }));
    } catch (err) {
      setAuditError(
        err instanceof Error ? err.message : "Failed to re-audit bill.",
      );
    } finally {
      setIsAuditing(false);
    }
  }

  async function handleUploadFile(file: File, language: SupportedLanguage) {
    resetTransientOutputs();
    setIsUploading(true);
    setIsAuditing(true);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("language", language);
      formData.append("mode", "basic");
      formData.append("consumablesAddon", String(consumablesAddon));

      const res = await fetch("/api/ingest", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ||
            "Document ingestion failed. Ensure SARVAM_API_KEY is configured.",
        );
      }

      const bill = data.bill;
      setActiveScenarioId(null);
      setUploadedFilename(file.name);
      setLiveRawItems(bill.lineItems as ExtractedLineItem[]);
      setLiveRawText(bill.rawDocumentText);

      setBillMeta({
        hospitalName: bill.hospitalName || "Uploaded Hospital Bill",
        patientName: bill.patientName ?? null,
        policyNumber: bill.policyNumber ?? null,
        tpaName: bill.tpaName ?? null,
        claimNumber: bill.claimNumber ?? null,
        billNumber: bill.billNumber ?? null,
        admissionDate: bill.admissionDate ?? null,
        dischargeDate: bill.dischargeDate ?? null,
        language: bill.language ?? language,
        pages: bill.pageCount ?? 1,
        docAiMode: "extract_basic",
      });

      setItems(
        (data.items as EnrichedAuditedLineItem[]).map(mapApiItemToWorkbench),
      );
      setTelemetry({
        prismLatencyMs: data.telemetry?.prismLatencyMs ?? null,
        prismInputTokens: data.telemetry?.prismInputTokens ?? 0,
        draftInputTokens: 0,
        draftOutputTokens: 0,
        ttsChars: 0,
        dictateMinutes: 0,
        securitySafe: Boolean(data.security?.safe ?? true),
        securityFlagCount: Array.isArray(data.security?.flags)
          ? data.security.flags.length
          : 0,
      });
    } catch (err) {
      setAuditError(
        err instanceof Error
          ? err.message
          : "Unable to ingest document via Sarvam Document AI.",
      );
    } finally {
      setIsUploading(false);
      setIsAuditing(false);
    }
  }

  async function handleDictateAudio(
    audioBlob: Blob,
    language: SupportedLanguage,
  ) {
    setIsDictating(true);
    setVoiceError(null);
    try {
      const formData = new FormData();
      formData.append("audio", audioBlob, "voice-note.webm");
      const dictateLang =
        language === "ta-IN" || language === "hi-IN" || language === "en-IN"
          ? language
          : "auto";
      formData.append("language", dictateLang);

      const res = await fetch("/api/dictate", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error || "Voice transcription unavailable right now.",
        );
      }

      const transcript = (data.cleanedTranscript || data.rawTranscript || "").trim();
      if (transcript) {
        setVoiceContextText(transcript);
        setTelemetry((prev) => ({
          ...prev,
          dictateMinutes: Number((prev.dictateMinutes + 0.25).toFixed(2)),
        }));
      } else {
        setVoiceError("No speech detected in recording.");
      }
    } catch (err) {
      setVoiceError(
        err instanceof Error
          ? err.message
          : "Sarvam Dictate transcription failed.",
      );
    } finally {
      setIsDictating(false);
    }
  }

  function handleDecideHumanCheck(id: string, decision: HumanDecision) {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, userDecision: decision } : item,
      ),
    );
  }

  function handleChangeAudioLang(lang: BriefLang) {
    setAudioLang(lang);
    setAudioBase64(null);
    setAudioMimeType(null);
    setAudioError(null);
  }

  async function handleRequestAudio(lang: BriefLang) {
    if (!currentSummaryText) return;
    setAudioLoading(true);
    setAudioError(null);
    try {
      const res = await fetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: currentSummaryText,
          language: toSpeakLanguage(lang),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error || "Bulbul v4 Flash audio synthesis is unavailable.",
        );
      }
      setAudioBase64(data.audioBase64);
      setAudioMimeType(data.mimeType || "audio/wav");
      setTelemetry((prev) => ({
        ...prev,
        ttsChars: prev.ttsChars + Number(data.charCount || currentSummaryText.length),
      }));
    } catch (err) {
      setAudioError(
        err instanceof Error
          ? err.message
          : "Unable to synthesize audio brief.",
      );
    } finally {
      setAudioLoading(false);
    }
  }

  async function handleGeneratePacket(packetType: PacketType) {
    if (computedTotals.pendingCheckCount > 0) return;

    if (computedTotals.flaggedItems.length === 0) {
      setDraftError(
        "No disputable line items are flagged yet. Confirm a queued item or select a scenario.",
      );
      return;
    }

    setDraftLoading(true);
    setDraftError(null);

    try {
      const res = await fetch("/api/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packetType,
          language: audioLang,
          billMeta: {
            hospitalName: billMeta.hospitalName,
            patientName: billMeta.patientName,
            policyNumber: billMeta.policyNumber,
            tpaName: billMeta.tpaName,
            claimNumber: billMeta.claimNumber,
            billNumber: billMeta.billNumber,
            admissionDate: billMeta.admissionDate,
            dischargeDate: billMeta.dischargeDate,
          },
          flaggedItems: computedTotals.flaggedItems.map((item) => ({
            id: item.id,
            description: item.description,
            category: item.category,
            billedAmountPaise: item.billedAmountPaise,
            disallowedAmountPaise: item.disallowedAmountPaise,
            disputablePaise: item.disputablePaise,
            matchedRule: item.matchedRule,
            citation: item.citation,
            explanation: item.explanation,
          })),
          totals: {
            totalBilledPaise: computedTotals.totalBilledPaise,
            totalFlaggedPaise: computedTotals.flaggedDisputablePaise,
            totalDisallowedPaise: computedTotals.totalDisallowedPaise,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        // Honest fallback only to verified scenario templates when SARVAM_API_KEY is not configured
        if (res.status === 503 && activeScenario) {
          setDraftLetters((prev) => ({
            ...prev,
            [packetType]: activeScenario.sampleDrafts[packetType],
          }));
          setDraftSourceNote((prev) => ({
            ...prev,
            [packetType]:
              "Live Sarvam 105B key not configured — showing verified offline scenario draft.",
          }));
          return;
        }
        throw new Error(
          data.error || "Failed to generate dispute packet via Sarvam 105B.",
        );
      }

      setDraftLetters((prev) => ({
        ...prev,
        [packetType]: data.letterText as string,
      }));
      setDraftSourceNote((prev) => ({
        ...prev,
        [packetType]: `Generated live via Sarvam 105B · ${data.usage?.inputTokens ?? 0} in / ${data.usage?.outputTokens ?? 0} out tokens`,
      }));
      if (data.audioSummary) {
        setLiveAudioSummaries((prev) => ({
          ...prev,
          [audioLang]: data.audioSummary as string,
        }));
      }
      setTelemetry((prev) => ({
        ...prev,
        draftInputTokens:
          prev.draftInputTokens + Number(data.usage?.inputTokens ?? 0),
        draftOutputTokens:
          prev.draftOutputTokens + Number(data.usage?.outputTokens ?? 0),
      }));
    } catch (err) {
      setDraftError(
        err instanceof Error
          ? err.message
          : "Unable to draft statutory dispute packet.",
      );
    } finally {
      setDraftLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#E6EBF0] text-[#11161D]">
      <HeaderBar
        sarvamConfigured={sarvamConfigured}
        consumablesAddon={consumablesAddon}
        onToggleConsumablesAddon={handleToggleConsumablesAddon}
        isAuditing={isAuditing}
      />

      <main className="mx-auto max-w-[1380px] space-y-5 px-4 py-5 sm:px-6">
        <IntakeStrip
          scenarios={SCENARIO_OPTIONS}
          activeScenarioId={activeScenarioId}
          onSelectScenario={(id) => loadScenario(id)}
          onUploadFile={handleUploadFile}
          isUploading={isUploading}
          uploadedFilename={uploadedFilename}
          onDictateAudio={handleDictateAudio}
          isDictating={isDictating}
          voiceContextText={voiceContextText}
          voiceError={voiceError}
          onClearVoiceContext={() => setVoiceContextText(null)}
          onDismissVoiceError={() => setVoiceError(null)}
        />

        <KpiAndEconomicsBar
          totalBilledPaise={computedTotals.totalBilledPaise}
          totalItemsCount={items.length}
          flaggedDisputablePaise={computedTotals.flaggedDisputablePaise}
          flaggedItemsCount={computedTotals.flaggedItems.length}
          needsCheckPaise={computedTotals.needsCheckPaise}
          needsCheckCount={computedTotals.pendingCheckCount}
          pages={billMeta.pages}
          docAiMode={billMeta.docAiMode}
          prismInputTokens={telemetry.prismInputTokens}
          draftInputTokens={telemetry.draftInputTokens}
          draftOutputTokens={telemetry.draftOutputTokens}
          ttsChars={telemetry.ttsChars}
          dictateMinutes={telemetry.dictateMinutes}
          prismLatencyMs={telemetry.prismLatencyMs}
          securitySafe={telemetry.securitySafe}
          securityFlagCount={telemetry.securityFlagCount}
        />

        <AuditWorkspace
          items={items}
          hospitalName={billMeta.hospitalName}
          tpaName={billMeta.tpaName}
          billNumber={billMeta.billNumber}
          isLoading={isAuditing}
          loadingLabel={
            isUploading
              ? "Extracting bill with Sarvam Document AI & running Prism…"
              : "Re-running deterministic rule engine & Sarvam Prism…"
          }
          errorBanner={auditError}
          onDismissError={() => setAuditError(null)}
          onDecideHumanCheck={handleDecideHumanCheck}
          audioLang={audioLang}
          onChangeAudioLang={handleChangeAudioLang}
          audioSummaryText={currentSummaryText}
          audioLoading={audioLoading}
          audioError={audioError}
          audioBase64={audioBase64}
          audioMimeType={audioMimeType}
          onRequestAudio={handleRequestAudio}
          activePacketTab={activePacketTab}
          onChangePacketTab={setActivePacketTab}
          draftLetters={draftLetters}
          draftSourceNote={draftSourceNote}
          draftLoading={draftLoading}
          draftError={draftError}
          onGeneratePacket={handleGeneratePacket}
        />
      </main>
    </div>
  );
}
