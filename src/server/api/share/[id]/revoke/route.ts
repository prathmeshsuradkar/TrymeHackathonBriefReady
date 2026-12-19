import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth/session";
import { revokeShareLink } from "@/lib/db/brief-store";
import { assertSameOrigin } from "@/lib/security/origin";
import { toErrorResponse } from "@/lib/db/errors";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(req);
    const dev = await requireDeveloper();
    const { id } = await context.params;
    const res = await revokeShareLink({ shareLinkId: id, userId: dev.id });
    return NextResponse.json({ revoked: true, ...res }, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

