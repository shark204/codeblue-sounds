r"""
Code Blue ECG — Zero-Leakage Independent Eval Set Exporter (Real Hospital Phone Photos + Thin-Line Fold-10 ECGs)

Exports strictly held-out, SHA-256-unique ECG images from Modal `/vol` directly into:
  F:\codeblue-sounds\hf_ecg_space\eval_images\
  F:\codeblue-sounds\hf_ecg_space\eval_images_200.zip
  F:\codeblue-sounds\hf_ecg_space\eval_manifest.json

STRICT ZERO-LEAKAGE SOURCES (NEVER used in training Folds 1-8 or Fold-9 calibration/thresholding):
  1) PM-ECG-ID REAL Hospital Phone-Camera ECG Photos mapped strictly to PTB-XL `strat_fold == 10`
     (takes ALL available Fold-10 CRITICAL phone photos + up to 50 Fold-10 NORMAL real phone photos)
  2) PTB-XL `strat_fold == 10` Held-Out 12-Lead WFDB rendered with realistic THIN thermal-paper traces
     (`thickness=1`, soft charcoal ink, authentic hospital pink grid + 1 mV calibration pulse) to complete N=100/100.

Run in Colab:
  !modal run hf_ecg_space/export_independent_eval_set.py --n-critical 100 --n-normal 100
"""
import ast
import base64
import hashlib
import json
import os
import re
import shutil
import zipfile
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List

import modal

app = modal.App("codeblue-export-independent-eval")
vol = modal.Volume.from_name("codeblue-ecg-vol", create_if_missing=False)

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libgl1", "libglib2.0-0")
    .pip_install("pandas", "numpy", "wfdb", "opencv-python-headless")
)

SCP_CRITICAL_MAP = {
    "AMI": "ANTERIOR_SEPTAL_MI",
    "ASMI": "ANTERIOR_SEPTAL_MI",
    "ALMI": "ANTERIOR_SEPTAL_MI",
    "ILMI": "ANTERIOR_SEPTAL_MI",
    "INJAS": "ANTERIOR_SEPTAL_MI",
    "INJAP": "ANTERIOR_SEPTAL_MI",
    "IMI": "INFERIOR_POSTERIOR_MI",
    "IPMI": "INFERIOR_POSTERIOR_MI",
    "PMI": "INFERIOR_POSTERIOR_MI",
    "IPLMI": "INFERIOR_POSTERIOR_MI",
    "INJIN": "INFERIOR_POSTERIOR_MI",
    "INJIL": "INFERIOR_POSTERIOR_MI",
    "LMI": "LATERAL_MI",
    "INJAL": "LATERAL_MI",
    "INJLA": "LATERAL_MI",
    "2AVB": "HIGH_GRADE_AV_BLOCK",
    "3AVB": "HIGH_GRADE_AV_BLOCK",
    "WPW": "WPW_PREEXCITATION",
}

ACCEPTABLE_ALIASES: Dict[str, List[str]] = {
    "ANTERIOR_SEPTAL_MI": ["ANTERIOR_SEPTAL_MI", "STEMI", "STEMI_ANTERIOR"],
    "INFERIOR_POSTERIOR_MI": ["INFERIOR_POSTERIOR_MI", "STEMI", "STEMI_INFERIOR", "POSTERIOR_STEMI"],
    "LATERAL_MI": ["LATERAL_MI", "STEMI"],
    "HIGH_GRADE_AV_BLOCK": ["HIGH_GRADE_AV_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "COMPLETE_HEART_BLOCK", "MOBITZ_II_AV_BLOCK"],
    "WPW_PREEXCITATION": ["WPW_PREEXCITATION", "WPW_PATTERN", "PRE_EXCITED_AFIB"],
    "NORMAL_SINUS_RHYTHM": ["NORMAL_SINUS_RHYTHM"],
}


@app.function(image=image, cpu=4.0, memory=8192, timeout=360, volumes={"/vol": vol})
def collect_independent_cases(n_critical: int = 100, n_normal: int = 100) -> Dict[str, Any]:
    import cv2
    import numpy as np
    import pandas as pd
    import wfdb

    vol.reload()
    ptb_dir = "/vol/ptbxl"
    pm_dir = "/vol/pmcardio"

    selected_crit: List[Dict[str, Any]] = []
    selected_norm: List[Dict[str, Any]] = []
    seen_hashes = set()
    seen_pids_crit, seen_pids_norm = set(), set()
    diagnostics: Dict[str, Any] = {}

    def render_ptbxl_thin_sheet(wfdb_rel_path: str) -> bytes:
        """Realistic thin-line hospital thermal ECG paper (thickness=1, crisp pink grid, 1 mV cal pulse)."""
        sig, _ = wfdb.rdsamp(os.path.join(ptb_dir, wfdb_rel_path))
        sig = np.nan_to_num(sig, 0.0)
        H, W = 768, 1152
        # Authentic pale rose/white hospital ECG paper
        img = np.full((H, W, 3), (246, 242, 250), dtype=np.uint8)
        px_mm = (W - 60) / 250.0
        step_sm = max(4, int(round(px_mm)))
        step_lg = max(20, int(round(px_mm * 5)))
        for x in range(0, W, step_sm):
            c = (206, 182, 224) if (x % step_lg < step_sm) else (234, 222, 242)
            cv2.line(img, (x, 0), (x, H), c, 1)
        for y in range(0, H, step_sm):
            c = (206, 182, 224) if (y % step_lg < step_sm) else (234, 222, 242)
            cv2.line(img, (0, y), (W, y), c, 1)

        lead_names = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]
        n_s = sig.shape[0]
        row_h = H // 4
        left_pad = 44
        col_w = (W - left_pad - 20) // 4
        seg = n_s // 4
        px_mv = px_mm * 10.0
        ink = (46, 48, 52)  # Realistic dark charcoal thermal ink (NOT heavy thick black)

        for row_i in range(4):
            y0 = int((row_i + 0.55) * row_h)
            # 1 mV calibration pulse on left edge
            cal_h = int(round(px_mv))
            cal_pts = np.array([
                [10, y0], [16, y0], [16, y0 - cal_h], [32, y0 - cal_h], [32, y0], [38, y0]
            ], dtype=np.int32).reshape(-1, 1, 2)
            cv2.polylines(img, [cal_pts], False, ink, 1, cv2.LINE_AA)

            if row_i < 3:
                for col_i in range(4):
                    l_idx = col_i * 3 + row_i
                    x0 = left_pad + col_i * col_w
                    s0, s1 = col_i * seg, min(n_s, (col_i + 1) * seg)
                    xs = np.linspace(x0 + 4, x0 + col_w - 4, s1 - s0).astype(np.int32)
                    ys = np.clip(y0 - (sig[s0:s1, l_idx] * px_mv), 8, H - 8).astype(np.int32)
                    pts = np.stack([xs, ys], axis=1).reshape(-1, 1, 2)
                    cv2.polylines(img, [pts], False, ink, 1, cv2.LINE_AA)
                    cv2.putText(img, lead_names[l_idx], (x0 + 6, y0 - int(row_h * 0.28)),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.48, (60, 62, 68), 1, cv2.LINE_AA)
            else:
                xs = np.linspace(left_pad + 4, W - 20, n_s).astype(np.int32)
                ys = np.clip(y0 - (sig[:, 1] * px_mv), 8, H - 8).astype(np.int32)
                pts = np.stack([xs, ys], axis=1).reshape(-1, 1, 2)
                cv2.polylines(img, [pts], False, ink, 1, cv2.LINE_AA)
                cv2.putText(img, "II", (left_pad + 6, y0 - int(row_h * 0.28)),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.48, (60, 62, 68), 1, cv2.LINE_AA)

        ok, enc = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
        assert ok
        return enc.tobytes()

    # 1. Load ALL PTB-XL Fold-10 records (strictly held-out patients)
    df_ptb = pd.read_csv(os.path.join(ptb_dir, "ptbxl_database.csv"))
    fold10_info: Dict[int, Dict[str, Any]] = {}
    for _, r in df_ptb.iterrows():
        if int(r["strat_fold"]) != 10:
            continue
        eid = int(r["ecg_id"])
        pid = int(r["patient_id"])
        scps = ast.literal_eval(r["scp_codes"])
        fold10_info[eid] = {"patient_id": pid, "scps": scps, "wfdb": str(r["filename_lr"])}
    diagnostics["ptbxl_fold10_records"] = len(fold10_info)

    # 2. Scan ALL REAL PM-ECG-ID phone-camera photos mapped strictly to PTB-XL Fold-10
    all_pm_imgs: List[str] = []
    if os.path.isdir(pm_dir):
        for root, _, files in os.walk(pm_dir):
            for fn in sorted(files):
                if fn.lower().endswith((".jpg", ".jpeg", ".png")):
                    all_pm_imgs.append(os.path.join(root, fn))
    diagnostics["pmcardio_total_images_found"] = len(all_pm_imgs)

    by_stem: Dict[str, List[str]] = {}
    for p_img in all_pm_imgs:
        stem = os.path.splitext(os.path.basename(p_img).split("__")[-1])[0].lower()
        by_stem.setdefault(stem, []).append(p_img)

    pm_matched: List[Dict[str, Any]] = []
    seen_paths = set()
    pm_meta_p = os.path.join(pm_dir, "metadata.csv")
    if os.path.exists(pm_meta_p):
        df_pm = pd.read_csv(pm_meta_p)
        cols = list(df_pm.columns)
        img_col = next((c for c in cols if "image" in c.lower() and "name" in c.lower()), cols[0])
        id_col = next((c for c in cols if "ecg" in c.lower() and "id" in c.lower()), cols[1])
        for _, r in df_pm.iterrows():
            try:
                eid = int(float(r[id_col]))
            except Exception:
                continue
            if eid not in fold10_info:
                continue
            stem = os.path.splitext(os.path.basename(str(r[img_col]).strip()))[0].lower()
            for fp in by_stem.get(stem, []):
                if fp not in seen_paths:
                    seen_paths.add(fp)
                    pm_matched.append({"eid": eid, "fp": fp, **fold10_info[eid]})

    # Filename regex fallback (matches real PMcardio Fold-10 photos reliably)
    if len(pm_matched) < 100:
        for fp in all_pm_imgs:
            if fp in seen_paths:
                continue
            base = os.path.basename(fp).split("__")[-1]
            m = re.search(r"(\d{1,5})", base)
            if not m:
                continue
            eid = int(m.group(1))
            if eid in fold10_info:
                seen_paths.add(fp)
                pm_matched.append({"eid": eid, "fp": fp, **fold10_info[eid]})

    diagnostics["pmcardio_fold10_matched"] = len(pm_matched)
    pm_scp_counter = Counter()
    for row in pm_matched:
        for k, v in row["scps"].items():
            if float(v) >= 50.0:
                pm_scp_counter[k] += 1
    diagnostics["pmcardio_fold10_top_scps"] = dict(pm_scp_counter.most_common(12))

    # Export ALL available REAL PMcardio Fold-10 CRITICAL phone photos first
    class_counts: Dict[str, int] = {}
    for row in sorted(pm_matched, key=lambda x: x["eid"]):
        if len(selected_crit) >= n_critical:
            break
        scps = row["scps"]
        crit_hits = sorted(set(
            SCP_CRITICAL_MAP[k] for k, v in scps.items()
            if k in SCP_CRITICAL_MAP and float(v) >= 50.0
        ))
        if not crit_hits or row["patient_id"] in seen_pids_crit:
            continue
        raw_bytes = open(row["fp"], "rb").read()
        h = hashlib.sha256(raw_bytes).hexdigest()
        if h in seen_hashes:
            continue
        seen_hashes.add(h)
        seen_pids_crit.add(row["patient_id"])
        primary = min(crit_hits, key=lambda c: class_counts.get(c, 0))
        class_counts[primary] = class_counts.get(primary, 0) + 1
        ext = os.path.splitext(row["fp"])[1].lower() or ".jpg"
        selected_crit.append({
            "cohort": "CRITICAL",
            "filename": f"pmcardio_real_f10_{row['eid']}_{primary.lower()}{ext}",
            "b64": base64.b64encode(raw_bytes).decode("ascii"),
            "ground_truth": {
                "primary": primary,
                "acceptable_codes": sorted(set(ACCEPTABLE_ALIASES.get(primary, [primary]) + crit_hits)),
                "source": f"PM-ECG-ID REAL Phone Photo / PTB-XL Fold-10 ecg_id={row['eid']} (SCP={scps})",
                "verified_by": "PTB-XL Cardiologist SCP Ground Truth (Fold-10 Real Phone Photo, No LLM)",
            },
            "clinical_cards": {},
        })
    diagnostics["pmcardio_real_phone_crit_exported"] = len(selected_crit)

    # Export up to 50 REAL PMcardio Fold-10 NORMAL phone photos (unique patients)
    for row in sorted(pm_matched, key=lambda x: x["eid"]):
        if len(selected_norm) >= min(50, n_normal):
            break
        scps = row["scps"]
        is_pure_norm = (
            float(scps.get("NORM", 0.0)) >= 80.0
            and all(k in ("NORM", "SR", "NDT") or float(v) < 20.0 for k, v in scps.items())
        )
        if not is_pure_norm or row["patient_id"] in seen_pids_norm:
            continue
        raw_bytes = open(row["fp"], "rb").read()
        h = hashlib.sha256(raw_bytes).hexdigest()
        if h in seen_hashes:
            continue
        seen_hashes.add(h)
        seen_pids_norm.add(row["patient_id"])
        ext = os.path.splitext(row["fp"])[1].lower() or ".jpg"
        selected_norm.append({
            "cohort": "NORMAL",
            "filename": f"pmcardio_real_f10_{row['eid']}_normal{ext}",
            "b64": base64.b64encode(raw_bytes).decode("ascii"),
            "ground_truth": {
                "primary": "NORMAL_SINUS_RHYTHM",
                "acceptable_codes": ["NORMAL_SINUS_RHYTHM"],
                "source": f"PM-ECG-ID REAL Phone Photo / PTB-XL Fold-10 ecg_id={row['eid']} (Pure NORM, SCP={scps})",
                "verified_by": "PTB-XL Cardiologist SCP Ground Truth (Fold-10 Real Phone Photo, No LLM)",
            },
            "clinical_cards": {},
        })
    diagnostics["pmcardio_real_phone_normal_exported"] = len(selected_norm)

    # 3. Fill remaining CRITICAL & NORMAL from PTB-XL Fold-10 WFDB with realistic THIN thermal trace
    ptb_crit_pool: List[Dict[str, Any]] = []
    ptb_norm_pool: List[Dict[str, Any]] = []
    for eid, info in sorted(fold10_info.items()):
        scps = info["scps"]
        crit_hits = sorted(set(
            SCP_CRITICAL_MAP[k]
            for k, v in scps.items()
            if k in SCP_CRITICAL_MAP and (k in ("2AVB", "3AVB", "WPW") or float(v) >= 80.0)
        ))
        if crit_hits:
            ptb_crit_pool.append({"eid": eid, **info, "crit_hits": crit_hits})
        elif float(scps.get("NORM", 0.0)) >= 100.0 and all(k in ("NORM", "SR") or float(v) < 10.0 for k, v in scps.items()):
            ptb_norm_pool.append({"eid": eid, **info})

    remaining = list(ptb_crit_pool)
    while len(selected_crit) < n_critical and remaining:
        remaining.sort(key=lambda x: (min(class_counts.get(c, 0) for c in x["crit_hits"]), x["eid"]))
        row = remaining.pop(0)
        if row["patient_id"] in seen_pids_crit:
            continue
        raw_bytes = render_ptbxl_thin_sheet(row["wfdb"])
        h = hashlib.sha256(raw_bytes).hexdigest()
        if h in seen_hashes:
            continue
        seen_hashes.add(h)
        seen_pids_crit.add(row["patient_id"])
        primary = min(row["crit_hits"], key=lambda c: class_counts.get(c, 0))
        class_counts[primary] = class_counts.get(primary, 0) + 1
        selected_crit.append({
            "cohort": "CRITICAL",
            "filename": f"ptbxl_thin_f10_{row['eid']}_{primary.lower()}.jpg",
            "b64": base64.b64encode(raw_bytes).decode("ascii"),
            "ground_truth": {
                "primary": primary,
                "acceptable_codes": sorted(set(ACCEPTABLE_ALIASES.get(primary, [primary]) + row["crit_hits"])),
                "source": f"PTB-XL Fold-10 Thin-Line Thermal Sheet ecg_id={row['eid']} (SCP={row['scps']})",
                "verified_by": "PTB-XL Cardiologist SCP Ground Truth (Fold-10 Held-Out, No LLM)",
            },
            "clinical_cards": {},
        })

    for row in ptb_norm_pool:
        if len(selected_norm) >= n_normal:
            break
        if row["patient_id"] in seen_pids_norm:
            continue
        raw_bytes = render_ptbxl_thin_sheet(row["wfdb"])
        h = hashlib.sha256(raw_bytes).hexdigest()
        if h in seen_hashes:
            continue
        seen_hashes.add(h)
        seen_pids_norm.add(row["patient_id"])
        selected_norm.append({
            "cohort": "NORMAL",
            "filename": f"ptbxl_thin_f10_{row['eid']}_normal.jpg",
            "b64": base64.b64encode(raw_bytes).decode("ascii"),
            "ground_truth": {
                "primary": "NORMAL_SINUS_RHYTHM",
                "acceptable_codes": ["NORMAL_SINUS_RHYTHM"],
                "source": f"PTB-XL Fold-10 Thin-Line Thermal Sheet ecg_id={row['eid']} (Pure NORM, SCP={row['scps']})",
                "verified_by": "PTB-XL Cardiologist SCP Ground Truth (Fold-10 Held-Out, No LLM)",
            },
            "clinical_cards": {},
        })

    diagnostics["total_crit_exported"] = len(selected_crit)
    diagnostics["total_norm_exported"] = len(selected_norm)
    return {"critical": selected_crit, "normal": selected_norm, "diagnostics": diagnostics}


@app.local_entrypoint()
def main(n_critical: int = 100, n_normal: int = 100):
    data = collect_independent_cases.remote(n_critical=n_critical, n_normal=n_normal)
    crit = data["critical"]
    norm = data["normal"]
    diag = data["diagnostics"]

    out_dir = Path("hf_ecg_space/eval_images")
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    cases: List[Dict[str, Any]] = []
    crit_dist: Dict[str, int] = {}

    for idx, item in enumerate(crit, 1):
        fp = out_dir / item["filename"]
        fp.write_bytes(base64.b64decode(item["b64"]))
        p = item["ground_truth"]["primary"]
        crit_dist[p] = crit_dist.get(p, 0) + 1
        cases.append({
            "case_id": f"CRIT_{idx:03d}",
            "cohort": "CRITICAL",
            "image_path": f"eval_images/{item['filename']}",
            "ground_truth": item["ground_truth"],
            "clinical_cards": item["clinical_cards"],
        })

    for idx, item in enumerate(norm, 1):
        fp = out_dir / item["filename"]
        fp.write_bytes(base64.b64decode(item["b64"]))
        cases.append({
            "case_id": f"NORM_{idx:03d}",
            "cohort": "NORMAL",
            "image_path": f"eval_images/{item['filename']}",
            "ground_truth": item["ground_truth"],
            "clinical_cards": item["clinical_cards"],
        })

    manifest = {
        "dataset_name": f"Code Blue Independent Held-Out ECG E2E Benchmark (N={len(crit)} CRITICAL + N={len(norm)} NORMAL)",
        "leakage_attestation": (
            "These images were NOT used in any training (PTB-XL Folds 1-8), Platt/Isotonic calibration (Fold-9), "
            "or threshold tuning. Includes real PM-ECG-ID hospital phone photos + thin-line PTB-XL Fold-10 sheets, all SHA-256 unique."
        ),
        "diagnostics": diag,
        "class_distribution_critical": crit_dist,
        "cases": cases,
    }

    manifest_path = Path("hf_ecg_space/eval_manifest.json")
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

    # Auto-zip for instant 1-file Google Drive sync to Windows PC
    zip_path = Path("hf_ecg_space/eval_images_200.zip")
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for img_f in sorted(out_dir.iterdir()):
            zf.write(img_f, arcname=f"eval_images/{img_f.name}")

    print(f"\nDiagnostics: {json.dumps(diag, indent=2)}")
    print(f"\n[OK] Exported {len(crit)} CRITICAL + {len(norm)} NORMAL = {len(cases)} unique ECG images + eval_images_200.zip!")
    print(f"CRITICAL class distribution: {json.dumps(crit_dist, indent=2)}")
