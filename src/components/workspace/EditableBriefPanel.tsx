"use client";

import * as React from "react";
import {
  Check,
  Copy,
  Edit3,
  FileSearch,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { formatUtcToLocal } from "@/lib/utils";
import type { BriefItem, BriefLine, BriefSections } from "@/lib/schemas/brief";

interface EditableBriefPanelProps {
  briefId: string;
  title: string;
  sections: BriefSections;
  items: Array<BriefItem & { id: string }>;
  version: number;
  isLocked: boolean;
  onSaveSections: (updated: BriefSections) => Promise<void>;
}

const SECTION_LABELS: Array<{
  key: keyof BriefSections;
  title: string;
  tbcPrompt: string;
}> = [
  { key: "overview", title: "1. Project Overview", tbcPrompt: "Project overview & core scope" },
  { key: "objectives", title: "2. Objectives", tbcPrompt: "Primary business goals and success criteria" },
  { key: "deliverables", title: "3. Deliverables", tbcPrompt: "Specific deliverables" },
  { key: "features", title: "4. Features & Integrations", tbcPrompt: "Required functionality and integrations" },
  { key: "constraints", title: "5. Constraints & Budget", tbcPrompt: "Budget, platform, and technical constraints" },
  { key: "responsibilities", title: "6. Responsibilities", tbcPrompt: "Content, asset, and account ownership" },
  { key: "timeline", title: "7. Timeline", tbcPrompt: "Target launch date and review deadlines" },
  { key: "milestones", title: "8. Milestones", tbcPrompt: "Delivery milestones to be linked after scope lock" },
  { key: "unresolved_decisions", title: "9. Unresolved Decisions", tbcPrompt: "Open decisions" },
];

export function EditableBriefPanel({
  title,
  sections,
  items,
  version,
  isLocked,
  onSaveSections,
}: EditableBriefPanelProps) {
  const [editingLine, setEditingLine] = React.useState<{
    section: keyof BriefSections;
    lineId: string;
    text: string;
  } | null>(null);
  const [addingSection, setAddingSection] = React.useState<
    keyof BriefSections | null
  >(null);
  const [newLineText, setNewLineText] = React.useState("");
  const [selectedProof, setSelectedProof] = React.useState<{
    sectionTitle: string;
    line: BriefLine;
  } | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [savedNotice, setSavedNotice] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  const itemById = React.useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items]
  );

  async function handleSaveLine() {
    if (!editingLine || !editingLine.text.trim()) return;
    setSaving(true);
    setSavedNotice(null);
    try {
      const next: BriefSections = {
        ...sections,
        [editingLine.section]: sections[editingLine.section].map((l) =>
          l.id === editingLine.lineId
            ? {
                ...l,
                text: editingLine.text.trim(),
                source: "USER" as const,
                origin: "human" as const,
                quote: l.quote || "Edited directly by developer",
                edited_by_you: true,
                timestamp: new Date().toISOString(),
              }
            : l
        ),
      };
      await onSaveSections(next);
      setEditingLine(null);
      setSavedNotice("Brief line updated and tagged USER.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteLine(
    sectionKey: keyof BriefSections,
    lineId: string
  ) {
    setSaving(true);
    setSavedNotice(null);
    try {
      const remaining = sections[sectionKey].filter((l) => l.id !== lineId);
      const secMeta = SECTION_LABELS.find((s) => s.key === sectionKey);
      const nextList: BriefLine[] =
        remaining.length > 0 || sectionKey === "unresolved_decisions"
          ? remaining
          : [
              {
                id: `${sectionKey}_tbc_${Date.now()}`,
                text: `To be confirmed — ${secMeta?.tbcPrompt || "Pending clarification"}`,
                item_id: null,
                source: "UNRESOLVED",
                origin: "template",
                edited_by_you: false,
              },
            ];
      await onSaveSections({
        ...sections,
        [sectionKey]: nextList,
      });
      if (selectedProof?.line.id === lineId) {
        setSelectedProof(null);
      }
      setSavedNotice("Brief updated.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddLine(sectionKey: keyof BriefSections) {
    if (!newLineText.trim()) return;
    setSaving(true);
    setSavedNotice(null);
    try {
      const filteredExisting = sections[sectionKey].filter(
        (l) => l.source !== "UNRESOLVED"
      );
      const next: BriefSections = {
        ...sections,
        [sectionKey]: [
          ...filteredExisting,
          {
            id: `user_${Date.now()}`,
            text: newLineText.trim(),
            item_id: null,
            source: "USER",
            origin: "human",
            quote: "Explicitly added by developer",
            timestamp: new Date().toISOString(),
            edited_by_you: true,
          },
        ],
      };
      await onSaveSections(next);
      setNewLineText("");
      setAddingSection(null);
      setSavedNotice("New developer line added (tagged USER).");
    } finally {
      setSaving(false);
    }
  }

  function handleCopyBrief() {
    const text = SECTION_LABELS.map(({ key, title: secTitle }) => {
      const lines = sections[key]
        .map(
          (l) =>
            `- ${l.text} [${l.source}${l.edited_by_you ? " • Edited by you" : ""}]`
        )
        .join("\n");
      return `${secTitle}\n${lines || "- To be confirmed"}`;
    }).join("\n\n");
    navigator.clipboard.writeText(`# ${title}\n\n${text}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const selectedLinkedItem = selectedProof?.line.item_id
    ? itemById.get(selectedProof.line.item_id)
    : undefined;

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* Document-Style Brief */}
      <Card className="lg:col-span-2">
        <CardHeader className="border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg">{title}</CardTitle>
              <CardDescription>
                Every line originates from verified quotes, client replies, or
                your edits. Click any line to inspect its Proof Trail.
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={handleCopyBrief}>
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Brief
                </>
              )}
            </Button>
          </div>
          {isLocked && (
            <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
              This brief is currently <strong>Approved &amp; Locked</strong>.
              Editing any line preserves the signed version in history and
              creates a new superseding draft version requiring fresh approval.
            </div>
          )}
          {savedNotice && (
            <div
              role="status"
              className="mt-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/30 dark:text-indigo-200"
            >
              {savedNotice}
            </div>
          )}
        </CardHeader>

        <CardContent className="divide-y divide-slate-100 p-6 dark:divide-slate-800">
          {SECTION_LABELS.map(({ key, title: sectionTitle }) => {
            const lines = sections[key] || [];
            return (
              <div key={key} className="py-5 first:pt-0 last:pb-0">
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {sectionTitle}
                  </h4>
                  {key !== "unresolved_decisions" && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setAddingSection(addingSection === key ? null : key);
                        setNewLineText("");
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add line
                    </Button>
                  )}
                </div>

                {addingSection === key && (
                  <div className="mb-3 flex items-center gap-2">
                    <Input
                      value={newLineText}
                      onChange={(e) => setNewLineText(e.target.value)}
                      placeholder="Add developer-proposed line (tagged USER)..."
                      className="h-9 text-sm"
                    />
                    <Button
                      size="sm"
                      onClick={() => handleAddLine(key)}
                      disabled={saving || !newLineText.trim()}
                    >
                      Save
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setAddingSection(null)}
                      aria-label="Cancel adding line"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                )}

                <ul className="space-y-2">
                  {lines.map((line) => {
                    const isEditing =
                      editingLine?.section === key &&
                      editingLine.lineId === line.id;

                    return (
                      <li
                        key={line.id}
                        className="group rounded-lg border border-slate-200/80 bg-slate-50/40 p-3 transition hover:border-indigo-300 dark:border-slate-800 dark:bg-[#0B1120]/60 dark:hover:border-indigo-700"
                      >
                        {isEditing ? (
                          <div className="flex items-center gap-2">
                            <Input
                              value={editingLine.text}
                              onChange={(e) =>
                                setEditingLine({
                                  ...editingLine,
                                  text: e.target.value,
                                })
                              }
                              className="h-9 text-sm"
                            />
                            <Button
                              size="sm"
                              onClick={handleSaveLine}
                              disabled={saving}
                            >
                              Save
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setEditingLine(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedProof({ sectionTitle, line })
                              }
                              className="flex-1 text-left text-sm leading-relaxed text-slate-800 dark:text-slate-200 cursor-pointer"
                            >
                              {line.text}
                            </button>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {line.edited_by_you && (
                                <Badge variant="user">Edited by you</Badge>
                              )}
                              <Badge
                                variant={
                                  line.source === "UNRESOLVED"
                                    ? "missing"
                                    : line.source === "CLIENT" ||
                                        line.source === "QUOTE"
                                      ? "confirmed"
                                      : "user"
                                }
                              >
                                {line.source}
                              </Badge>
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label="Edit brief line"
                                onClick={() =>
                                  setEditingLine({
                                    section: key,
                                    lineId: line.id,
                                    text: line.text,
                                  })
                                }
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </Button>
                              {line.source !== "UNRESOLVED" && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label="Delete brief line"
                                  disabled={saving}
                                  onClick={() =>
                                    handleDeleteLine(key, line.id)
                                  }
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-red-600" />
                                </Button>
                              )}
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Proof Trail Inspector */}
      <div>
        <Card className="sticky top-20">
          <CardHeader className="border-b border-slate-100 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileSearch className="h-4 w-4 text-indigo-600" />
              Proof Trail Inspector
            </CardTitle>
            <CardDescription>
              Verify the exact source, location, and version behind any line in
              your project brief.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5">
            {selectedProof ? (
              <div className="space-y-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Section
                    </span>
                    <p className="mt-0.5 font-medium text-slate-900 dark:text-white">
                      {selectedProof.sectionTitle}
                    </p>
                  </div>
                  <Badge variant="neutral">Version v{version}</Badge>
                </div>

                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Statement
                  </span>
                  <p className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {selectedProof.line.text}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Badge variant="indigo">
                    Source: {selectedProof.line.source}
                  </Badge>
                  {selectedProof.line.origin && (
                    <Badge variant="neutral">
                      Origin: {selectedProof.line.origin}
                    </Badge>
                  )}
                  {selectedProof.line.edited_by_you && (
                    <Badge variant="user">Edited by you (Developer)</Badge>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#0B1120]">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Verbatim Quote / Reply Basis
                  </span>
                  <p className="mt-1 font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {selectedProof.line.quote ||
                      (selectedProof.line.source === "UNRESOLVED"
                        ? "No verified quote found — rendered as To be confirmed."
                        : "Modified directly by developer (USER).")}
                  </p>
                  {selectedLinkedItem &&
                    selectedLinkedItem.start !== null &&
                    selectedLinkedItem.end !== null && (
                      <p className="mt-1.5 font-mono text-[11px] text-indigo-600 dark:text-indigo-400">
                        Source location: character offset{" "}
                        {selectedLinkedItem.start}–{selectedLinkedItem.end}
                      </p>
                    )}
                </div>

                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Recorded:{" "}
                  <span className="font-medium">
                    {formatUtcToLocal(selectedProof.line.timestamp)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                <ShieldCheck className="mx-auto mb-2 h-8 w-8 text-slate-300 dark:text-slate-700" />
                Click any statement in the brief document to trace its exact
                client quote, source location, reply, version, and timestamp.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
