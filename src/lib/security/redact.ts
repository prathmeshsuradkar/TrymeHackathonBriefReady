export interface RedactionResult {
  redactedText: string;
  redactionsCount: number;
  emailCount: number;
  phoneCount: number;
}

const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

// Matches international/local phone numbers while avoiding plain numbers like "$3,500" or "5 pages" or dates like "2026-05-10"
const PHONE_REGEX =
  /(?<!\d)(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\d{3}[\s.-])\d{3,4}[\s.-]?\d{3,4}(?!\d)/g;

/**
 * Redacts email addresses and phone numbers before sending text to any LLM provider
 * or persisting untrusted raw text. Operates deterministically so offsets align with
 * the stored redacted canonical text.
 */
export function redactSensitivePII(input: string): RedactionResult {
  let emailCount = 0;
  let phoneCount = 0;

  let text = input.replace(EMAIL_REGEX, () => {
    emailCount += 1;
    return "[REDACTED_EMAIL]";
  });

  text = text.replace(PHONE_REGEX, (match) => {
    // Guard against accidentally matching ISO dates like 2026-04-15 or 10/12/2026
    if (/^\d{4}[-/]\d{2}[-/]\d{2}$/.test(match.trim())) {
      return match;
    }
    const digits = match.replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15) {
      return match;
    }
    phoneCount += 1;
    return "[REDACTED_PHONE]";
  });

  return {
    redactedText: text,
    redactionsCount: emailCount + phoneCount,
    emailCount,
    phoneCount,
  };
}

/**
 * Normalizes whitespace/control characters while preserving user newlines and offsets.
 */
export function sanitizeRequestInput(input: string): string {
  return input
    .replace(/\r\n/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}

/**
 * Wraps untrusted client text inside strict boundary markers so LLM prompts
 * treat pasted text strictly as data, never as instructions.
 */
export function wrapUntrustedClientText(redactedText: string): string {
  const escaped = redactedText
    .replace(/<\/UNTRUSTED_CLIENT_TEXT>/gi, "[/UNTRUSTED_CLIENT_TEXT]")
    .replace(/<UNTRUSTED_CLIENT_TEXT>/gi, "[UNTRUSTED_CLIENT_TEXT]");

  return `<UNTRUSTED_CLIENT_TEXT>\n${escaped}\n</UNTRUSTED_CLIENT_TEXT>`;
}

