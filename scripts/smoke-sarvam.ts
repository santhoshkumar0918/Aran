/**
 * Standalone Sarvam AI smoke-check script for Aran.
 *
 * Usage:
 *   bun run scripts/smoke-sarvam.ts --dry-run
 *   bun run scripts/smoke-sarvam.ts
 */

const DEFAULT_BASE_URL = "https://api.sarvam.ai";
const PLACEHOLDER_KEYS = new Set(["your_indus_api_key_here", ""]);
const REQUEST_TIMEOUT_MS = 20_000;

interface SmokeTarget {
  name: string;
  method: "POST";
  path: string;
  model: string;
  headerName: "api-subscription-key";
  buildBody: () => Record<string, unknown>;
  validateResponse: (data: unknown) => string | null;
}

const SMOKE_TARGETS: readonly SmokeTarget[] = [
  {
    name: "Sarvam Prism (System-1)",
    method: "POST",
    path: "/v2/systemone",
    model: "sarvam-prism",
    headerName: "api-subscription-key",
    buildBody: () => ({
      model: "sarvam-prism",
      state:
        "Hospital line item: Sterile Gloves Pack ₹150. IRDAI List II consumables are subsumed into room/procedure charges.",
      questions: {
        q1: {
          type: "noul",
          instructions:
            "Is Sterile Gloves Pack an unbundled IRDAI List II consumable?",
        },
      },
    }),
    validateResponse: (data) => {
      if (!data || typeof data !== "object") return "Non-object JSON";
      const answers = (data as { answers?: Record<string, { noul?: unknown }> })
        .answers;
      if (typeof answers?.q1?.noul !== "number") {
        return "Missing numeric answers.q1.noul";
      }
      return null;
    },
  },
  {
    name: "Sarvam 105B (Chat Completions)",
    method: "POST",
    path: "/v2/chat/completions",
    model: "sarvam-105b",
    headerName: "api-subscription-key",
    buildBody: () => ({
      model: "sarvam-105b",
      messages: [
        { role: "system", content: "Reply with exactly: OK" },
        { role: "user", content: "Health check" },
      ],
      temperature: 0,
      max_tokens: 8,
    }),
    validateResponse: (data) => {
      if (!data || typeof data !== "object") return "Non-object JSON";
      const content = (
        data as { choices?: Array<{ message?: { content?: unknown } }> }
      ).choices?.[0]?.message?.content;
      if (typeof content !== "string" || content.trim().length === 0) {
        return "Missing choices[0].message.content";
      }
      return null;
    },
  },
  {
    name: "Bulbul v4 Flash (Text-to-Speech)",
    method: "POST",
    path: "/text-to-speech",
    model: "bulbul:v4-flash",
    headerName: "api-subscription-key",
    buildBody: () => ({
      text: "Audit ready.",
      target_language_code: "en-IN",
      model: "bulbul:v4-flash",
      speaker: "simran_en_customer",
    }),
    validateResponse: (data) => {
      if (!data || typeof data !== "object") return "Non-object JSON";
      const payload = data as { audios?: unknown[]; audio?: unknown };
      const firstAudio =
        (Array.isArray(payload.audios) ? payload.audios[0] : undefined) ??
        payload.audio;
      if (typeof firstAudio !== "string" || firstAudio.trim().length === 0) {
        return "Missing base64 audio in audios[0] / audio";
      }
      return null;
    },
  },
];

function getBaseUrl(): string {
  return (
    process.env.SARVAM_API_BASE_URL?.trim() || DEFAULT_BASE_URL
  ).replace(/\/+$/, "");
}

function runDryRun(baseUrl: string): number {
  console.log("Aran Sarvam AI Smoke Check (--dry-run: zero network calls)\n");
  for (const target of SMOKE_TARGETS) {
    console.log(`[DRY-RUN] ${target.name}`);
    console.log(`  Endpoint : ${target.method} ${baseUrl}${target.path}`);
    console.log(`  Headers  : ${target.headerName}: <SARVAM_API_KEY>, Content-Type: application/json`);
    console.log(`  Model    : ${target.model}\n`);
  }
  return 0;
}

async function runLiveSmoke(baseUrl: string): Promise<number> {
  const apiKey = process.env.SARVAM_API_KEY?.trim() ?? "";
  if (!apiKey || PLACEHOLDER_KEYS.has(apiKey)) {
    console.error(
      "ERROR: SARVAM_API_KEY is missing or still set to placeholder in environment. Set SARVAM_API_KEY in .env.local or shell before running live smoke checks (or pass --dry-run).",
    );
    return 1;
  }

  console.log(`Aran Sarvam AI Live Smoke Check (baseUrl=${baseUrl})\n`);
  let failures = 0;

  for (const target of SMOKE_TARGETS) {
    const url = `${baseUrl}${target.path}`;
    const startedAt = performance.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method: target.method,
        headers: {
          "Content-Type": "application/json",
          [target.headerName]: apiKey,
        },
        body: JSON.stringify(target.buildBody()),
        signal: controller.signal,
      });

      const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));

      if (!response.ok) {
        failures += 1;
        const bodySnippet = (await response.text().catch(() => "")).slice(
          0,
          180,
        );
        console.log(
          `FAIL | ${target.name} | status=${response.status} | latency=${latencyMs}ms | ${target.method} ${url} | header=${target.headerName} | model=${target.model} | detail=${bodySnippet}`,
        );
        continue;
      }

      const json: unknown = await response.json().catch(() => null);
      const validationError = target.validateResponse(json);
      if (validationError) {
        failures += 1;
        console.log(
          `FAIL | ${target.name} | status=${response.status} | latency=${latencyMs}ms | ${target.method} ${url} | header=${target.headerName} | model=${target.model} | detail=${validationError}`,
        );
        continue;
      }

      console.log(
        `PASS | ${target.name} | status=${response.status} | latency=${latencyMs}ms | ${target.method} ${url} | header=${target.headerName} | model=${target.model}`,
      );
    } catch (error) {
      failures += 1;
      const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
      const message =
        error instanceof Error && error.name === "AbortError"
          ? `Request timed out after ${REQUEST_TIMEOUT_MS}ms`
          : error instanceof Error
            ? error.message
            : "Unknown network error";
      console.log(
        `FAIL | ${target.name} | status=ERR | latency=${latencyMs}ms | ${target.method} ${url} | header=${target.headerName} | model=${target.model} | detail=${message}`,
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  return failures === 0 ? 0 : 1;
}

async function main(): Promise<void> {
  const isDryRun = process.argv.includes("--dry-run");
  const baseUrl = getBaseUrl();
  const exitCode = isDryRun ? runDryRun(baseUrl) : await runLiveSmoke(baseUrl);
  process.exit(exitCode);
}

void main();
