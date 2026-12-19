import { NextRequest, NextResponse } from "next/server";
import { ApprovalSchema } from "@/lib/schemas/brief";
import { requireDeveloper } from "@/lib/auth/session";
import { approveBrief, validateShareCode } from "@/lib/db/brief-store";
import { dispatchBriefNotification } from "@/lib/notifications/gmail";
import { AppError, toErrorResponse } from "@/lib/db/errors";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = ApprovalSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message: "Invalid approval payload.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    if (parsed.data.actor === "client") {
      if (!parsed.data.code) {
        throw new AppError(
          "INVALID_SHARE_CODE",
          "Share code is required for client approval.",
          403
        );
      }
      const { briefId } = await validateShareCode(parsed.data.code);
      if (briefId !== id) {
        throw new AppError("FORBIDDEN", "Share code does not match this brief.", 403);
      }
      const res = await approveBrief({
        briefId: id,
        actor: "client",
        expectedVersion: parsed.data.expected_version,
        signature: parsed.data.signature,
      });
      void dispatchBriefNotification({
        userId: res.brief.user_id,
        briefId: id,
        briefTitle: res.brief.title,
        eventType: "brief_approved",
        summary: "Client approved the project brief (ready for countersign)",
        details: `Brief v${res.brief.version} was approved by client.`,
      });
      return NextResponse.json(res, { status: 200 });
    }

    // Developer countersign
    const dev = await requireDeveloper();
    const res = await approveBrief({
      briefId: id,
      actor: "developer",
      userId: dev.id,
      expectedVersion: parsed.data.expected_version,
      signature: parsed.data.signature,
    });
    return NextResponse.json(res, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

