import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  approveMilestoneAsClient,
  getFullBriefWorkspace,
  validateShareCode,
} from "@/lib/db/brief-store";
import { dispatchBriefNotification } from "@/lib/notifications/gmail";
import { toErrorResponse } from "@/lib/db/errors";

const MilestoneApproveSchema = z.object({
  code: z.string().min(10).max(200),
  expected_version: z.number().int().min(1),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = MilestoneApproveSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message: "Share code and expected_version are required.",
        },
        { status: 400 }
      );
    }

    const { briefId } = await validateShareCode(parsed.data.code);
    const res = await approveMilestoneAsClient({
      milestoneId: id,
      briefId,
      expectedVersion: parsed.data.expected_version,
    });
    const ws = await getFullBriefWorkspace(briefId).catch(() => null);
    if (ws) {
      void dispatchBriefNotification({
        userId: ws.brief.user_id,
        briefId,
        briefTitle: ws.brief.title,
        eventType: "milestone_approved",
        summary: `Client approved milestone "${res.milestone.title}"`,
      });
    }

    return NextResponse.json(res, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

