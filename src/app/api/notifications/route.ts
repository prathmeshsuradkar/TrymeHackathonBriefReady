import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth/session";
import {
  getNotificationPrefsForDeveloper,
  listNotificationLogsForDeveloper,
  updateNotificationPrefsForDeveloper,
} from "@/lib/db/brief-store";
import { NotificationPrefsSchema } from "@/lib/schemas/brief";
import { assertSameOrigin } from "@/lib/security/origin";
import { toErrorResponse } from "@/lib/db/errors";

export async function GET() {
  try {
    const dev = await requireDeveloper();
    const [prefs, logs] = await Promise.all([
      getNotificationPrefsForDeveloper(dev.id, dev.email),
      listNotificationLogsForDeveloper(dev.id),
    ]);
    const smtpConfigured = Boolean(
      (process.env.GMAIL_USER || process.env.SMTP_USER) &&
        (process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS)
    );
    return NextResponse.json(
      { prefs, logs, smtp_configured: smtpConfigured },
      { status: 200 }
    );
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const dev = await requireDeveloper();
    const body = await req.json().catch(() => null);
    const parsed = NotificationPrefsSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message:
            parsed.error.issues[0]?.message ||
            "Invalid notification preferences.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const prefs = await updateNotificationPrefsForDeveloper(dev.id, parsed.data);
    return NextResponse.json({ prefs }, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
