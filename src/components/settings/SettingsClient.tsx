"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import {
  Bell,
  CheckCircle2,
  ExternalLink,
  ListChecks,
  Mail,
  Moon,
  Plus,
  Send,
  ShieldCheck,
  Sun,
  Trash2,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Skeleton } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type {
  AgencyTemplateRecord,
  NotificationLogRecord,
} from "@/lib/db/brief-store";
import type {
  CustomChecklistDecision,
  NotificationPrefs,
  ProjectType,
} from "@/lib/schemas/brief";

export function SettingsClient() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [fullName, setFullName] = React.useState("");
  const [companyName, setCompanyName] = React.useState("");
  const [mode, setMode] = React.useState<"supabase" | "local">("local");
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Custom Agency Checklists & Templates state
  const [templates, setTemplates] = React.useState<AgencyTemplateRecord[]>([]);
  const [tplName, setTplName] = React.useState("");
  const [tplBaseType, setTplBaseType] = React.useState<ProjectType>("website");
  const [tplDesc, setTplDesc] = React.useState("");
  const [tplDecisions, setTplDecisions] = React.useState<
    CustomChecklistDecision[]
  >([
    {
      id: "custom_accessibility_target",
      label: "Accessibility compliance level",
      category: "constraint",
      weight: 2.5,
      keywords: ["wcag", "accessibility", "a11y", "screen reader"],
      question: "Do you require WCAG 2.1 AA accessibility compliance?",
      one_tap_options: ["Yes, WCAG 2.1 AA", "Standard best effort"],
    },
  ]);
  const [newDecLabel, setNewDecLabel] = React.useState("");
  const [newDecCategory, setNewDecCategory] =
    React.useState<CustomChecklistDecision["category"]>("feature");
  const [newDecKeywords, setNewDecKeywords] = React.useState("");
  const [newDecQuestion, setNewDecQuestion] = React.useState("");
  const [newDecOneTap, setNewDecOneTap] = React.useState("");
  const [savingTpl, setSavingTpl] = React.useState(false);
  const [tplStatus, setTplStatus] = React.useState<string | null>(null);

  // Gmail Notification Settings state
  const [notifPrefs, setNotifPrefs] = React.useState<NotificationPrefs>({
    gmail_enabled: true,
    recipient_email: "",
    notify_on_reply: true,
    notify_on_contradiction: true,
    notify_on_approval: true,
    webhook_url: "",
  });
  const [notifLogs, setNotifLogs] = React.useState<NotificationLogRecord[]>([]);
  const [smtpConfigured, setSmtpConfigured] = React.useState(false);
  const [savingNotif, setSavingNotif] = React.useState(false);
  const [testingNotif, setTestingNotif] = React.useState(false);
  const [notifStatus, setNotifStatus] = React.useState<string | null>(null);

  const loadSettingsData = React.useCallback(async () => {
    try {
      const profRes = await fetch("/api/profile");
      const profData = await profRes.json();
      if (profData.profile) {
        setEmail(profData.profile.email || "");
        setFullName(profData.profile.full_name || "");
        setCompanyName(profData.profile.company_name || "");
        setMode(profData.mode || "local");
      }
      if (profData.templates) {
        setTemplates(profData.templates || []);
      }
      if (profData.prefs) {
        setNotifPrefs(profData.prefs);
      }
      if (profData.logs) {
        setNotifLogs(profData.logs || []);
      }
      setSmtpConfigured(Boolean(profData.smtp_configured));
    } catch {
      setErrorMsg("Could not load profile settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    setMounted(true);
    void loadSettingsData();
  }, [loadSettingsData]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          company_name: companyName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Update failed");
      setStatusMsg("Profile settings saved.");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save profile."
      );
    } finally {
      setSaving(false);
    }
  }

  function handleAddDecisionToDraft() {
    if (!newDecLabel.trim() || !newDecQuestion.trim()) return;
    const keywords = newDecKeywords
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const oneTap = newDecOneTap
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const decision: CustomChecklistDecision = {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: newDecLabel.trim(),
      category: newDecCategory,
      weight: 2.5,
      keywords: keywords.length > 0 ? keywords : [newDecLabel.trim().toLowerCase()],
      question: newDecQuestion.trim(),
      one_tap_options: oneTap,
    };
    setTplDecisions((prev) => [...prev, decision]);
    setNewDecLabel("");
    setNewDecKeywords("");
    setNewDecQuestion("");
    setNewDecOneTap("");
  }

  async function handleCreateTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!tplName.trim() || tplDecisions.length === 0) return;
    setSavingTpl(true);
    setTplStatus(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_template",
          name: tplName.trim(),
          base_project_type: tplBaseType,
          description: tplDesc.trim(),
          decisions: tplDecisions,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Could not create template.");
      setTplName("");
      setTplDesc("");
      setTplStatus("Custom agency template saved and ready on /briefs/new.");
      await loadSettingsData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save agency template."
      );
    } finally {
      setSavingTpl(false);
    }
  }

  async function handleDeleteTemplate(id: string) {
    const res = await fetch("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_template", id }),
    });
    if (res.ok) {
      setTemplates((prev) => prev.filter((t) => t.id !== id));
    }
  }

  async function handleSaveNotifications(e: React.FormEvent) {
    e.preventDefault();
    setSavingNotif(true);
    setNotifStatus(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_notifications",
          prefs: notifPrefs,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to save alerts.");
      setNotifPrefs(data.prefs);
      setNotifStatus("Gmail notification preferences saved.");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save notification prefs."
      );
    } finally {
      setSavingNotif(false);
    }
  }

  async function handleSendTestNotification() {
    setTestingNotif(true);
    setNotifStatus(null);
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test_notification" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Test alert failed.");
      setNotifStatus(
        data.sent
          ? "Test email delivered via configured Gmail/Webhook transport!"
          : "Test alert logged with a ready-to-send Gmail compose link below."
      );
      await loadSettingsData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Test alert failed.");
    } finally {
      setTestingNotif(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Profile, Agency Templates &amp; Gmail Alerts
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage your developer identity, custom checklist templates, and Gmail notification alerts.
        </p>
      </div>

      {/* Row 1: Profile + Appearance */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <User className="h-4 w-4 text-indigo-600" />
              Developer Profile
            </CardTitle>
            <CardDescription>
              Displayed in audit logs and agreement records.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : (
              <form onSubmit={handleSave} className="space-y-4">
                <div>
                  <label htmlFor="prof-email" className="mb-1.5 block text-xs font-medium">
                    Email address
                  </label>
                  <Input id="prof-email" value={email} disabled />
                </div>
                <div>
                  <label htmlFor="prof-name" className="mb-1.5 block text-xs font-medium">
                    Full name
                  </label>
                  <Input
                    id="prof-name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="prof-company" className="mb-1.5 block text-xs font-medium">
                    Studio or agency name (optional)
                  </label>
                  <Input
                    id="prof-company"
                    placeholder="e.g. Northstar Web Studio"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                  />
                </div>

                {statusMsg && (
                  <p className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {statusMsg}
                  </p>
                )}
                {errorMsg && (
                  <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                    {errorMsg}
                  </p>
                )}

                <Button type="submit" disabled={saving || !fullName.trim()}>
                  {saving ? "Saving..." : "Save Profile"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Appearance</CardTitle>
              <CardDescription>
                Theme preference persists locally in your browser.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {mounted &&
                (["light", "dark", "system"] as const).map((opt) => (
                  <Button
                    key={opt}
                    type="button"
                    size="sm"
                    variant={theme === opt ? "primary" : "outline"}
                    onClick={() => setTheme(opt)}
                  >
                    {opt === "light" && <Sun className="h-3.5 w-3.5" />}
                    {opt === "dark" && <Moon className="h-3.5 w-3.5" />}
                    {opt.charAt(0).toUpperCase() + opt.slice(1)}
                  </Button>
                ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Environment &amp; Privacy Status
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center justify-between">
                <span>Auth &amp; Storage Mode</span>
                <Badge
                  variant={
                    loading
                      ? "neutral"
                      : mode === "supabase"
                        ? "confirmed"
                        : "indigo"
                  }
                >
                  {loading
                    ? "Checking..."
                    : mode === "supabase"
                      ? "Supabase Cloud"
                      : "Local Dev Mode"}
                </Badge>
              </div>
              <p className="leading-relaxed text-slate-500 dark:text-slate-400">
                Email addresses and phone numbers are redacted before external LLM calls. Share links store only SHA-256 token hashes.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Row 2: Custom Checklists & Agency Templates */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ListChecks className="h-4 w-4 text-indigo-500" />
            Custom Checklists &amp; Agency Templates
          </CardTitle>
          <CardDescription>
            Add custom checklist decisions and default one-tap questions tailored to your studio, then select them on /briefs/new.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={handleCreateTemplate} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="tpl-name" className="mb-1 block text-xs font-medium">
                  Template name
                </label>
                <Input
                  id="tpl-name"
                  required
                  placeholder="e.g. Shopify Storefront Checklist"
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="tpl-type" className="mb-1 block text-xs font-medium">
                  Base checklist
                </label>
                <select
                  id="tpl-type"
                  value={tplBaseType}
                  onChange={(e) => setTplBaseType(e.target.value as ProjectType)}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-[#0B1120]"
                >
                  <option value="website">Website</option>
                  <option value="mobile_app">Mobile App</option>
                  <option value="logo">Logo &amp; Brand</option>
                  <option value="video">Video Production</option>
                  <option value="general">General</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="tpl-desc" className="mb-1 block text-xs font-medium">
                Description (optional)
              </label>
              <Input
                id="tpl-desc"
                placeholder="Includes custom e-commerce, compliance, and handoff checks"
                value={tplDesc}
                onChange={(e) => setTplDesc(e.target.value)}
              />
            </div>

            {/* Add custom decision rule */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5 dark:border-slate-800 dark:bg-[#0B0D12]">
              <p className="text-xs font-semibold">
                Add Custom Checklist Decision ({tplDecisions.length} in draft)
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <Input
                  placeholder="Decision label (e.g. Payment gateway)"
                  value={newDecLabel}
                  onChange={(e) => setNewDecLabel(e.target.value)}
                  className="h-9 text-xs"
                />
                <select
                  value={newDecCategory}
                  onChange={(e) =>
                    setNewDecCategory(
                      e.target.value as CustomChecklistDecision["category"]
                    )
                  }
                  aria-label="Decision category"
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-800 dark:bg-[#0B1120]"
                >
                  <option value="feature">Feature</option>
                  <option value="constraint">Constraint</option>
                  <option value="deliverable">Deliverable</option>
                  <option value="responsibility">Responsibility</option>
                  <option value="date">Date</option>
                  <option value="decision">Decision</option>
                </select>
              </div>
              <Input
                placeholder="Keywords (comma separated: stripe, paypal, checkout)"
                value={newDecKeywords}
                onChange={(e) => setNewDecKeywords(e.target.value)}
                className="h-9 text-xs"
              />
              <Input
                placeholder="Clarifying question (e.g. Which payment processor should we integrate?)"
                value={newDecQuestion}
                onChange={(e) => setNewDecQuestion(e.target.value)}
                className="h-9 text-xs"
              />
              <div className="flex gap-2">
                <Input
                  placeholder="One-tap options (comma separated: Stripe, Razorpay, PayPal)"
                  value={newDecOneTap}
                  onChange={(e) => setNewDecOneTap(e.target.value)}
                  className="h-9 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAddDecisionToDraft}
                  disabled={!newDecLabel.trim() || !newDecQuestion.trim()}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Rule
                </Button>
              </div>

              {tplDecisions.length > 0 && (
                <div className="space-y-1 pt-1">
                  {tplDecisions.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] dark:border-slate-800 dark:bg-[#111827]"
                    >
                      <span className="truncate">
                        <strong>{d.label}</strong> ({d.category}) &mdash; {d.question}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setTplDecisions((prev) =>
                            prev.filter((x) => x.id !== d.id)
                          )
                        }
                        aria-label={`Remove ${d.label}`}
                        className="text-slate-400 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {tplStatus && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400">
                {tplStatus}
              </p>
            )}

            <Button
              type="submit"
              disabled={savingTpl || !tplName.trim() || tplDecisions.length === 0}
            >
              {savingTpl ? "Saving Template..." : "Save Agency Template"}
            </Button>
          </form>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Saved Templates ({templates.length})
            </h3>
            {templates.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800">
                No custom agency templates yet. Save one on the left to use it on /briefs/new.
              </div>
            ) : (
              templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="rounded-xl border border-slate-200 p-3.5 text-xs space-y-2 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white">
                        {tpl.name}
                      </span>
                      <Badge variant="indigo">{tpl.base_project_type}</Badge>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDeleteTemplate(tpl.id)}
                      aria-label={`Delete template ${tpl.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                  </div>
                  {tpl.description && (
                    <p className="text-slate-500">{tpl.description}</p>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {tpl.decisions.map((d) => (
                      <Badge key={d.id} variant="neutral">
                        {d.label}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* Row 3: Gmail Notifications & Logs */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-2 text-base">
            <span className="inline-flex items-center gap-2">
              <Mail className="h-4 w-4 text-indigo-500" />
              Gmail Notifications &amp; Alert Triggers
            </span>
            <Badge variant={smtpConfigured ? "confirmed" : "neutral"}>
              {smtpConfigured ? "Gmail SMTP Active" : "Gmail Compose / Webhook Mode"}
            </Badge>
          </CardTitle>
          <CardDescription>
            Receive alerts when clients answer questions, trigger contradictions, or approve briefs &amp; milestones.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={handleSaveNotifications} className="space-y-4">
            <div>
              <label htmlFor="notif-email" className="mb-1 block text-xs font-medium">
                Recipient Gmail address
              </label>
              <Input
                id="notif-email"
                type="email"
                placeholder="you@gmail.com"
                value={notifPrefs.recipient_email}
                onChange={(e) =>
                  setNotifPrefs((p) => ({ ...p, recipient_email: e.target.value }))
                }
              />
            </div>

            <div>
              <label htmlFor="notif-webhook" className="mb-1 block text-xs font-medium">
                Optional Google Apps Script / Gmail Webhook URL (https://)
              </label>
              <Input
                id="notif-webhook"
                type="url"
                placeholder="https://script.google.com/macros/s/.../exec"
                value={notifPrefs.webhook_url || ""}
                onChange={(e) =>
                  setNotifPrefs((p) => ({ ...p, webhook_url: e.target.value }))
                }
              />
            </div>

            <div className="space-y-2 text-xs">
              {[
                { key: "gmail_enabled" as const, label: "Enable Gmail notifications" },
                { key: "notify_on_reply" as const, label: "Alert on new client replies" },
                {
                  key: "notify_on_contradiction" as const,
                  label: "Alert immediately on contradiction flags",
                },
                {
                  key: "notify_on_approval" as const,
                  label: "Alert on brief & milestone approvals",
                },
              ].map((item) => (
                <label key={item.key} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(notifPrefs[item.key])}
                    onChange={(e) =>
                      setNotifPrefs((p) => ({
                        ...p,
                        [item.key]: e.target.checked,
                      }))
                    }
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>

            {notifStatus && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400">
                {notifStatus}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={savingNotif}>
                {savingNotif ? "Saving..." : "Save Alert Settings"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={testingNotif}
                onClick={handleSendTestNotification}
              >
                <Send className="h-3.5 w-3.5" />
                {testingNotif ? "Testing..." : "Send Test Alert"}
              </Button>
            </div>
          </form>

          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Bell className="h-3.5 w-3.5" />
              Recent Alert History ({notifLogs.length})
            </div>
            {notifLogs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800">
                No alerts sent yet. Click &ldquo;Send Test Alert&rdquo; to preview your Gmail alert.
              </div>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {notifLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-slate-200 p-3 text-xs space-y-1.5 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {log.subject}
                      </span>
                      <Badge
                        variant={
                          log.delivery_status === "sent_smtp" ||
                          log.delivery_status === "sent_webhook"
                            ? "confirmed"
                            : "indigo"
                        }
                      >
                        {log.delivery_status}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-slate-500 line-clamp-2">
                      To: {log.recipient_email} &bull; {log.body_preview}
                    </p>
                    {log.gmail_compose_url && (
                      <a
                        href={log.gmail_compose_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-500 hover:underline"
                      >
                        Open in Gmail
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
