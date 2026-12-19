import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileSearch,
  GitCompare,
  Globe,
  Layers,
  Lock,
  MessageSquare,
  Radio,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AppNavbar } from "@/components/layout/Navbar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { JudgeDemoButton } from "@/components/auth/JudgeDemoButton";
import { LandingInteractivePreview } from "@/components/landing/LandingInteractivePreview";
import { StarfieldBackground } from "@/components/landing/StarfieldBackground";
import { getAuthenticatedDeveloper } from "@/lib/auth/session";

const MARQUEE_ITEMS = [
  "THE SKEPTIC GATE",
  "PROOF TRAIL",
  "3 POSSIBLE READINGS",
  "SCOPE SHIELD",
  "PGVECTOR SEMANTIC",
  "THREAD ATTRIBUTION",
  "MULTI-LANGUAGE PORTAL",
  "DELIVERY CHECK",
];

export default async function LandingPage() {
  const user = await getAuthenticatedDeveloper();

  return (
    <div className="relative min-h-screen flex flex-col overflow-x-hidden bg-[var(--bg-page)] text-[var(--text-primary)]">
      <StarfieldBackground />

      <div className="relative z-10 flex min-h-screen flex-col">
        <AppNavbar userEmail={user?.email} />

        <main className="flex-1">
          {/* Hero — matching the cosmic centerpiece aesthetic */}
          <section className="relative mx-auto max-w-6xl px-4 pt-14 pb-16 sm:px-6 lg:pt-20">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-16 -z-10 h-80 w-[38rem] -translate-x-1/2 rounded-full bg-indigo-600/15 blur-3xl"
            />

            <div className="mx-auto max-w-3xl text-center">
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-cyan-600 dark:text-cyan-300/90">
                EVIDENCE-FIRST SCOPING &bull; REAL-TIME &bull; ZERO ASSUMPTIONS
              </p>

              <h1 className="mt-5 text-4xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-6xl lg:text-[4.25rem] lg:leading-[1.06]">
                Project briefs engineered for the{" "}
                <span className="font-editorial italic font-normal bg-gradient-to-r from-cyan-400 via-indigo-400 to-fuchsia-400 bg-clip-text text-transparent pr-1">
                  verified
                </span>{" "}
                age
              </h1>

              <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-400 sm:text-lg">
                BriefReady turns raw client requests into quote-verified briefs,
                clarifies vague terms live without an account, and locks scope
                against creep.
              </p>

              {/* Floating Pill Bar CTA — Instant Judge Demo */}
              <div className="mt-8 inline-flex flex-wrap items-center justify-center gap-3 rounded-full border border-slate-200/90 bg-white/85 p-1.5 pl-4 shadow-lg backdrop-blur-xl dark:border-white/15 dark:bg-white/[0.06]">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  {user
                    ? `Signed in as ${user.email}`
                    : "Judge Access — Live Cloud Workspace"}
                </span>
                {user ? (
                  <Link href="/dashboard">
                    <Button size="sm" className="rounded-full px-5">
                      Open Dashboard
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                ) : (
                  <JudgeDemoButton
                    label="Instant Judge Demo"
                    size="sm"
                    variant="glow"
                  />
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                <Link
                  href="/workflow"
                  className="inline-flex items-center gap-1 hover:text-indigo-500 dark:hover:text-white transition"
                >
                  Run Live Pipeline Sandbox
                  <ArrowRight className="h-3 w-3" />
                </Link>
                <span>&bull;</span>
                <a
                  href="#showcase-01"
                  className="hover:text-indigo-500 dark:hover:text-white transition"
                >
                  Interactive Example
                </a>
                <span>&bull;</span>
                <Link
                  href="/login"
                  className="hover:text-indigo-500 dark:hover:text-white transition"
                >
                  Developer Sign In
                </Link>
              </div>
            </div>

            {/* Holographic Iridescent Card Centerpiece */}
            <div className="mx-auto mt-12 max-w-md">
              <div className="holo-card relative overflow-hidden rounded-3xl p-6 text-white transition-transform duration-300 hover:-translate-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.18em] text-white/90">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4" />
                    BRIEFREADY VERIFIED
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-2.5 py-0.5 text-[10px]">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                    LIVE SYNC
                  </span>
                </div>

                <div className="mt-7 space-y-1.5">
                  <p className="font-mono text-[11px] tracking-widest text-white/80">
                    QUOTE &bull; CHARS 39&ndash;97
                  </p>
                  <p className="text-lg font-semibold leading-snug">
                    5-Page Bakery Site &bull; Product Catalogue &bull; Enquiry Form
                  </p>
                </div>

                <div className="mt-6 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                  <span className="rounded-full bg-black/25 px-2.5 py-1">
                    3 Confirmed
                  </span>
                  <span className="rounded-full bg-black/25 px-2.5 py-1">
                    3 Unclear
                  </span>
                  <span className="rounded-full bg-black/25 px-2.5 py-1">
                    1 Missing
                  </span>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-white/25 pt-3.5 text-[11px] font-medium tracking-wider uppercase text-white/90">
                  <span>BAKERY SCOPE v2.0</span>
                  <span>THE SKEPTIC &bull; LOCKED</span>
                </div>
              </div>
            </div>
          </section>

          {/* Marquee Ecosystem Strip */}
          <section className="border-y border-slate-200/80 bg-white/50 py-6 backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.02]">
            <p className="mb-4 text-center text-[10px] font-semibold uppercase tracking-[0.28em] text-slate-500 dark:text-slate-400">
              SECURING EVERY SCOPE WITH
            </p>
            <div className="overflow-hidden">
              <div className="animate-marquee gap-10 px-4">
                {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-2.5 text-xs font-semibold tracking-[0.2em] text-slate-600 dark:text-slate-300/85"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                    {item}
                  </span>
                ))}
              </div>
            </div>
          </section>

          {/* Bold Statement Header */}
          <section className="mx-auto max-w-4xl px-4 pt-20 pb-10 text-center sm:px-6">
            <h2 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-5xl">
              Hold complete clarity
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-slate-600 dark:text-slate-400 sm:text-base">
              Verified verbatim quotes, zero-account client clarification, and
              locked versions &mdash; engineered to stop scope creep.
            </p>
          </section>

          {/* Numbered Showcase Sections (01 / 02 / 03) */}
          <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 space-y-8">
            {/* 01 / Verification Gate + Live Interactive Example */}
            <div
              id="showcase-01"
              className="rounded-3xl border border-slate-200/90 bg-white/85 p-6 shadow-xl backdrop-blur-xl dark:border-white/10 dark:bg-[#0b0d17]/85 sm:p-8 space-y-6"
            >
              <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                <div>
                  <span className="font-mono text-xs font-semibold tracking-[0.2em] text-cyan-600 dark:text-cyan-400">
                    01 / THE SKEPTIC GATE
                  </span>
                  <h3 className="mt-1.5 text-2xl font-semibold text-slate-900 dark:text-white">
                    Verified at exact character offsets
                  </h3>
                  <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
                    Pure TypeScript code checks every LLM quote verbatim against
                    the client message. Buzzwords downgrade to{" "}
                    <span className="text-amber-500 font-medium">Unclear</span>;
                    unsettled points read &ldquo;To be confirmed&rdquo;.
                  </p>
                </div>
                <Link href="/workflow">
                  <Button variant="outline" size="sm" className="rounded-full">
                    Test Live Pipeline
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>

              <LandingInteractivePreview />
            </div>

            {/* 02 & 03 Side-by-Side Split Glass Cards */}
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-3xl border border-slate-200/90 bg-white/85 p-7 backdrop-blur-xl dark:border-white/10 dark:bg-[#0b0d17]/85 flex flex-col justify-between space-y-6">
                <div className="space-y-2.5">
                  <span className="font-mono text-xs font-semibold tracking-[0.2em] text-indigo-500 dark:text-indigo-400">
                    02 / LIVE CLIENT PORTAL
                  </span>
                  <h3 className="text-2xl font-semibold text-slate-900 dark:text-white">
                    Zero-account clarification in 6 languages
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Clients open an expiring SHA-256 link, tap one of{" "}
                    <strong>Three Possible Readings</strong>, and sync live via
                    Supabase Broadcast before two-sided lock.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 text-xs space-y-2.5 dark:border-white/10 dark:bg-[#06070c]">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                      <Globe className="h-3.5 w-3.5 text-cyan-400" />
                      /c/[code] &bull; EN / ES / FR / DE / HI / PT
                    </span>
                    <Badge variant="possible">Possible reading, not a fact</Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-white/10 dark:bg-white/[0.04]">
                      Minimalist &amp; Clean
                    </div>
                    <div className="rounded-lg border border-indigo-500/60 bg-indigo-500/10 p-2 font-medium text-indigo-700 dark:text-indigo-200">
                      Motion Showcase
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-white/10 dark:bg-white/[0.04]">
                      Corporate Pro
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200/90 bg-white/85 p-7 backdrop-blur-xl dark:border-white/10 dark:bg-[#0b0d17]/85 flex flex-col justify-between space-y-6">
                <div className="space-y-2.5">
                  <span className="font-mono text-xs font-semibold tracking-[0.2em] text-fuchsia-500 dark:text-fuchsia-400">
                    03 / SCOPE SHIELD &amp; DELIVERY
                  </span>
                  <h3 className="text-2xl font-semibold text-slate-900 dark:text-white">
                    Catch scope creep &amp; verify milestones
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Semantic <code className="text-xs">pgvector</code> matching
                    checks post-sign-off messages against the locked version and
                    verifies milestone delivery notes before approval.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 text-xs space-y-2 dark:border-white/10 dark:bg-[#06070c]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      &ldquo;Add native iOS app&rdquo;
                    </span>
                    <Badge variant="missing">Not in the confirmed brief</Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      &ldquo;Stripe card billing&rdquo;
                    </span>
                    <Badge variant="confirmed">Semantic match &bull; In scope</Badge>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Compact 6-Card Capability Grid (Short Presentation) */}
          <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  icon: Cpu,
                  title: "6-Stage AI + Rules",
                  desc: "Groq → Gemini → TypeScript rules, gated by The Skeptic.",
                },
                {
                  icon: FileSearch,
                  title: "Proof Trail",
                  desc: "Every brief line links to QUOTE, CLIENT, USER, or offset.",
                },
                {
                  icon: MessageSquare,
                  title: "Multi-Turn Threads",
                  desc: "Attributes speakers & catches contradictions across chats.",
                },
                {
                  icon: Radio,
                  title: "Realtime + Polling",
                  desc: "Supabase Broadcast sync with automatic 5s polling fallback.",
                },
                {
                  icon: Layers,
                  title: "Milestones & Delivery",
                  desc: "Scope-linked milestones with pre-approval coverage checks.",
                },
                {
                  icon: GitCompare,
                  title: "Audit & Exports",
                  desc: "Immutable snapshots, diffs, Markdown & paginated PDF.",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 backdrop-blur-md dark:border-white/10 dark:bg-white/[0.03]"
                  >
                    <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                      <Icon className="h-4 w-4 text-indigo-400" />
                      {item.title}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Compact Security Strip */}
            <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/80 px-6 py-4 text-xs text-slate-600 backdrop-blur-md dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-400 sm:flex-row">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>
                  Emails &amp; phones redacted pre-LLM &bull; Untrusted-data
                  fences &bull; Scope agreement log, not legal advice.
                </span>
              </div>
              <Link
                href="/security"
                className="font-semibold text-indigo-500 hover:underline dark:text-cyan-400 shrink-0"
              >
                Security &amp; Disclosures &rarr;
              </Link>
            </div>
          </section>
        </main>

        <footer className="border-t border-slate-200/80 py-7 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-6">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              BriefReady &mdash; Evidence-First Project Scoping
            </span>
            <div className="flex flex-wrap items-center gap-5">
              <Link href="/features" className="hover:text-white transition">
                Features
              </Link>
              <Link href="/workflow" className="hover:text-white transition">
                Workflow
              </Link>
              <Link href="/security" className="hover:text-white transition">
                Security
              </Link>
              <Link href="/login" className="hover:text-white transition">
                Developer Login
              </Link>
              <Link href="/api/health" className="hover:text-white transition">
                System Health
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
