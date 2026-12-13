import { NextRequest } from "next/server";
import { AppError } from "@/lib/db/errors";

/**
 * Verifies same-origin for browser-initiated state-changing requests.
 * Allows requests with no Origin header (server-to-server / curl / test clients)
 * while rejecting mismatched cross-site Origins.
 */
export function assertSameOrigin(req: NextRequest): void {
  const origin = req.headers.get("origin");
  if (!origin) return;

  try {
    const originUrl = new URL(origin);
    const requestHost =
      req.headers.get("x-forwarded-host") ||
      req.headers.get("host") ||
      req.nextUrl.host;

    const allowedHosts = new Set<string>([requestHost]);
    if (process.env.NEXT_PUBLIC_APP_URL) {
      try {
        allowedHosts.add(new URL(process.env.NEXT_PUBLIC_APP_URL).host);
      } catch {
        // ignore invalid env URL
      }
    }

    if (!allowedHosts.has(originUrl.host)) {
      throw new AppError(
        "FORBIDDEN",
        "Cross-origin state-changing request rejected.",
        403
      );
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError("FORBIDDEN", "Invalid request origin.", 403);
  }
}
