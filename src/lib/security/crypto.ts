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

