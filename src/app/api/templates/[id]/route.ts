import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth/session";
import { deleteAgencyTemplate } from "@/lib/db/brief-store";
import { assertSameOrigin } from "@/lib/security/origin";
import { toErrorResponse } from "@/lib/db/errors";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(req);
    const dev = await requireDeveloper();
    const { id } = await context.params;
    await deleteAgencyTemplate(id, dev.id);
    return NextResponse.json({ deleted: true }, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
