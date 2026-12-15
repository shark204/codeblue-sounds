#!/usr/bin/env python3
"""
Code Blue ECG Engine v5.11 — Blinded External Lockbox Benchmark Runner
======================================================================
Runs TWO independent, zero-tuning external evaluations on unseen CC BY 4.0 datasets:
  1. CODE-test (Brazil, Ribeiro et al., Nature Comms 2020 — 827 12-lead ECGs, Zenodo 3765780)
  2. SPHDB (China, Liu et al., Scientific Data 2022 — Stratified Balanced Subset from 25,770 ECGs,
     Figshare collection 5779802, capped per class & 1 ECG per unique patient)

Usage on OVHcloud VPS (ubuntu@51.254.209.79):
  python3 run_external_benchmarks.py --api http://127.0.0.1:8080 --sph-cap 25

Outputs:
  /tmp/codeblue_ext_bench/external_validation_report.json
  /tmp/codeblue_ext_bench/external_validation_report.md
"""

import argparse
import io
import json
import math
import os
import random
import subprocess
import tarfile
import zipfile
import time
import urllib.request
from collections import defaultdict
from pathlib import Path

import h5py
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import requests

WORK_DIR = Path("/tmp/codeblue_ext_bench")
LEAD_NAMES_12 = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]
GRID_LAYOUT_4X3 = [
    ["I", "aVR", "V1", "V4"],
    ["II", "aVL", "V2", "V5"],
    ["III", "aVF", "V3", "V6"],
]


def wilson_ci(k: int, n: int, z: float = 1.959963984540054):
    """Exact 95% Wilson score confidence interval."""
    if n == 0:
        return (0.0, 0.0, 0.0)
    p = k / n
    denom = 1.0 + (z * z) / n
    center = (p + (z * z) / (2.0 * n)) / denom
    half = (z * math.sqrt((p * (1.0 - p) + (z * z) / (4.0 * n)) / n)) / denom
    return (round(p * 100, 2), round(max(0.0, center - half) * 100, 2), round(min(1.0, center + half) * 100, 2))


def compute_binary_metrics(y_true, y_pred):
    tp = sum(1 for t, p in zip(y_true, y_pred) if t == 1 and p == 1)
    tn = sum(1 for t, p in zip(y_true, y_pred) if t == 0 and p == 0)
    fp = sum(1 for t, p in zip(y_true, y_pred) if t == 0 and p == 1)
    fn = sum(1 for t, p in zip(y_true, y_pred) if t == 1 and p == 0)
    sens, sens_lo, sens_hi = wilson_ci(tp, tp + fn)
    spec, spec_lo, spec_hi = wilson_ci(tn, tn + fp)
    ppv, ppv_lo, ppv_hi = wilson_ci(tp, tp + fp)
    npv, npv_lo, npv_hi = wilson_ci(tn, tn + fn)
    f1 = round((2 * tp) / (2 * tp + fp + fn) * 100, 2) if (2 * tp + fp + fn) > 0 else 0.0
    return {
        "n_pos": tp + fn,
        "n_neg": tn + fp,
        "tp": tp, "fp": fp, "tn": tn, "fn": fn,
        "sensitivity": f"{sens:.1f}% ({sens_lo:.1f}-{sens_hi:.1f}%)",
        "specificity": f"{spec:.1f}% ({spec_lo:.1f}-{spec_hi:.1f}%)",
        "ppv": f"{ppv:.1f}% ({ppv_lo:.1f}-{ppv_hi:.1f}%)",
        "npv": f"{npv:.1f}% ({npv_lo:.1f}-{npv_hi:.1f}%)",
        "f1": f"{f1:.1f}%",
    }


def render_12lead_ecg_png(signal_12xT: np.ndarray, fs: float, lead_order=LEAD_NAMES_12) -> bytes:
    """
    Renders a standard clinical 12-lead ECG (25 mm/s, 10 mm/mV, 4x3 + Lead II rhythm strip)
    with calibration pulse (1.0 mV x 0.20 s) and millimeter paper grid.
    signal_12xT: shape (12, T) in millivolts (mV).
    """
    lead_idx = {name: i for i, name in enumerate(lead_order)}
    total_samples = signal_12xT.shape[1]
    dur_s = min(10.0, total_samples / fs)
    seg_len = int(round(2.5 * fs))

    # Standard ECG paper dimensions: 250 mm wide (10s @ 25mm/s) + 12mm margin; 160 mm tall
    fig_w_in, fig_h_in = 11.0, 7.2
    fig = plt.figure(figsize=(fig_w_in, fig_h_in), dpi=180, facecolor="#fff8f8")
    ax = fig.add_axes([0.02, 0.04, 0.96, 0.92], facecolor="#fff8f8")

    # Coordinate system in millimeters: X in [0, 265], Y in [0, 170]
    ax.set_xlim(0, 265)
    ax.set_ylim(0, 170)
    ax.set_xticks([])
    ax.set_yticks([])
    for sp in ax.spines.values():
        sp.set_visible(False)

    # Minor (1 mm) & Major (5 mm) clinical red grid
    for x in range(0, 266, 1):
        ax.axvline(x, color="#f7caca", linewidth=0.35 if x % 5 else 0.75, zorder=0)
    for y in range(0, 171, 1):
        ax.axhline(y, color="#f7caca", linewidth=0.35 if y % 5 else 0.75, zorder=0)

    # Calibration pulse helper (5 mm = 0.20s wide, 10 mm = 1.0 mV tall)
    def draw_cal_pulse(x0, y0):
        px = [x0, x0 + 1.5, x0 + 1.5, x0 + 6.5, x0 + 6.5, x0 + 8.0]
        py = [y0, y0, y0 + 10.0, y0 + 10.0, y0, y0]
        ax.plot(px, py, color="#111111", linewidth=0.95, zorder=3)

    row_y = [138.0, 100.0, 62.0]  # 3 rows for 4x3 layout
    for r_i, row in enumerate(GRID_LAYOUT_4X3):
        y_base = row_y[r_i]
        draw_cal_pulse(3.0, y_base)
        for c_i, lname in enumerate(row):
            x_start = 13.0 + c_i * 62.5  # 2.5s * 25mm/s = 62.5mm
            s0 = c_i * seg_len
            s1 = min(total_samples, s0 + seg_len)
            if s1 <= s0:
                s0, s1 = 0, min(total_samples, seg_len)
            seg = signal_12xT[lead_idx[lname], s0:s1]
            # Clip extreme artifacts > +/- 3.5 mV for clean visual paper layout
            seg = np.clip(seg, -3.5, 3.5)
            t_mm = x_start + (np.arange(len(seg)) / fs) * 25.0
            y_mm = y_base + seg * 10.0
            ax.plot(t_mm, y_mm, color="#111111", linewidth=0.85, zorder=4)
            ax.text(x_start + 1.5, y_base + 12.5, lname, fontsize=8.5, fontweight="bold", color="#111111", zorder=5)

    # Bottom Rhythm Strip (Lead II, full 10s = 250 mm)
    y_rhythm = 22.0
    draw_cal_pulse(3.0, y_rhythm)
    r_samples = min(total_samples, int(round(10.0 * fs)))
    r_seg = np.clip(signal_12xT[lead_idx["II"], :r_samples], -3.5, 3.5)
    t_r = 13.0 + (np.arange(len(r_seg)) / fs) * 25.0
    ax.plot(t_r, y_rhythm + r_seg * 10.0, color="#111111", linewidth=0.85, zorder=4)
    ax.text(14.5, y_rhythm + 12.5, "II", fontsize=8.5, fontweight="bold", color="#111111", zorder=5)
    ax.text(13.0, 4.0, "25 mm/s   10 mm/mV   12-Lead Standard ECG", fontsize=7.5, color="#333333", zorder=5)

    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=180)
    plt.close(fig)
    return buf.getvalue()


def discover_predict_endpoint(api_base: str) -> str:
    """Auto-discovers the image analysis endpoint on the local OVH FastAPI server."""
    api_base = api_base.rstrip("/")
    try:
        r = requests.get(f"{api_base}/openapi.json", timeout=10)
        if r.ok:
            paths = r.json().get("paths", {})
            for cand in ["/predict", "/analyze", "/ecg/analyze", "/api/analyze", "/v1/predict"]:
                if cand in paths:
                    return f"{api_base}{cand}"
            for p, methods in paths.items():
                if "post" in methods and any(k in p.lower() for k in ("predict", "analyz", "ecg")):
                    return f"{api_base}{p}"
    except Exception:
        pass
    return f"{api_base}/predict"


def extract_predicted_codes(resp_json: dict) -> set:
    """Extracts all canonical predicted diagnosis codes from Code Blue v5.11 JSON response."""
    codes = set()
    def _walk(obj):
        if isinstance(obj, dict):
            for k, v in obj.items():
                if k in ("code", "diagnosis_code", "canonical_code", "id") and isinstance(v, str):
                    codes.add(v.upper())
                elif k in ("top3", "all_codes", "codes", "primary_codes", "findings", "primaryFindings", "diagnoses"):
                    if isinstance(v, list):
                        for item in v:
                            if isinstance(item, str):
                                codes.add(item.upper())
                            else:
                                _walk(item)
                elif isinstance(v, (dict, list)):
                    _walk(v)
        elif isinstance(obj, list):
            for item in obj:
                _walk(item)
    _walk(resp_json)
    return codes


def query_codeblue(endpoint: str, png_bytes: bytes, timeout: int = 60) -> dict:
    for field_name in ("file", "image"):
        try:
            r = requests.post(
                endpoint,
                files={field_name: ("ecg.png", png_bytes, "image/png")},
                timeout=timeout,
            )
            if r.status_code == 200:
                return r.json()
            if r.status_code != 422:
                return {"_error": f"HTTP {r.status_code}: {r.text[:200]}"}
        except Exception as e:
            return {"_error": str(e)}
    return {"_error": "HTTP 422 on both 'file' and 'image' form fields"}


BROWSER_UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"


def download_file(url: str, dest: Path):
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 1024:
        print(f"  [cached] {dest.name} ({dest.stat().st_size // 1024} KB)")
        return
    print(f"  [downloading] {dest.name} from {url} ...")
    cmd = [
        "curl", "-fSL", "--retry", "5", "--retry-delay", "5",
        "--connect-timeout", "30",
        "-A", BROWSER_UA,
        "-o", str(dest), url,
    ]
    if dest.exists() and dest.stat().st_size > 0:
        cmd.insert(-3, "-C")
        cmd.insert(-3, "-")
    res = subprocess.run(cmd, check=False)
    if res.returncode == 0 and dest.exists() and dest.stat().st_size > 1024:
        return
    # Fallback to streaming Python requests (handles S3/Figshare redirects cleanly)
    print(f"  [fallback] curl exit {res.returncode}, streaming via requests ...")
    if dest.exists():
        dest.unlink()
    with requests.get(url, headers={"User-Agent": BROWSER_UA}, stream=True, timeout=120) as r:
        r.raise_for_status()
        with open(dest, "wb") as f:
            for chunk in r.iter_content(chunk_size=1024 * 1024):
                if chunk:
                    f.write(chunk)


# =====================================================================
# TEST 1: CODE-test (Brazil — 827 Cardiologist-Adjudicated 12-Lead ECGs)
# =====================================================================
CODE_TEST_CLASS_MAP = {
    "1dAVb": {"FIRST_DEGREE_AV_BLOCK"},
    "RBBB": {"RBBB", "BIFASCICULAR_BLOCK", "TRIFASCICULAR_BLOCK_PATTERN"},
    "LBBB": {"LBBB"},
    "SB": {"SINUS_BRADYCARDIA", "BRADYCARDIA", "MARKED_BRADYCARDIA"},
    "AF": {"ATRIAL_FIBRILLATION"},
    "ST": {"SINUS_TACHYCARDIA"},
}


def run_code_test(endpoint: str, limit: int = 0) -> dict:
    print("\n=== TEST 1: CODE-test (Brazil, Zenodo 3765780, CC BY 4.0) ===")
    base = WORK_DIR / "code_test"
    zip_path = base / "data.zip"
    extract_dir = base / "extracted"
    if not extract_dir.exists() or not any(extract_dir.rglob("*.hdf5")):
        download_file("https://zenodo.org/records/3765780/files/data.zip?download=1", zip_path)
        print("  [extracting] data.zip ...")
        extract_dir.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(zip_path, "r") as zf:
            zf.extractall(extract_dir)
    h5_path = next(extract_dir.rglob("*.hdf5"), None) or next(extract_dir.rglob("*.h5"), None)
    csv_path = next((f for f in extract_dir.rglob("*.csv") if "gold_standard" in f.name.lower()), None)
    if not h5_path or not csv_path:
        raise RuntimeError("Missing hdf5 or gold_standard.csv inside data.zip")

    df = pd.read_csv(csv_path)
    # CODE-test lead order is standard: DI, DII, DIII, AVR, AVL, AVF, V1..V6
    with h5py.File(h5_path, "r") as f:
        key = "tracings" if "tracings" in f else list(f.keys())[0]
        tracings = f[key][:]  # shape (827, 4096, 12)

    n_total = len(df) if limit <= 0 else min(limit, len(df))
    ckpt_path = WORK_DIR / "code_test_preds.jsonl"
    cached_preds = {}
    if ckpt_path.exists():
        for line in ckpt_path.read_text(encoding="utf-8").splitlines():
            if line.strip():
                rec = json.loads(line)
                cached_preds[int(rec["idx"])] = set(rec["pred_codes"])
        if cached_preds:
            print(f"  [resume] Loaded {len(cached_preds)} cached CODE-test predictions from {ckpt_path.name}")

    y_true = {c: [] for c in CODE_TEST_CLASS_MAP}
    y_pred = {c: [] for c in CODE_TEST_CLASS_MAP}
    errors = 0
    t0 = time.time()

    with open(ckpt_path, "a", encoding="utf-8") as ckpt_f:
        for i in range(n_total):
            if i in cached_preds:
                pred_codes = cached_preds[i]
            else:
                sig = tracings[i].T.astype(np.float32)  # (12, 4096), fs=400 Hz, units in mV
                nz = np.where(np.abs(sig).sum(axis=0) > 1e-6)[0]
                if len(nz) > 400:
                    sig = sig[:, nz[0]:nz[-1] + 1]
                png = render_12lead_ecg_png(sig, fs=400.0)
                resp = query_codeblue(endpoint, png)
                if "_error" in resp:
                    if errors == 0:
                        print(f"  [first error] {resp['_error']}")
                    errors += 1
                    continue
                pred_codes = extract_predicted_codes(resp)
                if i == 0:
                    print(f"  [sample resp keys] {list(resp.keys())[:10]} -> extracted codes: {sorted(pred_codes)[:8]}")
                ckpt_f.write(json.dumps({"idx": i, "pred_codes": sorted(pred_codes)}) + "\n")
                ckpt_f.flush()
            for cls, mapped_codes in CODE_TEST_CLASS_MAP.items():
                if cls in df.columns:
                    y_true[cls].append(int(df.iloc[i][cls]))
                    y_pred[cls].append(1 if (pred_codes & mapped_codes) else 0)
            if (i + 1) % 50 == 0 or (i + 1) == n_total:
                print(f"  CODE-test progress: {i + 1}/{n_total} (errors={errors}, elapsed={time.time()-t0:.0f}s)")

    metrics = {cls: compute_binary_metrics(y_true[cls], y_pred[cls]) for cls in CODE_TEST_CLASS_MAP if y_true[cls]}
    return {
        "dataset": "CODE-test (Brazil, Ribeiro et al., Nature Comms 2020)",
        "license": "CC BY 4.0",
        "evaluated": n_total - errors,
        "errors": errors,
        "elapsed_sec": round(time.time() - t0, 1),
        "per_class_metrics": metrics,
    }


# =====================================================================
# TEST 2: SPHDB (China — Stratified Balanced Subset, Figshare 5779802)
# =====================================================================
# Standardized AHA Primary Statement Codes -> Clinical Evaluation Buckets
SPH_AHA_BUCKETS = {
    "NORMAL_SINUS_RHYTHM": ({"1"}, {"NORMAL_SINUS_RHYTHM"}),
    "SINUS_TACHYCARDIA": ({"21"}, {"SINUS_TACHYCARDIA"}),
    "SINUS_BRADYCARDIA": ({"22"}, {"SINUS_BRADYCARDIA", "BRADYCARDIA", "MARKED_BRADYCARDIA"}),
    "ATRIAL_FIBRILLATION": ({"50"}, {"ATRIAL_FIBRILLATION"}),
    "ATRIAL_FLUTTER": ({"51"}, {"ATRIAL_FLUTTER"}),
    "SVT": ({"54", "55", "56"}, {"SVT_NARROW"}),
    "PVC_ECTOPY": ({"60"}, {"VENTRICULAR_ECTOPY", "PVC_BIGEMINY"}),
    "FIRST_DEGREE_AV_BLOCK": ({"82"}, {"FIRST_DEGREE_AV_BLOCK"}),
    "HIGH_GRADE_AV_BLOCK": ({"83", "84", "85", "86", "88"}, {"MOBITZ_I_AV_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "COMPLETE_HEART_BLOCK"}),
    "LBBB": ({"104"}, {"LBBB"}),
    "RBBB": ({"106"}, {"RBBB", "BIFASCICULAR_BLOCK", "TRIFASCICULAR_BLOCK_PATTERN"}),
    "LAFB": ({"101"}, {"LAFB", "FASCICULAR_BLOCK", "BIFASCICULAR_BLOCK"}),
    "WPW_PATTERN": ({"108"}, {"WPW_PATTERN"}),
    "PACEMAKER_RHYTHM": ({"120", "121", "122", "123", "125"}, {"PACEMAKER_RHYTHM"}),
    "LVH": ({"142"}, {"LVH"}),
    "MYOCARDIAL_INFARCTION": ({"160", "161", "162", "163", "164", "165"}, {"STEMI", "POSTERIOR_STEMI", "OLD_MI_WIDE", "INFERIOR_POSTERIOR_MI", "NSTEMI_ISCHEMIA"}),
}


def parse_aha_codes(raw_str: str) -> set:
    """Parses SPH AHA_Code column (e.g., '22+23;106') into primary numeric codes."""
    if not isinstance(raw_str, str):
        return set()
    codes = set()
    for part in raw_str.replace("+", ";").replace(",", ";").split(";"):
        tok = part.strip()
        if tok:
            codes.add(tok)
    return codes


def run_sph_stratified_test(endpoint: str, cap_per_class: int = 25, seed: int = 42) -> dict:
    print(f"\n=== TEST 2: SPHDB Stratified Balanced Subset (cap={cap_per_class}/class, 1 ECG/patient) ===")
    base = WORK_DIR / "sphdb"
    articles = requests.get("https://api.figshare.com/v2/collections/5779802/articles?page_size=50", timeout=90).json()

    meta_url = tar_url = None
    for art in articles:
        art_detail = requests.get(f"https://api.figshare.com/v2/articles/{art['id']}", timeout=90).json()
        for f in art_detail.get("files", []):
            name = f["name"].lower()
            if name == "metadata.csv":
                meta_url = f["download_url"]
            elif "records" in name and (name.endswith(".tar.gz") or name.endswith(".tgz")):
                tar_url = f["download_url"]

    if not meta_url or not tar_url:
        raise RuntimeError("Could not locate metadata.csv and records.tar.gz in Figshare collection 5779802.")

    meta_path = base / "metadata.csv"
    tar_path = base / "records.tar.gz"
    download_file(meta_url, meta_path)

    df = pd.read_csv(meta_path)
    # 1. Deduplicate strictly to 1 ECG per unique patient
    rng = random.Random(seed)
    df = df.sample(frac=1.0, random_state=seed).drop_duplicates(subset=["Patient_ID"], keep="first").reset_index(drop=True)

    # 2. Stratified balanced sampling: rare classes picked first so common classes don't crowd them out
    row_codes = [parse_aha_codes(x) for x in df["AHA_Code"]]
    bucket_candidates = {b: [] for b in SPH_AHA_BUCKETS}
    for idx, cset in enumerate(row_codes):
        for b, (aha_set, _) in SPH_AHA_BUCKETS.items():
            if cset & aha_set:
                # For NORMAL_SINUS_RHYTHM, require PURE normal (only code '1')
                if b == "NORMAL_SINUS_RHYTHM" and cset != {"1"}:
                    continue
                bucket_candidates[b].append(idx)

    # Sort buckets rarest -> most common for balanced selection
    selected_indices = set()
    bucket_counts = defaultdict(int)
    for b in sorted(SPH_AHA_BUCKETS.keys(), key=lambda k: len(bucket_candidates[k])):
        cands = [i for i in bucket_candidates[b] if i not in selected_indices]
        rng.shuffle(cands)
        need = max(0, cap_per_class - bucket_counts[b])
        for idx in cands[:need]:
            selected_indices.add(idx)
            for ob, (aha_set, _) in SPH_AHA_BUCKETS.items():
                if row_codes[idx] & aha_set:
                    if ob == "NORMAL_SINUS_RHYTHM" and row_codes[idx] != {"1"}:
                        continue
                    bucket_counts[ob] += 1

    selected_df = df.loc[sorted(selected_indices)].reset_index(drop=True)
    needed_ids = set(selected_df["ECG_ID"].astype(str))
    print(f"  Selected {len(selected_df)} unique-patient balanced ECGs across {len(SPH_AHA_BUCKETS)} clinical classes:")
    for b, cnt in sorted(bucket_counts.items(), key=lambda x: -x[1]):
        print(f"    - {b}: {cnt}")

    # 3. Download tar.gz and extract ONLY the selected HDF5 files
    download_file(tar_url, tar_path)
    extract_dir = base / "selected_h5"
    extract_dir.mkdir(parents=True, exist_ok=True)
    extracted_map = {}
    with tarfile.open(tar_path, "r:gz") as tf:
        for member in tf.getmembers():
            stem = Path(member.name).stem
            if stem in needed_ids and member.name.endswith(".h5"):
                out_f = extract_dir / f"{stem}.h5"
                if not out_f.exists():
                    with tf.extractfile(member) as src, open(out_f, "wb") as dst:
                        dst.write(src.read())
                extracted_map[stem] = out_f

    # 4. Run blinded inference once (Zero Tuning) with per-ECG checkpointing
    ckpt_path = WORK_DIR / f"sphdb_cap{cap_per_class}_preds.jsonl"
    cached_preds = {}
    if ckpt_path.exists():
        for line in ckpt_path.read_text(encoding="utf-8").splitlines():
            if line.strip():
                rec = json.loads(line)
                cached_preds[str(rec["ecg_id"])] = set(rec["pred_codes"])
        if cached_preds:
            print(f"  [resume] Loaded {len(cached_preds)} cached SPHDB predictions from {ckpt_path.name}")

    y_true = {b: [] for b in SPH_AHA_BUCKETS}
    y_pred = {b: [] for b in SPH_AHA_BUCKETS}
    errors = 0
    t0 = time.time()

    with open(ckpt_path, "a", encoding="utf-8") as ckpt_f:
        for i, row in selected_df.iterrows():
            eid = str(row["ECG_ID"])
            if eid in cached_preds:
                pred_codes = cached_preds[eid]
            else:
                h5_f = extracted_map.get(eid)
                if not h5_f:
                    errors += 1
                    continue
                with h5py.File(h5_f, "r") as f:
                    sig = f["ecg"][:]  # SPH shape is (12, T) at 500 Hz in mV
                    if sig.shape[0] != 12 and sig.shape[1] == 12:
                        sig = sig.T
                png = render_12lead_ecg_png(sig.astype(np.float32), fs=500.0)
                resp = query_codeblue(endpoint, png)
                if "_error" in resp:
                    errors += 1
                    continue
                pred_codes = extract_predicted_codes(resp)
                ckpt_f.write(json.dumps({"ecg_id": eid, "pred_codes": sorted(pred_codes)}) + "\n")
                ckpt_f.flush()
            cset = parse_aha_codes(row["AHA_Code"])
            for b, (aha_set, cb_codes) in SPH_AHA_BUCKETS.items():
                gt = 1 if (cset == {"1"} if b == "NORMAL_SINUS_RHYTHM" else bool(cset & aha_set)) else 0
                y_true[b].append(gt)
                y_pred[b].append(1 if (pred_codes & cb_codes) else 0)
            if (i + 1) % 25 == 0 or (i + 1) == len(selected_df):
                print(f"  SPHDB progress: {i + 1}/{len(selected_df)} (errors={errors}, elapsed={time.time()-t0:.0f}s)")

    metrics = {b: compute_binary_metrics(y_true[b], y_pred[b]) for b in SPH_AHA_BUCKETS if sum(y_true[b]) > 0}
    return {
        "dataset": f"SPHDB Stratified Balanced Subset (China, Liu et al., Scientific Data 2022 · cap={cap_per_class}/class, 1 ECG/patient)",
        "license": "CC BY 4.0",
        "evaluated": len(selected_df) - errors,
        "errors": errors,
        "elapsed_sec": round(time.time() - t0, 1),
        "per_class_metrics": metrics,
    }


def write_markdown_report(results: list, out_md: Path):
    lines = ["# Code Blue ECG Engine v5.11 — External Blinded Validation Report\n"]
    for res in results:
        lines.append(f"## {res['dataset']}")
        lines.append(f"- License: `{res['license']}` | Evaluated: **{res['evaluated']}** | Errors: {res['errors']} | Time: {res['elapsed_sec']}s\n")
        lines.append("| Clinical Class | Pos (N) | Sensitivity (95% CI) | Specificity (95% CI) | PPV (95% CI) | NPV (95% CI) | F1 |")
        lines.append("| :--- | :---: | :---: | :---: | :---: | :---: | :---: |")
        for cls, m in res["per_class_metrics"].items():
            lines.append(f"| `{cls}` | {m['n_pos']} | {m['sensitivity']} | {m['specificity']} | {m['ppv']} | {m['npv']} | {m['f1']} |")
        lines.append("")
    out_md.write_text("\n".join(lines), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--api", default="http://127.0.0.1:8080", help="Code Blue backend URL")
    parser.add_argument("--sph-cap", type=int, default=25, help="Max ECGs per class in SPHDB balanced subset")
    parser.add_argument("--code-limit", type=int, default=0, help="Optional limit on CODE-test (0 = full 827)")
    parser.add_argument("--skip-code", action="store_true")
    parser.add_argument("--skip-sph", action="store_true")
    args = parser.parse_args()

    WORK_DIR.mkdir(parents=True, exist_ok=True)
    endpoint = discover_predict_endpoint(args.api)
    print(f"Using Code Blue inference endpoint: {endpoint}")

    out_json = WORK_DIR / "external_validation_report.json"
    out_md = WORK_DIR / "external_validation_report.md"
    results = []

    if not args.skip_code:
        res_code = run_code_test(endpoint, limit=args.code_limit)
        results.append(res_code)
        out_json.write_text(json.dumps(results, indent=2), encoding="utf-8")
        write_markdown_report(results, out_md)
        print(f"  [saved checkpoint report] {out_md}")
    if not args.skip_sph:
        res_sph = run_sph_stratified_test(endpoint, cap_per_class=args.sph_cap)
        results.append(res_sph)
        out_json.write_text(json.dumps(results, indent=2), encoding="utf-8")
        write_markdown_report(results, out_md)
        print(f"  [saved final report] {out_md}")

    print("\n================ FINAL REPORT ================")
    print(out_md.read_text(encoding="utf-8"))
    print(f"Saved JSON: {out_json}")
    print(f"Saved MD  : {out_md}")


if __name__ == "__main__":
    main()