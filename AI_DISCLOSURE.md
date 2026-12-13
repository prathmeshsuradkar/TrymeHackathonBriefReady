# BriefReady — AI, Model, Dataset & Template Disclosures

This document provides complete, honest disclosures of every AI tool, LLM provider, machine learning model, dataset, and template used in **BriefReady**, in compliance with hackathon transparency rules.

---

## 1. AI & LLM Providers in Runtime Architecture

| Component | Provider / Model | Tier & Usage | Privacy & Guardrails |
| :--- | :--- | :--- | :--- |
| **Primary Extractor** | Groq (`llama-3.3-70b-versatile`, configurable via `GROQ_MODEL`) | Free Tier (~30 RPM, ~1,000 RPD, ~8,000 TPM, ~200,000 TPD) | Emails/phones redacted first; `<UNTRUSTED_CLIENT_TEXT>` boundary fence; Zod schema validation; 12s timeout; 1 retry on transient error. |
| **Failover Extractor** | Google AI Studio (`gemini-2.5-flash`, configurable via `GEMINI_MODEL`) | Free Tier (project-specific RPM/TPM/RPD; Google terms state free-tier inputs may be used for product improvement) | Emails/phones redacted first; UI warns users not to paste confidential NDA secrets or credentials; `x-goog-api-key` header only (server-side). |
| **Final Deterministic Fallback** | TypeScript Rule Engine (`src/lib/pipeline/rules-engine.ts` + `chrono-node`) | Local TS (unlimited, zero cost) | Extracts concrete dates, currencies, numeric/word counts, features, and responsibilities with exact character offsets. |
| **Verification Gate** | **The Skeptic** (`src/lib/pipeline/skeptic.ts`) | Pure TypeScript (zero LLM calls) | Verifies every `QUOTE` match verbatim in `original_text`; repairs shifted offsets only when exact match exists; rejects fabricated quotes; downgrades unquantified vague claims to `Unclear`; prevents `KB` checklist items from becoming `Confirmed`. |
| **Brief Writer** | `src/lib/pipeline/brief-writer.ts` | Pure TypeScript templates (zero LLM calls) | Reads only Skeptic-verified `Confirmed` items (`QUOTE`, `CLIENT`) and explicit developer edits (`USER`). Unresolved items always render `"To be confirmed"`. |

---

## 2. Offline-Trained ML Models (Executed in TypeScript)

All three ML models were trained using Python 3.11 + `scikit-learn 1.9.1` + `pandas 3.1.2` (`ml/scripts/train_models.py` / `ml/notebooks/train_briefready_models.ipynb`) and exported as JSON coefficients + TF-IDF IDF weights (`ml/models/*.json`) for zero-server TypeScript inference (`src/lib/ml/inference.ts`). See [ml/MODEL_CARD.md](ml/MODEL_CARD.md) for full held-out metrics and confusion matrices.

- **Ambiguity Classifier (`v2.0.0`):** `TfidfVectorizer` (unigrams/bigrams, L2 norm) + binary `LogisticRegression`. Advisory only — flags potentially subjective sentences for human review.
- **Project-Type Classifier (`v2.0.0`):** `TfidfVectorizer` + multinomial `LogisticRegression`. Advises checklist selection when confidence >= `0.55`; falls back to rule-based scoring otherwise.
- **Risk Scorer (`v2.0.0`):** `Ridge` regression blended `30%` ML + `70%` deterministic scoping rubric.

---

## 3. Datasets & Knowledge Base Origin

| Asset | File | Origin & Synthetic Flag |
| :--- | :--- | :--- |
| **Labelled Sentences Dataset** | `ml/datasets/labelled_sentences.csv` | **Synthetic (`is_synthetic=true`):** 720 rows across 120 distinct template groups × 6 modifiers (`ml/scripts/generate_dataset.ts`). |
| **Risk Training Samples** | `ml/datasets/risk_training_samples.csv` | **Synthetic (`is_synthetic=true`):** 180 rows across 60 scenario groups generated deterministically around the scoping rubric with controlled Gaussian noise. |
| **Pipeline Evaluation Set** | `ml/datasets/test_requests.json` | **Synthetic (`is_synthetic=true`):** 30 edge-case requests (normal, vague, empty, short, long, non-English, PII, contradictory, prompt injection). |
| **Vague-Term Lexicon** | `data/vague-lexicon.json` | Hand-curated 30 ambiguous scoping phrases with weights (`1.1`–`1.9`), hints, and clarifying questions. |
| **Three Possible Readings** | `data/readings-library.json` | Hand-authored 3 readings + one-tap choices for every lexicon term, always labelled `"Possible reading, not a fact"`. |
| **Project Checklists** | `data/checklists/*.json` | Hand-authored decision checklists for `website`, `mobile_app`, `logo`, `video`, and `general`. |

---

## 4. Development & Reused Libraries Disclosure

- **Core Frameworks & Libraries:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide React, Zod, `@supabase/supabase-js`, `@supabase/ssr`, `chrono-node`, `jspdf`, `next-themes`, Vitest, Playwright, `@axe-core/playwright`.
- **AI Engineering Assistance Disclosure:** AI coding assistance was used to accelerate repository auditing, implementation, test authoring, and documentation under human review and verification. All executed test results, build outputs, and ML training metrics reported in this repository were genuinely run and observed locally.
