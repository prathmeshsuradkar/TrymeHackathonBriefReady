import {
  redactSensitivePII,
  sanitizeRequestInput,
} from "@/lib/security/redact";
import { hashTextForCache } from "@/lib/security/crypto";
import { runLLMExtractorWithFailover, type ProviderAdapters } from "@/lib/ai/providers";
import {
  computeRuleRiskScore,
  detectAmbiguities,
  detectChecklistGaps,
  detectProjectTypeByRules,
  extractItemsByRules,
  generateRankedQuestions,
  getChecklistForProjectType,
  type ChecklistDecision,
} from "@/lib/pipeline/rules-engine";
import { runSkeptic } from "@/lib/pipeline/skeptic";
import { generateBriefFromVerifiedItems } from "@/lib/pipeline/brief-writer";
import { parseConversationThread } from "@/lib/pipeline/thread-parser";
import {
  predictAmbiguityProbability,
  predictProjectTypeML,
  predictRiskScoreML,
} from "@/lib/ml/inference";
import type {
  BriefItem,
  ProjectType,
  ReviewResult,
} from "@/lib/schemas/brief";

// Bounded in-memory LRU-like cache for free-tier LLM conservation across repeated analyses
const MEMORY_CACHE = new Map<string, { result: ReviewResult; expiresAt: number }>();
const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes
const MAX_CACHE_ENTRIES = 200;

function setBoundedCache(key: string, result: ReviewResult): void {
  const now = Date.now();
  if (MEMORY_CACHE.size >= MAX_CACHE_ENTRIES) {
    for (const [k, v] of MEMORY_CACHE.entries()) {
      if (v.expiresAt <= now) MEMORY_CACHE.delete(k);
    }
    if (MEMORY_CACHE.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = MEMORY_CACHE.keys().next().value;
      if (oldestKey) MEMORY_CACHE.delete(oldestKey);
    }
  }
  MEMORY_CACHE.set(key, {
    result,
    expiresAt: now + CACHE_TTL_MS,
  });
}

export interface PipelineOptions {
  title?: string;
  text: string;
  projectType?: "auto" | ProjectType;
  customDecisions?: ChecklistDecision[];
  skipCache?: boolean;
  llmAdapters?: ProviderAdapters;
}

function deriveTitle(text: string, projectTypeDisplay: string): string {
  const firstSentence = text.split(/[.!?\n]/)[0]?.trim() || "";
  if (firstSentence.length >= 6 && firstSentence.length <= 64) {
    return firstSentence;
  }
  if (firstSentence.length > 64) {
    return `${firstSentence.slice(0, 61)}...`;
  }
  return `${projectTypeDisplay} Brief`;
}

function deduplicateItems(items: BriefItem[]): BriefItem[] {
  const result: BriefItem[] = [];
  const seenKeys = new Set<string>();

  for (const item of items) {
    const key =
      item.start !== null && item.end !== null
        ? `${item.status}:${item.start}:${item.end}:${item.category}`
        : `${item.status}:${item.category}:${item.label.toLowerCase()}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    result.push(item);
  }
  return result;
}

/**
 * Full 6-stage sequential pipeline:
 * 0. Sanitize + PII Redact
 * 1. Extractor (Groq -> Retry -> Gemini -> Rules)
 * 2. Ambiguity Detector (Lexicon + ML Ambiguity classifier)
 * 3. Gap Detector (Project-type ML + Rules + Checklist lookup)
 * 4. THE SKEPTIC (Plain TS verbatim + offset + vagueness gate)
 * 5. Question Generator (5-7 ranked questions) + Risk Scorer (ML + Rules)
 * 6. Brief Writer (Template-only, "To be confirmed" for unresolved)
 */
export async function runBriefAnalysisPipeline(
  options: PipelineOptions
): Promise<ReviewResult & { providerLog: string[] }> {
  const sanitized = sanitizeRequestInput(options.text);
  const redaction = redactSensitivePII(sanitized);
  const canonicalText = redaction.redactedText;
  const threadAnalysis = parseConversationThread(canonicalText);

  // Project type detection: explicit override -> ML classifier -> rules fallback
  let projectType: ProjectType;
  if (options.projectType && options.projectType !== "auto") {
    projectType = options.projectType;
  } else {
    const mlPrediction = predictProjectTypeML(canonicalText);
    const rulePrediction = detectProjectTypeByRules(canonicalText);
    projectType =
      mlPrediction.confidence >= 0.55 ? mlPrediction.projectType : rulePrediction;
  }

  const cacheKey = hashTextForCache(
    `${canonicalText}::${options.customDecisions?.map((d) => d.id).join(",") || ""}`,
    projectType
  );
  if (!options.skipCache && !options.llmAdapters && !(options.customDecisions?.length)) {
    const cached = MEMORY_CACHE.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return {
        ...cached.result,
        title: options.title || cached.result.title,
        redactions_count: redaction.redactionsCount,
        providerLog: ["cache:hit"],
      };
    }
  }

  // Stage 1: Extractor (with LLM Failover)
  const llmOutcome = await runLLMExtractorWithFailover(
    canonicalText,
    options.llmAdapters
  );
  const ruleItems = extractItemsByRules(canonicalText);

  const combinedExtracted: BriefItem[] =
    llmOutcome.origin === "rules"
      ? ruleItems
      : [...llmOutcome.items, ...ruleItems];

  // Stage 2: Ambiguity Detector (Lexicon + ML Ambiguity signal)
  const ambiguityItems = detectAmbiguities(canonicalText);
  const sentences = canonicalText
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);

  for (const sentence of sentences) {
    const mlProb = predictAmbiguityProbability(sentence);
    const alreadyCovered = ambiguityItems.some((a) =>
      sentence.toLowerCase().includes(a.quote.toLowerCase())
    );
    if (mlProb >= 0.72 && !alreadyCovered) {
      const idx = canonicalText.indexOf(sentence);
      if (idx !== -1) {
        ambiguityItems.push({
          status: "Unclear",
          category: "ambiguity",
          label: `Potentially subjective phrasing (ML confidence ${Math.round(mlProb * 100)}%)`,
          quote: sentence,
          start: idx,
          end: idx + sentence.length,
          source: "QUOTE",
          origin: "rules",
          hint: "Sentence scored high on ambiguity model; confirm concrete acceptance criteria.",
          section_key: "unresolved_decisions",
          is_edited: false,
          version: 1,
        });
      }
    }
  }

  // Stage 4 (first pass before Gap): Verify extracted & ambiguity items via THE SKEPTIC
  const preGapSkeptic = runSkeptic(canonicalText, [
    ...combinedExtracted,
    ...ambiguityItems,
  ]);

  // Thread Speaker Attribution & Intra-Thread Contradiction Gate (Improvement 2)
  const threadGuardedItems = preGapSkeptic.verifiedItems.map((item) => {
    if (!threadAnalysis.is_thread || item.start === null || item.end === null) {
      return item;
    }

    const turn = threadAnalysis.messages.find(
      (m) => item.start! >= m.start && item.end! <= m.end
    );
    if (!turn) return item;

    if (item.status === "Confirmed" && turn.role === "developer") {
      return {
        ...item,
        status: "Unclear" as const,
        section_key: "unresolved_decisions",
        hint: `Mentioned by ${turn.speaker} (developer turn #${turn.index}) — requires client confirmation before locking.`,
      };
    }

    if (item.status === "Confirmed" && threadAnalysis.contradictions.length > 0) {
      const lowerQuote = item.quote.toLowerCase();
      const conflict = threadAnalysis.contradictions.find(
        (c) =>
          lowerQuote.includes(c.earlier_value.toLowerCase()) ||
          lowerQuote.includes(c.later_value.toLowerCase())
      );
      if (conflict) {
        return {
          ...item,
          status: "Unclear" as const,
          section_key: "unresolved_decisions",
          hint: `Conflicting turns in thread: ${conflict.summary}`,
        };
      }
    }

    if (turn.role === "client" && !item.hint.includes("Turn #")) {
      return {
        ...item,
        hint: item.hint
          ? `${item.hint} (From ${turn.speaker}, Turn #${turn.index})`
          : `From ${turn.speaker}, Turn #${turn.index}`,
      };
    }

    return item;
  });

  const dedupedVerified = deduplicateItems(threadGuardedItems);

  // Stage 3: Gap Detector against Checklist
  const checklist = getChecklistForProjectType(projectType);
  const gaps = detectChecklistGaps(
    canonicalText,
    projectType,
    dedupedVerified,
    options.customDecisions || []
  );

  // Stage 4 (final pass): Verify everything including Missing/KB items through THE SKEPTIC
  const finalSkeptic = runSkeptic(canonicalText, [
    ...dedupedVerified,
    ...gaps.missingItems,
  ]);
  const finalItems = deduplicateItems(finalSkeptic.verifiedItems);

  const confirmedCount = finalItems.filter(
    (i) => i.status === "Confirmed"
  ).length;
  const unclearItems = finalItems.filter((i) => i.status === "Unclear");

  // Stage 5: Ranked Clarification Questions & Risk Scoring
  const baseQuestions = generateRankedQuestions(unclearItems, gaps.missingDecisions);
  const contradictionQuestions = threadAnalysis.contradictions.map((c, idx) => ({
    question_text: c.question,
    vague_term: null,
    priority_rank: idx + 1,
    decision_weight: 5,
    possible_readings: [],
    one_tap_options: [c.later_value, c.earlier_value],
    status: "open" as const,
  }));
  const questions = [...contradictionQuestions, ...baseQuestions]
    .slice(0, 7)
    .map((q, idx) => ({ ...q, priority_rank: idx + 1 }));
  const ruleRisk = computeRuleRiskScore({
    settledCount: gaps.settledCount,
    totalDecisions: gaps.totalDecisions,
    unclearCount: unclearItems.length,
    confirmedCount,
  });
  const mlRisk = predictRiskScoreML({
    settledRatio:
      gaps.totalDecisions > 0 ? gaps.settledCount / gaps.totalDecisions : 0,
    unclearCount: unclearItems.length,
    confirmedCount,
    wordCount: canonicalText.split(/\s+/).length,
  });

  // Blend deterministic rule risk (70%) + ML model risk (30%)
  const blendedRiskScore = Math.round(
    ruleRisk.riskScore * 0.7 + mlRisk.riskScore * 0.3
  );
  const riskLevel =
    blendedRiskScore >= 65
      ? "high"
      : blendedRiskScore >= 35
        ? "medium"
        : "low";

  // Stage 6: Template-based Brief Writer (never LLM)
  const { sections, markdownText } = generateBriefFromVerifiedItems(
    finalItems,
    checklist.display_name
  );

  const result: ReviewResult = {
    title: options.title || deriveTitle(canonicalText, checklist.display_name),
    original_text: canonicalText,
    project_type: projectType,
    risk_score: blendedRiskScore,
    risk_level: riskLevel,
    settled_count: gaps.settledCount,
    total_decisions: gaps.totalDecisions,
    items: finalItems,
    questions,
    brief_sections: sections,
    brief_text: markdownText,
    provider_used: llmOutcome.origin,
    redactions_count: redaction.redactionsCount,
    skeptic_rejected_count:
      preGapSkeptic.rejectedItems.length + finalSkeptic.rejectedItems.length,
    skeptic_downgraded_count:
      preGapSkeptic.downgradedItems.length + finalSkeptic.downgradedItems.length,
    ...(threadAnalysis.is_thread ? { thread_analysis: threadAnalysis } : {}),
    version: 1,
  };

  if (!options.skipCache && !options.llmAdapters) {
    setBoundedCache(cacheKey, result);
  }

  return {
    ...result,
    providerLog: llmOutcome.providerLog,
  };
}
