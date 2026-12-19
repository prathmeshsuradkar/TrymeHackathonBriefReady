import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedDeveloper } from "@/lib/auth/session";
import {
  getFullBriefWorkspace,
  validateShareCode,
} from "@/lib/db/brief-store";
import {
  generateAgreementCertificatePdfBuffer,
  generateBriefPdfBuffer,
  generateMarkdownExport,
  generateProvenanceMarkdown,
} from "@/lib/export/exporters";
import { AppError, toErrorResponse } from "@/lib/db/errors";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const format = req.nextUrl.searchParams.get("format") || "md";
    const code = req.nextUrl.searchParams.get("code");

    let ws;
    if (code) {
      const validated = await validateShareCode(code);
      if (validated.briefId !== id) {
        throw new AppError("FORBIDDEN", "Share code mismatch.", 403);
      }
      ws = await getFullBriefWorkspace(id);
    } else {
      const dev = await getAuthenticatedDeveloper();
      if (!dev) {
        throw new AppError("UNAUTHORIZED", "Authentication required.", 401);
      }
      ws = await getFullBriefWorkspace(id, dev.id);
    }

    const safeSlug =
      ws.brief.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 48) || "brief";

    if (format === "certificate") {
      const pdfBytes = generateAgreementCertificatePdfBuffer(ws);
      return new NextResponse(Buffer.from(pdfBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${safeSlug}-agreement-certificate-v${ws.brief.version}.pdf"`,
        },
      });
    }

    if (format === "pdf") {
      const pdfBytes = generateBriefPdfBuffer(ws, false);
      return new NextResponse(Buffer.from(pdfBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${safeSlug}-v${ws.brief.version}.pdf"`,
        },
      });
    }

    if (format === "provenance-pdf") {
      const pdfBytes = generateBriefPdfBuffer(ws, true);
      return new NextResponse(Buffer.from(pdfBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${safeSlug}-provenance-v${ws.brief.version}.pdf"`,
        },
      });
    }

    if (format === "provenance") {
      const md = generateProvenanceMarkdown(ws);
      return new NextResponse(md, {
        status: 200,
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": `attachment; filename="${safeSlug}-provenance-v${ws.brief.version}.md"`,
        },
      });
    }

    const md = generateMarkdownExport(ws);
    return new NextResponse(md, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeSlug}-v${ws.brief.version}.md"`,
      },
    });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
