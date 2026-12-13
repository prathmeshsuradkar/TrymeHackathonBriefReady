# BriefReady / BriefLens — Hackathon Submission Summary

## 1. Problem & Solution
Freelancers, indie developers, and small agencies routinely receive vague client messages such as:

> *"I need a modern website for my bakery. It should have five pages, a product catalogue and an online enquiry form. I want it completed ASAP and within an affordable budget."*

**BriefReady** converts unstructured requests into structured, evidence-verified project briefs while enforcing one central rule: **never present an assumption as a fact**. Every `Confirmed` requirement must trace directly to a verbatim quote verified at exact character offsets by **The Skeptic**, a verified client reply (`CLIENT`), or an explicit developer edit (`USER`). Unresolved fields always read `"To be confirmed"`.

---

## 2. Key Capabilities & Named Improvements
1. **6-Stage Deterministic-Guarded AI Pipeline:** PII Redaction → Extractor (Groq primary → Gemini failover → TypeScript rules fallback) → Ambiguity Detector → Checklist Gap Detector → **The Skeptic** (pure TypeScript verifier) → Ranked Questions & Template Brief Writer.
2. **Proof Trail & Provenance Report:** Every brief line is clickable and reveals its source (`QUOTE`, `CLIENT`, `USER`, `UNRESOLVED`), exact quote/reply, character offset, version, and UTC timestamp, exportable to Markdown and paginated PDF.
3. **Three Possible Readings & One-Tap Answers:** Every vague term across our 30-term lexicon presents three interpretations explicitly labelled `"Possible reading, not a fact"`, staying out of the brief until chosen by the client.
4. **Zero-Account Live Client Portal (`/c/[code]`):** Cryptographically random 192-bit share tokens stored as SHA-256 hashes, expiry + instant revocation, contradiction alerts, two-sided approval locking, Supabase Broadcast channel (`brief:{id}`), and 5-second polling fallback with `"Live updates paused"` notice.
5. **Milestones & Persistent Scope Shield:** Track milestones linked strictly to `Confirmed` items; compare post-sign-off requests strictly against the **locked signed version**, flag additions `"Not in the confirmed brief"`, and manage change requests (`Draft → Proposed → Accepted | Rejected`).

---

## 3. Architecture & Data Flow

```text
Developer Browser ──(Supabase Auth / Signed Dev Cookie)──▶ Next.js App Router API (Zod + Origin + Rate Limit)
Client Browser    ──(192-bit Share Token /c/[code])────▶   ├── 6-Stage Pipeline + The Skeptic + ML JSON
                                                           ├── Supabase Postgres (13 Tables + RLS + Atomic Concurrency)
                                                           └── Supabase Realtime Broadcast (brief:{id}: {brief_id, event_type, version})
```

---

## 4. Genuine ML & Verification Evidence
- **ML Training (`ml/scripts/train_models.py`):** Trained in Python 3.11 + `scikit-learn 1.9.1` with `StratifiedGroupKFold` / `GroupShuffleSplit` (zero template leakage):
  - Ambiguity Classifier: Held-out F1 = `1.0000` (144 unseen test rows)
  - Project-Type Classifier: Held-out Macro F1 = `0.6359`, Accuracy = `0.6400` on single sentences (`95%` on full multi-sentence requests paired with rule fallback)
  - Risk Scorer (`Ridge`): Held-out MAE = `1.5570`, $R^2$ = `0.9929`
  - Python ↔ TypeScript inference parity verified in Vitest (`ml/datasets/parity_fixtures.json`).
- **Tests & Quality Gates:** `npm run lint` (0 errors), `npm run typecheck` (0 errors), `npm test` (23/23 passing), `npm run evaluate:pipeline` (30/30 pass, 0 false `Confirmed`, 0/43 missed vague terms), `npm run build` (clean), `npm run test:e2e` (2/2 Playwright two-browser + WCAG 2.1 AA axe suites passing).

See [AI_DISCLOSURE.md](AI_DISCLOSURE.md), [ml/MODEL_CARD.md](ml/MODEL_CARD.md), [SECURITY_CHECKLIST.md](SECURITY_CHECKLIST.md), [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md), and [FINAL_AUDIT.md](FINAL_AUDIT.md).
