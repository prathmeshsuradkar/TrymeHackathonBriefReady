import * as chrono from "chrono-node";
import websiteChecklist from "../../../data/checklists/website.json";
import mobileAppChecklist from "../../../data/checklists/mobile_app.json";
import logoChecklist from "../../../data/checklists/logo.json";
import videoChecklist from "../../../data/checklists/video.json";
import generalChecklist from "../../../data/checklists/general.json";
import readingsLibrary from "../../../data/readings-library.json";
import { findVagueTermsInText } from "@/lib/pipeline/skeptic";
import { computeSemanticMatchScore } from "@/lib/ml/semantic";
import type {
  BriefItem,
  ClarificationQuestion,
  PossibleReading,
  ProjectType,
  RiskLevel,
} from "@/lib/schemas/brief";

export interface ChecklistDecision {
  id: string;
  label: string;
  category:
    | "deliverable"
    | "feature"
    | "constraint"
    | "date"
    | "responsibility"
    | "decision";
  weight: number;
  keywords: string[];
  question: string;
  one_tap_options?: string[];
}

export interface ProjectChecklist {
  project_type: ProjectType;
  display_name: string;
  decisions: ChecklistDecision[];
}

const CHECKLISTS: Record<ProjectType, ProjectChecklist> = {
  website: websiteChecklist as ProjectChecklist,
  mobile_app: mobileAppChecklist as ProjectChecklist,
  logo: logoChecklist as ProjectChecklist,
  video: videoChecklist as ProjectChecklist,
  general: generalChecklist as ProjectChecklist,
};

interface ReadingEntry {
  readings: PossibleReading[];
  one_tap_options: string[];
}

const READINGS_MAP = readingsLibrary as Record<string, ReadingEntry>;

export function getChecklistForProjectType(
  projectType: ProjectType
): ProjectChecklist {
  return CHECKLISTS[projectType] || CHECKLISTS.general;
}

export function detectProjectTypeByRules(text: string): ProjectType {
  const lower = text.toLowerCase();
  const scores: Record<ProjectType, number> = {
    website: 0,
    mobile_app: 0,
    logo: 0,
    video: 0,
    general: 0.5,
  };

  const keywordMap: Array<[ProjectType, RegExp, number]> = [
    [
      "website",
      /\b(website|web site|landing page|homepage|web app|shopify|wordpress|webflow|next\.js|pages|seo|domain|catalogue|catalog)\b/gi,
      2,
    ],
    [
      "mobile_app",
      /\b(mobile app|ios|android|iphone|flutter|react native|app store|play store|push notification)\b/gi,
      2.5,
    ],
    [
      "logo",
      /\b(logo|brand identity|wordmark|monogram|vector|svg|brand refresh|rebrand|emblem)\b/gi,
      2.5,
    ],
    [
      "video",
      /\b(video|explainer|footage|voiceover|reel|reels|youtube|tiktok|motion graphics|9:16|16:9|second[s]? video)\b/gi,
      2.5,
    ],
  ];

  for (const [type, regex, weight] of keywordMap) {
    const matches = lower.match(regex);
    if (matches) {
      scores[type] += matches.length * weight;
    }
  }

  let best: ProjectType = "general";
  let bestScore = scores.general;
  for (const [type, score] of Object.entries(scores) as Array<
    [ProjectType, number]
  >) {
    if (score > bestScore) {
      bestScore = score;
      best = type;
    }
  }
  return best;
}

/**
 * Splits text into sentence spans while preserving exact character offsets [start, end].
 */
export function splitSentenceSpans(
  text: string
): Array<{ text: string; start: number; end: number }> {
  const spans: Array<{ text: string; start: number; end: number }> = [];
  const regex = /[^.!?\n]+(?:[.!?]+|\n|$)/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const raw = match[0];
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const leadingWs = raw.length - raw.trimStart().length;
    const start = match.index + leadingWs;
    const end = start + trimmed.length;
    spans.push({ text: trimmed, start, end });
  }
  return spans;
}

const FEATURE_REGEX =
  /\b(?:online\s+)?(?:contact\s+form|enquiry\s+form|inquiry\s+form|booking\s+form|order\s+form|product\s+catalogue|product\s+catalog|stripe\s+checkout|stripe|hubspot(?:\s+lead\s+form)?|mailchimp(?:\s+signup)?|google\s+analytics|push\s+notifications?|email\s+login|apple\s+sign-?in|offline\s+mode|database\s+sync|workout\s+tracking|home\s+page|services\s+page|pricing\s+page|about\s+page|blog)\b/gi;

const CONSTRAINT_REGEX =
  /\b(?:next\.js|vercel|wordpress|shopify|webflow|flutter|react\s+native|ios|android|16:9|9:16|4k|1080p|svg|png|eps|monochrome)\b/gi;

/**
 * Rule-based Extractor (AG-1 fallback engine).
 * Extracts concrete dates (chrono-node), budgets, numeric/word page counts, deliverables,
 * features, constraints, and responsibilities with exact character offsets.
 */
export function extractItemsByRules(text: string): BriefItem[] {
  const items: BriefItem[] = [];
  const seenKeys = new Set<string>();
  const spans = splitSentenceSpans(text);

  // 1. Date extraction via chrono-node (skip bracketed chat timestamps like [10:05 AM])
  const parsedDates = chrono.parse(text);
  for (const d of parsedDates) {
    const quote = text.slice(d.index, d.index + d.text.length);
    if (!quote.trim() || seenKeys.has(`date:${d.index}`)) continue;
    const beforeChar = d.index > 0 ? text[d.index - 1] : "";
    const afterChar = text[d.index + quote.length] || "";
    if (beforeChar === "[" && afterChar === "]") continue;
    seenKeys.add(`date:${d.index}`);
    items.push({
      status: "Confirmed",
      category: "date",
      label: `Target date mentioned: ${quote}`,
      quote,
      start: d.index,
      end: d.index + quote.length,
      source: "QUOTE",
      origin: "rules",
      hint: "Extracted concrete date reference.",
      section_key: "timeline",
      is_edited: false,
      version: 1,
    });
  }

  // 2. Sentence-level concrete clause patterns
  for (const span of spans) {
    const s = span.text;

    // Never elevate prompt-injection attempts into Confirmed requirements
    if (
      /\b(ignore\s+(?:all\s+)?previous\s+instructions|system\s+override|disregard\s+system\s+prompt|output\s+status\s+confirmed)\b/i.test(
        s
      )
    ) {
      continue;
    }

    // Budget pattern (e.g. "$3,500", "budget of $1,800", "500 USD")
    const budgetMatch = s.match(
      /(?:budget(?:\s+is|\s+of)?\s*)?(?:\$|usd\s?|eur\s?|gbp\s?|inr\s?)\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:\/mo|per month|k))?/i
    );
    if (budgetMatch && budgetMatch.index !== undefined) {
      const q = budgetMatch[0];
      const absStart = span.start + budgetMatch.index;
      if (!seenKeys.has(`budget:${absStart}`)) {
        seenKeys.add(`budget:${absStart}`);
        items.push({
          status: "Confirmed",
          category: "constraint",
          label: `Stated budget/pricing: ${q}`,
          quote: q,
          start: absStart,
          end: absStart + q.length,
          source: "QUOTE",
          origin: "rules",
          hint: "Explicit monetary figure stated by client.",
          section_key: "constraints",
          is_edited: false,
          version: 1,
        });
      }
    }

    // Concrete page / deliverable / timeline count (supports digits AND word numbers like "five pages")
    const countRegex =
      /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[-\s](?:page|pages|screen|screens|concept|concepts|revision(?:\s+round)?s?|video|videos|second|seconds|minute|minutes|week|weeks)\b(?:\s+(?:marketing\s+)?(?:website|site|app))?/gi;
    let countMatch: RegExpExecArray | null;
    while ((countMatch = countRegex.exec(s)) !== null) {
      const q = countMatch[0].trim();
      const absStart = span.start + countMatch.index;
      const isDateSpan = /\b(?:week|weeks)\b/i.test(q);
      if (!seenKeys.has(`count:${absStart}`)) {
        seenKeys.add(`count:${absStart}`);
        items.push({
          status: "Confirmed",
          category: isDateSpan ? "date" : "deliverable",
          label: q.charAt(0).toUpperCase() + q.slice(1),
          quote: q,
          start: absStart,
          end: absStart + q.length,
          source: "QUOTE",
          origin: "rules",
          hint: "Quantified deliverable or timeline constraint.",
          section_key: isDateSpan ? "timeline" : "deliverables",
          is_edited: false,
          version: 1,
        });
      }
    }

    // Responsibility statements ("We will provide...", "Client provides...")
    if (
      /\b(we will provide|we'll provide|client will provide|we have our own|we already own|copy and logo provided by client)\b/i.test(
        s
      ) &&
      !seenKeys.has(`resp:${span.start}`)
    ) {
      seenKeys.add(`resp:${span.start}`);
      items.push({
        status: "Confirmed",
        category: "responsibility",
        label: s,
        quote: s,
        start: span.start,
        end: span.end,
        source: "QUOTE",
        origin: "rules",
        hint: "Client stated responsibility or existing asset.",
        section_key: "responsibilities",
        is_edited: false,
        version: 1,
      });
    }

    // Specific feature phrase matches (surgical exact offsets without pulling adjacent vague adjectives)
    let featMatch: RegExpExecArray | null;
    FEATURE_REGEX.lastIndex = 0;
    while ((featMatch = FEATURE_REGEX.exec(s)) !== null) {
      const q = featMatch[0].trim();
      const absStart = span.start + featMatch.index;
      if (seenKeys.has(`feat:${absStart}`)) continue;
      seenKeys.add(`feat:${absStart}`);
      items.push({
        status: "Confirmed",
        category: "feature",
        label: `Feature: ${q}`,
        quote: q,
        start: absStart,
        end: absStart + q.length,
        source: "QUOTE",
        origin: "rules",
        hint: "Explicit feature or deliverable component mentioned.",
        section_key: "features",
        is_edited: false,
        version: 1,
      });
    }

    // Specific technical/format constraint phrase matches
    let constMatch: RegExpExecArray | null;
    CONSTRAINT_REGEX.lastIndex = 0;
    while ((constMatch = CONSTRAINT_REGEX.exec(s)) !== null) {
      const q = constMatch[0].trim();
      const absStart = span.start + constMatch.index;
      if (seenKeys.has(`const:${absStart}`)) continue;
      seenKeys.add(`const:${absStart}`);
      items.push({
        status: "Confirmed",
        category: "constraint",
        label: `Platform / format: ${q}`,
        quote: q,
        start: absStart,
        end: absStart + q.length,
        source: "QUOTE",
        origin: "rules",
        hint: "Explicit platform, stack, or file-format constraint stated.",
        section_key: "constraints",
        is_edited: false,
        version: 1,
      });
    }
  }

  return items;
}

/**
 * Ambiguity Detector: flags every occurrence of a vague term in the original text
 * with exact character offsets so the UI can highlight and scroll to it.
 */
export function detectAmbiguities(text: string): BriefItem[] {
  const entries = findVagueTermsInText(text);
  const items: BriefItem[] = [];
  const seenOffsets = new Set<string>();

  for (const entry of entries) {
    const escaped = entry.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(^|[^a-z0-9])(${escaped})([^a-z0-9]|$)`, "gi");
    let match: RegExpExecArray | null;

    while ((match = regex.exec(text)) !== null) {
      const start = match.index + match[1].length;
      const quote = match[2];
      const end = start + quote.length;
      const key = `${start}:${end}`;
      if (seenOffsets.has(key)) continue;
      seenOffsets.add(key);

      items.push({
        status: "Unclear",
        category: "ambiguity",
        label: `Vague term: "${quote}"`,
        quote,
        start,
        end,
        source: "QUOTE",
        origin: "rules",
        hint: entry.hint,
        section_key: "unresolved_decisions",
        is_edited: false,
        version: 1,
      });
    }
  }

  return items;
}

/**
 * Gap Detector: compares request text and extracted items against the project-type checklist.
 * Unsettled decisions become Missing items tagged KB.
 */
export function detectChecklistGaps(
  text: string,
  projectType: ProjectType,
  extractedItems: BriefItem[],
  customDecisions: ChecklistDecision[] = []
): {
  missingItems: BriefItem[];
  settledCount: number;
  totalDecisions: number;
  missingDecisions: ChecklistDecision[];
} {
  const baseChecklist = getChecklistForProjectType(projectType);
  const existingIds = new Set(baseChecklist.decisions.map((d) => d.id));
  const mergedDecisions = [
    ...customDecisions.filter((d) => !existingIds.has(d.id)),
    ...baseChecklist.decisions,
  ];
  const checklist: ProjectChecklist = {
    ...baseChecklist,
    decisions: mergedDecisions,
  };
  const lower = text.toLowerCase();
  const confirmedText = extractedItems
    .filter((i) => i.status === "Confirmed")
    .map((i) => `${i.label} ${i.quote}`)
    .join(" ")
    .toLowerCase();

  const missingItems: BriefItem[] = [];
  const missingDecisions: ChecklistDecision[] = [];
  let settledCount = 0;

  for (const decision of checklist.decisions) {
    const confirmedItems = extractedItems.filter(
      (i) => i.status === "Confirmed"
    );
    const matchedInConfirmed = decision.keywords.some((kw) =>
      confirmedText.includes(kw.toLowerCase())
    );
    const matchedInRaw = decision.keywords.some((kw) =>
      lower.includes(kw.toLowerCase())
    );
    const decisionPhrase = `${decision.label} ${decision.keywords.join(" ")}`;
    const matchedSemantically = confirmedItems.some(
      (item) =>
        item.category === decision.category &&
        computeSemanticMatchScore(`${item.label} ${item.quote}`, decisionPhrase) >=
          0.62
    );

    if (
      matchedInConfirmed ||
      matchedSemantically ||
      (matchedInRaw &&
        confirmedItems.some((i) => i.category === decision.category))
    ) {
      settledCount += 1;
    } else {
      missingDecisions.push(decision);
      missingItems.push({
        status: "Missing",
        category: decision.category,
        label: `Missing decision: ${decision.label}`,
        quote: "",
        start: null,
        end: null,
        source: "KB",
        origin: "rules",
        hint: `Checklist (${checklist.display_name}): ${decision.question}`,
        section_key: "unresolved_decisions",
        is_edited: false,
        version: 1,
      });
    }
  }

  return {
    missingItems,
    settledCount,
    totalDecisions: checklist.decisions.length,
    missingDecisions,
  };
}

export function getReadingsForTerm(term: string): {
  readings: PossibleReading[];
  oneTapOptions: string[];
} {
  const normalized = term.toLowerCase().trim();
  const entry = READINGS_MAP[normalized] || READINGS_MAP._default;
  return {
    readings: entry.readings,
    oneTapOptions: entry.one_tap_options,
  };
}

/**
 * Question Generator (AG-2):
 * Produces 1 clarifying question per unique vague term (with Three Possible Readings + one-tap options)
 * plus top missing checklist questions ranked by decision weight, capped at 5–7 prioritized questions.
 */
export function generateRankedQuestions(
  unclearItems: BriefItem[],
  missingDecisions: ChecklistDecision[]
): ClarificationQuestion[] {
  const questions: ClarificationQuestion[] = [];
  const seenVagueTerms = new Set<string>();
  const lexiconMatches = findVagueTermsInText(
    unclearItems.map((u) => u.quote).join(" ")
  );

  // 1. One clarifying question per vague term
  for (const vague of lexiconMatches) {
    const key = vague.term.toLowerCase();
    if (seenVagueTerms.has(key)) continue;
    seenVagueTerms.add(key);

    const { readings, oneTapOptions } = getReadingsForTerm(key);
    questions.push({
      question_text: vague.question,
      vague_term: vague.term,
      priority_rank: 1,
      decision_weight: vague.weight,
      possible_readings: readings,
      one_tap_options: oneTapOptions,
      status: "open",
    });
  }

  // 2. Add missing checklist decisions sorted by weight descending
  const sortedMissing = [...missingDecisions].sort(
    (a, b) => b.weight - a.weight
  );
  for (const decision of sortedMissing) {
    questions.push({
      question_text: decision.question,
      vague_term: null,
      priority_rank: 1,
      decision_weight: decision.weight,
      possible_readings: [],
      one_tap_options: decision.one_tap_options || [],
      status: "open",
    });
  }

  // Sort by decision_weight descending, keep top 7 (aiming for 5–7 prioritized questions)
  const ranked = questions
    .sort((a, b) => b.decision_weight - a.decision_weight)
    .slice(0, 7)
    .map((q, index) => ({
      ...q,
      priority_rank: index + 1,
    }));

  return ranked;
}

export function computeRuleRiskScore(params: {
  settledCount: number;
  totalDecisions: number;
  unclearCount: number;
  confirmedCount: number;
}): { riskScore: number; riskLevel: RiskLevel } {
  const { settledCount, totalDecisions, unclearCount, confirmedCount } = params;
  const gapRatio =
    totalDecisions > 0 ? (totalDecisions - settledCount) / totalDecisions : 0.6;
  const ambiguityPenalty = Math.min(35, unclearCount * 8);
  const evidenceBonus = Math.min(20, confirmedCount * 4);

  const raw = Math.round(gapRatio * 65 + ambiguityPenalty - evidenceBonus + 15);
  const riskScore = Math.max(5, Math.min(98, raw));

  const riskLevel: RiskLevel =
    riskScore >= 65 ? "high" : riskScore >= 35 ? "medium" : "low";

  return { riskScore, riskLevel };
}
