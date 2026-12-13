import { jsPDF } from "jspdf";
import { formatBriefSectionsToMarkdown } from "@/lib/pipeline/brief-writer";
import type { FullBriefWorkspace } from "@/lib/db/brief-store";
import type { BriefLine } from "@/lib/schemas/brief";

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

  const approvalBanner = [
    "",
    "---",
    "## Approval & Agreement Record",
    `- **Status:** ${ws.brief.status}`,
    `- **Current Version:** v${ws.brief.version}`,
    `- **Approved Version:** ${ws.brief.approved_version ? `v${ws.brief.approved_version}` : "Pending"}`,
    `- **Client Approved At (UTC):** ${ws.brief.client_approved_at || "Pending"}`,
    `- **Developer Countersigned At (UTC):** ${ws.brief.developer_approved_at || "Pending"}`,
    `- **Disclaimer:** Agreement record only — not a legal contract.`,
  ].join("\n");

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
    ensureSpace(64);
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
      `Client Approval (UTC): ${ws.brief.client_approved_at || "Pending"}  |  Developer Countersign (UTC): ${ws.brief.developer_approved_at || "Pending"}`,
      9,
      false,
      13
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
