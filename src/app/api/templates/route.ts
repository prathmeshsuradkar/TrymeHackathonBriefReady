import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth/session";
import {
  createAgencyTemplate,
  listAgencyTemplatesForDeveloper,
} from "@/lib/db/brief-store";
import { AgencyTemplateCreateSchema } from "@/lib/schemas/brief";
import { assertSameOrigin } from "@/lib/security/origin";
import { toErrorResponse } from "@/lib/db/errors";

export async function GET() {
  try {
    const dev = await requireDeveloper();
    const templates = await listAgencyTemplatesForDeveloper(dev.id);
    return NextResponse.json({ templates }, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const dev = await requireDeveloper();
    const body = await req.json().catch(() => null);
    const parsed = AgencyTemplateCreateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message:
            parsed.error.issues[0]?.message || "Invalid custom template data.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const template = await createAgencyTemplate({
      userId: dev.id,
      name: parsed.data.name,
      baseProjectType: parsed.data.base_project_type,
      description: parsed.data.description,
      decisions: parsed.data.decisions,
    });

    return NextResponse.json({ template }, { status: 201 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
