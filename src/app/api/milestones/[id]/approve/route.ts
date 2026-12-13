import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  approveMilestoneAsClient,
  validateShareCode,
} from "@/lib/db/brief-store";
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

    return NextResponse.json(res, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

