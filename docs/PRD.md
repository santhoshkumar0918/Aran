# Aran (அரண்) — Product Requirements Document

> **Note:** This snapshot reflects the PRD provided at Phase 1 kickoff. Section 4 ("Visual & UX Direction") was truncated at `30` in the prompt, so the 30% and 10% palette tokens in `src/app/globals.css` are provisional clinical-ledger defaults pending the remainder of the PRD.

**Track:** Sarvam AI Year-End Hackathon 2026 — *Save More Money* (Resolution 03)  
**Deadline:** Dec 30, 2026, 12:00 AM IST (Final full build day: Dec 29)  
**One-Liner:** A hallucination-proof Indian hospital bill and health insurance disallowance auditor that turns dense multi-page bills and TPA deduction sheets into verified line-by-line audits, plain-language audio briefs, and ₹0 statutory dispute packets.

## 1. The Verified Problem
In FY24–25 (IRDAI Annual Report), Indian insurers settled 87.50% of health claims by count, yet paid only **71.14% by rupee value**—withholding **₹29,933 crore** (₹18,521 crore disallowed via line-item cuts + ₹11,412 crore repudiated).
- Hospitals routinely unbundle **IRDAI List II–IV non-medical consumables** (items legally subsumed into room rent, procedure, or treatment charges) as separate lines; insurers deduct them and families absorb the surprise discharge bill.
- Commercial claim-recovery platforms charge **20% + 18% GST (23.6%)** success fees.
- India's statutory escalation ladder is **100% free**: Written GRO complaint (14–15 day clock) → IRDAI Bima Bharosa → Insurance Ombudsman (binding awards up to ₹50 lakh; ₹5,000/day penalty on health insurers who ignore awards).

## 2. Core Engineering Invariant
**Never let a generative LLM perform billing arithmetic, invent rupee amounts, or make opaque classification guesses.**
1. **Extract (Grounded):** Document AI (`Extract` / `Parse`) pulls line items with page bounding boxes and confidence scores.
2. **Guard & Match (Deterministic):** Exact TypeScript math + JSON rule packs (IRDAI Lists I–IV + NPPA ceiling prices) run first, plus an untrusted-document prompt-injection fence.
3. **Adjudicate (Calibrated System-1):** **Sarvam Prism** (`POST /v2/systemone`) classifies ambiguous/unbundled items using single-state batching (₹4/1M input, ₹0 output) and a **3-band confidence router**:
   - `p >= 0.80` → Auto-flag as disputable
   - `0.40 <= p < 0.80` → Route to **1-tap human check** (locks export until confirmed)
   - `p < 0.40` → Keep excluded / standard
4. **Draft & Speak (Controlled Generative):** **Sarvam 105B** drafts formal GRO/Bima Bharosa/Ombudsman letters strictly from verified flagged items. **Bulbul v4 Flash** outputs a calm 30-second Tamil/Hindi/English audio summary.

## 3. Target Stack & Sarvam AI Products
- **Framework:** Next.js (App Router) + TypeScript + Tailwind CSS + Bun (stateless Route Handlers; **no Postgres, no login/auth** for the hackathon sprint; deploy on Vercel).
- **Sarvam Products (Phased across 5 days):**
  1. `Document AI` (Vision 2.1 `Parse` / `Extract`) — *Explicitly set `language` for English bills (omitting defaults to Indic OCR).*
  2. `Sarvam Prism` (`sarvam-prism`) — Batched line-item adjudication (40 items/request) + PDF prompt-injection pre-flight gate.
  3. `Sarvam 105B` — Formal statutory dispute packet generation (zero placeholders).
  4. `Sarvam Dictate` — Voice context intake (Tamil/Hindi/Hinglish) with custom TPA vocabulary (Medi Assist, Vidal, Raksha, FHPL).
  5. `Bulbul v4 Flash` — Multilingual family audio brief.
  6. `Voice Agents Web SDK` (`sarvam-conv-ai-sdk/browser`, *optional stretch*) — Zero-KYC "Billing Desk Pushback Coach" (no PSTN/phone dialing).

## 4. Visual & UX Direction
- **Strict 60-30-10 Palette (CSS variables in `globals.css`):**
  - 60% Cool Steel Grey (`#E6EBF0` canvas, `#F6F8FA` cards, `#FFFFFF` paper sheet, `#C9D3DE` 1px hairlines)
  - 30% *(Truncated in provided prompt — provisional Deep Slate Ink tokens used in `globals.css`)*
  - 10% *(Truncated in provided prompt — provisional Signal Accent tokens used in `globals.css`)*
