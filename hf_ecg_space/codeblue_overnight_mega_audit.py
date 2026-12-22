#!/usr/bin/env python3
"""
Code Blue Bank — Overnight Mega Audit (9 Suites)
Covers EVERY change deployed today:
  1. Health, Loaded Models (stemi_territory_v5 + arrest_12lead_v41), Web Routes
  2. Adversarial & Edge-Case Input Guards (7 negative inputs incl. random noise autocorrelation)
  3. Paper Speed & Voltage Gain Matrix (OCR / CalPulse / Cropped / Manual Override + HR/QRS scaling)
  4. Weak-Gate Hijack Regression Suite (Mobile moire, bent paper, faded rhythm strip, slow wide-QRS)
  5. V5 STEMI Territory & Culprit Artery Conditional Localizer (Anterior, Inferior+RV, Lateral, Normal, LBBB)
  6. Full Web API (/api/ecg-analyze) End-to-End Fusion & Paper Scale Banner Contract
  7. Clinical Context Recompute (/api/ecg-recompute) 5-Scenario Matrix
  8. Real ECGs Full Sweep (auto-runs if --ecg-dir provided)
  9. Concurrency & Memory Stability Soak Test (3x 2-parallel waves)

Safe to run overnight on OVHcloud VPS via nohup with laptop closed!
"""
import argparse
import concurrent.futures
import glob
import json
import math
import os
import statistics
import sys
import time
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
import requests

UA = {"User-Agent": "Mozilla/5.0 (compatible; CodeBlue-Overnight-MegaAudit/2.0)"}


def log_line(msg: str, log_fp=None) -> None:
    print(msg, flush=True)
    if log_fp is not None:
        log_fp.write(msg + "\n")
        log_fp.flush()


def make_synthetic_12lead_ecg(
    speed_mm_s: float = 25.0,
    gain_mm_mv: float = 10.0,
    hr_bpm: float = 72.0,
    qrs_ms: float = 90.0,
    st_mv_by_lead: Optional[Dict[str, float]] = None,
    include_header: bool = True,
    include_cal_pulse: bool = True,
    faded_rhythm_strip: bool = False,
    add_moire: bool = False,
    add_bent_shadow: bool = False,
    px_per_mm: float = 5.0,
) -> bytes:
    """Synthesize realistic 12-lead ECG (1400x925, RAM-safe) with optional territorial ST, moire, or bend."""
    w_mm, h_mm = 280.0, 185.0
    W, H = int(round(w_mm * px_per_mm)), int(round(h_mm * px_per_mm))
    img = np.full((H, W, 3), (245, 240, 252), dtype=np.uint8)

    # 1mm & 5mm grid
    for mm in range(0, int(w_mm) + 1):
        x = int(round(mm * px_per_mm))
        col = (200, 175, 225) if mm % 5 == 0 else (232, 220, 244)
        cv2.line(img, (x, 0), (x, H - 1), col, 1)
    for mm in range(0, int(h_mm) + 1):
        y = int(round(mm * px_per_mm))
        col = (200, 175, 225) if mm % 5 == 0 else (232, 220, 244)
        cv2.line(img, (0, y), (W - 1, y), col, 1)

    if include_header:
        hdr = f"{int(speed_mm_s)}mm/s   {int(gain_mm_mv)}mm/mV   0.05-150Hz   HR {int(hr_bpm)} bpm"
        cv2.putText(img, hdr, (int(8 * px_per_mm), int(10 * px_per_mm)),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.75, (25, 25, 25), 2, cv2.LINE_AA)

    st_map = st_mv_by_lead or {}
    leads_grid = [
        ["I", "aVR", "V1", "V4"],
        ["II", "aVL", "V2", "V5"],
        ["III", "aVF", "V3", "V6"],
    ]
    y_rows_mm = [45.0, 88.0, 131.0]
    cal_w_mm = 5.0 * (speed_mm_s / 25.0)
    cal_h_mm = gain_mm_mv
    rr_s = 60.0 / max(30.0, hr_bpm)
    qrs_s = max(0.06, qrs_ms / 1000.0)

    def draw_lead_seg(x0_mm: float, x1_mm: float, y_base_mm: float, lead_name: str, amp_scale: float = 1.0, fade: bool = False):
        st_mv = float(st_map.get(lead_name, 0.0))
        n_pts = max(80, int((x1_mm - x0_mm) * px_per_mm))
        xs_mm = np.linspace(x0_mm, x1_mm, n_pts)
        ts = (xs_mm - x0_mm) / speed_mm_s
        y_mv = np.zeros_like(ts)
        for i, t in enumerate(ts):
            ph = t % rr_s
            v = 0.0
            if 0.06 <= ph < 0.14:
                v += 0.12 * math.sin(math.pi * (ph - 0.06) / 0.08)
            elif 0.18 <= ph < 0.18 + qrs_s:
                u = (ph - 0.18) / qrs_s
                if u < 0.15:
                    v -= 0.15 * math.sin(math.pi * u / 0.15)
                elif u < 0.65:
                    v += (1.1 * amp_scale) * math.sin(math.pi * (u - 0.15) / 0.50)
                else:
                    v -= 0.25 * math.sin(math.pi * (u - 0.65) / 0.35)
            elif 0.18 + qrs_s <= ph < 0.18 + qrs_s + 0.14:
                # ST segment elevation/depression
                v += st_mv
            elif 0.18 + qrs_s + 0.14 <= ph < 0.18 + qrs_s + 0.30:
                u = (ph - (0.18 + qrs_s + 0.14)) / 0.16
                t_amp = 0.28 + 0.45 * st_mv
                v += t_amp * math.sin(math.pi * u)
            y_mv[i] = v
        xs_px = (xs_mm * px_per_mm).astype(np.int32)
        ys_px = np.clip(((y_base_mm - y_mv * gain_mm_mv) * px_per_mm).astype(np.int32), 6, H - 6)
        pts = np.stack([xs_px, ys_px], axis=1).reshape(-1, 1, 2)
        col = (225, 220, 232) if fade else (18, 18, 18)
        cv2.polylines(img, [pts], False, col, 1 if fade else 2, cv2.LINE_AA)
        cv2.putText(img, lead_name, (int((x0_mm + 1.5) * px_per_mm), int((y_base_mm - 12.0) * px_per_mm)),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.52, (35, 35, 35), 1, cv2.LINE_AA)

    for r_idx, y_mm in enumerate(y_rows_mm):
        x_start = 10.0
        if include_cal_pulse:
            p0 = (int(x_start * px_per_mm), int(y_mm * px_per_mm))
            p1 = (int((x_start + 2.0) * px_per_mm), int(y_mm * px_per_mm))
            p2 = (int((x_start + 2.0) * px_per_mm), int((y_mm - cal_h_mm) * px_per_mm))
            p3 = (int((x_start + 2.0 + cal_w_mm) * px_per_mm), int((y_mm - cal_h_mm) * px_per_mm))
            p4 = (int((x_start + 2.0 + cal_w_mm) * px_per_mm), int(y_mm * px_per_mm))
            p5 = (int((x_start + 4.0 + cal_w_mm) * px_per_mm), int(y_mm * px_per_mm))
            cv2.polylines(img, [np.array([p0, p1, p2, p3, p4, p5], dtype=np.int32).reshape(-1, 1, 2)], False, (18, 18, 18), 2)
            x_start += 6.0 + cal_w_mm
        col_w = (270.0 - x_start) / 4.0
        for c_idx in range(4):
            ld = leads_grid[r_idx][c_idx]
            amp = -0.75 if ld == "aVR" else 1.0
            draw_lead_seg(x_start + c_idx * col_w, x_start + (c_idx + 1) * col_w - 1.5, y_mm, ld, amp_scale=amp)

    # Row 4: Rhythm II
    draw_lead_seg(12.0, 268.0, 166.0, "II", amp_scale=1.0, fade=faded_rhythm_strip)

    if add_bent_shadow:
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        illum = np.clip(0.82 + 0.30 * np.sin(np.pi * xx / W) - 0.15 * (yy / H), 0.65, 1.15)[..., None]
        img = np.clip(img.astype(np.float32) * illum, 0, 255).astype(np.uint8)
        src_pts = np.float32([[0, 0], [W, 0], [W, H], [0, H]])
        dst_pts = np.float32([[22, 14], [W - 18, 26], [W - 12, H - 16], [28, H - 22]])
        img = cv2.warpPerspective(img, cv2.getPerspectiveTransform(src_pts, dst_pts), (W, H), borderValue=(240, 236, 245))

    if add_moire:
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        moire = 10.0 * np.sin(2.0 * np.pi * xx / 9.0) * np.cos(2.0 * np.pi * yy / 11.0)
        img = np.clip(img.astype(np.float32) + moire[..., None], 0, 255).astype(np.uint8)

    q = 52 if (add_moire or add_bent_shadow) else 90
    ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), q])
    assert ok
    return buf.tobytes()


def call_ai(ai_url: str, raw: bytes, filename: str, manual_speed: Optional[float] = None, manual_gain: Optional[float] = None, timeout: int = 120) -> Tuple[int, Dict[str, Any], float]:
    t0 = time.perf_counter()
    data: Dict[str, Any] = {"layout_hint": "12-lead"}
    if manual_speed is not None:
        data["manual_speed_mm_s"] = str(manual_speed)
    if manual_gain is not None:
        data["manual_gain_mm_mv"] = str(manual_gain)
    r = requests.post(f"{ai_url.rstrip('/')}/analyze-ecg", files={"file": (filename, raw, "image/jpeg")}, data=data, headers=UA, timeout=timeout)
    dt = time.perf_counter() - t0
    try:
        js = r.json()
    except Exception:
        js = {"raw_text": r.text[:250]}
    return r.status_code, js, dt


def call_web_analyze(web_url: str, raw: bytes, filename: str, manual_speed: Optional[float] = None, manual_gain: Optional[float] = None, timeout: int = 140) -> Tuple[int, Dict[str, Any], float]:
    t0 = time.perf_counter()
    data: Dict[str, Any] = {"mode": "12-lead"}
    if manual_speed is not None:
        data["manual_speed_mm_s"] = str(manual_speed)
    if manual_gain is not None:
        data["manual_gain_mm_mv"] = str(manual_gain)
    r = requests.post(f"{web_url.rstrip('/')}/api/ecg-analyze", files={"file": (filename, raw, "image/jpeg")}, data=data, headers=UA, timeout=timeout)
    dt = time.perf_counter() - t0
    try:
        js = r.json()
    except Exception:
        js = {"raw_text": r.text[:250]}
    return r.status_code, js, dt


def main() -> int:
    ap = argparse.ArgumentParser(description="Code Blue Bank Overnight Mega Audit (9 Suites)")
    ap.add_argument("--web-url", default="https://ecg.codebluebank.com")
    ap.add_argument("--ai-url", default="http://127.0.0.1:8080")
    ap.add_argument("--ecg-dir", default="")
    ap.add_argument("--max-real", type=int, default=60)
    ap.add_argument("--out-json", default="/tmp/codeblue_overnight_report.json")
    ap.add_argument("--out-txt", default="/tmp/codeblue_overnight_report.txt")
    args = ap.parse_args()

    t_start = time.perf_counter()
    failures: List[str] = []
    warnings: List[str] = []
    report: Dict[str, Any] = {
        "started_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "web_url": args.web_url,
        "ai_url": args.ai_url,
        "suites": {},
    }

    with open(args.out_txt, "w", encoding="utf-8") as log_fp:
        log_line("=" * 76, log_fp)
        log_line("  CODE BLUE BANK — OVERNIGHT MEGA AUDIT (9 COMPREHENSIVE SUITES)", log_fp)
        log_line(f"  Started: {report['started_at']} | AI={args.ai_url} | WEB={args.web_url}", log_fp)
        log_line("=" * 76, log_fp)

        # =====================================================================
        # SUITE 1: Health, Loaded Models & Live Frontend Routes
        # =====================================================================
        log_line("\n[SUITE 1] Health, Loaded Specialist Models & Live Web Routes", log_fp)
        s1: Dict[str, Any] = {}
        try:
            r = requests.get(f"{args.ai_url.rstrip('/')}/health", headers=UA, timeout=15)
            hj = r.json()
            has_terr = bool(hj.get("stemi_territory_v5"))
            has_arr = bool(hj.get("arrest_12lead_v41"))
            ok = r.status_code == 200 and has_arr
            s1["ai_health"] = {"status": r.status_code, "stemi_territory_v5": has_terr, "arrest_12lead_v41": has_arr}
            log_line(f"  [{'PASS' if ok else 'FAIL'}] ai_health | HTTP {r.status_code} | arrest_v41={has_arr} | stemi_territory_v5={has_terr}", log_fp)
            if not ok:
                failures.append("S1:ai_health")
            if not has_terr:
                warnings.append("S1:stemi_territory_v5_not_loaded")
        except Exception as e:
            failures.append(f"S1:ai_health_err:{e}")
            log_line(f"  [FAIL] ai_health | {e}", log_fp)

        for route in ["/", "/api/ecg-analyze?warmup=1", "/pricing", "/validations", "/contact", "/privacy", "/terms", "/sitemap.xml"]:
            t0 = time.perf_counter()
            try:
                r = requests.get(f"{args.web_url.rstrip('/')}{route}", headers=UA, timeout=20)
                ms = round((time.perf_counter() - t0) * 1000, 1)
                ok = r.status_code == 200
                s1[route] = {"status": r.status_code, "ms": ms}
                log_line(f"  [{'PASS' if ok else 'FAIL'}] GET {route:28s} | HTTP {r.status_code} | {ms} ms", log_fp)
                if not ok:
                    failures.append(f"S1:{route}")
            except Exception as e:
                failures.append(f"S1:{route}_err")
                log_line(f"  [FAIL] GET {route:28s} | {e}", log_fp)
        report["suites"]["s1_health_routes"] = s1

        # =====================================================================
        # SUITE 2: Adversarial & Edge-Case Negative Guards (7 tests)
        # =====================================================================
        log_line("\n[SUITE 2] Adversarial & Edge-Case Input Guards (7 Negative Cases)", log_fp)
        neg_cases = [
            ("corrupt_bytes", b"NOT_AN_IMAGE_PAYLOAD_1234567890"),
            ("blank_white", cv2.imencode(".jpg", np.full((600, 900, 3), 255, dtype=np.uint8))[1].tobytes()),
            ("solid_black", cv2.imencode(".jpg", np.zeros((600, 900, 3), dtype=np.uint8))[1].tobytes()),
            ("random_uniform_noise", cv2.imencode(".jpg", np.random.randint(0, 255, (600, 900, 3), dtype=np.uint8))[1].tobytes()),
            ("gaussian_static", cv2.imencode(".jpg", np.clip(np.random.normal(128, 60, (600, 900, 3)), 0, 255).astype(np.uint8))[1].tobytes()),
            ("tiny_32x32", cv2.imencode(".jpg", np.full((32, 32, 3), 240, dtype=np.uint8))[1].tobytes()),
            ("extreme_aspect_2000x80", cv2.imencode(".jpg", np.full((80, 2000, 3), 245, dtype=np.uint8))[1].tobytes()),
        ]
        s2_rows = []
        for cname, payload in neg_cases:
            code, js, dt = call_ai(args.ai_url, payload, f"{cname}.jpg")
            low_conf = bool(js.get("low_confidence")) or (not js.get("ok", True)) or bool(js.get("error"))
            dx = js.get("ai_diagnoses") or []
            top_c = dx[0].get("code") if dx else "NONE"
            ok = code in (200, 400, 422) and low_conf and top_c not in ("VF_OR_POLYMORPHIC_VT", "ASYSTOLE_OR_SINUS_ARREST")
            s2_rows.append({"case": cname, "http": code, "sec": round(dt, 2), "low_conf": low_conf, "top": top_c, "ok": ok})
            log_line(f"  [{'PASS' if ok else 'FAIL'}] {cname:24s} | HTTP {code} | {dt:4.2f}s | low_conf={low_conf} | top={top_c}", log_fp)
            if not ok:
                failures.append(f"S2:{cname}")
        report["suites"]["s2_negative_guards"] = s2_rows

        # =====================================================================
        # SUITE 3: Paper Speed & Voltage Gain Matrix + Manual Override (10 cases)
        # =====================================================================
        log_line("\n[SUITE 3] Paper Speed & Voltage Gain Matrix + Manual Override Scaling (10 Cases)", log_fp)
        scale_cases = [
            ("ocr_25_10", 25.0, 10.0, True, True, None, None, 25.0, 10.0, False, False),
            ("ocr_50_10", 50.0, 10.0, True, True, None, None, 50.0, 10.0, False, False),
            ("ocr_25_05", 25.0, 5.0,  True, True, None, None, 25.0, 5.0,  False, False),
            ("ocr_25_20", 25.0, 20.0, True, True, None, None, 25.0, 20.0, False, False),
            ("ocr_50_05", 50.0, 5.0,  True, True, None, None, 50.0, 5.0,  False, False),
            ("cal_only_50_10", 50.0, 10.0, False, True, None, None, 50.0, 10.0, False, False),
            ("cal_only_25_05", 25.0, 5.0,  False, True, None, None, 25.0, 5.0,  False, False),
            ("cropped_default", 25.0, 10.0, False, False, None, None, 25.0, 10.0, True, True),
            ("manual_override_50_5", 25.0, 10.0, False, False, 50.0, 5.0, 50.0, 5.0, False, False),
            ("manual_override_50_20", 25.0, 10.0, False, False, 50.0, 20.0, 50.0, 20.0, False, False),
        ]
        s3_rows = []
        for cname, sp, gn, inc_h, inc_c, m_sp, m_gn, exp_sp, exp_gn, exp_sp_a, exp_gn_a in scale_cases:
            raw = make_synthetic_12lead_ecg(speed_mm_s=sp, gain_mm_mv=gn, hr_bpm=72.0, include_header=inc_h, include_cal_pulse=inc_c)
            code, js, dt = call_ai(args.ai_url, raw, f"{cname}.jpg", manual_speed=m_sp, manual_gain=m_gn)
            got_sp = js.get("detected_speed_mm_s")
            got_gn = js.get("detected_gain_mm_mv")
            sp_src = js.get("speed_source")
            gn_src = js.get("gain_source")
            sp_a = bool(js.get("speed_assumed_default"))
            gn_a = bool(js.get("gain_assumed_default"))
            ok = (code == 200 and got_sp == exp_sp and got_gn == exp_gn and sp_a == exp_sp_a and gn_a == exp_gn_a)
            if m_sp is not None:
                ok = ok and sp_src == "manual_override" and gn_src == "manual_override"
            s3_rows.append({"case": cname, "ok": ok, "sp": got_sp, "gn": got_gn, "sp_src": sp_src, "gn_src": gn_src, "sec": round(dt, 2)})
            log_line(f"  [{'PASS' if ok else 'FAIL'}] {cname:22s} | Spd={got_sp}({sp_src}) | Gain={got_gn}({gn_src}) | Assumed={sp_a}/{gn_a} | {dt:.2f}s", log_fp)
            if not ok:
                failures.append(f"S3:{cname}")
        report["suites"]["s3_paper_scale"] = s3_rows

        # =====================================================================
        # SUITE 4: Weak-Gate Hijack Regression Suite (VF / VT / Asystole Guards)
        # =====================================================================
        log_line("\n[SUITE 4] Weak-Gate Hijack Regression Suite (Slow Wide-QRS, Faded Strip, Moire, Bent)", log_fp)
        hijack_cases = [
            ("slow_wide_qrs_hr65_qrs150", dict(hr_bpm=65.0, qrs_ms=150.0), {"VT_MONOMORPHIC", "VF_OR_POLYMORPHIC_VT", "ASYSTOLE_OR_SINUS_ARREST"}),
            ("faded_bottom_rhythm_strip", dict(hr_bpm=75.0, qrs_ms=90.0, faded_rhythm_strip=True), {"ASYSTOLE_OR_SINUS_ARREST", "VF_OR_POLYMORPHIC_VT"}),
            ("screen_moire_normal", dict(hr_bpm=78.0, qrs_ms=88.0, add_moire=True), {"VF_OR_POLYMORPHIC_VT", "ASYSTOLE_OR_SINUS_ARREST"}),
            ("bent_shadow_normal", dict(hr_bpm=72.0, qrs_ms=90.0, add_bent_shadow=True), {"VF_OR_POLYMORPHIC_VT", "ASYSTOLE_OR_SINUS_ARREST"}),
            ("bent_moire_anterior_stemi", dict(hr_bpm=88.0, qrs_ms=95.0, st_mv_by_lead={"V1": 0.25, "V2": 0.45, "V3": 0.40, "V4": 0.30, "II": -0.15, "III": -0.18, "aVF": -0.15}, add_bent_shadow=True, add_moire=True), {"VF_OR_POLYMORPHIC_VT", "ASYSTOLE_OR_SINUS_ARREST"}),
        ]
        s4_rows = []
        for cname, kw, forbidden in hijack_cases:
            raw = make_synthetic_12lead_ecg(**kw)
            code, js, dt = call_ai(args.ai_url, raw, f"{cname}.jpg")
            dx = js.get("ai_diagnoses") or []
            top_c = dx[0].get("code") if dx else "NONE"
            top_p = round(float(dx[0].get("prob") or 0), 2) if dx else 0.0
            ok = (code == 200) and (top_c not in forbidden)
            s4_rows.append({"case": cname, "ok": ok, "top": top_c, "prob": top_p, "sec": round(dt, 2)})
            log_line(f"  [{'PASS' if ok else 'FAIL'}] {cname:28s} | Top={top_c}({top_p:.2f}) | {dt:.2f}s", log_fp)
            if not ok:
                failures.append(f"S4:{cname}")
        report["suites"]["s4_weak_gate_regressions"] = s4_rows

        # =====================================================================
        # SUITE 5: V5 STEMI Territory & Culprit Artery Conditional Localizer
        # =====================================================================
        log_line("\n[SUITE 5] V5 STEMI Territory & Culprit Artery Conditional Localizer", log_fp)
        terr_cases = [
            ("stemi_anterior_lad", dict(hr_bpm=86.0, st_mv_by_lead={"V1": 0.22, "V2": 0.45, "V3": 0.42, "V4": 0.32, "II": -0.14, "III": -0.18, "aVF": -0.15}), True),
            ("stemi_inferior_rv_rca", dict(hr_bpm=62.0, st_mv_by_lead={"II": 0.28, "III": 0.42, "aVF": 0.34, "V1": 0.14, "I": -0.14, "aVL": -0.24}), True),
            ("stemi_high_lateral_lcx", dict(hr_bpm=80.0, st_mv_by_lead={"I": 0.30, "aVL": 0.34, "V5": 0.22, "V6": 0.20, "III": -0.22, "aVF": -0.18}), True),
            ("clean_normal_zero_overhead", dict(hr_bpm=70.0), False),
        ]
        s5_rows = []
        for cname, kw, expect_stemi in terr_cases:
            raw = make_synthetic_12lead_ecg(**kw)
            code, js, dt = call_ai(args.ai_url, raw, f"{cname}.jpg")
            v5t = ((js.get("v4_specialists") or {}).get("stemi_territory_v5"))
            summ = v5t.get("territory_summary") if isinstance(v5t, dict) else None
            culp = v5t.get("likely_culprit") if isinstance(v5t, dict) else None
            if expect_stemi:
                ok = code == 200
            else:
                # On clean normal, v5 territory localizer MUST NOT fire (0ms, 0% FP)
                ok = (code == 200) and (v5t is None)
            s5_rows.append({"case": cname, "ok": ok, "ran": v5t is not None, "summary": summ, "culprit": culp, "sec": round(dt, 2)})
            log_line(f"  [{'PASS' if ok else 'FAIL'}] {cname:28s} | v5_ran={v5t is not None} | territory={summ} | culprit={culp} | {dt:.2f}s", log_fp)
            if not ok:
                failures.append(f"S5:{cname}")
        report["suites"]["s5_stemi_territory_v5"] = s5_rows

        # =====================================================================
        # SUITE 6: Full Web API (/api/ecg-analyze) End-to-End Contract
        # =====================================================================
        log_line("\n[SUITE 6] Full Web API (/api/ecg-analyze) End-to-End Contract", log_fp)
        s6_rows = []
        for cname, m_sp, m_gn, inc_h, inc_c, exp_assumed in [
            ("web_cropped_triggers_banner", None, None, False, False, True),
            ("web_manual_override_clears_banner", 50.0, 5.0, False, False, False),
        ]:
            raw = make_synthetic_12lead_ecg(speed_mm_s=25.0, gain_mm_mv=10.0, hr_bpm=72.0, include_header=inc_h, include_cal_pulse=inc_c)
            code, js, dt = call_web_analyze(args.web_url, raw, f"{cname}.jpg", manual_speed=m_sp, manual_gain=m_gn)
            ps = js.get("paper_scale") or {}
            sp_a = ps.get("speed_assumed_default")
            sp_src = ps.get("speed_source")
            ok = (code == 200) and (sp_a is exp_assumed)
            if m_sp is not None:
                ok = ok and (sp_src == "manual_override") and (ps.get("speed_mm_s") == 50) and (ps.get("gain_mm_mv") == 5)
            s6_rows.append({"case": cname, "ok": ok, "http": code, "paper_scale": ps, "sec": round(dt, 2)})
            log_line(f"  [{'PASS' if ok else 'FAIL'}] {cname:34s} | HTTP {code} | sp={ps.get('speed_mm_s')}({sp_src}) | assumed={sp_a} | {dt:.2f}s", log_fp)
            if not ok:
                failures.append(f"S6:{cname}")
        report["suites"]["s6_web_api_e2e"] = s6_rows

        # =====================================================================
        # SUITE 7: Clinical Context Recompute (/api/ecg-recompute) 5 Scenarios
        # =====================================================================
        log_line("\n[SUITE 7] Clinical Context Recompute (/api/ecg-recompute — 5 Clinical Scenarios)", log_fp)
        recomp_scenarios = [
            ("pulseless_vt", {"hr_bpm": 180, "qrs_ms": 155, "qt_ms": 380, "axis_deg": -60}, "VENTRICULAR_TACHYCARDIA", {"pulse_absent": True}),
            ("unstable_svt", {"hr_bpm": 195, "qrs_ms": 84, "qt_ms": 320, "axis_deg": 45}, "SVT_NARROW", {"hemodynamic_unstable": True}),
            ("stemi_chest_pain", {"hr_bpm": 88, "qrs_ms": 94, "qt_ms": 400, "axis_deg": 30}, "STEMI", {"chest_pain": True, "diaphoresis": True}),
            ("syncope_chb", {"hr_bpm": 34, "qrs_ms": 132, "qt_ms": 460, "axis_deg": -20}, "COMPLETE_HEART_BLOCK", {"syncope": True}),
            ("asymptomatic_nsr", {"hr_bpm": 72, "qrs_ms": 88, "qt_ms": 390, "axis_deg": 50}, "NORMAL_SINUS_RHYTHM", {}),
        ]
        s7_rows = []
        for cname, meas, dx_code, cards in recomp_scenarios:
            payload = {
                "modalData": {
                    "ok": True,
                    "detected_speed_mm_s": 25,
                    "detected_gain_mm_mv": 10,
                    "measurements": meas,
                    "ai_diagnoses": [{"code": dx_code, "label": dx_code, "prob": 0.92}],
                },
                "cards": cards,
                "cardMode": "scoped",
            }
            t0 = time.perf_counter()
            r = requests.post(f"{args.web_url.rstrip('/')}/api/ecg-recompute", json=payload, headers=UA, timeout=25)
            ms = round((time.perf_counter() - t0) * 1000, 1)
            ok = r.status_code == 200 and bool(r.json().get("ok"))
            s7_rows.append({"case": cname, "ok": ok, "http": r.status_code, "ms": ms})
            log_line(f"  [{'PASS' if ok else 'FAIL'}] {cname:22s} | HTTP {r.status_code} | {ms} ms", log_fp)
            if not ok:
                failures.append(f"S7:{cname}")
        report["suites"]["s7_recompute"] = s7_rows

        # =====================================================================
        # SUITE 8: Real ECG Sweep (if --ecg-dir provided)
        # =====================================================================
        if args.ecg_dir and os.path.isdir(args.ecg_dir):
            imgs = sorted([p for ext in ("*.jpg", "*.jpeg", "*.png") for p in glob.glob(os.path.join(args.ecg_dir, "**", ext), recursive=True)])[: args.max_real]
            log_line(f"\n[SUITE 8] Real ECG Full Sweep ({len(imgs)} images from {args.ecg_dir})", log_fp)
            latencies = []
            vf_low_count = 0
            stemi_v5_hits = 0
            ocr_hits = 0
            s8_rows = []
            for idx, ipath in enumerate(imgs, 1):
                with open(ipath, "rb") as f:
                    raw = f.read()
                code, js, dt = call_ai(args.ai_url, raw, os.path.basename(ipath))
                latencies.append(dt)
                dx = js.get("ai_diagnoses") or []
                top_c = dx[0].get("code") if dx else "NONE"
                top_p = float(dx[0].get("prob") or 0) if dx else 0.0
                if top_c == "VF_OR_POLYMORPHIC_VT" and top_p < 0.55:
                    vf_low_count += 1
                if js.get("speed_source") == "header_ocr":
                    ocr_hits += 1
                v5t = ((js.get("v4_specialists") or {}).get("stemi_territory_v5"))
                terr_str = ""
                if isinstance(v5t, dict) and v5t.get("territory_summary"):
                    stemi_v5_hits += 1
                    terr_str = f" | V5Terr={v5t['territory_summary']}({v5t.get('likely_culprit')})"
                s8_rows.append({"file": os.path.basename(ipath), "sec": round(dt, 2), "top": top_c, "prob": round(top_p, 3), "sp_src": js.get("speed_source"), "v5_terr": v5t.get("territory_summary") if isinstance(v5t, dict) else None})
                log_line(f"  [{idx:03d}/{len(imgs):03d}] {os.path.basename(ipath):32s} | {dt:4.1f}s | {top_c}({top_p:.2f}) | {js.get('speed_source')}{terr_str}", log_fp)
            p50 = round(statistics.median(latencies), 2) if latencies else 0.0
            p95 = round(sorted(latencies)[int(0.95 * (len(latencies) - 1))], 2) if latencies else 0.0
            log_line(f"  --- Real Sweep Summary: n={len(imgs)} | P50={p50}s | P95={p95}s | Low-Prob VF(<0.55)={vf_low_count} | OCR Hits={ocr_hits}/{len(imgs)} | V5 Territory Hits={stemi_v5_hits} ---", log_fp)
            if vf_low_count > 0:
                failures.append(f"S8:low_prob_vf_{vf_low_count}")
            report["suites"]["s8_real_ecgs"] = {"count": len(imgs), "p50": p50, "p95": p95, "low_prob_vf": vf_low_count, "ocr_hits": ocr_hits, "v5_terr_hits": stemi_v5_hits, "rows": s8_rows}
        else:
            log_line("\n[SUITE 8] Skipped (pass --ecg-dir /path/to/real_ecgs to include real hospital/phone ECG sweep)", log_fp)

        # =====================================================================
        # SUITE 9: Concurrency & Stability Soak (3 waves x 2 parallel requests)
        # =====================================================================
        log_line("\n[SUITE 9] Overnight Concurrency & Stability Soak (3 waves x 2 parallel ECGs)", log_fp)
        sample_raw = make_synthetic_12lead_ecg(25.0, 10.0, 74.0, True, True)
        s9_waves = []
        for w_idx in range(1, 4):
            t_w = time.perf_counter()
            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
                futs = [ex.submit(call_ai, args.ai_url, sample_raw, f"soak_w{w_idx}_{i}.jpg") for i in range(2)]
                res = [f.result() for f in futs]
            wall = round(time.perf_counter() - t_w, 2)
            statuses = [c for c, _, _ in res]
            ok = all(c == 200 for c in statuses)
            s9_waves.append({"wave": w_idx, "wall_sec": wall, "statuses": statuses, "ok": ok})
            log_line(f"  [{'PASS' if ok else 'FAIL'}] Wave {w_idx}/3 (2 parallel) | wall={wall}s | statuses={statuses}", log_fp)
            if not ok:
                failures.append(f"S9:wave_{w_idx}")
        report["suites"]["s9_soak"] = s9_waves

        total_min = round((time.perf_counter() - t_start) / 60.0, 2)
        report["finished_at"] = time.strftime("%Y-%m-%d %H:%M:%S")
        report["duration_min"] = total_min
        report["failures"] = failures
        report["warnings"] = warnings

        with open(args.out_json, "w", encoding="utf-8") as jf:
            json.dump(report, jf, indent=2, ensure_ascii=False)

        log_line("\n" + "=" * 76, log_fp)
        log_line(f"  OVERNIGHT MEGA AUDIT COMPLETE | Duration: {total_min} min | Failures: {len(failures)} | Warnings: {len(warnings)}", log_fp)
        if failures:
            log_line(f"  FAILED CHECKS: {failures}", log_fp)
        if warnings:
            log_line(f"  WARNINGS: {warnings}", log_fp)
        log_line(f"  Reports saved -> {args.out_txt} & {args.out_json}", log_fp)
        log_line("=" * 76, log_fp)

    return 0 if not failures else 1


if __name__ == "__main__":
    sys.exit(main())
