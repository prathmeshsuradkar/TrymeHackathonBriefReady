import crypto from "crypto";

/**
 * Generates a cryptographically random URL-safe share token (192 bits of entropy)
 * and its SHA-256 hex hash for safe database storage.
 */
export function generateShareToken(): {
  rawCode: string;
  codeHash: string;
  codePrefix: string;
} {
  const rawCode = crypto.randomBytes(24).toString("base64url");
  const codeHash = hashToken(rawCode);
  const codePrefix = rawCode.slice(0, 6);
  return { rawCode, codeHash, codePrefix };
}

export function hashToken(rawCode: string): string {
  return crypto.createHash("sha256").update(rawCode).digest("hex");
}

export function hashTextForCache(text: string, projectType: string): string {
  return crypto
    .createHash("sha256")
    .update(`${projectType}::${text}`)
    .digest("hex");
}

/**
 * Computes a deterministic SHA-256 hex digest of a brief's agreed content
 * (title, version, brief_sections, and confirmed items) for the printable
 * Agreement Certificate. IP-free and privacy-safe.
 */
export function computeBriefContentHash(payload: {
  briefId: string;
  title: string;
  version: number;
  briefSections: unknown;
  confirmedItems: Array<{ label: string; quote: string; source: string }>;
}): string {
  const canonical = JSON.stringify({
    brief_id: payload.briefId,
    title: payload.title,
    version: payload.version,
    brief_sections: payload.briefSections,
    confirmed_items: payload.confirmedItems
      .map((i) => ({ label: i.label, quote: i.quote, source: i.source }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  });
  return crypto.createHash("sha256").update(canonical, "utf8").digest("hex");
}

