"""
Validation of the AV-block detector against real PTB-XL recordings.

Every 2AVB and 3AVB record in PTB-XL is included, plus a seeded sample of 1AVB, NORM and sinus-rhythm
records (the manifest records exactly which). Each 500 Hz recording is decimated to 250 Hz, the rate a
photographed 12-lead is measured at, and lead II is handed to the detector.

Usage:
  python3 hf_ecg_space/eval_av_block.py /tmp/ptbxl/manifest.json /tmp/ptbxl/data500 [--dump out.json]
"""
from __future__ import annotations

import json
import os
import sys
from collections import Counter, defaultdict
from typing import Dict, List, Optional

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from av_block_detector import analyze_av_multilead, grade_av_block  # noqa: E402
from wfdb_read import decimate_to, lead_index, read_record  # noqa: E402

GRADES = ["3AVB", "2AVB", "1AVB", "NORMAL"]


def truth_of(codes: Dict[str, float]) -> str:
    if "3AVB" in codes:
        return "3AVB"
    if "2AVB" in codes:
        return "2AVB"
    if "1AVB" in codes:
        return "1AVB"
    if "NORM" in codes or "SR" in codes:
        return "NORMAL"
    return "OTHER"


def record_path(data_dir: str, filename_lr: str) -> str:
    rel = filename_lr.replace("records100/", "").replace("_lr", "_hr")
    return os.path.join(data_dir, rel)


def main() -> int:
    manifest_path = sys.argv[1] if len(sys.argv) > 1 else "/tmp/ptbxl/manifest.json"
    data_dir = sys.argv[2] if len(sys.argv) > 2 else "/tmp/ptbxl/data500"
    manifest = json.load(open(manifest_path))
    rows = []
    skipped = []
    for rec in manifest:
        codes = {k: float(v) for k, v in rec["scp_codes"].items()}
        truth = truth_of(codes)
        if truth == "OTHER":
            continue
        path = record_path(data_dir, rec["filename_lr"])
        if not os.path.exists(path + ".hea"):
            skipped.append((rec["ecg_id"], "missing file"))
            continue
        try:
            r = read_record(path)
        except Exception as exc:
            skipped.append((rec["ecg_id"], f"read error: {exc}"))
            continue
        sig = r["sig_mv"]
        leads = list(r["leads"])
        fs = float(r["fs"])
        sig, fs = decimate_to(sig, fs, 250.0)
        idx = lead_index(leads, "II")
        m = analyze_av_multilead(sig, fs, leads)
        g = grade_av_block(m)
        rows.append(
            {
                "ecg_id": rec["ecg_id"],
                "truth": truth,
                "pred": g.get("grade"),
                "note": g.get("note", ""),
                "measurable": m.get("measurable"),
                "p_in_template": m.get("p_in_template"),
                "p_bumps": m.get("p_bumps"),
                "train_f1": m.get("train_f1"),
                "qrs_rate": m.get("qrs_rate_bpm"),
                "pp": m.get("pp_s"),
                "p_rate": m.get("p_rate_bpm"),
                "pp_cv": m.get("pp_cv"),
                "ratio": m.get("p_qrs_ratio"),
                "pr_median": m.get("pr_median_ms"),
                "pr_sd": m.get("pr_sd_ms"),
                "pr_beats": m.get("pr_beats"),
                "dissociation": m.get("av_dissociation"),
                "phase_spread": m.get("phase_spread"),
                "rr_cv": m.get("rr_cv"),
                "rr_ratio": m.get("rr_pattern_ratio"),
                "n_beats": m.get("n_beats"),
                "n_leads_usable": m.get("n_leads_usable"),
                "lead": m.get("lead"),
            }
        )

    if len(sys.argv) > 3 and sys.argv[3] == "--dump":
        json.dump(rows, open(sys.argv[4], "w"), indent=1)

    def norm(p: Optional[str]) -> str:
        return p if p in GRADES else "NORMAL"

    matrix = defaultdict(Counter)
    for r in rows:
        matrix[r["truth"]][norm(r["pred"])] += 1

    print(f"records evaluated: {len(rows)}   skipped: {len(skipped)}")
    if skipped:
        print("skipped:", skipped[:10])
    print()
    print("truth \\ pred".ljust(14) + "".join(g.rjust(9) for g in GRADES))
    for t in GRADES:
        counts = matrix.get(t, Counter())
        total = sum(counts.values())
        print(t.ljust(14) + "".join(str(counts.get(g, 0)).rjust(9) for g in GRADES) + f"   (n={total})")
    print()

    for g in GRADES:
        tp = matrix.get(g, Counter()).get(g, 0)
        fn = sum(matrix.get(g, Counter()).values()) - tp
        fp = sum(matrix.get(t, Counter()).get(g, 0) for t in GRADES if t != g)
        tn = len(rows) - tp - fn - fp
        sens = tp / (tp + fn) if (tp + fn) else float("nan")
        spec = tn / (tn + fp) if (tn + fp) else float("nan")
        print(f"{g}: sensitivity {sens:.2f} ({tp}/{tp + fn})   specificity {spec:.2f} ({tn}/{tn + fp})")

    # Where the detector had nothing to work with.
    no_p = [r for r in rows if not r["measurable"]]
    print(f"\nabstained (P not measurable): {len(no_p)} records")
    for r in no_p[:10]:
        print(f"   {r['ecg_id']} truth={r['truth']} beats={r['n_beats']} note={r['note']}")

    print("\nmisclassified:")
    for r in rows:
        if norm(r["pred"]) != r["truth"]:
            print(
                f"   {r['ecg_id']} truth={r['truth']} pred={norm(r['pred'])} ratio={r['ratio']} "
                f"pr={r['pr_median']} sd={r['pr_sd']} bumps={r['p_bumps']} f1={r['train_f1']} qrs_rate={r['qrs_rate']} diss={r['dissociation']} spread={r['phase_spread']} "
                f"p_rate={r['p_rate']} pp={r['pp']} rr_cv={r['rr_cv']} beats={r['n_beats']}"
            )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
