import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth/session";
import { extractDocumentForBrief } from "@/lib/ingest/extract-document";
import { assertSameOrigin } from "@/lib/security/origin";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { toErrorResponse } from "@/lib/db/errors";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const dev = await requireDeveloper();

    const rate = await checkRateLimit({
      key: `ingest:${dev.id}`,
      limit: 20,
      windowSeconds: 60,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error_code: "RATE_LIMITED",
          message: "Too many file uploads. Please wait a minute.",
        },
        { status: 429 }
      );
    }

    const formData = await req.formData().catch(() => null);
    const file = formData?.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message: "Please select a .pdf, .txt, .md, or audio file to upload.",
        },
        { status: 400 }
      );
    }

    const arrayBuf = await file.arrayBuffer();
    const result = await extractDocumentForBrief({
      filename: file.name || "uploaded-brief",
      mimeType: file.type || "",
      buffer: Buffer.from(arrayBuf),
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof Error && !("status" in err)) {
      return NextResponse.json(
        { error_code: "INGEST_ERROR", message: err.message },
        { status: 400 }
      );
    }
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
