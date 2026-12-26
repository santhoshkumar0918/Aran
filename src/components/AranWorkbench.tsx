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
import type { RawPreviewData } from "@/components/BillProofViewer";
import { HeaderBar } from "@/components/HeaderBar";
import { IntakeStrip, type ScenarioOption } from "@/components/IntakeStrip";
import { KpiAndEconomicsBar } from "@/components/KpiAndEconomicsBar";
import {
  DEMO_SCENARIOS,
  type DemoScenario,
  type DemoScenarioItem,
} from "@/data/demo-scenarios";
import {
  runDeterministicAudit,
  type RbiPreviewAuditReport,
  type RulePackId,
} from "@/lib/audit/rule-engine";
import type { DocAiPricingMode } from "@/lib/economics";
import { formatINR, sumPaise } from "@/lib/money";
import type { EnrichedAuditedLineItem } from "@/lib/sarvam-prism";
import type {
  ExtractedBill,
  ExtractedLineItem,
  SupportedLanguage,
} from "@/lib/types";

export interface AranWorkbenchProps {
  sarvamConfigured: boolean;
  defaultFiledDateIso: string;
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

const RBI_PREVIEW_SAMPLE_BILL: ExtractedBill = {
  hospitalName: "Apex Digital Bank · Credit Card & Loan Statement",
  patientName: "A. Krishnan",
  policyNumber: "CARD-VISA-4821",
  tpaName: "RBI RB-IOS 2021 · ORBIO Preview",
  claimNumber: "NODAL-2026-CC-9014",
  billNumber: "STMT/2026/12/4821",
  admissionDate: "2026-12-01",
  dischargeDate: "2026-12-24",
  statedTotalPaise: 1218900,
  statedDisallowedPaise: 0,
  statedApprovedPaise: null,
  language: "en-IN",
  extractionMode: "sample",
  pageCount: 1,
  lineItems: [
    {
      id: "rbi-01",
      description: "Hidden Platform Convenience Fee (Drip Pricing Checkout)",
      category: "Dark Pattern",
      quantity: 1,
      unitPricePaise: 149000,
      billedAmountPaise: 149000,
      disallowedAmountPaise: 0,
      confidence: 0.98,
    },
    {
      id: "rbi-02",
      description: "Card Protection Plan (CPP Membership Pre-Checked Add-on)",
      category: "Dark Pattern",
      quantity: 1,
      unitPricePaise: 299900,
      billedAmountPaise: 299900,
      disallowedAmountPaise: 0,
      confidence: 0.97,
    },
    {
      id: "rbi-03",
      description: "No-Cost EMI Processing Fee (Merchant Settlement Surcharge)",
      category: "Dark Pattern",
      quantity: 1,
      unitPricePaise: 120000,
      billedAmountPaise: 120000,
      disallowedAmountPaise: 0,
      confidence: 0.96,
    },
    {
      id: "rbi-04",
      description: "Credit Card Annual Fee (Hidden Spend Threshold Condition)",
      category: "Dark Pattern",
      quantity: 1,
      unitPricePaise: 150000,
      billedAmountPaise: 150000,
      disallowedAmountPaise: 0,
      confidence: 0.95,
    },
    {
      id: "rbi-05",
      description: "Verified Merchant POS Purchase (Standard Settlement)",
      category: "Standard",
      quantity: 1,
      unitPricePaise: 500000,
      billedAmountPaise: 500000,
      disallowedAmountPaise: 0,
      confidence: 0.99,
    },
  ],
};

const RBI_PREVIEW_BBOX_MAP: Record<
  string,
  { pageNum: number; x: number; y: number; width: number; height: number }
> = {
  "rbi-01": { pageNum: 1, x: 6, y: 24, width: 86, height: 5 },
  "rbi-02": { pageNum: 1, x: 6, y: 31, width: 86, height: 5 },
  "rbi-03": { pageNum: 1, x: 6, y: 38, width: 86, height: 5 },
  "rbi-04": { pageNum: 1, x: 6, y: 45, width: 86, height: 5 },
  "rbi-05": { pageNum: 1, x: 6, y: 52, width: 86, height: 5 },
};

function buildRbiPreviewState(): {
  report: RbiPreviewAuditReport;
  items: WorkbenchLineItem[];
  summaries: Record<BriefLang, string>;
} {
  const report = runDeterministicAudit(RBI_PREVIEW_SAMPLE_BILL, {
    pack: "rbi_preview",
  });

  const items: WorkbenchLineItem[] = report.items.map((item) => {
    const primary = item.ruleMatches[0];
    const isFlagged = Boolean(primary && item.disputablePaise > 0);
    return {
      id: item.id,
      description: item.description,
      category: item.category,
      quantity: item.quantity,
      billedAmountPaise: item.billedAmountPaise,
      disallowedAmountPaise: item.disallowedAmountPaise,
      disputablePaise: item.disputablePaise,
      band: isFlagged ? "auto_flag" : "excluded",
      userDecision: null,
      prismConfidence: null,
      matchedRule: primary ? `${primary.ruleId} (${primary.patternType})` : "Standard Settlement",
      citation:
        primary?.citation ??
        "Valid merchant transaction — no RBI dark-pattern rule triggered",
      explanation:
        primary?.explanation ??
        "Legitimate POS settlement excluded from dispute.",
      pageNum: 1,
      bbox: RBI_PREVIEW_BBOX_MAP[item.id],
    };
  });

  const totalStr = formatINR(report.summary.computedTotalPaise);
  const flaggedStr = formatINR(report.summary.totalDisputablePaise);

  const summaries: Record<BriefLang, string> = {
    en: `In this Jan 1, 2027 RBI Dark-Pattern statement preview of ${totalStr}, ${flaggedStr} is flagged across drip pricing, pre-checked card protection add-ons, bait-and-switch no-cost EMI fees, and hidden annual fee conditions. Remember the mandatory 30-day first-resort rule: submit a written complaint to your bank's Nodal Officer first, as 31.88% of ORBIO complaints fail for skipping that window. After 30 days without resolution, escalate at ₹0 cost to the RBI Integrated Ombudsman.`,
    ta: `₹12,189.00 கடன் அட்டை அறிக்கை முன்னோட்டத்தில், ${flaggedStr} RBI ஜனவரி 1, 2027 டார்க்-பேட்டர்ன் விதிகளின் கீழ் (மறைமுக கட்டணம், முன்-தேர்வு செய்யப்பட்ட CPP, No-Cost EMI கட்டணம்) திரும்பப் பெறத் தகுதியானதாக கண்டறியப்பட்டுள்ளது. முதலில் உங்கள் வங்கியின் Nodal Officer-க்கு எழுத்துப்பூர்வ புகார் அளித்து 30 நாட்கள் காத்திருக்க வேண்டும். 30 நாட்களுக்குப் பிறகு தீர்வு கிடைக்காவிட்டால் ₹0 கட்டணத்தில் RBI ORBIO-இல் மேல்முறையீடு செய்யலாம்.`,
    hi: `${totalStr} के इस जनवरी 2027 RBI डार्क-पैटर्न प्रीव्यू विवरण में ${flaggedStr} ड्रिप प्राइसिंग, प्री-चेक्ड कार्ड प्रोटेक्शन प्लान, नो-कॉस्ट EMI प्रोसेसिंग शुल्क और छिपी वार्षिक शुल्क शर्तों के अंतर्गत वापस पाने योग्य पाया गया है। अनिवार्य 30-दिवसीय नियम के अनुसार पहले बैंक के नोडल अधिकारी को लिखित शिकायत दें, क्योंकि 31.88% ORBIO शिकायतें इसी चरण को छोड़ने के कारण खारिज होती हैं। 30 दिन बाद आप ₹0 खर्च में RBI ORBIO पोर्टल पर शिकायत कर सकते हैं।`,
  };

  return { report, items, summaries };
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
      bbox: item.bbox,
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
    bbox: item.bbox,
  };
}

type ApiLineItemLike = Omit<EnrichedAuditedLineItem, "prismConfidence"> & {
  prismConfidence: number | null;
};

function mapApiItemToWorkbench(item: ApiLineItemLike): WorkbenchLineItem {
  let bbox = item.bbox;
  if (!bbox && item.source?.bboxNorm) {
    const [x1, y1, x2, y2] = item.source.bboxNorm;
    bbox = {
      pageNum: item.source.pageNum,
      x: Number((x1 * 100).toFixed(2)),
      y: Number((y1 * 100).toFixed(2)),
      width: Number(((x2 - x1) * 100).toFixed(2)),
      height: Number(((y2 - y1) * 100).toFixed(2)),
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
    band: item.prismBand,
    userDecision: null,
    prismConfidence: item.prismConfidence,
    matchedRule: item.matchedRule,
    citation: item.citation,
    explanation: item.explanation,
    pageNum: item.source?.pageNum ?? bbox?.pageNum,
    bbox,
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

export function AranWorkbench({
  sarvamConfigured,
  defaultFiledDateIso,
}: AranWorkbenchProps) {
  const initialScenario = DEMO_SCENARIOS[0] as DemoScenario;

  const [activePack, setActivePack] = useState<RulePackId>("irdai");
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(
    initialScenario.id,
  );
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [filedDateIso, setFiledDateIso] = useState<string>(defaultFiledDateIso);
  const [consumablesAddon, setConsumablesAddon] = useState<boolean>(
    initialScenario.consumablesAddon,
  );
  const [uploadedFilename, setUploadedFilename] = useState<string | null>(null);
  const [rawPreview, setRawPreview] = useState<RawPreviewData | null>(null);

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

  // Preserve raw extracted items for live /api/audit re-runs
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
  const [prismWarning, setPrismWarning] = useState<string | null>(null);

  // Voice Context (Dictate: raw muted + cleaned editable)
  const [isDictating, setIsDictating] = useState(false);
  const [voiceRawTranscript, setVoiceRawTranscript] = useState<string | null>(
    null,
  );
  const [voiceCleanedTranscript, setVoiceCleanedTranscript] = useState<
    string | null
  >(null);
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
    () =>
      activePack === "irdai"
        ? (DEMO_SCENARIOS.find((s) => s.id === activeScenarioId) ?? null)
        : null,
    [activePack, activeScenarioId],
  );

  const rbiPreviewBundle = useMemo(() => buildRbiPreviewState(), []);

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
    if (activePack === "rbi_preview") {
      return rbiPreviewBundle.summaries[audioLang];
    }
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
    activePack,
    rbiPreviewBundle.summaries,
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
    setPrismWarning(null);
  }

  function loadScenario(scenarioId: string, addonOverride?: boolean) {
    const scenario = DEMO_SCENARIOS.find((s) => s.id === scenarioId);
    if (!scenario) return;

    const nextAddon =
      addonOverride !== undefined ? addonOverride : scenario.consumablesAddon;

    resetTransientOutputs();
    setActivePack("irdai");
    setActiveScenarioId(scenario.id);
    setActiveItemId(null);
    setUploadedFilename(null);
    setRawPreview(null);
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

  function handleChangePack(nextPack: RulePackId) {
    if (nextPack === activePack) return;
    resetTransientOutputs();
    setActiveItemId(null);

    if (nextPack === "rbi_preview") {
      setActivePack("rbi_preview");
      setRawPreview(null);
      setBillMeta({
        hospitalName: RBI_PREVIEW_SAMPLE_BILL.hospitalName,
        patientName: RBI_PREVIEW_SAMPLE_BILL.patientName,
        policyNumber: RBI_PREVIEW_SAMPLE_BILL.policyNumber,
        tpaName: RBI_PREVIEW_SAMPLE_BILL.tpaName,
        claimNumber: RBI_PREVIEW_SAMPLE_BILL.claimNumber,
        billNumber: RBI_PREVIEW_SAMPLE_BILL.billNumber,
        admissionDate: RBI_PREVIEW_SAMPLE_BILL.admissionDate,
        dischargeDate: RBI_PREVIEW_SAMPLE_BILL.dischargeDate,
        language: RBI_PREVIEW_SAMPLE_BILL.language,
        pages: 1,
        docAiMode: "parse",
      });
      setItems(rbiPreviewBundle.items);
      setTelemetry({
        prismLatencyMs: null,
        prismInputTokens: 0,
        draftInputTokens: 0,
        draftOutputTokens: 0,
        ttsChars: 0,
        dictateMinutes: 0,
        securitySafe: rbiPreviewBundle.report.injectionFence.clean,
        securityFlagCount: rbiPreviewBundle.report.injectionFence.flaggedCount,
      });
      return;
    }

    // Switching back to IRDAI Hospital Bill pack
    const fallbackId = DEMO_SCENARIOS[0]?.id;
    if (activeScenarioId) {
      loadScenario(activeScenarioId);
    } else if (fallbackId) {
      loadScenario(fallbackId);
    }
  }

  async function handleToggleConsumablesAddon(nextAddon: boolean) {
    if (activePack === "rbi_preview") return;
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

      setItems((data.items as ApiLineItemLike[]).map(mapApiItemToWorkbench));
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
    setActivePack("irdai");
    setActiveItemId(null);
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
      setRawPreview((data.rawPreview as RawPreviewData | undefined) ?? null);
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

      setItems((data.items as ApiLineItemLike[]).map(mapApiItemToWorkbench));
      setPrismWarning(
        typeof data.telemetry?.prismWarning === "string"
          ? data.telemetry.prismWarning
          : null,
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

      const raw = typeof data.rawTranscript === "string" ? data.rawTranscript.trim() : "";
      const cleaned =
        typeof data.cleanedTranscript === "string"
          ? data.cleanedTranscript.trim()
          : raw;

      if (raw || cleaned) {
        setVoiceRawTranscript(raw || cleaned);
        setVoiceCleanedTranscript(cleaned || raw);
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
        ttsChars:
          prev.ttsChars + Number(data.charCount || currentSummaryText.length),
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
        activePack={activePack}
        onChangePack={handleChangePack}
        isAuditing={isAuditing}
      />

      <main className="mx-auto max-w-[1380px] space-y-5 px-4 py-5 sm:px-6">
        <IntakeStrip
          activePack={activePack}
          onChangePack={handleChangePack}
          scenarios={SCENARIO_OPTIONS}
          activeScenarioId={activeScenarioId}
          onSelectScenario={(id) => loadScenario(id)}
          onUploadFile={handleUploadFile}
          isUploading={isUploading}
          uploadedFilename={uploadedFilename}
          onDictateAudio={handleDictateAudio}
          isDictating={isDictating}
          voiceRawTranscript={voiceRawTranscript}
          voiceCleanedTranscript={voiceCleanedTranscript}
          onChangeCleanedTranscript={(next) => setVoiceCleanedTranscript(next)}
          voiceError={voiceError}
          onClearVoiceContext={() => {
            setVoiceRawTranscript(null);
            setVoiceCleanedTranscript(null);
          }}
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
          activePack={activePack}
          items={items}
          activeItemId={activeItemId}
          onSelectItem={setActiveItemId}
          hospitalName={billMeta.hospitalName}
          patientName={billMeta.patientName}
          policyNumber={billMeta.policyNumber}
          tpaName={billMeta.tpaName}
          claimNumber={billMeta.claimNumber}
          billNumber={billMeta.billNumber}
          admissionDate={billMeta.admissionDate}
          dischargeDate={billMeta.dischargeDate}
          pageCount={billMeta.pages}
          totalBilledPaise={computedTotals.totalBilledPaise}
          totalDisallowedPaise={computedTotals.totalDisallowedPaise}
          flaggedDisputablePaise={computedTotals.flaggedDisputablePaise}
          rawPreview={rawPreview}
          isLiveUpload={Boolean(uploadedFilename)}
          scenarioTitle={
            activePack === "rbi_preview"
              ? "RBI Dark-Pattern Statement Preview"
              : activeScenario?.title
          }
          filedDateIso={filedDateIso}
          onChangeFiledDateIso={setFiledDateIso}
          isLoading={isAuditing}
          loadingLabel={
            isUploading
              ? "Extracting bill with Sarvam Document AI & running Prism…"
              : "Re-running deterministic rule engine & Sarvam Prism…"
          }
          errorBanner={auditError}
          prismWarning={prismWarning}
          onDismissError={() => setAuditError(null)}
          onDismissPrismWarning={() => setPrismWarning(null)}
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
