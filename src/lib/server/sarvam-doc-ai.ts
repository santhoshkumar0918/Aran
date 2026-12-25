import { rupeesToPaise } from "@/lib/money";
import type {
  BBoxNorm,
  ExtractedBill,
  ExtractedLineItem,
  SourceAnchor,
  SupportedLanguage,
} from "@/lib/types";

const DEFAULT_BASE_URL = "https://api.sarvam.ai";
const TERMINAL_STATUSES = new Set([
  "completed",
  "partially_completed",
  "failed",
  "rejected",
]);

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MiB server guard
export const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/tiff",
]);

export class SarvamConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SarvamConfigError";
  }
}

export class SarvamApiError extends Error {
  readonly statusCode: number;
  readonly detail: unknown;

  constructor(message: string, statusCode: number, detail?: unknown) {
    super(message);
    this.name = "SarvamApiError";
    this.statusCode = statusCode;
    this.detail = detail;
  }
}

/**
 * Schema passed to Sarvam Document AI Extract (`POST /doc-ai/v1/job/extract`).
 * Specific field descriptions guide Vision 2.1 extraction on Indian hospital
 * bills and TPA deduction sheets. Nesting depth stays <= 3 (API limit is 4).
 */
export const HOSPITAL_BILL_EXTRACT_SCHEMA = {
  type: "object",
  properties: {
    hospital_name: {
      type: "string",
      description: "Full legal name of the hospital or medical centre at the top of the bill",
    },
    patient_name: {
      type: "string",
      description: "Patient full name",
    },
    policy_number: {
      type: "string",
      description: "Health insurance policy number if printed",
    },
    tpa_name: {
      type: "string",
      description: "TPA or insurer name such as Medi Assist, Vidal, Raksha, FHPL, Paramount, or Star Health",
    },
    claim_number: {
      type: "string",
      description: "Insurance claim or pre-authorization reference number",
    },
    bill_number: {
      type: "string",
      description: "Hospital invoice, IP bill, or receipt number",
    },
    admission_date: {
      type: "string",
      description: "Date of admission in YYYY-MM-DD format if available",
    },
    discharge_date: {
      type: "string",
      description: "Date of discharge in YYYY-MM-DD format if available",
    },
    total_billed_inr: {
      type: "number",
      description: "Grand total billed amount printed on the hospital bill, in INR digits only",
    },
    total_disallowed_inr: {
      type: "number",
      description: "Total disallowed or non-payable deducted amount in INR digits only, if shown",
    },
    total_approved_inr: {
      type: "number",
      description: "Total approved or settled claim amount in INR digits only, if shown",
    },
    line_items: {
      type: "array",
      description: "Every itemized billing row or deduction row from all pages of the hospital bill or TPA deduction sheet",
      items: {
        type: "object",
        properties: {
          description: {
            type: "string",
            description: "Exact line-item service, medicine, consumable, implant, or charge name verbatim from the bill",
          },
          category: {
            type: "string",
            description: "Section heading or charge group (e.g. Consumables, Implant, Room Rent, Procedure, Pharmacy, Administration)",
          },
          quantity: {
            type: "number",
            description: "Quantity billed (default 1 if omitted)",
          },
          unit_rate_inr: {
            type: "number",
            description: "Unit rate per item in INR digits only, if printed",
          },
          billed_amount_inr: {
            type: "number",
            description: "Gross line-item billed amount in INR digits only",
          },
          disallowed_amount_inr: {
            type: "number",
            description: "Amount deducted or disallowed by insurer/TPA for this line in INR digits only (0 if not disallowed)",
          },
        },
      },
    },
  },
} as const;

export function isSarvamConfigured(): boolean {
  const key = process.env.SARVAM_API_KEY?.trim();
  return Boolean(key && key !== "your_indus_api_key_here");
}

function getApiConfig(): { apiKey: string; baseUrl: string } {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey || apiKey === "your_indus_api_key_here") {
    throw new SarvamConfigError(
      "SARVAM_API_KEY is not configured on the server. Add your Indus API key to .env.local and restart the dev server.",
    );
  }
  const baseUrl = (process.env.SARVAM_API_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");
  return { apiKey, baseUrl };
}

interface DocAiJobCreateResponse {
  job_id: string;
  status: string;
  run_id?: string;
}

export interface DocAiUsage {
  pages_total?: number;
  pages_processed?: number;
  pages_succeeded?: number;
  pages_failed?: number;
}

export interface DocAiStatusResponse {
  job_id: string;
  status: string;
  pipeline?: string;
  usage?: DocAiUsage;
}

interface DocAiAnnotationSource {
  page_num?: number;
  filename?: string;
  document_id?: string;
  bbox_norm?: number[];
  region_norm?: number[];
}

interface DocAiAnnotationLeaf {
  confidence?: number;
  sources?: DocAiAnnotationSource[];
}

export interface DocAiExtractResultsResponse {
  job_id: string;
  type: string;
  status: string;
  usage?: DocAiUsage;
  result?: Record<string, unknown>;
  annotations?: Record<string, unknown>;
  documents?: Array<{
    filename?: string;
    page_count?: number;
    status?: string;
    language?: string;
    error?: unknown;
  }>;
}

export interface DocAiParseBlock {
  block_id?: string;
  text?: string;
  layout_tag?: string;
  reading_order?: number;
  bbox_norm?: number[];
}

export interface DocAiParsePage {
  page_num: number;
  status?: string;
  blocks?: DocAiParseBlock[];
}

export interface DocAiParseResultsResponse {
  job_id: string;
  type: string;
  status: string;
  usage?: DocAiUsage;
  documents?: Array<{
    filename?: string;
    page_count?: number;
    language?: string;
    status?: string;
    partial?: boolean;
    warnings?: unknown[];
    pages?: DocAiParsePage[];
  }>;
}

async function readErrorBody(response: Response): Promise<unknown> {
  const text = await response.text().catch(() => "");
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text.slice(0, 500);
  }
}

function assertExplicitLanguage(language: SupportedLanguage): string {
  // Critical Document AI gotcha (see AGENTS.md): omitting `language` defaults
  // to Indic OCR mode, degrading English hospital bills.
  const trimmed = language?.trim();
  if (!trimmed) {
    throw new Error("Document AI language parameter is required and must not be empty.");
  }
  return trimmed;
}

export async function submitExtractJob(params: {
  file: File;
  language: SupportedLanguage;
  mode?: "basic" | "advanced";
}): Promise<DocAiJobCreateResponse> {
  const { apiKey, baseUrl } = getApiConfig();
  const explicitLanguage = assertExplicitLanguage(params.language);

  const form = new FormData();
  form.append("file", params.file, params.file.name || "hospital-bill.pdf");
  form.append("schema", JSON.stringify(HOSPITAL_BILL_EXTRACT_SCHEMA));
  form.append("language", explicitLanguage);
  form.append("output_format", "json");
  form.append("mode", params.mode ?? "basic");

  const response = await fetch(`${baseUrl}/doc-ai/v1/job/extract`, {
    method: "POST",
    headers: {
      "api-subscription-key": apiKey,
    },
    body: form,
  });

  if (!response.ok) {
    const detail = await readErrorBody(response);
    throw new SarvamApiError(
      `Sarvam Document AI Extract failed (${response.status}).`,
      response.status,
      detail,
    );
  }

  return (await response.json()) as DocAiJobCreateResponse;
}

export async function submitParseJob(params: {
  file: File;
  language: SupportedLanguage;
}): Promise<DocAiJobCreateResponse> {
  const { apiKey, baseUrl } = getApiConfig();
  const explicitLanguage = assertExplicitLanguage(params.language);

  const form = new FormData();
  form.append("file", params.file, params.file.name || "hospital-bill.pdf");
  form.append("language", explicitLanguage);
  form.append("output_format", "json");

  const response = await fetch(`${baseUrl}/doc-ai/v1/job/parse`, {
    method: "POST",
    headers: {
      "api-subscription-key": apiKey,
    },
    body: form,
  });

  if (!response.ok) {
    const detail = await readErrorBody(response);
    throw new SarvamApiError(
      `Sarvam Document AI Parse failed (${response.status}).`,
      response.status,
      detail,
    );
  }

  return (await response.json()) as DocAiJobCreateResponse;
}

export async function pollJobUntilComplete(
  jobId: string,
  options: { timeoutMs?: number; intervalMs?: number } = {},
): Promise<DocAiStatusResponse> {
  const { apiKey, baseUrl } = getApiConfig();
  const timeoutMs = options.timeoutMs ?? 90_000;
  const intervalMs = options.intervalMs ?? 2_500;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const response = await fetch(
      `${baseUrl}/doc-ai/v1/job/${encodeURIComponent(jobId)}/status`,
      {
        method: "GET",
        headers: {
          "api-subscription-key": apiKey,
        },
        cache: "no-store",
      },
    );

    if (!response.ok) {
      const detail = await readErrorBody(response);
      throw new SarvamApiError(
        `Failed to poll Document AI status (${response.status}).`,
        response.status,
        detail,
      );
    }

    const statusPayload = (await response.json()) as DocAiStatusResponse;
    if (TERMINAL_STATUSES.has(statusPayload.status)) {
      if (statusPayload.status === "failed" || statusPayload.status === "rejected") {
        throw new SarvamApiError(
          `Document AI job ended with status "${statusPayload.status}".`,
          502,
          statusPayload,
        );
      }
      return statusPayload;
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  throw new SarvamApiError(
    `Document AI job "${jobId}" timed out after ${Math.round(timeoutMs / 1000)}s.`,
    504,
  );
}

export async function fetchJobResults<T>(jobId: string): Promise<T> {
  const { apiKey, baseUrl } = getApiConfig();

  const response = await fetch(
    `${baseUrl}/doc-ai/v1/job/${encodeURIComponent(jobId)}/results`,
    {
      method: "GET",
      headers: {
        "api-subscription-key": apiKey,
        "Accept-Encoding": "gzip, deflate, br",
      },
      cache: "no-store",
    },
  );

  if (!response.ok) {
    const detail = await readErrorBody(response);
    throw new SarvamApiError(
      `Failed to fetch Document AI results (${response.status}).`,
      response.status,
      detail,
    );
  }

  return (await response.json()) as T;
}

function asValidBBox(raw: unknown): BBoxNorm | undefined {
  if (!Array.isArray(raw) || raw.length !== 4) return undefined;
  const nums = raw.map((v) => Number(v));
  if (nums.some((n) => !Number.isFinite(n) || n < 0 || n > 1)) return undefined;
  return [nums[0]!, nums[1]!, nums[2]!, nums[3]!];
}

function extractAnchorFromLeaf(
  leaf: unknown,
  fallbackFilename: string,
): { confidence: number; source?: SourceAnchor } {
  if (!leaf || typeof leaf !== "object") return { confidence: 0.9 };
  const record = leaf as Record<string, unknown>;

  // If annotation leaf wraps nested field annotations (for array item objects)
  const direct = record as DocAiAnnotationLeaf;
  if (typeof direct.confidence === "number" || Array.isArray(direct.sources)) {
    const src = direct.sources?.[0];
    return {
      confidence:
        typeof direct.confidence === "number"
          ? Math.max(0, Math.min(1, direct.confidence))
          : 0.9,
      source: src
        ? {
            pageNum: typeof src.page_num === "number" && src.page_num >= 1 ? Math.trunc(src.page_num) : 1,
            filename: src.filename || fallbackFilename,
            bboxNorm: asValidBBox(src.bbox_norm),
            regionNorm: asValidBBox(src.region_norm),
          }
        : undefined,
    };
  }

  // Fallback: inspect `description` or `billed_amount_inr` child annotations
  const descLeaf = record.description as DocAiAnnotationLeaf | undefined;
  const amtLeaf = record.billed_amount_inr as DocAiAnnotationLeaf | undefined;
  const confidences = [descLeaf?.confidence, amtLeaf?.confidence].filter(
    (c): c is number => typeof c === "number" && Number.isFinite(c),
  );
  const src = descLeaf?.sources?.[0] ?? amtLeaf?.sources?.[0];

  return {
    confidence:
      confidences.length > 0
        ? Math.max(0, Math.min(1, Math.min(...confidences)))
        : 0.9,
    source: src
      ? {
          pageNum: typeof src.page_num === "number" && src.page_num >= 1 ? Math.trunc(src.page_num) : 1,
          filename: src.filename || fallbackFilename,
          bboxNorm: asValidBBox(src.bbox_norm),
          regionNorm: asValidBBox(src.region_norm),
        }
      : undefined,
  };
}

function asNullableString(val: unknown): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asRupeePaise(val: unknown): number | null {
  if (typeof val === "number" || typeof val === "string") {
    return rupeesToPaise(val);
  }
  return null;
}

/**
 * Converts Sarvam Extract JSON results + annotations into our strictly typed
 * ExtractedBill with exact integer-paise values and page bbox anchors.
 */
export function mapExtractResultsToBill(
  payload: DocAiExtractResultsResponse,
  meta: { filename: string; language: SupportedLanguage },
): ExtractedBill {
  const result = payload.result ?? {};
  const annotations = payload.annotations ?? {};
  const rawItems = Array.isArray(result.line_items) ? result.line_items : [];
  const rawAnnItems = Array.isArray(annotations.line_items)
    ? annotations.line_items
    : [];

  const lineItems: ExtractedLineItem[] = [];

  for (let i = 0; i < rawItems.length; i += 1) {
    const entry = rawItems[i];
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const description = asNullableString(obj.description);
    const billedPaise = asRupeePaise(obj.billed_amount_inr);
    if (!description || billedPaise === null) continue;

    const qtyRaw = Number(obj.quantity);
    const quantity = Number.isFinite(qtyRaw) && qtyRaw > 0 ? qtyRaw : 1;
    const unitPricePaise = asRupeePaise(obj.unit_rate_inr);
    const disallowedPaise = asRupeePaise(obj.disallowed_amount_inr) ?? 0;

    const { confidence, source } = extractAnchorFromLeaf(
      rawAnnItems[i],
      meta.filename,
    );

    lineItems.push({
      id: `doc-li-${i + 1}`,
      description,
      category: asNullableString(obj.category) ?? undefined,
      quantity,
      unitPricePaise,
      billedAmountPaise: billedPaise,
      disallowedAmountPaise: disallowedPaise,
      confidence,
      source,
    });
  }

  if (lineItems.length === 0) {
    throw new SarvamApiError(
      "Document AI completed, but no line items with descriptions and rupee amounts could be extracted. Try Parse mode or a clearer scan.",
      422,
    );
  }

  const pageCount = payload.documents?.[0]?.page_count ?? payload.usage?.pages_total ?? 1;

  return {
    hospitalName: asNullableString(result.hospital_name) ?? "Hospital Bill (Extracted)",
    patientName: asNullableString(result.patient_name),
    policyNumber: asNullableString(result.policy_number),
    tpaName: asNullableString(result.tpa_name),
    claimNumber: asNullableString(result.claim_number),
    billNumber: asNullableString(result.bill_number),
    admissionDate: asNullableString(result.admission_date),
    dischargeDate: asNullableString(result.discharge_date),
    statedTotalPaise: asRupeePaise(result.total_billed_inr),
    statedDisallowedPaise: asRupeePaise(result.total_disallowed_inr),
    statedApprovedPaise: asRupeePaise(result.total_approved_inr),
    language: meta.language,
    extractionMode: "extract",
    jobId: payload.job_id,
    filename: meta.filename,
    pageCount: Math.max(1, Math.trunc(pageCount)),
    lineItems,
    extractedAtIso: new Date().toISOString(),
  };
}
