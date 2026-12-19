import tls from "tls";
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

/**
 * Lightweight zero-dependency TLS SMTP client for smtp.gmail.com:465.
 */
async function sendGmailSmtpTls(params: {
  host: string;
  port: number;
  user: string;
  pass: string;
  to: string;
  subject: string;
  text: string;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(
      { host: params.host, port: params.port, servername: params.host },
      () => {
        // connected
      }
    );
    socket.setTimeout(7000);

    const safeSubject = params.subject.replace(/[\r\n]+/g, " ");
    const safeTo = params.to.replace(/[\r\n<>]+/g, "");
    const safeUser = params.user.replace(/[\r\n<>]+/g, "");

    const commands = [
      `EHLO briefready.app`,
      `AUTH LOGIN`,
      Buffer.from(safeUser, "utf8").toString("base64"),
      Buffer.from(params.pass, "utf8").toString("base64"),
      `MAIL FROM:<${safeUser}>`,
      `RCPT TO:<${safeTo}>`,
      `DATA`,
      [
        `From: BriefReady Alerts <${safeUser}>`,
        `To: <${safeTo}>`,
        `Subject: ${safeSubject}`,
        `MIME-Version: 1.0`,
        `Content-Type: text/plain; charset=utf-8`,
        ``,
        params.text.replace(/\r?\n\./g, "\r\n.."),
        `.`,
      ].join("\r\n"),
      `QUIT`,
    ];

    let step = 0;
    let buffer = "";

    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line || /^\d{3}-/.test(line)) continue;
        const code = Number(line.slice(0, 3));
        if (Number.isNaN(code) || code >= 400) {
          socket.destroy();
          reject(new Error(`SMTP error: ${line}`));
          return;
        }
        if (step < commands.length) {
          socket.write(`${commands[step]}\r\n`);
          step += 1;
        } else {
          socket.end();
          resolve();
          return;
        }
      }
    });

    socket.on("timeout", () => {
      socket.destroy();
      reject(new Error("SMTP connection timed out"));
    });
    socket.on("error", (err) => reject(err));
  });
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

    const gmailUser = process.env.GMAIL_USER || process.env.SMTP_USER;
    const gmailPass = process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS;

    if (recipient && gmailUser && gmailPass) {
      try {
        await sendGmailSmtpTls({
          host: process.env.SMTP_HOST || "smtp.gmail.com",
          port: Number(process.env.SMTP_PORT || 465),
          user: gmailUser,
          pass: gmailPass,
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
