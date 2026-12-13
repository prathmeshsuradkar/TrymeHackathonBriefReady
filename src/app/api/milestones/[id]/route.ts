import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth/session";
import { updateMilestoneAsDeveloper } from "@/lib/db/brief-store";
import { MilestonePatchSchema } from "@/lib/schemas/brief";
import { assertSameOrigin } from "@/lib/security/origin";
import { toErrorResponse } from "@/lib/db/errors";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(req);
    const dev = await requireDeveloper();
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = MilestonePatchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message: "Invalid milestone update payload.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const res = await updateMilestoneAsDeveloper({
      milestoneId: id,
      userId: dev.id,
      expectedVersion: parsed.data.expected_version,
      patch: {
        title: parsed.data.title,
        description: parsed.data.description,
        due_date: parsed.data.due_date,
        status: parsed.data.status,
        progress: parsed.data.progress,
        developer_update: parsed.data.developer_update,
      },
    });

    return NextResponse.json(res, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

