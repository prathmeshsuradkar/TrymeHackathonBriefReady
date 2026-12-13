import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileCheck2,
  FileSearch,
  GitCompare,
  Layers,
  Lock,
  MessageSquare,
  Radio,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { AppNavbar } from "@/components/layout/Navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LandingInteractivePreview } from "@/components/landing/LandingInteractivePreview";
import { getAuthenticatedDeveloper } from "@/lib/auth/session";

export default async function LandingPage() {
  const user = await getAuthenticatedDeveloper();

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)]">
      <AppNavbar userEmail={user?.email} />

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto max-w-7xl px-4 pt-12 pb-16 sm:px-6 lg:pt-18">
          <div className="mx-auto max-w-3xl text-center">
            <Badge variant="indigo" className="mb-4 px-3 py-1">
              <Sparkles className="h-3.5 w-3.5" />
              Evidence-First Scoping — Zero Assumed Requirements
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-5xl lg:text-6xl">
              Turn Unclear Requests Into Clear Project Briefs.
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-slate-600 dark:text-slate-300">
              Vague client messages like &ldquo;make it modern, simple, and ready
              ASAP&rdquo; cause silent scope creep and missed deadlines. BriefReady
              separates verified facts (<strong>Confirmed</strong>) from vague
              wording (<strong>Unclear</strong>) and unsettled decisions (
              <strong>Missing</strong>), then lets clients clarify open questions
              live without an account.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link href={user ? "/briefs/new" : "/signup"}>
                <Button size="lg">
                  Create a Brief
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a href="#interactive-example">
                <Button variant="outline" size="lg">
                  Try an Example
                </Button>
              </a>
            </div>
          </div>

          {/* Interactive Sample Preview */}
          <div className="mt-14">
            <LandingInteractivePreview />
          </div>
        </section>

        {/* Sequential AI Agent Workflow & The Skeptic */}
        <section
          id="how-it-works"
          className="border-y border-slate-200/80 bg-slate-50/80 py-16 dark:border-slate-800 dark:bg-[#0F172A]/60"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-10">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                Deterministic 6-Stage AI Agent Workflow
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Every stage obeys one non-negotiable rule: never present an
                assumption or model guess as a verified client fact. Unresolved
                fields always read &ldquo;To be confirmed&rdquo;.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              <Card>
                <CardHeader>
                  <span className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
                    <Cpu className="h-5 w-5" />
                  </span>
                  <CardTitle>1. Redact, Extract &amp; Detect Gaps</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-slate-600 dark:text-slate-400">
                  Emails and phone numbers are redacted before any LLM call. The
                  Extractor (Groq primary → Gemini failover → TypeScript rules)
                  pulls verbatim phrases while Ambiguity and Checklist Gap
                  detectors flag buzzwords and unsettled decisions.
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <span className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400">
                    <FileCheck2 className="h-5 w-5" />
                  </span>
                  <CardTitle>2. The Skeptic Verification Gate</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-slate-600 dark:text-slate-400">
                  The Skeptic is pure TypeScript code with zero LLM calls. It
                  verifies exact verbatim quotes at exact character offsets,
                  rejects fabricated quotes, downgrades unquantified vague claims
                  to <strong>Unclear</strong>, and blocks checklist guesses from
                  becoming <strong>Confirmed</strong>.
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <span className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-400">
                    <MessageSquare className="h-5 w-5" />
                  </span>
                  <CardTitle>3. Live Client Clarification &amp; Lock</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-slate-600 dark:text-slate-400">
                  Share an expiring token link. Clients answer ranked questions
                  using one-tap choices or Three Possible Readings—updating both
                  screens live via Supabase Broadcast (with 5-second polling
                  fallback)—before two-sided approval locks an immutable version.
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* Named Capabilities & Delivery Protection */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <FileSearch className="h-5 w-5 text-indigo-600 dark:text-indigo-400 mb-1" />
                <CardTitle>Proof Trail &amp; Provenance Report</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-slate-600 dark:text-slate-300">
                Click any line in the generated brief to inspect its exact
                source tag (<code>QUOTE</code>, <code>CLIENT</code>,{" "}
                <code>USER</code>, or <code>UNRESOLVED</code>), verbatim quote,
                character offset, version, and UTC timestamp.
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CheckCircle2 className="h-5 w-5 text-violet-600 dark:text-violet-400 mb-1" />
                <CardTitle>Three Possible Readings</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-slate-600 dark:text-slate-300">
                Every vague term offers three concrete interpretations labelled{" "}
                <em>&ldquo;Possible reading, not a fact&rdquo;</em> plus an
                &ldquo;Other&rdquo; custom box. Suggestions never enter the
                confirmed brief until the client explicitly selects one.
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <Radio className="h-5 w-5 text-emerald-600 dark:text-emerald-400 mb-1" />
                <CardTitle>Live Client Collaboration</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-slate-600 dark:text-slate-300">
                Clients open hashed, expiring, revocable links with zero signup
                required. Server routes enforce limited client permissions,
                optimistic concurrency checks, and contradiction detection.
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <GitCompare className="h-5 w-5 text-indigo-600 dark:text-indigo-400 mb-1" />
                <CardTitle>Scope Shield</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-slate-600 dark:text-slate-300">
                Paste post-approval messages into Scope Shield to compare
                strictly against the locked signed version. Additions are
                flagged <em>&ldquo;Not in the confirmed brief&rdquo;</em> with a
                neutral change-request note requiring developer confirmation.
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <Layers className="h-5 w-5 text-amber-600 dark:text-amber-400 mb-1" />
                <CardTitle>Milestone Management</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-slate-600 dark:text-slate-300">
                Create delivery milestones linked strictly to{" "}
                <strong>Confirmed</strong> requirements, post progress
                updates, track due dates, and let clients approve completed
                milestones in the live portal.
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <Lock className="h-5 w-5 text-red-600 dark:text-red-400 mb-1" />
                <CardTitle>Immutable Versions &amp; Audit Log</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-slate-600 dark:text-slate-300">
                Two-sided sign-off creates a locked version snapshot protected
                by database triggers. All agent runs, edits, replies, and
                approvals append to an immutable audit timeline, exportable to
                Markdown and PDF.
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Security & Privacy */}
        <section className="border-t border-slate-200/80 bg-slate-50/60 py-14 dark:border-slate-800 dark:bg-[#0F172A]/60">
          <div className="mx-auto max-w-5xl px-4 text-center sm:px-6">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center justify-center gap-2">
              <ShieldAlert className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              Privacy, Security &amp; Honest Disclosures
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
              Emails and phone numbers are redacted before every external AI
              model call. Client text is wrapped inside untrusted-data fences to
              block prompt injection. BriefReady approval logs document mutual
              scope agreement and do not constitute legal contracts.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>
            BriefReady — Evidence-Based Project Scoping &amp; Collaboration
          </span>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:underline">
              Developer Login
            </Link>
            <Link href="/signup" className="hover:underline">
              Create Account
            </Link>
            <a href="/api/health" className="hover:underline">
              System Health
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
