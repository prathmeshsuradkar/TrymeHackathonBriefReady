import crypto from "crypto";
import fs from "fs";
import path from "path";
import { cookies } from "next/headers";
import {
  createServerSupabaseClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { isAdminConfigured } from "@/lib/supabase/admin";
import { AppError } from "@/lib/db/errors";

export interface AuthenticatedDeveloper {
  id: string;
  email: string;
  fullName: string;
  mode: "supabase" | "local";
}

export const LOCAL_AUTH_COOKIE = "briefready_local_dev";
const LOCAL_COOKIE_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

/**
 * True when running in a hosted production deployment (Vercel prod/preview)
 * or a standard production build without explicit local-dev opt-in.
 */
export function isProductionDeployment(): boolean {
  if (process.env.VERCEL === "1" || process.env.VERCEL_ENV === "production") {
    return true;
  }
  return (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_LOCAL_DEV_AUTH !== "true"
  );
}

/**
 * Local unsigned-free fallback is strictly restricted to local dev/test
 * when Supabase Auth is not configured. Never permitted in Vercel production.
 */
export function isLocalDevAuthAllowed(): boolean {
  if (isSupabaseServerConfigured()) return false;
  if (isProductionDeployment()) return false;
  return true;
}

function getLocalSigningSecret(): string {
  if (process.env.LOCAL_AUTH_SECRET && process.env.LOCAL_AUTH_SECRET.length >= 16) {
    return process.env.LOCAL_AUTH_SECRET;
  }
  // Ephemeral local secret persisted in .next/ for dev/test worker consistency
  const secretPath = path.resolve(process.cwd(), ".next", ".local-auth-secret");
  try {
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, "utf8").trim();
      if (existing.length >= 32) return existing;
    }
    const dir = path.dirname(secretPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(secretPath, generated, { encoding: "utf8", mode: 0o600 });
    return generated;
  } catch {
    // Fallback if filesystem is read-only (non-prod edge)
    return crypto
      .createHash("sha256")
      .update(`${process.cwd()}::briefready-dev-ephemeral`)
      .digest("hex");
  }
}

export function signLocalSessionToken(payload: {
  id: string;
  email: string;
  fullName: string;
}): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const body = {
    ...payload,
    iat: nowSec,
    exp: nowSec + LOCAL_COOKIE_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(body), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getLocalSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyLocalSessionToken(token: string): {
  id: string;
  email: string;
  fullName: string;
} | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getLocalSigningSecret())
    .update(encoded)
    .digest("base64url");

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as {
      id?: string;
      email?: string;
      fullName?: string;
      exp?: number;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed.id || !parsed.email || !parsed.exp || parsed.exp <= nowSec) {
      return null;
    }
    return {
      id: parsed.id,
      email: parsed.email,
      fullName: parsed.fullName || parsed.email.split("@")[0],
    };
  } catch {
    return null;
  }
}

export async function getAuthenticatedDeveloper(): Promise<AuthenticatedDeveloper | null> {
  if (isSupabaseServerConfigured()) {
    const supabase = await createServerSupabaseClient();
    if (!supabase) return null;
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return null;

    return {
      id: user.id,
      email: user.email || "",
      fullName:
        (user.user_metadata?.full_name as string | undefined) ||
        user.email?.split("@")[0] ||
        "Developer",
      mode: "supabase",
    };
  }

  // Strictly block local auth outside local dev/test
  if (!isLocalDevAuthAllowed()) {
    return null;
  }

  const cookieStore = await cookies();
  const raw = cookieStore.get(LOCAL_AUTH_COOKIE)?.value;
  if (!raw) return null;

  const verified = verifyLocalSessionToken(raw);
  if (!verified) return null;

  return {
    id: verified.id,
    email: verified.email,
    fullName: verified.fullName,
    mode: "local",
  };
}

export async function requireDeveloper(): Promise<AuthenticatedDeveloper> {
  if (
    isProductionDeployment() &&
    (!isSupabaseServerConfigured() || !isAdminConfigured())
  ) {
    throw new AppError(
      "CONFIG_ERROR",
      "Production authentication and database credentials are not configured.",
      503
    );
  }

  const dev = await getAuthenticatedDeveloper();
  if (!dev) {
    throw new AppError(
      "UNAUTHORIZED",
      "Developer authentication required.",
      401
    );
  }
  return dev;
}
