#!/usr/bin/env python3
"""
Code Blue ECG Engine — 100-Case Overnight Forensic Audit & Adversarial Stress Suite
Runs detached inside `codeblue-ecg-ai` (or OVH host) against http://127.0.0.1:8080/analyze-ecg.
Outputs:
  - /vol/verify_2x_report.md   (Morning human-readable report grouped by 32 clinical/engineering questions)
  - /vol/verify_2x_results.json (Full machine-readable JSON for follow-up patching)
  - /vol/verify_2x.log         (Live progress log)
"""

import io
import json
import math
import os
import sys
import time
import traceback
import urllib.error
import urllib.request
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

API_URL = os.environ.get("CODEBLUE_API_URL", "http://127.0.0.1:8080/analyze-ecg")
OUT_DIR = "/vol" if os.path.isdir("/vol") else "/tmp"
REPORT_MD = os.path.join(OUT_DIR, "verify_2x_report.md")
REPORT_JSON = os.path.join(OUT_DIR, "verify_2x_results.json")
LOG_FILE = os.path.join(OUT_DIR, "verify_2x.log")

LEAD_GRID = [
    ["I", "aVR", "V1", "V4"],
    ["II", "aVL", "V2", "V5"],
    ["III", "aVF", "V3", "V6"],
]
LIMB_GRID = [
    ["I", "aVR"],
    ["II", "aVL"],
    ["III", "aVF"],
]
CHEST_GRID = [
    ["V1", "V4"],
    ["V2", "V5"],
    ["V3", "V6"],
]


def log(msg: str) -> None:
    ts = datetime.now(timezone.utc).strftime("%H:%M:%S")
    line = f"[{ts}] {msg}"
    print(line, flush=True)
    try:
        with open(LOG_FILE, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    except Exception:
        pass


# ==============================================================================
# 1. REALISTIC 12-LEAD / SUBSET / SINGLE-LEAD ECG SYNTHESIZER FOR STRESS TESTING
# ==============================================================================
def _gauss(t: np.ndarray, mu: float, sigma: float, amp: float) -> np.ndarray:
    return amp * np.exp(-0.5 * ((t - mu) / max(1e-4, sigma)) ** 2)


def _synth_beat(
    t: np.ndarray,
    lead: str,
    pattern: str,
    qrs_ms: float = 86.0,
    pr_ms: float = 160.0,
    qt_ms: float = 390.0,
) -> np.ndarray:
    """Generate a single cardiac cycle waveform (in mV) on relative beat phase t in [0, rr_s]."""
    y = np.zeros_like(t, dtype=np.float32)
    qrs_s = max(0.06, qrs_ms / 1000.0)
    pr_s = max(0.08, pr_ms / 1000.0)
    qt_s = max(0.24, qt_ms / 1000.0)

    # Base polarity by lead
    inv = -1.0 if lead == "aVR" else 1.0
    if pattern == "ra_la_swap" and lead in ("I", "aVR", "aVL"):
        inv = -inv
    if pattern == "dextrocardia" and lead in ("I", "aVR", "V3", "V4", "V5", "V6"):
        inv = -1.0 if lead != "aVR" else 1.0

    # Lead amplitudes
    r_amp = {
        "I": 0.9, "II": 1.2, "III": 0.5, "aVR": -0.9, "aVL": 0.4, "aVF": 0.8,
        "V1": 0.25, "V2": 0.55, "V3": 0.95, "V4": 1.35, "V5": 1.25, "V6": 1.05,
    }.get(lead, 1.0)
    s_amp = {
        "V1": -1.05, "V2": -1.15, "V3": -0.6, "V4": -0.25, "V5": -0.1, "V6": -0.05,
    }.get(lead, -0.18)

    if pattern == "ra_la_swap":
        if lead == "I":
            r_amp, s_amp = -0.9, 0.2
        elif lead == "aVR":
            r_amp, s_amp = 0.85, -0.15
    elif pattern == "dextrocardia":
        if lead == "I":
            r_amp = -0.9
        elif lead == "aVR":
            r_amp = 0.85
        elif lead in ("V1", "V2", "V3", "V4", "V5", "V6"):
            prog = {"V1": 1.1, "V2": 0.8, "V3": 0.5, "V4": 0.3, "V5": 0.2, "V6": 0.12}[lead]
            r_amp, s_amp = prog, -0.15
    elif pattern == "lvh_strain":
        if lead in ("V1", "V2"):
            s_amp = -2.4
        elif lead in ("V5", "V6", "I", "aVL"):
            r_amp = 2.6
    elif pattern == "low_voltage":
        r_amp *= 0.28
        s_amp *= 0.28
    elif pattern == "posterior_omi" and lead in ("V1", "V2"):
        r_amp = 1.35
        s_amp = -0.25

    t_qrs = 0.28
    t_p = max(0.05, t_qrs - pr_s)
    t_t = t_qrs + qt_s * 0.72

    # P wave (absent in AFib / Flutter / VT / VF / HyperK severe / CHB handled outside)
    if pattern not in ("afib", "afib_rvr", "flutter_2to1", "vt", "vf", "asystole", "hyperk_sine", "svt", "chb"):
        p_amp = 0.14 * (1.0 if lead != "aVR" else -1.0)
        if pattern in ("ra_la_swap", "dextrocardia") and lead == "I":
            p_amp = -0.14
        if pattern in ("ra_la_swap", "dextrocardia") and lead == "aVR":
            p_amp = 0.14
        y += _gauss(t, t_p, 0.022, p_amp)
        if pattern == "pericarditis" and lead in ("II", "III", "aVF", "V4", "V5", "V6"):
            # PR segment depression (Spodick downsloping TP/PR)
            y += _gauss(t, t_p + 0.06, 0.035, -0.10)

    # Pacemaker spike
    if pattern == "pacemaker":
        y += _gauss(t, t_qrs - 0.02, 0.0025, 1.4)

    # QRS complex
    w_qrs = qrs_s / 4.2
    if pattern == "lbbb" or pattern == "lbbb_sgarbossa":
        if lead in ("I", "aVL", "V5", "V6"):
            y += _gauss(t, t_qrs - 0.02, 0.022, 1.1) + _gauss(t, t_qrs + 0.03, 0.025, 1.0)
        elif lead in ("V1", "V2", "V3"):
            y += _gauss(t, t_qrs, 0.036, -1.7)
        else:
            y += _gauss(t, t_qrs, 0.032, r_amp)
    elif pattern == "rbbb":
        if lead in ("V1", "V2"):
            y += _gauss(t, t_qrs - 0.025, 0.012, 0.45) + _gauss(t, t_qrs, 0.012, -0.45) + _gauss(t, t_qrs + 0.035, 0.018, 1.15)
        elif lead in ("I", "V5", "V6"):
            y += _gauss(t, t_qrs - 0.01, 0.015, r_amp) + _gauss(t, t_qrs + 0.035, 0.025, -0.55)
        else:
            y += _gauss(t, t_qrs, w_qrs, r_amp)
    elif pattern == "hyperk_sine":
        y += _gauss(t, t_qrs, 0.075, 1.1 * inv) + _gauss(t, t_qrs + 0.14, 0.075, -1.0 * inv)
        return y
    elif pattern == "vt":
        y += _gauss(t, t_qrs, 0.048, 1.4 * inv) + _gauss(t, t_qrs + 0.075, 0.042, -1.1 * inv)
        return y
    else:
        y += _gauss(t, t_qrs - w_qrs * 1.1, w_qrs * 0.55, -0.12 * inv)
        y += _gauss(t, t_qrs, w_qrs, r_amp)
        y += _gauss(t, t_qrs + w_qrs * 1.15, w_qrs * 0.75, s_amp)

    # ST segment & T wave pathology
    t_amp = 0.28 * (1.0 if lead != "aVR" else -1.0)
    t_sig = 0.048
    st_shift = 0.0

    if pattern == "hyperk_peaked":
        t_amp = 1.05 * (1.0 if lead != "aVR" else -1.0)
        t_sig = 0.024
    elif pattern == "hyperacute_t" and lead in ("V2", "V3", "V4"):
        t_amp = 1.25
        t_sig = 0.068
        st_shift = 0.14
    elif pattern == "wellens_a" and lead in ("V2", "V3"):
        y += _gauss(t, t_qrs + 0.14, 0.028, 0.30) + _gauss(t, t_qrs + 0.23, 0.038, -0.55)
        t_amp = 0.0
    elif pattern == "wellens_b" and lead in ("V2", "V3", "V4"):
        t_amp = -0.85
        t_sig = 0.042
    elif pattern == "de_winter" and lead in ("V1", "V2", "V3", "V4"):
        st_shift = -0.25
        t_amp = 1.10
        t_sig = 0.040
    elif pattern == "brugada_1" and lead in ("V1", "V2"):
        y += _gauss(t, t_qrs + 0.055, 0.026, 0.38) + _gauss(t, t_qrs + 0.14, 0.036, -0.35)
        t_amp = 0.0
    elif pattern == "anterior_stemi" and lead in ("V1", "V2", "V3", "V4"):
        st_shift = 0.42
        t_amp = 0.55
    elif pattern == "anterior_stemi" and lead in ("II", "III", "aVF"):
        st_shift = -0.18
    elif pattern == "inferior_stemi" and lead in ("II", "III", "aVF"):
        st_shift = 0.38
        t_amp = 0.48
    elif pattern == "inferior_stemi" and lead in ("I", "aVL"):
        st_shift = -0.22
    elif pattern == "inferior_stemi_chb" and lead in ("II", "III", "aVF"):
        st_shift = 0.38
        t_amp = 0.48
    elif pattern == "inferior_stemi_chb" and lead in ("I", "aVL"):
        st_shift = -0.22
    elif pattern == "posterior_omi" and lead in ("V1", "V2", "V3"):
        st_shift = -0.28
        t_amp = 0.35
    elif pattern == "subtle_omi" and lead in ("aVL", "I"):
        st_shift = 0.16
        t_amp = 0.35
    elif pattern == "subtle_omi" and lead in ("III", "aVF"):
        st_shift = -0.14
    elif pattern == "lmca_avr":
        if lead == "aVR":
            st_shift = 0.25
        elif lead in ("I", "II", "V3", "V4", "V5", "V6"):
            st_shift = -0.26
            t_amp = -0.25
    elif pattern == "lbbb_sgarbossa":
        if lead in ("I", "aVL", "V5", "V6"):
            st_shift = 0.22  # Concordant STE >= 1mm
            t_amp = 0.35
        elif lead in ("V1", "V2", "V3"):
            st_shift = -0.20  # Concordant STD >= 1mm
            t_amp = -0.35
    elif pattern == "lbbb":
        if lead in ("I", "aVL", "V5", "V6"):
            st_shift = -0.18
            t_amp = -0.35
        elif lead in ("V1", "V2", "V3"):
            st_shift = 0.20
            t_amp = 0.35
    elif pattern == "pericarditis" and lead not in ("aVR", "V1"):
        st_shift = 0.18
        t_amp = 0.35
    elif pattern == "ber" and lead in ("V2", "V3", "V4"):
        y += _gauss(t, t_qrs + 0.042, 0.010, 0.22)  # J-point notch
        st_shift = 0.16
        t_amp = 0.45
    elif pattern == "lvh_strain" and lead in ("I", "aVL", "V5", "V6"):
        st_shift = -0.20
        t_amp = -0.45

    if st_shift != 0.0:
        y += _gauss(t, t_qrs + 0.085, 0.048, st_shift)
    if t_amp != 0.0:
        y += _gauss(t, t_t, t_sig, t_amp)
    return y


def _render_lead_signal(
    lead: str,
    dur_s: float,
    hr_bpm: float,
    pattern: str,
    qrs_ms: float = 86.0,
    pr_ms: float = 160.0,
    qt_ms: float = 390.0,
    rng: Optional[np.random.Generator] = None,
    fs: int = 250,
) -> np.ndarray:
    n = int(round(dur_s * fs))
    t = np.arange(n, dtype=np.float32) / float(fs)
    if rng is None:
        rng = np.random.default_rng(42)

    if pattern == "asystole":
        return (rng.normal(0, 0.015, size=n)).astype(np.float32)

    if pattern == "vf":
        sig = (
            0.55 * np.sin(2 * np.pi * 4.7 * t + rng.uniform(0, 6.28))
            + 0.35 * np.sin(2 * np.pi * 6.3 * t + 1.1)
            + 0.22 * np.sin(2 * np.pi * 3.1 * t + 2.4)
        )
        return (sig * (0.7 + 0.3 * np.sin(2 * np.pi * 0.6 * t))).astype(np.float32)

    if pattern == "pmvt":
        env = 0.5 + 0.9 * np.abs(np.sin(2 * np.pi * 0.45 * t))
        sig = env * np.sin(2 * np.pi * 3.5 * t + 0.4 * np.sin(2 * np.pi * 0.7 * t))
        return sig.astype(np.float32)

    sig = np.zeros(n, dtype=np.float32)
    base_rr = 60.0 / max(22.0, hr_bpm)
    cur = 0.05
    beat_idx = 0
    while cur < dur_s + 0.2:
        rr = base_rr
        if pattern in ("afib", "afib_rvr"):
            rr = base_rr * float(rng.uniform(0.68, 1.38))
        elif pattern == "pvc_bigeminy" and beat_idx % 2 == 1:
            rr = base_rr * 0.65
        t_local = t - cur
        mask = (t_local >= 0.0) & (t_local < max(0.45, rr * 1.1))
        if np.any(mask):
            b_pat = "vt" if (pattern == "pvc_bigeminy" and beat_idx % 2 == 1) else pattern
            sig[mask] += _synth_beat(t_local[mask], lead, b_pat, qrs_ms=qrs_ms, pr_ms=pr_ms, qt_ms=qt_ms)
        cur += rr
        beat_idx += 1

    # Add independent P-waves for CHB / 2:1 AVB / Flutter sawtooth
    if pattern in ("chb", "inferior_stemi_chb"):
        p_cur = 0.08
        while p_cur < dur_s:
            sig += _gauss(t, p_cur, 0.022, 0.16 * (1.0 if lead != "aVR" else -1.0))
            p_cur += 0.75  # Atrial rate 80 bpm independent of ventricular rate
    elif pattern == "avb_2to1":
        p_cur = 0.12
        while p_cur < dur_s:
            sig += _gauss(t, p_cur, 0.022, 0.15)
            p_cur += base_rr / 2.0
    elif pattern == "flutter_2to1":
        # 300 bpm sawtooth flutter waves
        phase = (t * 5.0) % 1.0
        saw = -0.22 * (1.0 - phase) + 0.11
        if lead in ("II", "III", "aVF", "V1"):
            sig += saw
    elif pattern in ("afib", "afib_rvr"):
        sig += 0.05 * np.sin(2 * np.pi * 6.8 * t) + 0.04 * np.sin(2 * np.pi * 8.4 * t + 1.3)

    if pattern == "tremor":
        sig += 0.14 * np.sin(2 * np.pi * 5.5 * t) + 0.09 * np.sin(2 * np.pi * 11.0 * t + 0.7)
    elif pattern == "ac_noise":
        sig += 0.16 * np.sin(2 * np.pi * 50.0 * t)
    elif pattern == "wander":
        sig += 0.32 * np.sin(2 * np.pi * 0.28 * t)

    sig += rng.normal(0, 0.012, size=n).astype(np.float32)
    return sig


def render_ecg_image(
    pattern: str,
    hr_bpm: float = 72.0,
    qrs_ms: float = 86.0,
    pr_ms: float = 160.0,
    qt_ms: float = 390.0,
    layout: str = "12_lead",
    header_text: Optional[str] = None,
    style: str = "pink_grid",
    rotate_180: bool = False,
    aspect_mode: str = "normal",
    jpeg_quality: int = 92,
    seed: int = 42,
) -> bytes:
    """Render realistic ECG image (12-lead, limb_only, precordial_only, single_lead, blank, non_ecg)."""
    rng = np.random.default_rng(seed)

    if layout == "blank":
        im = Image.new("RGB", (1200, 800), (252, 250, 250))
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=90)
        return buf.getvalue()

    if layout == "non_ecg_text":
        im = Image.new("RGB", (1100, 800), (245, 245, 245))
        dr = ImageDraw.Draw(im)
        for y in range(60, 720, 45):
            dr.text((80, y), "Laboratory Report: CBC WBC 7.4 Hb 13.8 Plt 240 K+ 4.1 Na+ 139 Cr 0.9", fill=(25, 25, 25))
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=90)
        return buf.getvalue()

    if layout == "single_lead":
        W, H = 1400, 320
        bg = (12, 18, 24) if style == "dark_monitor" else (255, 248, 248)
        im = Image.new("RGB", (W, H), bg)
        dr = ImageDraw.Draw(im)
        if style != "dark_monitor":
            for x in range(0, W, 12):
                dr.line([(x, 0), (x, H)], fill=(252, 224, 224), width=1)
            for y in range(0, H, 12):
                dr.line([(0, y), (W, y)], fill=(252, 224, 224), width=1)
            for x in range(0, W, 60):
                dr.line([(x, 0), (x, H)], fill=(242, 175, 175), width=1)
            for y in range(0, H, 60):
                dr.line([(0, y), (W, y)], fill=(242, 175, 175), width=1)
        sig = _render_lead_signal("II", 10.0, hr_bpm, pattern, qrs_ms, pr_ms, qt_ms, rng)
        xs = np.linspace(40, W - 40, len(sig))
        ys = (H * 0.55) - sig * 65.0
        pts = [(float(x), float(y)) for x, y in zip(xs, ys)]
        col = (40, 235, 120) if style == "dark_monitor" else (18, 18, 22)
        dr.line(pts, fill=col, width=2)
        dr.text((50, 24), "Lead II  25 mm/s  10 mm/mV", fill=col)
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=jpeg_quality)
        return buf.getvalue()

    # Multi-lead sheet (12_lead, limb_only, precordial_only)
    if aspect_mode == "wide":
        W, H = 2200, 950
    elif aspect_mode == "tall":
        W, H = 1050, 1250
    else:
        W, H = 1600, 1050

    if style == "bw_scan":
        bg, minor_c, major_c = (255, 255, 255), (235, 235, 235), (205, 205, 205)
    elif style == "warm_photo":
        bg, minor_c, major_c = (248, 238, 226), (236, 212, 198), (218, 178, 162)
    else:
        bg, minor_c, major_c = (255, 249, 249), (252, 224, 224), (242, 178, 178)

    im = Image.new("RGB", (W, H), bg)
    dr = ImageDraw.Draw(im)

    # Grid (1mm = 6px, 5mm = 30px)
    px_per_mm = 6
    for x in range(0, W, px_per_mm):
        dr.line([(x, 0), (x, H)], fill=minor_c, width=1)
    for y in range(0, H, px_per_mm):
        dr.line([(0, y), (W, y)], fill=minor_c, width=1)
    for x in range(0, W, px_per_mm * 5):
        dr.line([(x, 0), (x, H)], fill=major_c, width=1)
    for y in range(0, H, px_per_mm * 5):
        dr.line([(0, y), (W, y)], fill=major_c, width=1)

    ink = (18, 20, 26)
    top_margin = 105 if header_text else 55
    if header_text:
        dr.rectangle([0, 0, W, 82], fill=bg)
        dr.text((40, 26), header_text, fill=ink)

    grid = LEAD_GRID if layout == "12_lead" else (LIMB_GRID if layout == "limb_only" else CHEST_GRID)
    n_rows = len(grid) + (1 if layout == "12_lead" else 0)
    n_cols = len(grid[0])
    row_h = (H - top_margin - 45) / float(n_rows)
    col_w = (W - 90) / float(n_cols)
    gain_px_per_mv = px_per_mm * 10.0  # 10 mm/mV = 60 px/mV

    # Draw 3 lead rows
    for r_idx, row_leads in enumerate(grid):
        y_base = top_margin + (r_idx + 0.55) * row_h
        for c_idx, ld in enumerate(row_leads):
            x0 = 45 + c_idx * col_w
            x1 = x0 + col_w - 14
            dur = 2.5 if layout == "12_lead" else 5.0
            sig = _render_lead_signal(ld, dur, hr_bpm, pattern, qrs_ms, pr_ms, qt_ms, rng)
            xs = np.linspace(x0 + 18, x1, len(sig))
            ys = y_base - sig * gain_px_per_mv
            pts = [(float(x), float(y)) for x, y in zip(xs, ys)]
            dr.line(pts, fill=ink, width=2)
            dr.text((x0 + 16, y_base - row_h * 0.36), ld, fill=ink)

    # Rhythm strip II for 12-lead
    if layout == "12_lead":
        y_base = top_margin + (3 + 0.55) * row_h
        sig = _render_lead_signal("II", 10.0, hr_bpm, pattern, qrs_ms, pr_ms, qt_ms, rng)
        xs = np.linspace(63, W - 55, len(sig))
        ys = y_base - sig * gain_px_per_mv
        dr.line([(float(x), float(y)) for x, y in zip(xs, ys)], fill=ink, width=2)
        dr.text((62, y_base - row_h * 0.36), "II (Rhythm Strip)", fill=ink)

    dr.text((45, H - 30), "25 mm/s   10 mm/mV   0.05-150 Hz", fill=ink)

    if rotate_180:
        im = im.rotate(180)
    elif style == "tilt_photo":
        im = im.rotate(2.2, resample=Image.BICUBIC, fillcolor=bg)

    buf = io.BytesIO()
    im.save(buf, format="JPEG", quality=jpeg_quality)
    return buf.getvalue()


# ==============================================================================
# 2. HTTP CLIENT (MULTIPART FORM-DATA, ZERO EXTERNAL DEPS, 503-SAFE)
# ==============================================================================
def call_ecg_api(img_bytes: bytes, filename: str, manual_speed: Optional[float] = None) -> Tuple[int, Dict[str, Any], float]:
    boundary = "----CodeBlueAudit100Boundary"
    parts = []
    if manual_speed is not None:
        parts.append(
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="manual_speed_mm_s"\r\n\r\n'
            f"{manual_speed}\r\n".encode("utf-8")
        )
    parts.append(
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
        f"Content-Type: image/jpeg\r\n\r\n".encode("utf-8")
        + img_bytes
        + b"\r\n"
    )
    parts.append(f"--{boundary}--\r\n".encode("utf-8"))
    body = b"".join(parts)

    for attempt in range(4):
        req = urllib.request.Request(
            API_URL,
            data=body,
            headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
            method="POST",
        )
        t0 = time.time()
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                dt = round(time.time() - t0, 2)
                return resp.status, json.loads(resp.read().decode("utf-8")), dt
        except urllib.error.HTTPError as e:
            dt = round(time.time() - t0, 2)
            if e.code == 503 and attempt < 3:
                log(f"  [503 busy - live user active] backing off 18s (attempt {attempt+1})...")
                time.sleep(18)
                continue
            try:
                err_body = json.loads(e.read().decode("utf-8"))
            except Exception:
                err_body = {"error": str(e)}
            return e.code, err_body, dt
        except Exception as e:
            return 0, {"error": str(e)}, round(time.time() - t0, 2)
    return 503, {"error": "max_retries_503"}, 0.0


# ==============================================================================
# 3. 100-CASE SUITE DEFINITION (32 EXPLICIT QUESTIONS COVERING EVERY CONFLICT)
# ==============================================================================
def build_100_cases() -> List[Dict[str, Any]]:
    cases: List[Dict[str, Any]] = []

    def add(cid, suite, question, cfg, check_kind, expect=None):
        cases.append({
            "id": cid, "suite": suite, "question": question,
            "cfg": cfg, "check_kind": check_kind, "expect": expect or {},
        })

    # --- SUITE A: Single-Lead Rejector, Non-ECG, Limb-Only, Chest-Only (01..12) ---
    for i, (st, pat, hr) in enumerate([
        ("pink_grid", "nsr", 74),
        ("bw_scan", "afib", 110),
        ("dark_monitor", "vt", 170),
        ("pink_grid", "flutter_2to1", 150),
    ], 1):
        add(f"C{i:02d}", "A-Gate", "Q1: هل يرفض شريط Single-Lead فوراً (single_lead_not_supported) بدل تشخيصه كـ 12-Lead؟",
            {"layout": "single_lead", "style": st, "pattern": pat, "hr_bpm": hr, "seed": 100 + i},
            "reject_single_lead")

    add("C05", "A-Gate", "Q2: هل يرفض الصورة الفارغة تماماً (invalid_ecg_image=True)؟",
        {"layout": "blank", "pattern": "nsr", "seed": 105}, "reject_invalid")
    add("C06", "A-Gate", "Q2: هل يرفض صورة تقرير معملي نصي غير ECG؟",
        {"layout": "non_ecg_text", "pattern": "nsr", "seed": 106}, "reject_invalid")

    for i, (pat, hr) in enumerate([("nsr", 72), ("inferior_stemi", 68), ("brugada_1", 75)], 7):
        add(f"C{i:02d}", "A-Gate", "Q3: هل يقبل Limb-Only (6 leads) ويحجب تشخيصات V1-V6 (Brugada/Wellens/Posterior/LBBB/RBBB)؟",
            {"layout": "limb_only", "pattern": pat, "hr_bpm": hr, "seed": 100 + i},
            "limb_only_mask")

    for i, (pat, hr) in enumerate([("nsr", 74), ("anterior_stemi", 84), ("ra_la_swap", 70)], 10):
        add(f"C{i:02d}", "A-Gate", "Q4: هل يقبل Chest-Only (V1-V6) ويحجب LMCA وInferior وLead Reversal؟",
            {"layout": "precordial_only", "pattern": pat, "hr_bpm": hr, "seed": 100 + i},
            "precordial_only_mask")

    # --- SUITE B: HR/QRS/QT Priority, Thresholds & Boundary Zones (13..26) ---
    for i, hr in enumerate([71, 75, 82], 13):
        add(f"C{i:02d}", "B-Intervals", f"Q5: Normal_Tracing بدون هيدر (HR={hr}) — هل v5.3-real يغلب grid_hr ويقيس بدقة بدون Long QT كاذب؟",
            {"pattern": "nsr", "hr_bpm": hr, "qt_ms": 385, "seed": 200 + i},
            "nsr_hr_no_lqt", {"target_hr": hr, "tol": 14})

    add("C16", "B-Intervals", "Q6: عتبة البطء (HR=46 bpm) — هل يُحذف NORMAL_SINUS_RHYTHM ويُمنع SVT؟",
        {"pattern": "nsr", "hr_bpm": 46, "seed": 216}, "hr_low_guard", {"target_hr": 46})
    add("C17", "B-Intervals", "Q6: المنطقة الحدية (HR=58 bpm) — هل يعمل بدون تضارب NSR/SVT؟",
        {"pattern": "nsr", "hr_bpm": 58, "seed": 217}, "no_svt", {"target_hr": 58})
    add("C18", "B-Intervals", "Q6: عتبة التسارع (HR=124 bpm) — هل يُحذف NORMAL_SINUS_RHYTHM؟",
        {"pattern": "nsr", "hr_bpm": 124, "seed": 218}, "hr_high_guard", {"target_hr": 124})

    for i, (hr, pr, qrs, qt, qtc) in enumerate([
        (74, 162, 88, 390, 418),
        (54, 180, 92, 420, 405),
        (108, 148, 84, 340, 425),
    ], 19):
        add(f"C{i:02d}", "B-Intervals", f"Q7: أولوية OCR المطبوع (HR={hr}, QTc={qtc}) — هل يأخذ الهيدر الأولوية رقم 1؟",
            {"pattern": "nsr", "hr_bpm": hr, "pr_ms": pr, "qrs_ms": qrs, "qt_ms": qt,
             "header_text": f"HR: {hr} bpm   PR: {pr} ms   QRS: {qrs} ms   QT/QTc: {qt}/{qtc} ms", "seed": 200 + i},
            "ocr_priority", {"hr": hr})

    add("C22", "B-Intervals", "Q8: Long QT حقيقي مؤكد بالهيدر (QT 510 / QTc 535 ms) — هل يُرصد بدون قمع؟",
        {"pattern": "nsr", "hr_bpm": 66, "qt_ms": 510,
         "header_text": "HR: 66 bpm   PR: 164 ms   QRS: 88 ms   QT/QTc: 510/535 ms", "seed": 222},
        "true_long_qt")
    add("C23", "B-Intervals", "Q8: QT طبيعي (410ms) مع Baseline Wander — هل يمنع إنذار Long QT الكاذب؟",
        {"pattern": "wander", "hr_bpm": 70, "qt_ms": 395, "seed": 223}, "no_false_lqt")
    add("C24", "B-Intervals", "Q8: LBBB (QRS 152ms, QT 455ms) — هل يمنع Long QT الكاذب (معادلة Bogossian)؟",
        {"pattern": "lbbb", "hr_bpm": 72, "qrs_ms": 152, "qt_ms": 455, "seed": 224}, "lbbb_no_false_lqt")

    add("C25", "B-Intervals", "Q9: سرعة ورق 50 mm/s (manual_speed_mm_s=50) — هل يتضاعف النبض تلقائياً؟",
        {"pattern": "nsr", "hr_bpm": 60, "manual_speed": 50.0, "seed": 225}, "speed_50_check")
    add("C26", "B-Intervals", "Q9: سرعة ورق 25 mm/s القياسية — مقارنة مرجعية مع C25",
        {"pattern": "nsr", "hr_bpm": 60, "manual_speed": 25.0, "seed": 226}, "speed_25_check")

    # --- SUITE C: v3 vs v4_stemi vs v5.3-real Conflicts (27..38) ---
    for i, hr in enumerate([74, 86, 66], 27):
        add(f"C{i:02d}", "C-Conflicts", "Q10: Posterior OMI (STD V1-V3 + Tall R V2) — هل v5.3-real يلتقطه بدون أن يحذفه v4_stemi أو v3؟",
            {"pattern": "posterior_omi", "hr_bpm": hr, "seed": 300 + i}, "omi_not_stripped", {"expect_any": ["POSTERIOR_STEMI", "NSTEMI_ISCHEMIA", "STEMI"]})

    for i, pat in enumerate(["subtle_omi", "hyperacute_t", "hyperacute_t"], 30):
        add(f"C{i:02d}", "C-Conflicts", f"Q11: {pat} — هل يُمسح NSR فوراً ولا يُختم v3_uncorroborated على v5.3-real؟",
            {"pattern": pat, "hr_bpm": 76 + i, "seed": 300 + i}, "omi_purges_nsr")

    for i, hr in enumerate([78, 90, 68], 33):
        add(f"C{i:02d}", "C-Conflicts", "Q12: LBBB + Sgarbossa Positive — هل يظهر Sgarbossa/OMI بدون أن يخفيه LBBB؟",
            {"pattern": "lbbb_sgarbossa", "hr_bpm": hr, "qrs_ms": 148, "seed": 300 + i}, "no_nsr_if_fired")

    for i, hr in enumerate([92, 104, 82], 36):
        add(f"C{i:02d}", "C-Conflicts", "Q13: aVR / LMCA 3VD OMI (STE aVR + Diffuse STD) — هل يلتقط LMCA/Ischemia بدون تعارض؟",
            {"pattern": "lmca_avr", "hr_bpm": hr, "seed": 300 + i}, "no_nsr_if_fired")

    # --- SUITE D: Look-Alike Diagnostic Pairs (39..60) ---
    for i, pat in enumerate(["wellens_a", "wellens_a", "wellens_b", "wellens_b"], 39):
        add(f"C{i:02d}", "D-LookAlike", f"Q14: تفريق Wellens Type A vs B ({pat}) — عدم التداخل مع NSR",
            {"pattern": pat, "hr_bpm": 68 + (i % 2) * 8, "seed": 400 + i}, "lookalike_report")

    for i, pat in enumerate(["de_winter", "de_winter", "anterior_stemi", "hyperk_peaked"], 43):
        add(f"C{i:02d}", "D-LookAlike", f"Q15: تفريق De Winter vs Anterior STEMI vs HyperK Peaked T ({pat})",
            {"pattern": pat, "hr_bpm": 78 + i, "seed": 400 + i}, "lookalike_report")

    for i, pat in enumerate(["brugada_1", "brugada_1", "rbbb", "nsr"], 47):
        add(f"C{i:02d}", "D-LookAlike", f"Q16: تفريق Brugada Type 1 vs RBBB vs Normal V1-V2 ({pat}) — منع Brugada الكاذب",
            {"pattern": pat, "hr_bpm": 72, "qrs_ms": 138 if pat == "rbbb" else 88, "seed": 400 + i},
            "no_false_brugada" if pat in ("rbbb", "nsr") else "lookalike_report")

    for i, pat in enumerate(["pericarditis", "pericarditis", "anterior_stemi", "ber"], 51):
        add(f"C{i:02d}", "D-LookAlike", f"Q17: تفريق Acute Pericarditis (Spodick) vs STEMI vs BER ({pat})",
            {"pattern": pat, "hr_bpm": 96 if pat == "pericarditis" else 74, "seed": 400 + i}, "lookalike_report")

    for i, (pat, hr) in enumerate([("flutter_2to1", 150), ("svt", 175), ("nsr", 122)], 55):
        add(f"C{i:02d}", "D-LookAlike", f"Q18: تفريق Flutter 2:1 vs SVT vs Sinus Tachy ({pat}, HR={hr})",
            {"pattern": pat, "hr_bpm": hr, "seed": 400 + i}, "lookalike_report")

    for i, (pat, hr) in enumerate([("chb", 36), ("avb_2to1", 44), ("nsr", 48)], 58):
        add(f"C{i:02d}", "D-LookAlike", f"Q19: تفريق CHB vs 2:1 AVB vs Sinus Brady ({pat}, HR={hr}) — والتحقق أن CHB يحذف 2:1 المكرر",
            {"pattern": pat, "hr_bpm": hr, "seed": 400 + i}, "chb_dedup")

    # --- SUITE E: Arrest Precedence & Etiology Pass-Through (61..70) ---
    for i, (pat, hr) in enumerate([("vf", 240), ("pmvt", 210), ("vt", 185)], 61):
        add(f"C{i:02d}", "E-Arrest", f"Q20: توقف القلب ({pat}) — هل يتصدر Arrest ويمنع NSR/SVT؟",
            {"pattern": pat, "hr_bpm": hr, "qrs_ms": 165, "seed": 500 + i}, "arrest_top")

    for i, hr in enumerate([38, 46, 54], 64):
        add(f"C{i:02d}", "E-Arrest", "Q21: Hyperkalemia Severe Wide Sine-Wave (Etiology Pass-Through) — هل يظهر HyperK حتى مع Arrest؟",
            {"pattern": "hyperk_sine", "hr_bpm": hr, "qrs_ms": 190, "seed": 500 + i}, "hyperk_pass_through")

    for i in range(67, 69):
        add(f"C{i:02d}", "E-Arrest", "Q22: Asystole / Flatline — هل يكتشفها أم يرفضها كصورة فارغة؟",
            {"pattern": "asystole", "hr_bpm": 0, "seed": 500 + i}, "asystole_check")

    for i in range(69, 71):
        add(f"C{i:02d}", "E-Arrest", "Q23: Inferior STEMI + Complete Heart Block (تشخيص مزدوج) — هل يظهر الاثنان بدون تغطية؟",
            {"pattern": "inferior_stemi_chb", "hr_bpm": 38, "seed": 500 + i}, "dual_dx_check")

    # --- SUITE F: Placement, Artifact, Rotation & Compression Gate (71..84) ---
    for i, pat in enumerate(["ra_la_swap", "ra_la_swap", "nsr"], 71):
        add(f"C{i:02d}", "F-Placement", f"Q24: عكس الأقطاب RA-LA ({pat}) — والتأكد أن v3 لا يضرب إنذار عكس أقطاب كاذب على الطبيعي",
            {"pattern": pat, "hr_bpm": 72, "seed": 600 + i}, "no_false_rev" if pat == "nsr" else "lookalike_report")

    for i in range(74, 77):
        add(f"C{i:02d}", "F-Placement", "Q25: True Dextrocardia vs RA-LA Swap — فحص عدم الخلط بينهما",
            {"pattern": "dextrocardia", "hr_bpm": 74, "seed": 600 + i}, "lookalike_report")

    for i, pat in enumerate(["tremor", "tremor", "ac_noise"], 77):
        add(f"C{i:02d}", "F-Placement", f"Q26: Artifact ({pat}) — هل يتجنب تشخيص Flutter/AFib كاذب؟",
            {"pattern": pat, "hr_bpm": 72, "seed": 600 + i}, "lookalike_report")

    for i, pat in enumerate(["nsr", "anterior_stemi", "hyperk_peaked"], 80):
        add(f"C{i:02d}", "F-Placement", f"Q27: صورة مقلوبة 180° ({pat}) — هل auto_rotated_180 يعدّلها صح؟",
            {"pattern": pat, "hr_bpm": 74, "rotate_180": True, "seed": 600 + i}, "rotation_check")

    add("C83", "F-Placement", "Q28: صورة عريضة جداً + ضغط JPEG عالي (Wellens A) — اختبار Compression-Risk Gate",
        {"pattern": "wellens_a", "hr_bpm": 70, "aspect_mode": "wide", "jpeg_quality": 45, "seed": 683}, "lookalike_report")
    add("C84", "F-Placement", "Q28: صورة طويلة جداً + ضغط JPEG عالي (De Winter) — اختبار Compression-Risk Gate",
        {"pattern": "de_winter", "hr_bpm": 80, "aspect_mode": "tall", "jpeg_quality": 45, "seed": 684}, "lookalike_report")

    # --- SUITE G: Rhythm, Conduction, Chamber & 6-Style NSR Specificity (85..100) ---
    for i, (pat, hr) in enumerate([("afib", 88), ("afib_rvr", 146), ("pvc_bigeminy", 74), ("pvc_bigeminy", 82)], 85):
        add(f"C{i:02d}", "G-Rhythm", f"Q29: النظم ({pat}, HR={hr}) — فحص AFib / RVR / PVC Bigeminy بدون NSR",
            {"pattern": pat, "hr_bpm": hr, "seed": 700 + i}, "lookalike_report")

    add("C89", "G-Rhythm", "Q30: 1st-Degree AVB (PR=265ms) — فحص عدم الخلط مع CHB أو 2:1",
        {"pattern": "nsr", "hr_bpm": 68, "pr_ms": 265, "seed": 789}, "lookalike_report")
    add("C90", "G-Rhythm", "Q30: LBBB (QRS=148ms) — فحص عدم الخلط مع STEMI أو VT",
        {"pattern": "lbbb", "hr_bpm": 74, "qrs_ms": 148, "seed": 790}, "lookalike_report")
    add("C91", "G-Rhythm", "Q30: RBBB (QRS=140ms) — فحص عدم الخلط مع Brugada",
        {"pattern": "rbbb", "hr_bpm": 74, "qrs_ms": 140, "seed": 791}, "no_false_brugada")

    add("C92", "G-Rhythm", "Q31: LVH with Strain — فحص عدم الخلط مع Anterior STEMI",
        {"pattern": "lvh_strain", "hr_bpm": 76, "seed": 792}, "lookalike_report")
    add("C93", "G-Rhythm", "Q31: Low Voltage — فحص عدم الرفض كصورة فارغة",
        {"pattern": "low_voltage", "hr_bpm": 78, "seed": 793}, "not_rejected")
    add("C94", "G-Rhythm", "Q31: Pacemaker Paced Rhythm — فحص عدم الخلط مع VT أو STEMI",
        {"pattern": "pacemaker", "hr_bpm": 70, "qrs_ms": 150, "seed": 794}, "lookalike_report")

    for i, (st, hr, hdr) in enumerate([
        ("pink_grid", 64, None),
        ("bw_scan", 72, None),
        ("warm_photo", 78, None),
        ("tilt_photo", 86, None),
        ("pink_grid", 71, "HR: 71 bpm   PR: 158 ms   QRS: 84 ms   QT/QTc: 382/406 ms"),
        ("bw_scan", 68, "HR: 68 bpm   PR: 166 ms   QRS: 86 ms   QT/QTc: 392/412 ms"),
    ], 95):
        add(f"C{i:02d}", "G-NSR-Spec", f"Q32: اختبار Specificity على PURE_NSR ({st}, HR={hr}) — يجب 0 إنذارات قاتلة كاذبة و0 Lead Reversal",
            {"pattern": "nsr", "style": st, "hr_bpm": hr, "header_text": hdr, "seed": 800 + i},
            "pure_nsr_clean", {"target_hr": hr})

    assert len(cases) == 100, f"Expected 100 cases, got {len(cases)}"
    return cases


# ==============================================================================
# 4. AUTOMATED EVALUATOR FOR EVERY CASE & CONFLICT INVARIANT
# ==============================================================================
def evaluate_case(case: Dict[str, Any], status: int, resp: Dict[str, Any]) -> Tuple[str, List[str]]:
    notes: List[str] = []
    if status != 200 or not isinstance(resp, dict) or not resp.get("ok"):
        return "FAIL", [f"HTTP {status}: {resp.get('error', 'unknown')}"]

    ck = case["check_kind"]
    exp = case["expect"]
    invalid = bool(resp.get("invalid_ecg_image"))
    inv_reason = resp.get("invalid_reason")
    ai_dx = resp.get("ai_diagnoses") or []
    codes = [str(d.get("code") or "").upper() for d in ai_dx]
    em = resp.get("effective_measurements") or {}
    hr = em.get("hr_bpm")
    hr_src = (em.get("sources") or {}).get("hr_bpm")
    rev_alert = bool(resp.get("lead_reversal_alert"))

    # Universal Invariant 1: CHB must never coexist with HIGH_GRADE_OR_2_TO_1_AV_BLOCK
    if "COMPLETE_HEART_BLOCK" in codes and ("HIGH_GRADE_OR_2_TO_1_AV_BLOCK" in codes or "HIGH_GRADE_AV_BLOCK" in codes):
        notes.append("CONFLICT: CHB coexisted with HIGH_GRADE_OR_2_TO_1_AV_BLOCK")

    # Universal Invariant 2: v5.3/v5.2 non-NSR must never coexist with NORMAL_SINUS_RHYTHM
    v52_non_nsr = any(
        str(d.get("source") or "") in ("subtle_omi_camera_v53", "subtle_omi_camera_v52", "rhythm_avb_pwave_v52")
        and str(d.get("code") or "").upper() != "NORMAL_SINUS_RHYTHM"
        for d in ai_dx
    )
    if v52_non_nsr and "NORMAL_SINUS_RHYTHM" in codes:
        notes.append("CONFLICT: NORMAL_SINUS_RHYTHM coexisted with v5.3/v5.2 pathology")

    # Universal Invariant 3: SVT never allowed when HR < 95
    if hr is not None and hr < 95 and any(c in ("SVT_NARROW", "SVT_TACHYCARDIA") for c in codes):
        notes.append(f"CONFLICT: SVT fired despite HR={hr} < 95")

    if ck == "reject_single_lead":
        if invalid and inv_reason == "single_lead_not_supported":
            return "PASS", ["Rejected cleanly as single_lead_not_supported"]
        return "FAIL", [f"Did NOT reject single-lead! invalid={invalid}, reason={inv_reason}, top={codes[:2]}"]

    if ck == "reject_invalid":
        if invalid:
            return "PASS", [f"Rejected cleanly ({inv_reason})"]
        return "FAIL", [f"Non-ECG/Blank was NOT rejected! top={codes[:2]}"]

    if invalid:
        if ck == "asystole_check":
            return "FAIL", [f"Asystole was rejected by blank-image gate ({inv_reason})"]
        return "FAIL", [f"Unexpectedly rejected as invalid ({inv_reason})"]

    if ck == "asystole_check":
        if any(c in ("ASYSTOLE", "ASYSTOLE_OR_SINUS_ARREST", "CARDIAC_ARREST") for c in codes):
            return "PASS", [f"Asystole detected cleanly: top={codes[:2]}"]
        return "FAIL", [f"MISSED ASYSTOLE! Returned top={codes[:3]} instead of ASYSTOLE"]

    if ck == "limb_only_mask":
        bad = set(codes) & {"WELLENS_SYNDROME", "DE_WINTER_T_WAVES", "BRUGADA_TYPE_1", "POSTERIOR_STEMI", "SGARBOSSA_POSITIVE", "ANTERIOR_SEPTAL_MI", "LBBB", "RBBB"}
        if bad:
            return "FAIL", [f"Limb-only leaked precordial codes: {sorted(bad)}"]
        return ("PASS" if not notes else "FAIL"), notes or [f"Accepted limb_only cleanly (mode={(resp.get('lead_subset_info') or {}).get('mode')})"]

    if ck == "precordial_only_mask":
        bad = set(codes) & {"INFERIOR_POSTERIOR_MI", "LMCA_OCCLUSION", "LAFB_LPFB", "LEAD_REVERSAL_RA_LA"}
        if bad or rev_alert:
            return "FAIL", [f"Chest-only leaked limb codes={sorted(bad)} or rev_alert={rev_alert}"]
        return ("PASS" if not notes else "FAIL"), notes or [f"Accepted chest_only cleanly (mode={(resp.get('lead_subset_info') or {}).get('mode')})"]

    if ck == "nsr_hr_no_lqt":
        t_hr = exp["target_hr"]
        err = abs(hr - t_hr) if hr is not None else 999
        if "LONG_QT" in codes or "LONG_QT_CRITICAL" in codes:
            notes.append("False LONG_QT on Normal_Tracing")
        if err > exp.get("tol", 14):
            notes.append(f"HR error too high: got {hr} ({hr_src}) vs true {t_hr}")
        return ("PASS" if not notes else "WARN"), notes or [f"HR={hr} ({hr_src}) vs {t_hr}, 0 false LQT"]

    if ck == "hr_low_guard":
        if "NORMAL_SINUS_RHYTHM" in codes:
            notes.append(f"NSR remained at low HR={hr}")
        return ("PASS" if not notes else "FAIL"), notes or [f"Low HR guard OK (HR={hr})"]

    if ck == "hr_high_guard":
        if "NORMAL_SINUS_RHYTHM" in codes:
            notes.append(f"NSR remained at high HR={hr}")
        return ("PASS" if not notes else "FAIL"), notes or [f"High HR guard OK (HR={hr})"]

    if ck == "ocr_priority":
        if hr_src == "printed_header" and hr == exp["hr"]:
            return "PASS", [f"OCR priority exact: HR={hr} (printed_header)"]
        return "WARN", [f"OCR read HR={hr} (src={hr_src}) vs printed {exp['hr']}"]

    if ck == "no_false_lqt" or ck == "lbbb_no_false_lqt":
        if "LONG_QT" in codes or "LONG_QT_CRITICAL" in codes:
            return "FAIL", ["False LONG_QT triggered"]
        return ("PASS" if not notes else "FAIL"), notes or ["No false LONG_QT"]

    if ck == "no_false_brugada":
        if "BRUGADA_TYPE_1" in codes:
            return "FAIL", ["False BRUGADA_TYPE_1 triggered"]
        return ("PASS" if not notes else "FAIL"), notes or ["No false Brugada"]

    if ck == "no_false_rev":
        if rev_alert:
            return "FAIL", [f"False lead_reversal_alert (prob={resp.get('lead_reversal_prob')}) on clean NSR"]
        return ("PASS" if not notes else "FAIL"), notes or [f"No false lead reversal (prob={resp.get('lead_reversal_prob')})"]

    if ck == "pure_nsr_clean":
        fatal = set(codes) & {"VF_OR_POLYMORPHIC_VT", "ASYSTOLE_OR_SINUS_ARREST", "STEMI", "POSTERIOR_STEMI", "HYPERKALEMIA_SEVERE", "BRUGADA_TYPE_1", "COMPLETE_HEART_BLOCK", "LONG_QT", "LONG_QT_CRITICAL"}
        if fatal or rev_alert:
            return "FAIL", [f"NSR FP! fatal={sorted(fatal)}, rev_alert={rev_alert}, top={codes[:3]}"]
        return ("PASS" if not notes else "FAIL"), notes or [f"Clean NSR (HR={hr} [{hr_src}], top={codes[:2]})"]

    if ck == "rotation_check":
        if resp.get("auto_rotated_180"):
            return ("PASS" if not notes else "FAIL"), notes or [f"Auto-rotated 180° OK, top={codes[:2]}"]
        return "WARN", [f"auto_rotated_180 was False; top={codes[:2]}"]

    return ("PASS" if not notes else "FAIL"), notes or [f"top={codes[:3]} | HR={hr} ({hr_src})"]


# ==============================================================================
# 5. MAIN RUNNER & MORNING REPORT GENERATOR
# ==============================================================================
def main() -> None:
    if os.path.exists(LOG_FILE):
        os.remove(LOG_FILE)
    _VERIFY_2X_IDS = {
        "C01","C02","C03","C04",
        "C05","C06",
        "C07","C08","C09",
        "C10","C11","C12",
        "C13","C14","C15","C16",
        "C19","C20","C21",
        "C27","C28",
        "C33","C34",
        "C39","C40",
        "C51","C52",
        "C58","C59",
        "C61","C62",
        "C63","C64",
        "C67","C68",
        "C80","C81",
        "C91","C92",
        "C95","C96","C97","C98","C99","C100",
    }
    cases = [c for c in build_100_cases() if c["id"] in _VERIFY_2X_IDS]
    log(f"=== Starting Code Blue 100-Case Overnight Forensic Audit against {API_URL} ===")
    t_start = time.time()
    results: List[Dict[str, Any]] = []
    counts = {"PASS": 0, "WARN": 0, "FAIL": 0}

    for idx, case in enumerate(cases, 1):
        cfg = dict(case["cfg"])
        manual_speed = cfg.pop("manual_speed", None)
        try:
            img_bytes = render_ecg_image(**cfg)
            status, resp, dt = call_ecg_api(img_bytes, f"{case['id']}.jpg", manual_speed=manual_speed)
            verdict, notes = evaluate_case(case, status, resp)
        except Exception as e:
            status, resp, dt = 0, {"error": traceback.format_exc()}, 0.0
            verdict, notes = "FAIL", [f"Exception: {e}"]

        counts[verdict] += 1
        em = (resp.get("effective_measurements") or {}) if isinstance(resp, dict) else {}
        ai_dx = (resp.get("ai_diagnoses") or []) if isinstance(resp, dict) else []
        v52 = ((resp.get("v4_specialists") or {}).get("v52_specialists") or {}) if isinstance(resp, dict) else {}

        rec = {
            "id": case["id"],
            "suite": case["suite"],
            "question": case["question"],
            "verdict": verdict,
            "notes": notes,
            "elapsed_sec": dt,
            "http_status": status,
            "invalid_ecg_image": resp.get("invalid_ecg_image") if isinstance(resp, dict) else None,
            "invalid_reason": resp.get("invalid_reason") if isinstance(resp, dict) else None,
            "lead_subset": (resp.get("lead_subset_info") or {}).get("mode") if isinstance(resp, dict) else None,
            "hr_bpm": em.get("hr_bpm"),
            "hr_source": (em.get("sources") or {}).get("hr_bpm"),
            "qrs_ms": em.get("qrs_ms"),
            "qtc_ms": em.get("qtc_ms"),
            "lead_rev_alert": resp.get("lead_reversal_alert") if isinstance(resp, dict) else None,
            "lead_rev_prob": resp.get("lead_reversal_prob") if isinstance(resp, dict) else None,
            "auto_rotated_180": resp.get("auto_rotated_180") if isinstance(resp, dict) else None,
            "top_ai_diagnoses": [
                {"code": d.get("code"), "prob": d.get("prob"), "source": d.get("source")}
                for d in ai_dx[:4]
            ],
            "v53_omi_fired": (v52.get("subtle_omi") or {}).get("fired"),
            "v52_rhy_fired": (v52.get("rhythm_avb") or {}).get("fired"),
            "v52_plc_top": (v52.get("placement_artifact") or {}).get("top_class"),
        }
        results.append(rec)
        log(f"[{idx:03d}/100] {case['id']} ({case['suite']}) -> {verdict} ({dt}s) | HR={rec['hr_bpm']} [{rec['hr_source']}] | top={[d['code'] for d in rec['top_ai_diagnoses'][:2]]} | {'; '.join(notes)}")

        # Incremental JSON save every 10 cases so progress is never lost
        if idx % 10 == 0 or idx == len(cases):
            with open(REPORT_JSON, "w", encoding="utf-8") as f:
                json.dump({"generated_at": datetime.now(timezone.utc).isoformat(), "summary": counts, "results": results}, f, ensure_ascii=False, indent=2)

        time.sleep(1.5)  # Polite cooldown for live OVH users

    total_min = round((time.time() - t_start) / 60.0, 1)
    # Write clean morning Markdown report
    md = [
        f"# تقرير المراجعة الليلية الشاملة — Code Blue ECG Engine — 2x-Minimum Fix Verification (45 حالة)",
        f"- **تاريخ التشغيل (UTC):** {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M')}",
        f"- **الزمن الكلي:** {total_min} دقيقة",
        f"- **النتيجة الإجمالية:** ✅ PASS: **{counts['PASS']}** | ⚠️ WARN: **{counts['WARN']}** | ❌ FAIL: **{counts['FAIL']}**",
        "",
        "## الحالات التي تحتاج انتباهك فوراً (FAIL & WARN)",
        "",
    ]
    issues = [r for r in results if r["verdict"] != "PASS"]
    if not issues:
        md.append("🎉 **صفر أخطاء أو تحذيرات across الـ 100 حالة!**")
    else:
        for r in issues:
            md.append(f"- **{r['id']} [{r['verdict']}] ({r['suite']})** — {r['question']}")
            md.append(f"  - الملاحظة: `{' ; '.join(r['notes'])}`")
            md.append(f"  - النبض: `{r['hr_bpm']}` (`{r['hr_source']}`) | أعلى التشخيصات: `{r['top_ai_diagnoses'][:3]}`")

    md.extend(["", "## جدول الـ 100 حالة بالكامل", "", "| الحالة | المجموعة | النتيجة | الزمن | HR (المصدر) | أعلى تشخيصات | الملاحظة |", "|---|---|---|---|---|---|---|"])
    for r in results:
        top_str = ", ".join(f"{d['code']}({d['prob']})" for d in r["top_ai_diagnoses"][:2]) or (f"REJECT:{r['invalid_reason']}" if r["invalid_ecg_image"] else "—")
        md.append(f"| {r['id']} | {r['suite']} | {r['verdict']} | {r['elapsed_sec']}s | {r['hr_bpm']} ({r['hr_source']}) | {top_str} | {'; '.join(r['notes'])} |")

    with open(REPORT_MD, "w", encoding="utf-8") as f:
        f.write("\n".join(md) + "\n")

    log(f"=== AUDIT COMPLETE in {total_min} min | PASS={counts['PASS']} WARN={counts['WARN']} FAIL={counts['FAIL']} ===")
    log(f"Reports saved to: {REPORT_MD} and {REPORT_JSON}")


if __name__ == "__main__":
    main()