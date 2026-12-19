import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth/session";
import { createMilestone } from "@/lib/db/brief-store";
import { MilestoneCreateSchema } from "@/lib/schemas/brief";
import { assertSameOrigin } from "@/lib/security/origin";
import { toErrorResponse } from "@/lib/db/errors";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const dev = await requireDeveloper();
    const body = await req.json().catch(() => null);
    const parsed = MilestoneCreateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message: "Invalid milestone payload.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const res = await createMilestone({
      briefId: parsed.data.brief_id,
      userId: dev.id,
      title: parsed.data.title,
      description: parsed.data.description,
      dueDate: parsed.data.due_date ?? null,
      linkedItemIds: parsed.data.linked_item_ids,
      expectedVersion: parsed.data.expected_version,
    });

    return NextResponse.json(res, { status: 201 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

