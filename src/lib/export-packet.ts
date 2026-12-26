import type { EscalationTimeline } from "@/lib/escalation";
import { computeRatePaise, formatINR } from "@/lib/money";

const COMMERCIAL_RECOVERY_FEE_BPS = 2360; // 20% + 18% GST = 23.6%

export interface ExportPacketFlaggedItem {
  description: string;
  quantity: number;
  billedAmountPaise: number;
  disputablePaise: number;
  matchedRule: string;
  citation: string;
}

export interface ExportPacketInput {
  packetTitle: string;
  hospitalName: string;
  patientName?: string | null;
  policyNumber?: string | null;
  claimNumber?: string | null;
  billNumber?: string | null;
  totalBilledPaise: number;
  totalFlaggedPaise: number;
  flaggedItems: ExportPacketFlaggedItem[];
  letterText: string;
  timeline: EscalationTimeline;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function padRight(value: string, width: number): string {
  return value.length >= width ? value : value + " ".repeat(width - value.length);
}

function padLeft(value: string, width: number): string {
  return value.length >= width ? value : " ".repeat(width - value.length) + value;
}

/**
 * Formats a crisp, zero-placeholder `.txt` statutory dispute packet using exact
 * integer-paise INR formatting via `formatINR`.
 */
export function formatDownloadablePacketText(input: ExportPacketInput): string {
  const divider = "=".repeat(78);
  const subDivider = "-".repeat(78);
  const feeAvoidedPaise = computeRatePaise(
    input.totalFlaggedPaise,
    COMMERCIAL_RECOVERY_FEE_BPS,
  );

  const metadataLines: string[] = [
    `Packet Title       : ${input.packetTitle}`,
    `Provider / Entity  : ${input.hospitalName}`,
  ];
  if (input.patientName?.trim()) {
    metadataLines.push(`Patient / Holder   : ${input.patientName.trim()}`);
  }
  if (input.policyNumber?.trim()) {
    metadataLines.push(`Policy / Card Ref  : ${input.policyNumber.trim()}`);
  }
  if (input.claimNumber?.trim()) {
    metadataLines.push(`Claim / Case No.   : ${input.claimNumber.trim()}`);
  }
  if (input.billNumber?.trim()) {
    metadataLines.push(`Bill / Statement   : ${input.billNumber.trim()}`);
  }
  metadataLines.push(
    `Filed / Audit Date : ${input.timeline.filedDateFormatted}`,
    `Escalation Route   : ₹0 Official Statutory Ladder (${input.timeline.pack === "rbi_preview" ? "Bank Nodal Officer -> ORBIO" : "GRO -> IRDAI Bima Bharosa -> Ombudsman"})`,
  );

  const itemHeader = [
    padRight("#", 4),
    padRight("Line Item Description", 32),
    padLeft("Qty", 5),
    padLeft("Billed", 13),
    padLeft("Disputable", 14),
  ].join(" ");

  const itemRows: string[] = [];
  if (input.flaggedItems.length === 0) {
    itemRows.push("No verified flagged items included in this packet.");
  } else {
    input.flaggedItems.forEach((item, index) => {
      const idx = padRight(`${index + 1}.`, 4);
      const desc = padRight(item.description.slice(0, 31), 32);
      const qty = padLeft(String(item.quantity), 5);
      const billed = padLeft(formatINR(item.billedAmountPaise), 13);
      const disputable = padLeft(formatINR(item.disputablePaise), 14);
      itemRows.push(`${idx} ${desc} ${qty} ${billed} ${disputable}`);
      if (item.description.length > 31) {
        itemRows.push(`     Full Description: ${item.description}`);
      }
      itemRows.push(`     Rule: ${item.matchedRule} | Citation: ${item.citation}`);
    });
  }

  const timelineLines: string[] = [];
  if (input.timeline.firstResortWarning) {
    timelineLines.push(`IMPORTANT NOTICE: ${input.timeline.firstResortWarning}`, "");
  }
  for (const stage of input.timeline.stages) {
    timelineLines.push(
      `[Day +${stage.dayOffset} · ${stage.formattedDate}] ${stage.title}`,
      `Authority : ${stage.authority}`,
      `Action    : ${stage.summary}`,
      `Basis     : ${stage.statutoryNote}`,
      "",
    );
  }

  const sections = [
    divider,
    "ARAN (அரண்) — VERIFIED STATUTORY DISPUTE PACKET",
    divider,
    ...metadataLines,
    "",
    subDivider,
    "1. EXACT INTEGER-PAISE SUMMARY",
    subDivider,
    `Total Billed Amount             : ${formatINR(input.totalBilledPaise)}`,
    `Verified Disputable Amount      : ${formatINR(input.totalFlaggedPaise)}`,
    `Verified Line Items Count       : ${input.flaggedItems.length}`,
    `Commercial Recovery Fee Avoided : ${formatINR(feeAvoidedPaise)} (20% + 18% GST = 23.6% benchmark)`,
    `Ombudsman Pecuniary Eligibility : ${input.timeline.ombudsmanEligible ? `Eligible (up to ${formatINR(input.timeline.ombudsmanLimitInr * 100)})` : `Exceeds ${formatINR(input.timeline.ombudsmanLimitInr * 100)} Ombudsman cap`}`,
    "",
    subDivider,
    "2. VERIFIED FLAGGED LINE ITEMS",
    subDivider,
    itemHeader,
    "-".repeat(itemHeader.length),
    ...itemRows,
    "",
    subDivider,
    "3. STATUTORY ESCALATION CLOCK (₹0 OFFICIAL ROUTE)",
    subDivider,
    ...timelineLines,
    subDivider,
    "4. FORMAL REPRESENTATION LETTER",
    subDivider,
    input.letterText.trim(),
    "",
    divider,
    "Deterministic integer-paise audit ledger · 100% free statutory escalation.",
    divider,
  ];

  return sections.join("\n");
}

/**
 * Builds a calm, concise WhatsApp-ready family check-in message in English,
 * Tamil, or Hindi using exact integer-paise INR totals.
 */
export function buildWhatsAppFamilySummary(params: {
  language: "en" | "ta" | "hi";
  hospitalName: string;
  totalBilledPaise: number;
  confirmedFlaggedPaise: number;
  pendingCount: number;
  pendingPaise: number;
}): string {
  const billed = formatINR(params.totalBilledPaise);
  const confirmed = formatINR(params.confirmedFlaggedPaise);
  const pending = formatINR(params.pendingPaise);
  const totalDisputable = formatINR(
    params.confirmedFlaggedPaise + params.pendingPaise,
  );

  if (params.language === "ta") {
    const pendingLine =
      params.pendingCount > 0
        ? `உறுதிப்படுத்த வேண்டியவை: ${params.pendingCount} இனங்கள் (${pending}) · மொத்த தகராறு மதிப்பு: ${totalDisputable}`
        : `அனைத்து இனங்களும் சரிபார்க்கப்பட்டன (நிலுவை: 0).`;
    return [
      `அரண் (Aran) மருத்துவமனை பில் சரிபார்ப்பு சுருக்கம்`,
      `மருத்துவமனை: ${params.hospitalName}`,
      `மொத்த பில்: ${billed}`,
      `உறுதிசெய்யப்பட்ட திரும்பப் பெறக்கூடிய தொகை: ${confirmed}`,
      pendingLine,
      `அடுத்த படி: ₹0 கட்டணமில்லா அதிகாரப்பூர்வ வழி (மருத்துவமனை பில்லிங் மேசை -> காப்பீட்டு GRO -> IRDAI Bima Bharosa -> Ombudsman).`,
    ].join("\n");
  }

  if (params.language === "hi") {
    const pendingLine =
      params.pendingCount > 0
        ? `पुष्टि बाकी: ${params.pendingCount} मदें (${pending}) · कुल विवाद योग्य राशि: ${totalDisputable}`
        : `सभी मदें सत्यापित हैं (कोई लंबित जांच नहीं)।`;
    return [
      `अरण (Aran) बिल जांच सारांश`,
      `अस्पताल / संस्थान: ${params.hospitalName}`,
      `कुल बिल राशि: ${billed}`,
      `पुष्ट विवाद योग्य राशि: ${confirmed}`,
      pendingLine,
      `अगला कदम: ₹0 निःशुल्क आधिकारिक रास्ता (बिलिंग डेस्क -> बीमा GRO -> IRDAI Bima Bharosa -> लोकपाल/Ombudsman)।`,
    ].join("\n");
  }

  const pendingLine =
    params.pendingCount > 0
      ? `Pending 1-Tap Check: ${params.pendingCount} ${params.pendingCount === 1 ? "item" : "items"} (${pending}) · Combined Potential: ${totalDisputable}`
      : `Pending Check: 0 items (all flagged items verified)`;

  return [
    `Aran Bill Audit Check-In — ${params.hospitalName}`,
    `Total Billed: ${billed}`,
    `Confirmed Disputable Amount: ${confirmed}`,
    pendingLine,
    `Official Escalation Cost: ₹0 (Hospital Desk -> Insurer GRO -> IRDAI Bima Bharosa -> Ombudsman). No recovery agent fee.`,
  ].join("\n");
}

/**
 * Triggers a client-side `.txt` file download safely.
 */
export function triggerTextDownload(filename: string, content: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }

  const safeName = filename.trim() || "aran-dispute-packet.txt";
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = safeName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildPrintPacketHtml(input: ExportPacketInput): string {
  const feeAvoidedPaise = computeRatePaise(
    input.totalFlaggedPaise,
    COMMERCIAL_RECOVERY_FEE_BPS,
  );

  const metaRows: Array<[string, string]> = [
    ["Packet", input.packetTitle],
    ["Provider / Entity", input.hospitalName],
    ...(input.patientName?.trim()
      ? [["Patient / Holder", input.patientName.trim()] as [string, string]]
      : []),
    ...(input.policyNumber?.trim()
      ? [["Policy / Card Ref", input.policyNumber.trim()] as [string, string]]
      : []),
    ...(input.claimNumber?.trim()
      ? [["Claim / Case No.", input.claimNumber.trim()] as [string, string]]
      : []),
    ...(input.billNumber?.trim()
      ? [["Bill / Statement No.", input.billNumber.trim()] as [string, string]]
      : []),
    ["Audit / Filing Date", input.timeline.filedDateFormatted],
  ];

  const metaHtml = metaRows
    .map(
      ([label, val]) =>
        `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(val)}</dd></div>`,
    )
    .join("");

  const itemRows = input.flaggedItems
    .map(
      (item, index) => `
      <tr>
        <td class="num">${index + 1}</td>
        <td>
          <strong>${escapeHtml(item.description)}</strong>
          <div class="sub">${escapeHtml(item.matchedRule)} &middot; ${escapeHtml(item.citation)}</div>
        </td>
        <td class="num">${escapeHtml(String(item.quantity))}</td>
        <td class="num">${escapeHtml(formatINR(item.billedAmountPaise))}</td>
        <td class="num strong">${escapeHtml(formatINR(item.disputablePaise))}</td>
      </tr>`,
    )
    .join("");

  const stageRows = input.timeline.stages
    .map(
      (stage) => `
      <div class="stage">
        <div class="stage-head">
          <span class="badge">Day +${stage.dayOffset} &middot; ${escapeHtml(stage.formattedDate)}</span>
          <strong>${escapeHtml(stage.title)}</strong>
        </div>
        <div class="sub">${escapeHtml(stage.authority)}</div>
        <p>${escapeHtml(stage.summary)}</p>
        <p class="note">${escapeHtml(stage.statutoryNote)}</p>
      </div>`,
    )
    .join("");

  const warningBlock = input.timeline.firstResortWarning
    ? `<div class="warning">${escapeHtml(input.timeline.firstResortWarning)}</div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(input.packetTitle)} — Aran Statutory Packet</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #11161D;
      background: #FFFFFF;
      margin: 0;
      padding: 28px 34px;
      font-size: 12px;
      line-height: 1.5;
    }
    header {
      border-bottom: 2px solid #11161D;
      padding-bottom: 12px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
    }
    h1 { font-size: 17px; margin: 0; letter-spacing: -0.01em; }
    .tag {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #FF5A36;
    }
    dl.meta {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px 16px;
      margin: 0 0 16px 0;
      padding: 10px 12px;
      background: #F6F8FA;
      border: 1px solid #C9D3DE;
    }
    dl.meta dt { font-size: 10px; color: #526070; text-transform: uppercase; }
    dl.meta dd { margin: 2px 0 0 0; font-weight: 600; }
    .kpis {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 18px;
    }
    .kpi { border: 1px solid #C9D3DE; padding: 10px 12px; }
    .kpi .label { font-size: 10px; text-transform: uppercase; color: #526070; }
    .kpi .value { font-size: 16px; font-weight: 700; font-variant-numeric: tabular-nums; margin-top: 2px; }
    h2 {
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      border-bottom: 1px solid #C9D3DE;
      padding-bottom: 4px;
      margin: 18px 0 10px 0;
    }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    th, td { border-bottom: 1px solid #E1E7EE; padding: 7px 6px; text-align: left; vertical-align: top; }
    th { font-size: 10px; text-transform: uppercase; color: #526070; background: #F6F8FA; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .strong { font-weight: 700; color: #C83416; }
    .sub { font-size: 11px; color: #526070; margin-top: 2px; }
    .warning {
      border: 1px solid #FFC7B8;
      background: #FFF1ED;
      color: #9B240D;
      padding: 8px 10px;
      margin-bottom: 10px;
      font-size: 11px;
    }
    .stage { border-left: 2px solid #11161D; padding-left: 10px; margin-bottom: 10px; }
    .stage-head { display: flex; gap: 8px; align-items: center; }
    .badge {
      font-size: 10px;
      font-weight: 700;
      background: #11161D;
      color: #FFFFFF;
      padding: 2px 6px;
      font-variant-numeric: tabular-nums;
    }
    .stage p { margin: 3px 0; }
    .stage .note { font-size: 11px; color: #526070; }
    pre.letter {
      white-space: pre-wrap;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      line-height: 1.55;
      border: 1px solid #C9D3DE;
      background: #F6F8FA;
      padding: 12px 14px;
      margin: 0;
    }
    @media print {
      body { padding: 0; }
      @page { margin: 14mm; }
    }
  </style>
</head>
<body>
  <header>
    <div>
      <div class="tag">Aran (அரண்) &middot; ₹0 Statutory Escalation Packet</div>
      <h1>${escapeHtml(input.packetTitle)}</h1>
    </div>
    <div class="sub">Integer-Paise Verified Ledger</div>
  </header>
  <dl class="meta">${metaHtml}</dl>
  <div class="kpis">
    <div class="kpi">
      <div class="label">Total Billed</div>
      <div class="value">${escapeHtml(formatINR(input.totalBilledPaise))}</div>
    </div>
    <div class="kpi">
      <div class="label">Verified Disputable</div>
      <div class="value">${escapeHtml(formatINR(input.totalFlaggedPaise))}</div>
    </div>
    <div class="kpi">
      <div class="label">23.6% Fee Avoided</div>
      <div class="value">${escapeHtml(formatINR(feeAvoidedPaise))}</div>
    </div>
  </div>
  <h2>Flagged Line Items (${input.flaggedItems.length})</h2>
  <table>
    <thead>
      <tr>
        <th class="num">#</th>
        <th>Item &amp; Statutory Basis</th>
        <th class="num">Qty</th>
        <th class="num">Billed</th>
        <th class="num">Disputable</th>
      </tr>
    </thead>
    <tbody>${itemRows || '<tr><td colspan="5">No verified flagged items.</td></tr>'}</tbody>
  </table>
  <h2>Statutory Escalation Clock</h2>
  ${warningBlock}
  ${stageRows}
  <h2>Formal Representation</h2>
  <pre class="letter">${escapeHtml(input.letterText.trim())}</pre>
</body>
</html>`;
}

/**
 * Opens an XSS-safe print-ready view of the verified statutory packet and invokes
 * `window.print()` (falling back to a hidden iframe if popups are blocked).
 */
export function openPrintPacket(input: ExportPacketInput): void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }

  const html = buildPrintPacketHtml(input);
  const printWindow = window.open("", "_blank");

  if (printWindow) {
    printWindow.opener = null;
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    window.setTimeout(() => {
      try {
        printWindow.print();
      } catch {
        // Ignore print dialog cancellation errors
      }
    }, 150);
    return;
  }

  // Popup-blocked fallback: hidden iframe
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentDocument ?? iframe.contentWindow?.document;
  if (!iframeDoc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  iframeDoc.open();
  iframeDoc.write(html);
  iframeDoc.close();

  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1000);
    }
  }, 150);
}
