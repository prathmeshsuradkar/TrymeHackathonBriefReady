"use client";

import * as React from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  GitCompare,
  History,
  Lock,
  Plus,
  Shield,
  ShieldAlert,
  Sparkles,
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
import { Input, Textarea } from "@/components/ui/input";
import { formatStatusLabel, formatUtcToLocal } from "@/lib/utils";
import type {
  AuditLogRecord,
  ChangeRequestRecord,
  MilestoneRecord,
  VersionRecord,
} from "@/lib/db/brief-store";
import type { BriefItem, BriefLine, BriefSections } from "@/lib/schemas/brief";
import type { ScopeShieldResult } from "@/lib/pipeline/scope-shield";
import type { DeliveryVerificationResult } from "@/lib/pipeline/delivery-check";

export function MilestonesBoardPanel({
  briefId,
  version,
  confirmedItems,
  needsAnswerCount,
  outOfScopeCount,
  milestones,
  onRefresh,
}: {
  briefId: string;
  version: number;
  confirmedItems: Array<BriefItem & { id: string }>;
  needsAnswerCount: number;
  outOfScopeCount: number;
  milestones: MilestoneRecord[];
  onRefresh: () => Promise<void>;
}) {
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [dueDate, setDueDate] = React.useState("");
  const [selectedItems, setSelectedItems] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [updateDrafts, setUpdateDrafts] = React.useState<Record<string, string>>(
    {}
  );
  const [openVerifyId, setOpenVerifyId] = React.useState<string | null>(null);
  const [stagingUrls, setStagingUrls] = React.useState<Record<string, string>>(
    {}
  );
  const [deliveryNotes, setDeliveryNotes] = React.useState<
    Record<string, string>
  >({});
  const [verifyingId, setVerifyingId] = React.useState<string | null>(null);
  const [verifyResults, setVerifyResults] = React.useState<
    Record<string, DeliveryVerificationResult>
  >({});

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setErr(null);
    try {
      const res = await fetch("/api/milestones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brief_id: briefId,
          title: title.trim(),
          description: description.trim(),
          due_date: dueDate || null,
          linked_item_ids: selectedItems,
          expected_version: version,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Could not create milestone");
      setTitle("");
      setDescription("");
      setDueDate("");
      setSelectedItems([]);
      await onRefresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to create milestone");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(
    m: MilestoneRecord,
    status: MilestoneRecord["status"]
  ) {
    setErr(null);
    const progress =
      status === "completed"
        ? 100
        : status === "awaiting_approval"
          ? 90
          : status === "in_progress"
            ? 50
            : 0;

    const res = await fetch(`/api/milestones/${m.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        progress,
        expected_version: version,
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setErr(data.message || "Could not update milestone status.");
    }
    await onRefresh();
  }

  async function handleSaveUpdate(m: MilestoneRecord) {
    const text = (updateDrafts[m.id] ?? m.developer_update ?? "").trim();
    setSavingId(m.id);
    setErr(null);
    try {
      const res = await fetch(`/api/milestones/${m.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          developer_update: text,
          expected_version: version,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setErr(data.message || "Could not save developer update.");
      }
      await onRefresh();
    } finally {
      setSavingId(null);
    }
  }

  async function handleVerifyDelivery(m: MilestoneRecord) {
    const notes = (deliveryNotes[m.id] || "").trim();
    if (notes.length < 10) {
      setErr("Enter at least 10 characters of delivery notes to verify.");
      return;
    }
    setVerifyingId(m.id);
    setErr(null);
    try {
      const res = await fetch(`/api/milestones/${m.id}/verify-delivery`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          staging_url: (stagingUrls[m.id] || "").trim(),
          delivery_notes: notes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(data.message || "Could not verify delivery.");
        return;
      }
      setVerifyResults((prev) => ({
        ...prev,
        [m.id]: data as DeliveryVerificationResult,
      }));
    } finally {
      setVerifyingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Scope Tags Overview */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-[#111827]">
        <span className="font-semibold text-slate-600 dark:text-slate-300">
          Scope Breakdown:
        </span>
        <Badge variant="confirmed">
          In scope ({confirmedItems.length} confirmed)
        </Badge>
        <Badge variant="unclear">
          Needs answer ({needsAnswerCount} open)
        </Badge>
        <Badge variant="missing">
          Out of scope ({outOfScopeCount} Scope Shield flagged)
        </Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Add Milestone</CardTitle>
            <CardDescription>
              Link milestones strictly to Verified Confirmed requirements.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label
                  htmlFor="ms-title"
                  className="mb-1 block text-xs font-medium"
                >
                  Milestone name
                </label>
                <Input
                  id="ms-title"
                  required
                  placeholder="e.g. Phase 1: Core Pages & Forms"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div>
                <label
                  htmlFor="ms-desc"
                  className="mb-1 block text-xs font-medium"
                >
                  Description
                </label>
                <Textarea
                  id="ms-desc"
                  rows={3}
                  className="min-h-[80px]"
                  placeholder="Deliverables included in this milestone..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div>
                <label
                  htmlFor="ms-due"
                  className="mb-1 block text-xs font-medium"
                >
                  Due date
                </label>
                <Input
                  id="ms-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-medium">
                  Link Confirmed Requirements ({confirmedItems.length})
                </span>
                {confirmedItems.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No Confirmed items yet. Confirm items first to link them.
                  </p>
                ) : (
                  <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-slate-800">
                    {confirmedItems.map((item) => (
                      <label
                        key={item.id}
                        className="flex items-start gap-2 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedItems.includes(item.id)}
                          onChange={(e) =>
                            setSelectedItems((prev) =>
                              e.target.checked
                                ? [...prev, item.id]
                                : prev.filter((id) => id !== item.id)
                            )
                          }
                          className="mt-0.5"
                        />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {err && (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {err}
                </p>
              )}

              <Button type="submit" className="w-full" disabled={saving}>
                <Plus className="h-4 w-4" />
                {saving ? "Adding..." : "Create Milestone"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="lg:col-span-2 space-y-3">
          {milestones.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                No milestones created yet. Add one on the left to track delivery
                against Confirmed requirements.
              </CardContent>
            </Card>
          ) : (
            milestones.map((m) => (
              <Card key={m.id}>
                <CardContent className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-semibold text-slate-900 dark:text-white">
                        {m.title}
                      </h4>
                      {m.due_date && (
                        <p className="text-xs text-slate-500">
                          Due: {m.due_date}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {m.client_approved ? (
                        <Badge variant="confirmed">
                          <CheckCircle2 className="h-3 w-3" />
                          Client Approved
                        </Badge>
                      ) : (
                        <Badge variant="neutral">Pending Client Approval</Badge>
                      )}
                      <select
                        aria-label={`Status for ${m.title}`}
                        value={m.status}
                        onChange={(e) =>
                          handleStatusChange(
                            m,
                            e.target.value as MilestoneRecord["status"]
                          )
                        }
                        className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-800 dark:bg-[#0B1120]"
                      >
                        <option value="todo">To Do</option>
                        <option value="in_progress">In Progress</option>
                        <option value="awaiting_approval">
                          Awaiting Approval
                        </option>
                        <option value="completed">Completed</option>
                      </select>
                    </div>
                  </div>

                  {m.description && (
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      {m.description}
                    </p>
                  )}

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>Progress</span>
                      <span>{m.progress}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full bg-indigo-600 transition-all"
                        style={{ width: `${m.progress}%` }}
                      />
                    </div>
                  </div>

                  {m.linked_item_ids.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {m.linked_item_ids.map((id) => {
                        const item = confirmedItems.find((c) => c.id === id);
                        return item ? (
                          <Badge key={id} variant="confirmed">
                            In scope: {item.label}
                          </Badge>
                        ) : null;
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <Input
                      value={updateDrafts[m.id] ?? m.developer_update ?? ""}
                      onChange={(e) =>
                        setUpdateDrafts((prev) => ({
                          ...prev,
                          [m.id]: e.target.value,
                        }))
                      }
                      placeholder="Add developer status update for client..."
                      className="h-8 flex-1 text-xs"
                      aria-label={`Developer update for ${m.title}`}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={savingId === m.id}
                      onClick={() => handleSaveUpdate(m)}
                    >
                      {savingId === m.id ? "Saving..." : "Post Update"}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        setOpenVerifyId((prev) => (prev === m.id ? null : m.id))
                      }
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      Pre-Approval Delivery Check
                    </Button>
                  </div>

                  {openVerifyId === m.id && (
                    <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-3 dark:border-indigo-900 dark:bg-indigo-950/20">
                      <div className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                        Automated Pre-Approval Delivery Check
                      </div>
                      <Input
                        value={stagingUrls[m.id] || ""}
                        onChange={(e) =>
                          setStagingUrls((prev) => ({
                            ...prev,
                            [m.id]: e.target.value,
                          }))
                        }
                        placeholder="Optional public HTTPS staging URL (e.g. https://preview.example.com)"
                        className="h-8 text-xs"
                        aria-label={`Staging URL for ${m.title}`}
                      />
                      <Textarea
                        rows={3}
                        value={deliveryNotes[m.id] || ""}
                        onChange={(e) =>
                          setDeliveryNotes((prev) => ({
                            ...prev,
                            [m.id]: e.target.value,
                          }))
                        }
                        placeholder="Describe implemented deliverables, PR summary, or shipped features to check against confirmed brief items..."
                        className="min-h-[72px] text-xs"
                        aria-label={`Delivery notes for ${m.title}`}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          disabled={verifyingId === m.id}
                          onClick={() => handleVerifyDelivery(m)}
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                          {verifyingId === m.id
                            ? "Verifying..."
                            : "Verify Against Scope"}
                        </Button>
                        {verifyResults[m.id] && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setUpdateDrafts((prev) => ({
                                ...prev,
                                [m.id]: verifyResults[m.id].summary_line,
                              }))
                            }
                          >
                            Attach Summary to Update
                          </Button>
                        )}
                      </div>

                      {verifyResults[m.id] && (
                        <div className="space-y-2 pt-1 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge
                              variant={
                                verifyResults[m.id].readiness ===
                                "ready_for_client_approval"
                                  ? "confirmed"
                                  : verifyResults[m.id].readiness ===
                                      "review_recommended"
                                    ? "unclear"
                                    : "missing"
                              }
                            >
                              {verifyResults[m.id].coverage_score}% Scope
                              Coverage
                            </Badge>
                            <span className="text-slate-600 dark:text-slate-300">
                              {verifyResults[m.id].summary_line}
                            </span>
                          </div>
                          <div className="space-y-1.5">
                            {verifyResults[m.id].checks.map((chk, idx) => (
                              <div
                                key={idx}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-800 dark:bg-[#0B1120]"
                              >
                                <div className="space-y-0.5">
                                  <div className="font-medium text-slate-900 dark:text-white">
                                    {chk.label}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {chk.evidence}
                                  </div>
                                </div>
                                <Badge
                                  variant={
                                    chk.status === "verified"
                                      ? "confirmed"
                                      : chk.status === "needs_manual_check"
                                        ? "unclear"
                                        : "missing"
                                  }
                                >
                                  {formatStatusLabel(chk.status)}
                                </Badge>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function ScopeShieldPanel({
  briefId,
  hasSignedVersion,
  changeRequests,
  onRefresh,
}: {
  briefId: string;
  hasSignedVersion: boolean;
  changeRequests: ChangeRequestRecord[];
  onRefresh: () => Promise<void>;
}) {
  const [newRequest, setNewRequest] = React.useState("");
  const [activeCrId, setActiveCrId] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<ScopeShieldResult | null>(null);
  const [editedNote, setEditedNote] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [statusNotice, setStatusNotice] = React.useState<string | null>(null);

  async function runCheck() {
    setLoading(true);
    setError(null);
    setStatusNotice(null);
    try {
      const res = await fetch("/api/scope-shield", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brief_id: briefId,
          new_request_text: newRequest,
          confirm_save: false,
        }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.message || "Scope Shield check failed.");
      setResult(data);
      setEditedNote(data.neutral_change_request_note);
      if (data.change_request?.id) {
        setActiveCrId(data.change_request.id);
      }
      setStatusNotice(
        "Saved as Draft change request. Review and click Confirm & Propose before sharing."
      );
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error checking scope");
    } finally {
      setLoading(false);
    }
  }

  async function updateChangeRequestStatus(
    changeRequestId: string,
    status: "proposed" | "accepted" | "rejected",
    noteOverride?: string
  ) {
    setLoading(true);
    setError(null);
    setStatusNotice(null);
    try {
      const res = await fetch(`/api/scope-shield/${changeRequestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          ...(noteOverride ? { change_request_note: noteOverride } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.message || "Failed to update change request.");
      setStatusNotice(`Change request marked as ${formatStatusLabel(status)}.`);
      await onRefresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Error updating change request"
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Shield className="h-4 w-4 text-indigo-600" />
              Scope Shield — Post-Sign-Off Check
            </CardTitle>
            <CardDescription>
              Paste a new client email or request sent after approval. Scope
              Shield compares strictly against the locked signed version without
              modifying signed scope.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!hasSignedVersion && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                <div className="flex items-center gap-1.5 font-semibold">
                  <Lock className="h-4 w-4" />
                  Signed Version Required
                </div>
                <p className="mt-1">
                  Complete client approval + developer countersign first so
                  Scope Shield has an immutable baseline to compare against.
                </p>
              </div>
            )}

            <Textarea
              rows={7}
              placeholder='Paste new client request here, e.g. "Also can you add a mobile iOS app and change the bakery site to 12 pages before Friday?"'
              value={newRequest}
              onChange={(e) => setNewRequest(e.target.value)}
              disabled={!hasSignedVersion}
              aria-label="New post-approval client request"
            />

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
              >
                {error}
              </div>
            )}
            {statusNotice && (
              <div
                role="status"
                className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
              >
                {statusNotice}
              </div>
            )}

            <Button
              onClick={runCheck}
              disabled={
                !hasSignedVersion || loading || newRequest.trim().length < 10
              }
            >
              <ShieldAlert className="h-4 w-4" />
              {loading
                ? "Comparing against signed scope..."
                : "Compare Against Signed Brief"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Comparison &amp; Neutral Change Note
            </CardTitle>
            <CardDescription>
              Drafted notes require developer confirmation before becoming
              Proposed on the client portal.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!result ? (
              <p className="py-8 text-center text-sm text-slate-500">
                Run Scope Shield to classify clauses as In Scope, Modified, or
                &ldquo;Not in the confirmed brief&rdquo;.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="indigo">
                    Compared vs Signed v{result.compared_against_version}
                  </Badge>
                  <Badge variant="missing">
                    {result.out_of_scope_count} Not in confirmed brief
                  </Badge>
                  <Badge variant="unclear">
                    {result.modified_count} Modified
                  </Badge>
                  <Badge variant="confirmed">
                    {result.in_scope_count} In scope
                  </Badge>
                  {(result.semantic_matches_count ?? 0) > 0 && (
                    <Badge variant="possible">
                      <Sparkles className="h-3 w-3" />
                      {result.semantic_matches_count} Semantic match
                    </Badge>
                  )}
                  {result.pgvector_enabled && (
                    <Badge variant="neutral">pgvector active</Badge>
                  )}
                </div>

                <div className="space-y-2">
                  {result.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-900 dark:text-white">
                          {item.clause}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {item.match_method && item.match_method !== "none" && (
                            <Badge variant="neutral">
                              {item.match_method}
                              {typeof item.semantic_similarity === "number"
                                ? ` ${Math.round(item.semantic_similarity * 100)}%`
                                : ""}
                            </Badge>
                          )}
                          <Badge
                            variant={
                              item.classification === "in_scope"
                                ? "confirmed"
                                : item.classification === "modified_requirement"
                                  ? "unclear"
                                  : "missing"
                            }
                          >
                            {item.badge}
                          </Badge>
                        </div>
                      </div>
                      <p className="mt-1 text-slate-500">{item.reason}</p>
                    </div>
                  ))}
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold">
                    Neutral Change-Request Note (Developer Review Required)
                  </label>
                  <Textarea
                    rows={6}
                    value={editedNote}
                    onChange={(e) => setEditedNote(e.target.value)}
                  />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => navigator.clipboard.writeText(editedNote)}
                    >
                      Copy Note
                    </Button>
                    {activeCrId && (
                      <Button
                        size="sm"
                        disabled={loading}
                        onClick={() =>
                          updateChangeRequestStatus(
                            activeCrId,
                            "proposed",
                            editedNote
                          )
                        }
                      >
                        Confirm &amp; Propose Change Note
                      </Button>
                    )}
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Persisted Change Requests Lifecycle History */}
      {changeRequests.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Persisted Change Requests ({changeRequests.length})
            </CardTitle>
            <CardDescription>
              Track change requests from Draft → Proposed (developer confirmed)
              → Accepted / Rejected without altering the signed brief.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {changeRequests.map((cr) => (
              <div
                key={cr.id}
                className="rounded-xl border border-slate-200 p-4 text-xs space-y-2.5 dark:border-slate-800"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        cr.status === "accepted"
                          ? "confirmed"
                          : cr.status === "rejected"
                            ? "missing"
                            : cr.status === "proposed"
                              ? "indigo"
                              : "unclear"
                      }
                    >
                      {formatStatusLabel(cr.status)}
                    </Badge>
                    <Badge variant="neutral">
                      vs Signed v{cr.signed_version_number}
                    </Badge>
                    <span className="text-slate-500">
                      {cr.out_of_scope_count} out of scope • {cr.modified_count}{" "}
                      modified • {cr.in_scope_count} in scope
                    </span>
                  </div>
                  <span className="text-slate-500 dark:text-slate-400">
                    {formatUtcToLocal(cr.created_at)}
                  </span>
                </div>

                <p className="rounded bg-slate-50 p-2.5 font-mono text-[11px] text-slate-700 dark:bg-[#0B1120] dark:text-slate-300">
                  Request: &ldquo;{cr.new_request_text}&rdquo;
                </p>
                <p className="whitespace-pre-line text-slate-600 dark:text-slate-300">
                  {cr.change_request_note}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {cr.status === "draft" && (
                    <Button
                      size="sm"
                      disabled={loading}
                      onClick={() =>
                        updateChangeRequestStatus(cr.id, "proposed")
                      }
                    >
                      Confirm &amp; Propose
                    </Button>
                  )}
                  {cr.status === "proposed" && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={loading}
                        onClick={() =>
                          updateChangeRequestStatus(cr.id, "accepted")
                        }
                      >
                        Mark Accepted
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={loading}
                        onClick={() =>
                          updateChangeRequestStatus(cr.id, "rejected")
                        }
                      >
                        Mark Rejected
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function HistoryAndAuditPanel({
  versions,
  auditLog,
  briefSections,
}: {
  versions: VersionRecord[];
  auditLog: AuditLogRecord[];
  briefSections: BriefSections;
}) {
  const [leftVersion, setLeftVersion] = React.useState<number>(
    versions[1]?.version_number || versions[0]?.version_number || 1
  );
  const [rightVersion, setRightVersion] = React.useState<number>(
    versions[0]?.version_number || 1
  );

  const vLeft = versions.find((v) => v.version_number === leftVersion);
  const vRight = versions.find((v) => v.version_number === rightVersion);

  const provenanceRows = React.useMemo(() => {
    const out: Array<{ section: string; line: BriefLine }> = [];
    for (const [sec, lines] of Object.entries(briefSections) as Array<
      [string, BriefLine[]]
    >) {
      for (const line of lines || []) {
        out.push({ section: sec, line });
      }
    }
    return out;
  }, [briefSections]);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Version History & Diff */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <GitCompare className="h-4 w-4 text-indigo-600" />
              Version History &amp; Comparison
            </CardTitle>
            <CardDescription>
              Approved locked versions are immutable. New edits supersede with a
              new version number.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {versions.length >= 2 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#0B1120]">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span>Compare</span>
                  <select
                    aria-label="Compare base version"
                    value={leftVersion}
                    onChange={(e) => setLeftVersion(Number(e.target.value))}
                    className="h-8 rounded border border-slate-200 bg-white px-2 dark:border-slate-800 dark:bg-slate-900"
                  >
                    {versions.map((v) => (
                      <option key={v.id} value={v.version_number}>
                        v{v.version_number} ({formatStatusLabel(v.approval_state)})
                      </option>
                    ))}
                  </select>
                  <span>vs</span>
                  <select
                    aria-label="Compare target version"
                    value={rightVersion}
                    onChange={(e) => setRightVersion(Number(e.target.value))}
                    className="h-8 rounded border border-slate-200 bg-white px-2 dark:border-slate-800 dark:bg-slate-900"
                  >
                    {versions.map((v) => (
                      <option key={v.id} value={v.version_number}>
                        v{v.version_number} ({formatStatusLabel(v.approval_state)})
                      </option>
                    ))}
                  </select>
                </div>
                {vLeft && vRight && (
                  <div className="mt-3 space-y-2 text-xs">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950">
                        <div className="font-semibold">
                          v{vLeft.version_number}
                        </div>
                        <p className="mt-1 text-slate-500">
                          Confirmed:{" "}
                          {
                            vLeft.snapshot.items.filter(
                              (i) => i.status === "Confirmed"
                            ).length
                          }
                          {" • "}Unclear:{" "}
                          {
                            vLeft.snapshot.items.filter(
                              (i) => i.status === "Unclear"
                            ).length
                          }
                        </p>
                      </div>
                      <div className="rounded border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950">
                        <div className="font-semibold">
                          v{vRight.version_number}
                        </div>
                        <p className="mt-1 text-slate-500">
                          Confirmed:{" "}
                          {
                            vRight.snapshot.items.filter(
                              (i) => i.status === "Confirmed"
                            ).length
                          }
                          {" • "}Unclear:{" "}
                          {
                            vRight.snapshot.items.filter(
                              (i) => i.status === "Unclear"
                            ).length
                          }
                        </p>
                      </div>
                    </div>
                    {(() => {
                      const leftLabels = new Set(
                        vLeft.snapshot.items.map((i) => `${i.status}:${i.label}`)
                      );
                      const rightLabels = new Set(
                        vRight.snapshot.items.map(
                          (i) => `${i.status}:${i.label}`
                        )
                      );
                      const added = vRight.snapshot.items.filter(
                        (i) => !leftLabels.has(`${i.status}:${i.label}`)
                      );
                      const removed = vLeft.snapshot.items.filter(
                        (i) => !rightLabels.has(`${i.status}:${i.label}`)
                      );
                      return (
                        <div className="rounded border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950 space-y-1">
                          <div className="font-semibold text-slate-700 dark:text-slate-300">
                            Item Differences (v{vLeft.version_number} → v
                            {vRight.version_number})
                          </div>
                          {added.length === 0 && removed.length === 0 ? (
                            <p className="text-slate-500">
                              No item label/status differences (brief document
                              text or approval state changed).
                            </p>
                          ) : (
                            <>
                              {added.map((a, idx) => (
                                <p
                                  key={`add-${idx}`}
                                  className="text-emerald-700 dark:text-emerald-400"
                                >
                                  + [{a.status} / {a.source}] {a.label}
                                </p>
                              ))}
                              {removed.map((r, idx) => (
                                <p
                                  key={`rem-${idx}`}
                                  className="text-red-600 dark:text-red-400"
                                >
                                  − [{r.status} / {r.source}] {r.label}
                                </p>
                              ))}
                            </>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}

            <ul className="space-y-2.5">
              {versions.map((v) => (
                <li
                  key={v.id}
                  className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      Version {v.version_number} — {v.created_by_label}
                    </span>
                    <Badge
                      variant={
                        v.approval_state === "locked_approved"
                          ? "confirmed"
                          : v.approval_state === "client_approved"
                            ? "indigo"
                            : "neutral"
                      }
                    >
                      {v.approval_state === "locked_approved" && (
                        <Lock className="h-3 w-3" />
                      )}
                      {formatStatusLabel(v.approval_state)}
                    </Badge>
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">
                    {v.summary}
                  </p>
                  <p className="mt-1 text-slate-500 dark:text-slate-400">
                    {formatUtcToLocal(v.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        {/* Append-Only Audit Log */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <History className="h-4 w-4 text-indigo-600" />
              Append-Only Audit Log
            </CardTitle>
            <CardDescription>
              Every AI agent pass, Skeptic rejection, developer edit, and client
              reply is permanently recorded.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
              {auditLog.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {entry.actor_label}
                    </span>
                    <Badge variant="neutral">{entry.action}</Badge>
                  </div>
                  <p className="mt-1 text-slate-500 dark:text-slate-400">
                    {formatUtcToLocal(entry.created_at)}
                  </p>
                  {Boolean(entry.before_value || entry.after_value) && (
                    <pre className="mt-2 overflow-x-auto rounded bg-slate-50 p-2 font-mono text-[11px] text-slate-600 dark:bg-[#0B1120] dark:text-slate-400">
                      {JSON.stringify(
                        { before: entry.before_value, after: entry.after_value },
                        null,
                        2
                      )}
                    </pre>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* Provenance Report Matrix */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Provenance Report View</CardTitle>
          <CardDescription>
            Line-by-line origin audit showing where every statement in the
            current brief came from.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-3 font-semibold">Section</th>
                <th className="py-2 pr-3 font-semibold">Statement</th>
                <th className="py-2 pr-3 font-semibold">Source</th>
                <th className="py-2 pr-3 font-semibold">Origin</th>
                <th className="py-2 pr-3 font-semibold">Evidence Quote</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {provenanceRows.map(({ section, line }, idx) => (
                <tr key={`${line.id}-${idx}`}>
                  <td className="py-2 pr-3 font-medium whitespace-nowrap">
                    {formatStatusLabel(section)}
                  </td>
                  <td className="py-2 pr-3">{line.text}</td>
                  <td className="py-2 pr-3 whitespace-nowrap">
                    <Badge
                      variant={
                        line.source === "UNRESOLVED"
                          ? "missing"
                          : line.source === "USER"
                            ? "user"
                            : "confirmed"
                      }
                    >
                      {line.source}
                    </Badge>
                  </td>
                  <td className="py-2 pr-3 font-mono text-[11px] whitespace-nowrap">
                    {line.origin || "template"}
                  </td>
                  <td className="py-2 pr-3 font-mono text-[11px] text-slate-500">
                    {line.quote || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
