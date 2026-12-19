"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Globe,
  Lock,
  Radio,
  Send,
  Shield,
  ShieldCheck,
  WifiOff,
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
import { Input, Skeleton } from "@/components/ui/input";
import { BriefReadyLogo, ThemeToggle } from "@/components/layout/Navbar";
import { SignaturePad } from "@/components/client/SignaturePad";
import { useRealtimeBrief } from "@/hooks/useRealtimeBrief";
import {
  PORTAL_LANGUAGES,
  PORTAL_UI_COPY,
  type PortalLang,
  type TranslatedPortalPayload,
} from "@/lib/i18n/portal";
import { cn, formatStatusLabel, formatUtcToLocal } from "@/lib/utils";
import type {
  ApprovalSignature,
  BriefItem,
  BriefLine,
  BriefSections,
  ClarificationQuestion,
} from "@/lib/schemas/brief";
import type {
  ChangeRequestRecord,
  MilestoneRecord,
  ReplyRecord,
} from "@/lib/db/brief-store";

export interface ClientBriefDTO {
  brief_id: string;
  title: string;
  status: string;
  project_type: string;
  version: number;
  approved_version: number | null;
  client_approved_at: string | null;
  developer_approved_at: string | null;
  content_hash?: string | null;
  client_signature?: ApprovalSignature | null;
  developer_signature?: ApprovalSignature | null;
  risk_score: number;
  risk_level: string;
  brief_sections: BriefSections;
  confirmed_items: Array<BriefItem & { id: string }>;
  unclear_items: Array<BriefItem & { id: string }>;
  questions: Array<ClarificationQuestion & { id: string }>;
  replies: ReplyRecord[];
  milestones: MilestoneRecord[];
  change_requests?: ChangeRequestRecord[];
  share_link_expires_at: string;
  agreement_notice: string;
}

export function ClientPortalView({ code }: { code: string }) {
  const [data, setData] = React.useState<ClientBriefDTO | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [clientName, setClientName] = React.useState("");
  const [customAnswers, setCustomAnswers] = React.useState<
    Record<string, string>
  >({});
  const [selectedReading, setSelectedReading] = React.useState<
    Record<string, string>
  >({});
  const [submittingQ, setSubmittingQ] = React.useState<string | null>(null);
  const [respondingCr, setRespondingCr] = React.useState<string | null>(null);
  const [approving, setApproving] = React.useState(false);
  const [signature, setSignature] = React.useState<
    ApprovalSignature | undefined
  >(undefined);
  const [showSignaturePad, setShowSignaturePad] = React.useState(false);
  const [lang, setLang] = React.useState<PortalLang>("en");
  const [translating, setTranslating] = React.useState(false);
  const [translation, setTranslation] =
    React.useState<TranslatedPortalPayload | null>(null);

  const ui = PORTAL_UI_COPY[lang];

  const fetchClientBrief = React.useCallback(async () => {
    try {
      const res = await fetch(`/api/client/${encodeURIComponent(code)}`);
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.message || "Unable to open this shared brief.");
        setData(null);
        return;
      }
      setData(payload);
      setError(null);
    } catch {
      setError("Network error while loading brief.");
    } finally {
      setLoading(false);
    }
  }, [code]);

  React.useEffect(() => {
    fetchClientBrief();
  }, [fetchClientBrief]);

  const requestTranslation = React.useCallback(
    async (targetLang: PortalLang) => {
      setLang(targetLang);
      if (targetLang === "en") {
        setTranslation(null);
        return;
      }
      setTranslating(true);
      try {
        const res = await fetch(
          `/api/client/${encodeURIComponent(code)}/translate`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ target_lang: targetLang }),
          }
        );
        if (res.ok) {
          const payload = (await res.json()) as TranslatedPortalPayload;
          setTranslation(payload);
        }
      } catch {
        // fail safe to English content with localized UI chrome
      } finally {
        setTranslating(false);
      }
    },
    [code]
  );

  React.useEffect(() => {
    if (lang !== "en" && data) {
      requestTranslation(lang);
    }
  }, [data?.version, lang, requestTranslation, data]);

  const { connectionState } = useRealtimeBrief({
    briefId: data?.brief_id,
    currentVersion: data?.version ?? 1,
    onVersionBump: fetchClientBrief,
    enabled: Boolean(data),
  });

  async function submitReply(params: {
    questionId: string;
    answerText: string;
    selectedReadingId?: string;
  }) {
    if (!data || !params.answerText.trim()) return;
    setSubmittingQ(params.questionId);
    setError(null);
    try {
      const res = await fetch("/api/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          question_id: params.questionId,
          answer_text: params.answerText.trim(),
          selected_reading_id: params.selectedReadingId,
          client_label: clientName.trim() || "Client",
          expected_version: data.version,
        }),
      });
      const resBody = await res.json();
      if (!res.ok) {
        setError(resBody.message || "Could not submit reply.");
        if (res.status === 409) await fetchClientBrief();
        return;
      }
      setCustomAnswers((prev) => ({ ...prev, [params.questionId]: "" }));
      await fetchClientBrief();
    } finally {
      setSubmittingQ(null);
    }
  }

  async function handleClientApprove() {
    if (!data) return;
    setApproving(true);
    setError(null);
    try {
      const res = await fetch(`/api/briefs/${data.brief_id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actor: "client",
          code,
          expected_version: data.version,
          signature,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.message || "Could not record approval.");
        if (res.status === 409) await fetchClientBrief();
        return;
      }
      await fetchClientBrief();
    } finally {
      setApproving(false);
    }
  }

  async function handleApproveMilestone(milestoneId: string) {
    if (!data) return;
    setError(null);
    const res = await fetch(`/api/milestones/${milestoneId}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        expected_version: data.version,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.message || "Could not approve milestone.");
      if (res.status === 409) await fetchClientBrief();
      return;
    }
    await fetchClientBrief();
  }

  async function handleRespondChangeRequest(
    changeRequestId: string,
    status: "accepted" | "rejected"
  ) {
    setRespondingCr(changeRequestId);
    setError(null);
    try {
      const res = await fetch(`/api/scope-shield/${changeRequestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, code }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.message || "Could not update change request.");
        return;
      }
      await fetchClientBrief();
    } finally {
      setRespondingCr(null);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-page)] p-6">
        <div className="mx-auto max-w-5xl space-y-4">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-[var(--bg-page)]">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle className="flex items-center justify-center gap-2 text-red-600">
              <AlertTriangle className="h-5 w-5" />
              Link Unavailable
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-slate-600 dark:text-slate-300">
            {error}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!data) return null;

  const openQuestions = data.questions.filter(
    (q) => q.status === "open" || q.status === "contradiction"
  );

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)]">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#0B1120]/95">
        <div className="mx-auto flex h-15 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <BriefReadyLogo />
            <Badge variant="neutral">{ui.clientReviewBadge}</Badge>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="portal-lang" className="sr-only">
              Portal language
            </label>
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 h-8 text-xs dark:border-slate-800 dark:bg-[#0B1120]">
              <Globe className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <select
                id="portal-lang"
                aria-label="Portal language"
                value={lang}
                disabled={translating}
                onChange={(e) =>
                  requestTranslation(e.target.value as PortalLang)
                }
                className="bg-transparent text-xs outline-none cursor-pointer"
              >
                {PORTAL_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeLabel}
                  </option>
                ))}
              </select>
            </div>
            {connectionState === "live" ? (
              <Badge variant="confirmed">
                <Radio className="h-3 w-3" />
                {ui.live}
              </Badge>
            ) : (
              <Badge variant="unclear">
                <WifiOff className="h-3 w-3" />
                {ui.livePaused}
              </Badge>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 space-y-8">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
          >
            {error}
          </div>
        )}

        {lang !== "en" && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-xs text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/30 dark:text-indigo-200">
            <span className="flex items-center gap-2">
              <Globe className="h-4 w-4 shrink-0" />
              {translating ? ui.translating : ui.translatedNotice}
            </span>
            {translation?.provider && (
              <Badge variant="indigo">
                {translation.provider === "gemini" ? "Gemini i18n" : "Local i18n"}
              </Badge>
            )}
          </div>
        )}

        {/* Header & Approval Banner */}
        <Card>
          <CardContent className="p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                  {data.title}
                </h1>
                <Badge variant="indigo">v{data.version}</Badge>
                <Badge
                  variant={
                    data.status === "approved_locked"
                      ? "confirmed"
                      : data.client_approved_at
                        ? "indigo"
                        : "unclear"
                  }
                >
                  {data.status === "approved_locked" && (
                    <Lock className="h-3 w-3" />
                  )}
                  {formatStatusLabel(data.status)}
                </Badge>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {data.agreement_notice} Link expires{" "}
                {formatUtcToLocal(data.share_link_expires_at)}.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`/api/export/${data.brief_id}?format=md&code=${encodeURIComponent(code)}`}
              >
                <Button variant="outline" size="sm">
                  <Download className="h-3.5 w-3.5" />
                  MD
                </Button>
              </a>
              <a
                href={`/api/export/${data.brief_id}?format=pdf&code=${encodeURIComponent(code)}`}
              >
                <Button variant="outline" size="sm">
                  <Download className="h-3.5 w-3.5" />
                  Export PDF
                </Button>
              </a>
              {(data.client_approved_at || data.status === "approved_locked") && (
                <a
                  href={`/api/export/${data.brief_id}?format=certificate&code=${encodeURIComponent(code)}`}
                >
                  <Button variant="outline" size="sm">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Agreement Certificate
                  </Button>
                </a>
              )}
              {!data.client_approved_at ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowSignaturePad((prev) => !prev)}
                  >
                    {showSignaturePad ? "Hide Signature" : "Add Signature"}
                  </Button>
                  <Button onClick={handleClientApprove} disabled={approving}>
                    <ShieldCheck className="h-4 w-4" />
                    {approving ? ui.approving : ui.approveBrief}
                  </Button>
                </>
              ) : (
                <Badge variant="confirmed" className="px-3 py-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {ui.youApproved} {formatUtcToLocal(data.client_approved_at)}
                </Badge>
              )}
            </div>
          </CardContent>
          {!data.client_approved_at && showSignaturePad && (
            <div className="border-t border-slate-200 px-6 py-4 dark:border-slate-800">
              <SignaturePad
                defaultName={clientName}
                onChange={setSignature}
                disabled={approving}
              />
            </div>
          )}
          {data.client_approved_at && (data.client_signature || data.content_hash) && (
            <div className="border-t border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
              <div className="flex flex-wrap items-center gap-3">
                {data.client_signature && (
                  <span>
                    Signed by <strong>{data.client_signature.signer_name}</strong>{" "}
                    ({data.client_signature.method})
                  </span>
                )}
                <span>UTC: {data.client_approved_at}</span>
              </div>
              {data.content_hash && (
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  SHA-256: {data.content_hash.slice(0, 16)}…
                </span>
              )}
            </div>
          )}
        </Card>

        {/* Contradiction Alert Banner */}
        {data.replies.some((r) => r.is_contradiction) && (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4" />
              {ui.contradictionTitle}
            </div>
            <ul className="mt-1 list-disc pl-5 text-xs space-y-1">
              {data.replies
                .filter((r) => r.is_contradiction)
                .map((r) => (
                  <li key={r.id}>{r.contradiction_note}</li>
                ))}
            </ul>
          </div>
        )}

        {/* Section 1: Open Clarification Questions */}
        <section className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {ui.questionsTitle} ({openQuestions.length} open)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ui.questionsSubtitle}
              </p>
            </div>
            <Input
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder={ui.yourNamePlaceholder}
              className="sm:w-56 h-10 text-xs"
              aria-label="Your name"
            />
          </div>

          {data.questions.map((q) => {
            const existingReply = data.replies.find(
              (r) => r.question_id === q.id
            );
            const isAnswered = q.status === "answered" && existingReply;
            const tq =
              lang !== "en" ? translation?.questions?.[q.id] : undefined;
            const displayQuestionText = tq?.question_text || q.question_text;

            return (
              <Card key={q.id}>
                <CardContent className="p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Q{q.priority_rank}. {displayQuestionText}
                    </h3>
                    <Badge
                      variant={
                        q.status === "answered"
                          ? "confirmed"
                          : q.status === "contradiction"
                            ? "missing"
                            : "unclear"
                      }
                    >
                      {formatStatusLabel(q.status)}
                    </Badge>
                  </div>

                  {isAnswered ? (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
                      <strong>
                        {ui.confirmedReply} ({existingReply.client_label}):
                      </strong>{" "}
                      {existingReply.answer_text}
                    </div>
                  ) : (
                    <>
                      {/* Three Possible Readings (Never facts until chosen) */}
                      {q.possible_readings && q.possible_readings.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <Badge variant="possible">
                              {ui.possibleDisclaimer}
                            </Badge>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {ui.tapClosestMeaning} &ldquo;{q.vague_term}
                              &rdquo;:
                            </span>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-3">
                            {q.possible_readings.map((reading) => {
                              const picked =
                                selectedReading[q.id] === reading.id;
                              const tr = tq?.readings?.[reading.id];
                              return (
                                <button
                                  key={reading.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedReading((prev) => ({
                                      ...prev,
                                      [q.id]: reading.id,
                                    }));
                                    submitReply({
                                      questionId: q.id,
                                      answerText: reading.label,
                                      selectedReadingId: reading.id,
                                    });
                                  }}
                                  disabled={submittingQ === q.id}
                                  className={cn(
                                    "min-h-[44px] rounded-xl border p-3 text-left transition cursor-pointer",
                                    picked
                                      ? "border-indigo-600 bg-indigo-50/60 dark:border-indigo-500 dark:bg-indigo-950/30"
                                      : "border-slate-200 hover:border-indigo-300 dark:border-slate-800"
                                  )}
                                >
                                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                                    {tr?.label || reading.label}
                                  </div>
                                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                    {tr?.description || reading.description}
                                  </p>
                                  <span className="mt-2 inline-block text-[10px] font-medium text-violet-700 dark:text-violet-300">
                                    {ui.possibleDisclaimer}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* One-Tap Answer Suggestions */}
                      {q.one_tap_options && q.one_tap_options.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {q.one_tap_options.map((opt, idx) => (
                            <Button
                              key={opt}
                              size="sm"
                              variant="outline"
                              className="min-h-[40px]"
                              disabled={submittingQ === q.id}
                              onClick={() =>
                                submitReply({
                                  questionId: q.id,
                                  answerText: opt,
                                })
                              }
                            >
                              {tq?.one_tap_options?.[idx] || opt}
                            </Button>
                          ))}
                        </div>
                      )}

                      {/* Custom "Other" Input */}
                      <div className="flex gap-2">
                        <Input
                          placeholder={ui.otherPlaceholder}
                          value={customAnswers[q.id] || ""}
                          onChange={(e) =>
                            setCustomAnswers((prev) => ({
                              ...prev,
                              [q.id]: e.target.value,
                            }))
                          }
                          aria-label={`Custom answer for question ${q.priority_rank}`}
                        />
                        <Button
                          size="md"
                          disabled={
                            submittingQ === q.id ||
                            !(customAnswers[q.id] || "").trim()
                          }
                          onClick={() =>
                            submitReply({
                              questionId: q.id,
                              answerText: customAnswers[q.id] || "",
                            })
                          }
                        >
                          <Send className="h-3.5 w-3.5" />
                          {ui.submit}
                        </Button>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </section>

        {/* Section 2: Read-Only Project Brief Summary */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              {ui.briefSummaryTitle}
            </CardTitle>
            <CardDescription>
              {ui.briefSummarySubtitle}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {(
              Object.entries(data.brief_sections) as Array<
                [string, BriefLine[]]
              >
            ).map(([secKey, lines]) => (
              <div key={secKey} className="space-y-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {secKey.replace(/_/g, " ")}
                </h3>
                <ul className="space-y-1.5">
                  {lines.map((line) => (
                    <li
                      key={line.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-800"
                    >
                      <span>
                        {(lang !== "en" &&
                          translation?.brief_lines?.[line.id]) ||
                          line.text}
                      </span>
                      <Badge
                        variant={
                          line.source === "UNRESOLVED" ? "missing" : "confirmed"
                        }
                      >
                        {line.source}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Section 3: Milestones */}
        {data.milestones.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">{ui.milestonesTitle}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.milestones.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800"
                >
                  <div>
                    <div className="font-semibold text-sm">{m.title}</div>
                    {m.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {m.description}
                      </p>
                    )}
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Status: {formatStatusLabel(m.status)} • Progress:{" "}
                      {m.progress}%{m.due_date ? ` • Due ${m.due_date}` : ""}
                    </p>
                    {m.developer_update && (
                      <p className="mt-1.5 rounded bg-slate-100 px-2.5 py-1 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        Developer update: {m.developer_update}
                      </p>
                    )}
                  </div>
                  {m.client_approved ? (
                    <Badge variant="confirmed">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {ui.approved}
                    </Badge>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => handleApproveMilestone(m.id)}
                    >
                      {ui.approveMilestone}
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Section 4: Proposed Scope Change Requests (Read-only, only shown after developer confirmation) */}
        {data.change_requests && data.change_requests.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Shield className="h-4 w-4 text-indigo-600" />
                {ui.scopeChangeTitle}
              </CardTitle>
              <CardDescription>
                {ui.scopeChangeSubtitle}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.change_requests.map((cr) => (
                <div
                  key={cr.id}
                  className="rounded-xl border border-slate-200 p-4 text-xs space-y-2 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="indigo">{formatStatusLabel(cr.status)}</Badge>
                    <span className="text-slate-500 dark:text-slate-400">
                      Compared vs Signed v{cr.signed_version_number}
                    </span>
                  </div>
                  <p className="whitespace-pre-line text-slate-700 dark:text-slate-300">
                    {cr.change_request_note}
                  </p>
                  {cr.status === "proposed" && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <Button
                        size="sm"
                        disabled={respondingCr === cr.id}
                        onClick={() =>
                          handleRespondChangeRequest(cr.id, "accepted")
                        }
                      >
                        Accept Change Request
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={respondingCr === cr.id}
                        onClick={() =>
                          handleRespondChangeRequest(cr.id, "rejected")
                        }
                      >
                        Decline Change Request
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
