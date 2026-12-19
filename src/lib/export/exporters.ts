import { jsPDF } from "jspdf";
import { formatBriefSectionsToMarkdown } from "@/lib/pipeline/brief-writer";
import { computeBriefContentHash } from "@/lib/security/crypto";
import type { FullBriefWorkspace } from "@/lib/db/brief-store";
import type { ApprovalSignature, BriefLine } from "@/lib/schemas/brief";

export interface AgreementMetadata {
  contentHash: string;
  clientSignature: ApprovalSignature | null;
  developerSignature: ApprovalSignature | null;
}

export function resolveAgreementMetadata(ws: FullBriefWorkspace): AgreementMetadata {
  const latestSigned = [...ws.versions]
    .sort((a, b) => b.version_number - a.version_number)
    .find(
      (v) =>
        v.snapshot?.content_hash ||
        v.snapshot?.client_signature ||
        v.snapshot?.developer_signature
    );

  const fallbackHash = computeBriefContentHash({
    briefId: ws.brief.id,
    title: ws.brief.title,
    version: ws.brief.version,
    briefSections: ws.brief.brief_sections,
    confirmedItems: ws.items.filter((i) => i.status === "Confirmed"),
  });

  return {
    contentHash: latestSigned?.snapshot?.content_hash || fallbackHash,
    clientSignature: latestSigned?.snapshot?.client_signature || null,
    developerSignature: latestSigned?.snapshot?.developer_signature || null,
  };
}

export interface ProvenanceRow {
  section: string;
  statement: string;
  source: string;
  origin: string;
  evidence_quote: string;
  location: string;
  version: number;
  timestamp: string;
  edited_by_you: boolean;
}

export function buildProvenanceMatrix(ws: FullBriefWorkspace): ProvenanceRow[] {
  const rows: ProvenanceRow[] = [];
  const itemById = new Map(ws.items.map((item) => [item.id, item]));
  const entries = Object.entries(ws.brief.brief_sections) as Array<
    [string, BriefLine[]]
  >;

  for (const [section, lines] of entries) {
    if (!Array.isArray(lines)) continue;
    for (const line of lines) {
      const linkedItem = line.item_id ? itemById.get(line.item_id) : undefined;
      const location =
        linkedItem && linkedItem.start !== null && linkedItem.end !== null
          ? `chars ${linkedItem.start}–${linkedItem.end}`
          : line.source === "CLIENT"
            ? "Client portal reply"
            : line.source === "USER"
              ? "Developer edit"
              : "Unresolved";

      rows.push({
        section,
        statement: line.text,
        source: line.source,
        origin: line.origin || "template",
        evidence_quote:
          line.quote ||
          (line.source === "UNRESOLVED"
            ? "No quote — marked To be confirmed"
            : "Developer edit"),
        location,
        version: ws.brief.version,
        timestamp: line.timestamp || ws.brief.updated_at,
        edited_by_you: Boolean(line.edited_by_you),
      });
    }
  }
  return rows;
}

export function generateMarkdownExport(ws: FullBriefWorkspace): string {
  const md = formatBriefSectionsToMarkdown(
    ws.brief.brief_sections,
    ws.brief.title
  );

  const questionsSection = [
    "",
    "## 10. Clarification Questions",
    ws.questions.length > 0
      ? ws.questions
          .map(
            (q) =>
              `${q.priority_rank}. ${q.question_text} [${q.status.toUpperCase()}]`
          )
          .join("\n")
      : "- No open clarification questions.",
  ].join("\n");

  const agreement = resolveAgreementMetadata(ws);

  const approvalBanner = [
    "",
    "---",
    "## Approval & Agreement Record",
    `- **Status:** ${ws.brief.status}`,
    `- **Current Version:** v${ws.brief.version}`,
    `- **Approved Version:** ${ws.brief.approved_version ? `v${ws.brief.approved_version}` : "Pending"}`,
    `- **Client Approved At (UTC):** ${ws.brief.client_approved_at || "Pending"}`,
    agreement.clientSignature
      ? `- **Client Signature:** ${agreement.clientSignature.signer_name} (${agreement.clientSignature.method})`
      : null,
    `- **Developer Countersigned At (UTC):** ${ws.brief.developer_approved_at || "Pending"}`,
    agreement.developerSignature
      ? `- **Developer Signature:** ${agreement.developerSignature.signer_name} (${agreement.developerSignature.method})`
      : null,
    `- **SHA-256 Content Hash (IP-free):** \`${agreement.contentHash}\``,
    `- **Disclaimer:** Agreement record only — not a legal contract.`,
  ]
    .filter((line): line is string => Boolean(line))
    .join("\n");

  return `${md}${questionsSection}${approvalBanner}`;
}

export function generateProvenanceMarkdown(ws: FullBriefWorkspace): string {
  const rows = buildProvenanceMatrix(ws);
  const lines = [
    `# Provenance Report: ${ws.brief.title}`,
    `- **Brief ID:** ${ws.brief.id}`,
    `- **Version:** v${ws.brief.version}`,
    `- **Approved Version:** ${ws.brief.approved_version ? `v${ws.brief.approved_version}` : "Pending"}`,
    `- **Generated At (UTC):** ${new Date().toISOString()}`,
    `- **Rule:** Every Confirmed line originates from a verbatim client quote (QUOTE), verified client reply (CLIENT), or explicit developer edit (USER).`,
    "",
    "| Section | Statement | Source | Origin | Location | Version | Evidence Quote / Basis | Timestamp (UTC) |",
    "| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |",
  ];

  for (const r of rows) {
    const clean = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
    lines.push(
      `| ${clean(r.section)} | ${clean(r.statement)} | ${r.source}${r.edited_by_you ? " (Edited)" : ""} | ${r.origin} | ${clean(r.location)} | v${r.version} | ${clean(r.evidence_quote)} | ${r.timestamp} |`
    );
  }

  return lines.join("\n");
}

export function generateBriefPdfBuffer(
  ws: FullBriefWorkspace,
  includeProvenance = false
): Uint8Array {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const topY = 54;
  const bottomLimit = pageHeight - 54;
  const maxWidth = pageWidth - margin * 2;
  let y = topY;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > bottomLimit) {
      doc.addPage();
      y = topY;
    }
  };

  const addWrapped = (
    text: string,
    fontSize = 10,
    bold = false,
    lineHeight = 14,
    color: [number, number, number] = [15, 23, 42]
  ) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const safeText = text.replace(/[^\x20-\x7E\n]/g, " ");
    const wrapped = doc.splitTextToSize(safeText, maxWidth) as string[];
    for (const line of wrapped) {
      ensureSpace(lineHeight);
      doc.text(line, margin, y);
      y += lineHeight;
    }
  };

  // Header Banner
  addWrapped(
    includeProvenance
      ? `BriefReady Provenance Report - ${ws.brief.title}`
      : `BriefReady Project Brief - ${ws.brief.title}`,
    16,
    true,
    22,
    [15, 23, 42]
  );
  addWrapped(
    `Type: ${ws.brief.project_type}  |  Status: ${ws.brief.status}  |  Version: v${ws.brief.version}  |  Risk: ${ws.brief.risk_score}/100 (${ws.brief.risk_level})`,
    9,
    false,
    14,
    [71, 85, 105]
  );
  addWrapped(
    `Approved Version: ${ws.brief.approved_version ? `v${ws.brief.approved_version}` : "Pending"}  |  Client Approved: ${ws.brief.client_approved_at || "Pending"}  |  Developer Countersigned: ${ws.brief.developer_approved_at || "Pending"}`,
    8.5,
    false,
    14,
    [71, 85, 105]
  );
  addWrapped(
    "Disclaimer: BriefReady approval records log scope agreement and do not constitute legal advice or a legal contract.",
    8,
    false,
    14,
    [100, 116, 139]
  );

  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 16;

  if (includeProvenance) {
    const rows = buildProvenanceMatrix(ws);
    for (const row of rows) {
      ensureSpace(46);
      addWrapped(
        `[${row.section.replace(/_/g, " ").toUpperCase()}] (${row.source}${row.edited_by_you ? " - Edited by you" : ""} / ${row.origin} / v${row.version})`,
        9.5,
        true,
        13,
        [79, 70, 229]
      );
      addWrapped(`Statement: ${row.statement}`, 9.5, false, 13);
      addWrapped(
        `Evidence (${row.location}): ${row.evidence_quote} | Recorded: ${row.timestamp}`,
        8,
        false,
        12,
        [71, 85, 105]
      );
      y += 6;
    }
  } else {
    const sections = Object.entries(ws.brief.brief_sections) as Array<
      [string, BriefLine[]]
    >;
    for (const [section, lines] of sections) {
      ensureSpace(34);
      y += 4;
      addWrapped(
        section.replace(/_/g, " ").toUpperCase(),
        11,
        true,
        16,
        [30, 41, 59]
      );
      if (!lines || lines.length === 0) {
        addWrapped("- To be confirmed", 9.5, false, 14, [100, 116, 139]);
      } else {
        for (const l of lines) {
          const badge =
            l.source === "UNRESOLVED"
              ? "[To be confirmed]"
              : `[${l.source}${l.edited_by_you ? " - Edited by you" : ""}]`;
          addWrapped(`- ${l.text}  ${badge}`, 9.5, false, 14);
        }
      }
    }

    // Clarification Questions Section
    ensureSpace(36);
    y += 6;
    addWrapped("PRIORITIZED CLARIFICATION QUESTIONS", 11, true, 16, [30, 41, 59]);
    if (ws.questions.length === 0) {
      addWrapped("- No clarification questions.", 9.5, false, 14);
    } else {
      for (const q of ws.questions) {
        addWrapped(
          `Q${q.priority_rank}. ${q.question_text} [${q.status.toUpperCase()}]`,
          9.5,
          false,
          14
        );
      }
    }

    // Approval & Agreement Footer Block
    const agreement = resolveAgreementMetadata(ws);
    ensureSpace(120);
    y += 8;
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, pageWidth - margin, y);
    y += 14;
    addWrapped("APPROVAL & VERSION RECORD", 10.5, true, 15, [30, 41, 59]);
    addWrapped(
      `Current Version: v${ws.brief.version}  |  Status: ${ws.brief.status}  |  Approved Version: ${ws.brief.approved_version ? `v${ws.brief.approved_version}` : "Pending"}`,
      9,
      false,
      13
    );
    addWrapped(
      `Client Approval (UTC, IP-free): ${ws.brief.client_approved_at || "Pending"}  |  Developer Countersign (UTC, IP-free): ${ws.brief.developer_approved_at || "Pending"}`,
      9,
      false,
      13
    );
    if (agreement.clientSignature) {
      addWrapped(
        `Client Signature: ${agreement.clientSignature.signer_name} (${agreement.clientSignature.method})`,
        9,
        false,
        13,
        [30, 41, 59]
      );
      if (
        agreement.clientSignature.method === "drawn" &&
        agreement.clientSignature.drawn_data_url
      ) {
        ensureSpace(44);
        try {
          doc.addImage(
            agreement.clientSignature.drawn_data_url,
            "PNG",
            margin,
            y,
            140,
            34
          );
          y += 40;
        } catch {
          // Ignore malformed PNG gracefully
        }
      } else if (agreement.clientSignature.typed_text) {
        doc.setFont("times", "italic");
        doc.setFontSize(14);
        doc.setTextColor(15, 23, 42);
        doc.text(agreement.clientSignature.typed_text, margin, y + 10);
        y += 18;
      }
    }
    addWrapped(
      `SHA-256 Content Hash: ${agreement.contentHash}`,
      8,
      false,
      12,
      [71, 85, 105]
    );
  }

  // Add consistent page numbers & footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `BriefReady v${ws.brief.version} • Evidence-Verified Brief`,
      margin,
      pageHeight - 24
    );
    doc.text(
      `Page ${i} of ${totalPages}`,
      pageWidth - margin,
      pageHeight - 24,
      { align: "right" }
    );
  }

  const arrayBuffer = doc.output("arraybuffer");
  return new Uint8Array(arrayBuffer);
}

export function generateAgreementCertificatePdfBuffer(
  ws: FullBriefWorkspace
): Uint8Array {
  const agreement = resolveAgreementMetadata(ws);
  const confirmedCount = ws.items.filter((i) => i.status === "Confirmed").length;
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const innerWidth = pageWidth - margin * 2;

  const safe = (text: string) => text.replace(/[^\x20-\x7E]/g, " ");

  // Outer certificate border
  doc.setDrawColor(79, 70, 229);
  doc.setLineWidth(2);
  doc.rect(24, 24, pageWidth - 48, pageHeight - 48);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.75);
  doc.rect(30, 30, pageWidth - 60, pageHeight - 60);

  let y = 76;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(79, 70, 229);
  doc.text("BRIEFREADY • VERIFIED SCOPE RECORD", pageWidth / 2, y, {
    align: "center",
  });

  y += 28;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(24);
  doc.setTextColor(15, 23, 42);
  doc.text("AGREEMENT CERTIFICATE", pageWidth / 2, y, { align: "center" });

  y += 22;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(71, 85, 105);
  const titleLines = doc.splitTextToSize(safe(ws.brief.title), innerWidth) as string[];
  for (const line of titleLines.slice(0, 2)) {
    doc.text(line, pageWidth / 2, y, { align: "center" });
    y += 16;
  }

  y += 16;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 24;

  // Brief metadata table
  const metaRows: Array<[string, string]> = [
    ["Brief ID", ws.brief.id],
    ["Project Type", ws.brief.project_type],
    ["Status", ws.brief.status],
    ["Current Version", `v${ws.brief.version}`],
    [
      "Approved Version",
      ws.brief.approved_version ? `v${ws.brief.approved_version}` : "Pending",
    ],
    ["Confirmed Requirements", `${confirmedCount} verified item(s)`],
    ["Risk Assessment", `${ws.brief.risk_score}/100 (${ws.brief.risk_level})`],
  ];

  for (const [label, value] of metaRows) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(label, margin, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(15, 23, 42);
    doc.text(safe(value), margin + 170, y);
    y += 20;
  }

  y += 18;
  // Two-column Signature Boxes
  const gap = 20;
  const boxWidth = (innerWidth - gap) / 2;
  const boxHeight = 136;

  const drawSignatureBox = (
    x: number,
    heading: string,
    approvedAt: string | null,
    sig: ApprovalSignature | null
  ) => {
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(1);
    doc.roundedRect(x, y, boxWidth, boxHeight, 6, 6);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(79, 70, 229);
    doc.text(heading.toUpperCase(), x + 14, y + 20);

    if (sig?.method === "drawn" && sig.drawn_data_url) {
      try {
        doc.addImage(sig.drawn_data_url, "PNG", x + 14, y + 30, boxWidth - 28, 48);
      } catch {
        doc.setFont("helvetica", "italic");
        doc.setFontSize(10);
        doc.setTextColor(100, 116, 139);
        doc.text("[Drawn signature attached]", x + 14, y + 58);
      }
    } else if (sig?.method === "typed" && sig.typed_text) {
      doc.setFont("times", "italic");
      doc.setFontSize(20);
      doc.setTextColor(15, 23, 42);
      doc.text(safe(sig.typed_text).slice(0, 28), x + 14, y + 60);
    } else {
      doc.setFont("helvetica", "italic");
      doc.setFontSize(10);
      doc.setTextColor(148, 163, 184);
      doc.text(
        approvedAt ? "Approved without drawn signature" : "Pending signature",
        x + 14,
        y + 58
      );
    }

    doc.setDrawColor(203, 213, 225);
    doc.line(x + 14, y + 88, x + boxWidth - 14, y + 88);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      sig?.signer_name
        ? safe(`${sig.signer_name} (${sig.method})`)
        : approvedAt
          ? "Verified Approver"
          : "Not yet signed",
      x + 14,
      y + 104
    );

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `UTC (IP-free): ${approvedAt || "Pending"}`,
      x + 14,
      y + 120
    );
  };

  drawSignatureBox(
    margin,
    "Client Approval",
    ws.brief.client_approved_at,
    agreement.clientSignature
  );
  drawSignatureBox(
    margin + boxWidth + gap,
    "Developer Countersign",
    ws.brief.developer_approved_at,
    agreement.developerSignature
  );

  y += boxHeight + 34;

  // SHA-256 Integrity Block
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, innerWidth, 74, 6, 6, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text("CRYPTOGRAPHIC INTEGRITY HASH (SHA-256 • IP-FREE)", margin + 14, y + 22);
  doc.setFont("courier", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`SHA-256: ${agreement.contentHash}`, margin + 14, y + 42);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "Computed deterministically from brief ID, title, version, sections, and sorted Confirmed items without logging IP addresses.",
    margin + 14,
    y + 58
  );

  // Disclaimer footer
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  const disclaimer =
    "Disclaimer: BriefReady Agreement Certificates document mutual project scope understanding and approval timestamps. They do not constitute legal advice or a legally binding contract.";
  const discLines = doc.splitTextToSize(disclaimer, innerWidth) as string[];
  doc.text(discLines, pageWidth / 2, pageHeight - 62, { align: "center" });

  doc.setFontSize(7.5);
  doc.text(
    `Generated UTC: ${new Date().toISOString()}`,
    pageWidth / 2,
    pageHeight - 40,
    { align: "center" }
  );

  const arrayBuffer = doc.output("arraybuffer");
  return new Uint8Array(arrayBuffer);
}
