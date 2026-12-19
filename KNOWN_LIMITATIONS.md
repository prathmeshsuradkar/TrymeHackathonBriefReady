# BriefReady — Known Limitations & Future Roadmap

## 1. Known Limitations

### Product & Natural Language Processing
1. **English-Centric Extraction & Lexicon:** The 30-term vague lexicon (`data/vague-lexicon.json`), Three Possible Readings (`data/readings-library.json`), and TF-IDF vocabulary are English-only. Non-English source requests safely fall back to the `general` checklist with `"To be confirmed"` fields rather than fabricating facts, while the **Client Portal (`/c/[code]`)** translates clarification questions, Three Possible Readings, one-tap options, and summary lines into 6 languages (`EN / ES / FR / DE / HI / PT`).
2. **Bag-of-Ngrams Negation & Sarcasm:** The linear TF-IDF Ambiguity Classifier evaluates unigram/bigram presence without deep syntactic dependency parsing; negated phrases (e.g., *"not looking for anything modern"*) can raise an ambiguity advisory flag. The Skeptic and human developer review mitigate false confirmations.
3. **Synthetic ML Training Data:** `labelled_sentences.csv` (720 rows) and `risk_training_samples.csv` (180 rows) are synthetic datasets. Held-out single-sentence project-type accuracy (`0.64`) reflects unseen-template generalization limits, which is why full requests pair the ML signal with deterministic keyword rules (`18/19` = `95%` on `test_requests.json`).
4. **Semantic Scope Shield Fallback Mode:** Scope Shield supports Supabase `pgvector` (`supabase/migrations/005_pgvector_semantic_matching.sql`) plus optional `gemini-embedding-001` 256-dim embeddings. When `005` has not yet been applied in the cloud database, Scope Shield automatically uses the deterministic 256-dim TypeScript concept + n-gram vector engine (`src/lib/ml/semantic.ts`).
5. **Agreement Log vs. Legal Contract:** BriefReady two-sided approvals provide a timestamped, version-locked scope agreement log for project clarity and do not constitute legal advice or binding legal contracts.
6. **External Auth & Notification Providers:**
   - **Google OAuth** on `/login` and `/signup` requires enabling the Google provider + Client ID/Secret in Supabase Auth dashboard.
   - **Direct Gmail SMTP** requires `GMAIL_USER` and `GMAIL_APP_PASSWORD`; when unset, BriefReady logs every alert with a one-click Gmail compose URL and supports an optional Google Apps Script HTTPS webhook in `/settings`.
   - **Live Browser Speech-to-Text** uses the Web Speech API (Chrome/Edge/Safari); on unsupported browsers, `/briefs/new` falls back to `MediaRecorder` + Gemini audio transcription.
   - **Supabase `005` & `006` Tables:** When migrations `005` and `006` are not yet applied in Postgres, Scope Shield uses the local TS semantic engine, and custom agency templates / notification settings & logs persist safely in Supabase Auth `user_metadata`.

### Free-Tier Infrastructure Constraints
7. **Supabase Free Tier:** Pauses projects after ~7 days of database inactivity (mitigated by `.github/workflows/keep-alive.yml` pinging `/api/health` daily), has a 500 MB DB cap, 200 concurrent Realtime connections, and includes **no automated backups** (mitigated by `scripts/backup-supabase.mjs` and Markdown/PDF exports).
8. **Groq & Google AI Studio Free Tiers:** Enforce per-minute/daily token and request caps. Google AI Studio free-tier prompts may be used by Google to improve models—addressed via automatic email/phone redaction before LLM calls and user privacy warnings.
9. **Vercel Hobby Plan:** Restricted strictly to personal, non-commercial hackathon/demo usage and capped at **12 Serverless Functions per deployment**. BriefReady consolidates all API handlers behind `src/app/api/[...slug]/route.ts` and auth handlers behind `src/app/auth/[action]/route.ts` to stay well under that limit.

---

## 2. Shipped in Round 3
- [x] **Semantic `pgvector` Scope Shield & Checklist Matching** (`src/lib/ml/semantic.ts`, `supabase/migrations/005_pgvector_semantic_matching.sql`, Scope Shield UI badges).
- [x] **Multi-Turn Email & Chat Thread Ingestion with Speaker Attribution** (`src/lib/pipeline/thread-parser.ts`, intra-thread contradiction detection, `/briefs/new` preview & workspace attribution badges).
- [x] **Multi-Language Client Portal & Pre-Approval Delivery Check** (`src/lib/i18n/portal.ts`, `src/lib/pipeline/delivery-check.ts`, SSRF-safe staging check, client **Accept / Decline** on proposed Scope Shield change requests).
- [x] **Additional Features:** One-click **Instant Judge Demo**, cosmic redesign (`/`, `/features`, `/workflow` live sandbox, `/security`), Voice Dictation, PDF/Doc/Audio Upload, Custom Agency Templates, Gmail Alerts, Forgot/Reset Password, Google OAuth UI, and embedded Gemini Help Chat.

## 3. Future Roadmap (Post-Hackathon)
1. **Event-Driven Agent Queue:** Move long-running multi-document RFP analysis onto a background job queue with streaming progress events.
2. **Slack / Discord Native Bot Integration:** Two-way thread sync and instant notification delivery.
3. **Custom Organization Workspaces & RBAC:** Multi-developer team roles and shared agency template libraries.
