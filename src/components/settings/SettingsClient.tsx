"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { CheckCircle2, Moon, ShieldCheck, Sun, User } from "lucide-react";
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

  React.useEffect(() => {
    setMounted(true);
    fetch("/api/profile")
      .then((res) => res.json())
      .then((data) => {
        if (data.profile) {
          setEmail(data.profile.email || "");
          setFullName(data.profile.full_name || "");
          setCompanyName(data.profile.company_name || "");
          setMode(data.mode || "local");
        }
      })
      .catch(() => setErrorMsg("Could not load profile settings."))
      .finally(() => setLoading(false));
  }, []);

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
      setErrorMsg(err instanceof Error ? err.message : "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Profile &amp; Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage your developer identity used on countersigned briefs, audit entries, and theme preferences.
        </p>
      </div>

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
                <Badge variant={mode === "supabase" ? "confirmed" : "indigo"}>
                  {mode === "supabase" ? "Supabase Cloud" : "Local Dev Mode"}
                </Badge>
              </div>
              <p className="leading-relaxed text-slate-500 dark:text-slate-400">
                Email addresses and phone numbers are redacted before external LLM calls. Share links store only SHA-256 token hashes and enforce expiry and revocation server-side.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
