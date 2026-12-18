import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth/session";
import {
  createScopeChangeRequest,
  getFullBriefWorkspace,
  queryPgVectorMatchesForScopeShield,
} from "@/lib/db/brief-store";
import { runScopeShieldComparison } from "@/lib/pipeline/scope-shield";
import { ScopeShieldSchema } from "@/lib/schemas/brief";
import { redactSensitivePII, sanitizeRequestInput } from "@/lib/security/redact";
import { assertSameOrigin } from "@/lib/security/origin";
import { AppError, toErrorResponse } from "@/lib/db/errors";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const dev = await requireDeveloper();
    const body = await req.json().catch(() => null);
    const parsed = ScopeShieldSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message: "Invalid Scope Shield request.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const ws = await getFullBriefWorkspace(parsed.data.brief_id, dev.id);

    // Scope Shield rule (A11 & TD-10): compares strictly against the signed locked version!
    const signedVersion = ws.versions.find(
      (v) => v.approval_state === "locked_approved"
    );

    if (!signedVersion) {
      throw new AppError(
        "NO_SIGNED_VERSION",
        "Scope Shield requires a two-sided locked approved version first. Complete client + developer approval before running post-sign-off scope checks.",
        409
      );
    }

    const cleaned = redactSensitivePII(
      sanitizeRequestInput(parsed.data.new_request_text)
    ).redactedText;

    const signedConfirmed = signedVersion.snapshot.items.filter(
      (i) => i.status === "Confirmed"
    );
    const signedSections = signedVersion.snapshot.brief_sections;
    const signedCorpus = [
      ...signedSections.deliverables,
      ...signedSections.features,
      ...signedSections.constraints,
      ...signedSections.responsibilities,
      ...signedSections.timeline,
      ...signedSections.objectives,
    ]
      .filter((l) => l.source !== "UNRESOLVED")
      .map((l) => ({ itemId: l.item_id ?? undefined, text: l.text }));

    const pgvectorMatches = await queryPgVectorMatchesForScopeShield({
      briefId: ws.brief.id,
      signedVersionNumber: signedVersion.version_number,
      signedCorpus: [
        ...signedCorpus,
        ...signedConfirmed.map((i) => ({ text: `${i.label} ${i.quote}` })),
      ],
      newRequestText: cleaned,
    });

    const comparison = runScopeShieldComparison({
      signedVersionNumber: signedVersion.version_number,
      signedSections,
      signedConfirmedItems: signedConfirmed,
      newRequestText: cleaned,
      pgvectorMatches,
    });

    const persisted = await createScopeChangeRequest({
      briefId: ws.brief.id,
      userId: dev.id,
      signedVersionNumber: signedVersion.version_number,
      newRequestText: cleaned,
      comparisonResult: comparison,
      noteOverride: parsed.data.change_request_note,
      confirmSave: Boolean(parsed.data.confirm_save),
    });

    return NextResponse.json(
      {
        ...comparison,
        change_request: persisted.changeRequest,
        brief_version: persisted.briefVersion,
      },
      { status: 200 }
    );
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
