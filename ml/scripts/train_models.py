"""
Genuine scikit-learn training pipeline for BriefReady ML models (DA-6).
Trains:
  1. Ambiguity Classifier (TfidfVectorizer + LogisticRegression)
  2. Project-Type Classifier (TfidfVectorizer + Multinomial LogisticRegression)
  3. Risk Scorer (Ridge Regression on synthetic scoping feature vectors)

Uses GroupShuffleSplit by template_group / scenario_group so near-identical
synthetic templates NEVER leak between train, validation, and held-out test sets.

Exports JSON coefficients, vocabulary, IDF weights, preprocessing config,
real held-out metrics, and Python->TypeScript parity test fixtures.
"""

import json
import math
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    precision_score,
    r2_score,
    root_mean_squared_error,
    recall_score,
)
from sklearn.model_selection import GroupShuffleSplit, StratifiedGroupKFold

ROOT = Path(__file__).resolve().parents[2]
DATASET_PATH = ROOT / "ml" / "datasets" / "labelled_sentences.csv"
RISK_DATASET_PATH = ROOT / "ml" / "datasets" / "risk_training_samples.csv"
MODELS_DIR = ROOT / "ml" / "models"
PARITY_PATH = ROOT / "ml" / "datasets" / "parity_fixtures.json"

TOKEN_PATTERN = r"[a-z0-9-]{2,}"


def split_train_val_test_grouped(
    df: pd.DataFrame, group_col: str, target_col: str | None = None, seed: int = 42
):
    """~70% train / ~15% val / ~15% test grouped strictly by template/scenario group."""
    if target_col is not None:
        sgkf1 = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=seed)
        folds = list(sgkf1.split(df, df[target_col], groups=df[group_col]))
        test_idx = folds[0][1]
        val_idx = folds[1][1]
        train_idx = np.concatenate([folds[2][1], folds[3][1], folds[4][1]])
        return (
            df.iloc[train_idx].reset_index(drop=True),
            df.iloc[val_idx].reset_index(drop=True),
            df.iloc[test_idx].reset_index(drop=True),
        )

    gss1 = GroupShuffleSplit(n_splits=1, test_size=0.30, random_state=seed)
    train_idx, temp_idx = next(gss1.split(df, groups=df[group_col]))
    train_df = df.iloc[train_idx].reset_index(drop=True)
    temp_df = df.iloc[temp_idx].reset_index(drop=True)

    gss2 = GroupShuffleSplit(n_splits=1, test_size=0.50, random_state=seed + 1)
    val_idx, test_idx = next(gss2.split(temp_df, groups=temp_df[group_col]))
    val_df = temp_df.iloc[val_idx].reset_index(drop=True)
    test_df = temp_df.iloc[test_idx].reset_index(drop=True)
    return train_df, val_df, test_df


def train_ambiguity_model(df: pd.DataFrame):
    train_df, val_df, test_df = split_train_val_test_grouped(
        df, "template_group", target_col="is_ambiguous", seed=42
    )

    # Select best C on validation split (never touching held-out test set)
    best_c = 1.0
    best_val_f1 = -1.0
    for c_val in [0.5, 1.0, 2.0, 4.0]:
        vec = TfidfVectorizer(
            lowercase=True,
            token_pattern=TOKEN_PATTERN,
            ngram_range=(1, 2),
            binary=True,
            use_idf=True,
            smooth_idf=True,
            sublinear_tf=False,
            norm="l2",
            min_df=1,
        )
        X_tr = vec.fit_transform(train_df["text"])
        X_val = vec.transform(val_df["text"])
        clf = LogisticRegression(max_iter=1000, C=c_val, random_state=42)
        clf.fit(X_tr, train_df["is_ambiguous"])
        val_f1 = f1_score(val_df["is_ambiguous"], clf.predict(X_val))
        if val_f1 > best_val_f1:
            best_val_f1 = val_f1
            best_c = c_val

    # Fit on train+val? Keep strict train-only fit so val & test metrics remain honest,
    # or fit on train with selected C and report both val and held-out test metrics.
    vec = TfidfVectorizer(
        lowercase=True,
        token_pattern=TOKEN_PATTERN,
        ngram_range=(1, 2),
        binary=True,
        use_idf=True,
        smooth_idf=True,
        sublinear_tf=False,
        norm="l2",
        min_df=1,
    )
    X_tr = vec.fit_transform(train_df["text"])
    X_val = vec.transform(val_df["text"])
    X_te = vec.transform(test_df["text"])

    clf = LogisticRegression(max_iter=1000, C=best_c, random_state=42)
    clf.fit(X_tr, train_df["is_ambiguous"])

    val_preds = clf.predict(X_val)
    test_preds = clf.predict(X_te)

    metrics = {
        "split_strategy": "StratifiedGroupKFold(n_splits=5, template_group) 60/20/20",
        "selected_C": best_c,
        "train_rows": int(len(train_df)),
        "val_rows": int(len(val_df)),
        "test_rows": int(len(test_df)),
        "val_f1": round(float(f1_score(val_df["is_ambiguous"], val_preds)), 4),
        "test_accuracy": round(float(accuracy_score(test_df["is_ambiguous"], test_preds)), 4),
        "test_precision": round(float(precision_score(test_df["is_ambiguous"], test_preds)), 4),
        "test_recall": round(float(recall_score(test_df["is_ambiguous"], test_preds)), 4),
        "test_f1": round(float(f1_score(test_df["is_ambiguous"], test_preds)), 4),
        "confusion_matrix_labels": [0, 1],
        "confusion_matrix": confusion_matrix(
            test_df["is_ambiguous"], test_preds, labels=[0, 1]
        ).tolist(),
    }

    vocab = vec.get_feature_names_out()
    idf_vals = vec.idf_
    coefs = clf.coef_[0]

    idf_map = {}
    weights_map = {}
    for tok, idf_w, coef_w in zip(vocab, idf_vals, coefs):
        key = tok.replace(" ", "_")
        idf_map[key] = round(float(idf_w), 6)
        weights_map[key] = round(float(coef_w), 6)

    model_json = {
        "model_type": "sklearn_tfidf_logistic_regression_binary",
        "trained_on": "ml/datasets/labelled_sentences.csv (is_synthetic=true)",
        "version": "2.0.0",
        "preprocessing": {
            "lowercase": True,
            "token_pattern": TOKEN_PATTERN,
            "ngram_range": [1, 2],
            "binary": True,
            "use_idf": True,
            "norm": "l2",
        },
        "intercept": round(float(clf.intercept_[0]), 6),
        "idf": idf_map,
        "weights": weights_map,
        "metrics": metrics,
    }

    return model_json, vec, clf


def train_project_type_model(df: pd.DataFrame):
    train_df, val_df, test_df = split_train_val_test_grouped(
        df, "template_group", target_col="project_type", seed=77
    )

    best_c = 5.0
    best_val_f1 = -1.0
    for c_val in [1.0, 2.0, 5.0, 10.0, 15.0]:
        vec = TfidfVectorizer(
            lowercase=True,
            token_pattern=TOKEN_PATTERN,
            ngram_range=(1, 2),
            binary=True,
            use_idf=True,
            smooth_idf=True,
            sublinear_tf=False,
            norm="l2",
            min_df=1,
        )
        X_tr = vec.fit_transform(train_df["text"])
        X_val = vec.transform(val_df["text"])
        clf = LogisticRegression(max_iter=1000, C=c_val, class_weight="balanced", random_state=42)
        clf.fit(X_tr, train_df["project_type"])
        val_f1 = f1_score(val_df["project_type"], clf.predict(X_val), average="macro")
        if val_f1 > best_val_f1:
            best_val_f1 = val_f1
            best_c = c_val

    vec = TfidfVectorizer(
        lowercase=True,
        token_pattern=TOKEN_PATTERN,
        ngram_range=(1, 2),
        binary=True,
        use_idf=True,
        smooth_idf=True,
        sublinear_tf=False,
        norm="l2",
        min_df=1,
    )
    X_tr = vec.fit_transform(train_df["text"])
    X_val = vec.transform(val_df["text"])
    X_te = vec.transform(test_df["text"])

    clf = LogisticRegression(max_iter=1000, C=best_c, class_weight="balanced", random_state=42)
    clf.fit(X_tr, train_df["project_type"])

    val_preds = clf.predict(X_val)
    test_preds = clf.predict(X_te)
    classes = list(clf.classes_)

    report = classification_report(
        test_df["project_type"], test_preds, labels=classes, output_dict=True, zero_division=0
    )

    metrics = {
        "split_strategy": "StratifiedGroupKFold(n_splits=5, template_group) 60/20/20",
        "selected_C": best_c,
        "train_rows": int(len(train_df)),
        "val_rows": int(len(val_df)),
        "test_rows": int(len(test_df)),
        "val_macro_f1": round(
            float(f1_score(val_df["project_type"], val_preds, average="macro")), 4
        ),
        "test_accuracy": round(float(accuracy_score(test_df["project_type"], test_preds)), 4),
        "test_macro_precision": round(
            float(precision_score(test_df["project_type"], test_preds, average="macro", zero_division=0)),
            4,
        ),
        "test_macro_recall": round(
            float(recall_score(test_df["project_type"], test_preds, average="macro", zero_division=0)),
            4,
        ),
        "test_macro_f1": round(
            float(f1_score(test_df["project_type"], test_preds, average="macro", zero_division=0)),
            4,
        ),
        "per_class": {
            cls: {
                "precision": round(float(report[cls]["precision"]), 4),
                "recall": round(float(report[cls]["recall"]), 4),
                "f1": round(float(report[cls]["f1-score"]), 4),
                "support": int(report[cls]["support"]),
            }
            for cls in classes
        },
        "confusion_matrix_labels": classes,
        "confusion_matrix": confusion_matrix(
            test_df["project_type"], test_preds, labels=classes
        ).tolist(),
    }

    vocab = vec.get_feature_names_out()
    idf_vals = vec.idf_
    idf_map = {tok.replace(" ", "_"): round(float(idf_w), 6) for tok, idf_w in zip(vocab, idf_vals)}

    intercepts = {}
    class_weights = {}
    for idx, cls in enumerate(classes):
        intercepts[cls] = round(float(clf.intercept_[idx]), 6)
        class_weights[cls] = {
            tok.replace(" ", "_"): round(float(w), 6)
            for tok, w in zip(vocab, clf.coef_[idx])
        }

    model_json = {
        "model_type": "sklearn_tfidf_logistic_regression_multinomial",
        "trained_on": "ml/datasets/labelled_sentences.csv (is_synthetic=true)",
        "version": "2.0.0",
        "preprocessing": {
            "lowercase": True,
            "token_pattern": TOKEN_PATTERN,
            "ngram_range": [1, 2],
            "binary": True,
            "use_idf": True,
            "norm": "l2",
        },
        "classes": classes,
        "intercepts": intercepts,
        "idf": idf_map,
        "class_weights": class_weights,
        "metrics": metrics,
    }

    return model_json, vec, clf


def generate_and_train_risk_model():
    """Generates reproducible synthetic risk-scoring dataset and trains scikit-learn Ridge regression."""
    rng = np.random.default_rng(42)
    rows = []
    for scenario_id in range(1, 61):
        settled_ratio = float(rng.uniform(0.0, 1.0))
        unclear_count = int(rng.integers(0, 9))
        confirmed_count = int(rng.integers(0, 10))
        word_count = int(rng.integers(12, 220))
        # Generate 3 slight perturbations per scenario group
        for rep in range(3):
            sr = float(np.clip(settled_ratio + rng.normal(0, 0.03), 0.0, 1.0))
            uc = int(max(0, unclear_count + (1 if rep == 1 and unclear_count > 0 else 0)))
            cc = int(max(0, confirmed_count))
            wc = int(max(10, word_count + int(rng.integers(-4, 5))))
            unsettled_ratio = 1.0 - sr
            log_wc = math.log1p(wc)
            # Ground-truth synthetic rubric target with controlled noise
            noise = float(rng.normal(0, 2.2))
            target = (
                22.0
                + 54.0 * unsettled_ratio
                + 6.5 * uc
                - 3.1 * cc
                - 2.2 * log_wc
                + noise
            )
            risk_score = float(np.clip(round(target, 2), 5.0, 98.0))
            rows.append(
                {
                    "id": len(rows) + 1,
                    "scenario_group": f"risk_grp_{scenario_id}",
                    "unsettled_ratio": round(unsettled_ratio, 4),
                    "unclear_count": uc,
                    "confirmed_count": cc,
                    "word_count": wc,
                    "log_word_count": round(log_wc, 6),
                    "risk_score": risk_score,
                    "is_synthetic": True,
                }
            )

    risk_df = pd.DataFrame(rows)
    risk_df.to_csv(RISK_DATASET_PATH, index=False)

    train_df, val_df, test_df = split_train_val_test_grouped(risk_df, "scenario_group", seed=99)
    features = ["unsettled_ratio", "unclear_count", "confirmed_count", "log_word_count"]

    best_alpha = 1.0
    best_val_mae = 1e9
    for alpha in [0.1, 1.0, 5.0, 10.0]:
        reg = Ridge(alpha=alpha, random_state=42)
        reg.fit(train_df[features], train_df["risk_score"])
        val_mae = mean_absolute_error(val_df["risk_score"], reg.predict(val_df[features]))
        if val_mae < best_val_mae:
            best_val_mae = val_mae
            best_alpha = alpha

    reg = Ridge(alpha=best_alpha, random_state=42)
    reg.fit(train_df[features], train_df["risk_score"])
    test_preds = np.clip(reg.predict(test_df[features]), 5.0, 98.0)

    metrics = {
        "split_strategy": "GroupShuffleSplit(scenario_group) 70/15/15",
        "selected_alpha": best_alpha,
        "train_rows": int(len(train_df)),
        "val_rows": int(len(val_df)),
        "test_rows": int(len(test_df)),
        "val_mae": round(float(best_val_mae), 4),
        "test_mae": round(float(mean_absolute_error(test_df["risk_score"], test_preds)), 4),
        "test_rmse": round(float(root_mean_squared_error(test_df["risk_score"], test_preds)), 4),
        "test_r2": round(float(r2_score(test_df["risk_score"], test_preds)), 4),
    }

    coef_map = {
        feat: round(float(c), 6) for feat, c in zip(features, reg.coef_)
    }
    model_json = {
        "model_type": "sklearn_ridge_regression_risk_scorer",
        "trained_on": "ml/datasets/risk_training_samples.csv (is_synthetic=true)",
        "version": "2.0.0",
        "preprocessing": {
            "log_word_count_formula": "ln(1 + max(1, word_count))",
            "unsettled_ratio_formula": "1 - clamp(settled_ratio, 0, 1)",
            "output_clamp": [5, 98],
        },
        "intercept": round(float(reg.intercept_), 6),
        "coefficients": coef_map,
        "metrics": metrics,
    }
    return model_json, reg


def main():
    df = pd.read_csv(DATASET_PATH)
    MODELS_DIR.mkdir(parents=True, exist_ok=True)

    amb_json, amb_vec, amb_clf = train_ambiguity_model(df)
    pt_json, pt_vec, pt_clf = train_project_type_model(df)
    risk_json, risk_reg = generate_and_train_risk_model()

    (MODELS_DIR / "ambiguity_model.json").write_text(
        json.dumps(amb_json, indent=2), encoding="utf-8"
    )
    (MODELS_DIR / "project_type_model.json").write_text(
        json.dumps(pt_json, indent=2), encoding="utf-8"
    )
    (MODELS_DIR / "risk_model.json").write_text(
        json.dumps(risk_json, indent=2), encoding="utf-8"
    )

    # Generate Python->TypeScript exact parity test fixtures
    sample_texts = [
        "I need a modern website for my bakery. It should have five pages, a product catalogue and an online enquiry form. I want it completed ASAP and within an affordable budget.",
        "Build a 5-page marketing website in Next.js deployed on Vercel by May 10, 2026.",
        "Looking for an iOS and Android fitness app with email login, push notifications, and workout tracking.",
        "Deliver a minimalist wordmark logo in SVG, EPS, and transparent PNG formats by June 5, 2026.",
        "Produce one 90-second 16:9 explainer video in 1080p MP4 format with subtitles.",
        "Prepare a technical audit report and workflow automation plan for our internal CRM.",
    ]

    parity_cases = []
    for txt in sample_texts:
        amb_prob = float(amb_clf.predict_proba(amb_vec.transform([txt]))[0][1])
        pt_probs = pt_clf.predict_proba(pt_vec.transform([txt]))[0]
        pt_map = {
            cls: round(float(p), 4) for cls, p in zip(pt_clf.classes_, pt_probs)
        }
        pt_pred = str(pt_clf.classes_[int(np.argmax(pt_probs))])
        parity_cases.append(
            {
                "text": txt,
                "expected_ambiguity_prob": round(amb_prob, 4),
                "expected_project_type": pt_pred,
                "expected_project_type_probs": pt_map,
            }
        )

    risk_samples = [
        {"settledRatio": 0.25, "unclearCount": 3, "confirmedCount": 2, "wordCount": 31},
        {"settledRatio": 0.85, "unclearCount": 0, "confirmedCount": 6, "wordCount": 48},
    ]
    risk_parity = []
    for rs in risk_samples:
        feats = pd.DataFrame(
            [
                {
                    "unsettled_ratio": 1.0 - rs["settledRatio"],
                    "unclear_count": rs["unclearCount"],
                    "confirmed_count": rs["confirmedCount"],
                    "log_word_count": math.log1p(max(1, rs["wordCount"])),
                }
            ]
        )
        raw_pred = float(risk_reg.predict(feats)[0])
        risk_parity.append(
            {
                **rs,
                "expected_risk_score": int(max(5, min(98, round(raw_pred)))),
            }
        )

    PARITY_PATH.write_text(
        json.dumps(
            {
                "generated_by": "ml/scripts/train_models.py",
                "text_cases": parity_cases,
                "risk_cases": risk_parity,
            },
            indent=2,
        ),
        encoding="utf-8",
    )

    print("=== Ambiguity Model Held-Out Metrics ===")
    print(json.dumps(amb_json["metrics"], indent=2))
    print("\n=== Project-Type Model Held-Out Metrics ===")
    print(json.dumps(pt_json["metrics"], indent=2))
    print("\n=== Risk Model Held-Out Metrics ===")
    print(json.dumps(risk_json["metrics"], indent=2))


if __name__ == "__main__":
    main()
