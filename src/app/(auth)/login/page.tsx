"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { BriefReadyLogo, ThemeToggle } from "@/components/layout/Navbar";
import { JudgeDemoButton } from "@/components/auth/JudgeDemoButton";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [nextPath, setNextPath] = React.useState("/dashboard");

  const cloudAuth = isSupabaseConfigured();

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rawNext = params.get("next");
    if (rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//")) {
      setNextPath(rawNext);
    }
    if (params.get("error") === "auth_callback_failed") {
      setError("Authentication link expired or invalid. Please log in again.");
    }
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!email.includes("@") || password.length < 6) {
      setError("Please enter a valid email and a password of at least 6 characters.");
      return;
    }

    setLoading(true);
    try {
      if (cloudAuth) {
        const supabase = createClient();
        if (!supabase) throw new Error("Supabase client unavailable");
        const { error: authErr } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (authErr) {
          setError(authErr.message);
          return;
        }
      } else {
        const res = await fetch("/api/auth/local", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.message || "Login failed.");
          return;
        }
      }
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Unable to sign in right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/50 dark:bg-[#0B0D12]">
      <div className="flex items-center justify-between px-6 py-4">
        <BriefReadyLogo />
        <ThemeToggle />
      </div>

      <main className="flex flex-1 items-center justify-center px-4 pb-12">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-xl">Developer Login</CardTitle>
            <CardDescription>
              Sign in to manage briefs, share links, and countersign approvals. Clients never need an account.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!cloudAuth && (
              <div className="mb-4 rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200">
                <div className="flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="h-4 w-4" />
                  Local Workspace Persistence Mode
                </div>
                <p className="mt-1">
                  Supabase credentials are not configured in <code>.env.local</code> yet. Signing in creates a local developer session backed by disk storage.
                </p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-sm font-medium"
                >
                  Email address
                </label>
                <Input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@studio.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-sm font-medium"
                >
                  Password
                </label>
                <Input
                  id="login-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
                >
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Signing in..." : "Log in"}
              </Button>
            </form>

            <div className="mt-5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3.5 text-center space-y-2.5">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                <strong>Hackathon Judge?</strong> Open the pre-seeded live
                workspace in one click—no registration needed.
              </p>
              <JudgeDemoButton
                label="Instant Judge Demo Access"
                variant="glow"
                className="w-full"
              />
            </div>

            <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
              Don&apos;t have an account?{" "}
              <Link
                href="/signup"
                className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Create developer account
              </Link>
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

