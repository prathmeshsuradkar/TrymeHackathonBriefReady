import { AppNavbar } from "@/components/layout/Navbar";
import { StarfieldBackground } from "@/components/landing/StarfieldBackground";
import { WorkflowSandboxClient } from "@/components/workflow/WorkflowSandboxClient";
import { getAuthenticatedDeveloper } from "@/lib/auth/session";

const STAGES = [
  { step: "01", name: "PII Redact", desc: "Masks emails & phones before external calls." },
  { step: "02", name: "Extract", desc: "Groq → Gemini → TypeScript rules + chrono-node." },
  { step: "03", name: "Ambiguity", desc: "30-term lexicon + TF-IDF LogisticRegression." },
  { step: "04", name: "Gap Check", desc: "Matches against 5 vertical JSON checklists." },
  { step: "05", name: "The Skeptic", desc: "Pure TS gate verifying exact verbatim offsets." },
  { step: "06", name: "Brief Writer", desc: "Templates only; unresolved = 'To be confirmed'." },
];

export default async function WorkflowPage() {
  const user = await getAuthenticatedDeveloper();

  return (
    <div className="relative min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      <StarfieldBackground />
      <div className="relative z-10 flex min-h-screen flex-col">
        <AppNavbar userEmail={user?.email} />

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-14 sm:px-6 space-y-10">
          <div className="mx-auto max-w-2xl text-center space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-cyan-500">
              DETERMINISTIC PIPELINE
            </p>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-5xl">
              6 stages.{" "}
              <span className="font-editorial italic font-normal bg-gradient-to-r from-cyan-400 via-indigo-400 to-fuchsia-400 bg-clip-text text-transparent">
                Zero
              </span>{" "}
              guesses.
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Test the live pipeline below against single prompts, multi-turn
              threads, or prompt-injection attempts.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            {STAGES.map((s) => (
              <div
                key={s.step}
                className="rounded-2xl border border-slate-200/90 bg-white/85 p-4 backdrop-blur-xl dark:border-white/10 dark:bg-[#0b0d17]/85 space-y-1"
              >
                <span className="font-mono text-[11px] font-semibold text-cyan-500">
                  STAGE {s.step}
                </span>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  {s.name}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {s.desc}
                </p>
              </div>
            ))}
          </div>

          <WorkflowSandboxClient />
        </main>
      </div>
    </div>
  );
}
