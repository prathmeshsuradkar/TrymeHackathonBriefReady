/**
 * Multi-Turn Email & Chat Thread Parser (Improvement 2)
 *
 * Parses Slack/WhatsApp/Email threads into attributed speaker turns while preserving
 * exact character offsets [start, end] against canonicalText so The Skeptic and
 * HighlightedRequestPanel remain 100% offset-accurate.
 */

export type SpeakerRole = "client" | "developer" | "unknown";

export interface ThreadMessage {
  index: number;
  speaker: string;
  role: SpeakerRole;
  timestamp_label?: string;
  body: string;
  start: number;
  end: number;
  body_start: number;
  body_end: number;
  is_quoted_reply: boolean;
}

export interface ThreadContradiction {
  kind: "numeric" | "budget" | "stack";
  earlier_turn: number;
  later_turn: number;
  earlier_speaker: string;
  later_speaker: string;
  earlier_value: string;
  later_value: string;
  question: string;
  summary: string;
}

export interface ThreadAnalysis {
  is_thread: boolean;
  format: "chat" | "email" | "single";
  message_count: number;
  speakers: string[];
  messages: ThreadMessage[];
  contradictions: ThreadContradiction[];
}

function classifySpeakerRole(rawSpeaker: string): SpeakerRole {
  const s = rawSpeaker.toLowerCase().trim();
  if (
    /\b(dev|developer|agency|freelancer|designer|engineer|contractor|me|us|our team)\b/.test(
      s
    ) ||
    s === "you"
  ) {
    return "developer";
  }
  if (
    /\b(client|customer|founder|owner|buyer|stakeholder|lead)\b/.test(s) ||
    s.length >= 2
  ) {
    return "client";
  }
  return "unknown";
}

interface TurnHeaderMatch {
  lineStart: number;
  lineEnd: number;
  bodyStartInLine: number;
  speaker: string;
  timestamp_label?: string;
  format: "chat" | "email";
}

function matchTurnHeader(
  line: string,
  lineStart: number
): TurnHeaderMatch | null {
  // Pattern 1: [10:15 AM] Maya (Client): message
  const bracketChat = line.match(
    /^\[([^\]]{2,32})\]\s*([A-Za-z][A-Za-z0-9 ._()/-]{1,40}):\s*(.*)$/
  );
  if (bracketChat) {
    const prefixLen = line.length - bracketChat[3].length;
    return {
      lineStart,
      lineEnd: lineStart + line.length,
      bodyStartInLine: prefixLen,
      speaker: bracketChat[2].trim(),
      timestamp_label: bracketChat[1].trim(),
      format: "chat",
    };
  }

  // Pattern 2: WhatsApp export: 12/13/26, 9:42 AM - Maya: message
  const whatsappChat = line.match(
    /^(\d{1,2}\/\d{1,2}\/\d{2,4},?\s*\d{1,2}:\d{2}(?:\s*[APap][Mm])?)\s*[-–]\s*([A-Za-z][A-Za-z0-9 ._()/-]{1,40}):\s*(.*)$/
  );
  if (whatsappChat) {
    const prefixLen = line.length - whatsappChat[3].length;
    return {
      lineStart,
      lineEnd: lineStart + line.length,
      bodyStartInLine: prefixLen,
      speaker: whatsappChat[2].trim(),
      timestamp_label: whatsappChat[1].trim(),
      format: "chat",
    };
  }

  // Pattern 3: Email header: From: Maya <...> or On Mon, Dec 12, Maya wrote:
  const emailFrom = line.match(/^From:\s*([^<\n]{2,50})(?:<[^>]+>)?\s*$/i);
  if (emailFrom) {
    return {
      lineStart,
      lineEnd: lineStart + line.length,
      bodyStartInLine: line.length,
      speaker: emailFrom[1].trim(),
      format: "email",
    };
  }

  const emailWrote = line.match(
    /^On\s+(.{4,45}),\s*([A-Za-z][A-Za-z0-9 ._()/-]{1,40})\s+wrote:\s*$/i
  );
  if (emailWrote) {
    return {
      lineStart,
      lineEnd: lineStart + line.length,
      bodyStartInLine: line.length,
      speaker: emailWrote[2].trim(),
      timestamp_label: emailWrote[1].trim(),
      format: "email",
    };
  }

  // Pattern 4: Simple speaker prefix: "Client (Maya): ..." or "Sarah:" / "Developer:"
  const simplePrefix = line.match(
    /^([A-Za-z][A-Za-z0-9 ._-]{1,28}(?:\s*\([^)]{2,20}\))?):\s+(.*)$/
  );
  if (simplePrefix) {
    const candidate = simplePrefix[1].trim();
    // Avoid matching normal field labels like "Budget:" or "Note:" unless multi-turn
    const ignoredLabels = new Set([
      "note",
      "budget",
      "timeline",
      "deadline",
      "subject",
      "re",
      "fw",
      "fwd",
      "date",
      "to",
      "cc",
      "url",
      "link",
      "pages",
      "features",
    ]);
    if (!ignoredLabels.has(candidate.toLowerCase())) {
      const prefixLen = line.length - simplePrefix[2].length;
      return {
        lineStart,
        lineEnd: lineStart + line.length,
        bodyStartInLine: prefixLen,
        speaker: candidate,
        format: "chat",
      };
    }
  }

  return null;
}

function detectThreadContradictions(
  messages: ThreadMessage[]
): ThreadContradiction[] {
  const contradictions: ThreadContradiction[] = [];
  const clientTurns = messages.filter(
    (m) => m.role !== "developer" && !m.is_quoted_reply && m.body.trim().length > 0
  );
  if (clientTurns.length < 2) return contradictions;

  const seenKeys = new Set<string>();

  // 1. Numeric scope changes across turns (pages, screens, weeks, revisions, concepts)
  const unitRegex =
    /\b(\d+)[\s-]*(page|pages|screen|screens|week|weeks|day|days|revision|revisions|concept|concepts)\b/gi;
  const firstByUnit = new Map<string, { turn: ThreadMessage; count: string; raw: string }>();

  for (const turn of clientTurns) {
    for (const match of turn.body.matchAll(unitRegex)) {
      const count = match[1];
      const unit = match[2].toLowerCase().replace(/s$/, "");
      const prev = firstByUnit.get(unit);
      if (prev && prev.count !== count && prev.turn.index !== turn.index) {
        const key = `num:${unit}:${prev.count}->${count}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          contradictions.push({
            kind: "numeric",
            earlier_turn: prev.turn.index,
            later_turn: turn.index,
            earlier_speaker: prev.turn.speaker,
            later_speaker: turn.speaker,
            earlier_value: prev.raw,
            later_value: match[0],
            summary: `Turn ${prev.turn.index} (${prev.turn.speaker}) stated "${prev.raw}", while Turn ${turn.index} (${turn.speaker}) stated "${match[0]}".`,
            question: `In Turn ${prev.turn.index} you mentioned "${prev.raw}", and in Turn ${turn.index} you mentioned "${match[0]}". Which ${unit} count is final?`,
          });
        }
      } else if (!prev) {
        firstByUnit.set(unit, { turn, count, raw: match[0] });
      }
    }
  }

  // 2. Budget changes across turns
  let firstBudget: { turn: ThreadMessage; amt: string; raw: string } | null = null;
  for (const turn of clientTurns) {
    const budgetMatch = turn.body.match(/\$\s?([\d,]+(?:\.\d{1,2})?)/);
    if (budgetMatch) {
      const cleanRaw = budgetMatch[0].replace(/[,.;:!?]+$/, "");
      const amt = budgetMatch[1].replace(/,/g, "").replace(/\.$/, "");
      if (
        firstBudget &&
        firstBudget.amt !== amt &&
        firstBudget.turn.index !== turn.index
      ) {
        const key = `budget:${firstBudget.amt}->${amt}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          contradictions.push({
            kind: "budget",
            earlier_turn: firstBudget.turn.index,
            later_turn: turn.index,
            earlier_speaker: firstBudget.turn.speaker,
            later_speaker: turn.speaker,
            earlier_value: firstBudget.raw,
            later_value: cleanRaw,
            summary: `Turn ${firstBudget.turn.index} (${firstBudget.turn.speaker}) mentioned budget ${firstBudget.raw}, while Turn ${turn.index} (${turn.speaker}) mentioned ${cleanRaw}.`,
            question: `Earlier in the thread budget was ${firstBudget.raw}, and later ${cleanRaw}. Which budget cap should the brief lock?`,
          });
        }
      } else if (!firstBudget) {
        firstBudget = { turn, amt, raw: cleanRaw };
      }
    }
  }

  // 3. Platform / stack contradictions across turns
  const stackRegex =
    /\b(wordpress|shopify|webflow|next\.js|flutter|react native)\b/i;
  let firstStack: { turn: ThreadMessage; stack: string } | null = null;
  for (const turn of clientTurns) {
    const stackMatch = turn.body.match(stackRegex);
    if (stackMatch) {
      const stack = stackMatch[1];
      if (
        firstStack &&
        firstStack.stack.toLowerCase() !== stack.toLowerCase() &&
        firstStack.turn.index !== turn.index
      ) {
        const key = `stack:${firstStack.stack.toLowerCase()}->${stack.toLowerCase()}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          contradictions.push({
            kind: "stack",
            earlier_turn: firstStack.turn.index,
            later_turn: turn.index,
            earlier_speaker: firstStack.turn.speaker,
            later_speaker: turn.speaker,
            earlier_value: firstStack.stack,
            later_value: stack,
            summary: `Turn ${firstStack.turn.index} (${firstStack.turn.speaker}) requested ${firstStack.stack}, while Turn ${turn.index} (${turn.speaker}) switched to ${stack}.`,
            question: `The thread mentions both ${firstStack.stack} (Turn ${firstStack.turn.index}) and ${stack} (Turn ${turn.index}). Which platform should we use?`,
          });
        }
      } else if (!firstStack) {
        firstStack = { turn, stack };
      }
    }
  }

  return contradictions;
}

/**
 * Parses multi-turn email or chat threads with exact character offsets in canonicalText.
 */
export function parseConversationThread(canonicalText: string): ThreadAnalysis {
  const lines = canonicalText.split("\n");
  const headerMatches: TurnHeaderMatch[] = [];

  let offset = 0;
  for (const line of lines) {
    const m = matchTurnHeader(line, offset);
    if (m) {
      headerMatches.push(m);
    }
    offset += line.length + 1; // +1 for '\n'
  }

  if (headerMatches.length < 2) {
    return {
      is_thread: false,
      format: "single",
      message_count: 1,
      speakers: [],
      messages: [],
      contradictions: [],
    };
  }

  const messages: ThreadMessage[] = [];
  for (let i = 0; i < headerMatches.length; i++) {
    const cur = headerMatches[i];
    const nextStart =
      i + 1 < headerMatches.length
        ? headerMatches[i + 1].lineStart
        : canonicalText.length;

    const bodyStart = Math.min(nextStart, cur.lineStart + cur.bodyStartInLine);
    const rawSlice = canonicalText.slice(bodyStart, nextStart);
    const bodyTrimmed = rawSlice.trim();
    const isQuoted = bodyTrimmed
      .split("\n")
      .every((l) => l.trim() === "" || l.trim().startsWith(">"));

    messages.push({
      index: i + 1,
      speaker: cur.speaker,
      role: classifySpeakerRole(cur.speaker),
      timestamp_label: cur.timestamp_label,
      body: bodyTrimmed,
      start: cur.lineStart,
      end: nextStart,
      body_start: bodyStart,
      body_end: nextStart,
      is_quoted_reply: isQuoted && bodyTrimmed.length > 0,
    });
  }

  const speakers = Array.from(new Set(messages.map((m) => m.speaker)));
  const hasEmail = headerMatches.some((h) => h.format === "email");
  const contradictions = detectThreadContradictions(messages);

  return {
    is_thread: true,
    format: hasEmail ? "email" : "chat",
    message_count: messages.length,
    speakers,
    messages,
    contradictions,
  };
}
