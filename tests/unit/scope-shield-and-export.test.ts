import { describe, it, expect } from "vitest";
import {
  detectReplyContradiction,
  runScopeShieldComparison,
} from "@/lib/pipeline/scope-shield";
import { generateBriefFromVerifiedItems } from "@/lib/pipeline/brief-writer";
import {
  buildProvenanceMatrix,
  generateAgreementCertificatePdfBuffer,
  generateBriefPdfBuffer,
  generateMarkdownExport,
  generateProvenanceMarkdown,
} from "@/lib/export/exporters";
import { computeBriefContentHash } from "@/lib/security/crypto";
import type { BriefItem } from "@/lib/schemas/brief";
import type { FullBriefWorkspace } from "@/lib/db/brief-store";

describe("Contradictions, Scope Shield & Exports", () => {
  const confirmedItems: BriefItem[] = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      status: "Confirmed",
      category: "deliverable",
      label: "5-page marketing website",
      quote: "5-page marketing website",
      start: 0,
      end: 24,
      source: "QUOTE",
      origin: "rules",
      hint: "",
      is_edited: false,
      version: 1,
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      status: "Confirmed",
      category: "constraint",
      label: "Budget $3,500",
      quote: "$3,500",
      start: 30,
      end: 36,
      source: "QUOTE",
      origin: "rules",
      hint: "",
      is_edited: false,
      version: 1,
    },
  ];

  it("flags numeric and budget contradictions between new client reply and Confirmed items", () => {
    const conflict = detectReplyContradiction(
      "Actually we need 10 pages total.",
      confirmedItems
    );
    expect(conflict.hasContradiction).toBe(true);
    expect(conflict.note).toContain("5-page");
    expect(conflict.note).toContain("10 pages");

    const budgetConflict = detectReplyContradiction(
      "Let's cap the budget at $1,200 instead.",
      confirmedItems
    );
    expect(budgetConflict.hasContradiction).toBe(true);
    expect(budgetConflict.note).toContain("$3,500");
    expect(budgetConflict.note).toContain("$1,200");
  });

  it("marks post-sign-off additions as 'Not in the confirmed brief' in Scope Shield", () => {
    const { sections } = generateBriefFromVerifiedItems(confirmedItems, "Website");
    const shield = runScopeShieldComparison({
      signedVersionNumber: 2,
      signedSections: sections,
      signedConfirmedItems: confirmedItems,
      newRequestText:
        "We also need a custom mobile iOS app and a 12-page marketing website with multi-currency invoicing.",
    });

    expect(shield.compared_against_version).toBe(2);
    expect(shield.out_of_scope_count + shield.modified_count).toBeGreaterThanOrEqual(1);
    expect(shield.neutral_change_request_note).toContain(
      "not included in the current confirmed brief"
    );
  });

  it("generates Markdown, Provenance Markdown with locations/versions, and paginated PDF bytes", () => {
    const { sections } = generateBriefFromVerifiedItems(confirmedItems, "Website");
    const ws: FullBriefWorkspace = {
      brief: {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        user_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        title: "Acme Website",
        original_text: "5-page marketing website for $3,500",
        project_type: "website",
        status: "approved_locked",
        risk_score: 25,
        risk_level: "low",
        settled_count: 2,
        total_decisions: 8,
        brief_sections: sections,
        version: 2,
        approved_version: 2,
        client_approved_at: "2026-12-10T00:00:00.000Z",
        developer_approved_at: "2026-12-10T00:05:00.000Z",
        expires_at: null,
        created_at: "2026-12-10T00:00:00.000Z",
        updated_at: "2026-12-10T00:05:00.000Z",
      },
      items: confirmedItems.map((i) => ({ ...i, id: i.id! })),
      questions: [
        {
          id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          question_text: "Who owns the domain name?",
          vague_term: null,
          priority_rank: 1,
          decision_weight: 1.5,
          possible_readings: [],
          one_tap_options: ["Client owns domain"],
          status: "open",
        },
      ],
      replies: [],
      milestones: [],
      versions: [],
      audit_log: [],
      share_links: [],
      change_requests: [],
    };

    const md = generateMarkdownExport(ws);
    expect(md).toContain("Acme Website");
    expect(md).toContain("Clarification Questions");
    expect(md).toContain("Agreement record only");

    const matrix = buildProvenanceMatrix(ws);
    expect(matrix.some((r) => r.location.includes("chars 0–24"))).toBe(true);
    expect(matrix.every((r) => r.version === 2)).toBe(true);

    const prov = generateProvenanceMarkdown(ws);
    expect(prov).toContain("Provenance Report");
    expect(prov).toContain("QUOTE");
    expect(prov).toContain("v2");

    const pdf = generateBriefPdfBuffer(ws, false);
    expect(pdf.byteLength).toBeGreaterThan(800);
    expect(String.fromCharCode(...pdf.slice(0, 4))).toBe("%PDF");
    const pdfRawText = Buffer.from(pdf).toString("latin1");
    expect(pdfRawText).toContain("Page 1 of");
    expect(pdfRawText).toContain("APPROVAL & VERSION RECORD");

    const provPdf = generateBriefPdfBuffer(ws, true);
    expect(provPdf.byteLength).toBeGreaterThan(800);
    expect(String.fromCharCode(...provPdf.slice(0, 4))).toBe("%PDF");

    // SHA-256 content hash determinism & Agreement Certificate PDF
    const hashA = computeBriefContentHash({
      briefId: ws.brief.id,
      title: ws.brief.title,
      version: ws.brief.version,
      briefSections: ws.brief.brief_sections,
      confirmedItems: ws.items,
    });
    const hashB = computeBriefContentHash({
      briefId: ws.brief.id,
      title: ws.brief.title,
      version: ws.brief.version,
      briefSections: ws.brief.brief_sections,
      confirmedItems: [...ws.items].reverse(),
    });
    expect(hashA).toMatch(/^[a-f0-9]{64}$/);
    expect(hashA).toBe(hashB);

    const hashChanged = computeBriefContentHash({
      briefId: ws.brief.id,
      title: "Acme Website Updated",
      version: ws.brief.version,
      briefSections: ws.brief.brief_sections,
      confirmedItems: ws.items,
    });
    expect(hashChanged).not.toBe(hashA);

    const certPdf = generateAgreementCertificatePdfBuffer({
      ...ws,
      versions: [
        {
          id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          brief_id: ws.brief.id,
          version_number: 2,
          summary: "Client signed",
          approval_state: "locked_approved",
          created_by_type: "client",
          created_by_label: "Priya Mehta",
          created_at: "2026-12-10T00:00:00.000Z",
          snapshot: {
            brief_sections: sections,
            items: ws.items,
            questions: ws.questions,
            content_hash: hashA,
            client_signature: {
              signer_name: "Priya Mehta",
              method: "typed",
              typed_text: "Priya Mehta",
            },
          },
        },
      ],
    });
    expect(certPdf.byteLength).toBeGreaterThan(800);
    expect(String.fromCharCode(...certPdf.slice(0, 4))).toBe("%PDF");
    const certRaw = Buffer.from(certPdf).toString("latin1");
    expect(certRaw).toContain("AGREEMENT CERTIFICATE");
    expect(certRaw).toContain("SHA-256");
    expect(certRaw).toContain("Priya Mehta");
  });
});
