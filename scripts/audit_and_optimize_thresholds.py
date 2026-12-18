#!/usr/bin/env python3
"""
Code Blue ECG AI — Scientific Threshold Auditor & Monotonic Optimizer
=====================================================================
Mathematically audits per-class probabilities & serving thresholds across
all 4 ECG models (v3_unified, v4_stemi, v4_rhythm, v5_rare_er) using:
  - ROC-AUC (exact Wilcoxon-Mann-Whitney rank statistic)
  - PR-AUC (Average Precision)
  - Brier Score & ECE (10-bin Expected Calibration Error)
  - Wilson 95% Confidence Intervals for TPR & FPR
  - Youden's J, F1-optimal, and Neyman-Pearson (FPR <= alpha) thresholds
  - Separation Margin (MedPos - MaxNeg)

Standing Safety Invariants:
  1. STRICT MONOTONICITY: proposed_thr = max(current_thr, optimal_thr).
     Never lowers any serving threshold.
  2. ANTI-OVERFITTING GUARD: Refuses to export production threshold JSON
     when N < --min-samples (default 100), preventing overfitting on small sweeps.
  3. 3-TIER SCIENTIFIC CLASSIFICATION:
     - OPTIMAL: Clean separation & FPR <= target alpha
     - RAISE_THR: High FPR noise where upward threshold calibration helps
     - MODEL_GAP_NEEDS_DATA: MedPos < 0.20 (math proves threshold tuning cannot fix)

Usage:
  # Audit live benchmark JSONs (diagnostic only, export blocked since N < 100):
  python3 scripts/audit_and_optimize_thresholds.py \
      --live-json focused_12_full.json massive_live_part2.json

  # Audit & optimize on OVHcloud Fold-9 validation predictions:
  python3 scripts/audit_and_optimize_thresholds.py \
      --fold9-json /vol/eval/fold9_predictions.json \
      --current-thresholds /vol/checkpoints/frozen_v5_all18.json \
      --out-json /vol/eval/proposed_thresholds_monotonic.json \
      --min-samples 100
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np

# CRITICAL / mimic-prone classes get stricter Neyman-Pearson FPR ceiling (1%)
STRICT_FPR_CLASSES = {
    "ACUTE_STEMI", "ACUTE_STEMI_ANTERIOR", "ACUTE_STEMI_INFERIOR", "ACUTE_STEMI_LATERAL",
    "POSTERIOR_MI", "WELLENS_SYNDROME", "HYPERKALEMIA", "BRUGADA_TYPE_1",
    "VENTRICULAR_TACHYCARDIA", "COMPLETE_HEART_BLOCK", "HIGH_GRADE_OR_MOBITZ_II",
    "NSTEMI_STD_TWI", "OLD_Q_WAVE_MI", "MIMIC_RBBB", "MIMIC_LVH_STRAIN", "PURE_NSR",
}

# Ground-truth keyword mapping for live clinical sweep JSONs (case-insensitive substring match)
GT_MAP: Dict[str, Dict[str, List[str]]] = {
    "v3_unified": {
        "NORMAL_SINUS_RHYTHM": ["normal sinus"],
        "ANTERIOR_SEPTAL_MI": ["anterior stemi", "anteroseptal", "wellens", "stemi / acute mi", "stemi ("],
        "INFERIOR_POSTERIOR_MI": ["inferior stemi", "posterior mi"],
        "ACUTE_STEMI": ["anterior stemi", "inferior stemi", "lateral stemi", "stemi"],
        "ATRIAL_FIBRILLATION": ["atrial fibrillation", "afib"],
        "ATRIAL_FLUTTER": ["atrial flutter", "aflutter"],
        "SVT_TACHYCARDIA": ["svt", "mat", "supraventricular"],
        "VENTRICULAR_TACHYCARDIA": ["ventricular tachycardia", "vtach", "wide complex vt"],
        "SINUS_TACHYCARDIA": ["sinus tachycardia", "pulmonary embolism"],
        "SINUS_BRADYCARDIA": ["sinus bradycardia"],
        "FIRST_DEGREE_AV_BLOCK": ["1st degree av", "first degree av", "1st/2nd", "av block"],
        "HIGH_GRADE_AV_BLOCK": ["mobitz", "complete heart block", "chb", "2nd degree", "1st/2nd", "av block"],
        "RBBB": ["rbbb", "right bundle"],
        "LBBB": ["lbbb", "left bundle"],
        "LVH_RVH": ["lvh", "left ventricular hypertrophy"],
        "WPW_PATTERN": ["wpw", "wolff"],
        "LONG_QT_OR_ECTOPY": ["long qt", "long / short qt", "pvc"],
        "BRUGADA_TYPE_1": ["brugada"],
        "HYPERKALEMIA": ["hyperkalemia"],
        "WELLENS_SYNDROME": ["wellens"],
        "PACEMAKER_RHYTHM": ["pacemaker", "paced"],
        "LAFB_LPFB": ["lafb", "lpfb", "fascicular"],
    },
    "v4_stemi": {
        "ACUTE_STEMI_ANTERIOR": ["anterior stemi", "anteroseptal", "stemi / acute mi", "stemi ("],
        "ACUTE_STEMI_INFERIOR": ["inferior stemi"],
        "ACUTE_STEMI_LATERAL": ["lateral stemi"],
        "NSTEMI_STD_TWI": ["nstemi", "wellens", "ischemia"],
        "OLD_Q_WAVE_MI": ["old mi", "prior mi"],
        "MIMIC_LVH_STRAIN": ["lvh"],
        "MIMIC_RBBB": ["rbbb"],
        "MIMIC_LBBB": ["lbbb"],
        "PURE_NSR": ["normal sinus"],
    },
    "v4_rhythm": {
        "ATRIAL_FIBRILLATION": ["atrial fibrillation", "afib"],
        "ATRIAL_FLUTTER": ["atrial flutter"],
        "SVT_NARROW": ["svt", "mat"],
        "VENTRICULAR_TACHYCARDIA": ["ventricular tachycardia", "vtach", "wide complex vt"],
        "SINUS_TACHYCARDIA": ["sinus tachycardia", "pulmonary embolism"],
        "FIRST_DEGREE_AV_BLOCK": ["1st degree av", "first degree av", "1st/2nd", "av block"],
        "MOBITZ_I_AV_BLOCK": ["mobitz i", "wenckebach", "1st/2nd", "av block"],
        "HIGH_GRADE_OR_MOBITZ_II": ["mobitz ii", "complete heart block", "chb", "1st/2nd", "av block"],
        "RBBB": ["rbbb"],
        "LBBB": ["lbbb"],
        "PACEMAKER_RHYTHM": ["pacemaker", "paced"],
    },
    "v5_rare_er": {
        "HYPERKALEMIA": ["hyperkalemia"],
        "BRUGADA_TYPE_1": ["brugada"],
        "WELLENS_SYNDROME": ["wellens"],
        "VENTRICULAR_TACHYCARDIA": ["ventricular tachycardia", "vtach", "wide complex vt"],
        "PVC_ECTOPY": ["pvc"],
        "WPW_PATTERN": ["wpw"],
        "LONG_QT": ["long qt", "long / short qt"],
    },
}


def wilson_ci(k: int, n: int, z: float = 1.959964) -> Tuple[float, float]:
    """Wilson score 95% confidence interval for a binomial proportion."""
    if n <= 0:
        return (0.0, 0.0)
    p = k / n
    denom = 1.0 + (z * z) / n
    center = (p + (z * z) / (2.0 * n)) / denom
    half = (z * math.sqrt((p * (1.0 - p) + (z * z) / (4.0 * n)) / n)) / denom
    return (max(0.0, center - half), min(1.0, center + half))


def compute_roc_auc(y_true: np.ndarray, y_prob: np.ndarray) -> Optional[float]:
    """Exact ROC-AUC via Mann-Whitney U statistic with tie handling."""
    pos = y_prob[y_true == 1]
    neg = y_prob[y_true == 0]
    if len(pos) == 0 or len(neg) == 0:
        return None
    diff = pos[:, None] - neg[None, :]
    wins = float(np.sum(diff > 0) + 0.5 * np.sum(diff == 0))
    return wins / float(len(pos) * len(neg))


def compute_pr_auc(y_true: np.ndarray, y_prob: np.ndarray) -> Optional[float]:
    """Exact Average Precision (step-function PR-AUC)."""
    n_pos = int(np.sum(y_true == 1))
    if n_pos == 0:
        return None
    order = np.argsort(-y_prob, kind="mergesort")
    y_sorted = y_true[order]
    tp_cum = np.cumsum(y_sorted == 1)
    ranks = np.arange(1, len(y_sorted) + 1)
    precisions = tp_cum / ranks
    return float(np.sum(precisions[y_sorted == 1]) / n_pos)


def compute_ece(y_true: np.ndarray, y_prob: np.ndarray, n_bins: int = 10) -> float:
    """10-bin Expected Calibration Error."""
    n = len(y_true)
    if n == 0:
        return 0.0
    ece = 0.0
    for b in range(n_bins):
        lo, hi = b / n_bins, (b + 1) / n_bins
        mask = (y_prob >= lo) & (y_prob <= hi if b == n_bins - 1 else y_prob < hi)
        cnt = int(np.sum(mask))
        if cnt > 0:
            ece += (cnt / n) * abs(float(np.mean(y_true[mask])) - float(np.mean(y_prob[mask])))
    return float(ece)


def evaluate_class(
    model_name: str,
    cls_name: str,
    y_true: np.ndarray,
    y_prob: np.ndarray,
    fired_mask: Optional[np.ndarray],
    current_thr: Optional[float],
) -> Dict[str, Any]:
    """Run full mathematical threshold & calibration audit for a single class."""
    n_total = int(len(y_true))
    n_pos = int(np.sum(y_true == 1))
    n_neg = int(np.sum(y_true == 0))
    alpha = 0.01 if cls_name in STRICT_FPR_CLASSES else 0.02

    # Infer effective serving threshold from fired_mask if explicit threshold JSON wasn't provided
    inferred_thr = current_thr
    if inferred_thr is None and fired_mask is not None:
        fired_probs = y_prob[fired_mask]
        unfired_probs = y_prob[~fired_mask]
        if len(fired_probs) > 0 and len(unfired_probs) > 0:
            inferred_thr = round(float(min(np.min(fired_probs), max(np.max(unfired_probs), np.min(fired_probs)))), 4)
        elif len(fired_probs) > 0:
            inferred_thr = round(float(np.min(fired_probs)), 4)

    pred_now = fired_mask if fired_mask is not None else (y_prob >= (inferred_thr if inferred_thr is not None else 0.5))
    tp = int(np.sum((pred_now == 1) & (y_true == 1)))
    fp = int(np.sum((pred_now == 1) & (y_true == 0)))
    fn = int(np.sum((pred_now == 0) & (y_true == 1)))
    tn = int(np.sum((pred_now == 0) & (y_true == 0)))

    tpr = (tp / n_pos) if n_pos > 0 else None
    fpr = (fp / n_neg) if n_neg > 0 else 0.0
    ppv = (tp / (tp + fp)) if (tp + fp) > 0 else None
    f1_now = (2 * tp / (2 * tp + fp + fn)) if (2 * tp + fp + fn) > 0 else 0.0

    pos_scores = y_prob[y_true == 1]
    neg_scores = y_prob[y_true == 0]
    med_pos = float(np.median(pos_scores)) if n_pos > 0 else None
    max_pos = float(np.max(pos_scores)) if n_pos > 0 else None
    med_neg = float(np.median(neg_scores)) if n_neg > 0 else 0.0
    max_neg = float(np.max(neg_scores)) if n_neg > 0 else 0.0
    p95_neg = float(np.percentile(neg_scores, 95)) if n_neg > 0 else 0.0
    sep_margin = (med_pos - max_neg) if med_pos is not None else None

    roc_auc = compute_roc_auc(y_true, y_prob)
    pr_auc = compute_pr_auc(y_true, y_prob)
    brier = float(np.mean((y_prob - y_true) ** 2)) if n_total > 0 else 0.0
    ece = compute_ece(y_true, y_prob)

    # Grid search candidate thresholds on unique observed probabilities + [0.05..0.99]
    cand_grid = np.unique(np.concatenate([y_prob, np.linspace(0.05, 0.99, 95)]))
    best_j, youden_thr = -2.0, inferred_thr or 0.5
    best_f1, f1_thr = -1.0, inferred_thr or 0.5
    np_thr = min(0.99, round(max_neg + 0.01, 4))

    for t in cand_grid:
        p_t = y_prob >= t
        fp_t = int(np.sum(p_t & (y_true == 0)))
        fpr_t = (fp_t / n_neg) if n_neg > 0 else 0.0
        if n_pos > 0:
            tp_t = int(np.sum(p_t & (y_true == 1)))
            fn_t = n_pos - tp_t
            tpr_t = tp_t / n_pos
            j_t = tpr_t - fpr_t
            f1_t = (2 * tp_t / (2 * tp_t + fp_t + fn_t)) if (2 * tp_t + fp_t + fn_t) > 0 else 0.0
            if j_t > best_j or (j_t == best_j and t > youden_thr):
                best_j, youden_thr = j_t, float(t)
            if f1_t > best_f1 or (f1_t == best_f1 and t > f1_thr):
                best_f1, f1_thr = f1_t, float(t)

    # Neyman-Pearson threshold: lowest threshold achieving FPR <= alpha
    for t in sorted(cand_grid):
        fpr_t = float(np.sum((y_prob >= t) & (y_true == 0))) / max(1, n_neg)
        if fpr_t <= alpha:
            np_thr = min(0.99, float(t))
            break

    # Scientific 3-Tier Verdict + Strict Monotonicity Floor
    base_thr = inferred_thr if inferred_thr is not None else 0.0
    if n_pos > 0 and med_pos is not None and med_pos < 0.20 and (max_pos is not None and max_pos < 0.25):
        verdict = "MODEL_GAP_NEEDS_DATA"
        raw_rec = max(base_thr, np_thr) if fp > 0 else base_thr
    elif fpr > alpha:
        verdict = "RAISE_THR"
        # Blend Youden & Neyman-Pearson conservatively, capped at 0.98
        target_rec = max(youden_thr, np_thr) if (n_pos > 0 and best_j >= 0.5) else np_thr
        raw_rec = min(0.98, target_rec)
    else:
        verdict = "OPTIMAL"
        raw_rec = base_thr

    # INVARIANT: Never lower serving thresholds
    if inferred_thr is None and verdict == "OPTIMAL":
        proposed_thr = None
    else:
        proposed_thr = round(max(base_thr, raw_rec), 4)
        assert proposed_thr >= round(base_thr, 4) - 1e-9, "Monotonicity violation!"

    return {
        "model": model_name,
        "class": cls_name,
        "n_total": n_total,
        "n_pos": n_pos,
        "n_neg": n_neg,
        "tp": tp, "fp": fp, "fn": fn, "tn": tn,
        "tpr": round(tpr, 4) if tpr is not None else None,
        "tpr_ci95": [round(x, 4) for x in wilson_ci(tp, n_pos)] if n_pos > 0 else None,
        "fpr": round(fpr, 4),
        "fpr_ci95": [round(x, 4) for x in wilson_ci(fp, n_neg)],
        "ppv": round(ppv, 4) if ppv is not None else None,
        "f1": round(f1_now, 4),
        "roc_auc": round(roc_auc, 4) if roc_auc is not None else None,
        "pr_auc": round(pr_auc, 4) if pr_auc is not None else None,
        "brier": round(brier, 4),
        "ece": round(ece, 4),
        "med_pos": round(med_pos, 4) if med_pos is not None else None,
        "med_neg": round(med_neg, 4),
        "p95_neg": round(p95_neg, 4),
        "max_neg": round(max_neg, 4),
        "sep_margin": round(sep_margin, 4) if sep_margin is not None else None,
        "current_thr": round(base_thr, 4) if inferred_thr is not None else None,
        "youden_thr": round(youden_thr, 4) if n_pos > 0 else None,
        "youden_j": round(best_j, 4) if n_pos > 0 else None,
        "f1_opt_thr": round(f1_thr, 4) if n_pos > 0 else None,
        "neyman_pearson_thr": round(np_thr, 4),
        "target_fpr_alpha": alpha,
        "proposed_thr_monotonic": proposed_thr,
        "verdict": verdict,
    }


def load_live_jsons(paths: Sequence[str]) -> Tuple[int, Dict[Tuple[str, str], Dict[str, List[Any]]]]:
    """Parse live benchmark JSON arrays into per-(model, class) score arrays."""
    records: List[Dict[str, Any]] = []
    for p in paths:
        data = json.loads(Path(p).read_text(encoding="utf-8"))
        for row in data:
            resp = row.get("response") or {}
            gt = str(row.get("gt") or "").strip().lower()
            # Exclude negative/non-ECG gate cases
            if not resp.get("ok") or resp.get("bypass_clinical_cards") or any(k in gt for k in ("reject", "non-ecg", "non_ecg", "adversarial")):
                continue
            records.append({"name": row.get("name"), "gt": gt, "resp": resp})

    buckets: Dict[Tuple[str, str], Dict[str, List[Any]]] = defaultdict(lambda: {"y": [], "p": [], "f": []})
    for rec in records:
        gt = rec["gt"]
        resp = rec["resp"]
        v3 = resp.get("v3_unified") or {}
        v4 = resp.get("v4_specialists") or {}
        model_sources = [
            ("v3_unified", v3.get("prob_map") or {}, set(v3.get("fired_classes") or [])),
            ("v4_stemi", (v4.get("stemi") or {}).get("probs_v4_stemi") or {}, set((v4.get("stemi") or {}).get("fired_v4_stemi") or [])),
            ("v4_rhythm", (v4.get("rhythm") or {}).get("probs_v4_rhythm") or {}, set((v4.get("rhythm") or {}).get("fired_v4_rhythm") or [])),
            ("v5_rare_er", (v4.get("rare_er") or {}).get("probs_v5_rare_er") or {}, set((v4.get("rare_er") or {}).get("fired_v5_rare_er") or [])),
        ]
        for m_name, prob_map, fired_set in model_sources:
            for cls_name, prob in prob_map.items():
                kws = GT_MAP.get(m_name, {}).get(cls_name, [])
                y = 1 if any(kw in gt for kw in kws) else 0
                buckets[(m_name, cls_name)]["y"].append(y)
                buckets[(m_name, cls_name)]["p"].append(float(prob))
                buckets[(m_name, cls_name)]["f"].append(1 if cls_name in fired_set else 0)
    return len(records), buckets


def load_fold9_json(path: str) -> Tuple[int, Dict[Tuple[str, str], Dict[str, List[Any]]]]:
    """Load Fold-9 validation predictions JSON: [{model, class, y_true, y_prob}] or [{y_true:{cls:0/1}, probs:{model:{cls:p}}}]."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    buckets: Dict[Tuple[str, str], Dict[str, List[Any]]] = defaultdict(lambda: {"y": [], "p": [], "f": []})
    if isinstance(data, list) and data and "y_prob" in data[0]:
        for row in data:
            key = (str(row.get("model", "default")), str(row["class"]))
            buckets[key]["y"].append(int(row["y_true"]))
            buckets[key]["p"].append(float(row["y_prob"]))
        n_samples = max((len(v["y"]) for v in buckets.values()), default=0)
    elif isinstance(data, list):
        n_samples = len(data)
        for row in data:
            yt_map = row.get("y_true") or {}
            probs_by_model = row.get("probs") or {}
            for m_name, p_map in probs_by_model.items():
                for cls_name, p_val in p_map.items():
                    buckets[(m_name, cls_name)]["y"].append(int(yt_map.get(cls_name, 0)))
                    buckets[(m_name, cls_name)]["p"].append(float(p_val))
    else:
        raise ValueError("Unsupported Fold-9 JSON schema.")
    return n_samples, buckets


def main() -> int:
    ap = argparse.ArgumentParser(description="Scientific ECG Threshold Auditor & Monotonic Optimizer")
    ap.add_argument("--live-json", nargs="+", help="Live API benchmark JSON files")
    ap.add_argument("--fold9-json", help="Fold-9 validation predictions JSON file")
    ap.add_argument("--current-thresholds", help="Optional JSON of current serving thresholds")
    ap.add_argument("--out-json", help="Optional output path for full scientific report & monotonic thresholds")
    ap.add_argument("--min-samples", type=int, default=100, help="Minimum N required to export production threshold overrides (default: 100)")
    args = ap.parse_args()

    if not args.live_json and not args.fold9_json:
        ap.error("Provide either --live-json or --fold9-json")

    cur_thrs: Dict[str, Any] = {}
    if args.current_thresholds:
        cur_thrs = json.loads(Path(args.current_thresholds).read_text(encoding="utf-8"))

    if args.live_json:
        n_cases, buckets = load_live_jsons(args.live_json)
        mode = "LIVE_SWEEP"
    else:
        n_cases, buckets = load_fold9_json(args.fold9_json)
        mode = "FOLD9_VAL"

    results: List[Dict[str, Any]] = []
    for (m_name, cls_name), b in sorted(buckets.items()):
        y_arr = np.asarray(b["y"], dtype=np.int32)
        p_arr = np.asarray(b["p"], dtype=np.float64)
        f_arr = np.asarray(b["f"], dtype=np.int32) if b["f"] else None
        c_thr = None
        if m_name in cur_thrs and isinstance(cur_thrs[m_name], dict) and cls_name in cur_thrs[m_name]:
            c_thr = float(cur_thrs[m_name][cls_name])
        elif cls_name in cur_thrs and isinstance(cur_thrs[cls_name], (int, float)):
            c_thr = float(cur_thrs[cls_name])
        results.append(evaluate_class(m_name, cls_name, y_arr, p_arr, f_arr, c_thr))

    # Print scientific summary grouped by verdict
    by_verdict = defaultdict(list)
    for r in results:
        by_verdict[r["verdict"]].append(r)

    export_allowed = n_cases >= args.min_samples
    print(f"=== SCIENTIFIC THRESHOLD AUDIT ({mode}, N={n_cases}, classes={len(results)}) ===")
    print(f"Monotonicity Rule: ENFORCED (proposed >= current) | Production Export Allowed: {export_allowed} (min_samples={args.min_samples})")
    print(f"Counts -> RAISE_THR: {len(by_verdict['RAISE_THR'])} | OPTIMAL: {len(by_verdict['OPTIMAL'])} | MODEL_GAP_NEEDS_DATA: {len(by_verdict['MODEL_GAP_NEEDS_DATA'])}\n")

    for v_name in ("RAISE_THR", "MODEL_GAP_NEEDS_DATA", "OPTIMAL"):
        rows = sorted(by_verdict[v_name], key=lambda x: (-x["fpr"], x["model"], x["class"]))
        print(f"--- {v_name} ({len(rows)}) ---")
        for r in rows:
            auc_s = f"{r['roc_auc']:.3f}" if r["roc_auc"] is not None else "  N/A"
            mp_s = f"{r['med_pos']:.2f}" if r["med_pos"] is not None else " N/A"
            prop_s = f"{r['proposed_thr_monotonic']:.2f}" if r["proposed_thr_monotonic"] is not None else "KEEP"
            print(
                f"  {r['model']:10s} | {r['class']:24s} | TP={r['tp']}/{r['n_pos']} FP={r['fp']}/{r['n_neg']} "
                f"FPR={r['fpr']*100:5.1f}% | AUC={auc_s} Brier={r['brier']:.3f} ECE={r['ece']:.3f} | "
                f"MedPos={mp_s} MaxNeg={r['max_neg']:.2f} | NP_thr={r['neyman_pearson_thr']:.2f} -> Prop={prop_s}"
            )
        print()

    if args.out_json:
        payload: Dict[str, Any] = {
            "mode": mode,
            "n_samples": n_cases,
            "production_export_allowed": export_allowed,
            "min_samples_required": args.min_samples,
            "monotonicity_enforced": True,
            "summary_counts": {k: len(v) for k, v in by_verdict.items()},
            "audit_results": results,
        }
        if export_allowed:
            proposed_map: Dict[str, Dict[str, float]] = defaultdict(dict)
            for r in results:
                proposed_map[r["model"]][r["class"]] = r["proposed_thr_monotonic"]
            payload["proposed_thresholds_monotonic"] = dict(proposed_map)
        else:
            payload["warning"] = f"Blocked production threshold export because N={n_cases} < min_samples={args.min_samples} (anti-overfitting guard)."
        Path(args.out_json).write_text(json.dumps(payload, indent=2), encoding="utf-8")
        print(f"Saved scientific audit JSON -> {args.out_json}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
