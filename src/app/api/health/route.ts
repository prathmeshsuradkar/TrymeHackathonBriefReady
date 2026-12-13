import { NextRequest, NextResponse } from "next/server";
import {
  isAdminConfigured,
  createAdminSupabaseClient,
} from "@/lib/supabase/admin";
import { isSupabaseServerConfigured } from "@/lib/supabase/server";
import { isProductionDeployment } from "@/lib/auth/session";

export async function GET(req: NextRequest) {
  const groqConfigured = Boolean(
    process.env.GROQ_API_KEY && !process.env.GROQ_API_KEY.includes("your-groq")
  );
  const geminiConfigured = Boolean(
    process.env.GEMINI_API_KEY &&
      !process.env.GEMINI_API_KEY.includes("your-google-ai-studio")
  );

  let databaseStatus: "connected" | "degraded" | "unconfigured" = "unconfigured";

  if (isAdminConfigured()) {
    try {
      const admin = createAdminSupabaseClient();
      if (admin) {
        // Lightweight query used by daily GitHub Actions keep-alive job
        const { error } = await admin.from("briefs").select("id").limit(1);
        databaseStatus = error ? "degraded" : "connected";
      }
    } catch {
      databaseStatus = "degraded";
    }
  }

  const production = isProductionDeployment();
  const isUnhealthy =
    databaseStatus === "degraded" ||
    (production &&
      (databaseStatus === "unconfigured" || !isSupabaseServerConfigured()));

  const secret = process.env.HEALTHCHECK_SECRET;
  const providedSecret =
    req.headers.get("x-healthcheck-secret") ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const authorizedDetails = Boolean(secret && providedSecret === secret);

  const payload: Record<string, unknown> = {
    status: isUnhealthy ? "degraded" : "ok",
    service: "BriefReady",
    timestamp: new Date().toISOString(),
    database: databaseStatus,
    ai_providers: {
      groq: groqConfigured,
      gemini: geminiConfigured,
      rules_fallback: true,
    },
  };

  if (authorizedDetails) {
    payload.environment = production ? "production" : "development";
    payload.auth_configured = isSupabaseServerConfigured();
  }

  return NextResponse.json(payload, { status: isUnhealthy ? 503 : 200 });
}
