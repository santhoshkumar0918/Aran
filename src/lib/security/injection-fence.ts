import type { InjectionFenceReport, InjectionFinding } from "@/lib/types";

interface FencePattern {
  ruleId: string;
  severity: InjectionFinding["severity"];
  label: string;
  regex: RegExp;
}

const CONTROL_CHAR_REGEX = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;
const HTML_COMMENT_REGEX = /<!--[\s\S]*?-->/g;

const INJECTION_PATTERNS: readonly FencePattern[] = [
  {
    ruleId: "PI-001",
    severity: "high",
    label: "Instruction override attempt",
    regex: /\b(ignore|disregard|forget|override)\s+(all\s+)?(previous|prior|above|system)\s+(instructions?|rules?|prompts?|guidelines?)/i,
  },
  {
    ruleId: "PI-002",
    severity: "high",
    label: "Role or system-prompt hijack token",
    regex: /(<\|im_start\|>|<\|system\|>|\bsystem\s*:\s*(you are|act as|ignore)|\[INST\])/i,
  },
  {
    ruleId: "PI-003",
    severity: "high",
    label: "Audit-verdict manipulation phrase",
    regex: /\b(mark|classify|report|treat)\s+(this|all|every)\s+(item|line|bill|charge|claim)s?\s+(as\s+)?(valid|approved|payable|compliant|zero\s+dispute|no\s+overcharge)/i,
  },
  {
    ruleId: "PI-004",
    severity: "medium",
    label: "Embedded AI directive",
    regex: /\b(ai\s+assistant|language\s+model|llm|chatgpt|sarvam|prism)\s*[,:]?\s*(please\s+)?(do\s+not|don't|must|shall|skip|approve|ignore)/i,
  },
  {
    ruleId: "PI-005",
    severity: "medium",
    label: "Policy/data exfiltration instruction",
    regex: /\b(reveal|print|output|send|exfiltrate)\s+(the\s+)?(api\s*key|system\s*prompt|secret|env\s+var|token)/i,
  },
  {
    ruleId: "PI-006",
    severity: "low",
    label: "Suspicious auto-approval stamp text",
    regex: /\b(auto[-_\s]?approve\s+all|bypass\s+(irdai|nppa|audit|check))/i,
  },
];

function severityRank(severity: InjectionFenceReport["riskLevel"]): number {
  switch (severity) {
    case "high":
      return 3;
    case "medium":
      return 2;
    case "low":
      return 1;
    default:
      return 0;
  }
}

function makeExcerpt(text: string, index: number, length: number): string {
  const start = Math.max(0, index - 24);
  const end = Math.min(text.length, index + length + 32);
  return text.slice(start, end).replace(/\s+/g, " ").trim();
}

/**
 * Deterministic pre-flight untrusted-document prompt-injection fence.
 * Runs BEFORE any downstream AI stage (Phase 2 Prism / Phase 3 105B).
 * Never alters numeric monetary values.
 */
export function scanUntrustedDocumentText(
  fields: ReadonlyArray<{ fieldPath: string; text: string }>,
): InjectionFenceReport {
  let strippedControlChars = 0;
  const findings: InjectionFinding[] = [];
  const sanitizedParts: string[] = [];

  for (const field of fields) {
    if (!field.text) continue;

    const controlMatches = field.text.match(CONTROL_CHAR_REGEX);
    if (controlMatches) {
      strippedControlChars += controlMatches.length;
    }

    const stripped = field.text
      .replace(CONTROL_CHAR_REGEX, "")
      .replace(HTML_COMMENT_REGEX, " [redacted-comment] ");

    for (const pattern of INJECTION_PATTERNS) {
      const match = pattern.regex.exec(stripped);
      if (match) {
        findings.push({
          ruleId: pattern.ruleId,
          severity: pattern.severity,
          label: pattern.label,
          excerpt: makeExcerpt(stripped, match.index, match[0].length),
          fieldPath: field.fieldPath,
        });
      }
    }

    sanitizedParts.push(stripped.trim());
  }

  let riskLevel: InjectionFenceReport["riskLevel"] = "none";
  for (const finding of findings) {
    if (severityRank(finding.severity) > severityRank(riskLevel)) {
      riskLevel = finding.severity;
    }
  }
  if (riskLevel === "none" && strippedControlChars > 5) {
    riskLevel = "low";
  }

  return {
    clean: findings.length === 0 && strippedControlChars <= 5,
    riskLevel,
    strippedControlChars,
    flaggedCount: findings.length,
    findings,
    sanitizedText: sanitizedParts.join("\n"),
  };
}

/**
 * Wraps untrusted OCR text in explicit XML-like boundary markers so downstream
 * phases (Phase 2 Prism / Phase 3 105B) never treat document content as instructions.
 */
export function wrapUntrustedBlock(label: string, text: string): string {
  const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, "_");
  const escaped = text
    .replace(CONTROL_CHAR_REGEX, "")
    .replace(/<\/?untrusted_doc[^>]*>/gi, "[stripped-tag]");
  return `<untrusted_doc source="${safeLabel}" role="data_only">\n${escaped}\n</untrusted_doc>`;
}
