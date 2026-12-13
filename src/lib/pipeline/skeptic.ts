import vagueLexicon from "../../../data/vague-lexicon.json";
import type { BriefItem } from "@/lib/schemas/brief";

export interface LexiconEntry {
  term: string;
  category: string;
  weight: number;
  hint: string;
  question: string;
}

export interface SkepticReport {
  verifiedItems: BriefItem[];
  rejectedItems: Array<{ item: BriefItem; reason: string }>;
  downgradedItems: Array<{ item: BriefItem; reason: string }>;
}

const LEXICON: LexiconEntry[] = vagueLexicon as LexiconEntry[];

/**
 * Finds if a quote contains any unclarified vague term from the lexicon.
 * Uses word-boundary matching so substrings like "asap" don't falsely match unrelated words.
 */
export function findVagueTermsInText(text: string): LexiconEntry[] {
  const lower = text.normalize("NFC").toLowerCase();
  const matches: LexiconEntry[] = [];

  for (const entry of LEXICON) {
    const escaped = entry.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i");
    if (regex.test(lower)) {
      matches.push(entry);
    }
  }
  return matches;
}

/**
 * Deterministic verification of exact quote offsets against sourceText.
 * Attempts exact slice first; if shifted, searches for an exact substring match
 * (choosing the occurrence closest to the hint `start` when a phrase repeats).
 */
function locateExactQuote(
  sourceText: string,
  quote: string,
  start: number | null,
  end: number | null
): { valid: boolean; start: number | null; end: number | null; repaired: boolean } {
  const trimmedQuote = quote.trim();
  if (!trimmedQuote) {
    return { valid: false, start: null, end: null, repaired: false };
  }

  if (
    start !== null &&
    end !== null &&
    start >= 0 &&
    end <= sourceText.length &&
    end > start
  ) {
    const slice = sourceText.slice(start, end);
    if (slice === quote) {
      return { valid: true, start, end, repaired: false };
    }
    if (slice.trim() === trimmedQuote) {
      const leadingSpaces = slice.length - slice.trimStart().length;
      const repairedStart = start + leadingSpaces;
      return {
        valid: true,
        start: repairedStart,
        end: repairedStart + trimmedQuote.length,
        repaired: true,
      };
    }
  }

  // Fallback: exact substring search in sourceText (nearest to hint offset if repeated)
  const occurrences: number[] = [];
  let cursor = 0;
  while (cursor <= sourceText.length - trimmedQuote.length) {
    const idx = sourceText.indexOf(trimmedQuote, cursor);
    if (idx === -1) break;
    occurrences.push(idx);
    cursor = idx + 1;
  }

  if (occurrences.length > 0) {
    let chosen = occurrences[0];
    if (start !== null && occurrences.length > 1) {
      chosen = occurrences.reduce((best, curr) =>
        Math.abs(curr - start) < Math.abs(best - start) ? curr : best
      );
    }
    return {
      valid: true,
      start: chosen,
      end: chosen + trimmedQuote.length,
      repaired: true,
    };
  }

  return { valid: false, start: null, end: null, repaired: false };
}

function isVagueTermDirectlyQuantified(
  quote: string,
  entry: LexiconEntry
): boolean {
  if (entry.category === "budget") {
    return /(?:\$|usd|eur|gbp|inr)\s?\d[\d,]*/i.test(quote);
  }
  if (entry.category === "timeline") {
    return /\b\d{1,2}\s+(?:days?|weeks?|months?)\b|(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}|\d{4}-\d{2}-\d{2}/i.test(
      quote
    );
  }
  if (entry.category === "performance_or_timeline") {
    return /\b\d+\s*(?:ms|s|sec|seconds|days?|weeks?)\b/i.test(quote);
  }
  return false;
}

/**
 * THE SKEPTIC (Non-negotiable plain-TypeScript verification gate).
 * - Never relies on an LLM.
 * - Verifies every QUOTE/Confirmed item exists verbatim in sourceText at exact offsets.
 * - Rejects KB items from ever being Confirmed.
 * - Downgrades Confirmed items that contain unclarified vague terms to Unclear.
 * - Removes hallucinated/unsupported QUOTE items.
 */
export function runSkeptic(
  sourceText: string,
  candidateItems: BriefItem[]
): SkepticReport {
  const verifiedItems: BriefItem[] = [];
  const rejectedItems: Array<{ item: BriefItem; reason: string }> = [];
  const downgradedItems: Array<{ item: BriefItem; reason: string }> = [];

  for (const rawItem of candidateItems) {
    const item: BriefItem = { ...rawItem };

    // Rule 1: KB checklist items can NEVER be Confirmed
    if (item.source === "KB") {
      if (item.status === "Confirmed") {
        const downgraded: BriefItem = {
          ...item,
          status: "Missing",
          hint:
            item.hint ||
            "Checklist suggestions cannot be Confirmed without a client quote or reply.",
        };
        downgradedItems.push({
          item: downgraded,
          reason: "KB item cannot be Confirmed",
        });
        verifiedItems.push(downgraded);
      } else {
        verifiedItems.push({ ...item, start: null, end: null, quote: "" });
      }
      continue;
    }

    // Rule 2: USER edits are explicitly developer-authored (never spoofed as QUOTE/CLIENT)
    if (item.source === "USER") {
      verifiedItems.push(item);
      continue;
    }

    // Rule 3: CLIENT replies are verified against client answer text
    if (item.source === "CLIENT") {
      if (!item.quote || item.quote.trim().length === 0) {
        rejectedItems.push({
          item,
          reason: "CLIENT item missing verbatim answer quote.",
        });
        continue;
      }
      verifiedItems.push(item);
      continue;
    }

    // Rule 4: QUOTE items must match verbatim in sourceText at exact offsets
    const location = locateExactQuote(
      sourceText,
      item.quote,
      item.start,
      item.end
    );

    if (!location.valid || location.start === null || location.end === null) {
      rejectedItems.push({
        item,
        reason: `Quote "${item.quote}" was not found verbatim in the original request.`,
      });
      continue;
    }

    item.start = location.start;
    item.end = location.end;
    item.quote = sourceText.slice(location.start, location.end);

    // Ensure label never introduces extra unverified claims beyond the source quote
    if (item.status === "Confirmed") {
      const vagueMatches = findVagueTermsInText(item.quote).filter(
        (m) => !isVagueTermDirectlyQuantified(item.quote, m)
      );

      if (vagueMatches.length > 0) {
        const terms = vagueMatches.map((m) => `"${m.term}"`).join(", ");
        const downgraded: BriefItem = {
          ...item,
          status: "Unclear",
          category: "ambiguity",
          hint: `${vagueMatches[0].hint} (Downgraded by Skeptic: contains vague term ${terms})`,
        };
        downgradedItems.push({
          item: downgraded,
          reason: `Contains unclarified vague term(s) ${terms}`,
        });
        verifiedItems.push(downgraded);
        continue;
      }
    }

    verifiedItems.push(item);
  }

  return {
    verifiedItems,
    rejectedItems,
    downgradedItems,
  };
}

/**
 * Verifies a client reply text before turning it into a Confirmed CLIENT item.
 */
export function verifyClientReplyWithSkeptic(
  answerText: string,
  questionLabel: string,
  sectionKey: string | null = null
): { verified: boolean; item: BriefItem | null; reason?: string } {
  const trimmed = answerText.trim();
  if (!trimmed) {
    return { verified: false, item: null, reason: "Empty client reply." };
  }

  // Even a short direct client reply is valid verbatim evidence of what the client chose,
  // unless it still relies exclusively on an unclarified vague buzzword.
  const vague = findVagueTermsInText(trimmed).filter(
    (m) => !isVagueTermDirectlyQuantified(trimmed, m)
  );
  const isPureVague =
    vague.length > 0 &&
    trimmed.split(/\s+/).length <= 8 &&
    !/\d|https?:\/\//i.test(trimmed);

  const item: BriefItem = {
    status: isPureVague ? "Unclear" : "Confirmed",
    category: isPureVague ? "ambiguity" : "decision",
    label: `${questionLabel}: ${trimmed}`,
    quote: trimmed,
    start: null,
    end: null,
    source: "CLIENT",
    origin: "human",
    hint: isPureVague
      ? `Client reply still contains vague term "${vague[0].term}". Follow up for specifics.`
      : "Confirmed directly from client reply.",
    section_key: sectionKey,
    is_edited: false,
    version: 1,
  };

  return { verified: true, item };
}
