import { NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth/session";
import { listBriefsForDeveloper } from "@/lib/db/brief-store";
import { toErrorResponse } from "@/lib/db/errors";

export async function GET() {
  try {
    const dev = await requireDeveloper();
    const data = await listBriefsForDeveloper(dev.id);
    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

