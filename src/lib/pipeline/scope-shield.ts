import { splitSentenceSpans } from "@/lib/pipeline/rules-engine";
import { findVagueTermsInText } from "@/lib/pipeline/skeptic";
import { computeSemanticMatchScore } from "@/lib/ml/semantic";
import type { BriefItem, BriefSections } from "@/lib/schemas/brief";

export interface ContradictionCheckResult {
  hasContradiction: boolean;
  conflictingItemLabel?: string;
  note?: string;
}

/**
 * Detects numeric or categorical contradictions between a new client reply
 * and previously Confirmed items (e.g., "5 pages" vs "10 pages", "$2,000" vs "$5,000").
 */
export function detectReplyContradiction(
  newAnswer: string,
  confirmedItems: BriefItem[]
): ContradictionCheckResult {
  const newNumbers = newAnswer.match(/\b(\d+)\s*(page|pages|screen|screens|week|weeks|concept|concepts|revision|revisions)\b/i);
  if (newNumbers) {
    const newCount = newNumbers[1];
    const unit = newNumbers[2].toLowerCase().replace(/s$/, "");
    for (const item of confirmedItems) {
      if (item.status !== "Confirmed") continue;
      const combined = `${item.label} ${item.quote}`;
      const oldRegex = new RegExp(`\\b(\\d+)[\\s-]*${unit}s?\\b`, "i");
      const oldMatch = combined.match(oldRegex);
      if (oldMatch && oldMatch[1] !== newCount) {
        return {
          hasContradiction: true,
          conflictingItemLabel: item.label,
          note: `Contradiction flagged: earlier confirmed item stated "${oldMatch[0]}", while this reply states "${newNumbers[0]}".`,
        };
      }
    }
  }

  const newBudget = newAnswer.match(/\$\s?([\d,]+)/);
  if (newBudget) {
    const newAmt = newBudget[1].replace(/,/g, "");
    for (const item of confirmedItems) {
      if (item.status !== "Confirmed") continue;
      const oldBudget = `${item.label} ${item.quote}`.match(/\$\s?([\d,]+)/);
      if (oldBudget && oldBudget[1].replace(/,/g, "") !== newAmt) {
        return {
          hasContradiction: true,
          conflictingItemLabel: item.label,
          note: `Budget contradiction flagged: earlier confirmed item stated "$${oldBudget[1]}", while this reply states "$${newBudget[1]}".`,
        };
      }
    }
  }

  return { hasContradiction: false };
}

export interface ScopeShieldItem {
  clause: string;
  classification: "in_scope" | "modified_requirement" | "not_in_confirmed_brief";
  badge: "In confirmed brief" | "Modified requirement" | "Not in the confirmed brief";
  matched_brief_line?: string;
  semantic_similarity?: number;
  match_method?: "exact_token" | "semantic" | "pgvector" | "none";
  reason: string;
}

export interface ScopeShieldResult {
  compared_against_version: number;
  items: ScopeShieldItem[];
  out_of_scope_count: number;
  modified_count: number;
  in_scope_count: number;
  semantic_matches_count?: number;
  pgvector_enabled?: boolean;
  neutral_change_request_note: string;
}

function tokenize(text: string): Set<string> {
  const stopWords = new Set([
    "the",
    "and",
    "for",
    "with",
    "that",
    "this",
    "need",
    "want",
    "also",
    "please",
    "make",
    "sure",
    "can",
    "you",
    "add",
    "our",
    "your",
    "will",
    "from",
    "into",
    "have",
  ]);
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stopWords.has(w))
  );
}

/**
 * Scope Shield (Module 13, BE-11, AG-11):
 * Compares a post-sign-off client message STRICTLY against the locked signed version snapshot.
 * Marks additions "Not in the confirmed brief" and drafts a neutral change-request note
 * requiring developer confirmation before sharing.
 */
export function runScopeShieldComparison(params: {
  signedVersionNumber: number;
  signedSections: BriefSections;
  signedConfirmedItems: BriefItem[];
  newRequestText: string;
  pgvectorMatches?: Record<string, { text: string; similarity: number }>;
}): ScopeShieldResult {
  const {
    signedVersionNumber,
    signedSections,
    signedConfirmedItems,
    newRequestText,
    pgvectorMatches,
  } = params;

  const signedLines = [
    ...signedSections.deliverables,
    ...signedSections.features,
    ...signedSections.constraints,
    ...signedSections.responsibilities,
    ...signedSections.timeline,
    ...signedSections.objectives,
  ]
    .filter((l) => l.source !== "UNRESOLVED")
    .map((l) => l.text);

  const allSignedCorpus = [
    ...signedLines,
    ...signedConfirmedItems.map((i) => `${i.label} ${i.quote}`),
  ];

  const spans = splitSentenceSpans(newRequestText);
  const items: ScopeShieldItem[] = [];
  let semanticMatchesCount = 0;

  for (const span of spans) {
    const clause = span.text;
    const clauseTokens = tokenize(clause);
    if (clauseTokens.size === 0) continue;

    let bestMatchText = "";
    let bestOverlap = 0;
    let bestSemantic = 0;
    let bestSemanticText = "";

    for (const signedText of allSignedCorpus) {
      const signedTokens = tokenize(signedText);
      if (signedTokens.size === 0) continue;
      let shared = 0;
      for (const t of clauseTokens) {
        if (signedTokens.has(t)) shared += 1;
      }
      const overlap = shared / Math.max(1, Math.min(clauseTokens.size, signedTokens.size));
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        bestMatchText = signedText;
      }

      const sem = computeSemanticMatchScore(clause, signedText);
      if (sem > bestSemantic) {
        bestSemantic = sem;
        bestSemanticText = signedText;
      }
    }

    const pgMatch = pgvectorMatches?.[clause];
    if (pgMatch && pgMatch.similarity > bestSemantic) {
      bestSemantic = pgMatch.similarity;
      bestSemanticText = pgMatch.text;
    }

    const effectiveMatchText =
      bestOverlap >= 0.45 ? bestMatchText : bestSemanticText || bestMatchText;
    const similarityPct = Math.round(Math.max(bestOverlap, bestSemantic) * 100);

    // Check if numbers/dates differ against best match (modified requirement)
    const clauseNums = clause.match(/\b\d+\b/g) || [];
    const matchNums = effectiveMatchText.match(/\b\d+\b/g) || [];
    const hasNumericChange =
      (bestOverlap >= 0.45 || bestSemantic >= 0.56) &&
      clauseNums.length > 0 &&
      matchNums.length > 0 &&
      clauseNums.join(",") !== matchNums.join(",");

    const vagueInClause = findVagueTermsInText(clause);

    if (hasNumericChange) {
      items.push({
        clause,
        classification: "modified_requirement",
        badge: "Modified requirement",
        matched_brief_line: effectiveMatchText,
        semantic_similarity: Number(Math.max(bestOverlap, bestSemantic).toFixed(2)),
        match_method: pgMatch ? "pgvector" : bestOverlap >= 0.45 ? "exact_token" : "semantic",
        reason: `Overlaps with signed brief ("${effectiveMatchText}", ${similarityPct}% match) but alters numeric scope/timeline.`,
      });
    } else if (bestOverlap >= 0.55) {
      items.push({
        clause,
        classification: "in_scope",
        badge: "In confirmed brief",
        matched_brief_line: bestMatchText,
        semantic_similarity: Number(Math.max(bestOverlap, bestSemantic).toFixed(2)),
        match_method: "exact_token",
        reason: `Matches requirement already agreed upon in the locked brief (${similarityPct}% overlap).`,
      });
    } else if (bestSemantic >= 0.58) {
      semanticMatchesCount += 1;
      items.push({
        clause,
        classification: "in_scope",
        badge: "In confirmed brief",
        matched_brief_line: effectiveMatchText,
        semantic_similarity: Number(bestSemantic.toFixed(2)),
        match_method: pgMatch ? "pgvector" : "semantic",
        reason: `Semantically matches signed brief requirement ("${effectiveMatchText}", ${Math.round(bestSemantic * 100)}% similarity).`,
      });
    } else {
      items.push({
        clause,
        classification: "not_in_confirmed_brief",
        badge: "Not in the confirmed brief",
        semantic_similarity: Number(Math.max(bestOverlap, bestSemantic).toFixed(2)),
        match_method: "none",
        reason:
          vagueInClause.length > 0
            ? `New request not present in signed v${signedVersionNumber} (also contains vague term "${vagueInClause[0].term}").`
            : `New addition not present in signed v${signedVersionNumber}.`,
      });
    }
  }

  const outOfScope = items.filter(
    (i) => i.classification === "not_in_confirmed_brief"
  );
  const modified = items.filter(
    (i) => i.classification === "modified_requirement"
  );
  const inScope = items.filter((i) => i.classification === "in_scope");

  const changeLines = [
    ...outOfScope.map((o) => `- [New Addition] ${o.clause}`),
    ...modified.map(
      (m) => `- [Scope Adjustment] ${m.clause} (Original: ${m.matched_brief_line})`
    ),
  ];

  const neutralNote =
    changeLines.length > 0
      ? [
          `Hi! Thanks for sharing these updates. I checked your message against our signed Brief (v${signedVersionNumber}).`,
          "",
          `The following item(s) are not included in the current confirmed brief:`,
          ...changeLines,
          "",
          `Before we begin work on these additions, please confirm whether you would like to:`,
          `1. Keep the current signed scope (v${signedVersionNumber}) as agreed, or`,
          `2. Approve a separate Change Request with updated timeline and pricing.`,
          "",
          `(Drafted by BriefReady Scope Shield — review before sending.)`,
        ].join("\n")
      : `All items in this message appear aligned with the confirmed brief (v${signedVersionNumber}).`;

  return {
    compared_against_version: signedVersionNumber,
    items,
    out_of_scope_count: outOfScope.length,
    modified_count: modified.length,
    in_scope_count: inScope.length,
    semantic_matches_count: semanticMatchesCount,
    pgvector_enabled: Boolean(pgvectorMatches && Object.keys(pgvectorMatches).length > 0),
    neutral_change_request_note: neutralNote,
  };
}

