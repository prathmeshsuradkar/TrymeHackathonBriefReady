import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth/session";
import { createShareLink } from "@/lib/db/brief-store";
import { ShareCreateSchema } from "@/lib/schemas/brief";
import { assertSameOrigin } from "@/lib/security/origin";
import { toErrorResponse } from "@/lib/db/errors";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const dev = await requireDeveloper();
    const body = await req.json().catch(() => null);
    const parsed = ShareCreateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message: "Invalid share link parameters.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const created = await createShareLink({
      briefId: parsed.data.brief_id,
      userId: dev.id,
      label: parsed.data.label,
      expiresInDays: parsed.data.expires_in_days,
    });

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
      req.nextUrl.origin;

    return NextResponse.json(
      {
        ...created,
        share_url: `${baseUrl}/c/${created.raw_code_once}`,
      },
      { status: 201 }
    );
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

