"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileSearch,
  HelpCircle,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface PreviewPhrase {
  id: string;
  quote: string;
  status: "Confirmed" | "Unclear" | "Missing";
  source: "QUOTE" | "KB";
  label: string;
  hint: string;
  readings?: string[];
  briefLine?: string;
}

const PREVIEW_ITEMS: PreviewPhrase[] = [
  {
    id: "p1",
    quote: "five pages",
    status: "Confirmed",
    source: "QUOTE",
    label: "Deliverable: Five pages",
    hint: "Verified verbatim by The Skeptic at exact character offsets (39–49).",
    briefLine: "Deliverables: Five pages [QUOTE • chars 39–49]",
  },
  {
    id: "p2",
    quote: "product catalogue",
    status: "Confirmed",
    source: "QUOTE",
    label: "Feature: Product catalogue",
    hint: "Verified verbatim from original client message (chars 53–70).",
    briefLine: "Features: Product catalogue [QUOTE • chars 53–70]",
  },
  {
    id: "p3",
    quote: "online enquiry form",
    status: "Confirmed",
    source: "QUOTE",
    label: "Feature: Online enquiry form",
    hint: "Verified verbatim from original client message (chars 78–97).",
    briefLine: "Features: Online enquiry form [QUOTE • chars 78–97]",
  },
  {
    id: "p4",
    quote: "modern",
    status: "Unclear",
    source: "QUOTE",
    label: 'Vague term: "modern"',
    hint: 'Downgraded to Unclear. Generates 3 options labelled "Possible reading, not a fact".',
    readings: [
      "Minimalist & Clean Design",
      "Contemporary Visual Design with Motion",
      "Premium Corporate Design",
    ],
    briefLine: 'Unresolved: Visual direction for "modern" [To be confirmed]',
  },
  {
    id: "p5",
    quote: "ASAP",
    status: "Unclear",
    source: "QUOTE",
    label: 'Vague timeline: "ASAP"',
    hint: "Needs concrete calendar launch date before locking scope.",
    readings: [
      "Urgent Launch Within 1–2 Weeks",
      "Target Launch Within 3–4 Weeks",
      "Phased Launch (V1 Soon, V2 Later)",
    ],
    briefLine: "Timeline: To be confirmed — Target launch date",
  },
  {
    id: "p6",
    quote: "affordable",
    status: "Unclear",
    source: "QUOTE",
    label: 'Vague budget: "affordable"',
    hint: "Establish a concrete budget cap before estimating scope.",
    readings: [
      "Starter / Template Budget ($500–$1,500)",
      "Mid-Tier Custom Scope ($1,500–$4,000)",
      "Phased Milestone Payments",
    ],
    briefLine: "Constraints: To be confirmed — Approved budget range",
  },
  {
    id: "p7",
    quote: "",
    status: "Missing",
    source: "KB",
    label: "Missing decision: Copywriting, photos & hosting ownership",
    hint: "Flagged from Website Checklist — never assumed as fact.",
    briefLine: "Responsibilities: To be confirmed — Who supplies bakery photos & copy",
  },
];

export function LandingInteractivePreview() {
  const [activeId, setActiveId] = React.useState<string>("p1");
  const activeItem =
    PREVIEW_ITEMS.find((i) => i.id === activeId) || PREVIEW_ITEMS[0];

  const renderHighlighted = () => {
    const tokens = [
      { text: "I need a " },
      { text: "modern", id: "p4", status: "Unclear" as const },
      { text: " website for my bakery. It should have " },
      { text: "five pages", id: "p1", status: "Confirmed" as const },
      { text: ", a " },
      { text: "product catalogue", id: "p2", status: "Confirmed" as const },
      { text: " and an " },
      { text: "online enquiry form", id: "p3", status: "Confirmed" as const },
      { text: ". I want it completed " },
      { text: "ASAP", id: "p5", status: "Unclear" as const },
      { text: " and within an " },
      { text: "affordable", id: "p6", status: "Unclear" as const },
      { text: " budget." },
    ];

    return tokens.map((t, i) => {
      if (!t.id) return <span key={i}>{t.text}</span>;
      const isSelected = activeId === t.id;
      const colorClass =
        t.status === "Confirmed"
          ? "bg-emerald-100 text-emerald-900 border-b-2 border-emerald-500 dark:bg-emerald-950/70 dark:text-emerald-200"
          : "bg-amber-100 text-amber-900 border-b-2 border-amber-500 dark:bg-amber-950/70 dark:text-amber-200";
      return (
        <button
          key={i}
          type="button"
          onClick={() => setActiveId(t.id!)}
          className={cn(
            "mx-0.5 rounded px-1 py-0.5 font-medium transition cursor-pointer",
            colorClass,
            isSelected && "ring-2 ring-indigo-500"
          )}
        >
          {t.text}
        </button>
      );
    });
  };

  return (
    <Card
      id="interactive-example"
      className="overflow-hidden border-slate-200/90 bg-white/95 shadow-2xl dark:border-white/10 dark:bg-[#0b0d17]/90 backdrop-blur-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs dark:border-white/10 dark:bg-white/[0.03]">
        <div className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
          <ShieldCheck className="h-4 w-4 text-cyan-500 dark:text-cyan-400" />
          <span>Interactive Sample — Bakery Request</span>
          <Badge variant="neutral">Live Preview</Badge>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="confirmed">3 Confirmed</Badge>
          <Badge variant="unclear">3 Unclear</Badge>
          <Badge variant="missing">1 Missing</Badge>
        </div>
      </div>

      <div className="grid divide-y divide-slate-200 dark:divide-white/10 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        {/* Left: Original Request + Proof Trail Preview */}
        <div className="p-5 space-y-4">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Original Client Request (Verbatim Source)
            </p>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm leading-7 text-slate-800 dark:border-white/10 dark:bg-[#06070c] dark:text-slate-200">
              {renderHighlighted()}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 text-xs space-y-2 dark:border-white/10 dark:bg-[#06070c]">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
              <FileSearch className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              Selected Brief Line &amp; Proof Trail
            </div>
            <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
              {activeItem.briefLine}
            </p>
            {activeItem.readings && (
              <div className="pt-1 space-y-1">
                <Badge variant="possible">Possible reading, not a fact</Badge>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {activeItem.readings.map((r) => (
                    <span
                      key={r}
                      className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Verified Review Cards */}
        <div className="space-y-2 p-5 max-h-[420px] overflow-y-auto">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Skeptic-Verified Breakdown (Click any card)
          </p>
          {PREVIEW_ITEMS.map((item) => {
            const active = activeId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveId(item.id)}
                className={cn(
                  "w-full rounded-xl border p-3 text-left transition cursor-pointer",
                  active
                    ? "border-indigo-500 bg-indigo-50/40 dark:border-indigo-500 dark:bg-indigo-950/25"
                    : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                    {item.status === "Confirmed" && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    )}
                    {item.status === "Unclear" && (
                      <HelpCircle className="h-4 w-4 text-amber-600" />
                    )}
                    {item.status === "Missing" && (
                      <AlertTriangle className="h-4 w-4 text-red-600" />
                    )}
                    {item.label}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant={
                        item.status === "Confirmed"
                          ? "confirmed"
                          : item.status === "Unclear"
                            ? "unclear"
                            : "missing"
                      }
                    >
                      {item.status}
                    </Badge>
                    <Badge variant="neutral">{item.source}</Badge>
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {item.hint}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
