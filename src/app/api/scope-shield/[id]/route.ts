import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth/session";
import { updateScopeChangeRequestStatus } from "@/lib/db/brief-store";
import { ScopeShieldPatchSchema } from "@/lib/schemas/brief";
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
    const parsed = ScopeShieldPatchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message: "Invalid change-request update.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const updated = await updateScopeChangeRequestStatus({
      changeRequestId: id,
      userId: dev.id,
      status: parsed.data.status,
      changeRequestNote: parsed.data.change_request_note,
    });

    return NextResponse.json(updated, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
