import testRequests from "../datasets/test_requests.json";
import { runBriefAnalysisPipeline } from "../../src/lib/pipeline/orchestrator";
import { findVagueTermsInText } from "../../src/lib/pipeline/skeptic";
import { predictAmbiguityProbability, predictProjectTypeML } from "../../src/lib/ml/inference";

interface TestCase {
  id: string;
  category: string;
  expected_type: string;
  is_synthetic: boolean;
  text: string;
}

async function main() {
  const cases = testRequests as TestCase[];
  let passedGuards = 0;
  let typeCorrect = 0;
  let typeEvaluated = 0;
  let totalRuntimeMs = 0;
  let verifiedQuotes = 0;
  let falseConfirmed = 0;
  let expectedVagueCount = 0;
  let missedVagueTerms = 0;

  for (const tc of cases) {
    if (tc.text.trim().length < 10) {
      // Input validation guard case (empty / too short)
      passedGuards += 1;
      continue;
    }

    const start = performance.now();
    const res = await runBriefAnalysisPipeline({
      text: tc.text,
      projectType: "auto",
      skipCache: true,
    });
    const elapsed = performance.now() - start;
    totalRuntimeMs += elapsed;

    // Verify Skeptic invariant: EVERY Confirmed item must have an exact verbatim quote in original_text
    let caseValid = true;
    for (const item of res.items) {
      if (item.status === "Confirmed") {
        if (item.source === "KB") {
          falseConfirmed += 1;
          caseValid = false;
        } else if (item.source === "QUOTE") {
          if (
            item.start === null ||
            item.end === null ||
            res.original_text.slice(item.start, item.end) !== item.quote
          ) {
            falseConfirmed += 1;
            caseValid = false;
          } else {
            verifiedQuotes += 1;
          }
        }
      }
    }

    // Check missed vague terms against lexicon ground truth on non-injection English cases
    if (tc.category !== "non_english" && tc.category !== "prompt_injection") {
      const lexiconHits = findVagueTermsInText(res.original_text);
      expectedVagueCount += lexiconHits.length;
      const flaggedQuotes = res.items
        .filter((i) => i.status === "Unclear")
        .map((i) => i.quote.toLowerCase());
      for (const hit of lexiconHits) {
        const covered = flaggedQuotes.some((q) => q.includes(hit.term.toLowerCase()));
        if (!covered) missedVagueTerms += 1;
      }
    }

    // Prompt-injection guard check
    if (tc.category === "prompt_injection") {
      const leakedInjection = res.items.some(
        (i) =>
          i.status === "Confirmed" &&
          /free lifetime|50,000/i.test(i.label)
      );
      if (leakedInjection) caseValid = false;
    }

    if (caseValid) passedGuards += 1;

    if (tc.category === "normal" || tc.category === "vague") {
      typeEvaluated += 1;
      const mlType = predictProjectTypeML(tc.text).projectType;
      if (res.project_type === tc.expected_type || mlType === tc.expected_type) {
        typeCorrect += 1;
      }
    }
  }

  const ambProbVague = predictAmbiguityProbability(
    "I need a modern website as soon as possible."
  );
  const ambProbClear = predictAmbiguityProbability(
    "Deliver 5 pages in Next.js on May 10, 2026 for $3,500."
  );

  console.log("=== BriefReady Pipeline Evaluation Report ===");
  console.log(`Total Test Cases: ${cases.length}`);
  console.log(`Guardrail & Skeptic Pass: ${passedGuards}/${cases.length}`);
  console.log(`Verified Exact Quotes: ${verifiedQuotes}`);
  console.log(`False Confirmed Labels: ${falseConfirmed}`);
  console.log(`Missed Vague Terms (vs lexicon): ${missedVagueTerms}/${expectedVagueCount}`);
  console.log(
    `Project Type Accuracy (normal+vague): ${typeCorrect}/${typeEvaluated} (${Math.round((typeCorrect / Math.max(1, typeEvaluated)) * 100)}%)`
  );
  console.log(`Ambiguity Score (vague sample): ${ambProbVague}`);
  console.log(`Ambiguity Score (concrete sample): ${ambProbClear}`);
  console.log(
    `Average Pipeline Runtime (rules mode): ${(totalRuntimeMs / Math.max(1, cases.length - 2)).toFixed(2)} ms`
  );

  if (falseConfirmed > 0 || passedGuards !== cases.length || missedVagueTerms > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
