import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireDeveloper } from "@/lib/auth/session";
import {
  deleteItemAsDeveloper,
  updateItemAsDeveloper,
} from "@/lib/db/brief-store";
import { ItemPatchSchema } from "@/lib/schemas/brief";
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
    const parsed = ItemPatchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message: "Invalid item update payload.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const result = await updateItemAsDeveloper({
      itemId: id,
      userId: dev.id,
      expectedVersion: parsed.data.expected_version,
      patch: {
        label: parsed.data.label,
        status: parsed.data.status,
        hint: parsed.data.hint,
        section_key: parsed.data.section_key,
      },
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
    const body = await req.json().catch(() => ({}));
    const parsed = z
      .object({ expected_version: z.number().int().min(1) })
      .safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message: "expected_version is required to delete an item.",
        },
        { status: 400 }
      );
    }

    const result = await deleteItemAsDeveloper({
      itemId: id,
      userId: dev.id,
      expectedVersion: parsed.data.expected_version,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

