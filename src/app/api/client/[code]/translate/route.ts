import { NextRequest, NextResponse } from "next/server";
import {
  getFullBriefWorkspace,
  validateShareCode,
} from "@/lib/db/brief-store";
import { translatePortalContent } from "@/lib/i18n/portal";
import { PortalTranslateSchema } from "@/lib/schemas/brief";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { toErrorResponse } from "@/lib/db/errors";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const ip = req.headers.get("x-forwarded-for") || "local";
    const rate = await checkRateLimit({
      key: `client_translate:${ip}`,
      limit: 30,
      windowSeconds: 60,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error_code: "RATE_LIMITED", message: "Too many translation requests." },
        { status: 429 }
      );
    }

    const { code } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = PortalTranslateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message: "Unsupported target language.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const { briefId } = await validateShareCode(code);
    const ws = await getFullBriefWorkspace(briefId);

    const briefLines = Object.values(ws.brief.brief_sections)
      .flat()
      .map((l) => ({ id: l.id, text: l.text }));

    const translated = await translatePortalContent({
      targetLang: parsed.data.target_lang,
      questions: ws.questions,
      briefLines,
    });

    return NextResponse.json(translated, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
