# BriefReady — Known Limitations & Future Roadmap

## 1. Known Limitations

### Product & Natural Language Processing
1. **English-Centric Extraction & Lexicon:** The 30-term vague lexicon (`data/vague-lexicon.json`), Three Possible Readings (`data/readings-library.json`), and TF-IDF vocabulary are English-only. Non-English requests (such as Spanish or French inputs) safely fall back to the `general` checklist with `"To be confirmed"` fields rather than fabricating facts, but have lower extraction recall.
2. **Bag-of-Ngrams Negation & Sarcasm:** The linear TF-IDF Ambiguity Classifier evaluates unigram/bigram presence without deep syntactic dependency parsing; negated phrases (e.g., *"not looking for anything modern"*) can raise an ambiguity advisory flag. The Skeptic and human developer review mitigate false confirmations.
3. **Synthetic ML Training Data:** `labelled_sentences.csv` (720 rows) and `risk_training_samples.csv` (180 rows) are synthetic datasets. Held-out single-sentence project-type accuracy (`0.64`) reflects unseen-template generalization limits, which is why full requests pair the ML signal with deterministic keyword rules (`18/19` = `95%` on `test_requests.json`).
4. **Heuristic Scope Shield Matching:** Without `pgvector`/semantic embeddings enabled by default, Scope Shield compares post-sign-off clauses against the signed brief using token overlap + numeric delta checks. Paraphrased synonyms (e.g., *"payment gateway"* vs *"Stripe"*) may be conservatively flagged `"Not in the confirmed brief"` for developer review.
5. **Agreement Log vs. Legal Contract:** BriefReady two-sided approvals provide a timestamped, version-locked scope agreement log for project clarity and do not constitute legal advice or binding legal contracts.

### Free-Tier Infrastructure Constraints
6. **Supabase Free Tier:** Pauses projects after ~7 days of database inactivity (mitigated by `.github/workflows/keep-alive.yml` pinging `/api/health` daily), has a 500 MB DB cap, 200 concurrent Realtime connections, and includes **no automated backups** (mitigated by `scripts/backup-supabase.mjs` and Markdown/PDF exports).
7. **Groq & Google AI Studio Free Tiers:** Enforce per-minute/daily token and request caps. Google AI Studio free-tier prompts may be used by Google to improve models—addressed via automatic email/phone redaction before LLM calls and user privacy warnings.
8. **Vercel Hobby Plan:** Restricted strictly to personal, non-commercial hackathon/demo usage; commercial deployment requires upgrading to Vercel Pro and paid LLM/Supabase tiers.

---

## 2. Future Roadmap (Post-Hackathon)

1. **Optional `pgvector` Semantic Checklist & Scope Shield Retrieval (`DA-4`):** Store embeddings of checklist decisions and signed scope lines in Supabase `pgvector` for semantic matching on paraphrased requirements.
2. **Multi-Language Clarification Portal:** Translate clarification questions and Three Possible Readings into the client's preferred language while keeping provenance anchored to the original text.
3. **Event-Driven Agent Queue:** Move long-running multi-document RFP analysis onto a background job queue with streaming progress events.
4. **Chat-Thread & Email Thread Import:** Parse multi-turn client email/Slack threads with speaker attribution while preserving Skeptic verbatim verification.
5. **Automated Pre-Deployment Delivery Check:** Compare staging site or PR deliverables against locked brief requirements and milestones before requesting final client milestone approval.
