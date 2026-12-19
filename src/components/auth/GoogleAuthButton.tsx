"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export function GoogleAuthButton({
  nextPath = "/dashboard",
  label = "Continue with Google",
  onError,
}: {
  nextPath?: string;
  label?: string;
  onError: (msg: string | null) => void;
}) {
  const [loading, setLoading] = React.useState(false);
  const cloudAuth = isSupabaseConfigured();

  async function handleGoogleSignIn() {
    onError(null);
    if (!cloudAuth) {
      onError(
        "Google Sign-In requires Supabase Cloud Auth. Use email login or Instant Judge Demo in local mode."
      );
      return;
    }

    setLoading(true);
    try {
      // Pre-check whether Google OAuth is enabled on the Supabase project so
      // users never land on a raw Supabase 400 JSON error page.
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (supabaseUrl && supabaseAnonKey) {
        const settingsRes = await fetch(`${supabaseUrl}/auth/v1/settings`, {
          headers: { apikey: supabaseAnonKey },
        }).catch(() => null);
        if (settingsRes?.ok) {
          const settings = (await settingsRes.json().catch(() => null)) as {
            external?: { google?: boolean };
          } | null;
          if (settings?.external && settings.external.google === false) {
            onError(
              "Google Sign-In is not enabled in Supabase Auth yet. Enable the Google provider (with Client ID & Secret) in Supabase Dashboard → Authentication → Providers, or use Email login / Instant Judge Demo."
            );
            setLoading(false);
            return;
          }
        }
      }

      const supabase = createClient();
      if (!supabase) throw new Error("Supabase client unavailable");
      const safeNext =
        nextPath.startsWith("/") && !nextPath.startsWith("//")
          ? nextPath
          : "/dashboard";
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`,
        },
      });
      if (error) {
        onError(error.message);
        setLoading(false);
      }
    } catch {
      onError("Unable to start Google sign-in right now.");
      setLoading(false);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      className="w-full gap-2.5"
      onClick={handleGoogleSignIn}
      disabled={loading}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-4 w-4 shrink-0"
        >
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
      )}
      <span>{loading ? "Redirecting to Google..." : label}</span>
    </Button>
  );
}
