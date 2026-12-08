"""
Unit tests for the waveform measurement chain: ink patch -> trace -> measurements.

These run without torch, cv2 or a model checkpoint, so the measurement layer can be proven on its own.
They are the server-side counterpart of hf_ecg_space/ecg_waveform_e2e.ts, which proves the same numbers
reach the rule layer in TypeScript.

Run: python3 hf_ecg_space/test_waveform_metrics.py
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))

from waveform_metrics import (  # noqa: E402
    detect_r_peaks,
    ectopy_from_rr,
    measure_leads_from_ink,
    rr_metrics,
    st_at_j60,
    trace_from_ink_patch,
)

PX_PER_MM = 10.0
SPEED = 25.0
FS = PX_PER_MM * SPEED  # 250 samples per second
DURATION = 10.0


def beat_positions(hr_bpm: float, jitter=None) -> list:
    jitter = jitter or []
    rr = 60.0 / hr_bpm
    peaks, t, k = [], 0.6, 0
    while t < DURATION - 0.6:
        peaks.append(t)
        t += rr * (jitter[k % len(jitter)] if jitter else 1.0)
        k += 1
    return peaks


def render_mm(peaks_sec, st_mm=0.0, r_mm=8.0, s_mm=2.0, t_mm=2.0) -> np.ndarray:
    """A clean ECG trace in millimetres, same template as the TypeScript end-to-end suite."""
    n = int(DURATION * FS)
    out = np.zeros(n, dtype=np.float64)
    rr = (peaks_sec[1] - peaks_sec[0]) if len(peaks_sec) > 1 else 0.8
    t_end = max(0.2, min(0.4, 0.4 * np.sqrt(rr) - 0.04))
    for p_sec in peaks_sec:
        p = int(round(p_sec * FS))
        for i in range(-int(0.12 * FS), int(0.42 * FS) + 1):
            idx = p + i
            if idx < 0 or idx >= n:
                continue
            dt = i / FS
            v = 0.0
            if -0.2 <= dt <= -0.12:
                v += 0.6 * np.sin(((dt + 0.2) / 0.08) * np.pi)
            if -0.04 <= dt <= 0:
                v += r_mm * ((dt + 0.04) / 0.04)
            elif 0 < dt <= 0.02:
                v += r_mm - (r_mm + s_mm) * (dt / 0.02)
            elif 0.02 < dt <= 0.04:
                v += -s_mm + s_mm * ((dt - 0.02) / 0.02)
            elif 0.04 < dt <= 0.16:
                v += st_mm
            if 0.16 <= dt <= t_end:
                v += t_mm * np.sin(((dt - 0.16) / (t_end - 0.16)) * np.pi)
            out[idx] += v
    return out


def to_ink(sig_mm: np.ndarray) -> np.ndarray:
    """Draw a trace as a dark 2-pixel line on a light background (already grid-free).

    The patch is tall enough to hold the tallest excursion, because a cropped lead ROI in a real 12-lead
    scan is sized to its own trace the same way: a patch that clips the R wave measures a clipped R.
    """
    span = float(np.max(np.abs(sig_mm))) if sig_mm.size else 1.0
    height_px = int(max(120, 2 * span * PX_PER_MM + 60))
    ink = np.zeros((height_px, sig_mm.size), dtype=np.float32)
    base = height_px / 2.0
    y = base - sig_mm * PX_PER_MM
    for cx in range(sig_mm.size):
        y0 = int(round(y[cx]))
        for dy in (0, 1):
            yy = y0 + dy
            if 0 <= yy < height_px:
                ink[yy, cx] = 220.0
    return ink


def check(label: str, got, want, tol: float) -> bool:
    ok = got is not None and abs(float(got) - float(want)) <= tol
    print(f"{'PASS' if ok else 'FAIL'}  {label}: got {got} want {want} +-{tol}")
    return ok


def main() -> int:
    fails = 0

    # 1. Trace extraction round trip.
    peaks = beat_positions(80)
    sig = render_mm(peaks, st_mm=0.0, r_mm=9.0, s_mm=2.0)
    ink = to_ink(sig)
    recovered = trace_from_ink_patch(ink)
    ok = recovered is not None and recovered.size == sig.size
    print(f"{'PASS' if ok else 'FAIL'}  trace extracted ({0 if recovered is None else recovered.size} samples)")
    fails += 0 if ok else 1

    if recovered is not None:
        detected = detect_r_peaks(recovered, FS)
        ok = abs(len(detected) - len(peaks)) <= 1
        print(f"{'PASS' if ok else 'FAIL'}  R peaks: detected {len(detected)}, rendered {len(peaks)}")
        fails += 0 if ok else 1

        st = st_at_j60(recovered / PX_PER_MM, detected, FS, 90)
        fails += 0 if check("ST at J+60 on a normal trace (mm)", st, 0.0, 0.5) else 1

    # 2. Known ST elevation and depression survive the pixel round trip.
    for want_st, label in ((2.0, "STE"), (-2.0, "STD")):
        pk = beat_positions(85)
        s_mm = render_mm(pk, st_mm=want_st, r_mm=8.0, s_mm=2.0)
        r_ink = to_ink(s_mm)
        r_sig = trace_from_ink_patch(r_ink)
        det = detect_r_peaks(r_sig, FS)
        got = st_at_j60(r_sig / PX_PER_MM, det, FS, 90)
        fails += 0 if check(f"{label} at J+60 (mm)", got, want_st, 0.5) else 1

    # 3. Voltages and the Sokolow-Lyon sum.
    pk = beat_positions(78)
    patches = {
        "II": to_ink(render_mm(pk, r_mm=9.0, s_mm=1.0)),
        "V1": to_ink(render_mm(pk, r_mm=3.0, s_mm=22.0, t_mm=-1.0)),
        "V5": to_ink(render_mm(pk, r_mm=27.0, s_mm=3.0)),
    }
    out = measure_leads_from_ink(patches, PX_PER_MM, SPEED, qrs_ms=100)
    ok = bool(out) and "V5" in out.get("r_mm", {})
    print(f"{'PASS' if ok else 'FAIL'}  measurement block produced: {sorted(out.get('leads_measured', []))}")
    fails += 0 if ok else 1
    if ok:
        fails += 0 if check("R in V5 (mm)", out["r_mm"].get("V5"), 27.0, 0.6) else 1
        fails += 0 if check("S in V1 (mm)", out["s_mm"].get("V1"), 22.0, 0.6) else 1
        fails += 0 if check("R in II (mm)", out["r_mm"].get("II"), 9.0, 0.6) else 1
        sokolow = (out["s_mm"].get("V1") or 0) + (out["r_mm"].get("V5") or 0)
        ok = sokolow >= 35
        print(f"{'PASS' if ok else 'FAIL'}  Sokolow-Lyon S_V1 + R_V5 = {sokolow:.1f} mm (>= 35 is LVH territory)")
        fails += 0 if ok else 1
        ok = out.get("rr_cv") is not None and out["rr_cv"] < 0.06
        print(f"{'PASS' if ok else 'FAIL'}  regular rhythm RR CV = {out.get('rr_cv')} (< 0.06)")
        fails += 0 if ok else 1
        ok = out.get("ectopy_pattern") is None
        print(f"{'PASS' if ok else 'FAIL'}  no ectopy on a regular rhythm: {out.get('ectopy_pattern')}")
        fails += 0 if ok else 1

    # 4. Bigeminy from the RR series, and a sinus pause that must NOT read as ectopy.
    bigeminy = []
    for _ in range(5):
        bigeminy += [0.62, 1.38]
    got = ectopy_from_rr(bigeminy)
    ok = got["pattern"] == "bigeminy"
    print(f"{'PASS' if ok else 'FAIL'}  alternating short-long RR -> {got['pattern']} (want bigeminy)")
    fails += 0 if ok else 1

    pause = [1.0, 1.0, 1.0, 1.0, 2.0, 1.0, 1.0, 1.0]
    got = ectopy_from_rr(pause)
    ok = got["pattern"] is None
    print(f"{'PASS' if ok else 'FAIL'}  single sinus pause -> {got['pattern']} (want none)")
    fails += 0 if ok else 1

    # 5. RR statistics.
    rr = rr_metrics([int(round(t * FS)) for t in beat_positions(60)], FS)
    ok = rr["n_beats"] >= 8 and rr["rr_cv"] is not None and rr["rr_cv"] < 0.05
    print(f"{'PASS' if ok else 'FAIL'}  RR metrics: {rr['n_beats']} beats, CV {rr['rr_cv']}, max ratio {rr['max_rr_ratio']}")
    fails += 0 if ok else 1

    total = 14
    print(f"\n{total - fails}/{total} checks pass")
    return 0 if fails == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
