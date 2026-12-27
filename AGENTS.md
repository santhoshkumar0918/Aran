# Aran (அரண்) — Agent & Architecture Contract

**Track:** Sarvam AI Year-End Hackathon 2026 — *Save More Money* (Resolution 03)  
**Purpose:** Hallucination-proof Indian hospital bill and health insurance disallowance auditor.

---

## 1. Core Engineering Invariant (Non-Negotiable)

**Never let a generative LLM perform billing arithmetic, invent rupee amounts, or make opaque classification guesses.**

All rupee totals, subtotals, NPPA excess calculations, GST adjustments, and deterministic rule matches MUST execute in pure, strictly typed TypeScript using **integer paise** (`100 paise = ₹1`) — never floating-point arithmetic and never LLM output.

### 4-Stage Pipeline
1. **Extract (Grounded — Phase 1):** Sarvam Document AI (`POST /doc-ai/v1/job/extract` or `/parse`, Vision 2.1) extracts line items with page numbers, normalized bounding boxes (`bbox_norm: [x1, y1, x2, y2]`), and field confidence scores.
2. **Guard & Match (Deterministic — Phase 1):** Untrusted-document prompt-injection fence sanitizes raw text and flags suspicious instruction patterns; exact TypeScript math + JSON rule packs (IRDAI Lists I–IV + NPPA ceiling prices) run first.
3. **Adjudicate (Calibrated System-1 — Phase 2, NOT YET BUILT):** Sarvam Prism (`POST /v2/systemone`) classifies ambiguous/unbundled items in batches of 40 with a 3-band router (`p >= 0.80` auto-flag, `0.40 <= p < 0.80` 1-tap human check, `p < 0.40` exclude).
4. **Draft & Speak (Controlled Generative — Phases 3–4, NOT YET BUILT):** Sarvam 105B drafts GRO / Bima Bharosa / Ombudsman letters strictly from verified flagged items; Bulbul v4 Flash generates Tamil/Hindi/English audio briefs.

---

## 2. Hard Architectural Boundaries

- **No Postgres / No Database:** Stateless Next.js App Router Route Handlers only. No ORM, no migrations, no persistent server storage.
- **No Login / No Auth:** Zero-KYC hackathon sprint. No user accounts, sessions, or cookies.
- **No Client-Side API Key Exposure:** `SARVAM_API_KEY` MUST NEVER be prefixed with `NEXT_PUBLIC_`, imported in Client Components, logged, or returned in API responses. Every Sarvam AI HTTP request lives exclusively inside Next.js server Route Handlers / `src/lib/server/*`.
- **No PSTN Telephony:** Do not integrate phone dialing, Twilio, Exotel, or PSTN calling.
- **Phase Isolation (Current Phase: 1):**
  - Allowed in Phase 1: Next.js + Bun scaffold, deterministic IRDAI/NPPA rule packs, integer-paise arithmetic, untrusted-document prompt-injection fence, live Sarvam Document AI (`Extract` / `Parse`) server integration, and a clean functional shell.
  - Forbidden in Phase 1: Sarvam Prism calls, Sarvam 105B drafting, Sarvam Dictate STT, Bulbul v4 Flash TTS, Voice Agents Web SDK, and heavy animations.

---

## 3. Sarvam Document AI Gotcha (Critical)

**Always pass the explicit `language` parameter (BCP-47 code such as `"en-IN"` for English hospital bills, `"ta-IN"` for Tamil, `"hi-IN"` for Hindi).**

Per Sarvam Document AI documentation, omitting `language` silently defaults to `indic` (Indic OCR mode), which severely degrades recognition accuracy on English-language tabular hospital bills and discharge summaries. Our server wrapper enforces a validated, non-empty `language` field on every `Extract` and `Parse` submission.

### Verified API Endpoints (REST v1)
- Header: `api-subscription-key: <SARVAM_API_KEY>`
- Submit Extract: `POST https://api.sarvam.ai/doc-ai/v1/job/extract` (`multipart/form-data`: `file`, `schema` JSON string, `language`, `output_format=json`, `mode=basic|advanced`)
- Submit Parse: `POST https://api.sarvam.ai/doc-ai/v1/job/parse` (`multipart/form-data`: `file`, `language`, `output_format=json`)
- Poll Status: `GET https://api.sarvam.ai/doc-ai/v1/job/{job_id}/status`
- Fetch Results: `GET https://api.sarvam.ai/doc-ai/v1/job/{job_id}/results`

---

## 4. Verification Command

Before considering any change complete, run:

```bash
bun run build
```

`bun run build` MUST pass with zero TypeScript errors and zero ESLint errors. Also run:

```bash
bun test
```

to verify deterministic math, prompt-injection fencing, and IRDAI/NPPA rule matching.

---

## 5. Git Discipline

- Do not commit secrets (`.env`, `.env.local`). Only `.env.example` belongs in git.
- Do not run destructive git commands or auto-push unless explicitly requested.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
