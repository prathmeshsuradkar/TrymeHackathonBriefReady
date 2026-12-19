import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedDeveloper } from "@/lib/auth/session";
import {
  getFullBriefWorkspace,
  validateShareCode,
} from "@/lib/db/brief-store";
import { AppError, toErrorResponse } from "@/lib/db/errors";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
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

    return NextResponse.json(
      {
        brief_id: id,
        current_version: ws.brief.version,
        approved_version: ws.brief.approved_version,
        versions: ws.versions,
      },
      { status: 200 }
    );
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

