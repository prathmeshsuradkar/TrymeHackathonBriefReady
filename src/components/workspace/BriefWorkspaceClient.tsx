"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  Edit3,
  ExternalLink,
  HelpCircle,
  Link2,
  Lock,
  Radio,
  RefreshCw,
  ShieldCheck,
  Trash2,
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
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/dialog";
import { HighlightedRequestPanel } from "@/components/workspace/HighlightedRequestPanel";
import { EditableBriefPanel } from "@/components/workspace/EditableBriefPanel";
import {
  HistoryAndAuditPanel,
  MilestonesBoardPanel,
  ScopeShieldPanel,
} from "@/components/workspace/MilestonesAndShieldPanels";
import { useRealtimeBrief } from "@/hooks/useRealtimeBrief";
import { cn, formatStatusLabel, formatUtcToLocal } from "@/lib/utils";
import type { FullBriefWorkspace } from "@/lib/db/brief-store";
import type { BriefItem, BriefSections } from "@/lib/schemas/brief";

type WorkspaceTab =
  | "review"
  | "brief"
  | "milestones"
  | "scope_shield"
  | "history";

export function BriefWorkspaceClient({
  initialWorkspace,
}: {
  initialWorkspace: FullBriefWorkspace;
}) {
  const router = useRouter();
  const [ws, setWs] = React.useState<FullBriefWorkspace>(initialWorkspace);
  const [activeTab, setActiveTab] = React.useState<WorkspaceTab>("review");
  const [selectedItemId, setSelectedItemId] = React.useState<string | null>(
    null
  );
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "Confirmed" | "Unclear" | "Missing"
  >("all");
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [editingItemId, setEditingItemId] = React.useState<string | null>(null);
  const [editLabel, setEditLabel] = React.useState("");
  const [editStatus, setEditStatus] =
    React.useState<BriefItem["status"]>("Confirmed");
  const [errorBanner, setErrorBanner] = React.useState<string | null>(null);
  const [successBanner, setSuccessBanner] = React.useState<string | null>(null);
  const [copiedQ, setCopiedQ] = React.useState(false);

  // Share dialog state
  const [shareOpen, setShareOpen] = React.useState(false);
  const [shareDays, setShareDays] = React.useState(14);
  const [shareLabel, setShareLabel] = React.useState("Client Review Link");
  const [createdShareUrl, setCreatedShareUrl] = React.useState<string | null>(
    null
  );
  const [creatingShare, setCreatingShare] = React.useState(false);
  const [copiedLink, setCopiedLink] = React.useState(false);
  const [approving, setApproving] = React.useState(false);

  // Delete brief modal state
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const cardRefs = React.useRef<Record<string, HTMLDivElement | null>>({});

  const refreshWorkspace = React.useCallback(async () => {
    try {
      const res = await fetch(`/api/briefs/${ws.brief.id}`);
      if (!res.ok) return;
      const fresh = (await res.json()) as FullBriefWorkspace;
      setWs(fresh);
    } catch {
      // ignore transient poll errors
    }
  }, [ws.brief.id]);

  const { connectionState } = useRealtimeBrief({
    briefId: ws.brief.id,
    currentVersion: ws.brief.version,
    onVersionBump: refreshWorkspace,
  });

  function handleSelectFromHighlight(itemId: string) {
    setSelectedItemId(itemId);
    const el = cardRefs.current[itemId];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  async function handleSaveItemEdit(itemId: string) {
    setErrorBanner(null);
    setSuccessBanner(null);
    const res = await fetch(`/api/items/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label: editLabel.trim(),
        status: editStatus,
        expected_version: ws.brief.version,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorBanner(data.message || "Could not update item.");
      if (res.status === 409) await refreshWorkspace();
      return;
    }
    setEditingItemId(null);
    setSuccessBanner("Item updated and attributed as USER edit.");
    await refreshWorkspace();
  }

  async function handleDeleteItem(itemId: string) {
    setErrorBanner(null);
    const res = await fetch(`/api/items/${itemId}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expected_version: ws.brief.version }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setErrorBanner(data.message || "Could not delete item.");
      if (res.status === 409) await refreshWorkspace();
      return;
    }
    await refreshWorkspace();
  }

  async function handleSaveBriefSections(updatedSections: BriefSections) {
    setErrorBanner(null);
    const res = await fetch(`/api/briefs/${ws.brief.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        brief_sections: updatedSections,
        expected_version: ws.brief.version,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorBanner(data.message || "Could not save brief edits.");
      if (res.status === 409) await refreshWorkspace();
      return;
    }
    await refreshWorkspace();
  }

  async function handleCreateShareLink(e: React.FormEvent) {
    e.preventDefault();
    setCreatingShare(true);
    setErrorBanner(null);
    try {
      const res = await fetch("/api/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brief_id: ws.brief.id,
          label: shareLabel.trim() || "Client Review Link",
          expires_in_days: shareDays,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to generate link");
      setCreatedShareUrl(data.share_url);
      await refreshWorkspace();
    } catch (e) {
      setErrorBanner(e instanceof Error ? e.message : "Share creation failed");
    } finally {
      setCreatingShare(false);
    }
  }

  async function handleRevokeShare(shareLinkId: string) {
    const res = await fetch(`/api/share/${shareLinkId}/revoke`, {
      method: "POST",
    });
    if (res.ok) {
      setSuccessBanner("Share link revoked immediately.");
      await refreshWorkspace();
    }
  }

  async function handleCountersign() {
    setApproving(true);
    setErrorBanner(null);
    try {
      const res = await fetch(`/api/briefs/${ws.brief.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actor: "developer",
          expected_version: ws.brief.version,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Countersign failed");
      setSuccessBanner(
        data.locked
          ? "Two-sided approval complete — locked immutable version created."
          : "Developer pre-signature recorded."
      );
      await refreshWorkspace();
    } catch (e) {
      setErrorBanner(e instanceof Error ? e.message : "Approval failed");
    } finally {
      setApproving(false);
    }
  }

  async function handleDeleteBrief() {
    setDeleting(true);
    try {
      const res = await fetch(`/api/briefs/${ws.brief.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || "Delete failed");
      }
      router.push("/dashboard");
      router.refresh();
    } catch (e) {
      setErrorBanner(e instanceof Error ? e.message : "Delete failed");
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  }

  function handleCopyAllQuestions() {
    const text = ws.questions
      .map((q, idx) => `${idx + 1}. ${q.question_text}`)
      .join("\n");
    navigator.clipboard.writeText(text);
    setCopiedQ(true);
    setTimeout(() => setCopiedQ(false), 1800);
  }

  const confirmedItems = ws.items.filter((i) => i.status === "Confirmed");
  const unclearItems = ws.items.filter((i) => i.status === "Unclear");
  const missingItems = ws.items.filter((i) => i.status === "Missing");

  const filteredItems = ws.items.filter((item) => {
    if (statusFilter !== "all" && item.status !== statusFilter) return false;
    if (categoryFilter !== "all" && item.category !== categoryFilter)
      return false;
    return true;
  });

  const readinessPct =
    ws.brief.total_decisions > 0
      ? Math.round((ws.brief.settled_count / ws.brief.total_decisions) * 100)
      : 0;

  const createdAudit = ws.audit_log.find((a) => a.action === "brief.created");
  const auditMeta = (createdAudit?.after_value || {}) as Record<
    string,
    unknown
  >;
  const providerOrigin =
    ws.brief.provider_used ||
    (auditMeta.provider_used as string | undefined) ||
    ws.items.find((i) => i.source === "QUOTE")?.origin ||
    "rules";
  const providerLabel =
    providerOrigin === "llm_primary"
      ? "Groq Primary LLM"
      : providerOrigin === "llm_failover"
        ? "Gemini Failover LLM"
        : "Deterministic Rules Engine";
  const redactionsCount =
    ws.brief.redactions_count ??
    (typeof auditMeta.redactions_count === "number"
      ? auditMeta.redactions_count
      : 0);
  const openQCount = ws.questions.filter(
    (q) => q.status === "open" || q.status === "contradiction"
  ).length;
  const outOfScopeCount = ws.change_requests.reduce(
    (acc, cr) => acc + cr.out_of_scope_count + cr.modified_count,
    0
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Dashboard
            </Link>
            <span className="text-slate-300 dark:text-slate-700">/</span>
            <span className="font-mono text-xs text-slate-500">
              v{ws.brief.version}
            </span>
            {connectionState === "live" ? (
              <Badge variant="confirmed">
                <Radio className="h-3 w-3" />
                Live
              </Badge>
            ) : (
              <Badge variant="unclear" title="Polling every 5 seconds">
                <WifiOff className="h-3 w-3" />
                Live updates paused
              </Badge>
            )}
            <Badge variant="indigo">
              <Cpu className="h-3 w-3" />
              {providerLabel}
            </Badge>
            {redactionsCount > 0 && (
              <Badge variant="neutral">{redactionsCount} PII redacted</Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
              {ws.brief.title}
            </h1>
            <Badge
              variant={
                ws.brief.status === "approved_locked"
                  ? "confirmed"
                  : ws.brief.status === "client_approved"
                    ? "indigo"
                    : "neutral"
              }
            >
              {ws.brief.status === "approved_locked" && (
                <Lock className="h-3 w-3" />
              )}
              {formatStatusLabel(ws.brief.status)}
            </Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={refreshWorkspace}>
            <RefreshCw className="h-3.5 w-3.5" />
            Sync
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShareOpen((v) => !v)}
          >
            <Link2 className="h-3.5 w-3.5" />
            Share Client Link
          </Button>

          {ws.brief.status !== "approved_locked" && (
            <Button size="sm" onClick={handleCountersign} disabled={approving}>
              <ShieldCheck className="h-3.5 w-3.5" />
              {ws.brief.client_approved_at
                ? "Countersign & Lock v" + (ws.brief.version + 1)
                : "Developer Pre-Sign"}
            </Button>
          )}

          <div className="flex flex-wrap items-center gap-1">
            <a href={`/api/export/${ws.brief.id}?format=md`}>
              <Button variant="outline" size="sm">
                <Download className="h-3.5 w-3.5" />
                MD
              </Button>
            </a>
            <a href={`/api/export/${ws.brief.id}?format=pdf`}>
              <Button variant="outline" size="sm">
                <Download className="h-3.5 w-3.5" />
                PDF
              </Button>
            </a>
            <a href={`/api/export/${ws.brief.id}?format=provenance`}>
              <Button variant="outline" size="sm">
                Provenance MD
              </Button>
            </a>
            <a href={`/api/export/${ws.brief.id}?format=provenance-pdf`}>
              <Button variant="outline" size="sm">
                Provenance PDF
              </Button>
            </a>
          </div>

          <Button
            variant="ghost"
            size="sm"
            aria-label="Delete brief"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-600" />
          </Button>
        </div>
      </div>

      {errorBanner && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
        >
          {errorBanner}
        </div>
      )}

      {successBanner && (
        <div
          role="status"
          className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          <span>{successBanner}</span>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Share Link Drawer */}
      {shareOpen && (
        <Card className="border-indigo-200 dark:border-indigo-900">
          <CardHeader>
            <CardTitle className="text-base">
              Share Secure Client Link (No Account Needed)
            </CardTitle>
            <CardDescription>
              Share codes are 192-bit random tokens stored solely as SHA-256
              hashes. Clients can answer questions and approve scope, but cannot
              edit your brief directly.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={handleCreateShareLink}
              className="flex flex-wrap items-end gap-3"
            >
              <div className="flex-1 min-w-[200px]">
                <label className="mb-1 block text-xs font-medium">Label</label>
                <Input
                  value={shareLabel}
                  onChange={(e) => setShareLabel(e.target.value)}
                />
              </div>
              <div className="w-36">
                <label className="mb-1 block text-xs font-medium">
                  Expires (days)
                </label>
                <Input
                  type="number"
                  min={1}
                  max={90}
                  value={shareDays}
                  onChange={(e) => setShareDays(Number(e.target.value))}
                />
              </div>
              <Button type="submit" disabled={creatingShare}>
                {creatingShare ? "Generating..." : "Generate Share Link"}
              </Button>
            </form>

            {createdShareUrl && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-800 dark:bg-emerald-950/30">
                <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  Link generated (shown once — copy now):
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Input
                    readOnly
                    value={createdShareUrl}
                    className="font-mono text-xs flex-1"
                  />
                  <Button
                    size="sm"
                    onClick={() => {
                      navigator.clipboard.writeText(createdShareUrl);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 1800);
                    }}
                  >
                    {copiedLink ? "Copied!" : "Copy URL"}
                  </Button>
                  <a
                    href={createdShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button size="sm" variant="outline">
                      Open Client View
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                  </a>
                </div>
              </div>
            )}

            {ws.share_links.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Existing Share Links
                </h4>
                {ws.share_links.map((link) => (
                  <div
                    key={link.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                  >
                    <div>
                      <span className="font-medium">{link.label}</span>{" "}
                      <span className="font-mono text-slate-500 dark:text-slate-400">
                        ({link.code_prefix}...)
                      </span>{" "}
                      <span className="text-slate-500">
                        • Expires {formatUtcToLocal(link.expires_at)}
                      </span>
                    </div>
                    {link.revoked_at ? (
                      <Badge variant="missing">Revoked</Badge>
                    ) : (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleRevokeShare(link.id)}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Workspace Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Brief workspace sections"
        className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3 dark:border-slate-800"
      >
        {(
          [
            { id: "review", label: `Review (${ws.items.length})` },
            { id: "brief", label: "Editable Brief & Proof Trail" },
            { id: "milestones", label: `Milestones (${ws.milestones.length})` },
            {
              id: "scope_shield",
              label: `Scope Shield (${ws.change_requests.length})`,
            },
            { id: "history", label: `History & Audit (${ws.versions.length})` },
          ] as Array<{ id: WorkspaceTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "rounded-lg px-3.5 py-2 text-sm font-medium transition cursor-pointer",
              activeTab === tab.id
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: REVIEW WORKSPACE */}
      {activeTab === "review" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <HighlightedRequestPanel
              originalText={ws.brief.original_text}
              items={ws.items}
              selectedItemId={selectedItemId}
              onSelectItem={handleSelectFromHighlight}
            />
          </div>

          <div className="lg:col-span-7 space-y-6">
            {/* Risk & Readiness Summary */}
            <div className="grid gap-4 sm:grid-cols-2">
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Scope Risk Score</span>
                    <Badge
                      variant={
                        ws.brief.risk_level === "high"
                          ? "missing"
                          : ws.brief.risk_level === "medium"
                            ? "unclear"
                            : "confirmed"
                      }
                    >
                      {ws.brief.risk_level.toUpperCase()} RISK
                    </Badge>
                  </div>
                  <p className="mt-1 text-2xl font-bold">
                    {ws.brief.risk_score} / 100
                  </p>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={cn(
                        "h-full transition-all",
                        ws.brief.risk_level === "high"
                          ? "bg-red-500"
                          : ws.brief.risk_level === "medium"
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      )}
                      style={{ width: `${ws.brief.risk_score}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                    Calculated from {ws.brief.total_decisions - ws.brief.settled_count} unsettled
                    checklist gap(s), {unclearItems.length} vague term(s), and{" "}
                    {confirmedItems.length} verified fact(s) (70% rubric + 30%
                    Ridge ML).
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Project Readiness</span>
                    <span>
                      {ws.brief.settled_count} / {ws.brief.total_decisions}{" "}
                      checklist
                    </span>
                  </div>
                  <p className="mt-1 text-2xl font-bold">{readinessPct}%</p>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full bg-indigo-600 transition-all"
                      style={{ width: `${readinessPct}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                    Project type:{" "}
                    <strong>{formatStatusLabel(ws.brief.project_type)}</strong> •{" "}
                    {openQCount} question(s) open for client clarification.
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Status & Source Legend */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
              <span>
                <strong className="text-emerald-700 dark:text-emerald-400">
                  Confirmed:
                </strong>{" "}
                Verbatim quote, client reply, or your edit
              </span>
              <span>
                <strong className="text-amber-700 dark:text-amber-400">
                  Unclear:
                </strong>{" "}
                Vague wording needing clarification
              </span>
              <span>
                <strong className="text-red-700 dark:text-red-400">
                  Missing:
                </strong>{" "}
                Unsettled checklist decision (never assumed)
              </span>
              <span>
                <strong>Sources:</strong> QUOTE | CLIENT | USER | KB
              </span>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: "all", label: `All (${ws.items.length})` },
                    {
                      key: "Confirmed",
                      label: `Confirmed (${confirmedItems.length})`,
                    },
                    {
                      key: "Unclear",
                      label: `Unclear (${unclearItems.length})`,
                    },
                    {
                      key: "Missing",
                      label: `Missing (${missingItems.length})`,
                    },
                  ] as const
                ).map((f) => (
                  <Button
                    key={f.key}
                    size="sm"
                    variant={statusFilter === f.key ? "primary" : "outline"}
                    onClick={() => setStatusFilter(f.key)}
                  >
                    {f.label}
                  </Button>
                ))}
              </div>

              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-800 dark:bg-[#0B1120]"
              >
                <option value="all">All categories</option>
                <option value="deliverable">Deliverables</option>
                <option value="feature">Features</option>
                <option value="constraint">Constraints</option>
                <option value="date">Timeline / Dates</option>
                <option value="responsibility">Responsibilities</option>
                <option value="ambiguity">Ambiguities</option>
              </select>
            </div>

            {/* Review Cards */}
            <div className="space-y-2.5">
              {filteredItems.map((item) => {
                const isSelected = selectedItemId === item.id;
                const isEditing = editingItemId === item.id;

                return (
                  <div
                    key={item.id}
                    ref={(el) => {
                      if (el) cardRefs.current[item.id] = el;
                    }}
                  >
                    <Card
                      className={cn(
                        "transition",
                        isSelected && "ring-2 ring-indigo-500"
                      )}
                    >
                      <CardContent className="p-4 space-y-2">
                        {isEditing ? (
                          <div className="space-y-2">
                            <Input
                              value={editLabel}
                              onChange={(e) => setEditLabel(e.target.value)}
                            />
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={editStatus}
                                onChange={(e) =>
                                  setEditStatus(
                                    e.target.value as BriefItem["status"]
                                  )
                                }
                                className="h-8 rounded border border-slate-200 bg-white px-2 text-xs dark:border-slate-800 dark:bg-[#0B1120]"
                              >
                                <option value="Confirmed">
                                  Confirmed (USER)
                                </option>
                                <option value="Unclear">Unclear</option>
                                <option value="Missing">Missing</option>
                              </select>
                              <Button
                                size="sm"
                                onClick={() => handleSaveItemEdit(item.id)}
                              >
                                Save (Tag USER)
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setEditingItemId(null)}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-start justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => setSelectedItemId(item.id)}
                                className="flex-1 text-left cursor-pointer"
                              >
                                <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-white">
                                  {item.status === "Confirmed" && (
                                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                                  )}
                                  {item.status === "Unclear" && (
                                    <HelpCircle className="h-4 w-4 shrink-0 text-amber-600" />
                                  )}
                                  {item.status === "Missing" && (
                                    <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                                  )}
                                  <span>{item.label}</span>
                                </div>
                              </button>

                              <div className="flex shrink-0 items-center gap-1">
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
                                <Badge
                                  variant={
                                    item.source === "USER" ? "user" : "neutral"
                                  }
                                >
                                  {item.source}
                                </Badge>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  aria-label="Copy item"
                                  onClick={() =>
                                    navigator.clipboard.writeText(item.label)
                                  }
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  aria-label="Edit item"
                                  onClick={() => {
                                    setEditingItemId(item.id);
                                    setEditLabel(item.label);
                                    setEditStatus(item.status);
                                  }}
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  aria-label="Delete item"
                                  onClick={() => handleDeleteItem(item.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-red-600" />
                                </Button>
                              </div>
                            </div>

                            {item.quote && (
                              <p className="rounded bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-600 dark:bg-[#0B1120] dark:text-slate-400">
                                &ldquo;{item.quote}&rdquo;
                                {item.start !== null &&
                                  ` (offset ${item.start}–${item.end})`}
                              </p>
                            )}

                            {item.hint && (
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {item.hint}
                              </p>
                            )}
                          </>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                );
              })}
            </div>

            {/* Prioritized Clarification Questions */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="text-base">
                    Prioritized Clarification Questions ({ws.questions.length})
                  </CardTitle>
                  <CardDescription>
                    Ranked by decision weight &amp; scope risk. Share link or
                    copy to send manually.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleCopyAllQuestions}
                >
                  {copiedQ ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Questions
                    </>
                  )}
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {ws.questions.map((q) => (
                  <div
                    key={q.id}
                    className="rounded-xl border border-slate-200 p-3.5 text-sm dark:border-slate-800"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-slate-900 dark:text-white">
                        Q{q.priority_rank}. {q.question_text}
                      </span>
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
                    {q.possible_readings && q.possible_readings.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Badge variant="possible">
                          Possible reading, not a fact
                        </Badge>
                        {q.possible_readings.map((r) => (
                          <span
                            key={r.id}
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          >
                            {r.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: EDITABLE BRIEF & PROOF TRAIL */}
      {activeTab === "brief" && (
        <EditableBriefPanel
          briefId={ws.brief.id}
          title={ws.brief.title}
          sections={ws.brief.brief_sections}
          items={ws.items}
          version={ws.brief.version}
          isLocked={ws.brief.status === "approved_locked"}
          onSaveSections={handleSaveBriefSections}
        />
      )}

      {/* TAB 3: MILESTONES */}
      {activeTab === "milestones" && (
        <MilestonesBoardPanel
          briefId={ws.brief.id}
          version={ws.brief.version}
          confirmedItems={confirmedItems}
          needsAnswerCount={openQCount}
          outOfScopeCount={outOfScopeCount}
          milestones={ws.milestones}
          onRefresh={refreshWorkspace}
        />
      )}

      {/* TAB 4: SCOPE SHIELD */}
      {activeTab === "scope_shield" && (
        <ScopeShieldPanel
          briefId={ws.brief.id}
          hasSignedVersion={ws.versions.some(
            (v) => v.approval_state === "locked_approved"
          )}
          changeRequests={ws.change_requests}
          onRefresh={refreshWorkspace}
        />
      )}

      {/* TAB 5: VERSION HISTORY & AUDIT LOG */}
      {activeTab === "history" && (
        <HistoryAndAuditPanel
          versions={ws.versions}
          auditLog={ws.audit_log}
          briefSections={ws.brief.brief_sections}
        />
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete Project Brief"
        description={`Permanently delete "${ws.brief.title}" and all versions, client links, milestones, and audit history?`}
        confirmLabel="Delete Brief"
        destructive
        loading={deleting}
        onConfirm={handleDeleteBrief}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
