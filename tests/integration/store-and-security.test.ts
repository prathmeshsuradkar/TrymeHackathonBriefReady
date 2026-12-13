import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import path from "path";
import { runBriefAnalysisPipeline } from "@/lib/pipeline/orchestrator";
import {
  approveBrief,
  approveMilestoneAsClient,
  createBriefFromReview,
  createMilestone,
  createScopeChangeRequest,
  createShareLink,
  getFullBriefWorkspace,
  listBriefsForDeveloper,
  recordClientReply,
  revokeShareLink,
  updateItemAsDeveloper,
  updateScopeChangeRequestStatus,
  validateShareCode,
} from "@/lib/db/brief-store";
import { verifyClientReplyWithSkeptic } from "@/lib/pipeline/skeptic";
import {
  detectReplyContradiction,
  runScopeShieldComparison,
} from "@/lib/pipeline/scope-shield";
import {
  isProductionDeployment,
  signLocalSessionToken,
  verifyLocalSessionToken,
} from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/security/rate-limit";

const LOCAL_DB = path.resolve(process.cwd(), ".next", "briefready-local-db.json");

describe("End-to-End Persistence, Security, Concurrency, Scope Shield & Approval Lifecycle", () => {
  const devUserId = "10000000-0000-4000-8000-000000000001";
  const otherUserId = "99999999-9999-4999-8999-999999999999";

  beforeEach(() => {
    if (fs.existsSync(LOCAL_DB)) {
      fs.unlinkSync(LOCAL_DB);
    }
  });

  afterEach(() => {
    delete process.env.VERCEL;
  });

  it("signs and verifies local session tokens with HMAC and rejects tampered cookies", () => {
    const token = signLocalSessionToken({
      id: devUserId,
      email: "dev@briefready.test",
      fullName: "Dev User",
    });
    const verified = verifyLocalSessionToken(token);
    expect(verified?.id).toBe(devUserId);
    expect(verified?.email).toBe("dev@briefready.test");

    // Unsigned or tampered token must fail
    const [payload] = token.split(".");
    expect(verifyLocalSessionToken(`${payload}.tampered_sig`)).toBeNull();
    expect(verifyLocalSessionToken(Buffer.from('{"id":"1"}').toString("base64url"))).toBeNull();
  });

  it("disables local filesystem DB fallback when running in Vercel production", async () => {
    process.env.VERCEL = "1";
    expect(isProductionDeployment()).toBe(true);
    await expect(listBriefsForDeveloper(devUserId)).rejects.toThrow(/disabled/i);
  });

  it("enforces fixed-window rate limits accurately", async () => {
    const key = `test-rate-${Date.now()}`;
    const r1 = await checkRateLimit({ key, limit: 2, windowSeconds: 60 });
    const r2 = await checkRateLimit({ key, limit: 2, windowSeconds: 60 });
    const r3 = await checkRateLimit({ key, limit: 2, windowSeconds: 60 });
    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);
    expect(r3.remaining).toBe(0);
  });

  it("enforces share-code validation, optimistic concurrency, two-sided approval, lock reset, milestones, and Scope Shield lifecycle", async () => {
    // 1. Analyze bakery demo and persist brief
    const review = await runBriefAnalysisPipeline({
      text: "I need a modern website for my bakery. It should have five pages, a product catalogue and an online enquiry form. I want it completed ASAP and within an affordable budget.",
      projectType: "website",
      skipCache: true,
    });
    const { briefId } = await createBriefFromReview({
      userId: devUserId,
      userEmail: "baker-dev@briefready.test",
      review,
    });
    let ws = await getFullBriefWorkspace(briefId, devUserId);
    expect(ws.brief.version).toBe(1);
    expect(ws.audit_log.length).toBeGreaterThanOrEqual(1);

    // 2. Reject unauthorized cross-user developer access
    await expect(getFullBriefWorkspace(briefId, otherUserId)).rejects.toThrow();

    // 3. Create share link & validate raw code vs invalid code
    const share = await createShareLink({
      briefId,
      userId: devUserId,
      label: "Client Link",
      expiresInDays: 7,
    });
    await expect(validateShareCode("wrong-token-123456")).rejects.toThrow();
    const valid = await validateShareCode(share.raw_code_once);
    expect(valid.briefId).toBe(briefId);

    // 4. Client submits reply to first open question
    const firstQ = ws.questions[0];
    const skepticReply = verifyClientReplyWithSkeptic(
      "Minimalist clean layout with 2-week timeline",
      "Clarification"
    );
    const contradiction = detectReplyContradiction(
      "Minimalist clean layout with 2-week timeline",
      ws.items
    );

    const replyRes = await recordClientReply({
      briefId,
      shareLinkId: valid.shareLink.id,
      questionId: firstQ.id,
      clientLabel: "Bakery Owner",
      answerText: "Minimalist clean layout with 2-week timeline",
      expectedVersion: ws.brief.version,
      verifiedItem: skepticReply.item!,
      contradiction,
    });
    expect(replyRes.briefVersion).toBe(2);

    // 5. Stale write protection (optimistic concurrency)
    await expect(
      updateItemAsDeveloper({
        itemId: ws.items[0].id,
        userId: devUserId,
        expectedVersion: 1, // stale! current is 2
        patch: { label: "Stale attempt" },
      })
    ).rejects.toThrow(/modified elsewhere/i);

    // 6. Two-sided approval -> locked_approved
    const clientApp = await approveBrief({
      briefId,
      actor: "client",
      expectedVersion: 2,
    });
    expect(clientApp.locked).toBe(false);
    expect(clientApp.brief.status).toBe("client_approved");

    const devApp = await approveBrief({
      briefId,
      actor: "developer",
      userId: devUserId,
      expectedVersion: 3,
    });
    expect(devApp.locked).toBe(true);
    expect(devApp.brief.status).toBe("approved_locked");
    expect(devApp.brief.approved_version).toBe(4);

    // 7. Create milestone linked to a Confirmed item & client approves it
    ws = await getFullBriefWorkspace(briefId, devUserId);
    const confirmedItem = ws.items.find((i) => i.status === "Confirmed");
    expect(confirmedItem).toBeDefined();

    const ms = await createMilestone({
      briefId,
      userId: devUserId,
      title: "Phase 1 Delivery",
      description: "Five pages + product catalogue live",
      dueDate: "2026-06-01",
      linkedItemIds: [confirmedItem!.id],
      expectedVersion: ws.brief.version,
    });
    expect(ms.briefVersion).toBe(5);

    const msApproved = await approveMilestoneAsClient({
      milestoneId: ms.milestone.id,
      briefId,
      expectedVersion: 5,
    });
    expect(msApproved.milestone.client_approved).toBe(true);
    expect(msApproved.milestone.status).toBe("completed");

    // Dashboard metrics reflect completed milestone
    const dash = await listBriefsForDeveloper(devUserId);
    expect(dash.completedMilestonesCount).toBe(1);
    expect(dash.pendingMilestonesCount).toBe(0);

    // 8. Scope Shield persistent change-request lifecycle against signed v4
    ws = await getFullBriefWorkspace(briefId, devUserId);
    const signedV4 = ws.versions.find(
      (v) => v.version_number === 4 && v.approval_state === "locked_approved"
    );
    expect(signedV4).toBeDefined();

    const shieldRes = runScopeShieldComparison({
      signedVersionNumber: signedV4!.version_number,
      signedSections: signedV4!.snapshot.brief_sections,
      signedConfirmedItems: signedV4!.snapshot.items.filter(
        (i) => i.status === "Confirmed"
      ),
      newRequestText: "Also add online cake ordering with Stripe checkout and an iOS app.",
    });
    const cr = await createScopeChangeRequest({
      briefId,
      userId: devUserId,
      signedVersionNumber: signedV4!.version_number,
      newRequestText: "Also add online cake ordering with Stripe checkout and an iOS app.",
      comparisonResult: shieldRes,
      confirmSave: false,
    });
    expect(cr.changeRequest.status).toBe("draft");

    const proposed = await updateScopeChangeRequestStatus({
      changeRequestId: cr.changeRequest.id,
      userId: devUserId,
      status: "proposed",
    });
    expect(proposed.changeRequest.status).toBe("proposed");

    // 9. Editing after lock supersedes approval and resets approved_version while preserving locked v4
    const afterEdit = await updateItemAsDeveloper({
      itemId: confirmedItem!.id,
      userId: devUserId,
      expectedVersion: proposed.briefVersion,
      patch: { label: "Updated 6-page bakery website", status: "Confirmed" },
    });
    expect(afterEdit.item.source).toBe("USER");
    ws = await getFullBriefWorkspace(briefId, devUserId);
    expect(ws.brief.status).toBe("in_review");
    expect(ws.brief.approved_version).toBeNull();
    const lockedV4StillImmutable = ws.versions.find((v) => v.version_number === 4);
    expect(lockedV4StillImmutable?.approval_state).toBe("locked_approved");

    // 10. Revoking share link immediately blocks client access
    await revokeShareLink({ shareLinkId: share.share_link_id, userId: devUserId });
    await expect(validateShareCode(share.raw_code_once)).rejects.toThrow(/revoked/i);
  });
});
