import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireDeveloper } from "@/lib/auth/session";
import {
  deleteBriefAsDeveloper,
  getFullBriefWorkspace,
  updateBriefSectionsAsDeveloper,
} from "@/lib/db/brief-store";
import { BriefSectionsSchema } from "@/lib/schemas/brief";
import { assertSameOrigin } from "@/lib/security/origin";
import { toErrorResponse } from "@/lib/db/errors";

const BriefPatchSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  brief_sections: BriefSectionsSchema.optional(),
  expires_in_days: z.number().int().min(1).max(365).nullable().optional(),
  expected_version: z.number().int().min(1),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const dev = await requireDeveloper();
    const { id } = await context.params;
    const workspace = await getFullBriefWorkspace(id, dev.id);
    return NextResponse.json(workspace, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(req);
    const dev = await requireDeveloper();
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = BriefPatchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message: "Invalid brief update payload.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const currentWs = parsed.data.brief_sections
      ? null
      : await getFullBriefWorkspace(id, dev.id);

    const result = await updateBriefSectionsAsDeveloper({
      briefId: id,
      userId: dev.id,
      expectedVersion: parsed.data.expected_version,
      title: parsed.data.title,
      briefSections:
        parsed.data.brief_sections ?? currentWs!.brief.brief_sections,
      expiresInDays: parsed.data.expires_in_days,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(req);
    const dev = await requireDeveloper();
    const { id } = await context.params;
    await deleteBriefAsDeveloper(id, dev.id);
    return NextResponse.json({ deleted: true, brief_id: id }, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
