import type { LineVerdict, SupportedLanguage } from "@/lib/types";

export type PrismBand = "auto_flag" | "human_check" | "excluded";

export interface NormalizedBBoxPercent {
  pageNum: number;
  /** Left offset in percentage (0-100). */
  x: number;
  /** Top offset in percentage (0-100). */
  y: number;
  /** Box width in percentage (0-100). */
  width: number;
  /** Box height in percentage (0-100). */
  height: number;
}

export interface DemoScenarioItem {
  id: string;
  description: string;
  category: string;
  quantity: number;
  unitPricePaise: number;
  billedAmountPaise: number;
  disallowedAmountPaise: number;
  disputablePaise: number;
  confidence: number;
  verdict: LineVerdict;
  prismBand: PrismBand | null;
  prismConfidence: number | null;
  matchedRule: string;
  citation: string;
  explanation: string;
  bbox: NormalizedBBoxPercent;
}

export interface DemoScenarioSummaries {
  en: string;
  ta: string;
  hi: string;
}

export interface DemoScenarioDrafts {
  hospital_desk: string;
  gro_complaint: string;
  bima_bharosa: string;
  ombudsman: string;
}

export interface DemoScenarioTelemetry {
  prismLatencyMs: number;
  prismInputTokens: number;
  batchedItems: number;
  pages: number;
}

export type DemoScenarioId =
  | "unbundled-consumables"
  | "room-rent-proportionate"
  | "cashless-delay";

export interface DemoScenario {
  id: DemoScenarioId;
  title: string;
  subtitle: string;
  city: string;
  procedure: string;
  hospitalName: string;
  patientName: string;
  policyNumber: string;
  tpaName: string;
  claimNumber: string;
  billNumber: string;
  admissionDate: string;
  dischargeDate: string;
  language: SupportedLanguage;
  consumablesAddon: boolean;
  statedTotalPaise: number;
  statedDisallowedPaise: number;
  statedApprovedPaise: number;
  items: DemoScenarioItem[];
  summaries: DemoScenarioSummaries;
  sampleDrafts: DemoScenarioDrafts;
  telemetry: DemoScenarioTelemetry;
}

export const DEMO_SCENARIOS: readonly DemoScenario[] = [
  {
    id: "unbundled-consumables",
    title: "Unbundled Surgical Consumables",
    subtitle: "Cardiac Angioplasty · Chennai · Medi Assist TPA",
    city: "Chennai",
    procedure: "Cardiac Angioplasty (PTCA + DES)",
    hospitalName: "Sri Meenakshi Cardiac Institute, Chennai",
    patientName: "R. Subramanian",
    policyNumber: "STAR-HL-2026-049218",
    tpaName: "Medi Assist Insurance TPA Pvt. Ltd.",
    claimNumber: "MA-2026-CHN-88412",
    billNumber: "SMCI/IP/2026/11482",
    admissionDate: "2026-12-18",
    dischargeDate: "2026-12-21",
    language: "en-IN",
    consumablesAddon: false,
    statedTotalPaise: 17235000,
    statedDisallowedPaise: 1975000,
    statedApprovedPaise: 15260000,
    telemetry: {
      prismLatencyMs: 642,
      prismInputTokens: 14820,
      batchedItems: 3,
      pages: 3,
    },
    items: [
      {
        id: "uc-01",
        description: "Cath Lab PTCA Angioplasty Procedure Package",
        category: "Procedure",
        quantity: 1,
        unitPricePaise: 7800000,
        billedAmountPaise: 7800000,
        disallowedAmountPaise: 0,
        disputablePaise: 0,
        confidence: 0.99,
        verdict: "STANDARD_PAYABLE",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "Standard Payable Package",
        citation: "IRDAI Standardized Billing Schedule",
        explanation:
          "Primary PTCA procedure package approved in full under cashless policy terms.",
        bbox: { pageNum: 1, x: 6, y: 24, width: 86, height: 5 },
      },
      {
        id: "uc-02",
        description: "Drug-Eluting Stent (DES) Xience Sierra 3.0x18mm",
        category: "Implant",
        quantity: 1,
        unitPricePaise: 5250000,
        billedAmountPaise: 5250000,
        disallowedAmountPaise: 0,
        disputablePaise: 1135470,
        confidence: 0.97,
        verdict: "DISPUTABLE_NPPA_CAP",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "NPPA-STENT-DES",
        citation:
          "NPPA Order S.O. 1587(E), effective 1 April 2026 (DPCO 2013)",
        explanation:
          "Billed ₹52,500.00 exceeds the statutory NPPA ceiling of ₹39,186.00 excl. GST (₹41,145.30 incl. 5% GST). Overcharge of ₹11,354.70 is legally recoverable.",
        bbox: { pageNum: 1, x: 6, y: 31, width: 86, height: 5 },
      },
      {
        id: "uc-03",
        description: "ICU Room & Monitoring Charges (2 Days)",
        category: "Room",
        quantity: 2,
        unitPricePaise: 950000,
        billedAmountPaise: 1900000,
        disallowedAmountPaise: 0,
        disputablePaise: 0,
        confidence: 0.98,
        verdict: "STANDARD_PAYABLE",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "Standard Payable Room",
        citation: "Policy ICU Eligibility Schedule",
        explanation:
          "ICU tariff matches policy eligibility and was settled without deduction.",
        bbox: { pageNum: 1, x: 6, y: 38, width: 86, height: 5 },
      },
      {
        id: "uc-04",
        description: "Admission / IP Registration Charges",
        category: "Administration",
        quantity: 1,
        unitPricePaise: 150000,
        billedAmountPaise: 150000,
        disallowedAmountPaise: 150000,
        disputablePaise: 150000,
        confidence: 0.96,
        verdict: "DISPUTABLE_SUBSUMED",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "IRDAI-L4-001 (List IV)",
        citation: "IRDAI/HLT/REG/CIR/176/09/2019, List IV",
        explanation:
          "Admission and registration fees are subsumed into Costs of Treatment under IRDAI List IV and cannot be billed separately to the patient.",
        bbox: { pageNum: 2, x: 6, y: 18, width: 86, height: 5 },
      },
      {
        id: "uc-05",
        description: "Disposable Nitrile Gloves (20 Pairs)",
        category: "Consumables",
        quantity: 20,
        unitPricePaise: 14000,
        billedAmountPaise: 280000,
        disallowedAmountPaise: 280000,
        disputablePaise: 280000,
        confidence: 0.94,
        verdict: "DISPUTABLE_SUBSUMED",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "IRDAI-L2-001 (List II)",
        citation: "IRDAI/HLT/REG/CIR/176/09/2019, List II",
        explanation:
          "Disposable gloves are subsumed into Room Charges under IRDAI List II; network hospitals cannot unbundle them onto the patient.",
        bbox: { pageNum: 2, x: 6, y: 24, width: 86, height: 5 },
      },
      {
        id: "uc-06",
        description: "ECG Electrodes (Adult Monitoring, 12 Nos.)",
        category: "Consumables",
        quantity: 12,
        unitPricePaise: 15000,
        billedAmountPaise: 180000,
        disallowedAmountPaise: 180000,
        disputablePaise: 180000,
        confidence: 0.95,
        verdict: "DISPUTABLE_SUBSUMED",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "IRDAI-L2-006 (List II)",
        citation: "IRDAI/HLT/REG/CIR/176/09/2019, List II",
        explanation:
          "ECG monitoring electrodes are subsumed into Room/ICU Charges under IRDAI List II.",
        bbox: { pageNum: 2, x: 6, y: 30, width: 86, height: 5 },
      },
      {
        id: "uc-07",
        description: "Sterillium Scrub Solution & Alcohol Swabs",
        category: "Consumables",
        quantity: 1,
        unitPricePaise: 165000,
        billedAmountPaise: 165000,
        disallowedAmountPaise: 165000,
        disputablePaise: 165000,
        confidence: 0.91,
        verdict: "DISPUTABLE_SUBSUMED",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "IRDAI-L4-002 (List IV)",
        citation: "IRDAI/HLT/REG/CIR/176/09/2019, List IV",
        explanation:
          "Disinfectant scrub solutions and alcohol swabs are subsumed into Costs of Treatment under IRDAI List IV.",
        bbox: { pageNum: 2, x: 6, y: 36, width: 86, height: 5 },
      },
      {
        id: "uc-08",
        description: "OT Recovery & Drape Kit (Unitemized)",
        category: "Consumables",
        quantity: 1,
        unitPricePaise: 420000,
        billedAmountPaise: 420000,
        disallowedAmountPaise: 420000,
        disputablePaise: 420000,
        confidence: 0.89,
        verdict: "DISPUTABLE_SUBSUMED",
        prismBand: "auto_flag",
        prismConfidence: 0.91,
        matchedRule: "Prism · IRDAI List II/III (p=0.91)",
        citation: "IRDAI/HLT/REG/CIR/176/09/2019, List II & List III",
        explanation:
          "Sarvam Prism auto-flagged (p=0.91): unitemized OT recovery and surgical drape bundles are prohibited under IRDAI List II (unitemized kits) and List III (procedure drapes).",
        bbox: { pageNum: 3, x: 6, y: 20, width: 86, height: 5 },
      },
      {
        id: "uc-09",
        description: "Cardiac Catheterization Balloon & Guide Wire Misc Pack",
        category: "Consumables",
        quantity: 1,
        unitPricePaise: 685000,
        billedAmountPaise: 685000,
        disallowedAmountPaise: 685000,
        disputablePaise: 685000,
        confidence: 0.86,
        verdict: "QUEUED_FOR_PRISM",
        prismBand: "human_check",
        prismConfidence: 0.62,
        matchedRule: "Prism · Check Needed (p=0.62)",
        citation: "IRDAI List III vs. Payable Angioplasty Implant Accessories",
        explanation:
          "Sarvam Prism confidence p=0.62: PTCA balloons and guide wires are normally payable clinical devices, but this line is bundled as a 'Misc Pack' without serial/item breakup. Confirm whether the hospital provided an itemized cath-lab invoice.",
        bbox: { pageNum: 3, x: 6, y: 27, width: 86, height: 5 },
      },
      {
        id: "uc-10",
        description: "Temporary Transvenous Pacing Lead (Standby Clinical)",
        category: "Clinical",
        quantity: 1,
        unitPricePaise: 310000,
        billedAmountPaise: 310000,
        disallowedAmountPaise: 0,
        disputablePaise: 0,
        confidence: 0.93,
        verdict: "STANDARD_PAYABLE",
        prismBand: "excluded",
        prismConfidence: 0.18,
        matchedRule: "Prism · Standard Clinical (p=0.18)",
        citation: "IRDAI Payable Medical Implant / Device Schedule",
        explanation:
          "Sarvam Prism excluded from dispute (p=0.18): itemized clinical pacing device legitimately utilized during PTCA.",
        bbox: { pageNum: 3, x: 6, y: 34, width: 86, height: 5 },
      },
      {
        id: "uc-11",
        description: "Attendant Food & Mineral Water Bottles",
        category: "Non-Medical",
        quantity: 1,
        unitPricePaise: 95000,
        billedAmountPaise: 95000,
        disallowedAmountPaise: 95000,
        disputablePaise: 0,
        confidence: 0.96,
        verdict: "NON_PAYABLE_LIST_I",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "IRDAI-L1-004 (List I)",
        citation: "IRDAI/HLT/REG/CIR/176/09/2019, List I",
        explanation:
          "Attendant food and bottled mineral water are valid non-payable personal items under IRDAI List I and are excluded from dispute.",
        bbox: { pageNum: 3, x: 6, y: 41, width: 86, height: 5 },
      },
    ],
    summaries: {
      en: "Out of your ₹1,72,350.00 cardiac angioplasty bill at Sri Meenakshi Cardiac Institute, ₹23,304.70 is already verified as unlawfully billed or overcharged, including ₹11,354.70 above the government NPPA ceiling on your coronary stent and ₹11,950.00 in unbundled IRDAI List II–IV consumables. One additional ₹6,850.00 miscellaneous cath-lab pack needs your quick one-tap check before exporting your packet. You can challenge these deductions directly at the billing desk or escalate for ₹0 through the insurer's GRO and IRDAI Bima Bharosa.",
      ta: "சென்னை ஸ்ரீ மீனாட்சி இதய மருத்துவமனையின் ₹1,72,350.00 ஆஞ்சியோபிளாஸ்டி பில்லில், ₹23,304.70 சட்டவிரோதமாக அதிகமாக வசூலிக்கப்பட்டதாக உறுதி செய்யப்பட்டுள்ளது; இதில் ஸ்டென்ட் NPPA உச்சவரம்புக்கு மேலான ₹11,354.70 மற்றும் IRDAI பட்டியல் II–IV நுகர்பொருட்கள் ₹11,950.00 அடங்கும். கூடுதலாக ₹6,850.00 கேத்-லேப் பேக் மட்டும் உங்கள் ஒரு-தட்டு உறுதிப்படுத்தலுக்குப் பிறகு புகாரில் சேர்க்கப்படும். இந்தத் தொகையை இடைத்தரகர் கட்டணமின்றி ₹0 செலவில் மருத்துவமனை பில்லிங் டெஸ்க், GRO மற்றும் Bima Bharosa மூலம் மீட்கலாம்.",
      hi: "चेन्नई के श्री मीनाक्षी कार्डियक इंस्टीट्यूट के ₹1,72,350.00 एंजियोप्लास्टी बिल में ₹23,304.70 गलत ढंग से वसूले या काटे गए पाए गए हैं, जिसमें कोरोनरी स्टेंट पर NPPA सीमा से ₹11,354.70 अधिक शुल्क और IRDAI लिस्ट II–IV की ₹11,950.00 की उपभोग्य वस्तुएं शामिल हैं। इसके अलावा ₹6,850.00 के कैथ-लैब विविध पैक पर आपकी एक-टैप पुष्टि बाकी है। आप बिना किसी दलाल शुल्क के ₹0 खर्च में बिलिंग डेस्क, GRO और IRDAI बीमा भरोसा के जरिए यह राशि वापस मांग सकते हैं।",
    },
    sampleDrafts: {
      hospital_desk: `To,
The Medical Superintendent & Billing Head,
Sri Meenakshi Cardiac Institute, Chennai

Subject: Immediate Billing Rectification — Bill No. SMCI/IP/2026/11482 | Claim No. MA-2026-CHN-88412 (Patient: R. Subramanian)

Dear Sir/Madam,

With reference to the inpatient cardiac angioplasty bill (SMCI/IP/2026/11482) dated 2026-12-21 for total billed amount ₹1,72,350.00 under Star Health Policy STAR-HL-2026-049218 (Medi Assist TPA), we request immediate reversal of ₹23,304.70 in verified statutory and IRDAI tariff violations prior to final settlement:

1. NPPA Statutory Stent Ceiling Overcharge — ₹11,354.70:
   Drug-Eluting Stent (Xience Sierra 3.0x18mm) was billed at ₹52,500.00, exceeding the NPPA ceiling under Order S.O. 1587(E) (effective 1 April 2026, DPCO 2013) of ₹39,186.00 excl. GST (₹41,145.30 incl. 5% GST). Please refund/credit the excess ₹11,354.70 immediately.

2. Unbundled IRDAI List II–IV Subsumed Items — ₹11,950.00:
   Under IRDAI Circular IRDAI/HLT/REG/CIR/176/09/2019 (Lists II–IV), network hospitals cannot separately bill items subsumed into Room, Procedure, or Treatment charges:
   - Admission / IP Registration Charges (List IV): ₹1,500.00
   - Disposable Nitrile Gloves, 20 Pairs (List II): ₹2,800.00
   - ECG Electrodes, 12 Nos. (List II): ₹1,800.00
   - Sterillium Scrub Solution & Alcohol Swabs (List IV): ₹1,650.00
   - OT Recovery & Drape Kit, Unitemized (List II/III): ₹4,200.00

Please issue a revised itemized bill crediting ₹23,304.70 (and provide a full GST/serial breakup for the ₹6,850.00 Cardiac Catheterization Balloon & Guide Wire Misc Pack) before discharge settlement.

Sincerely,
R. Subramanian
Policy No.: STAR-HL-2026-049218`,
      gro_complaint: `To,
The Grievance Redressal Officer (GRO),
Star Health & Allied Insurance Co. Ltd. / Medi Assist Insurance TPA Pvt. Ltd.

Subject: Formal Grievance Escalation (14-Day IRDAI Clock) — Claim No. MA-2026-CHN-88412 | Bill No. SMCI/IP/2026/11482

Dear Grievance Redressal Officer,

I am filing a formal grievance regarding unlawful deductions and unrecovered statutory overcharges on Cashless Claim No. MA-2026-CHN-88412 (Patient: R. Subramanian, Policy: STAR-HL-2026-049218, Hospital: Sri Meenakshi Cardiac Institute, Chennai, Admission: 2026-12-18 to 2026-12-21).

Out of the total billed amount of ₹1,72,350.00, Medi Assist TPA approved ₹1,52,600.00 and disallowed ₹19,750.00, leaving the patient to absorb hospital unbundling and an NPPA ceiling breach totaling ₹23,304.70 in verified disputable charges:
1. Drug-Eluting Stent NPPA Excess (NPPA Order S.O. 1587(E), DPCO 2013): ₹11,354.70 (billed ₹52,500.00 vs. ₹41,145.30 statutory ceiling incl. 5% GST).
2. Unbundled IRDAI List II & List IV Subsumed Consumables (IRDAI/HLT/REG/CIR/176/09/2019): Admission Charges (₹1,500.00), Disposable Nitrile Gloves (₹2,800.00), ECG Electrodes (₹1,800.00), Sterillium & Alcohol Swabs (₹1,650.00), and Unitemized OT Recovery Kit (₹4,200.00) — totaling ₹11,950.00.

Under the IRDAI Protection of Policyholders' Interests Regulations and Master Circular 2024, insurers must enforce network-provider adherence to IRDAI Lists II–IV and NPPA caps and resolve this written grievance within 14–15 days. Kindly remit ₹23,304.70 (or enforce direct hospital credit) with a reasoned itemized statement.

Yours sincerely,
R. Subramanian
Claim No.: MA-2026-CHN-88412`,
      bima_bharosa: `IRDAI BIMA BHAROSA PORTAL SUBMISSION
Policyholder: R. Subramanian
Policy Number: STAR-HL-2026-049218
TPA / Insurer Reference: Medi Assist Insurance TPA Pvt. Ltd. | Claim No. MA-2026-CHN-88412
Hospital: Sri Meenakshi Cardiac Institute, Chennai | Bill No. SMCI/IP/2026/11482 (2026-12-18 to 2026-12-21)

Grievance Summary:
Total Billed: ₹1,72,350.00 | TPA Approved: ₹1,52,600.00 | TPA Disallowed: ₹19,750.00 | Verified Disputable Recovery Claim: ₹23,304.70.

Regulatory Violations Cited:
1. DPCO 2013 / NPPA Order S.O. 1587(E) (effective 1 April 2026): Hospital billed ₹52,500.00 for a Drug-Eluting Stent (Xience Sierra) against the statutory ceiling of ₹41,145.30 (incl. 5% GST) — excess ₹11,354.70.
2. IRDAI Standardization Guidelines (IRDAI/HLT/REG/CIR/176/09/2019, Lists II–IV): Network hospital unbundled ₹11,950.00 in subsumed charges (Admission ₹1,500.00, Nitrile Gloves ₹2,800.00, ECG Electrodes ₹1,800.00, Sterillium & Swabs ₹1,650.00, Unitemized OT Recovery Kit ₹4,200.00) which the TPA shifted onto the policyholder instead of enforcing network tariff rules.

Relief Sought:
Direction to the insurer and network hospital to credit/reimburse ₹23,304.70 within the statutory turnaround period.`,
      ombudsman: `BEFORE THE HON'BLE INSURANCE OMBUDSMAN
Complaint under Rule 13 of the Insurance Ombudsman Rules, 2017

Complainant: R. Subramanian
Policy Number: STAR-HL-2026-049218
Respondent Insurer / TPA: Star Health & Allied Insurance Co. Ltd. / Medi Assist Insurance TPA Pvt. Ltd.
Claim Reference: MA-2026-CHN-88412 | Hospital: Sri Meenakshi Cardiac Institute, Chennai (Bill SMCI/IP/2026/11482)

Statement of Claim (Total Verified Disputable Amount: ₹23,304.70):
1. Following cardiac angioplasty (2026-12-18 to 2026-12-21), the network hospital raised a bill of ₹1,72,350.00, of which ₹19,750.00 was disallowed by the TPA and an additional ₹11,354.70 was overcharged above the NPPA coronary stent ceiling.
2. Verified statutory violations total ₹23,304.70: (a) ₹11,354.70 NPPA DES stent overcharge under S.O. 1587(E) (₹52,500.00 billed vs. ₹41,145.30 ceiling incl. 5% GST); and (b) ₹11,950.00 in IRDAI List II–IV subsumed items (Admission ₹1,500.00, Gloves ₹2,800.00, ECG Electrodes ₹1,800.00, Sterillium/Swabs ₹1,650.00, Unitemized OT Kit ₹4,200.00) wrongly passed to the complainant.
3. The insurer failed to remediate these violations within the mandatory 14–15 day GRO window.

Prayer:
The Complainant respectfully prays for a binding Award under the Insurance Ombudsman Rules (jurisdiction up to ₹50,00,000) directing payment of ₹23,304.70 with applicable penal interest, noting that non-compliance with an Ombudsman Award attracts a ₹5,000/day penalty on health insurers under IRDAI regulations.

Signed,
R. Subramanian`,
    },
  },
  {
    id: "room-rent-proportionate",
    title: "Room-Rent Proportionate Deduction",
    subtitle: "Orthopaedic Knee Replacement · Bengaluru · Vidal Health TPA",
    city: "Bengaluru",
    procedure: "Total Knee Replacement (Unilateral Titanium/OxZr)",
    hospitalName: "Manipal Speciality Orthopaedics Centre, Bengaluru",
    patientName: "K. Venkataraman",
    policyNumber: "HDFC-ERGO-2026-812044",
    tpaName: "Vidal Health Insurance TPA Pvt. Ltd.",
    claimNumber: "VH-2026-BLR-55901",
    billNumber: "MSOC/IP/2026/08934",
    admissionDate: "2026-12-12",
    dischargeDate: "2026-12-16",
    language: "en-IN",
    consumablesAddon: false,
    statedTotalPaise: 28940000,
    statedDisallowedPaise: 3335000,
    statedApprovedPaise: 25605000,
    telemetry: {
      prismLatencyMs: 588,
      prismInputTokens: 13440,
      batchedItems: 3,
      pages: 3,
    },
    items: [
      {
        id: "rr-01",
        description: "Total Knee Replacement Package (Primary Unilateral)",
        category: "Procedure",
        quantity: 1,
        unitPricePaise: 9500000,
        billedAmountPaise: 9500000,
        disallowedAmountPaise: 0,
        disputablePaise: 0,
        confidence: 0.98,
        verdict: "STANDARD_PAYABLE",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "Standard Payable Package",
        citation: "Policy Surgical Benefit Schedule",
        explanation:
          "Base orthopaedic surgical package settled without dispute.",
        bbox: { pageNum: 1, x: 6, y: 22, width: 86, height: 5 },
      },
      {
        id: "rr-02",
        description:
          "Primary Knee Femoral Component (Titanium / OxZr Coated)",
        category: "Implant",
        quantity: 1,
        unitPricePaise: 6800000,
        billedAmountPaise: 6800000,
        disallowedAmountPaise: 0,
        disputablePaise: 1385891,
        confidence: 0.96,
        verdict: "DISPUTABLE_NPPA_CAP",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "NPPA-KNEE-PRI-FEM-TI",
        citation:
          "NPPA 139th Authority Meeting (notified 17 Nov 2025, DPCO 2013)",
        explanation:
          "Billed ₹68,000.00 exceeds the NPPA ceiling of ₹51,562.94 excl. GST (₹54,141.09 incl. 5% GST). Overcharge of ₹13,858.91 is recoverable.",
        bbox: { pageNum: 1, x: 6, y: 29, width: 86, height: 5 },
      },
      {
        id: "rr-03",
        description: "Primary Knee Tibial Tray (Titanium / OxZr Coated)",
        category: "Implant",
        quantity: 1,
        unitPricePaise: 4200000,
        billedAmountPaise: 4200000,
        disallowedAmountPaise: 0,
        disputablePaise: 806749,
        confidence: 0.95,
        verdict: "DISPUTABLE_NPPA_CAP",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "NPPA-KNEE-PRI-TIB-TI",
        citation:
          "NPPA 139th Authority Meeting (notified 17 Nov 2025, DPCO 2013)",
        explanation:
          "Billed ₹42,000.00 exceeds the NPPA ceiling of ₹32,316.68 excl. GST (₹33,932.51 incl. 5% GST). Overcharge of ₹8,067.49 is recoverable.",
        bbox: { pageNum: 1, x: 6, y: 36, width: 86, height: 5 },
      },
      {
        id: "rr-04",
        description:
          "Deluxe Room Charges (4 Days @ ₹8,000/day vs ₹5,000/day Cap)",
        category: "Room",
        quantity: 4,
        unitPricePaise: 800000,
        billedAmountPaise: 3200000,
        disallowedAmountPaise: 1200000,
        disputablePaise: 0,
        confidence: 0.97,
        verdict: "STANDARD_PAYABLE",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "Policy Room Rent Cap (Valid Cut)",
        citation: "Policy Schedule — Single Private Room Sub-limit",
        explanation:
          "Direct ₹3,000/day room differential (₹12,000.00 over 4 days) is a valid contractual room-cap deduction and is not disputed.",
        bbox: { pageNum: 1, x: 6, y: 43, width: 86, height: 5 },
      },
      {
        id: "rr-05",
        description:
          "Disproportionate 37.5% Cut on Pharmacy & OT Consumables",
        category: "Proportionate Deduction",
        quantity: 1,
        unitPricePaise: 2400000,
        billedAmountPaise: 2400000,
        disallowedAmountPaise: 900000,
        disputablePaise: 900000,
        confidence: 0.92,
        verdict: "DISPUTABLE_SUBSUMED",
        prismBand: "auto_flag",
        prismConfidence: 0.89,
        matchedRule: "Prism · IRDAI Proportionate Limit (p=0.89)",
        citation:
          "IRDAI Master Circular IRDAI/HLT/CIR/PRO/84/5/2024 & Proportionate Deduction Guidelines",
        explanation:
          "Sarvam Prism auto-flagged (p=0.89): under IRDAI rules, proportionate deductions for room upgrade cannot be applied to medicines, pharmacy items, or fixed-MRP consumables billed at actuals.",
        bbox: { pageNum: 2, x: 6, y: 21, width: 86, height: 5 },
      },
      {
        id: "rr-06",
        description: "Surgical Gauze Swab & Micropore Dressing Tape",
        category: "Consumables",
        quantity: 1,
        unitPricePaise: 240000,
        billedAmountPaise: 240000,
        disallowedAmountPaise: 240000,
        disputablePaise: 240000,
        confidence: 0.91,
        verdict: "DISPUTABLE_SUBSUMED",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "IRDAI-L3-002 / L3-003 (List III)",
        citation: "IRDAI/HLT/REG/CIR/176/09/2019, List III",
        explanation:
          "Surgical gauze and micropore tape are subsumed into Procedure Charges under IRDAI List III.",
        bbox: { pageNum: 2, x: 6, y: 28, width: 86, height: 5 },
      },
      {
        id: "rr-07",
        description:
          "Associate Surgeon & Anaesthesia Proportionate Cut (Package Line)",
        category: "Proportionate Deduction",
        quantity: 1,
        unitPricePaise: 1800000,
        billedAmountPaise: 1800000,
        disallowedAmountPaise: 675000,
        disputablePaise: 675000,
        confidence: 0.87,
        verdict: "QUEUED_FOR_PRISM",
        prismBand: "human_check",
        prismConfidence: 0.67,
        matchedRule: "Prism · Check Needed (p=0.67)",
        citation: "Policy Schedule vs. IRDAI Associate Medical Fee Clause",
        explanation:
          "Sarvam Prism confidence p=0.67: proportionate cuts on associate medical fees depend on whether your policy explicitly ties package surgeon fees to room category. Confirm whether the hospital billed a flat room-agnostic OT package.",
        bbox: { pageNum: 2, x: 6, y: 35, width: 86, height: 5 },
      },
      {
        id: "rr-08",
        description:
          "Post-Op Continuous Passive Motion (CPM) Physiotherapy (4 Sessions)",
        category: "Physiotherapy",
        quantity: 4,
        unitPricePaise: 120000,
        billedAmountPaise: 480000,
        disallowedAmountPaise: 0,
        disputablePaise: 0,
        confidence: 0.94,
        verdict: "STANDARD_PAYABLE",
        prismBand: "excluded",
        prismConfidence: 0.22,
        matchedRule: "Prism · Standard Clinical (p=0.22)",
        citation: "IRDAI Inpatient Physiotherapy Benefit",
        explanation:
          "Sarvam Prism excluded from dispute (p=0.22): medically necessary inpatient CPM rehabilitation approved in full.",
        bbox: { pageNum: 3, x: 6, y: 20, width: 86, height: 5 },
      },
      {
        id: "rr-09",
        description: "Hinged Knee Brace & Cold Pack (External Aid)",
        category: "Non-Medical",
        quantity: 1,
        unitPricePaise: 320000,
        billedAmountPaise: 320000,
        disallowedAmountPaise: 320000,
        disputablePaise: 0,
        confidence: 0.95,
        verdict: "NON_PAYABLE_LIST_I",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "IRDAI-L1-006 (List I)",
        citation: "IRDAI/HLT/REG/CIR/176/09/2019, List I",
        explanation:
          "External knee brace and cold pack fall under IRDAI List I durable aids and are excluded without a consumables rider.",
        bbox: { pageNum: 3, x: 6, y: 27, width: 86, height: 5 },
      },
    ],
    summaries: {
      en: "On your ₹2,89,400.00 knee replacement bill in Bengaluru, ₹33,326.40 is verified as disputable: ₹21,926.40 in NPPA knee implant overcharges across the femoral and tibial components, ₹9,000.00 from an unlawful proportionate deduction applied to pharmacy and OT consumables, and ₹2,400.00 in List III surgical dressings. An additional ₹6,750.00 proportionate cut on associate surgeon fees is flagged for your quick one-tap check against your policy package terms. The valid ₹12,000.00 room rent difference and ₹3,200.00 external knee brace are cleanly excluded so your dispute packet stays accurate.",
      ta: "பெங்களூரு மருத்துவமனையின் ₹2,89,400.00 முழங்கால் மாற்று அறுவை சிகிச்சை பில்லில் ₹33,326.40 திரும்பப் பெறத் தகுதியானதாக உறுதி செய்யப்பட்டுள்ளது; இதில் NPPA முழங்கால் உள்வைப்பு அதிகக் கட்டணம் ₹21,926.40, மருந்துகளுக்குப் போடப்பட்ட தவறான விகிதாசாரக் கழிவு ₹9,000.00 மற்றும் List III கட்டுத்துணி ₹2,400.00 அடங்கும். கூடுதலாக ₹6,750.00 உதவி அறுவை சிகிச்சைக் கட்டணக் கழிவு உங்கள் ஒரு-தட்டு சரிபார்ப்புக்காகக் காத்திருக்கிறது. சரியான ₹12,000.00 அறை வாடகை வேறுபாடும் ₹3,200.00 வெளிப்புற நீ பிரேஸும் புகாரில் இருந்து விலக்கப்பட்டுள்ளன.",
      hi: "बेंगलुरु में आपके ₹2,89,400.00 के घुटने के प्रत्यारोपण बिल में ₹33,326.40 विवाद योग्य पाए गए हैं: ₹21,926.40 फिमोरल और टिबियल इम्प्लांट पर NPPA सीमा से अधिक शुल्क, ₹9,000.00 फार्मेसी और OT उपभोग्य वस्तुओं पर अवैध आनुपातिक कटौती, तथा ₹2,400.00 List III ड्रेसिंग। इसके अलावा ₹6,750.00 की एसोसिएट सर्जन कटौती आपकी एक-टैप जांच के लिए चिह्नित है। वैध ₹12,000.00 रूम-रेंट अंतर और ₹3,200.00 नी-ब्रेस को विवाद से बाहर रखा गया है ताकि आपका दावा सटीक रहे।",
    },
    sampleDrafts: {
      hospital_desk: `To,
The Billing Superintendent & Medical Director,
Manipal Speciality Orthopaedics Centre, Bengaluru

Subject: Refund Request for NPPA Knee Implant Excess & List III Unbundling — Bill No. MSOC/IP/2026/08934 | Claim VH-2026-BLR-55901

Dear Sir/Madam,

For patient K. Venkataraman (Total Knee Replacement, 2026-12-12 to 2026-12-16, Total Bill ₹2,89,400.00), kindly rectify the following statutory billing violations totaling ₹24,326.40 at the hospital desk:

1. NPPA Orthopaedic Knee Implant Ceiling Excess — ₹21,926.40 (DPCO 2013, 139th Authority Meeting notified 17 Nov 2025):
   - Primary Knee Femoral Component (Titanium/OxZr): billed ₹68,000.00 vs. statutory ceiling ₹54,141.09 incl. 5% GST — excess ₹13,858.91.
   - Primary Knee Tibial Tray (Titanium/OxZr): billed ₹42,000.00 vs. statutory ceiling ₹33,932.51 incl. 5% GST — excess ₹8,067.49.

2. IRDAI List III Subsumed Surgical Consumables — ₹2,400.00:
   - Surgical Gauze Swab & Micropore Dressing Tape (₹2,400.00) are subsumed into Procedure Charges under IRDAI/HLT/REG/CIR/176/09/2019, List III.

Also please issue a certificate confirming that the ₹18,000.00 associate surgeon and anaesthesia package component is room-category-agnostic so Vidal Health TPA reverses the disproportionate deductions.

Sincerely,
K. Venkataraman
Policy No.: HDFC-ERGO-2026-812044`,
      gro_complaint: `To,
The Grievance Redressal Officer (GRO),
HDFC ERGO General Insurance Co. Ltd. / Vidal Health Insurance TPA Pvt. Ltd.

Subject: Grievance Escalation (14-Day IRDAI Clock) — Unlawful Proportionate Deduction & NPPA Excess | Claim VH-2026-BLR-55901

Dear Grievance Redressal Officer,

I challenge the settlement on Claim No. VH-2026-BLR-55901 (Patient: K. Venkataraman, Policy: HDFC-ERGO-2026-812044, Manipal Speciality Orthopaedics Centre, Bengaluru). While the ₹12,000.00 direct Deluxe Room rent cap differential and ₹3,200.00 external knee brace are accepted, ₹33,326.40 has been wrongly deducted or left overcharged:

1. Unlawful Proportionate Cut on Pharmacy & OT Consumables — ₹9,000.00:
   Vidal Health TPA applied a 37.5% room-rent proportionate cut to ₹24,000.00 of medicines and OT consumables. Under IRDAI standardization norms, proportionate deduction applies solely to room-linked tariff heads and cannot be applied to medicines/consumables billed at actuals.
2. NPPA Knee Implant Overcharges (DPCO 2013) — ₹21,926.40:
   Femoral Titanium excess ₹13,858.91 + Tibial Titanium excess ₹8,067.49 above notified NPPA ceilings incl. 5% GST.
3. IRDAI List III Subsumed Dressings — ₹2,400.00:
   Surgical gauze and micropore tape cannot be shifted onto the policyholder at a network hospital.

Kindly settle ₹33,326.40 within the mandatory 14–15 day IRDAI resolution window.

Yours faithfully,
K. Venkataraman`,
      bima_bharosa: `IRDAI BIMA BHAROSA PORTAL SUBMISSION
Policyholder: K. Venkataraman | Policy: HDFC-ERGO-2026-812044
TPA / Claim: Vidal Health Insurance TPA Pvt. Ltd. | Claim No. VH-2026-BLR-55901
Hospital: Manipal Speciality Orthopaedics Centre, Bengaluru | Bill MSOC/IP/2026/08934

Verified Disputable Amount: ₹33,326.40 (out of ₹2,89,400.00 total bill; valid ₹12,000.00 room cap and ₹3,200.00 List I aid excluded).
1. Misapplication of Proportionate Deduction (₹9,000.00): 37.5% cut applied to ₹24,000.00 in pharmacy and OT consumables, contrary to IRDAI Master Circular 2024 norms barring proportionate cuts on medicines/actual-cost items.
2. NPPA Knee Implant Overcharges (₹21,926.40): Femoral component billed ₹68,000.00 (cap ₹54,141.09 incl. GST; excess ₹13,858.91) and Tibial component billed ₹42,000.00 (cap ₹33,932.51 incl. GST; excess ₹8,067.49).
3. IRDAI List III Unbundling (₹2,400.00): Gauze and micropore tape billed separately despite being subsumed in Procedure Charges.

Requested Action: Direct insurer/TPA to reimburse/credit ₹33,326.40.`,
      ombudsman: `BEFORE THE HON'BLE INSURANCE OMBUDSMAN (BENGALURU)
Complaint under Rule 13 of the Insurance Ombudsman Rules, 2017

Complainant: K. Venkataraman | Policy: HDFC-ERGO-2026-812044
Respondent: HDFC ERGO General Insurance Co. Ltd. & Vidal Health Insurance TPA Pvt. Ltd.
Claim No.: VH-2026-BLR-55901 | Bill No.: MSOC/IP/2026/08934

Claim Summary (₹33,326.40 Verified Disputable):
1. The Respondent imposed a 37.5% proportionate deduction (₹9,000.00) on pharmacy and OT consumables that are non-room-linked actual expenses protected under IRDAI guidelines.
2. The network hospital billed ₹21,926.40 above statutory NPPA knee implant ceilings (Femoral excess ₹13,858.91; Tibial excess ₹8,067.49) and ₹2,400.00 for IRDAI List III surgical gauze/tape, which the insurer failed to disallow against the provider.
3. The Complainant accepts the valid ₹12,000.00 room-rent differential and ₹3,200.00 List I brace deduction, limiting this claim strictly to ₹33,326.40.

Prayer:
Grant a binding Award up to the ₹50,00,000 Ombudsman pecuniary limit directing payment of ₹33,326.40, noting the mandatory ₹5,000/day penalty on health insurers for delayed compliance with Ombudsman Awards.

Signed,
K. Venkataraman`,
    },
  },
  {
    id: "cashless-delay",
    title: "Cashless Discharge Delay > 3 Hours",
    subtitle: "Emergency Appendectomy · Pune · Raksha TPA",
    city: "Pune",
    procedure: "Emergency Laparoscopic Appendectomy",
    hospitalName: "Sahyadri Emergency & Surgical Hospital, Pune",
    patientName: "S. Deshmukh",
    policyNumber: "ICICI-LOMB-2026-304119",
    tpaName: "Raksha Health Insurance TPA Pvt. Ltd.",
    claimNumber: "RK-2026-PUN-44107",
    billNumber: "SESH/IP/2026/05219",
    admissionDate: "2026-12-20",
    dischargeDate: "2026-12-22",
    language: "en-IN",
    consumablesAddon: false,
    statedTotalPaise: 8350000,
    statedDisallowedPaise: 1740000,
    statedApprovedPaise: 6610000,
    telemetry: {
      prismLatencyMs: 512,
      prismInputTokens: 11960,
      batchedItems: 3,
      pages: 2,
    },
    items: [
      {
        id: "cd-01",
        description: "Emergency Laparoscopic Appendectomy Surgical Package",
        category: "Procedure",
        quantity: 1,
        unitPricePaise: 6400000,
        billedAmountPaise: 6400000,
        disallowedAmountPaise: 0,
        disputablePaise: 0,
        confidence: 0.99,
        verdict: "STANDARD_PAYABLE",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "Standard Payable Package",
        citation: "Emergency Cashless Benefit Schedule",
        explanation:
          "Primary emergency laparoscopic surgery package approved without cut.",
        bbox: { pageNum: 1, x: 6, y: 24, width: 86, height: 5 },
      },
      {
        id: "cd-02",
        description:
          "Extended Bed Retention Charge (6.5 Hr TPA Cashless Approval Delay)",
        category: "Room",
        quantity: 1,
        unitPricePaise: 450000,
        billedAmountPaise: 450000,
        disallowedAmountPaise: 450000,
        disputablePaise: 450000,
        confidence: 0.95,
        verdict: "DISPUTABLE_SUBSUMED",
        prismBand: "auto_flag",
        prismConfidence: 0.94,
        matchedRule: "Prism · IRDAI 3-Hr Discharge Mandate (p=0.94)",
        citation:
          "IRDAI Master Circular on Health Insurance Business (IRDAI/HLT/CIR/PRO/84/5/2024, Clause 25 — 3-Hour Cashless Discharge)",
        explanation:
          "Sarvam Prism auto-flagged (p=0.94): IRDAI Master Circular 2024 mandates final cashless discharge authorization within 3 hours; any additional hospital room/retention charge caused by TPA delay beyond 3 hours must be borne by the insurer, not the patient.",
        bbox: { pageNum: 1, x: 6, y: 31, width: 86, height: 5 },
      },
      {
        id: "cd-03",
        description: "Admission / File Registration Charges",
        category: "Administration",
        quantity: 1,
        unitPricePaise: 120000,
        billedAmountPaise: 120000,
        disallowedAmountPaise: 120000,
        disputablePaise: 120000,
        confidence: 0.96,
        verdict: "DISPUTABLE_SUBSUMED",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "IRDAI-L4-001 (List IV)",
        citation: "IRDAI/HLT/REG/CIR/176/09/2019, List IV",
        explanation:
          "Admission and file registration charges are subsumed under IRDAI List IV.",
        bbox: { pageNum: 2, x: 6, y: 18, width: 86, height: 5 },
      },
      {
        id: "cd-04",
        description: "OT Kit & Ward Welcome Kit (Unitemized)",
        category: "Consumables",
        quantity: 1,
        unitPricePaise: 360000,
        billedAmountPaise: 360000,
        disallowedAmountPaise: 360000,
        disputablePaise: 360000,
        confidence: 0.92,
        verdict: "DISPUTABLE_SUBSUMED",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "IRDAI-L2-008 (List II)",
        citation: "IRDAI/HLT/REG/CIR/176/09/2019, List II",
        explanation:
          "Unitemized OT and welcome kits are prohibited from separate billing under IRDAI List II.",
        bbox: { pageNum: 2, x: 6, y: 24, width: 86, height: 5 },
      },
      {
        id: "cd-05",
        description: "Disposable Gloves & Surgical Face Masks",
        category: "Consumables",
        quantity: 1,
        unitPricePaise: 185000,
        billedAmountPaise: 185000,
        disallowedAmountPaise: 185000,
        disputablePaise: 185000,
        confidence: 0.93,
        verdict: "DISPUTABLE_SUBSUMED",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "IRDAI-L2-001 / L2-002 (List II)",
        citation: "IRDAI/HLT/REG/CIR/176/09/2019, List II",
        explanation:
          "Disposable gloves and surgical masks are subsumed into Room Charges under IRDAI List II.",
        bbox: { pageNum: 2, x: 6, y: 30, width: 86, height: 5 },
      },
      {
        id: "cd-06",
        description: "Laparoscopic Trocar & Port Accessories Misc Bundle",
        category: "Consumables",
        quantity: 1,
        unitPricePaise: 540000,
        billedAmountPaise: 540000,
        disallowedAmountPaise: 540000,
        disputablePaise: 540000,
        confidence: 0.85,
        verdict: "QUEUED_FOR_PRISM",
        prismBand: "human_check",
        prismConfidence: 0.58,
        matchedRule: "Prism · Check Needed (p=0.58)",
        citation: "IRDAI List III vs. Laparoscopic Surgical Device Coverage",
        explanation:
          "Sarvam Prism confidence p=0.58: disposable laparoscopic trocars can be payable surgical devices if itemized, whereas unitemized 'misc bundles' are subsumed. Confirm whether an itemized pharmacy/OT sticker sheet is attached.",
        bbox: { pageNum: 2, x: 6, y: 36, width: 86, height: 5 },
      },
      {
        id: "cd-07",
        description: "IV Ceftriaxone 1g & Metronidazole 500mg (Post-Op)",
        category: "Pharmacy",
        quantity: 6,
        unitPricePaise: 35000,
        billedAmountPaise: 210000,
        disallowedAmountPaise: 0,
        disputablePaise: 0,
        confidence: 0.96,
        verdict: "STANDARD_PAYABLE",
        prismBand: "excluded",
        prismConfidence: 0.14,
        matchedRule: "Prism · Standard Clinical (p=0.14)",
        citation: "Inpatient Pharmaceuticals Schedule",
        explanation:
          "Sarvam Prism excluded from dispute (p=0.14): standard post-operative IV antibiotics approved under policy.",
        bbox: { pageNum: 2, x: 6, y: 42, width: 86, height: 5 },
      },
      {
        id: "cd-08",
        description: "Patient Carry Bag, Mineral Water & Visitor Diet",
        category: "Non-Medical",
        quantity: 1,
        unitPricePaise: 85000,
        billedAmountPaise: 85000,
        disallowedAmountPaise: 85000,
        disputablePaise: 0,
        confidence: 0.97,
        verdict: "NON_PAYABLE_LIST_I",
        prismBand: null,
        prismConfidence: null,
        matchedRule: "IRDAI-L1-003 / L1-004 (List I)",
        citation: "IRDAI/HLT/REG/CIR/176/09/2019, List I",
        explanation:
          "Carry bags, mineral water, and visitor diet are valid List I personal exclusions and are not disputed.",
        bbox: { pageNum: 2, x: 6, y: 48, width: 86, height: 5 },
      },
    ],
    summaries: {
      en: "On your ₹83,500.00 emergency appendectomy bill in Pune, ₹11,150.00 is verified as recoverable, led by a ₹4,500.00 extended bed retention fee caused by Raksha TPA taking 6.5 hours to approve cashless discharge against IRDAI's strict 3-hour mandate. Another ₹6,650.00 comes from unbundled admission fees, unitemized OT/welcome kits, and List II gloves and masks. One ₹5,400.00 laparoscopic trocar bundle needs your quick one-tap confirmation before generating your final escalation packet.",
      ta: "புனே மருத்துவமனையின் ₹83,500.00 அவசர குடல்வால் அறுவை சிகிச்சை பில்லில் ₹11,150.00 திரும்பப் பெறத் தகுதியானதாக உறுதி செய்யப்பட்டுள்ளது; இதில் IRDAI-யின் 3 மணி நேர விதியை மீறி ரக்ஷா TPA 6.5 மணி நேரம் தாமதித்ததால் விதிக்கப்பட்ட ₹4,500.00 கூடுதல் படுக்கைக் கட்டணமும் அடங்கும். மேலும் ₹6,650.00 சேர்க்கைக் கட்டணம், விவரமற்ற OT கிட் மற்றும் List II கையுறை/முகக்கவசங்களால் ஏற்பட்டது. ₹5,400.00 லேப்ராஸ்கோபிக் ட்ரோக்கர் தொகுப்பு மட்டும் உங்கள் ஒரு-தட்டு உறுதிப்படுத்தலுக்குப் பிறகு புகாரில் சேர்க்கப்படும்.",
      hi: "पुणे के आपके ₹83,500.00 के आपातकालीन अपेंडेक्टॉमी बिल में ₹11,150.00 की वसूली प्रमाणित हुई है, जिसमें IRDAI के 3-घंटे के अनिवार्य नियम के बावजूद रक्षा TPA की 6.5 घंटे की देरी से लगा ₹4,500.00 का अतिरिक्त बेड चार्ज शामिल है। इसके अलावा ₹6,650.00 अनबंडल्ड एडमिशन फीस, बिना विवरण वाली OT/वेलकम किट और List II दस्ताने-मास्क से जुड़े हैं। ₹5,400.00 के लैप्रोस्कोपिक ट्रोकार बंडल पर आपकी एक-टैप पुष्टि के बाद आप पूरा विवाद पत्र तैयार कर सकते हैं।",
    },
    sampleDrafts: {
      hospital_desk: `To,
The Medical Superintendent & Billing Desk,
Sahyadri Emergency & Surgical Hospital, Pune

Subject: Billing Reversal for IRDAI List II–IV Unbundling & Cashless Delay Charge — Bill No. SESH/IP/2026/05219 | Claim RK-2026-PUN-44107

Dear Sir/Madam,

Regarding the emergency laparoscopic appendectomy bill (SESH/IP/2026/05219) for patient S. Deshmukh (2026-12-20 to 2026-12-22, Total Billed ₹83,500.00, ICICI Lombard Policy ICICI-LOMB-2026-304119), we request immediate credit/waiver of ₹11,150.00 that cannot legally be collected from the patient:

1. IRDAI List II & List IV Subsumed Unbundling — ₹6,650.00:
   - Admission / File Registration Charges (List IV): ₹1,200.00
   - OT Kit & Ward Welcome Kit, Unitemized (List II): ₹3,600.00
   - Disposable Gloves & Surgical Face Masks (List II): ₹1,850.00
2. Extended Bed Retention Charge (6.5 Hr TPA Delay) — ₹4,500.00:
   Under IRDAI Master Circular 2024 (Clause 25), the 3-hour cashless discharge authorization delay is strictly between the TPA/insurer and network hospital and cannot be passed on to the patient.

Please also attach itemized serial/MRP stickers for the ₹5,400.00 Laparoscopic Trocar & Port Accessories Misc Bundle.

Sincerely,
S. Deshmukh`,
      gro_complaint: `To,
The Grievance Redressal Officer (GRO),
ICICI Lombard General Insurance Co. Ltd. / Raksha Health Insurance TPA Pvt. Ltd.

Subject: Grievance Under IRDAI 3-Hour Cashless Discharge Mandate & List II–IV Norms (14-Day Clock) — Claim RK-2026-PUN-44107

Dear Grievance Redressal Officer,

I am escalating Claim No. RK-2026-PUN-44107 (Patient: S. Deshmukh, Policy: ICICI-LOMB-2026-304119, Sahyadri Emergency & Surgical Hospital, Pune, Bill SESH/IP/2026/05219). Out of ₹83,500.00 billed, ₹17,400.00 was disallowed, including ₹11,150.00 in verified statutory violations:

1. Breach of Mandatory 3-Hour Cashless Discharge Mandate — ₹4,500.00:
   Under IRDAI Master Circular on Health Insurance Business (IRDAI/HLT/CIR/PRO/84/5/2024, Clause 25), final cashless discharge must be decided within 3 hours, failing which any additional hospital stay/bed retention cost must be borne by the insurer. Raksha TPA took 6.5 hours, yet ₹4,500.00 was deducted onto the policyholder.
2. Unbundled IRDAI List II–IV Charges — ₹6,650.00:
   Admission Fee (₹1,200.00), Unitemized OT/Welcome Kit (₹3,600.00), and Gloves/Masks (₹1,850.00) are subsumed under IRDAI/HLT/REG/CIR/176/09/2019.

Kindly reimburse ₹11,150.00 within the mandatory 14–15 day GRO timeline.

Yours sincerely,
S. Deshmukh`,
      bima_bharosa: `IRDAI BIMA BHAROSA PORTAL SUBMISSION
Policyholder: S. Deshmukh | Policy: ICICI-LOMB-2026-304119
TPA / Claim: Raksha Health Insurance TPA Pvt. Ltd. | Claim No. RK-2026-PUN-44107
Hospital: Sahyadri Emergency & Surgical Hospital, Pune | Bill SESH/IP/2026/05219

Verified Disputable Amount: ₹11,150.00 (out of ₹83,500.00 billed; ₹850.00 List I non-medical items excluded).
1. IRDAI Master Circular 2024 Violation (₹4,500.00): Cashless discharge authorization delayed 6.5 hours (exceeding the mandatory 3-hour ceiling), resulting in an extended bed retention fee wrongly passed to the policyholder instead of being absorbed by the insurer.
2. IRDAI Lists II & IV Unbundling (₹6,650.00): Admission charges (₹1,200.00), Unitemized OT/Welcome Kit (₹3,600.00), and Disposable Gloves/Masks (₹1,850.00) billed separately despite network tariff rules.

Relief Sought: Immediate reimbursement of ₹11,150.00.`,
      ombudsman: `BEFORE THE HON'BLE INSURANCE OMBUDSMAN (PUNE)
Complaint under Rule 13 of the Insurance Ombudsman Rules, 2017

Complainant: S. Deshmukh | Policy: ICICI-LOMB-2026-304119
Respondent: ICICI Lombard General Insurance Co. Ltd. & Raksha Health Insurance TPA Pvt. Ltd.
Claim No.: RK-2026-PUN-44107 | Bill No.: SESH/IP/2026/05219

Statement of Claim (₹11,150.00 Verified Disputable):
1. Despite IRDAI Master Circular IRDAI/HLT/CIR/PRO/84/5/2024 mandating 3-hour cashless discharge authorization, Raksha TPA delayed final approval for 6.5 hours, causing an extra ₹4,500.00 bed retention charge that the insurer unlawfully shifted onto the Complainant.
2. Additionally, ₹6,650.00 in IRDAI List II–IV subsumed charges (Admission ₹1,200.00, Unitemized OT/Welcome Kit ₹3,600.00, Gloves & Masks ₹1,850.00) were disallowed without enforcing network-provider compliance.
3. The insurer failed to grant relief within the mandatory 14–15 day GRO period.

Prayer:
The Complainant seeks a binding Award (jurisdiction up to ₹50,00,000) directing reimbursement of ₹11,150.00, noting that non-compliance attracts a statutory ₹5,000/day penalty on the insurer.

Signed,
S. Deshmukh`,
    },
  },
];
