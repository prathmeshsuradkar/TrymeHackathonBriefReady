import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  LOCAL_AUTH_COOKIE,
  isLocalDevAuthAllowed,
  isProductionDeployment,
  signLocalSessionToken,
} from "@/lib/auth/session";
import {
  createServerSupabaseClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import {
  createAdminSupabaseClient,
  isAdminConfigured,
} from "@/lib/supabase/admin";
import {
  approveBrief,
  createBriefFromReview,
  createMilestone,
  createShareLink,
  getFullBriefWorkspace,
  listBriefsForDeveloper,
} from "@/lib/db/brief-store";
import { runBriefAnalysisPipeline } from "@/lib/pipeline/orchestrator";
import { assertSameOrigin } from "@/lib/security/origin";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { toErrorResponse } from "@/lib/db/errors";

const DEMO_EMAIL = "judge-demo@briefready.app";
const DEMO_FULL_NAME = "Hackathon Judge";

function deriveDemoPassword(): string {
  const seed =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.LOCAL_AUTH_SECRET ||
    "briefready-local-judge-demo";
  return crypto
    .createHmac("sha256", seed)
    .update("briefready:judge-demo:v1")
    .digest("hex")
    .slice(0, 32);
}

async function ensureDemoBriefsSeeded(userId: string): Promise<{
  seeded: boolean;
  primaryBriefId?: string;
}> {
  const existing = await listBriefsForDeveloper(userId);
  if (existing.briefs.length > 0) {
    return { seeded: false, primaryBriefId: existing.briefs[0].id };
  }

  // 1. Seed Bakery Demo Brief (open questions + live share link ready to test)
  const bakeryReview = await runBriefAnalysisPipeline({
    title: "Artisan Bakery Website (Judge Demo)",
    text: "I need a modern website for my bakery. It should have five pages, a product catalogue and an online enquiry form. I want it completed ASAP and within an affordable budget.",
    projectType: "website",
  });
  const bakeryCreated = await createBriefFromReview({
    userId,
    userEmail: DEMO_EMAIL,
    userFullName: DEMO_FULL_NAME,
    review: bakeryReview,
  });
  await createShareLink({
    briefId: bakeryCreated.briefId,
    userId,
    label: "Judge Client Portal Demo Link",
    expiresInDays: 14,
  });

  // 2. Seed Locked SaaS Brief (approved_locked + milestone so Scope Shield & Delivery Check work right away)
  const saasReview = await runBriefAnalysisPipeline({
    title: "SaaS Marketing Site (Locked Scope Shield Demo)",
    text: "We need a 5-page marketing website (Home, Features, Pricing, About, Contact) built in Next.js and deployed on Vercel. We will provide all copy and brand illustrations by April 15, 2026. The site must integrate a HubSpot lead form and Stripe checkout for our $49/mo plan. Target launch is May 10, 2026 with a budget of $3,500.",
    projectType: "website",
  });
  const saasCreated = await createBriefFromReview({
    userId,
    userEmail: DEMO_EMAIL,
    userFullName: DEMO_FULL_NAME,
    review: saasReview,
  });
  const clientApproved = await approveBrief({
    briefId: saasCreated.briefId,
    actor: "client",
    expectedVersion: saasCreated.version,
  });
  const locked = await approveBrief({
    briefId: saasCreated.briefId,
    actor: "developer",
    userId,
    expectedVersion: clientApproved.brief.version,
  });

  const ws = await getFullBriefWorkspace(saasCreated.briefId, userId);
  const confirmedIds = ws.items
    .filter((i) => i.status === "Confirmed")
    .slice(0, 3)
    .map((i) => i.id);

  await createMilestone({
    briefId: saasCreated.briefId,
    userId,
    title: "Phase 1: Core Pages, Stripe & HubSpot",
    description:
      "Deliver 5-page Next.js marketing site with HubSpot lead form and Stripe checkout.",
    dueDate: "2026-05-01",
    linkedItemIds: confirmedIds,
    expectedVersion: locked.brief.version,
  });

  return { seeded: true, primaryBriefId: bakeryCreated.briefId };
}

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const ip = req.headers.get("x-forwarded-for") || "local";
    const rate = await checkRateLimit({
      key: `demo_auth:${ip}`,
      limit: 30,
      windowSeconds: 60,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error_code: "RATE_LIMITED", message: "Too many demo requests." },
        { status: 429 }
      );
    }

    if (isSupabaseServerConfigured() && isAdminConfigured()) {
      const supabase = await createServerSupabaseClient();
      const admin = createAdminSupabaseClient();
      if (!supabase || !admin) {
        return NextResponse.json(
          { error_code: "CONFIG_ERROR", message: "Supabase unavailable." },
          { status: 503 }
        );
      }

      const demoPassword = deriveDemoPassword();
      let signInRes = await supabase.auth.signInWithPassword({
        email: DEMO_EMAIL,
        password: demoPassword,
      });

      if (signInRes.error || !signInRes.data.user) {
        const { data: listed } = await admin.auth.admin.listUsers({
          page: 1,
          perPage: 200,
        });
        const existingUser = listed?.users?.find(
          (u) => u.email?.toLowerCase() === DEMO_EMAIL
        );

        if (existingUser) {
          await admin.auth.admin.updateUserById(existingUser.id, {
            password: demoPassword,
            email_confirm: true,
            user_metadata: { full_name: DEMO_FULL_NAME },
          });
        } else {
          const { error: createErr } = await admin.auth.admin.createUser({
            email: DEMO_EMAIL,
            password: demoPassword,
            email_confirm: true,
            user_metadata: { full_name: DEMO_FULL_NAME },
          });
          if (createErr) {
            throw createErr;
          }
        }

        signInRes = await supabase.auth.signInWithPassword({
          email: DEMO_EMAIL,
          password: demoPassword,
        });
        if (signInRes.error || !signInRes.data.user) {
          return NextResponse.json(
            {
              error_code: "DEMO_LOGIN_FAILED",
              message:
                signInRes.error?.message || "Could not create judge demo session.",
            },
            { status: 500 }
          );
        }
      }

      const userId = signInRes.data.user.id;
      // Ensure profile row exists for FK constraints
      await admin.from("profiles").upsert(
        {
          id: userId,
          email: DEMO_EMAIL,
          full_name: DEMO_FULL_NAME,
          company_name: "BriefReady Judge Sandbox",
        },
        { onConflict: "id" }
      );

      const seeded = await ensureDemoBriefsSeeded(userId);
      return NextResponse.json({
        ok: true,
        mode: "supabase",
        email: DEMO_EMAIL,
        redirect: "/dashboard",
        ...seeded,
      });
    }

    if (isProductionDeployment() || !isLocalDevAuthAllowed()) {
      return NextResponse.json(
        {
          error_code: "CONFIG_ERROR",
          message: "Supabase credentials are required in production.",
        },
        { status: 503 }
      );
    }

    // Local dev fallback mode
    const hash = crypto
      .createHash("sha256")
      .update(DEMO_EMAIL)
      .digest("hex");
    const deterministicId = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
    const signedCookie = signLocalSessionToken({
      id: deterministicId,
      email: DEMO_EMAIL,
      fullName: DEMO_FULL_NAME,
    });

    const seeded = await ensureDemoBriefsSeeded(deterministicId);
    const res = NextResponse.json({
      ok: true,
      mode: "local",
      email: DEMO_EMAIL,
      redirect: "/dashboard",
      ...seeded,
    });
    res.cookies.set(LOCAL_AUTH_COOKIE, signedCookie, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
