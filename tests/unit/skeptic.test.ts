import { describe, it, expect } from "vitest";
import {
  findVagueTermsInText,
  runSkeptic,
  verifyClientReplyWithSkeptic,
} from "@/lib/pipeline/skeptic";
import type { BriefItem } from "@/lib/schemas/brief";

describe("THE SKEPTIC — Deterministic Quote & Fact Verification", () => {
  const sampleText =
    "We need a 5-page website with a contact form and Stripe checkout. It should look modern and be ready ASAP.";

  it("keeps Confirmed items when quote matches verbatim at exact offsets", () => {
    const start = sampleText.indexOf("5-page website");
    const end = start + "5-page website".length;

    const items: BriefItem[] = [
      {
        status: "Confirmed",
        category: "deliverable",
        label: "5-page website",
        quote: "5-page website",
        start,
        end,
        source: "QUOTE",
        origin: "llm_primary",
        hint: "",
        is_edited: false,
        version: 1,
      },
    ];

    const report = runSkeptic(sampleText, items);
    expect(report.verifiedItems).toHaveLength(1);
    expect(report.verifiedItems[0].status).toBe("Confirmed");
    expect(report.rejectedItems).toHaveLength(0);
    expect(report.downgradedItems).toHaveLength(0);
  });

  it("repairs shifted offsets deterministically and picks nearest occurrence on repeated phrases", () => {
    const repeated = "Include a contact form on Home and a contact form on Support.";
    const secondIdx = repeated.lastIndexOf("contact form");

    const items: BriefItem[] = [
      {
        status: "Confirmed",
        category: "feature",
        label: "Support contact form",
        quote: "contact form",
        start: secondIdx - 2, // slightly shifted near the 2nd occurrence
        end: secondIdx + 10,
        source: "QUOTE",
        origin: "llm_primary",
        hint: "",
        is_edited: false,
        version: 1,
      },
    ];

    const report = runSkeptic(repeated, items);
    expect(report.verifiedItems).toHaveLength(1);
    const verified = report.verifiedItems[0];
    expect(verified.start).toBe(secondIdx);
    expect(repeated.slice(verified.start!, verified.end!)).toBe("contact form");
  });

  it("rejects hallucinated quotes not present in the original text", () => {
    const items: BriefItem[] = [
      {
        status: "Confirmed",
        category: "feature",
        label: "Custom AI chatbot included",
        quote: "Custom AI chatbot included",
        start: 10,
        end: 36,
        source: "QUOTE",
        origin: "llm_primary",
        hint: "",
        is_edited: false,
        version: 1,
      },
    ];

    const report = runSkeptic(sampleText, items);
    expect(report.verifiedItems).toHaveLength(0);
    expect(report.rejectedItems).toHaveLength(1);
  });

  it("downgrades Confirmed items containing unclarified vague terms even if mixed with numbers", () => {
    const mixed = "We need a modern 5-page website ready ASAP.";
    const items: BriefItem[] = [
      {
        status: "Confirmed",
        category: "deliverable",
        label: "Modern 5-page website",
        quote: "modern 5-page website",
        start: mixed.indexOf("modern 5-page website"),
        end: mixed.indexOf("modern 5-page website") + "modern 5-page website".length,
        source: "QUOTE",
        origin: "llm_primary",
        hint: "",
        is_edited: false,
        version: 1,
      },
    ];

    const report = runSkeptic(mixed, items);
    expect(report.verifiedItems).toHaveLength(1);
    expect(report.verifiedItems[0].status).toBe("Unclear");
    expect(report.downgradedItems).toHaveLength(1);
  });

  it("handles Unicode text and preserves negation verbatim without dropping negators", () => {
    const unicodeText = "Café Crème Bakery — 5 pages, do not include a blog.";
    const quote = "do not include a blog";
    const start = unicodeText.indexOf(quote);
    const report = runSkeptic(unicodeText, [
      {
        status: "Confirmed",
        category: "constraint",
        label: "Exclusion: do not include a blog",
        quote,
        start,
        end: start + quote.length,
        source: "QUOTE",
        origin: "rules",
        hint: "",
        is_edited: false,
        version: 1,
      },
    ]);
    expect(report.verifiedItems).toHaveLength(1);
    expect(report.verifiedItems[0].quote).toBe("do not include a blog");
    expect(report.verifiedItems[0].status).toBe("Confirmed");
  });

  it("prevents KB checklist suggestions from ever holding Confirmed status", () => {
    const items: BriefItem[] = [
      {
        status: "Confirmed",
        category: "constraint",
        label: "Hosting setup",
        quote: "",
        start: null,
        end: null,
        source: "KB",
        origin: "rules",
        hint: "",
        is_edited: false,
        version: 1,
      },
    ];

    const report = runSkeptic(sampleText, items);
    expect(report.verifiedItems[0].status).toBe("Missing");
    expect(report.downgradedItems).toHaveLength(1);
  });

  it("detects vague terms cleanly without false word-substring hits", () => {
    const hits = findVagueTermsInText("It should be modern, simple, and ready ASAP.");
    const terms = hits.map((h) => h.term);
    expect(terms).toContain("modern");
    expect(terms).toContain("simple");
    expect(terms).toContain("asap");
  });

  it("verifies client replies and flags pure vague replies as Unclear", () => {
    const concrete = verifyClientReplyWithSkeptic(
      "We need 5 pages and launch on May 15, 2026.",
      "Scope"
    );
    expect(concrete.verified).toBe(true);
    expect(concrete.item?.status).toBe("Confirmed");
    expect(concrete.item?.source).toBe("CLIENT");

    const vagueReply = verifyClientReplyWithSkeptic("Just make it modern", "Style");
    expect(vagueReply.verified).toBe(true);
    expect(vagueReply.item?.status).toBe("Unclear");
  });
});
