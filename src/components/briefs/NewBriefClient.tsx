"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Eraser,
  FileAudio,
  FileText,
  Loader2,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { VoiceDictationButton } from "@/components/briefs/VoiceDictationButton";
import { parseConversationThread } from "@/lib/pipeline/thread-parser";
import type { AgencyTemplateRecord } from "@/lib/db/brief-store";
import examplesData from "../../../data/examples.json";

interface ExampleRequest {
  id: string;
  title: string;
  project_type: string;
  description: string;
  text: string;
}

const EXAMPLES = examplesData as ExampleRequest[];

export function NewBriefClient() {
  const router = useRouter();
  const [title, setTitle] = React.useState("");
  const [text, setText] = React.useState("");
  const [projectType, setProjectType] = React.useState("auto");
  const [templateId, setTemplateId] = React.useState("");
  const [templates, setTemplates] = React.useState<AgencyTemplateRecord[]>([]);
  const [ingesting, setIngesting] = React.useState(false);
  const [ingestNotice, setIngestNotice] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [statusStep, setStatusStep] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    fetch("/api/templates")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.templates) {
          setTemplates(data.templates as AgencyTemplateRecord[]);
        }
      })
      .catch(() => {
        // ignore optional template fetch errors
      });
  }, []);

  async function handleFileIngest(file: File | null) {
    if (!file) return;
    setError(null);
    setIngestNotice(null);
    setIngesting(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/briefs/ingest", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Could not extract file content.");
      }
      setText((prev) =>
        prev.trim() ? `${prev.trim()}\n\n${data.text}` : data.text
      );
      if (!title.trim() && data.filename) {
        setTitle(data.filename.replace(/\.[^.]+$/, ""));
      }
      setIngestNotice(
        `Extracted ${data.filename} (${data.source_type.toUpperCase()} via ${data.provider}${data.redactions_count ? `, ${data.redactions_count} PII redacted` : ""}). Ready for Skeptic review.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to process uploaded file."
      );
    } finally {
      setIngesting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const charCount = text.trim().length;
  const isTooShort = charCount > 0 && charCount < 10;
  const isTooLong = charCount > 25000;
  const threadPreview = React.useMemo(
    () => (charCount >= 10 ? parseConversationThread(text) : null),
    [text, charCount]
  );

  async function handleAnalyse(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (charCount < 10) {
      setError(
        "Please paste at least 10 characters of the client's project request."
      );
      return;
    }
    if (isTooLong) {
      setError("Request exceeds the 25,000 character limit.");
      return;
    }

    setSubmitting(true);
    setStatusStep(
      "Redacting emails & phone numbers, then running Extractor + The Skeptic..."
    );

    try {
      const res = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || undefined,
          text,
          project_type: projectType,
          ...(templateId ? { template_id: templateId } : {}),
          persist: true,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        throw new Error(data.message || "Analysis failed.");
      }

      setStatusStep("Verified! Opening Review Workspace...");
      router.push(`/briefs/${data.brief_id}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to analyze request."
      );
      setStatusStep(null);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Request Form */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-xl">
              Analyse New Client Request
            </CardTitle>
            <CardDescription>
              Paste an unstructured email, chat message, or RFP snippet.
              BriefReady extracts verbatim quotes, flags vague terms, and
              detects missing decisions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* Privacy Warning */}
            <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-200">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Privacy Notice &amp; Automatic Redaction
              </div>
              <p className="mt-1 leading-relaxed">
                Do not paste passwords, API keys, or confidential NDA secrets.
                Email addresses and phone numbers are automatically redacted
                before any AI provider call, and pasted text is treated strictly
                as untrusted data. Briefs are saved only when you submit this
                review.
              </p>
            </div>

            <form onSubmit={handleAnalyse} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="brief-title"
                    className="mb-1.5 block text-sm font-medium"
                  >
                    Project title (optional)
                  </label>
                  <Input
                    id="brief-title"
                    placeholder="e.g. Artisan Bakery Website"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>
                <div>
                  <label
                    htmlFor="project-type"
                    className="mb-1.5 block text-sm font-medium"
                  >
                    Project checklist type
                  </label>
                  <select
                    id="project-type"
                    value={projectType}
                    onChange={(e) => setProjectType(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-[#0B1120]"
                  >
                    <option value="auto">Auto-detect (ML + Rules)</option>
                    <option value="website">Website</option>
                    <option value="mobile_app">Mobile Application</option>
                    <option value="logo">Logo &amp; Brand Identity</option>
                    <option value="video">Video Production</option>
                    <option value="general">General Project</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="agency-template"
                    className="mb-1.5 block text-sm font-medium"
                  >
                    Agency template
                  </label>
                  <select
                    id="agency-template"
                    value={templateId}
                    onChange={(e) => setTemplateId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-[#0B1120]"
                  >
                    <option value="">Built-in checklist only</option>
                    {templates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name} ({tpl.decisions.length} rules)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Voice Dictation & Document / Audio Upload Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#0B1120]">
                <div className="flex flex-wrap items-center gap-2">
                  <VoiceDictationButton
                    enableServerAudioFallback={true}
                    disabled={submitting || ingesting}
                    onTranscript={(spoken) => {
                      setText((prev) =>
                        prev.trim() ? `${prev.trim()} ${spoken}` : spoken
                      );
                    }}
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.txt,.md,.markdown,.csv,.mp3,.wav,.m4a,.ogg,.webm,audio/*,application/pdf,text/plain,text/markdown"
                    className="hidden"
                    aria-label="Upload PDF, text, markdown, or meeting audio"
                    onChange={(e) =>
                      void handleFileIngest(e.target.files?.[0] || null)
                    }
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={submitting || ingesting}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {ingesting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Extracting...
                      </>
                    ) : (
                      <>
                        <Upload className="h-3.5 w-3.5 text-indigo-500" />
                        Upload PDF / Doc / Audio
                      </>
                    )}
                  </Button>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <FileText className="h-3.5 w-3.5" />
                  <FileAudio className="h-3.5 w-3.5" />
                  .pdf, .txt, .md, .mp3, .wav, .m4a (max 10 MB)
                </span>
              </div>

              {ingestNotice && (
                <div
                  role="status"
                  className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"
                >
                  {ingestNotice}
                </div>
              )}

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="client-request-text"
                    className="text-sm font-medium"
                  >
                    Client request text
                  </label>
                  <span
                    className={`text-xs ${
                      isTooLong || isTooShort
                        ? "text-red-600 dark:text-red-400"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {charCount.toLocaleString()} / 25,000 chars
                  </span>
                </div>
                <Textarea
                  id="client-request-text"
                  rows={10}
                  placeholder='Paste a single client message or a multi-turn email/chat thread (e.g. "[10:05 AM] Client: ... \n[10:12 AM] Developer: ...").'
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  className="min-h-[220px] font-sans leading-relaxed"
                />
                {threadPreview?.is_thread && (
                  <div className="mt-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/30 dark:text-indigo-200">
                    <span className="font-semibold">
                      Multi-turn {threadPreview.format} thread detected:
                    </span>{" "}
                    {threadPreview.message_count} turns across{" "}
                    {threadPreview.speakers.join(", ")}
                    {threadPreview.contradictions.length > 0 && (
                      <span className="ml-1.5 font-medium text-amber-700 dark:text-amber-300">
                        • {threadPreview.contradictions.length} cross-turn
                        contradiction(s) will be flagged for confirmation
                      </span>
                    )}
                  </div>
                )}
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
                >
                  {error}
                </div>
              )}

              {statusStep && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2.5 text-xs text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200"
                >
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{statusStep}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setTitle("");
                    setText("");
                    setError(null);
                  }}
                  disabled={submitting}
                >
                  <Eraser className="h-4 w-4" />
                  Clear
                </Button>

                <Button
                  type="submit"
                  disabled={submitting || charCount < 10 || isTooLong}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Analysing...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Analyse Request
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Example Requests */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Demonstration Fixtures (Examples)
              </CardTitle>
              <CardDescription>
                Clearly labelled sample requests — click any to load into the
                analyser.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => {
                    setTitle(ex.title);
                    setText(ex.text);
                    setProjectType(ex.project_type);
                    setError(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 p-3 text-left transition hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-slate-800 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/20 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 dark:text-white">
                      {ex.title}
                    </span>
                    <Badge variant="neutral">{ex.project_type}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {ex.description}
                  </p>
                </button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 text-xs text-slate-600 dark:text-slate-400 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Sequential 6-Stage Pipeline
              </div>
              <p>
                PII Redaction → Extractor (Groq → Gemini → Rules) → Ambiguity
                Detector → Checklist Gap Detector →{" "}
                <strong>The Skeptic</strong> (verbatim verification) → Ranked
                Questions → Template Brief Writer.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
