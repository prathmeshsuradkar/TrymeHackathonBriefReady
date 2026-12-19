import { NextRequest, NextResponse } from "next/server";

import * as authDemo from "@/server/api/auth/demo/route";
import * as authLocal from "@/server/api/auth/local/route";
import * as briefs from "@/server/api/briefs/route";
import * as briefById from "@/server/api/briefs/[id]/route";
import * as briefApprove from "@/server/api/briefs/[id]/approve/route";
import * as briefAudit from "@/server/api/briefs/[id]/audit/route";
import * as briefProvenance from "@/server/api/briefs/[id]/provenance/route";
import * as briefVersions from "@/server/api/briefs/[id]/versions/route";
import * as clientByCode from "@/server/api/client/[code]/route";
import * as clientTranslate from "@/server/api/client/[code]/translate/route";
import * as exportById from "@/server/api/export/[id]/route";
import * as health from "@/server/api/health/route";
import * as itemById from "@/server/api/items/[id]/route";
import * as milestones from "@/server/api/milestones/route";
import * as milestoneById from "@/server/api/milestones/[id]/route";
import * as milestoneApprove from "@/server/api/milestones/[id]/approve/route";
import * as milestoneVerify from "@/server/api/milestones/[id]/verify-delivery/route";
import * as profile from "@/server/api/profile/route";
import * as reply from "@/server/api/reply/route";
import * as review from "@/server/api/review/route";
import * as scopeShield from "@/server/api/scope-shield/route";
import * as scopeShieldById from "@/server/api/scope-shield/[id]/route";
import * as share from "@/server/api/share/route";
import * as shareRevoke from "@/server/api/share/[id]/revoke/route";
import * as workflowPreview from "@/server/api/workflow/preview/route";

type RouteContext = { params: Promise<{ slug: string[] }> };

function idCtx(id: string) {
  return { params: Promise.resolve({ id }) };
}

function codeCtx(code: string) {
  return { params: Promise.resolve({ code }) };
}

function notFound() {
  return NextResponse.json(
    { error_code: "NOT_FOUND", message: "API endpoint not found." },
    { status: 404 }
  );
}

export async function GET(req: NextRequest, context: RouteContext) {
  const { slug = [] } = await context.params;
  const [a, b, c] = slug;

  if (slug.length === 1) {
    if (a === "health") return health.GET(req);
    if (a === "briefs") return briefs.GET();
    if (a === "profile") return profile.GET();
  }
  if (slug.length === 2) {
    if (a === "auth" && b === "local") return authLocal.GET();
    if (a === "briefs") return briefById.GET(req, idCtx(b));
    if (a === "client") return clientByCode.GET(req, codeCtx(b));
    if (a === "export") return exportById.GET(req, idCtx(b));
  }
  if (slug.length === 3 && a === "briefs") {
    if (c === "audit") return briefAudit.GET(req, idCtx(b));
    if (c === "provenance") return briefProvenance.GET(req, idCtx(b));
    if (c === "versions") return briefVersions.GET(req, idCtx(b));
  }

  return notFound();
}

export async function POST(req: NextRequest, context: RouteContext) {
  const { slug = [] } = await context.params;
  const [a, b, c] = slug;

  if (slug.length === 1) {
    if (a === "milestones") return milestones.POST(req);
    if (a === "profile") return profile.POST(req);
    if (a === "reply") return reply.POST(req);
    if (a === "review") return review.POST(req);
    if (a === "scope-shield") return scopeShield.POST(req);
    if (a === "share") return share.POST(req);
  }
  if (slug.length === 2) {
    if (a === "auth" && b === "demo") return authDemo.POST(req);
    if (a === "auth" && b === "local") return authLocal.POST(req);
    if (a === "workflow" && b === "preview") return workflowPreview.POST(req);
  }
  if (slug.length === 3) {
    if (a === "briefs" && c === "approve") return briefApprove.POST(req, idCtx(b));
    if (a === "client" && c === "translate") return clientTranslate.POST(req, codeCtx(b));
    if (a === "milestones" && c === "approve") return milestoneApprove.POST(req, idCtx(b));
    if (a === "milestones" && c === "verify-delivery") return milestoneVerify.POST(req, idCtx(b));
    if (a === "share" && c === "revoke") return shareRevoke.POST(req, idCtx(b));
  }

  return notFound();
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  const { slug = [] } = await context.params;
  const [a, b] = slug;

  if (slug.length === 1 && a === "profile") {
    return profile.PATCH(req);
  }
  if (slug.length === 2) {
    if (a === "briefs") return briefById.PATCH(req, idCtx(b));
    if (a === "items") return itemById.PATCH(req, idCtx(b));
    if (a === "milestones") return milestoneById.PATCH(req, idCtx(b));
    if (a === "scope-shield") return scopeShieldById.PATCH(req, idCtx(b));
  }

  return notFound();
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  const { slug = [] } = await context.params;
  const [a, b] = slug;

  if (slug.length === 2) {
    if (a === "auth" && b === "local") return authLocal.DELETE(req);
    if (a === "briefs") return briefById.DELETE(req, idCtx(b));
    if (a === "items") return itemById.DELETE(req, idCtx(b));
  }

  return notFound();
}
