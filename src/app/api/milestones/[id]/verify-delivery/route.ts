import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth/session";
import { getFullBriefWorkspace } from "@/lib/db/brief-store";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  probePublicStagingUrl,
  verifyMilestoneDelivery,
} from "@/lib/pipeline/delivery-check";
import { DeliveryVerifySchema } from "@/lib/schemas/brief";
import { assertSameOrigin } from "@/lib/security/origin";
import { AppError, toErrorResponse } from "@/lib/db/errors";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(req);
    const dev = await requireDeveloper();
    const { id: milestoneId } = await context.params;

    const body = await req.json().catch(() => null);
    const parsed = DeliveryVerifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message:
            parsed.error.issues[0]?.message ||
            "Please enter at least 10 characters of delivery notes.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    // Locate milestone & verify developer ownership via workspace
    const admin = createAdminSupabaseClient();
    let briefId: string | undefined;

    if (admin) {
      const { data: ms, error: msErr } = await admin
        .from("milestones")
        .select("id, brief_id")
        .eq("id", milestoneId)
        .single();
      if (msErr || !ms) {
        throw new AppError("NOT_FOUND", "Milestone not found.", 404);
      }
      briefId = ms.brief_id as string;
    } else {
      // Local dev fallback: find brief owning milestone
      const { listBriefsForDeveloper } = await import("@/lib/db/brief-store");
      const { briefs } = await listBriefsForDeveloper(dev.id);
      for (const b of briefs) {
        const candidateWs = await getFullBriefWorkspace(b.id, dev.id);
        if (candidateWs.milestones.some((m) => m.id === milestoneId)) {
          briefId = b.id;
          break;
        }
      }
    }

    if (!briefId) {
      throw new AppError("NOT_FOUND", "Milestone not found.", 404);
    }

    const ws = await getFullBriefWorkspace(briefId, dev.id);
    const milestone = ws.milestones.find((m) => m.id === milestoneId);
    if (!milestone) {
      throw new AppError("NOT_FOUND", "Milestone not found.", 404);
    }

    const confirmedItems = ws.items.filter((i) => i.status === "Confirmed");
    const linked =
      milestone.linked_item_ids.length > 0
        ? confirmedItems.filter((i) => milestone.linked_item_ids.includes(i.id))
        : confirmedItems.filter(
            (i) => i.category === "deliverable" || i.category === "feature"
          );

    const requirements = linked.length > 0 ? linked : confirmedItems;
    const staging = parsed.data.staging_url
      ? await probePublicStagingUrl(parsed.data.staging_url)
      : undefined;

    const result = verifyMilestoneDelivery({
      milestoneTitle: milestone.title,
      requirements,
      deliveryNotes: parsed.data.delivery_notes,
      staging,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
