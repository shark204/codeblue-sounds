#!/usr/bin/env python3
"""
Code Blue ECG AI — Resumable Held-Out Fold-10 Raw Probability Collector & Monotonic Threshold Optimizer
=======================================================================================================
Runs the local OVHcloud ECG API (http://127.0.0.1:8080/analyze-ecg) across held-out Fold-10
images (eval_manifest.json, N=200), checkpoints every case to JSONL (crash/resume safe),
and feeds the collected raw probabilities into audit_and_optimize_thresholds.py to produce
a mathematically verified, strictly non-lowering (proposed >= current) threshold table.

Usage on OVHcloud (background via nohup):
  nohup python3 /opt/codeblue/repo/scripts/run_fold10_threshold_sweep.py \
      --manifest /opt/codeblue/repo/hf_ecg_space/eval_manifest.json \
      --out-jsonl /opt/codeblue/vol/outputs/fold10_raw_probs.jsonl \
      --out-audit /opt/codeblue/vol/outputs/proposed_thresholds_fold10_monotonic.json \
      > /opt/codeblue/vol/outputs/fold10_sweep.log 2>&1 &
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
import urllib.request
import uuid
from pathlib import Path
from typing import Any, Dict, List, Set

# Map manifest ground-truth codes -> canonical class names across the 4 neural models
CANONICAL_ALIASES: Dict[str, Set[str]] = {
    "NORMAL_SINUS_RHYTHM": {"NORMAL_SINUS_RHYTHM", "PURE_NSR", "NORM", "NSR"},
    "PURE_NSR": {"NORMAL_SINUS_RHYTHM", "PURE_NSR", "NORM", "NSR"},
    "ANTERIOR_SEPTAL_MI": {"ANTERIOR_SEPTAL_MI", "ACUTE_STEMI_ANTERIOR", "ACUTE_STEMI", "STEMI_ANTERIOR", "STEMI"},
    "ACUTE_STEMI_ANTERIOR": {"ANTERIOR_SEPTAL_MI", "ACUTE_STEMI_ANTERIOR", "ACUTE_STEMI", "STEMI_ANTERIOR", "STEMI"},
    "INFERIOR_POSTERIOR_MI": {"INFERIOR_POSTERIOR_MI", "ACUTE_STEMI_INFERIOR", "ACUTE_STEMI_POSTERIOR", "ACUTE_STEMI", "STEMI_INFERIOR", "POSTERIOR_STEMI", "STEMI"},
    "ACUTE_STEMI_INFERIOR": {"INFERIOR_POSTERIOR_MI", "ACUTE_STEMI_INFERIOR", "ACUTE_STEMI", "STEMI_INFERIOR", "STEMI"},
    "ACUTE_STEMI_POSTERIOR": {"INFERIOR_POSTERIOR_MI", "ACUTE_STEMI_POSTERIOR", "POSTERIOR_STEMI"},
    "LATERAL_MI": {"LATERAL_MI", "ACUTE_STEMI_LATERAL", "ACUTE_STEMI", "STEMI_LATERAL", "STEMI"},
    "ACUTE_STEMI_LATERAL": {"LATERAL_MI", "ACUTE_STEMI_LATERAL", "ACUTE_STEMI", "STEMI_LATERAL", "STEMI"},
    "ACUTE_STEMI": {"ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "ACUTE_STEMI", "STEMI", "STEMI_ANTERIOR", "STEMI_INFERIOR", "STEMI_LATERAL"},
    "NSTEMI_ISCHEMIA": {"NSTEMI_ISCHEMIA", "NSTEMI_STD_TWI", "WELLENS_SYNDROME"},
    "NSTEMI_STD_TWI": {"NSTEMI_ISCHEMIA", "NSTEMI_STD_TWI", "WELLENS_SYNDROME"},
    "OLD_Q_WAVE_MI": {"OLD_Q_WAVE_MI", "OLD_MI"},
    "HIGH_GRADE_AV_BLOCK": {"HIGH_GRADE_AV_BLOCK", "HIGH_GRADE_OR_MOBITZ_II", "COMPLETE_HEART_BLOCK", "MOBITZ_II", "CHB"},
    "HIGH_GRADE_OR_MOBITZ_II": {"HIGH_GRADE_AV_BLOCK", "HIGH_GRADE_OR_MOBITZ_II", "COMPLETE_HEART_BLOCK", "MOBITZ_II"},
    "COMPLETE_HEART_BLOCK": {"HIGH_GRADE_AV_BLOCK", "COMPLETE_HEART_BLOCK", "CHB"},
    "WPW_PATTERN": {"WPW_PATTERN", "WPW_PREEXCITATION", "WPW"},
    "RBBB": {"RBBB", "MIMIC_RBBB"},
    "MIMIC_RBBB": {"RBBB", "MIMIC_RBBB"},
    "LBBB": {"LBBB", "MIMIC_LBBB"},
    "MIMIC_LBBB": {"LBBB", "MIMIC_LBBB"},
    "LVH_RVH": {"LVH_RVH", "MIMIC_LVH_STRAIN", "LVH"},
    "MIMIC_LVH_STRAIN": {"LVH_RVH", "MIMIC_LVH_STRAIN", "LVH"},
    "ATRIAL_FIBRILLATION": {"ATRIAL_FIBRILLATION", "AFIB"},
    "ATRIAL_FLUTTER": {"ATRIAL_FLUTTER", "AFLUTTER"},
    "SVT_TACHYCARDIA": {"SVT_TACHYCARDIA", "SVT_NARROW", "SVT"},
    "SVT_NARROW": {"SVT_TACHYCARDIA", "SVT_NARROW", "SVT"},
    "VENTRICULAR_TACHYCARDIA": {"VENTRICULAR_TACHYCARDIA", "VT", "VTACH"},
    "FIRST_DEGREE_AV_BLOCK": {"FIRST_DEGREE_AV_BLOCK"},
    "SINUS_BRADYCARDIA": {"SINUS_BRADYCARDIA"},
    "SINUS_TACHYCARDIA": {"SINUS_TACHYCARDIA"},
    "PACEMAKER_RHYTHM": {"PACEMAKER_RHYTHM"},
    "LAFB_LPFB": {"LAFB_LPFB", "LAFB", "FASCICULAR_BLOCK"},
    "LAFB": {"LAFB_LPFB", "LAFB", "FASCICULAR_BLOCK"},
    "LONG_QT_OR_ECTOPY": {"LONG_QT_OR_ECTOPY", "LONG_QT", "PVC_ECTOPY"},
    "PVC_ECTOPY": {"PVC_ECTOPY", "LONG_QT_OR_ECTOPY"},
    "BRUGADA_TYPE_1": {"BRUGADA_TYPE_1", "BRUGADA"},
    "HYPERKALEMIA": {"HYPERKALEMIA"},
    "WELLENS_SYNDROME": {"WELLENS_SYNDROME"},
    "DE_WINTER_T_WAVES": {"DE_WINTER_T_WAVES"},
    "ACUTE_PERICARDITIS": {"ACUTE_PERICARDITIS"},
}


def post_ecg_local(url: str, img_path: Path, timeout: int = 120) -> Dict[str, Any]:
    boundary = uuid.uuid4().hex
    raw = img_path.read_bytes()
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{img_path.name}"\r\n'
        f"Content-Type: image/jpeg\r\n\r\n"
    ).encode() + raw + f"\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def load_serving_thresholds() -> Dict[str, Dict[str, float]]:
    """Load exact live serving thresholds from OVHcloud /opt/codeblue/vol JSONs."""
    mapping = {
        "v3_unified": ("/opt/codeblue/vol/outputs/v3_adapted_calibration.json", "class_thresholds"),
        "v4_stemi": ("/opt/codeblue/vol/models_v4/v4_stemi_nstemi_report.json", "thresholds"),
        "v4_rhythm": ("/opt/codeblue/vol/models_v4/v4_rhythm_conduction_report.json", "thresholds"),
        "v5_rare_er": ("/opt/codeblue/vol/models_v4/v5_rare_er_report.json", "thresholds"),
    }
    out: Dict[str, Dict[str, float]] = {}
    for m_name, (p_str, key) in mapping.items():
        p = Path(p_str)
        if p.exists():
            d = json.loads(p.read_text(encoding="utf-8"))
            out[m_name] = {k: float(v) for k, v in (d.get(key) or {}).items()}
    return out


def extract_gt_codes(case: Dict[str, Any]) -> Set[str]:
    codes: Set[str] = set()
    gt = case.get("ground_truth") or {}
    if isinstance(gt, dict):
        if gt.get("primary"):
            codes.add(str(gt["primary"]).upper())
        for c in gt.get("acceptable_codes") or []:
            codes.add(str(c).upper())
    elif isinstance(gt, str):
        codes.add(gt.upper())
    if str(case.get("cohort", "")).upper() == "NORMAL" and not codes:
        codes.add("NORMAL_SINUS_RHYTHM")
    return codes


def main() -> int:
    ap = argparse.ArgumentParser(description="Resumable Fold-10 Raw Probability Collector & Threshold Optimizer")
    ap.add_argument("--manifest", default="/opt/codeblue/repo/hf_ecg_space/eval_manifest.json")
    ap.add_argument("--api-url", default="http://127.0.0.1:8080/analyze-ecg")
    ap.add_argument("--out-jsonl", default="/opt/codeblue/vol/outputs/fold10_raw_probs.jsonl")
    ap.add_argument("--out-audit", default="/opt/codeblue/vol/outputs/proposed_thresholds_fold10_monotonic.json")
    ap.add_argument("--limit", type=int, default=0, help="Optional cap on number of cases (0 = all)")
    ap.add_argument("--min-samples", type=int, default=100)
    args = ap.parse_args()

    manifest_path = Path(args.manifest)
    base_dir = manifest_path.parent
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    cases: List[Dict[str, Any]] = manifest.get("cases") or manifest.get("items") or []
    if args.limit > 0:
        cases = cases[: args.limit]

    out_jsonl = Path(args.out_jsonl)
    out_jsonl.parent.mkdir(parents=True, exist_ok=True)

    done_ids: Set[str] = set()
    if out_jsonl.exists():
        for ln in out_jsonl.read_text(encoding="utf-8").splitlines():
            if ln.strip():
                try:
                    done_ids.add(str(json.loads(ln)["case_id"]))
                except Exception:
                    pass

    print(f"[SWEEP] Loaded {len(cases)} cases from {manifest_path.name}; already done: {len(done_ids)}", flush=True)
    t_start = time.time()

    with out_jsonl.open("a", encoding="utf-8") as fout:
        for idx, case in enumerate(cases, 1):
            cid = str(case.get("case_id") or f"CASE_{idx:04d}")
            if cid in done_ids:
                continue
            rel_img = case.get("image_path") or case.get("path") or ""
            img_path = Path(rel_img) if Path(rel_img).is_absolute() else (base_dir / rel_img)
            if not img_path.exists():
                print(f"[{idx}/{len(cases)}] SKIP missing {img_path}", flush=True)
                continue
            t0 = time.time()
            try:
                res = post_ecg_local(args.api_url, img_path)
                v3 = res.get("v3_unified") or {}
                v4 = res.get("v4_specialists") or {}
                probs = {
                    "v3_unified": v3.get("prob_map") or {},
                    "v4_stemi": (v4.get("stemi") or {}).get("probs_v4_stemi") or {},
                    "v4_rhythm": (v4.get("rhythm") or {}).get("probs_v4_rhythm") or {},
                    "v5_rare_er": (v4.get("rare_er") or {}).get("probs_v5_rare_er") or {},
                }
                gt_codes = sorted(extract_gt_codes(case))
                row = {
                    "case_id": cid,
                    "cohort": case.get("cohort"),
                    "gt_codes": gt_codes,
                    "ok": bool(res.get("ok")),
                    "bypass": bool(res.get("bypass_clinical_cards")),
                    "elapsed_s": round(time.time() - t0, 2),
                    "probs": probs,
                }
                fout.write(json.dumps(row) + "\n")
                fout.flush()
                print(f"[{idx}/{len(cases)}] {cid} ok={row['ok']} bypass={row['bypass']} ({row['elapsed_s']}s)", flush=True)
            except Exception as exc:
                print(f"[{idx}/{len(cases)}] {cid} ERROR: {exc}", flush=True)

    # Convert JSONL -> Fold-9/10 schema expected by audit_and_optimize_thresholds.py
    fold_records: List[Dict[str, Any]] = []
    for ln in out_jsonl.read_text(encoding="utf-8").splitlines():
        if not ln.strip():
            continue
        r = json.loads(ln)
        if not r.get("ok") or r.get("bypass"):
            continue
        gt_set = set(r.get("gt_codes") or [])
        y_true: Dict[str, int] = {}
        for m_probs in (r.get("probs") or {}).values():
            for cls_name in m_probs.keys():
                aliases = CANONICAL_ALIASES.get(cls_name, {cls_name})
                y_true[cls_name] = 1 if (gt_set & aliases) else 0
        fold_records.append({"case_id": r["case_id"], "y_true": y_true, "probs": r["probs"]})

    fold_json_path = out_jsonl.with_suffix(".fold10_input.json")
    fold_json_path.write_text(json.dumps(fold_records), encoding="utf-8")

    thr_path = out_jsonl.with_suffix(".current_thresholds.json")
    thr_path.write_text(json.dumps(load_serving_thresholds(), indent=2), encoding="utf-8")

    auditor = Path(__file__).with_name("audit_and_optimize_thresholds.py")
    cmd = [
        sys.executable,
        str(auditor),
        "--fold9-json", str(fold_json_path),
        "--current-thresholds", str(thr_path),
        "--out-json", str(args.out_audit),
        "--min-samples", str(args.min_samples),
    ]
    print(f"\n[SWEEP] Completed {len(fold_records)} valid cases in {(time.time()-t_start)/60:.1f} min. Running auditor...", flush=True)
    proc = subprocess.run(cmd, check=False)
    return proc.returncode


if __name__ == "__main__":
    raise SystemExit(main())
