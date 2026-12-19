import { NextRequest, NextResponse } from "next/server";
import { ClientReplySchema } from "@/lib/schemas/brief";
import {
  getFullBriefWorkspace,
  recordClientReply,
  validateShareCode,
} from "@/lib/db/brief-store";
import { verifyClientReplyWithSkeptic } from "@/lib/pipeline/skeptic";
import { detectReplyContradiction } from "@/lib/pipeline/scope-shield";
import { dispatchBriefNotification } from "@/lib/notifications/gmail";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { AppError, toErrorResponse } from "@/lib/db/errors";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") || "local";
    const rate = await checkRateLimit({
      key: `client_reply:${ip}`,
      limit: 30,
      windowSeconds: 60,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error_code: "RATE_LIMITED", message: "Too many replies submitted." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = ClientReplySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message: "Invalid reply payload.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const { shareLink, briefId } = await validateShareCode(parsed.data.code);
    const ws = await getFullBriefWorkspace(briefId);
    const question = ws.questions.find((q) => q.id === parsed.data.question_id);

    if (!question) {
      throw new AppError("NOT_FOUND", "Clarification question not found.", 404);
    }

    // If client chose one of the Three Possible Readings, resolve its label cleanly
    let finalAnswerText = parsed.data.answer_text;
    if (parsed.data.selected_reading_id && question.possible_readings?.length) {
      const chosen = question.possible_readings.find(
        (r) => r.id === parsed.data.selected_reading_id
      );
      if (chosen) {
        finalAnswerText = `${chosen.label}: ${chosen.description}`;
      }
    }

    // Determine target brief section based on question vague term or linked item
    const linkedItem = question.item_id
      ? ws.items.find((i) => i.id === question.item_id)
      : undefined;
    const sectionKey =
      linkedItem?.section_key && linkedItem.section_key !== "unresolved_decisions"
        ? linkedItem.section_key
        : /budget|cost|price|platform|ios|android/i.test(question.question_text)
          ? "constraints"
          : /date|when|timeline|launch|asap|soon/i.test(question.question_text)
            ? "timeline"
            : /page|deliverable|format|concept/i.test(question.question_text)
              ? "deliverables"
              : "objectives";

    const questionTitle = question.vague_term
      ? `Clarification (${question.vague_term})`
      : question.question_text.slice(0, 64);

    // Run Skeptic verification on client reply
    const skepticRes = verifyClientReplyWithSkeptic(
      finalAnswerText,
      questionTitle,
      sectionKey
    );

    if (!skepticRes.verified || !skepticRes.item) {
      throw new AppError(
        "VALIDATION_ERROR",
        skepticRes.reason || "Reply failed verification.",
        400
      );
    }

    // Check for contradictions against earlier Confirmed items
    const contradiction = detectReplyContradiction(finalAnswerText, ws.items);

    const saved = await recordClientReply({
      briefId,
      shareLinkId: shareLink.id,
      questionId: question.id,
      clientLabel: parsed.data.client_label || "Client",
      answerText: finalAnswerText,
      selectedReadingId: parsed.data.selected_reading_id,
      expectedVersion: parsed.data.expected_version,
      verifiedItem: skepticRes.item,
      contradiction,
    });

    void dispatchBriefNotification({
      userId: ws.brief.user_id,
      briefId,
      briefTitle: ws.brief.title,
      eventType: contradiction.hasContradiction
        ? "contradiction_flagged"
        : "client_reply",
      summary: contradiction.hasContradiction
        ? `Contradiction flagged by ${parsed.data.client_label || "Client"}`
        : `${parsed.data.client_label || "Client"} answered Q${question.priority_rank}`,
      details: contradiction.hasContradiction
        ? contradiction.note
        : `Answer: "${finalAnswerText}"`,
    });

    return NextResponse.json(saved, { status: 201 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

