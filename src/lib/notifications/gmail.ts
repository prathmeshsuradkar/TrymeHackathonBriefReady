import nodemailer from "nodemailer";
import {
  appendNotificationLog,
  getNotificationPrefsForDeveloper,
  type NotificationLogRecord,
} from "@/lib/db/brief-store";

export type NotificationEventType =
  | "client_reply"
  | "contradiction_flagged"
  | "brief_approved"
  | "milestone_approved"
  | "test_alert";

function isPublicHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    if (
      h === "localhost" ||
      h === "127.0.0.1" ||
      h === "::1" ||
      h.endsWith(".local") ||
      h.endsWith(".internal") ||
      h.startsWith("10.") ||
      h.startsWith("192.168.") ||
      h.startsWith("169.254.")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function buildGmailComposeUrl(params: {
  to: string;
  subject: string;
  body: string;
}): string {
  const query = new URLSearchParams({
    view: "cm",
    fs: "1",
    to: params.to,
    su: params.subject,
    body: params.body,
  });
  return `https://mail.google.com/mail/?${query.toString()}`;
}

export async function dispatchBriefNotification(params: {
  userId: string;
  fallbackEmail?: string;
  briefId: string | null;
  briefTitle: string;
  eventType: NotificationEventType;
  summary: string;
  details?: string;
}): Promise<NotificationLogRecord | null> {
  try {
    const prefs = await getNotificationPrefsForDeveloper(
      params.userId,
      params.fallbackEmail || ""
    );
    if (!prefs.gmail_enabled) return null;

    if (params.eventType === "client_reply" && !prefs.notify_on_reply) {
      return null;
    }
    if (
      params.eventType === "contradiction_flagged" &&
      !prefs.notify_on_contradiction
    ) {
      return null;
    }
    if (
      (params.eventType === "brief_approved" ||
        params.eventType === "milestone_approved") &&
      !prefs.notify_on_approval
    ) {
      return null;
    }

    const recipient = prefs.recipient_email || params.fallbackEmail || "";
    const subject = `[BriefReady] ${params.briefTitle} — ${params.summary}`;
    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
      "https://briefready-five-psi.vercel.app";
    const workspaceLink = params.briefId
      ? `${appUrl}/briefs/${params.briefId}`
      : `${appUrl}/dashboard`;

    const bodyText = [
      `BriefReady Notification (${params.eventType.replace(/_/g, " ")})`,
      `Brief: ${params.briefTitle}`,
      `Summary: ${params.summary}`,
      params.details ? `Details: ${params.details}` : "",
      `Open workspace: ${workspaceLink}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const gmailComposeUrl = buildGmailComposeUrl({
      to: recipient,
      subject,
      body: bodyText,
    });

    let deliveryStatus: NotificationLogRecord["delivery_status"] = "logged_ready";
    let deliveryMethod = "gmail_compose";

    // 1. Real Gmail SMTP delivery if server credentials are configured
    const gmailUser = process.env.GMAIL_USER || process.env.SMTP_USER;
    const gmailPass = process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS;

    if (recipient && gmailUser && gmailPass) {
      try {
        const transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST || "smtp.gmail.com",
          port: Number(process.env.SMTP_PORT || 465),
          secure: true,
          auth: {
            user: gmailUser,
            pass: gmailPass,
          },
        });
        await transporter.sendMail({
          from: `BriefReady Alerts <${gmailUser}>`,
          to: recipient,
          subject,
          text: bodyText,
        });
        deliveryStatus = "sent_smtp";
        deliveryMethod = "gmail_smtp";
      } catch (smtpErr) {
        console.warn("[gmail-notify] SMTP send failed:", smtpErr);
      }
    }

    // 2. Optional Google Apps Script / Webhook Gmail relay configured by developer
    if (
      deliveryStatus === "logged_ready" &&
      prefs.webhook_url &&
      isPublicHttpsUrl(prefs.webhook_url)
    ) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      try {
        const res = await fetch(prefs.webhook_url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            to: recipient,
            subject,
            text: bodyText,
            event_type: params.eventType,
            brief_id: params.briefId,
            brief_title: params.briefTitle,
            workspace_url: workspaceLink,
          }),
          signal: controller.signal,
        });
        if (res.ok) {
          deliveryStatus = "sent_webhook";
          deliveryMethod = "apps_script_or_webhook";
        }
      } catch {
        // fail safe to logged_ready with Gmail compose link
      } finally {
        clearTimeout(timer);
      }
    }

    return await appendNotificationLog({
      user_id: params.userId,
      brief_id: params.briefId,
      event_type: params.eventType,
      recipient_email: recipient || "not-set",
      subject,
      body_preview: bodyText.slice(0, 500),
      delivery_status: deliveryStatus,
      delivery_method: deliveryMethod,
      gmail_compose_url: gmailComposeUrl,
    });
  } catch {
    return null;
  }
}
