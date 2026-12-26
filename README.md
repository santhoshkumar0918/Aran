# Aran (அரண்)

**Hallucination-Proof Indian Hospital Bill & Insurance Disallowance Auditor**

> **Sarvam AI Year-End Hackathon 2026** — *Save More Money* (Resolution 03)  
> Turning dense multi-page Indian hospital bills and TPA deduction sheets into grounded bounding-box audits, multilingual family audio briefs, and ₹0 statutory dispute packets.

---

## Executive Summary

In FY24–25 (IRDAI Annual Report), Indian health insurers settled **87.50%** of claims by count yet paid only **71.14%** by rupee value—withholding **₹29,933 crore** (`₹18,521 crore` via line-item disallowances + `₹11,412 crore` repudiated). Families at discharge routinely absorb unbundled **IRDAI List II–IV consumables** and implants billed above **NPPA statutory ceilings**, while commercial claim-recovery middlemen charge **23.6%** (`20% + 18% GST`) on money recovered—even though India's statutory escalation ladder is **100% free (₹0)**.

**Aran** solves this without letting a generative LLM touch a single rupee calculation:

1. **Zero LLM Arithmetic:** All rupee totals, GST caps, NPPA overcharges, and fee benchmarks execute in strictly typed TypeScript using **integer paise** (`100 paise = ₹1`).
2. **Evidence-Grounded UI:** Every flagged charge links bidirectionally to its normalized bounding box (`bbox_norm`) on a sticky proof viewer and cites the exact IRDAI circular or NPPA DPCO notification.
3. **Calibrated Human Gate:** Ambiguous items go through **Sarvam Prism** (`/v2/systemone`) and a **3-band confidence router**—mid-confidence lines (`0.40–0.79`) require a 1-tap user confirmation before formal dispute exports unlock.
4. **₹0 Escalation & Multilingual Access:** **Sarvam 105B** generates zero-placeholder letters strictly from verified JSON figures, while **Bulbul v4 Flash** and **Sarvam Dictate** bring calm Tamil, Hindi, and English audio accessibility to families.

---

## System Architecture (4-Stage Pipeline)

Every untrusted hospital document passes through strict security fencing and deterministic integer-paise math before any downstream AI inference runs.

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {
  'primaryColor': '#1E293B',
  'primaryTextColor': '#F8FAFC',
  'primaryBorderColor': '#64748B',
  'lineColor': '#94A3B8',
  'edgeLabelBackground': '#0F172A',
  'clusterBkg': '#161B22',
  'clusterBorder': '#334155'
}}}%%
flowchart LR
    U["Hospital Bill PDF / Scan"] --> S1
    subgraph S1["1. Extract (Grounded)"]
        DA["Sarvam Document AI\nVision 2.1 · Explicit language"]
    end
    subgraph S2["2. Guard & Deterministic Math"]
        FG["XML Fence & Injection Guard\nZero-width & hijack detection"]
        RE["Integer-Paise Rule Engine\nIRDAI Lists I-IV + NPPA + RBI"]
        FG --> RE
    end
    subgraph S3["3. Adjudicate (System-1)"]
        PR["Sarvam Prism (/v2/systemone)\n40-item single-state batch"]
    end
    subgraph S4["4. Draft & Speak (Verified Only)"]
        L105["Sarvam 105B\nZero-placeholder packets"]
        TTS["Bulbul v4 Flash\nTamil / Hindi / English audio"]
    end

    S1 -->|"Line items + bbox_norm"| S2
    RE -->|"Matched IRDAI / NPPA"| S4
    RE -->|"Unmatched lines"| S3
    S3 -->|"Verified human gate"| S4

    classDef doc fill:#0F4C81,stroke:#60A5FA,stroke-width:2px,color:#FFFFFF;
    classDef guard fill:#1E293B,stroke:#94A3B8,stroke-width:2px,color:#F8FAFC;
    classDef prism fill:#9A3412,stroke:#FF5A36,stroke-width:2px,color:#FFFFFF;
    classDef output fill:#065F46,stroke:#34D399,stroke-width:2px,color:#FFFFFF;
    classDef input fill:#11161D,stroke:#FF5A36,stroke-width:2px,color:#FFFFFF;

    class U input;
    class DA doc;
    class FG,RE guard;
    class PR prism;
    class L105,TTS output;
```

### Core Engineering Invariant

> **Never let a generative LLM perform billing arithmetic, invent rupee amounts, or guess classifications.**

| Concern | How Aran Enforces It | Source |
| :--- | :--- | :--- |
| **Rupee Precision** | `BigInt` fixed-point scaling & integer paise (`100 paise = ₹1`) | [`src/lib/money.ts`](src/lib/money.ts) |
| **Prompt-Injection Fence** | Strips zero-width unicode, wraps data in `<untrusted_document>`, scores injection risk | [`src/lib/security-guard.ts`](src/lib/security-guard.ts) |
| **Document AI Language Guard** | Enforces explicit BCP-47 `language` (defaults `en-IN` so Vision 2.1 never falls back to Indic OCR on English tables) | [`src/lib/server/sarvam-doc-ai.ts`](src/lib/server/sarvam-doc-ai.ts) |
| **Key & Stateless Hygiene** | `SARVAM_API_KEY` stays strictly server-side; zero DB, zero login, zero PSTN dialing | [`AGENTS.md`](AGENTS.md) |

---

## 3-Band Confidence Router & Human Gate

Deterministic IRDAI/NPPA rules resolve clear violations immediately. Ambiguous or unbundled charges (e.g., `"OT Recovery Kit (Unitemized)"` or `"Catheterization Misc Pack"`) route through **Sarvam Prism** using single-state batching (shared IRDAI rules sent once per 40 items):

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {
  'lineColor': '#94A3B8',
  'edgeLabelBackground': '#0F172A'
}}}%%
flowchart TD
    IN["Unmatched Line Item\n(Sarvam Prism noul score p)"] --> B1{"p >= 0.80"}
    IN --> B2{"0.40 <= p < 0.80"}
    IN --> B3{"p < 0.40"}

    B1 -->|"High confidence"| F1["Auto-Flagged Disputable\nAdded to verified total"]
    B2 -->|"Mid confidence"| F2["1-Tap Human Check\nSoft-locks formal packet export"]
    B3 -->|"Low probability"| F3["Excluded / Standard Payable\nKept out of dispute total"]

    F2 -->|"User clicks Confirm"| F1
    F2 -->|"User clicks Keep"| F3

    classDef decision fill:#1E293B,stroke:#94A3B8,stroke-width:2px,color:#F8FAFC;
    classDef flag fill:#991B1B,stroke:#FF5A36,stroke-width:2px,color:#FFFFFF;
    classDef gate fill:#92400E,stroke:#FBBF24,stroke-width:2px,color:#FFFFFF;
    classDef safe fill:#1E293B,stroke:#64748B,stroke-width:2px,color:#E2E8F0;

    class IN,B1,B2,B3 decision;
    class F1 flag;
    class F2 gate;
    class F3 safe;
```

---

## ₹0 Statutory Escalation Ladder & Pluggable Rule Packs

Aran treats regulatory knowledge as versioned, deterministic JSON packs rather than prompt prose—supporting both health insurance disputes and a preview of the **Jan 1, 2027 RBI Dark-Pattern & Card Fee** rules.

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {
  'lineColor': '#94A3B8',
  'edgeLabelBackground': '#0F172A',
  'clusterBkg': '#161B22',
  'clusterBorder': '#334155'
}}}%%
flowchart LR
    subgraph IRDAI["IRDAI Health Insurance Ladder (₹0)"]
        I0["Day 0\nHospital Desk & Insurer GRO"] -->|"14-15 day clock expires"| I15["Day 15\nIRDAI Bima Bharosa Portal"]
        I15 -->|"Unresolved at 30 days"| I30["Day 30\nInsurance Ombudsman\nUp to ₹50L · ₹5,000/day penalty"]
    end

    subgraph RBI["RBI Dark-Pattern Preview Ladder (₹0)"]
        R0["Day 0\nBank Nodal Officer\nMandatory 30-day first-resort"] -->|"After 30 days / rejection"| R30["Day 30\nRBI Integrated Ombudsman\nORBIO CMS Portal"]
    end

    classDef step fill:#1E293B,stroke:#60A5FA,stroke-width:2px,color:#F8FAFC;
    classDef final fill:#065F46,stroke:#34D399,stroke-width:2px,color:#FFFFFF;
    classDef warn fill:#92400E,stroke:#FBBF24,stroke-width:2px,color:#FFFFFF;

    class I0,I15 step;
    class R0 warn;
    class I30,R30 final;
```

### Included Rule Packs

| Rule Pack | File | Coverage | Version |
| :--- | :--- | :--- | :--- |
| **IRDAI Consumables (Lists I–IV)** | [`src/data/rules/irdai-consumables.json`](src/data/rules/irdai-consumables.json) | 39 statutory items (`IRDAI/HLT/REG/CIR/176/09/2019`) | `2019-09-27.v1` |
| **NPPA Statutory Ceilings** | [`src/data/rules/nppa-ceilings.json`](src/data/rules/nppa-ceilings.json) | 13 DPCO ceiling caps (DES/BMS coronary stents + knee implants + 5% GST) | `2026-04-01.v1` |
| **RBI Dark-Pattern Preview** | [`src/data/rbi-dark-patterns.json`](src/data/rbi-dark-patterns.json) | 9 dark-pattern & card fee rules (eff. Jan 1, 2027) + 30-day ORBIO gate warning | `2027-01-01.preview-v1` |

---

## Sarvam AI Stack & Unit Economics

Aran uses **late-2026 Sarvam AI PAYG rates** inside [`src/lib/economics.ts`](src/lib/economics.ts) to prove per-claim savings against the **23.6%** commercial claims-advocate fee (`20% + 18% GST`):

| Sarvam Product | Endpoint | Purpose in Aran | PAYG Rate (excl. GST) |
| :--- | :--- | :--- | :--- |
| **Document AI** | `POST /doc-ai/v1/job/extract` & `/parse` | Line-item + `bbox_norm` extraction (Vision 2.1) | `₹0.50`/page Parse · `₹1.00`/page Extract |
| **Sarvam Prism** | `POST /v2/systemone` (`sarvam-prism`) | 40-item single-state adjudication + injection check | `₹4.00` / 1M input · `₹0` output |
| **Sarvam 105B** | `POST /v2/chat/completions` (`sarvam-105b`) | Zero-placeholder GRO / Bima Bharosa / Ombudsman letters | `₹10.00` / 1M input · `₹25.00` / 1M output |
| **Bulbul v4 Flash** | `POST /text-to-speech` (`bulbul:v4-flash`) | Calm Tamil / Hindi / English audio summary (`1.0x` / `0.85x`) | `₹2.00` / 1,000 chars |
| **Sarvam Dictate** | `POST /v2/dictate` (`dictate-v1`) | Patient context STT with preloaded TPA/IRDAI vocabulary | `₹0.50` / minute |
| **Voice Coach Proxy** | `POST /api/coach/session` | Server-proxied pushback rehearsal + 3-line fallback script | Optional (`SARVAM_COACH_AGENT_ID`) |

**Benchmark (`bun run evals/prism-calibration.ts --dry-run`, 20-case harness):**  
Total Aran audit cost **`₹3.95`** vs. **`₹10,422.61`** commercial fee avoided → **`₹10,418.66` net saved** on one typical multi-page claim.

---

## Workbench Features

- **Sticky Bidirectional Proof Viewer ([`BillProofViewer.tsx`](src/components/BillProofViewer.tsx)):** Tactile Midnight Charcoal proof sheet with clickable Coral bounding boxes (`bbox_norm` / normalized 0–100%), multi-page navigation, and live hover/click synchronization with ledger rows.
- **3 Pre-Loaded Indian Scenarios ([`demo-scenarios.ts`](src/data/demo-scenarios.ts)):** *Unbundled Surgical Consumables* (Chennai · Medi Assist), *Room-Rent Proportionate Deduction* (Bengaluru · Vidal Health), and *Cashless Discharge Delay >3h* (Pune · Raksha TPA).
- **Packet Exports & Family Check-In ([`export-packet.ts`](src/lib/export-packet.ts), [`EscalationPanel.tsx`](src/components/EscalationPanel.tsx)):** Download `.txt`, Print/Save PDF, copy a Tamil/Hindi/English WhatsApp family summary card, and track statutory Day 0 → Day 15 → Day 30 deadlines.
- **Billing Desk Pushback Coach ([`BillingDeskCoach.tsx`](src/components/BillingDeskCoach.tsx)):** Server-proxied Voice Agents session with automatic deterministic 3-line clause-cited pushback scripts when `SARVAM_COACH_AGENT_ID` is unset.

---

## Quickstart (Local Development)

### 1. Install Dependencies & Configure Environment
```bash
bun install
cp .env.example .env.local
```

Edit `.env.local` and set your server-side Sarvam key:
```bash
SARVAM_API_KEY=your_indus_api_key_here
# Optional: enable live Voice Agents pushback coach
# SARVAM_COACH_AGENT_ID=your_coach_agent_id_here
```

### 2. Run the App
```bash
bun run dev
```
Open `http://localhost:3000`. You can immediately test the live Document AI + Prism pipeline using the included synthetic bill PDF at [`src/data/samples/test-cardiac-hospital-bill.pdf`](src/data/samples/test-cardiac-hospital-bill.pdf) (keep OCR Language on `en-IN`).

---

## Verification, Evals & Smoke Tests

```bash
# 1. Deterministic integer-paise math, security guard, RBI preview & escalation tests
bun test

# 2. 20-case Prism calibration & injection-detection harness (dry-run = ₹0)
bun run evals/prism-calibration.ts --dry-run

# 3. Live Sarvam Prism calibration (calls POST /v2/systemone)
bun run evals/prism-calibration.ts

# 4. Sarvam REST contract smoke check (dry-run or live <₹1 connectivity check)
bun run scripts/smoke-sarvam.ts --dry-run
bun run scripts/smoke-sarvam.ts

# 5. Full production build, ESLint & TypeScript check
bun run build
```

---

## API Surface (Stateless Next.js Route Handlers)

| Method & Route | Purpose |
| :--- | :--- |
| `GET /api/health` | Reports engine version, rule-pack counts, and whether `SARVAM_API_KEY` is configured |
| `POST /api/ingest` | End-to-end `multipart/form-data` upload: Document AI Extract → Security Guard → Rules → Prism |
| `POST /api/audit` | Re-runs Security Guard + IRDAI/NPPA rules + Prism adjudication on structured line items |
| `POST /api/audit/analyze` | Pure deterministic Phase 1 integer-paise rule engine (no LLM calls) |
| `POST /api/audit/extract` / `parse` | Direct Document AI Extract and Parse block endpoints |
| `POST /api/draft` | Generates zero-placeholder statutory dispute packets via Sarvam 105B |
| `POST /api/dictate` | Transcribes patient voice context via Sarvam Dictate with TPA vocabulary |
| `POST /api/speak` | Synthesizes Tamil, Hindi, or English family audio summaries via Bulbul v4 Flash |
| `POST /api/coach/session` | Creates a server-proxied Voice Coach session or returns deterministic 3-line fallback scripts |

---

## Repository Structure

```text
├── docs/PRD.md                             # Product requirements & problem baseline
├── evals/
│   ├── prism-calibration.ts                # Dry-run & live Prism accuracy/security harness
│   └── sample-cases.json                   # 20 labeled hospital line items + injection cases
├── scripts/smoke-sarvam.ts                 # Live Sarvam Prism, 105B & Bulbul smoke test
└── src/
    ├── app/
    │   ├── api/                            # Stateless Next.js App Router API endpoints
    │   ├── globals.css                     # 60-30-10 Cool Steel Grey / Charcoal / Coral tokens
    │   └── page.tsx                        # Server entry point (injects config status only)
    ├── components/
    │   ├── AranWorkbench.tsx               # Top-level client state & API orchestration
    │   ├── AuditWorkspace.tsx              # Split ledger + audio/packet/coach drawer
    │   ├── BillProofViewer.tsx             # Sticky normalized bounding-box proof sheet
    │   ├── BillingDeskCoach.tsx            # Pushback rehearsal & fallback script view
    │   ├── EscalationPanel.tsx             # Statutory clock + .txt/print/WhatsApp exports
    │   ├── HeaderBar.tsx                   # Rule-pack toggle, live status & add-on switch
    │   ├── IntakeStrip.tsx                 # File dropzone, demo scenarios & Dictate mic
    │   └── KpiAndEconomicsBar.tsx          # Integer-paise KPIs & PAYG telemetry strip
    ├── data/
    │   ├── demo-scenarios.ts               # 3 enriched Indian dispute scenarios
    │   ├── rbi-dark-patterns.json          # Jan 1, 2027 RBI Dark-Pattern preview pack
    │   ├── rules/                          # IRDAI Lists I–IV & NPPA DPCO ceiling packs
    │   └── samples/                        # Sample cardiac JSON & test hospital bill PDF
    └── lib/
        ├── audit/rule-engine.ts            # Pure TypeScript deterministic rules engine
        ├── economics.ts                    # Sarvam PAYG vs. 23.6% recovery-fee math
        ├── escalation.ts                   # Day 0 / 15 / 30 statutory timeline builder
        ├── export-packet.ts                # Client-safe .txt, print & WhatsApp exporters
        ├── money.ts                        # Exact integer-paise & BigInt currency utilities
        ├── sarvam-*.ts                     # Server-only Prism, 105B, Voice, Coach & Doc AI
        └── security-guard.ts               # XML document fence & injection scanner
```

---

*Disclaimer: Aran is an assistive billing-audit and statutory-drafting tool built for hackathon demonstration; it does not constitute legal or medical advice.*
