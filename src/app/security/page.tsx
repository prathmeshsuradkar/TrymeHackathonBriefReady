import Link from "next/link";
import {
  Database,
  FileWarning,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { AppNavbar } from "@/components/layout/Navbar";
import { StarfieldBackground } from "@/components/landing/StarfieldBackground";
import { JudgeDemoButton } from "@/components/auth/JudgeDemoButton";
import { Button } from "@/components/ui/button";
import { getAuthenticatedDeveloper } from "@/lib/auth/session";

const CONTROLS = [
  {
    icon: ShieldAlert,
    title: "PII Redaction & Untrusted-Data Fences",
    body: "Emails and phone numbers are redacted before any external LLM request. Client text is wrapped inside <UNTRUSTED_CLIENT_TEXT> boundaries and validated with Zod.",
  },
  {
    icon: KeyRound,
    title: "192-Bit Hashed Client Share Tokens",
    body: "Client review links (/c/[code]) use CSPRNG tokens stored only as SHA-256 hashes with expiry, instant revocation, and server-side limited-rights DTOs.",
  },
  {
    icon: Database,
    title: "Supabase Row-Level Security & Concurrency",
    body: "All 13+ Postgres tables enforce RLS policies, role grants, atomic rate-limiting RPCs, and version-checked optimistic writes (HTTP 409 on stale updates).",
  },
  {
    icon: Lock,
    title: "SSRF-Guarded Staging Checks",
    body: "Pre-approval delivery probes allow only public HTTPS URLs and block localhost, private IPv4 ranges, link-local metadata endpoints, and embedded credentials.",
  },
  {
    icon: ShieldCheck,
    title: "ML Safety Boundary",
    body: "Offline scikit-learn TF-IDF and Ridge models run locally in TypeScript as advisory signals only—never creating Confirmed facts without Skeptic or client proof.",
  },
  {
    icon: FileWarning,
    title: "Agreement Log Disclosure",
    body: "Two-sided approvals record timestamped, version-locked scope alignment for project clarity and do not constitute legal advice or binding contracts.",
  },
];

export default async function SecurityPage() {
  const user = await getAuthenticatedDeveloper();

  return (
    <div className="relative min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      <StarfieldBackground />
      <div className="relative z-10 flex min-h-screen flex-col">
        <AppNavbar userEmail={user?.email} />

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-14 sm:px-6 space-y-10">
          <div className="mx-auto max-w-2xl text-center space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-emerald-400">
              PRIVACY &amp; ARCHITECTURE
            </p>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-5xl">
              Security &amp; honest{" "}
              <span className="font-editorial italic font-normal bg-gradient-to-r from-cyan-400 via-indigo-400 to-fuchsia-400 bg-clip-text text-transparent">
                disclosures
              </span>
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Built with minimal trust assumptions across AI extraction, client
              collaboration, and Postgres persistence.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {CONTROLS.map((c) => {
              const Icon = c.icon;
              return (
                <div
                  key={c.title}
                  className="rounded-3xl border border-slate-200/90 bg-white/85 p-6 backdrop-blur-xl dark:border-white/10 dark:bg-[#0b0d17]/85 space-y-2"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Icon className="h-4 w-4 text-cyan-400" />
                    {c.title}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {c.body}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <JudgeDemoButton label="Launch Judge Demo" variant="glow" />
            <Link href="/api/health">
              <Button variant="outline" className="rounded-full">
                Inspect /api/health
              </Button>
            </Link>
          </div>
        </main>
      </div>
    </div>
  );
}
