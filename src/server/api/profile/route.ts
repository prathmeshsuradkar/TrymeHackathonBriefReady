import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth/session";
import {
  createAgencyTemplate,
  deleteAgencyTemplate,
  getNotificationPrefsForDeveloper,
  getProfileForDeveloper,
  listAgencyTemplatesForDeveloper,
  listNotificationLogsForDeveloper,
  updateNotificationPrefsForDeveloper,
  updateProfileForDeveloper,
} from "@/lib/db/brief-store";
import { dispatchBriefNotification } from "@/lib/notifications/gmail";
import {
  AgencyTemplateCreateSchema,
  NotificationPrefsSchema,
  ProfileUpdateSchema,
} from "@/lib/schemas/brief";
import { assertSameOrigin } from "@/lib/security/origin";
import { toErrorResponse } from "@/lib/db/errors";

export async function GET() {
  try {
    const dev = await requireDeveloper();
    const [profile, templates, prefs, logs] = await Promise.all([
      getProfileForDeveloper({
        userId: dev.id,
        email: dev.email,
        fullName: dev.fullName,
      }),
      listAgencyTemplatesForDeveloper(dev.id),
      getNotificationPrefsForDeveloper(dev.id, dev.email),
      listNotificationLogsForDeveloper(dev.id),
    ]);
    const smtpConfigured = Boolean(
      (process.env.GMAIL_USER || process.env.SMTP_USER) &&
        (process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS)
    );
    return NextResponse.json(
      {
        profile,
        mode: dev.mode,
        templates,
        prefs,
        logs,
        smtp_configured: smtpConfigured,
      },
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

    if (body && body.action === "update_notifications") {
      const parsedPrefs = NotificationPrefsSchema.safeParse(body.prefs ?? body);
      if (!parsedPrefs.success) {
        return NextResponse.json(
          {
            error_code: "VALIDATION_ERROR",
            message:
              parsedPrefs.error.issues[0]?.message ||
              "Invalid notification preferences.",
            details: parsedPrefs.error.flatten(),
          },
          { status: 400 }
        );
      }
      const prefs = await updateNotificationPrefsForDeveloper(
        dev.id,
        parsedPrefs.data
      );
      return NextResponse.json({ prefs }, { status: 200 });
    }

    const parsed = ProfileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message: "Please provide a valid full name.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const profile = await updateProfileForDeveloper({
      userId: dev.id,
      email: dev.email,
      fullName: parsed.data.full_name,
      companyName: parsed.data.company_name || "",
    });
    return NextResponse.json({ profile, mode: dev.mode }, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const dev = await requireDeveloper();
    const body = await req.json().catch(() => null);
    const action = body?.action;

    if (action === "create_template") {
      const parsed = AgencyTemplateCreateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error_code: "VALIDATION_ERROR",
            message:
              parsed.error.issues[0]?.message || "Invalid custom template data.",
            details: parsed.error.flatten(),
          },
          { status: 400 }
        );
      }
      const template = await createAgencyTemplate({
        userId: dev.id,
        name: parsed.data.name,
        baseProjectType: parsed.data.base_project_type,
        description: parsed.data.description,
        decisions: parsed.data.decisions,
      });
      return NextResponse.json({ template }, { status: 201 });
    }

    if (action === "delete_template" && typeof body?.id === "string") {
      await deleteAgencyTemplate(body.id, dev.id);
      return NextResponse.json({ deleted: true }, { status: 200 });
    }

    if (action === "test_notification") {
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
    }

    return NextResponse.json(
      { error_code: "VALIDATION_ERROR", message: "Unsupported action." },
      { status: 400 }
    );
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
