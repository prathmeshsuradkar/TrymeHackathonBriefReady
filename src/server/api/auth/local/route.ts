import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import {
  LOCAL_AUTH_COOKIE,
  getAuthenticatedDeveloper,
  isLocalDevAuthAllowed,
  isProductionDeployment,
  signLocalSessionToken,
} from "@/lib/auth/session";
import { isSupabaseServerConfigured } from "@/lib/supabase/server";
import { assertSameOrigin } from "@/lib/security/origin";
import { toErrorResponse } from "@/lib/db/errors";

const LocalAuthSchema = z.object({
  email: z.string().email(),
  fullName: z.string().trim().min(1).max(80).optional(),
  password: z.string().min(6).max(128),
});

export async function GET() {
  const user = await getAuthenticatedDeveloper();
  return NextResponse.json({
    authenticated: Boolean(user),
    user,
    supabase_configured: isSupabaseServerConfigured(),
    local_dev_allowed: isLocalDevAuthAllowed(),
  });
}

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);

    if (isSupabaseServerConfigured()) {
      return NextResponse.json(
        {
          error_code: "USE_SUPABASE_AUTH",
          message: "Use Supabase Auth client when Supabase is configured.",
        },
        { status: 400 }
      );
    }

    if (isProductionDeployment() || !isLocalDevAuthAllowed()) {
      return NextResponse.json(
        {
          error_code: "LOCAL_AUTH_DISABLED",
          message:
            "Local development authentication is disabled in production. Configure Supabase Auth credentials.",
        },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = LocalAuthSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message:
            "Please provide a valid email and a password of at least 6 characters.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    // Deterministic UUID per email in local dev mode so developer owns their briefs across reloads
    const hash = crypto
      .createHash("sha256")
      .update(parsed.data.email.toLowerCase())
      .digest("hex");
    const deterministicId = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
    const fullName = parsed.data.fullName || parsed.data.email.split("@")[0];

    const signedCookie = signLocalSessionToken({
      id: deterministicId,
      email: parsed.data.email.toLowerCase(),
      fullName,
    });

    const res = NextResponse.json({
      authenticated: true,
      user: {
        id: deterministicId,
        email: parsed.data.email.toLowerCase(),
        fullName,
        mode: "local",
      },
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

export async function DELETE(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const res = NextResponse.json({ authenticated: false });
    res.cookies.set(LOCAL_AUTH_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    return res;
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
