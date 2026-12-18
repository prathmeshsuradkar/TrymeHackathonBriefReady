"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

export function JudgeDemoButton({
  label = "Instant Judge Demo",
  className,
  size = "md",
  variant = "pill",
}: {
  label?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
  variant?: "pill" | "glow" | "outline";
}) {
  const router = useRouter();
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleLaunchDemo() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message || "Unable to open demo workspace.");
        return;
      }
      router.push(data.redirect || "/dashboard");
      router.refresh();
    } catch {
      setError("Network error while opening demo.");
    } finally {
      setLoading(false);
    }
  }

  const sizeClasses =
    size === "sm"
      ? "h-9 px-4 text-xs"
      : size === "lg"
        ? "h-12 px-6 text-sm"
        : "h-10 px-5 text-sm";

  const variantClasses =
    variant === "glow"
      ? "bg-white text-slate-950 hover:bg-slate-100 shadow-[0_0_28px_rgba(99,102,241,0.45)]"
      : variant === "outline"
        ? "border border-white/15 bg-white/5 text-white hover:bg-white/10"
        : "bg-white text-slate-950 hover:bg-slate-100 shadow-sm";

  return (
    <div className="inline-flex flex-col items-center">
      <button
        type="button"
        onClick={handleLaunchDemo}
        disabled={loading}
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all duration-150 cursor-pointer disabled:opacity-60",
          sizeClasses,
          variantClasses,
          className
        )}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
        )}
        <span>{loading ? "Launching Demo..." : label}</span>
      </button>
      {error && (
        <span role="alert" className="mt-1.5 text-[11px] text-red-400">
          {error}
        </span>
      )}
    </div>
  );
}
