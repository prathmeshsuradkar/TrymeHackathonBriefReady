import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth/session";
import {
  getFullBriefWorkspace,
  updateScopeChangeRequestStatus,
  validateShareCode,
} from "@/lib/db/brief-store";
import { dispatchBriefNotification } from "@/lib/notifications/gmail";
import { ScopeShieldPatchSchema } from "@/lib/schemas/brief";
import { assertSameOrigin } from "@/lib/security/origin";
import { AppError, toErrorResponse } from "@/lib/db/errors";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(req);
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

    if (parsed.data.code) {
      if (parsed.data.status !== "accepted" && parsed.data.status !== "rejected") {
        throw new AppError(
          "FORBIDDEN",
          "Clients can only accept or reject proposed change requests.",
          403
        );
      }
      const { briefId } = await validateShareCode(parsed.data.code);
      const updated = await updateScopeChangeRequestStatus({
        changeRequestId: id,
        briefIdForClient: briefId,
        actorType: "client",
        status: parsed.data.status,
      });

      const ws = await getFullBriefWorkspace(briefId).catch(() => null);
      if (ws) {
        void dispatchBriefNotification({
          userId: ws.brief.user_id,
          briefId,
          briefTitle: ws.brief.title,
          eventType: "client_reply",
          summary: `Client ${parsed.data.status} a Scope Shield change request`,
        });
      }

      return NextResponse.json(updated, { status: 200 });
    }

    const dev = await requireDeveloper();
    const updated = await updateScopeChangeRequestStatus({
      changeRequestId: id,
      userId: dev.id,
      actorType: "developer",
      status: parsed.data.status,
      changeRequestNote: parsed.data.change_request_note,
    });

    return NextResponse.json(updated, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
