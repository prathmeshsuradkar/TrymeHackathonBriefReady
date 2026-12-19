import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth/session";
import { dispatchBriefNotification } from "@/lib/notifications/gmail";
import { assertSameOrigin } from "@/lib/security/origin";
import { toErrorResponse } from "@/lib/db/errors";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const dev = await requireDeveloper();
    const log = await dispatchBriefNotification({
      userId: dev.id,
      fallbackEmail: dev.email,
      briefId: null,
      briefTitle: "Test Alert",
      eventType: "test_alert",
      summary: "Gmail notifications configured for BriefReady",
      details:
        "You will receive alerts here when clients answer clarification questions, trigger contradictions, or approve briefs and milestones.",
    });

    return NextResponse.json(
      {
        sent: Boolean(
          log &&
            (log.delivery_status === "sent_smtp" ||
              log.delivery_status === "sent_webhook")
        ),
        log,
      },
      { status: 200 }
    );
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
