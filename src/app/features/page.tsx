import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileSearch,
  GitCompare,
  Globe,
  Layers,
  MessageSquare,
  Radio,
  ShieldCheck,
} from "lucide-react";
import { AppNavbar } from "@/components/layout/Navbar";
import { StarfieldBackground } from "@/components/landing/StarfieldBackground";
import { JudgeDemoButton } from "@/components/auth/JudgeDemoButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getAuthenticatedDeveloper } from "@/lib/auth/session";

const FEATURE_BLOCKS = [
  {
    code: "01",
    icon: ShieldCheck,
    title: "The Skeptic Verification Gate",
    tag: "Zero LLM Calls",
    summary:
      "Every extracted requirement is verified verbatim at exact character offsets. Fabricated quotes are rejected and vague claims downgrade to Unclear.",
  },
  {
    code: "02",
    icon: FileSearch,
    title: "Proof Trail & Provenance",
    tag: "QUOTE / CLIENT / USER",
    summary:
      "Click any brief line to inspect its source tag, verbatim quote or client reply, character offset, version, and UTC timestamp.",
  },
  {
    code: "03",
    icon: Globe,
    title: "6-Language Client Portal",
    tag: "Zero Signup",
    summary:
      "Expiring 192-bit share links let clients answer via Three Possible Readings or one-tap options in English, Spanish, French, German, Hindi, or Portuguese.",
  },
  {
    code: "04",
    icon: GitCompare,
    title: "Semantic pgvector Scope Shield",
    tag: "Post-Sign-Off",
    summary:
      "Compares new client asks against the locked signed version using 256-dim concept vectors + pgvector, catching paraphrased matches and flagging additions.",
  },
  {
    code: "05",
    icon: MessageSquare,
    title: "Multi-Turn Thread Attribution",
    tag: "Chat & Email",
    summary:
      "Ingests Slack, WhatsApp, or email threads, separates client vs developer turns, and flags cross-turn contradictions with exact offsets.",
  },
  {
    code: "06",
    icon: ClipboardCheck,
    title: "Pre-Approval Delivery Check",
    tag: "Milestones",
    summary:
      "Checks milestone delivery notes and optional HTTPS staging pages against linked Confirmed items before requesting client approval.",
  },
  {
    code: "07",
    icon: Radio,
    title: "Realtime Broadcast + Polling",
    tag: "Live Sync",
    summary:
      "Supabase Broadcast syncs updates between developer and client screens with automatic 5-second polling fallback and optimistic concurrency.",
  },
  {
    code: "08",
    icon: Layers,
    title: "Immutable Versions & Exports",
    tag: "MD & PDF",
    summary:
      "Two-sided sign-off locks an immutable version snapshot with side-by-side diffs, append-only audit log, and paginated PDF/Provenance exports.",
  },
];

export default async function FeaturesPage() {
  const user = await getAuthenticatedDeveloper();

  return (
    <div className="relative min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      <StarfieldBackground />
      <div className="relative z-10 flex min-h-screen flex-col">
        <AppNavbar userEmail={user?.email} />

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-14 sm:px-6 space-y-12">
          <div className="mx-auto max-w-2xl text-center space-y-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-cyan-500">
              CAPABILITIES
            </p>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-5xl">
              Built for{" "}
              <span className="font-editorial italic font-normal bg-gradient-to-r from-cyan-400 via-indigo-400 to-fuchsia-400 bg-clip-text text-transparent">
                verifiable
              </span>{" "}
              project delivery
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 sm:text-base">
              Every module in BriefReady enforces one rule: never present an
              assumption as a confirmed requirement.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {user ? (
                <Link href="/dashboard">
                  <Button className="rounded-full">
                    Open Dashboard
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              ) : (
                <JudgeDemoButton label="Launch Judge Demo" variant="glow" />
              )}
              <Link href="/workflow">
                <Button variant="outline" className="rounded-full">
                  Try Live Pipeline
                </Button>
              </Link>
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {FEATURE_BLOCKS.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.code}
                  className="rounded-3xl border border-slate-200/90 bg-white/85 p-6 backdrop-blur-xl dark:border-white/10 dark:bg-[#0b0d17]/85 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 font-mono text-xs text-cyan-600 dark:text-cyan-400">
                      <Icon className="h-4 w-4" />
                      {feat.code}
                    </span>
                    <Badge variant="indigo">{feat.tag}</Badge>
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {feat.title}
                  </h2>
                  <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {feat.summary}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="rounded-3xl border border-indigo-500/30 bg-indigo-500/10 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
              <p className="text-sm text-slate-800 dark:text-slate-200">
                Want to test every feature live on real Supabase cloud data?
              </p>
            </div>
            <JudgeDemoButton label="Open Pre-Seeded Demo" variant="glow" />
          </div>
        </main>
      </div>
    </div>
  );
}
