"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { Loader2, MessageSquare, Send, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  provider?: string;
}

const STARTER_PROMPTS = [
  "How does The Skeptic verify quotes?",
  "How do I test Scope Shield?",
  "How do I upload a PDF or audio note?",
];

function renderChatMessage(text: string): React.ReactNode {
  const lines = text.split("\n");
  return lines.map((line, lineIdx) => {
    const cleanLine = line.replace(/^\s*[*•-]\s+/, "• ");
    const parts = cleanLine.split(/(\*\*[^*]+\*\*)/g);
    return (
      <span key={lineIdx} className="block">
        {parts.map((part, pIdx) => {
          if (part.startsWith("**") && part.endsWith("**")) {
            return (
              <strong key={pIdx} className="font-semibold">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return (
            <React.Fragment key={pIdx}>
              {part.replace(/(^|\s)\*([^*]+)\*(?=\s|[.,!?:;]|$)/g, "$1$2")}
            </React.Fragment>
          );
        })}
      </span>
    );
  });
}

export function GeminiHelpChat() {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [input, setInput] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [messages, setMessages] = React.useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "Hi! I'm the BriefReady Gemini Help Assistant. Ask me anything about The Skeptic, Scope Shield, voice/PDF uploads, client share links, or custom templates.",
    },
  ]);

  const scrollRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  async function sendMessage(rawText?: string) {
    const text = (rawText ?? input).trim();
    if (!text || sending) return;

    const nextHistory = [...messages, { role: "user" as const, content: text }];
    setMessages(nextHistory);
    if (!rawText) setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/workflow/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "chat",
          message: text,
          history: messages.slice(-6).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          pathname: pathname || "/",
        }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            data.reply ||
            data.message ||
            "Sorry, I couldn't answer that right now.",
          provider: data.provider,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Network error while contacting the Gemini help assistant.",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2">
      {open && (
        <div
          role="dialog"
          aria-label="BriefReady Gemini Help Chat"
          className="w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/15 dark:bg-[#0c0e17]"
        >
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-white/10 dark:bg-white/[0.04]">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  BriefReady Gemini Help
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  Write-in scoping &amp; feature assistant
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close help chat"
              className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div
            ref={scrollRef}
            className="max-h-72 space-y-2.5 overflow-y-auto p-3.5 text-xs"
          >
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={cn(
                  "rounded-xl px-3 py-2 leading-relaxed",
                  m.role === "user"
                    ? "ml-6 bg-indigo-600 text-white"
                    : "mr-4 border border-slate-200 bg-slate-50 text-slate-800 dark:border-white/10 dark:bg-[#06070c] dark:text-slate-200"
                )}
              >
                <div className="space-y-1">
                  {m.role === "assistant"
                    ? renderChatMessage(m.content)
                    : m.content}
                </div>
                {m.provider && (
                  <Badge variant="neutral" className="mt-1.5 text-[10px]">
                    {m.provider === "gemini" ? "Gemini AI" : "Quick Help"}
                  </Badge>
                )}
              </div>
            ))}
            {sending && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-500 dark:border-white/10">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Thinking...
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 border-t border-slate-100 px-3 py-2 dark:border-white/10">
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={sending}
                onClick={() => void sendMessage(prompt)}
                className="rounded-full border border-slate-200 px-2.5 py-0.5 text-[10px] text-slate-600 hover:border-indigo-400 hover:text-indigo-500 dark:border-white/10 dark:text-slate-300 cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="flex items-center gap-2 border-t border-slate-200 p-2.5 dark:border-white/10"
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything about BriefReady..."
              aria-label="Write your help question"
              className="h-9 text-xs"
            />
            <Button
              type="submit"
              size="sm"
              disabled={sending || !input.trim()}
              aria-label="Send help question"
            >
              <Send className="h-3.5 w-3.5" />
            </Button>
          </form>
        </div>
      )}

      <Button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="rounded-full shadow-xl"
        aria-label="Toggle BriefReady Gemini Help Chat"
      >
        <MessageSquare className="h-4 w-4" />
        <span>{open ? "Close Help" : "Ask Gemini Help"}</span>
      </Button>
    </div>
  );
}
