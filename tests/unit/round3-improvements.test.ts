import { describe, it, expect } from "vitest";
import {
  computeConceptEmbedding,
  computeSemanticMatchScore,
  cosineSimilarity,
} from "@/lib/ml/semantic";
import { runScopeShieldComparison } from "@/lib/pipeline/scope-shield";
import { generateBriefFromVerifiedItems } from "@/lib/pipeline/brief-writer";
import { parseConversationThread } from "@/lib/pipeline/thread-parser";
import { runBriefAnalysisPipeline } from "@/lib/pipeline/orchestrator";
import {
  PORTAL_UI_COPY,
  translatePortalContent,
} from "@/lib/i18n/portal";
import {
  probePublicStagingUrl,
  verifyMilestoneDelivery,
} from "@/lib/pipeline/delivery-check";
import type { BriefItem } from "@/lib/schemas/brief";

describe("Round 3 Improvements", () => {
  it("Improvement 1: recognizes paraphrased scope items semantically without false positives", () => {
    const embA = computeConceptEmbedding("Stripe checkout integration");
    const embB = computeConceptEmbedding("online payment gateway billing");
    expect(embA).toHaveLength(256);
    expect(cosineSimilarity(embA, embB)).toBeGreaterThan(0.5);
    expect(
      computeSemanticMatchScore(
        "Stripe checkout integration",
        "online payment gateway billing"
      )
    ).toBeGreaterThan(0.58);

    const signedItems: BriefItem[] = [
      {
        id: "11111111-1111-4111-8111-111111111111",
        status: "Confirmed",
        category: "feature",
        label: "Online payment gateway checkout",
        quote: "online payment gateway checkout",
        start: 0,
        end: 31,
        source: "QUOTE",
        origin: "rules",
        hint: "",
        is_edited: false,
        version: 1,
      },
    ];
    const { sections } = generateBriefFromVerifiedItems(signedItems, "Website");
    const shield = runScopeShieldComparison({
      signedVersionNumber: 1,
      signedSections: sections,
      signedConfirmedItems: signedItems,
      newRequestText:
        "Please make sure Stripe card billing works smoothly. Also build a native Android mobile app.",
    });

    const stripeClause = shield.items.find((i) =>
      i.clause.toLowerCase().includes("stripe")
    );
    const androidClause = shield.items.find((i) =>
      i.clause.toLowerCase().includes("android")
    );
    expect(stripeClause?.classification).toBe("in_scope");
    expect(stripeClause?.match_method).toBe("semantic");
    expect(androidClause?.classification).toBe("not_in_confirmed_brief");
  });

  it("Improvement 2: parses multi-turn threads, attributes speakers, flags contradictions, and keeps exact offsets", async () => {
    const thread = [
      "[10:05 AM] Maya (Client): Hi! We need a 5-page website for our bakery with an enquiry form. Budget is $2,000.",
      "[10:12 AM] Developer: Should we build it in Next.js with deployment on Vercel?",
      "[10:18 AM] Maya (Client): Actually make it 8 pages instead of 5, and budget can go up to $3,200.",
    ].join("\n");

    const parsed = parseConversationThread(thread);
    expect(parsed.is_thread).toBe(true);
    expect(parsed.message_count).toBe(3);
    expect(parsed.messages[1].role).toBe("developer");
    expect(parsed.contradictions.length).toBeGreaterThanOrEqual(2);

    const review = await runBriefAnalysisPipeline({
      text: thread,
      skipCache: true,
      llmAdapters: {
        primary: async () => {
          throw new Error("not configured");
        },
        secondary: async () => {
          throw new Error("not configured");
        },
      },
    });

    expect(review.thread_analysis?.is_thread).toBe(true);
    // Developer turn suggestions must never be auto-Confirmed
    const devConstraint = review.items.find(
      (i) =>
        i.quote.toLowerCase() === "next.js" ||
        i.quote.toLowerCase() === "vercel"
    );
    if (devConstraint) {
      expect(devConstraint.status).toBe("Unclear");
    }

    // All QUOTE items must still match exact substrings in original_text
    for (const item of review.items) {
      if (item.source === "QUOTE" && item.start !== null && item.end !== null) {
        expect(review.original_text.slice(item.start, item.end)).toBe(
          item.quote
        );
      }
    }

    expect(
      review.questions.some(
        (q) =>
          q.question_text.toLowerCase().includes("turn") ||
          q.question_text.toLowerCase().includes("budget")
      )
    ).toBe(true);
  });

  it("Improvement 3: translates client portal content safely and verifies milestone delivery with SSRF guard", async () => {
    expect(PORTAL_UI_COPY.es.approveBrief).toBe("Aprobar Brief Final");
    expect(PORTAL_UI_COPY.hi.submit).toBe("सबमिट करें");

    const translated = await translatePortalContent({
      targetLang: "es",
      questions: [
        {
          id: "q1",
          question_text: "What is the target launch date?",
          possible_readings: [
            {
              id: "r1",
              label: "Within 2 weeks",
              description: "Fast turnaround",
            },
          ],
          one_tap_options: ["Within 2 weeks"],
        },
      ],
      briefLines: [{ id: "l1", text: "To be confirmed" }],
    });

    expect(translated.target_lang).toBe("es");
    expect(translated.questions.q1).toBeDefined();
    expect(translated.brief_lines.l1).toBeTruthy();

    // SSRF guard rejects localhost, private LAN, and HTTP
    const localProbe = await probePublicStagingUrl("http://localhost:3000");
    expect(localProbe?.reachable).toBe(false);
    const metaProbe = await probePublicStagingUrl(
      "https://169.254.169.254/latest/meta-data"
    );
    expect(metaProbe?.reachable).toBe(false);
    expect(metaProbe?.error).toContain("blocked");

    const delivery = verifyMilestoneDelivery({
      milestoneTitle: "Phase 1: Core Website",
      requirements: [
        {
          id: "item-1",
          status: "Confirmed",
          category: "feature",
          label: "Online enquiry form",
          quote: "online enquiry form",
          start: 0,
          end: 19,
          source: "QUOTE",
          origin: "rules",
          hint: "",
          is_edited: false,
          version: 1,
        },
        {
          id: "item-2",
          status: "Confirmed",
          category: "feature",
          label: "Stripe payment checkout",
          quote: "Stripe payment checkout",
          start: 20,
          end: 43,
          source: "QUOTE",
          origin: "rules",
          hint: "",
          is_edited: false,
          version: 1,
        },
      ],
      deliveryNotes:
        "Deployed the contact and online enquiry form with email notifications.",
    });

    expect(delivery.verified_count).toBe(1);
    expect(delivery.missing_count).toBe(1);
    expect(delivery.readiness).toBe("gaps_detected");
  });
});
