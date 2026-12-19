import { describe, it, expect } from "vitest";
import { detectChecklistGaps } from "@/lib/pipeline/rules-engine";
import { extractDocumentForBrief } from "@/lib/ingest/extract-document";
import { buildGmailComposeUrl } from "@/lib/notifications/gmail";
import { runBriefAnalysisPipeline } from "@/lib/pipeline/orchestrator";

describe("New Features: Custom Templates, File Ingestion, Gmail Alerts", () => {
  it("merges custom agency checklist decisions into gap detection and question generation", async () => {
    const customDecisions = [
      {
        id: "custom_wcag",
        label: "WCAG 2.1 AA compliance",
        category: "constraint" as const,
        weight: 4.5,
        keywords: ["wcag", "accessibility", "a11y"],
        question: "Do you require WCAG 2.1 AA accessibility compliance?",
        one_tap_options: ["Yes, WCAG 2.1 AA", "Best effort"],
      },
    ];

    const gaps = detectChecklistGaps(
      "I need a 5-page website for my bakery.",
      "website",
      [],
      customDecisions
    );
    expect(gaps.missingDecisions.some((d) => d.id === "custom_wcag")).toBe(true);

    const review = await runBriefAnalysisPipeline({
      text: "I need a 5-page website for my bakery.",
      projectType: "website",
      customDecisions,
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
    expect(
      review.questions.some((q) =>
        q.question_text.includes("WCAG 2.1 AA accessibility")
      )
    ).toBe(true);
  });

  it("extracts text/markdown files and redacts PII before pipeline ingestion", async () => {
    const md =
      "# Bakery Project Brief\nEmail owner@bakery.test or call +1-415-555-0199. We need a 5-page website and an enquiry form.";
    const extracted = await extractDocumentForBrief({
      filename: "meeting-notes.md",
      mimeType: "text/markdown",
      buffer: Buffer.from(md, "utf8"),
    });

    expect(extracted.source_type).toBe("text");
    expect(extracted.provider).toBe("utf8");
    expect(extracted.redactions_count).toBeGreaterThanOrEqual(2);
    expect(extracted.text).toContain("[REDACTED_EMAIL]");
    expect(extracted.text).toContain("[REDACTED_PHONE]");
    expect(extracted.text).not.toContain("owner@bakery.test");
  });

  it("rejects unsupported file extensions safely", async () => {
    await expect(
      extractDocumentForBrief({
        filename: "malware.exe",
        mimeType: "application/octet-stream",
        buffer: Buffer.from("MZ90", "utf8"),
      })
    ).rejects.toThrow(/Unsupported file type/i);
  });

  it("builds valid Gmail compose links for notification alerts", () => {
    const url = buildGmailComposeUrl({
      to: "dev@studio.com",
      subject: "[BriefReady] Bakery Site — Client replied",
      body: "Client answered Q1.",
    });
    expect(url).toContain("https://mail.google.com/mail/");
    expect(url).toContain("to=dev%40studio.com");
    expect(url).toContain("Bakery+Site");
  });
});
