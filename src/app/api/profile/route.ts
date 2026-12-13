import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth/session";
import {
  getProfileForDeveloper,
  updateProfileForDeveloper,
} from "@/lib/db/brief-store";
import { ProfileUpdateSchema } from "@/lib/schemas/brief";
import { assertSameOrigin } from "@/lib/security/origin";
import { toErrorResponse } from "@/lib/db/errors";

export async function GET() {
  try {
    const dev = await requireDeveloper();
    const profile = await getProfileForDeveloper({
      userId: dev.id,
      email: dev.email,
      fullName: dev.fullName,
    });
    return NextResponse.json({ profile, mode: dev.mode }, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const dev = await requireDeveloper();
    const body = await req.json().catch(() => null);
    const parsed = ProfileUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message: "Please provide a valid full name.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const profile = await updateProfileForDeveloper({
      userId: dev.id,
      email: dev.email,
      fullName: parsed.data.full_name,
      companyName: parsed.data.company_name || "",
    });
    return NextResponse.json({ profile, mode: dev.mode }, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
