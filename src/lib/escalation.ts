import rbiDarkPatternsPack from "@/data/rbi-dark-patterns.json";

export type EscalationPack = "irdai" | "rbi_preview";

export const OMBUDSMAN_AWARD_LIMIT_INR = 5_000_000; // ₹50,00,000

export interface EscalationStage {
  dayOffset: number;
  dateIso: string;
  formattedDate: string;
  title: string;
  authority: string;
  summary: string;
  statutoryNote: string;
  isCompleted?: boolean;
}

export interface EscalationTimeline {
  pack: EscalationPack;
  filedDateIso: string;
  filedDateFormatted: string;
  disputedAmountInr: number;
  ombudsmanEligible: boolean;
  ombudsmanLimitInr: number;
  firstResortWarning?: string;
  stages: EscalationStage[];
}

const MONTH_ABBR = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

interface UtcDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

function parseUtcDateParts(dateInput: string | Date): UtcDateParts {
  if (dateInput instanceof Date) {
    if (Number.isNaN(dateInput.getTime())) {
      throw new RangeError("Invalid Date provided to escalation calendar.");
    }
    return {
      year: dateInput.getUTCFullYear(),
      month: dateInput.getUTCMonth() + 1,
      day: dateInput.getUTCDate(),
    };
  }

  const trimmed = dateInput.trim();
  const isoPrefix = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/.exec(trimmed);
  if (isoPrefix) {
    const year = Number(isoPrefix[1]);
    const month = Number(isoPrefix[2]);
    const day = Number(isoPrefix[3]);
    const check = new Date(Date.UTC(year, month - 1, day));
    if (
      check.getUTCFullYear() === year &&
      check.getUTCMonth() + 1 === month &&
      check.getUTCDate() === day
    ) {
      return { year, month, day };
    }
    throw new RangeError(`Invalid calendar date: "${dateInput}".`);
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new RangeError(`Unparseable date input: "${dateInput}".`);
  }
  return {
    year: parsed.getUTCFullYear(),
    month: parsed.getUTCMonth() + 1,
    day: parsed.getUTCDate(),
  };
}

function toIsoDate(parts: UtcDateParts): string {
  const y = String(parts.year).padStart(4, "0");
  const m = String(parts.month).padStart(2, "0");
  const d = String(parts.day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysToParts(parts: UtcDateParts, dayOffset: number): UtcDateParts {
  const dt = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day + Math.trunc(dayOffset)),
  );
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  };
}

function formatParts(parts: UtcDateParts): string {
  const dd = String(parts.day).padStart(2, "0");
  const mmm = MONTH_ABBR[parts.month - 1] ?? "Jan";
  return `${dd} ${mmm} ${parts.year}`;
}

/**
 * Formats an ISO date string or Date into deterministic UTC `"DD MMM YYYY"`
 * (e.g., `"26 Dec 2026"`).
 */
export function formatCalendarDate(dateInput: string | Date): string {
  return formatParts(parseUtcDateParts(dateInput));
}

/**
 * Insurance Ombudsman pecuniary jurisdiction covers disputes up to ₹50,00,000
 * (₹50 lakh) with a positive disputed amount.
 */
export function isEligibleForOmbudsman(disputedAmountInr: number): boolean {
  return (
    Number.isFinite(disputedAmountInr) &&
    disputedAmountInr > 0 &&
    disputedAmountInr <= OMBUDSMAN_AWARD_LIMIT_INR
  );
}

/**
 * Builds the deterministic statutory escalation timeline for either the IRDAI
 * health-insurance ladder (Day 0 -> Day 15 -> Day 30) or the RBI Dark-Pattern
 * preview ladder (Day 0 Bank First-Resort -> Day 30 ORBIO).
 */
export function buildEscalationTimeline(
  filedDateIso: string,
  pack: EscalationPack,
  disputedAmountInr: number,
): EscalationTimeline {
  const baseParts = parseUtcDateParts(filedDateIso);
  const normalizedBaseIso = toIsoDate(baseParts);
  const filedDateFormatted = formatParts(baseParts);
  const ombudsmanEligible = isEligibleForOmbudsman(disputedAmountInr);

  if (pack === "rbi_preview") {
    const day0Parts = addDaysToParts(baseParts, 0);
    const day30Parts = addDaysToParts(baseParts, 30);

    return {
      pack,
      filedDateIso: normalizedBaseIso,
      filedDateFormatted,
      disputedAmountInr,
      ombudsmanEligible,
      ombudsmanLimitInr: OMBUDSMAN_AWARD_LIMIT_INR,
      firstResortWarning: rbiDarkPatternsPack.firstResortWarning,
      stages: [
        {
          dayOffset: 0,
          dateIso: toIsoDate(day0Parts),
          formattedDate: formatParts(day0Parts),
          title: "Bank / Card Issuer Nodal Officer (First-Resort Complaint)",
          authority: "Bank / Card Issuer Grievance Redressal & Nodal Officer",
          summary:
            "File a written complaint citing the Jan 1, 2027 RBI Dark-Pattern & Fee Transparency rules and save the dated acknowledgement ID.",
          statutoryNote:
            "Mandatory 30-day first-resort window under RB-IOS 2021. Skipping this step accounts for 31.88% of ORBIO intake rejections.",
          isCompleted: false,
        },
        {
          dayOffset: 30,
          dateIso: toIsoDate(day30Parts),
          formattedDate: formatParts(day30Parts),
          title: "RBI Integrated Ombudsman (ORBIO · CMS Portal)",
          authority: "Reserve Bank — Integrated Ombudsman (ORBIO)",
          summary: ombudsmanEligible
            ? "Mandatory 30-day bank window expires. Escalate at ₹0 cost on cms.rbi.org.in with your Day-0 Nodal Officer reference."
            : "Disputed amount exceeds ₹50,00,000 pecuniary limit; check RB-IOS compensation ceiling or Consumer Commission filing.",
          statutoryNote:
            "₹0 official RBI escalation route. Attach your Day-0 bank complaint reference and rejection/non-reply proof.",
          isCompleted: false,
        },
      ],
    };
  }

  const day0Parts = addDaysToParts(baseParts, 0);
  const day15Parts = addDaysToParts(baseParts, 15);
  const day30Parts = addDaysToParts(baseParts, 30);

  return {
    pack,
    filedDateIso: normalizedBaseIso,
    filedDateFormatted,
    disputedAmountInr,
    ombudsmanEligible,
    ombudsmanLimitInr: OMBUDSMAN_AWARD_LIMIT_INR,
    stages: [
      {
        dayOffset: 0,
        dateIso: toIsoDate(day0Parts),
        formattedDate: formatParts(day0Parts),
        title: "Hospital Billing Desk / Insurer GRO Written Complaint",
        authority: "Hospital Billing Desk & Insurer Grievance Redressal Officer (GRO)",
        summary:
          "Serve the itemized statutory objection citing IRDAI Annexure I (Lists II–IV) and NPPA ceiling orders; demand a written receipt or GRO ticket ID.",
        statutoryNote:
          "Mandatory 14–15 day insurer GRO resolution clock begins on receipt of the written complaint.",
        isCompleted: false,
      },
      {
        dayOffset: 15,
        dateIso: toIsoDate(day15Parts),
        formattedDate: formatParts(day15Parts),
        title: "IRDAI Bima Bharosa Portal Escalation",
        authority: "IRDAI Bima Bharosa (IGMS)",
        summary:
          "Mandatory 14–15 day GRO clock expires. Escalate free on bimabharosa.irdai.gov.in attaching your GRO reference and verified line-item ledger.",
        statutoryNote:
          "₹0 official regulator portal; compels a reasoned insurer settlement or formal final reply.",
        isCompleted: false,
      },
      {
        dayOffset: 30,
        dateIso: toIsoDate(day30Parts),
        formattedDate: formatParts(day30Parts),
        title: "Insurance Ombudsman Binding Award",
        authority: "Office of the Insurance Ombudsman",
        summary: ombudsmanEligible
          ? "Escalate unresolved or partially settled claims for a binding award up to ₹50,00,000 at ₹0 fee (no advocate needed)."
          : "Disputed amount exceeds ₹50,00,000 Ombudsman pecuniary cap; escalate via Consumer Commission (SCDRC/NCDRC) or Civil Court.",
        statutoryNote:
          "Insurance Ombudsman Rules, 2017: binding awards up to ₹50,00,000; ₹5,000/day penalty on health insurers ignoring or delaying awards.",
        isCompleted: false,
      },
    ],
  };
}
