import {
  computeSemanticMatchScore,
  extractNormalizedTokens,
} from "@/lib/ml/semantic";
import type { BriefItem } from "@/lib/schemas/brief";

export interface DeliveryRequirementCheck {
  item_id?: string;
  label: string;
  status: "verified" | "needs_manual_check" | "missing";
  similarity: number;
  evidence: string;
}

export interface StagingProbeResult {
  url: string;
  reachable: boolean;
  status_code?: number;
  title?: string;
  extracted_text: string;
  error?: string;
}

export interface DeliveryVerificationResult {
  milestone_title: string;
  coverage_score: number;
  readiness: "ready_for_client_approval" | "review_recommended" | "gaps_detected";
  verified_count: number;
  manual_check_count: number;
  missing_count: number;
  staging?: StagingProbeResult;
  checks: DeliveryRequirementCheck[];
  summary_line: string;
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host === "::1" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    return true;
  }

  // IPv4 private / loopback / link-local / CGNAT checks
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * SSRF-safe public HTTPS staging URL probe.
 * Rejects loopback, private LAN, metadata, and credentialed URLs.
 */
export async function probePublicStagingUrl(
  rawUrl: string
): Promise<StagingProbeResult | undefined> {
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      url: trimmed,
      reachable: false,
      extracted_text: "",
      error: "Invalid staging URL format.",
    };
  }

  if (parsed.protocol !== "https:") {
    return {
      url: trimmed,
      reachable: false,
      extracted_text: "",
      error: "Only public HTTPS staging URLs are permitted.",
    };
  }

  if (parsed.username || parsed.password || isPrivateOrLocalHostname(parsed.hostname)) {
    return {
      url: trimmed,
      reachable: false,
      extracted_text: "",
      error: "Private, loopback, or credentialed URLs are blocked for security.",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(parsed.toString(), {
      method: "GET",
      redirect: "manual",
      headers: {
        "User-Agent": "BriefReady-DeliveryVerifier/1.0",
        Accept: "text/html,application/json,text/plain",
      },
      signal: controller.signal,
    });

    const contentType = res.headers.get("content-type") || "";
    let bodyText = "";
    let title = "";

    if (contentType.includes("text/") || contentType.includes("json")) {
      const raw = (await res.text()).slice(0, 65536);
      const titleMatch = raw.match(/<title[^>]*>([^<]{1,200})<\/title>/i);
      title = titleMatch ? titleMatch[1].trim() : "";
      bodyText = raw
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 8000);
    }

    return {
      url: parsed.toString(),
      reachable: res.status >= 200 && res.status < 400,
      status_code: res.status,
      title,
      extracted_text: [title, bodyText].filter(Boolean).join(" "),
    };
  } catch (err) {
    return {
      url: parsed.toString(),
      reachable: false,
      extracted_text: "",
      error: err instanceof Error ? err.message : "Could not reach staging URL.",
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Automated Pre-Approval Delivery Check (Improvement 3B):
 * Evaluates milestone delivery notes + optional public staging output against
 * locked/confirmed brief requirements using semantic concept vectors + token overlap.
 */
export function verifyMilestoneDelivery(params: {
  milestoneTitle: string;
  requirements: Array<BriefItem & { id?: string }>;
  deliveryNotes: string;
  staging?: StagingProbeResult;
}): DeliveryVerificationResult {
  const { milestoneTitle, requirements, deliveryNotes, staging } = params;

  const evidenceCorpus = [
    deliveryNotes,
    staging?.title || "",
    staging?.extracted_text || "",
  ]
    .filter(Boolean)
    .join(" \n ");

  const evidenceSentences = evidenceCorpus
    .split(/[\n.!?;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);

  const checks: DeliveryRequirementCheck[] = requirements.map((req) => {
    const reqText = `${req.label} ${req.quote}`.trim();
    const reqTokens = new Set(extractNormalizedTokens(reqText));

    let bestScore = computeSemanticMatchScore(reqText, evidenceCorpus);
    let bestSentence = deliveryNotes.slice(0, 140);

    for (const sent of evidenceSentences) {
      const sentTokens = new Set(extractNormalizedTokens(sent));
      let shared = 0;
      for (const t of reqTokens) {
        if (sentTokens.has(t)) shared += 1;
      }
      const tokenRatio =
        reqTokens.size > 0 ? shared / Math.max(1, Math.min(reqTokens.size, sentTokens.size)) : 0;
      const sem = Math.max(tokenRatio, computeSemanticMatchScore(reqText, sent));
      if (sem > bestScore) {
        bestScore = sem;
        bestSentence = sent;
      }
    }

    const rounded = Number(bestScore.toFixed(2));
    if (bestScore >= 0.52) {
      return {
        item_id: req.id,
        label: req.label,
        status: "verified",
        similarity: rounded,
        evidence: `Matched delivery evidence (${Math.round(bestScore * 100)}%): "${bestSentence.slice(0, 120)}"`,
      };
    }
    if (bestScore >= 0.34) {
      return {
        item_id: req.id,
        label: req.label,
        status: "needs_manual_check",
        similarity: rounded,
        evidence: `Partial match (${Math.round(bestScore * 100)}%) — confirm manually before client sign-off.`,
      };
    }
    return {
      item_id: req.id,
      label: req.label,
      status: "missing",
      similarity: rounded,
      evidence: "Not mentioned in delivery notes or staging page.",
    };
  });

  const verifiedCount = checks.filter((c) => c.status === "verified").length;
  const manualCount = checks.filter((c) => c.status === "needs_manual_check").length;
  const missingCount = checks.filter((c) => c.status === "missing").length;

  const coverageScore =
    checks.length > 0
      ? Math.round(((verifiedCount + manualCount * 0.5) / checks.length) * 100)
      : staging?.reachable
        ? 100
        : 50;

  const readiness: DeliveryVerificationResult["readiness"] =
    missingCount === 0 && manualCount === 0 && (staging ? staging.reachable : true)
      ? "ready_for_client_approval"
      : missingCount > 0 || (staging && !staging.reachable)
        ? "gaps_detected"
        : "review_recommended";

  const stagingSuffix = staging
    ? staging.reachable
      ? ` | Staging ${staging.status_code} OK`
      : ` | Staging unreachable (${staging.error || staging.status_code})`
    : "";

  const summaryLine = `Delivery Check (${coverageScore}% coverage): ${verifiedCount}/${checks.length} verified, ${manualCount} manual check, ${missingCount} missing${stagingSuffix}`;

  return {
    milestone_title: milestoneTitle,
    coverage_score: coverageScore,
    readiness,
    verified_count: verifiedCount,
    manual_check_count: manualCount,
    missing_count: missingCount,
    staging,
    checks,
    summary_line: summaryLine,
  };
}
