import { NextRequest, NextResponse } from "next/server";
import { ReviewRequestSchema } from "@/lib/schemas/brief";
import { runBriefAnalysisPipeline } from "@/lib/pipeline/orchestrator";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { assertSameOrigin } from "@/lib/security/origin";
import { toErrorResponse } from "@/lib/db/errors";

/**
 * Public read-only live pipeline sandbox for the /workflow page.
 * Runs the real 6-stage pipeline + The Skeptic without persisting to DB.
 */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const ip = req.headers.get("x-forwarded-for") || "local";
    const rate = await checkRateLimit({
      key: `workflow_preview:${ip}`,
      limit: 20,
      windowSeconds: 60,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error_code: "RATE_LIMITED",
          message: "Too many sandbox requests. Please wait a minute.",
        },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = ReviewRequestSchema.safeParse({
      ...(typeof body === "object" && body !== null ? body : {}),
      persist: false,
    });
    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message:
            parsed.error.issues[0]?.message || "Invalid text for pipeline preview.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const review = await runBriefAnalysisPipeline({
      title: parsed.data.title,
      text: parsed.data.text,
      projectType: parsed.data.project_type,
    });

    return NextResponse.json(review, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
