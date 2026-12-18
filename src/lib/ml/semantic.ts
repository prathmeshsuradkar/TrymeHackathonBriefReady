/**
 * Semantic Vector & Synonym Engine (Improvement 1 — pgvector + Zero-Dependency TS Fallback)
 *
 * Produces normalized 256-dimensional embeddings combining:
 * 1. Curated domain concept dimensions (payments, forms, catalogue, mobile, hosting, SEO, auth, etc.)
 * 2. Stemmed unigram & character trigram hashed projections (dims 48..255)
 *
 * Supports optional Supabase pgvector persistence/RPC and optional Gemini embeddings
 * (`gemini-embedding-001`, 256-dim) with deterministic local fallback so unit tests,
 * offline dev, and serverless routes never fail.
 */

export const EMBEDDING_DIM = 256;

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "need",
  "want",
  "also",
  "please",
  "make",
  "sure",
  "can",
  "you",
  "add",
  "our",
  "your",
  "will",
  "from",
  "into",
  "have",
  "has",
  "are",
  "was",
  "were",
  "been",
  "should",
  "would",
  "could",
  "about",
  "site",
  "project",
  "work",
]);

/**
 * Curated semantic concept clusters mapped to dedicated embedding dimensions (0..31).
 * Enables reliable paraphrase recognition (e.g. "Stripe" <-> "payment gateway",
 * "enquiry form" <-> "contact lead capture", "product catalogue" <-> "menu showcase").
 */
const CONCEPT_CLUSTERS: Array<{ id: string; terms: string[] }> = [
  {
    id: "payments",
    terms: [
      "stripe",
      "paypal",
      "razorpay",
      "payment",
      "payments",
      "gateway",
      "checkout",
      "billing",
      "invoice",
      "card",
      "credit",
      "ecommerce",
      "subscription",
    ],
  },
  {
    id: "forms_leads",
    terms: [
      "form",
      "enquiry",
      "inquiry",
      "contact",
      "lead",
      "submission",
      "hubspot",
      "crm",
      "quote",
      "booking",
      "appointment",
      "reservation",
    ],
  },
  {
    id: "catalogue_content",
    terms: [
      "catalogue",
      "catalog",
      "product",
      "products",
      "menu",
      "showcase",
      "gallery",
      "portfolio",
      "listing",
      "inventory",
      "items",
    ],
  },
  {
    id: "pages_website",
    terms: [
      "page",
      "pages",
      "website",
      "webpage",
      "landing",
      "homepage",
      "navigation",
      "sitemap",
      "multipage",
    ],
  },
  {
    id: "mobile_responsive",
    terms: [
      "mobile",
      "responsive",
      "smartphone",
      "tablet",
      "ios",
      "android",
      "iphone",
      "flutter",
      "react native",
      "app store",
      "play store",
    ],
  },
  {
    id: "auth_accounts",
    terms: [
      "auth",
      "authentication",
      "login",
      "signup",
      "sign-in",
      "account",
      "accounts",
      "sso",
      "oauth",
      "password",
      "role",
      "permissions",
    ],
  },
  {
    id: "hosting_deploy",
    terms: [
      "hosting",
      "host",
      "deploy",
      "deployment",
      "vercel",
      "netlify",
      "aws",
      "server",
      "domain",
      "dns",
      "ssl",
      "cloud",
    ],
  },
  {
    id: "cms_admin",
    terms: [
      "cms",
      "admin",
      "dashboard",
      "wordpress",
      "sanity",
      "contentful",
      "webflow",
      "shopify",
      "manage",
      "editable",
      "backoffice",
    ],
  },
  {
    id: "analytics_seo",
    terms: [
      "seo",
      "search",
      "analytics",
      "tracking",
      "ga4",
      "google analytics",
      "sitemap",
      "metadata",
      "ranking",
      "indexing",
    ],
  },
  {
    id: "email_marketing",
    terms: [
      "mailchimp",
      "newsletter",
      "email",
      "mailing",
      "campaign",
      "notifications",
      "smtp",
      "alerts",
    ],
  },
  {
    id: "timeline_deadline",
    terms: [
      "deadline",
      "launch",
      "release",
      "delivery",
      "deliver",
      "timeline",
      "schedule",
      "due",
      "target",
      "friday",
      "monday",
      "week",
      "weeks",
      "month",
      "date",
    ],
  },
  {
    id: "budget_pricing",
    terms: [
      "budget",
      "cost",
      "price",
      "pricing",
      "fee",
      "quote",
      "usd",
      "eur",
      "inr",
      "cap",
      "spend",
    ],
  },
  {
    id: "revisions_feedback",
    terms: [
      "revision",
      "revisions",
      "iteration",
      "iterations",
      "feedback",
      "round",
      "rounds",
      "tweak",
      "edit",
    ],
  },
  {
    id: "design_branding",
    terms: [
      "logo",
      "brand",
      "branding",
      "palette",
      "color",
      "colour",
      "typography",
      "font",
      "vector",
      "svg",
      "eps",
      "monogram",
      "wordmark",
    ],
  },
  {
    id: "video_media",
    terms: [
      "video",
      "footage",
      "voiceover",
      "narration",
      "captions",
      "subtitles",
      "aspect",
      "16:9",
      "9:16",
      "4k",
      "1080p",
      "animation",
      "motion",
    ],
  },
  {
    id: "copy_assets",
    terms: [
      "copy",
      "copywriting",
      "text",
      "photos",
      "photography",
      "images",
      "assets",
      "media",
      "provide",
      "supply",
    ],
  },
  {
    id: "offline_sync",
    terms: [
      "offline",
      "sync",
      "cache",
      "local",
      "storage",
      "database",
      "persistence",
    ],
  },
  {
    id: "push_realtime",
    terms: [
      "push",
      "notification",
      "realtime",
      "live",
      "websocket",
      "broadcast",
      "instant",
    ],
  },
];

function simpleStem(word: string): string {
  if (word.length <= 3) return word;
  return word
    .replace(/ies$/, "y")
    .replace(/ing$/, "")
    .replace(/ed$/, "")
    .replace(/ment$/, "")
    .replace(/tion$/, "t")
    .replace(/s$/, "");
}

function fnv1aHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function extractNormalizedTokens(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/catalogue/g, "catalog")
    .replace(/enquiry/g, "inquiry")
    .replace(/colour/g, "color")
    .replace(/[^a-z0-9\s:-]/g, " ");
  return cleaned
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export function normalizeVector(vec: number[]): number[] {
  let sq = 0;
  for (let i = 0; i < vec.length; i++) {
    sq += vec[i] * vec[i];
  }
  if (sq === 0) return vec;
  const norm = Math.sqrt(sq);
  return vec.map((v) => Number((v / norm).toFixed(6)));
}

/**
 * Deterministic 256-dim semantic vector combining concept clusters (dims 0..31)
 * and hashed stemmed unigram + trigram projections (dims 32..255).
 */
export function computeConceptEmbedding(text: string): number[] {
  const vec = new Array<number>(EMBEDDING_DIM).fill(0);
  const lower = text.toLowerCase();
  const tokens = extractNormalizedTokens(text);

  // 1. Concept cluster activation (weighted higher so synonyms align)
  CONCEPT_CLUSTERS.forEach((cluster, idx) => {
    let hits = 0;
    for (const term of cluster.terms) {
      if (term.includes(" ")) {
        if (lower.includes(term)) hits += 1.4;
      } else if (tokens.some((t) => t === term || simpleStem(t) === simpleStem(term))) {
        hits += 1.0;
      }
    }
    if (hits > 0 && idx < 32) {
      vec[idx] += Math.min(2.5, hits) * 2.2;
    }
  });

  // 2. Hashed stemmed unigrams + character trigrams into dims 32..255
  const bucketCount = EMBEDDING_DIM - 32;
  for (const tok of tokens) {
    const stem = simpleStem(tok);
    const h = fnv1aHash(stem);
    const bucket = 32 + (h % bucketCount);
    const sign = (h & 1) === 0 ? 1 : -1;
    vec[bucket] += sign * 1.0;

    if (stem.length >= 4) {
      for (let i = 0; i <= stem.length - 3; i++) {
        const tri = stem.slice(i, i + 3);
        const th = fnv1aHash(`3g:${tri}`);
        const tb = 32 + (th % bucketCount);
        const tsign = (th & 1) === 0 ? 1 : -1;
        vec[tb] += tsign * 0.35;
      }
    }
  }

  return normalizeVector(vec);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return Math.max(0, Math.min(1, dot / (Math.sqrt(normA) * Math.sqrt(normB))));
}

/**
 * Computes semantic match score in [0..1] between a query clause and a signed
 * brief line / checklist decision, combining concept vector similarity and
 * concept-cluster overlap.
 */
export function computeSemanticMatchScore(
  queryText: string,
  candidateText: string
): number {
  const vecA = computeConceptEmbedding(queryText);
  const vecB = computeConceptEmbedding(candidateText);
  const cos = cosineSimilarity(vecA, vecB);

  // Check explicit shared concept clusters (dims 0..31)
  let activeA = 0;
  let activeB = 0;
  let sharedConcepts = 0;
  for (let i = 0; i < 32; i++) {
    const aOn = vecA[i] > 0;
    const bOn = vecB[i] > 0;
    if (aOn) activeA += 1;
    if (bOn) activeB += 1;
    if (aOn && bOn) sharedConcepts += 1;
  }

  const conceptOverlap =
    sharedConcepts > 0
      ? sharedConcepts / Math.max(1, Math.min(activeA, activeB))
      : 0;

  // Stemmed token overlap
  const toksA = new Set(extractNormalizedTokens(queryText).map(simpleStem));
  const toksB = new Set(extractNormalizedTokens(candidateText).map(simpleStem));
  let sharedToks = 0;
  for (const t of toksA) {
    if (toksB.has(t)) sharedToks += 1;
  }
  const tokenOverlap =
    sharedToks > 0
      ? sharedToks / Math.max(1, Math.min(toksA.size, toksB.size))
      : 0;

  // Blend cosine (0.55) + concept overlap (0.3) + stemmed token overlap (0.15)
  const score = cos * 0.55 + conceptOverlap * 0.3 + tokenOverlap * 0.15;
  return Number(Math.max(0, Math.min(1, score)).toFixed(4));
}

export function formatPgVectorLiteral(vec: number[]): string {
  return `[${vec.map((n) => Number(n.toFixed(6))).join(",")}]`;
}

/**
 * Optional Gemini embedding call (`gemini-embedding-001`, 256-dim) for live
 * Supabase pgvector enrichment. Always fails safe to null when unconfigured or offline.
 */
export async function fetchGeminiEmbedding256(
  text: string
): Promise<number[] | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.includes("your-google-ai-studio")) {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          model: "models/gemini-embedding-001",
          content: { parts: [{ text: text.slice(0, 2000) }] },
          outputDimensionality: EMBEDDING_DIM,
        }),
        signal: controller.signal,
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      embedding?: { values?: number[] };
    };
    const values = json.embedding?.values;
    if (!Array.isArray(values) || values.length !== EMBEDDING_DIM) {
      return null;
    }
    return normalizeVector(values);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
