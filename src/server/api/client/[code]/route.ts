import { NextRequest, NextResponse } from "next/server";
import {
  getFullBriefWorkspace,
  validateShareCode,
} from "@/lib/db/brief-store";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { toErrorResponse } from "@/lib/db/errors";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const ip = req.headers.get("x-forwarded-for") || "local";
    const rate = await checkRateLimit({
      key: `client_get:${ip}`,
      limit: 120,
      windowSeconds: 60,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error_code: "RATE_LIMITED", message: "Too many requests." },
        { status: 429 }
      );
    }

    const { code } = await context.params;
    const { shareLink, briefId } = await validateShareCode(code);
    const ws = await getFullBriefWorkspace(briefId);

    const latestSignedVersion = [...ws.versions]
      .sort((a, b) => b.version_number - a.version_number)
      .find(
        (v) =>
          v.snapshot?.content_hash ||
          v.snapshot?.client_signature ||
          v.snapshot?.developer_signature
      );

    // Return strictly authorized client-scoped DTO (never internal developer share_links, unconfirmed drafts, or other briefs)
    return NextResponse.json(
      {
        brief_id: ws.brief.id,
        title: ws.brief.title,
        status: ws.brief.status,
        project_type: ws.brief.project_type,
        version: ws.brief.version,
        approved_version: ws.brief.approved_version,
        client_approved_at: ws.brief.client_approved_at,
        developer_approved_at: ws.brief.developer_approved_at,
        content_hash: latestSignedVersion?.snapshot?.content_hash ?? null,
        client_signature: latestSignedVersion?.snapshot?.client_signature ?? null,
        developer_signature:
          latestSignedVersion?.snapshot?.developer_signature ?? null,
        risk_score: ws.brief.risk_score,
        risk_level: ws.brief.risk_level,
        brief_sections: ws.brief.brief_sections,
        confirmed_items: ws.items.filter((i) => i.status === "Confirmed"),
        unclear_items: ws.items.filter((i) => i.status === "Unclear"),
        questions: ws.questions,
        replies: ws.replies,
        milestones: ws.milestones,
        change_requests: ws.change_requests.filter((c) => c.status !== "draft"),
        share_link_expires_at: shareLink.expires_at,
        agreement_notice:
          "BriefReady approval records represent scope agreement between client and developer, not a legal contract.",
      },
      { status: 200 }
    );
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
