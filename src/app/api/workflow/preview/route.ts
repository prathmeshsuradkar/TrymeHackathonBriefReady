import { NextRequest, NextResponse } from "next/server";
import { AssistantChatSchema, ReviewRequestSchema } from "@/lib/schemas/brief";
import { runBriefAnalysisPipeline } from "@/lib/pipeline/orchestrator";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { assertSameOrigin } from "@/lib/security/origin";
import { redactSensitivePII } from "@/lib/security/redact";
import { toErrorResponse } from "@/lib/db/errors";

const ASSISTANT_SYSTEM_PROMPT = `You are the BriefReady AI Help Assistant embedded inside the BriefReady application.
BriefReady turns unstructured client requests (text, voice dictation, PDFs, audio notes, or multi-turn threads) into evidence-verified project briefs.
Key rules and features you explain concisely and accurately:
- Central Rule: Never present an assumption as a fact. Only QUOTE (verified verbatim by The Skeptic at exact character offsets), CLIENT (verified client reply), or USER (explicit developer edit) can be Confirmed. Unresolved fields always read "To be confirmed".
- The Skeptic: Pure TypeScript gate (zero LLM calls) verifying exact verbatim quotes and downgrading vague terms ("modern", "ASAP", "affordable") to Unclear.
- Client Portal (/c/[code]): Zero-account expiring 192-bit share link with Three Possible Readings ("Possible reading, not a fact"), one-tap options, 6-language translation, Realtime Broadcast + 5s polling fallback, and two-sided approval lock.
- Scope Shield: Compares post-sign-off requests strictly against the locked signed version using semantic pgvector/concept matching + numeric checks, flagging additions "Not in the confirmed brief".
- Milestones & Pre-Approval Delivery Check: Links milestones to Confirmed items and checks delivery notes + public HTTPS staging URLs before requesting client approval.
- Custom Agency Templates & Gmail Notifications: Configured in /settings; Voice Dictation & PDF/Audio upload available on /briefs/new; Live Sandbox on /workflow; One-click Judge Demo on /login and landing.
Keep answers concise (2-5 sentences or short bullets), helpful, and never invent features that do not exist.`;

function deterministicHelpFallback(message: string): string {
  const q = message.toLowerCase();
  if (q.includes("skeptic") || q.includes("confirm") || q.includes("unclear")) {
    return "The Skeptic is a pure TypeScript verification gate (zero LLM calls) that checks every extracted quote verbatim at its exact character offset. Vague buzzwords like 'modern' or 'ASAP' are downgraded to Unclear with Three Possible Readings, and unresolved items always stay 'To be confirmed' until the client answers or you edit them.";
  }
  if (q.includes("scope shield") || q.includes("change")) {
    return "Scope Shield compares any new post-approval client message strictly against your locked signed version using semantic vector matching and numeric checks. Additions not in the locked brief are flagged 'Not in the confirmed brief' with a neutral change-request note saved as a Draft until you confirm and propose it.";
  }
  if (q.includes("demo") || q.includes("judge") || q.includes("login")) {
    return "Click 'Instant Judge Demo' or 'Launch Demo' in the top bar or on /login to sign in immediately with a pre-seeded Bakery brief (ready to share) and a locked SaaS brief (ready to test Scope Shield and Delivery Checks).";
  }
  if (q.includes("voice") || q.includes("pdf") || q.includes("audio") || q.includes("upload")) {
    return "On /briefs/new, you can use Voice Dictation for live Speech-to-Text or upload .pdf, .txt, .md, and audio (.mp3, .wav, .m4a, .webm) meeting notes. Extracted text is automatically PII-redacted before running through The Skeptic.";
  }
  if (q.includes("gmail") || q.includes("notification") || q.includes("template") || q.includes("checklist")) {
    return "Open Profile & Settings (/settings) to create Custom Agency Checklists & Templates (selectable on /briefs/new) and configure Gmail notifications, triggers, and test alerts.";
  }
  return "I can help you with BriefReady's 6-stage verification pipeline, The Skeptic, Scope Shield, 6-language Client Portal (/c/[code]), Voice Dictation, PDF/audio uploads, Custom Templates, and Gmail alerts. Ask a specific question or paste a vague client sentence to see how BriefReady handles it!";
}

async function handleAssistantChat(body: unknown) {
  const parsed = AssistantChatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error_code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message || "Invalid chat message.",
      },
      { status: 400 }
    );
  }

  const cleanMessage = redactSensitivePII(parsed.data.message).redactedText;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.includes("your-google-ai-studio")) {
    return NextResponse.json({
      reply: deterministicHelpFallback(cleanMessage),
      provider: "fallback",
    });
  }

  const model = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const contents = [
    ...parsed.data.history.map((h) => ({
      role: h.role === "assistant" ? "model" : "user",
      parts: [{ text: redactSensitivePII(h.content).redactedText }],
    })),
    {
      role: "user",
      parts: [
        {
          text: parsed.data.pathname
            ? `[Current route: ${parsed.data.pathname}]\n${cleanMessage}`
            : cleanMessage,
        },
      ],
    },
  ];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: ASSISTANT_SYSTEM_PROMPT }] },
        contents,
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 500,
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return NextResponse.json({
        reply: deterministicHelpFallback(cleanMessage),
        provider: "fallback",
      });
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return NextResponse.json({
      reply: text || deterministicHelpFallback(cleanMessage),
      provider: text ? "gemini" : "fallback",
    });
  } catch {
    return NextResponse.json({
      reply: deterministicHelpFallback(cleanMessage),
      provider: "fallback",
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Public read-only endpoint serving both the /workflow pipeline sandbox
 * and the embedded Gemini Help Assistant chat.
 */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const ip = req.headers.get("x-forwarded-for") || "local";
    const rate = await checkRateLimit({
      key: `workflow_preview:${ip}`,
      limit: 30,
      windowSeconds: 60,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error_code: "RATE_LIMITED",
          message: "Too many requests. Please wait a minute.",
        },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    if (body && (body.mode === "chat" || typeof body.message === "string")) {
      return await handleAssistantChat(body);
    }

    const parsed = ReviewRequestSchema.safeParse({
      ...(typeof body === "object" && body !== null ? body : {}),
      persist: false,
    });
    if (!parsed.success) {
      return NextResponse.json(
        {
          error_code: "VALIDATION_ERROR",
          message:
            parsed.error.issues[0]?.message ||
            "Invalid text for pipeline preview.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const review = await runBriefAnalysisPipeline({
      title: parsed.data.title,
      text: parsed.data.text,
      projectType: parsed.data.project_type,
    });

    return NextResponse.json(review, { status: 200 });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
