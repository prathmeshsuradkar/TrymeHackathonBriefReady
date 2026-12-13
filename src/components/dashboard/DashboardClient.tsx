"use client";

import * as React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  FileEdit,
  FileText,
  Layers,
  ListChecks,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Skeleton } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/dialog";
import { formatStatusLabel, formatUtcToLocal } from "@/lib/utils";
import type { AuditLogRecord, BriefRecord } from "@/lib/db/brief-store";

export function DashboardClient() {
  const [briefs, setBriefs] = React.useState<BriefRecord[]>([]);
  const [openQuestionsCount, setOpenQuestionsCount] = React.useState(0);
  const [pendingMilestonesCount, setPendingMilestonesCount] = React.useState(0);
  const [completedMilestonesCount, setCompletedMilestonesCount] = React.useState(0);
  const [recentAudit, setRecentAudit] = React.useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [sortBy, setSortBy] = React.useState<"updated" | "risk" | "title">(
    "updated"
  );

  const [deleteTarget, setDeleteTarget] = React.useState<{
    id: string;
    title: string;
  } | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/briefs");
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "Failed to load dashboard");
      }
      const data = await res.json();
      setBriefs(data.briefs || []);
      setOpenQuestionsCount(data.openQuestionsCount ?? 0);
      setPendingMilestonesCount(data.pendingMilestonesCount ?? 0);
      setCompletedMilestonesCount(data.completedMilestonesCount ?? 0);
      setRecentAudit(data.recentAudit || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load briefs");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/briefs/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "Could not delete brief.");
      }
      setNotice(`Deleted "${deleteTarget.title}".`);
      setDeleteTarget(null);
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed.");
    } finally {
      setDeleting(false);
    }
  }

  // Real metrics derived strictly from persisted briefs and milestones
  const totalProjects = briefs.length;
  const draftBriefs = briefs.filter(
    (b) => b.status === "draft" || b.status === "in_review"
  ).length;
  const awaitingClient = briefs.filter(
    (b) => b.status === "awaiting_client"
  ).length;
  const approvedBriefs = briefs.filter(
    (b) => b.status === "approved_locked" || b.status === "client_approved"
  ).length;

  const filtered = briefs
    .filter((b) => {
      if (statusFilter !== "all" && b.status !== statusFilter) return false;
      if (
        search.trim() &&
        !b.title.toLowerCase().includes(search.toLowerCase()) &&
        !b.project_type.toLowerCase().includes(search.toLowerCase())
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === "risk") return b.risk_score - a.risk_score;
      if (sortBy === "title") return a.title.localeCompare(b.title);
      return b.updated_at.localeCompare(a.updated_at);
    });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Developer Dashboard
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track verified briefs, open clarifications ({openQuestionsCount}),
            approvals, and delivery milestones.
          </p>
        </div>
        <Link href="/briefs/new">
          <Button>
            <Plus className="h-4 w-4" />
            New Project Brief
          </Button>
        </Link>
      </div>

      {/* Real Metrics Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        {[
          {
            label: "Total Projects",
            value: totalProjects,
            icon: FileText,
            tone: "text-indigo-600 dark:text-indigo-400",
          },
          {
            label: "Draft Briefs",
            value: draftBriefs,
            icon: FileEdit,
            tone: "text-blue-600 dark:text-blue-400",
          },
          {
            label: "Awaiting Client",
            value: awaitingClient,
            icon: Clock,
            tone: "text-amber-600 dark:text-amber-400",
          },
          {
            label: "Approved Briefs",
            value: approvedBriefs,
            icon: CheckCircle2,
            tone: "text-emerald-600 dark:text-emerald-400",
          },
          {
            label: "Pending Milestones",
            value: pendingMilestonesCount,
            icon: Layers,
            tone: "text-amber-600 dark:text-amber-400",
          },
          {
            label: "Completed Milestones",
            value: completedMilestonesCount,
            icon: ListChecks,
            tone: "text-emerald-600 dark:text-emerald-400",
          },
        ].map((metric) => {
          const Icon = metric.icon;
          return (
            <Card key={metric.label}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {metric.label}
                  </span>
                  <Icon
                    className={`h-4 w-4 shrink-0 ${metric.tone}`}
                    aria-hidden="true"
                  />
                </div>
                {loading ? (
                  <Skeleton className="mt-2 h-8 w-14" />
                ) : (
                  <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                    {metric.value}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={loadData}>
            Retry
          </Button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Briefs List */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search briefs by title or type..."
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search briefs"
              />
            </div>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-[#0B1120]"
            >
              <option value="all">All statuses</option>
              <option value="draft">Draft</option>
              <option value="in_review">In Review</option>
              <option value="awaiting_client">Awaiting Client</option>
              <option value="client_approved">Client Approved</option>
              <option value="approved_locked">Approved &amp; Locked</option>
            </select>

            <select
              aria-label="Sort briefs"
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as "updated" | "risk" | "title")
              }
              className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-[#0B1120]"
            >
              <option value="updated">Sort: Recently updated</option>
              <option value="risk">Sort: Highest risk</option>
              <option value="title">Sort: Title A–Z</option>
            </select>
          </div>

          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : filtered.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <FileText className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700" />
                <h2 className="mt-3 text-base font-semibold">
                  {briefs.length === 0
                    ? "No project briefs yet"
                    : "No briefs match your filter"}
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {briefs.length === 0
                    ? "Paste an unstructured client message (or load the Bakery Demo example) to verify facts, flag ambiguities, and build your first brief."
                    : "Try clearing your search or status filter."}
                </p>
                {briefs.length === 0 && (
                  <Link href="/briefs/new" className="mt-4 inline-block">
                    <Button>
                      <Plus className="h-4 w-4" />
                      Analyse First Request
                    </Button>
                  </Link>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {filtered.map((brief) => (
                <Card
                  key={brief.id}
                  className="transition hover:border-indigo-300 dark:hover:border-indigo-700"
                >
                  <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/briefs/${brief.id}`}
                          className="text-base font-semibold text-slate-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
                        >
                          {brief.title}
                        </Link>
                        <Badge
                          variant={
                            brief.status === "approved_locked"
                              ? "confirmed"
                              : brief.status === "awaiting_client"
                                ? "unclear"
                                : "indigo"
                          }
                        >
                          {formatStatusLabel(brief.status)}
                        </Badge>
                        <Badge variant="neutral">
                          {formatStatusLabel(brief.project_type)}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                        <span>v{brief.version}</span>
                        <span>
                          Risk:{" "}
                          <strong
                            className={
                              brief.risk_level === "high"
                                ? "text-red-600 dark:text-red-400"
                                : brief.risk_level === "medium"
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-emerald-600 dark:text-emerald-400"
                            }
                          >
                            {brief.risk_score}/100 ({brief.risk_level})
                          </strong>
                        </span>
                        <span>
                          Checklist: {brief.settled_count}/
                          {brief.total_decisions} settled
                        </span>
                        <span>Updated {formatUtcToLocal(brief.updated_at)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link href={`/briefs/${brief.id}`}>
                        <Button variant="outline" size="sm">
                          Open Workspace
                        </Button>
                      </Link>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete ${brief.title}`}
                        onClick={() =>
                          setDeleteTarget({ id: brief.id, title: brief.title })
                        }
                      >
                        <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-600" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* Recent Activity Feed */}
        <div>
          <Card>
            <CardHeader>
              <CardTitle>Recent Activity</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-3">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : recentAudit.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Activity from your brief analyses, edits, and client approvals
                  will appear here.
                </p>
              ) : (
                <ul className="space-y-3">
                  {recentAudit.map((entry) => (
                    <li
                      key={entry.id}
                      className="border-b border-slate-100 pb-3 last:border-0 last:pb-0 dark:border-slate-800/80"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {entry.actor_label}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {formatUtcToLocal(entry.created_at)}
                        </span>
                      </div>
                      <Link
                        href={`/briefs/${entry.brief_id}`}
                        className="mt-0.5 block text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        {entry.action}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Project Brief"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title}" along with its items, share links, versions, milestones, and audit history? This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete Brief"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
