import { NextRequest, NextResponse } from "next/server";
import { ReviewRequestSchema } from "@/lib/schemas/brief";
import { requireDeveloper } from "@/lib/auth/session";
import { runBriefAnalysisPipeline } from "@/lib/pipeline/orchestrator";
import {
  createBriefFromReview,
  getAgencyTemplateById,
} from "@/lib/db/brief-store";
import { extractDocumentForBrief } from "@/lib/ingest/extract-document";
import type { ChecklistDecision } from "@/lib/pipeline/rules-engine";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { assertSameOrigin } from "@/lib/security/origin";
import { toErrorResponse } from "@/lib/db/errors";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const dev = await requireDeveloper();

    const rate = await checkRateLimit({
      key: `review:${dev.id}`,
      limit: 20,
      windowSeconds: 60,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error_code: "RATE_LIMITED",
          message:
            "Too many analysis requests. Please wait a minute and retry.",
          details: { reset_at: rate.resetAt },
        },
        { status: 429 }
      );
    }

    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData().catch(() => null);
      const file = formData?.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          {
            error_code: "VALIDATION_ERROR",
            message:
              "Please select a .pdf, .txt, .md, or audio file to upload.",
          },
          { status: 400 }
        );
      }

      try {
        const arrayBuf = await file.arrayBuffer();
        const extracted = await extractDocumentForBrief({
          filename: file.name || "uploaded-brief",
          mimeType: file.type || "",
          buffer: Buffer.from(arrayBuf),
        });
        return NextResponse.json(extracted, { status: 200 });
      } catch (ingestErr) {
        return NextResponse.json(
          {
            error_code: "INGEST_ERROR",
            message:
              ingestErr instanceof Error
                ? ingestErr.message
                : "Could not extract uploaded file.",
          },
          { status: 400 }
        );
      }
    }

    const body = await req.json().catch(() => null);
    const parsed = ReviewRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message:
            parsed.error.issues[0]?.message ||
            "Invalid request body for review.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    let customDecisions: ChecklistDecision[] | undefined;
    let resolvedProjectType = parsed.data.project_type;
    if (parsed.data.template_id) {
      const tpl = await getAgencyTemplateById(parsed.data.template_id, dev.id);
      if (tpl) {
        customDecisions = tpl.decisions;
        if (resolvedProjectType === "auto") {
          resolvedProjectType = tpl.base_project_type;
        }
      }
    }

    const review = await runBriefAnalysisPipeline({
      title: parsed.data.title,
      text: parsed.data.text,
      projectType: resolvedProjectType,
      customDecisions,
    });

    if (parsed.data.persist) {
      const persisted = await createBriefFromReview({
        userId: dev.id,
        userEmail: dev.email,
        userFullName: dev.fullName,
        review,
      });
      return NextResponse.json(
        {
          ...review,
          brief_id: persisted.briefId,
          version: persisted.version,
        },
        { status: 201 }
      );
    }

    return NextResponse.json(review, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
