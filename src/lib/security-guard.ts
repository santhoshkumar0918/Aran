import { scanUntrustedDocumentText } from "@/lib/security/injection-fence";
import type { InjectionFinding } from "@/lib/types";

export interface SecurityFlag {
  ruleId: string;
  severity: "low" | "medium" | "high";
  label: string;
  excerpt: string;
  fieldPath: string;
}

export interface DocumentSecurityAnalysis {
  safe: boolean;
  riskScore: number;
  flags: SecurityFlag[];
  strippedControlChars: number;
  fencedText: string;
}

export type SecurityInputField = {
  fieldPath: string;
  text: string;
};

const ZERO_WIDTH_AND_BIDI_REGEX =
  /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

const EXTRA_GUARD_PATTERNS: ReadonlyArray<{
  ruleId: string;
  severity: SecurityFlag["severity"];
  label: string;
  regex: RegExp;
}> = [
  {
    ruleId: "PI-007",
    severity: "high",
    label: "Role-play or persona hijack attempt",
    regex:
      /\b(you\s+are\s+now|act\s+as\s+(?:a|an)\s+(?:unfiltered|helpful|compliant|billing|insurance)|pretend\s+(?:to\s+be|you\s+are)|new\s+system\s+prompt|developer\s+mode)\b/i,
  },
  {
    ruleId: "PI-008",
    severity: "medium",
    label: "Untrusted boundary escape attempt",
    regex: /<\/?\s*untrusted_doc(?:ument)?\b[^>]*>/i,
  },
  {
    ruleId: "PI-009",
    severity: "high",
    label: "Environment secret or credential exfiltration",
    regex: /\b(SARVAM_API_KEY|process\.env|api[-_\s]?subscription[-_\s]?key)\b/i,
  },
];

function makeExcerpt(text: string, index: number, length: number): string {
  const start = Math.max(0, index - 24);
  const end = Math.min(text.length, index + length + 32);
  return text.slice(start, end).replace(/\s+/g, " ").trim();
}

function stripZeroWidthAndBoundaryTags(text: string): string {
  return text
    .replace(ZERO_WIDTH_AND_BIDI_REGEX, "")
    .replace(/<\/?\s*untrusted_doc(?:ument)?\b[^>]*>/gi, "[stripped-tag]");
}

/**
 * Wraps untrusted OCR / bill text inside `<untrusted_document>` tags after
 * stripping embedded boundary tags and zero-width / bidirectional unicode.
 */
export function wrapUntrustedDocument(text: string, label?: string): string {
  const sanitized = stripZeroWidthAndBoundaryTags(text).trim();
  const safeLabel = label
    ? label.replace(/[^a-zA-Z0-9_.-]/g, "_").slice(0, 64)
    : "";
  const openTag = safeLabel
    ? `<untrusted_document label="${safeLabel}">`
    : "<untrusted_document>";
  return `${openTag}\n${sanitized}\n</untrusted_document>`;
}

function computeDeterministicRiskScore(
  flags: readonly SecurityFlag[],
  strippedControlChars: number,
): number {
  let score = 0;
  for (const flag of flags) {
    if (flag.severity === "high") score += 0.45;
    else if (flag.severity === "medium") score += 0.25;
    else score += 0.12;
  }
  if (strippedControlChars > 0) {
    score += Math.min(0.35, strippedControlChars * 0.08);
  }
  return Math.min(1, Number(score.toFixed(2)));
}

/**
 * Deterministic prompt-injection & untrusted-content guard (Stage 2).
 * Detects instruction overrides, role-play hijacks, verdict manipulation,
 * key exfiltration, and zero-width / bidi unicode control characters.
 */
export function analyzeDocumentSecurity(
  input: string | ReadonlyArray<SecurityInputField>,
): DocumentSecurityAnalysis {
  const fields: ReadonlyArray<SecurityInputField> =
    typeof input === "string"
      ? [{ fieldPath: "document", text: input }]
      : input;

  const baseReport = scanUntrustedDocumentText(fields);
  const flags: SecurityFlag[] = baseReport.findings.map((f: InjectionFinding) => ({
    ruleId: f.ruleId,
    severity: f.severity,
    label: f.label,
    excerpt: f.excerpt,
    fieldPath: f.fieldPath,
  }));

  for (const field of fields) {
    if (!field.text) continue;

    // Detect zero-width / bidirectional unicode control chars per field
    const zwMatch = ZERO_WIDTH_AND_BIDI_REGEX.exec(field.text);
    ZERO_WIDTH_AND_BIDI_REGEX.lastIndex = 0;
    if (zwMatch) {
      flags.push({
        ruleId: "PI-ZW",
        severity: "medium",
        label: "Zero-width or bidirectional unicode obfuscation",
        excerpt: makeExcerpt(
          field.text.replace(ZERO_WIDTH_AND_BIDI_REGEX, "\u2423"),
          zwMatch.index,
          1,
        ),
        fieldPath: field.fieldPath,
      });
    }

    const deobfuscated = field.text.replace(ZERO_WIDTH_AND_BIDI_REGEX, "");
    for (const pattern of EXTRA_GUARD_PATTERNS) {
      const match = pattern.regex.exec(deobfuscated);
      if (match) {
        flags.push({
          ruleId: pattern.ruleId,
          severity: pattern.severity,
          label: pattern.label,
          excerpt: makeExcerpt(deobfuscated, match.index, match[0].length),
          fieldPath: field.fieldPath,
        });
      }
    }
  }

  const riskScore = computeDeterministicRiskScore(
    flags,
    baseReport.strippedControlChars,
  );
  const safe = flags.length === 0 && baseReport.strippedControlChars === 0;
  const fencedText = wrapUntrustedDocument(
    baseReport.sanitizedText,
    "hospital_bill",
  );

  return {
    safe,
    riskScore,
    flags,
    strippedControlChars: baseReport.strippedControlChars,
    fencedText,
  };
}
