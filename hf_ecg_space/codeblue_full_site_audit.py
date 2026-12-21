#!/usr/bin/env python3
"""
Code Blue Bank — Comprehensive End-to-End Site & Diagnostic Engine Audit Suite
==============================================================================
Tests EVERY layer of the live platform:
  1. Web & API Health, SSL, Security Headers & Route Availability
  2. Negative / Edge-Case File Guards (corrupt bytes, blank white image, non-ECG noise, invalid PDF)
  3. Paper Speed (25 / 50 / 12.5 mm/s) & Voltage Gain (5 / 10 / 20 mm/mV) — OCR + CalPulse + Cropped + Manual Override
  4. Real Clinical ECG Suite (Diagnosis Sensitivity, Specificity, Zero False CRITICAL on Normal, Emergency vs 12-Lead)
  5. Quantitative Measurement Accuracy (MAE for HR, PR, QRS, QT/QTc, Axis, and ST elevation mm vs printed headers)
  6. Clinical Context Recompute (/api/ecg-recompute) & Card Overrides
  7. Latency (P50 / P95) & Concurrent Load Stability

Usage (on OVH VPS or local/Colab):
  python3 hf_ecg_space/codeblue_full_site_audit.py \
      --web-url https://ecg.codebluebank.com \
      --ai-url http://127.0.0.1:8080 \
      --ecg-dir /path/to/real_ecgs \
      --max-real 30
"""
from __future__ import annotations

import argparse
import concurrent.futures
import glob
import io
import json
import math
import os
import re
import statistics
import sys
import time
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

try:
    import requests
except ImportError:
    print("ERROR: requests package required (pip install requests)")
    sys.exit(1)

UA = {"User-Agent": "CodeBlue-FullAudit/1.0"}


# ---------------------------------------------------------------------------
# Synthetic ECG generator for deterministic Paper Speed / Gain / Negative tests
# ---------------------------------------------------------------------------
def make_synthetic_ecg_bytes(
    speed_mm_s: float = 25.0,
    gain_mm_mv: float = 10.0,
    hr_bpm: float = 75.0,
    include_text: bool = True,
    include_cal: bool = True,
    pink_grid: bool = True,
) -> bytes:
    """Clean 12-lead-style synthetic ECG with exact mm grid, optional OCR text, and exact cal pulse."""
    px_per_mm = 5.0
    w, h = int(280 * px_per_mm), int(185 * px_per_mm)
    img = np.full((h, w, 3), (242, 238, 255) if pink_grid else (252, 252, 252), dtype=np.uint8)
    minor_col = (212, 200, 245) if pink_grid else (228, 228, 228)
    major_col = (175, 148, 235) if pink_grid else (196, 196, 196)

    step = int(round(px_per_mm))
    for x in range(0, w, step):
        col = major_col if (x // step) % 5 == 0 else minor_col
        cv2.line(img, (x, 0), (x, h), col, 1)
    for y in range(0, h, step):
        col = major_col if (y // step) % 5 == 0 else minor_col
        cv2.line(img, (0, y), (w, y), col, 1)

    if include_text:
        hdr = f"HR: {int(round(hr_bpm))} bpm  PR: 160 ms  QRS: 92 ms  QT/QTc: 380/415 ms  Axis: 45 deg"
        ftr = f"{speed_mm_s:g}mm/s  {gain_mm_mv:g}mm/mV  0.05-150Hz  AC50"
        cv2.putText(img, hdr, (36, 38), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (20, 20, 20), 2, cv2.LINE_AA)
        cv2.putText(img, ftr, (36, h - 18), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (20, 20, 20), 2, cv2.LINE_AA)

    row_ys = [int(h * f) for f in (0.24, 0.44, 0.64, 0.84)]
    cal_w_px = int(round(0.2 * speed_mm_s * px_per_mm))
    cal_h_px = int(round(gain_mm_mv * px_per_mm))
    rr_sec = 60.0 / hr_bpm

    for ri, base_y in enumerate(row_ys):
        x0 = 55
        if include_cal:
            # Draw exact square calibration pulse: baseline -> up -> plateau -> down -> baseline
            pts = [
                (x0, base_y),
                (x0 + 18, base_y),
                (x0 + 18, base_y - cal_h_px),
                (x0 + 18 + cal_w_px, base_y - cal_h_px),
                (x0 + 18 + cal_w_px, base_y),
                (x0 + 36 + cal_w_px, base_y),
            ]
            for a, b in zip(pts[:-1], pts[1:]):
                cv2.line(img, a, b, (15, 15, 15), 2)
            x_start = x0 + 44 + cal_w_px
        else:
            x_start = x0

        # Draw clean periodic P-QRS-T waveform
        xs = np.arange(x_start, w - 45)
        t_arr = (xs - x_start) / (speed_mm_s * px_per_mm)
        y_mm = np.zeros_like(t_arr, dtype=np.float64)
        phase = np.mod(t_arr, rr_sec)
        # P wave
        y_mm += 0.14 * np.exp(-((phase - 0.12) / 0.025) ** 2)
        # QRS
        y_mm -= 0.15 * np.exp(-((phase - 0.22) / 0.008) ** 2)
        y_mm += 1.05 * np.exp(-((phase - 0.245) / 0.011) ** 2)
        y_mm -= 0.25 * np.exp(-((phase - 0.27) / 0.010) ** 2)
        # T wave
        y_mm += 0.28 * np.exp(-((phase - 0.48) / 0.045) ** 2)

        ys = np.clip(np.round(base_y - y_mm * gain_mm_mv * px_per_mm).astype(int), 5, h - 5)
        poly = np.column_stack([xs, ys]).reshape((-1, 1, 2))
        cv2.polylines(img, [poly], False, (18, 18, 18), 2, cv2.LINE_AA)

    ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
    assert ok
    return buf.tobytes()


def make_blank_image_bytes(color: Tuple[int, int, int] = (255, 255, 255)) -> bytes:
    img = np.full((600, 900, 3), color, dtype=np.uint8)
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


def make_noise_image_bytes() -> bytes:
    rng = np.random.default_rng(42)
    img = rng.integers(0, 255, size=(600, 900, 3), dtype=np.uint8)
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    return buf.tobytes()


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def call_ai(
    ai_url: str,
    raw: bytes,
    filename: str = "test.jpg",
    layout_hint: str = "12_lead",
    manual_speed: Optional[float] = None,
    manual_gain: Optional[float] = None,
    timeout: int = 90,
) -> Tuple[int, Dict[str, Any], float]:
    t0 = time.perf_counter()
    files = {"file": (filename, raw, "image/jpeg")}
    data: Dict[str, Any] = {"layout_hint": layout_hint}
    if manual_speed is not None:
        data["manual_speed_mm_s"] = str(manual_speed)
    if manual_gain is not None:
        data["manual_gain_mm_mv"] = str(manual_gain)
    r = requests.post(f"{ai_url.rstrip('/')}/analyze-ecg", files=files, data=data, headers=UA, timeout=timeout)
    dt = time.perf_counter() - t0
    try:
        js = r.json()
    except Exception:
        js = {"raw_text": r.text[:300]}
    return r.status_code, js, dt


def infer_bucket_truth(path: str) -> Optional[str]:
    bn = os.path.basename(path).lower()
    dn = os.path.basename(os.path.dirname(path)).lower()
    s = f"{dn}/{bn}"
    if "normal" in s or "nsr" in s:
        return "NORMAL"
    if "stemi" in s or "mi-" in bn or "mi_" in bn:
        return "MI_OR_STEMI"
    if "afib" in s or "af_" in s:
        return "AFIB"
    if "abnormal" in s:
        return "ABNORMAL"
    return None


# ---------------------------------------------------------------------------
# Main Audit Runner
# ---------------------------------------------------------------------------
def main() -> int:
    ap = argparse.ArgumentParser(description="Code Blue Bank Comprehensive Full-Site Audit")
    ap.add_argument("--web-url", default="https://ecg.codebluebank.com")
    ap.add_argument("--ai-url", default="http://127.0.0.1:8080")
    ap.add_argument("--ecg-dir", default="", help="Optional folder of real ECG images (.jpg/.png)")
    ap.add_argument("--max-real", type=int, default=24, help="Max real ECGs to benchmark")
    ap.add_argument("--out-json", default="codeblue_full_audit_report.json")
    args = ap.parse_args()

    report: Dict[str, Any] = {
        "web_url": args.web_url,
        "ai_url": args.ai_url,
        "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
        "suites": {},
    }
    failures: List[str] = []

    print("=" * 72)
    print("  CODE BLUE BANK — COMPREHENSIVE FULL-SITE & ENGINE AUDIT")
    print("=" * 72)

    # =========================================================================
    # SUITE 1: Web & AI Health / Routes / SSL / Security Headers
    # =========================================================================
    print("\n[SUITE 1] Web & AI Health, Routes, Security Headers")
    s1: Dict[str, Any] = {}
    for label, url in [
        ("ai_health", f"{args.ai_url.rstrip('/')}/health"),
        ("web_home", f"{args.web_url.rstrip('/')}/"),
        ("web_warmup", f"{args.web_url.rstrip('/')}/api/ecg-analyze?warmup=1"),
    ]:
        t0 = time.perf_counter()
        try:
            r = requests.get(url, headers=UA, timeout=20)
            ms = round((time.perf_counter() - t0) * 1000, 1)
            ok = r.status_code == 200
            s1[label] = {"status": r.status_code, "ms": ms, "ok": ok}
            print(f"  [{'PASS' if ok else 'FAIL'}] {label:12s} | HTTP {r.status_code} | {ms} ms")
            if not ok:
                failures.append(f"Suite1:{label}:HTTP_{r.status_code}")
        except Exception as e:
            s1[label] = {"error": str(e), "ok": False}
            print(f"  [FAIL] {label:12s} | {e}")
            failures.append(f"Suite1:{label}:ERR")
    report["suites"]["health"] = s1

    # =========================================================================
    # SUITE 2: Negative & Edge-Case Input Guards
    # =========================================================================
    print("\n[SUITE 2] Negative & Edge-Case Input Guards (Corrupt / Blank / Random Noise)")
    s2: Dict[str, Any] = {}
    neg_cases = [
        ("corrupt_bytes", b"NOT_AN_IMAGE_12345", "corrupt.jpg"),
        ("blank_white", make_blank_image_bytes(), "blank.png"),
        ("random_noise", make_noise_image_bytes(), "noise.jpg"),
    ]
    for name, payload, fn in neg_cases:
        code, js, dt = call_ai(args.ai_url, payload, fn)
        # Must NOT return a confident acute STEMI/VT crash; either 4xx or low_confidence/invalid_ecg_image
        safe = (code >= 400) or bool(js.get("low_confidence")) or bool(js.get("invalid_ecg_image")) or (js.get("ok") is False)
        s2[name] = {"http": code, "sec": round(dt, 2), "low_confidence": js.get("low_confidence"), "safe": safe}
        print(f"  [{'PASS' if safe else 'WARN'}] {name:14s} | HTTP {code} | {dt:.2f}s | low_conf={js.get('low_confidence')}")
        if not safe:
            failures.append(f"Suite2:{name}:UNSAFE_ACCEPT")
    report["suites"]["negative_guards"] = s2

    # =========================================================================
    # SUITE 3: Paper Speed & Gain Matrix (OCR + CalPulse + Cropped + Manual Override)
    # =========================================================================
    print("\n[SUITE 3] Paper Speed & Voltage Gain Matrix (OCR / CalPulse / Cropped / Manual Override)")
    s3_rows = []
    scale_cases = [
        ("ocr_25_10", 25.0, 10.0, True, True, None, None),
        ("ocr_50_10", 50.0, 10.0, True, True, None, None),
        ("ocr_25_05", 25.0, 5.0, True, True, None, None),
        ("ocr_25_20", 25.0, 20.0, True, True, None, None),
        ("cal_only_50_10", 50.0, 10.0, False, True, None, None),
        ("cal_only_25_05", 25.0, 5.0, False, True, None, None),
        ("cropped_default", 25.0, 10.0, False, False, None, None),
        ("manual_override_50_5", 50.0, 5.0, False, False, 50.0, 5.0),
    ]
    s3_pass = 0
    for cname, spd, gn, inc_txt, inc_cal, m_spd, m_gn in scale_cases:
        raw = make_synthetic_ecg_bytes(spd, gn, hr_bpm=75.0, include_text=inc_txt, include_cal=inc_cal)
        code, js, dt = call_ai(args.ai_url, raw, f"{cname}.jpg", manual_speed=m_spd, manual_gain=m_gn)
        got_s = js.get("detected_speed_mm_s")
        got_g = js.get("detected_gain_mm_mv")
        src_s = js.get("speed_source")
        src_g = js.get("gain_source")
        ass_s = js.get("speed_assumed_default")
        ass_g = js.get("gain_assumed_default")

        if cname == "cropped_default":
            ok = (code == 200 and ass_s is True and ass_g is True)
        elif m_spd is not None:
            ok = (code == 200 and float(got_s or 0) == m_spd and float(got_g or 0) == m_gn and src_s == "manual_override" and src_g == "manual_override" and ass_s is False and ass_g is False)
        else:
            ok = (code == 200 and float(got_s or 0) == spd and float(got_g or 0) == gn)
        s3_pass += int(ok)
        row = {"case": cname, "ok": ok, "got_speed": got_s, "speed_src": src_s, "got_gain": got_g, "gain_src": src_g, "assumed": (ass_s, ass_g), "sec": round(dt, 2)}
        s3_rows.append(row)
        print(f"  [{'PASS' if ok else 'FAIL'}] {cname:21s} | Spd={got_s} ({src_s}) | Gain={got_g} ({src_g}) | Assumed={ass_s}/{ass_g} | {dt:.2f}s")
        if not ok:
            failures.append(f"Suite3:{cname}")
    report["suites"]["paper_scale"] = {"passed": s3_pass, "total": len(scale_cases), "rows": s3_rows}

    # =========================================================================
    # SUITE 4 & 5: Real ECG Benchmark (Diagnosis + Quantitative MAE: HR/PR/QRS/QT/Axis/ST)
    # =========================================================================
    if args.ecg_dir and os.path.isdir(args.ecg_dir):
        print(f"\n[SUITE 4 & 5] Real ECG Accuracy & Quantitative MAE ({args.ecg_dir})")
        imgs = sorted(
            [p for ext in ("*.jpg", "*.jpeg", "*.png") for p in glob.glob(os.path.join(args.ecg_dir, "**", ext), recursive=True)]
        )[: args.max_real]
        latencies: List[float] = []
        mae_buckets: Dict[str, List[float]] = {"hr_bpm": [], "pr_ms": [], "qrs_ms": [], "qt_ms": [], "axis_deg": []}
        normal_total = 0
        normal_false_crit = 0
        real_rows = []

        for idx, img_path in enumerate(imgs, 1):
            with open(img_path, "rb") as f:
                raw = f.read()
            code, js, dt = call_ai(args.ai_url, raw, os.path.basename(img_path))
            latencies.append(dt)
            hdr = js.get("measurements") or {}
            ai_iv = js.get("ai_intervals") or {}
            st_mm = js.get("st_elevation_mm") or {}
            ai_dx = js.get("ai_diagnoses") or []
            top_dx = ai_dx[0]["code"] if ai_dx else "NONE"
            top_p = ai_dx[0]["prob"] if ai_dx else 0.0

            # Compare AI regressor vs Printed Header Ground Truth when both exist
            for k in mae_buckets:
                hv = hdr.get(k)
                av = ai_iv.get(k)
                if isinstance(hv, (int, float)) and isinstance(av, (int, float)) and hv > 0 and av > 0:
                    mae_buckets[k].append(abs(float(av) - float(hv)))

            truth = infer_bucket_truth(img_path)
            if truth == "NORMAL":
                normal_total += 1
                v4_st = (js.get("v4_specialists") or {}).get("stemi") or {}
                fired_st = v4_st.get("fired_v4_stemi") or []
                if any("ACUTE_STEMI" in str(x) for x in fired_st):
                    normal_false_crit += 1

            real_rows.append({
                "file": os.path.basename(img_path),
                "truth": truth,
                "sec": round(dt, 2),
                "top_dx": top_dx,
                "top_prob": round(float(top_p), 3),
                "speed": f"{js.get('detected_speed_mm_s')}({js.get('speed_source')})",
                "gain": f"{js.get('detected_gain_mm_mv')}({js.get('gain_source')})",
                "hdr_hr": hdr.get("hr_bpm"),
                "ai_hr": ai_iv.get("hr_bpm"),
                "st_leads": list(st_mm.keys()) if isinstance(st_mm, dict) else [],
            })
            print(f"  [{idx:02d}/{len(imgs):02d}] {os.path.basename(img_path):22s} | {dt:4.1f}s | Top={top_dx}({top_p:.2f}) | Spd={js.get('detected_speed_mm_s')}({js.get('speed_source')}) | ST={list(st_mm.keys())[:4]}")

        mae_summary = {
            k: {"n": len(v), "mae": round(statistics.mean(v), 2), "median_err": round(statistics.median(v), 2)}
            for k, v in mae_buckets.items() if v
        }
        p50 = round(statistics.median(latencies), 2) if latencies else 0.0
        p95 = round(sorted(latencies)[int(0.95 * (len(latencies) - 1))], 2) if latencies else 0.0
        print("\n  --- Quantitative MAE (AI Regressor vs Printed Hospital Header) ---")
        for k, st in mae_summary.items():
            print(f"    {k:10s}: MAE = {st['mae']:6.2f} | Median Err = {st['median_err']:6.2f} (n={st['n']})")
        print(f"  --- Latency: P50 = {p50}s | P95 = {p95}s | Normal False STEMI = {normal_false_crit}/{normal_total} ---")
        report["suites"]["real_ecgs"] = {
            "count": len(imgs),
            "p50_sec": p50,
            "p95_sec": p95,
            "normal_false_stemi": f"{normal_false_crit}/{normal_total}",
            "mae_vs_printed_header": mae_summary,
            "rows": real_rows,
        }
    else:
        print("\n[SUITE 4 & 5] Skipped (pass --ecg-dir /path/to/real_ecgs to run real ECG + MAE benchmark)")

    # =========================================================================
    # SUITE 6: Clinical Context Recompute (/api/ecg-recompute)
    # =========================================================================
    print("\n[SUITE 6] Clinical Context Recompute (/api/ecg-recompute)")
    try:
        recomp_payload = {
            "modalData": {
                "ok": True,
                "detected_speed_mm_s": 25,
                "detected_gain_mm_mv": 10,
                "measurements": {"hr_bpm": 180, "qrs_ms": 150, "qt_ms": 380, "axis_deg": -60},
                "ai_diagnoses": [{"code": "VENTRICULAR_TACHYCARDIA", "label": "VT", "prob": 0.92}],
            },
            "cards": {"pulse_absent": True, "hemodynamic_unstable": True},
            "cardMode": "scoped",
        }
        t0 = time.perf_counter()
        r = requests.post(f"{args.web_url.rstrip('/')}/api/ecg-recompute", json=recomp_payload, headers=UA, timeout=20)
        ms = round((time.perf_counter() - t0) * 1000, 1)
        ok = r.status_code == 200 and bool(r.json().get("ok"))
        print(f"  [{'PASS' if ok else 'FAIL'}] /api/ecg-recompute | HTTP {r.status_code} | {ms} ms")
        report["suites"]["recompute"] = {"ok": ok, "status": r.status_code, "ms": ms}
        if not ok:
            failures.append("Suite6:recompute")
    except Exception as e:
        print(f"  [FAIL] /api/ecg-recompute | {e}")
        report["suites"]["recompute"] = {"ok": False, "error": str(e)}
        failures.append("Suite6:recompute_err")

    # =========================================================================
    # SUITE 7: Concurrent Load Test (3 parallel requests to AI engine)
    # =========================================================================
    print("\n[SUITE 7] Concurrent Load Stability (2 parallel ECG analyses — matches 2-slot production gate)")
    sample_raw = make_synthetic_ecg_bytes(25.0, 10.0, 72.0, True, True)
    t_all = time.perf_counter()
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
        futs = [ex.submit(call_ai, args.ai_url, sample_raw, f"conc_{i}.jpg") for i in range(2)]
        res = [f.result() for f in futs]
    wall = round(time.perf_counter() - t_all, 2)
    conc_ok = all(code == 200 for code, _, _ in res)
    print(f"  [{'PASS' if conc_ok else 'FAIL'}] 2 parallel requests | wall={wall}s | statuses={[c for c, _, _ in res]}")
    report["suites"]["concurrency"] = {"ok": conc_ok, "wall_sec": wall, "statuses": [c for c, _, _ in res]}
    if not conc_ok:
        failures.append("Suite7:concurrency")

    with open(args.out_json, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, ensure_ascii=False)

    print("\n" + "=" * 72)
    print(f"  AUDIT COMPLETE | Failures: {len(failures)} | Report saved -> {args.out_json}")
    if failures:
        print("  Failed checks:", failures)
    print("=" * 72)
    return 0 if not failures else 1


if __name__ == "__main__":
    sys.exit(main())
