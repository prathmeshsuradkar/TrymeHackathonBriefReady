import ambiguityModel from "../../../ml/models/ambiguity_model.json";
import projectTypeModel from "../../../ml/models/project_type_model.json";
import riskModel from "../../../ml/models/risk_model.json";
import type { ProjectType } from "@/lib/schemas/brief";

interface LinearTextModel {
  model_type: string;
  trained_on: string;
  version?: string;
  classes?: string[];
  intercept?: number;
  intercepts?: Record<string, number>;
  idf?: Record<string, number>;
  weights?: Record<string, number>;
  class_weights?: Record<string, Record<string, number>>;
}

interface RiskLinearModel {
  model_type: string;
  version?: string;
  intercept: number;
  coefficients: {
    unsettled_ratio: number;
    unclear_count: number;
    confirmed_count: number;
    log_word_count: number;
  };
}

const AMBIGUITY_MODEL = ambiguityModel as LinearTextModel;
const PROJECT_TYPE_MODEL = projectTypeModel as LinearTextModel;
const RISK_MODEL = riskModel as RiskLinearModel;

function sigmoid(x: number): number {
  if (x > 20) return 1;
  if (x < -20) return 0;
  return 1 / (1 + Math.exp(-x));
}

/**
 * Matches scikit-learn TfidfVectorizer(lowercase=True, token_pattern=r"[a-z0-9-]{2,}", ngram_range=(1, 2), binary=True)
 */
function tokenizeText(text: string): string[] {
  const unigrams = text.toLowerCase().match(/[a-z0-9-]{2,}/g) || [];
  const bigrams: string[] = [];
  for (let i = 0; i < unigrams.length - 1; i++) {
    bigrams.push(`${unigrams[i]}_${unigrams[i + 1]}`);
  }
  return [...unigrams, ...bigrams];
}

function buildNormalizedTfIdfVector(
  text: string,
  idfMap?: Record<string, number>
): Map<string, number> {
  const tokens = new Set(tokenizeText(text));
  const vec = new Map<string, number>();

  if (!idfMap) {
    for (const tok of tokens) {
      vec.set(tok, 1);
    }
    return vec;
  }

  let sqSum = 0;
  for (const tok of tokens) {
    if (tok in idfMap) {
      const val = idfMap[tok];
      vec.set(tok, val);
      sqSum += val * val;
    }
  }

  if (sqSum > 0) {
    const norm = Math.sqrt(sqSum);
    for (const [tok, val] of vec.entries()) {
      vec.set(tok, val / norm);
    }
  }
  return vec;
}

/**
 * TypeScript inference for Ambiguity Classifier (scikit-learn TfidfVectorizer + LogisticRegression exported as JSON).
 * Returns probability [0..1] that a sentence contains subjective/ambiguous scope wording.
 */
export function predictAmbiguityProbability(sentence: string): number {
  try {
    const weights = AMBIGUITY_MODEL.weights || {};
    const vec = buildNormalizedTfIdfVector(sentence, AMBIGUITY_MODEL.idf);
    let z = AMBIGUITY_MODEL.intercept ?? 0;
    for (const [tok, xVal] of vec.entries()) {
      if (tok in weights) {
        z += xVal * weights[tok];
      }
    }
    return Number(sigmoid(z).toFixed(4));
  } catch {
    return 0;
  }
}

/**
 * TypeScript inference for Project-Type Classifier (scikit-learn Multinomial LogisticRegression exported as JSON).
 */
export function predictProjectTypeML(text: string): {
  projectType: ProjectType;
  confidence: number;
  probabilities: Record<ProjectType, number>;
} {
  const classes: ProjectType[] = [
    "website",
    "mobile_app",
    "logo",
    "video",
    "general",
  ];

  try {
    const vec = buildNormalizedTfIdfVector(text, PROJECT_TYPE_MODEL.idf);
    const intercepts = PROJECT_TYPE_MODEL.intercepts || {};
    const classWeights = PROJECT_TYPE_MODEL.class_weights || {};

    const logits: Record<string, number> = {};
    let maxLogit = -Infinity;

    for (const cls of classes) {
      let z = intercepts[cls] ?? 0;
      const w = classWeights[cls] || {};
      for (const [tok, xVal] of vec.entries()) {
        if (tok in w) {
          z += xVal * w[tok];
        }
      }
      logits[cls] = z;
      if (z > maxLogit) maxLogit = z;
    }

    let sumExp = 0;
    const exps: Record<string, number> = {};
    for (const cls of classes) {
      exps[cls] = Math.exp(logits[cls] - maxLogit);
      sumExp += exps[cls];
    }

    const probabilities = {} as Record<ProjectType, number>;
    let bestClass: ProjectType = "general";
    let bestProb = 0;

    for (const cls of classes) {
      const p = Number((exps[cls] / sumExp).toFixed(4));
      probabilities[cls] = p;
      if (p > bestProb) {
        bestProb = p;
        bestClass = cls;
      }
    }

    return {
      projectType: bestClass,
      confidence: bestProb,
      probabilities,
    };
  } catch {
    return {
      projectType: "general",
      confidence: 0,
      probabilities: {
        website: 0.2,
        mobile_app: 0.2,
        logo: 0.2,
        video: 0.2,
        general: 0.2,
      },
    };
  }
}

/**
 * TypeScript inference for Risk Scoring Model (scikit-learn Ridge Regression exported as JSON).
 */
export function predictRiskScoreML(features: {
  settledRatio: number;
  unclearCount: number;
  confirmedCount: number;
  wordCount: number;
}): { riskScore: number } {
  try {
    const unsettledRatio = 1 - Math.max(0, Math.min(1, features.settledRatio));
    const c = RISK_MODEL.coefficients;
    const raw =
      RISK_MODEL.intercept +
      unsettledRatio * c.unsettled_ratio +
      features.unclearCount * c.unclear_count +
      features.confirmedCount * c.confirmed_count +
      Math.log1p(Math.max(1, features.wordCount)) * c.log_word_count;

    const riskScore = Math.max(5, Math.min(98, Math.round(raw)));
    return { riskScore };
  } catch {
    return { riskScore: 50 };
  }
}
