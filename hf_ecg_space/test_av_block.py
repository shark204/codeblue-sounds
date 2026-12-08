"""
Unit checks for hf_ecg_space/av_block_detector.py on synthetic traces with known P-wave timing.

The validation against real recordings is hf_ecg_space/eval_av_block.py (PTB-XL). These checks are the
other half: on a trace where the P waves are exactly where the generator put them, the detector has to
find them, measure the PR it was given, count the P:QRS ratio it was given, and refuse to call a normal
rhythm a block. A detector that cannot pass this cannot be trusted on a photograph.

Run: python3 hf_ecg_space/test_av_block.py
"""
from __future__ import annotations

import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from av_block_detector import (  # noqa: E402
    analyze_av_conduction,
    analyze_av_multilead,
    find_r_peaks,
    grade_av_block,
)

FS = 250.0
DURATION = 10.0
LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]
P_AMP = {"I": 0.09, "II": 0.14, "III": 0.07, "aVR": -0.08, "aVL": 0.05, "aVF": 0.10,
         "V1": 0.10, "V2": 0.07, "V3": 0.05, "V4": 0.05, "V5": 0.06, "V6": 0.07}


def bump(out: np.ndarray, centre_s: float, width_s: float, amp: float) -> None:
    half = max(1, int(round((width_s / 2) * FS)))
    c = int(round(centre_s * FS))
    for i in range(-half, half + 1):
        idx = c + i
        if 0 <= idx < out.size:
            out[idx] += amp * (0.5 + 0.5 * np.cos(np.pi * i / half))


def render(qrs_bpm: float, p_bpm: float, pr_ms: float, two_to_one: bool = False, dissociated: bool = False):
    n = int(DURATION * FS)
    rr = 60.0 / qrs_bpm
    pp = 60.0 / p_bpm
    qrs_times = []
    t = 0.7
    while t < DURATION - 0.3:
        qrs_times.append(t)
        t += rr
    p_times = []
    if dissociated:
        tp = 0.30
        while tp < DURATION - 0.3:
            p_times.append(tp)
            tp += pp
    elif two_to_one:
        for q in qrs_times:
            p_times.append(q - pr_ms / 1000.0)
            p_times.append(q - pr_ms / 1000.0 - pp)
        p_times.sort()
    else:
        p_times = [q - pr_ms / 1000.0 for q in qrs_times]

    rng = np.random.default_rng(7)
    leads = []
    for name in LEADS:
        sig = np.zeros(n, dtype=np.float64)
        for q in qrs_times:
            bump(sig, q, 0.05, 1.0)
            bump(sig, q + 0.045, 0.04, -0.18)
            bump(sig, q + 0.28, 0.20, -0.10 if name == "V1" else 0.22)
        for p in p_times:
            if 0.05 < p < DURATION - 0.05:
                bump(sig, p, 0.09, P_AMP[name])
        sig += rng.normal(0.0, 0.012, n)
        leads.append(sig)
    matrix = np.stack(leads, axis=1)
    return matrix, qrs_times, p_times


def check(name: str, ok: bool, detail: str) -> bool:
    print(f"{'PASS' if ok else 'FAIL'}  {name}: {detail}")
    return ok


def main() -> int:
    fails = 0

    # 1. R peaks on a clean 70 bpm trace.
    matrix, qrs_times, _ = render(70, 70, 160)
    peaks = find_r_peaks(matrix[:, 1], FS)
    fails += 0 if check("r_peaks", abs(peaks.size - len(qrs_times)) <= 1, f"{peaks.size} beats, expected {len(qrs_times)}") else 1

    # 2. Normal PR: measured close to 160 ms, no block.
    m = grade_av_block(analyze_av_multilead(matrix, FS, LEADS))
    pr = m.get("pr_median_ms")
    ok = pr is not None and abs(float(pr) - 160) <= 25 and m.get("grade") is None
    fails += 0 if check("normal_pr", ok, f"PR {pr} ms (expected ~160), grade {m.get('grade')}") else 1

    # 3. First-degree: 260 ms PR is measured and graded.
    matrix, _, _ = render(70, 70, 260)
    m = grade_av_block(analyze_av_multilead(matrix, FS, LEADS))
    pr = m.get("pr_median_ms")
    ok = pr is not None and abs(float(pr) - 260) <= 30 and m.get("grade") == "1AVB"
    fails += 0 if check("first_degree", ok, f"PR {pr} ms (expected ~260), grade {m.get('grade')}") else 1

    # 4. 2:1 block: the atrial rate is twice the ventricular rate and the phase does not drift.
    matrix, _, _ = render(46, 92, 200, two_to_one=True)
    m = grade_av_block(analyze_av_multilead(matrix, FS, LEADS))
    ratio = m.get("p_qrs_ratio")
    ok = ratio is not None and 1.7 <= float(ratio) <= 2.3 and m.get("av_dissociation") is False and m.get("grade") == "2AVB"
    fails += 0 if check("second_degree_2_to_1", ok, f"ratio {ratio}, dissociation {m.get('av_dissociation')}, grade {m.get('grade')}") else 1

    # 5. Complete block: P waves march through the QRS, so the phase sweeps.
    matrix, _, _ = render(40, 100, 200, dissociated=True)
    m = grade_av_block(analyze_av_multilead(matrix, FS, LEADS))
    ratio = m.get("p_qrs_ratio")
    spread = m.get("phase_spread")
    ok = ratio is not None and float(ratio) >= 1.25 and m.get("av_dissociation") is True and m.get("grade") == "3AVB"
    fails += 0 if check("third_degree", ok, f"ratio {ratio}, spread {spread}, dissociation {m.get('av_dissociation')}, grade {m.get('grade')}") else 1

    # 6. A single lead must agree with the 12-lead aggregate on lead II.
    one = grade_av_block(analyze_av_conduction(matrix[:, 1], FS))
    ok = one.get("grade") == m.get("grade")
    fails += 0 if check("single_lead_agrees", ok, f"lead II grade {one.get('grade')} vs multilead {m.get('grade')}") else 1

    # 7. Noise floor: a flat trace with noise only must not produce a rhythm.
    flat = np.random.default_rng(3).normal(0.0, 0.01, (int(DURATION * FS), 12))
    m2 = analyze_av_multilead(flat, FS, LEADS)
    ok = not m2.get("measurable") or (m2.get("p_qrs_ratio") or 0) < 1.25
    fails += 0 if check("noise_only", ok, f"measurable {m2.get('measurable')}, ratio {m2.get('p_qrs_ratio')}") else 1

    total = 7
    print(f"\n{total - fails}/{total} checks pass")
    return 1 if fails else 0


if __name__ == "__main__":
    raise SystemExit(main())
