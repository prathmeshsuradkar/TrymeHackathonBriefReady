"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { BriefItem } from "@/lib/schemas/brief";

interface HighlightedRequestPanelProps {
  originalText: string;
  items: Array<BriefItem & { id: string }>;
  selectedItemId: string | null;
  onSelectItem: (itemId: string) => void;
}

interface TextSegment {
  text: string;
  item?: BriefItem & { id: string };
}

export function HighlightedRequestPanel({
  originalText,
  items,
  selectedItemId,
  onSelectItem,
}: HighlightedRequestPanelProps) {
  const [searchQuery, setSearchQuery] = React.useState("");
  const phraseRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});

  React.useEffect(() => {
    if (!selectedItemId) return;
    const el = phraseRefs.current[selectedItemId];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [selectedItemId]);

  // Build non-overlapping sorted spans from items with valid offsets
  const segments = React.useMemo<TextSegment[]>(() => {
    const spans = items
      .filter(
        (i) =>
          i.start !== null &&
          i.end !== null &&
          i.start >= 0 &&
          i.end <= originalText.length &&
          i.end > i.start
      )
      .sort((a, b) => a.start! - b.start! || b.end! - a.end!);

    const out: TextSegment[] = [];
    let cursor = 0;

    for (const span of spans) {
      if (span.start! < cursor) continue; // skip overlapping span
      if (span.start! > cursor) {
        out.push({ text: originalText.slice(cursor, span.start!) });
      }
      out.push({
        text: originalText.slice(span.start!, span.end!),
        item: span,
      });
      cursor = span.end!;
    }

    if (cursor < originalText.length) {
      out.push({ text: originalText.slice(cursor) });
    }
    return out;
  }, [originalText, items]);

  const highlightSearchMatches = (text: string) => {
    const q = searchQuery.trim();
    if (!q) return text;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const parts = text.split(new RegExp(`(${escaped})`, "gi"));
    return parts.map((part, idx) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <mark
          key={idx}
          className="rounded bg-indigo-200 px-0.5 text-indigo-950 dark:bg-indigo-800 dark:text-white"
        >
          {part}
        </mark>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      )
    );
  };

  return (
    <Card className="flex flex-col lg:sticky lg:top-20 lg:max-h-[calc(100vh-7rem)]">
      <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm font-semibold">
            Original Client Request
          </CardTitle>
          <div className="flex items-center gap-1.5">
            <Badge variant="confirmed">Confirmed</Badge>
            <Badge variant="unclear">Unclear</Badge>
          </div>
        </div>
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search phrases in original request..."
            className="h-9 pl-8 text-xs"
            aria-label="Search original request"
          />
        </div>
      </CardHeader>

      <CardContent className="flex-1 overflow-y-auto p-5">
        <div className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm leading-7 text-slate-800 dark:border-slate-800 dark:bg-[#0B0D12] dark:text-slate-200">
          {segments.map((seg, idx) => {
            if (!seg.item) {
              return (
                <React.Fragment key={idx}>
                  {highlightSearchMatches(seg.text)}
                </React.Fragment>
              );
            }

            const isSelected = selectedItemId === seg.item.id;
            const style =
              seg.item.status === "Confirmed"
                ? "bg-emerald-100/90 text-emerald-950 border-b-2 border-emerald-500 dark:bg-emerald-950/70 dark:text-emerald-200"
                : "bg-amber-100/90 text-amber-950 border-b-2 border-amber-500 dark:bg-amber-950/70 dark:text-amber-200";

            return (
              <button
                key={seg.item.id + idx}
                ref={(el) => {
                  if (el) phraseRefs.current[seg.item!.id] = el;
                }}
                type="button"
                onClick={() => onSelectItem(seg.item!.id)}
                title={`${seg.item.status} (${seg.item.source}) — ${seg.item.label}`}
                className={cn(
                  "mx-0.5 inline rounded px-1 py-0.5 text-left font-medium transition cursor-pointer",
                  style,
                  isSelected && "ring-2 ring-indigo-600 animate-pulse-highlight"
                )}
              >
                {highlightSearchMatches(seg.text)}
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

