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
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [infoMsg, setInfoMsg] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [forgotOpen, setForgotOpen] = React.useState(false);
  const [resetEmail, setResetEmail] = React.useState("");
  const [resetSending, setResetSending] = React.useState(false);
  const [nextPath, setNextPath] = React.useState("/dashboard");

  const cloudAuth = isSupabaseConfigured();

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rawNext = params.get("next");
    if (rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//")) {
      setNextPath(rawNext);
    }
    const errParam = params.get("error");
    if (errParam === "auth_callback_failed") {
      setError("Authentication link expired or invalid. Please log in again.");
    } else if (errParam) {
      setError(params.get("error_description") || "Sign-in failed. Please try again.");
    }
  }, []);

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    const targetEmail = (resetEmail || email).trim();
    if (!targetEmail.includes("@")) {
      setError("Enter your account email address to receive a password reset link.");
      return;
    }
    if (!cloudAuth) {
      setError(
        "Password reset emails require Supabase Cloud Auth. In local dev mode, sign in directly with any 6+ character password."
      );
      return;
    }

    setResetSending(true);
    try {
      const supabase = createClient();
      if (!supabase) throw new Error("Supabase client unavailable");
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
        targetEmail,
        {
          redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
        }
      );
      if (resetErr) {
        setError(resetErr.message);
        return;
      }
      setInfoMsg(
        `Password reset link sent to ${targetEmail}. Check your inbox and spam folder.`
      );
      setForgotOpen(false);
    } catch {
      setError("Could not send password reset email right now.");
    } finally {
      setResetSending(false);
    }
  }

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

            <div className="mb-4">
              <GoogleAuthButton
                nextPath={nextPath}
                label="Sign in with Google"
                onError={setError}
              />
              <div className="relative my-4">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-slate-200 dark:border-slate-800" />
                </div>
                <div className="relative flex justify-center text-[11px] uppercase">
                  <span className="bg-white px-2 text-slate-500 dark:bg-[#111827] dark:text-slate-400">
                    or continue with email
                  </span>
                </div>
              </div>
            </div>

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
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-medium"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotOpen((v) => !v);
                      setResetEmail(email);
                      setError(null);
                      setInfoMsg(null);
                    }}
                    className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                  >
                    {forgotOpen ? "Close reset" : "Forgot password?"}
                  </button>
                </div>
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

              {infoMsg && (
                <div
                  role="status"
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                >
                  {infoMsg}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Signing in..." : "Log in"}
              </Button>
            </form>

            {forgotOpen && (
              <form
                onSubmit={handleForgotPassword}
                className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5 dark:border-slate-800 dark:bg-[#0B0D12]"
              >
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Reset your password
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  We will email you a secure recovery link to set a new password.
                </p>
                <div className="flex gap-2">
                  <Input
                    type="email"
                    required
                    placeholder="you@studio.com"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    aria-label="Password reset email"
                    className="h-9 text-xs"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={resetSending}
                  >
                    {resetSending ? "Sending..." : "Send Link"}
                  </Button>
                </div>
              </form>
            )}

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

