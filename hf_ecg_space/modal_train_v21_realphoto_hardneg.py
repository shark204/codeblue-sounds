"""
Code Blue ECG — v21 Real-Photo Hard-Negative & Preprocessing-Parity Fine-Tune (ConvNeXt-Small 50M)

Fixes the 3 exact root causes identified in the v20.4 N=200 Independent E2E Audit:
  1. Preprocessing Parity: Replaces legacy clean_ink() with the EXACT normalize_ecg_to_clean_ink()
     function used live in modal_app.py (zero train/serve distribution shift).
  2. Real Phone-Camera Hard Negatives: Adds PM-ECG-ID (/vol/pmcardio) REAL hospital phone photos
     strictly from PTB-XL Folds 1-8 (with 2.5x oversampling on NORM real phone photos to crush
     the 2/10 = 20% False Critical rate observed on Fold-10 phone photos).
  3. Thin-Line & Lateral MI Recovery: Renders PTB-XL Folds 1-8 with realistic thin thermal-paper
     ink (thickness=1), phone perspective/lighting/JPEG augmentations, and 2x oversampling on
     LATERAL_MI, HIGH_GRADE_AV_BLOCK, and WPW_PREEXCITATION.

STRICT ZERO-LEAKAGE GUARANTEE:
  - Train:       PTB-XL strat_fold <= 8 + PM-ECG-ID strat_fold <= 8 ONLY
  - Calibration: PTB-XL strat_fold == 9 + PM-ECG-ID strat_fold == 9 ONLY (Platt a/b + thresholds)
  - Evaluation:  PTB-XL strat_fold == 10 + PM-ECG-ID strat_fold == 10 (NEVER seen in train or cal)

Saves safely to: /vol/outputs/ecg_convnext_small_v21_realphoto_512x768.pt (does NOT overwrite v20).

Run in Colab or local terminal:
  modal run hf_ecg_space/modal_train_v21_realphoto_hardneg.py
"""
import ast
import copy
import json
import math
import os
import re
import time
from collections import Counter
from typing import Any, Dict, List, Tuple

import modal

app = modal.App("codeblue-train-v21-realphoto-hardneg")
vol = modal.Volume.from_name("codeblue-ecg-vol", create_if_missing=False)

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libgl1", "libglib2.0-0")
    .pip_install(
        "torch",
        "torchvision",
        "timm",
        "wfdb",
        "scikit-learn",
        "pandas",
        "numpy",
        "opencv-python-headless",
        "pillow",
    )
)


def wilson_ci(k: int, n: int, z: float = 1.95996) -> List[float]:
    if n <= 0:
        return [0.0, 0.0]
    p = k / n
    d = 1.0 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt((p * (1 - p) + z * z / (4 * n)) / n) / d
    return [round(max(0.0, c - h) * 100.0, 1), round(min(1.0, c + h) * 100.0, 1)]


@app.function(
    image=image,
    gpu="A100",
    cpu=8.0,
    memory=32768,
    timeout=3600,
    volumes={"/vol": vol},
)
def train_v21_realphoto():
    import cv2
    import numpy as np
    import pandas as pd
    import timm
    import torch
    import torch.nn as nn
    import wfdb
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import fbeta_score, roc_auc_score
    from torch.utils.data import DataLoader, Dataset

    torch.manual_seed(42)
    np.random.seed(42)
    torch.backends.cudnn.benchmark = True
    device = torch.device("cuda")
    vol.reload()

    PTB_DIR = "/vol/ptbxl"
    PM_DIR = "/vol/pmcardio"
    OUT_DIR = "/vol/outputs"
    V20_PATH = os.path.join(OUT_DIR, "ecg_convnext_small_v20_512x768.pt")
    V21_PATH = os.path.join(OUT_DIR, "ecg_convnext_small_v21_realphoto_512x768.pt")

    ck_v20 = torch.load(V20_PATH, map_location="cpu", weights_only=False)
    ARCH = ck_v20["arch"]
    CLASSES: List[str] = list(ck_v20["classes"])
    IMG_H = int(ck_v20.get("img_h", 512))
    IMG_W = int(ck_v20.get("img_w", 768))
    c2i = {c: i for i, c in enumerate(CLASSES)}

    IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)

    SCP_MAP = {
        "NORM": "NORMAL_SINUS_RHYTHM",
        "AMI": "ANTERIOR_SEPTAL_MI", "ASMI": "ANTERIOR_SEPTAL_MI", "ALMI": "ANTERIOR_SEPTAL_MI",
        "ILMI": "ANTERIOR_SEPTAL_MI", "INJAS": "ANTERIOR_SEPTAL_MI", "INJAP": "ANTERIOR_SEPTAL_MI",
        "IMI": "INFERIOR_POSTERIOR_MI", "IPMI": "INFERIOR_POSTERIOR_MI", "PMI": "INFERIOR_POSTERIOR_MI",
        "IPLMI": "INFERIOR_POSTERIOR_MI", "INJIN": "INFERIOR_POSTERIOR_MI", "INJIL": "INFERIOR_POSTERIOR_MI",
        "LMI": "LATERAL_MI", "INJAL": "LATERAL_MI", "INJLA": "LATERAL_MI",
        "ISC_": "NSTEMI_ISCHEMIA", "ISCAL": "NSTEMI_ISCHEMIA", "ISCAN": "NSTEMI_ISCHEMIA",
        "ISCAS": "NSTEMI_ISCHEMIA", "ISCIL": "NSTEMI_ISCHEMIA", "ISCIN": "NSTEMI_ISCHEMIA",
        "ISCLA": "NSTEMI_ISCHEMIA", "NST_": "NSTEMI_ISCHEMIA", "STD_": "NSTEMI_ISCHEMIA", "STTC": "NSTEMI_ISCHEMIA",
        "AFIB": "ATRIAL_FIBRILLATION", "AFLT": "ATRIAL_FLUTTER",
        "SVTAC": "SVT_TACHYCARDIA", "PSVT": "SVT_TACHYCARDIA",
        "SBRAD": "SINUS_BRADYCARDIA", "1AVB": "FIRST_DEGREE_AV_BLOCK",
        "2AVB": "HIGH_GRADE_AV_BLOCK", "3AVB": "HIGH_GRADE_AV_BLOCK",
        "CRBBB": "RBBB", "IRBBB": "RBBB", "CLBBB": "LBBB", "ILBBB": "LBBB",
        "LAFB": "LAFB_LPFB", "LPFB": "LAFB_LPFB",
        "LVH": "LVH_RVH", "RVH": "LVH_RVH",
        "PACE": "PACEMAKER_RHYTHM", "WPW": "WPW_PREEXCITATION",
        "LNGQT": "LONG_QT_OR_ECTOPY", "PVC": "LONG_QT_OR_ECTOPY",
    }
    RHYTHM_SCPS = {"AFIB", "AFLT", "SVTAC", "PSVT", "SBRAD", "PACE", "PVC"}
    CRITICAL_INDICES = [
        c2i[c] for c in [
            "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI",
            "HIGH_GRADE_AV_BLOCK", "BRUGADA_TYPE_1",
        ] if c in c2i
    ]
    NSR_IDX = c2i["NORMAL_SINUS_RHYTHM"]

    # 1) Load PTB-XL strictly partitioned by strat_fold
    df = pd.read_csv(os.path.join(PTB_DIR, "ptbxl_database.csv"))
    eid_meta: Dict[int, Dict[str, Any]] = {}
    ptb_tr, ptb_f9, ptb_f10 = [], [], []
    seen9, seen10 = set(), set()

    for _, r in df.iterrows():
        eid = int(r["ecg_id"])
        pid = int(r["patient_id"])
        f = int(r["strat_fold"])
        y = np.zeros(len(CLASSES), dtype=np.float32)
        for k, v in ast.literal_eval(r["scp_codes"]).items():
            if k in SCP_MAP and SCP_MAP[k] in c2i and (k in RHYTHM_SCPS or float(v) >= 50.0):
                y[c2i[SCP_MAP[k]]] = 1.0
        if y.sum() == 0:
            continue
        is_pure_norm = bool(y[NSR_IDX] == 1.0 and y.sum() == 1.0)
        eid_meta[eid] = {"fold": f, "patient_id": pid, "y": y, "is_pure_norm": is_pure_norm}
        item = {"kind": "wfdb", "path": os.path.join(PTB_DIR, r["filename_lr"]), "y": y, "is_pure_norm": is_pure_norm}
        if f <= 8:
            ptb_tr.append(item)
        elif f == 9 and pid not in seen9:
            seen9.add(pid)
            ptb_f9.append(item)
        elif f == 10 and pid not in seen10:
            seen10.add(pid)
            ptb_f10.append(item)

    # 2) Scan PM-ECG-ID (/vol/pmcardio) real hospital phone-camera photos & map strictly by PTB-XL fold
    all_pm_imgs: List[str] = []
    if os.path.isdir(PM_DIR):
        for root, _, files in os.walk(PM_DIR):
            for fn in sorted(files):
                if fn.lower().endswith((".jpg", ".jpeg", ".png")):
                    all_pm_imgs.append(os.path.join(root, fn))

    by_stem: Dict[str, List[str]] = {}
    for p_img in all_pm_imgs:
        stem = os.path.splitext(os.path.basename(p_img).split("__")[-1])[0].lower()
        by_stem.setdefault(stem, []).append(p_img)

    pm_tr, pm_f9, pm_f10 = [], [], []
    seen_pm_paths = set()

    def _register_pm(eid: int, fp: str):
        if fp in seen_pm_paths or eid not in eid_meta:
            return
        seen_pm_paths.add(fp)
        meta = eid_meta[eid]
        row = {"kind": "real_photo", "path": fp, "y": meta["y"], "is_pure_norm": meta["is_pure_norm"], "eid": eid}
        if meta["fold"] <= 8:
            pm_tr.append(row)
        elif meta["fold"] == 9:
            pm_f9.append(row)
        elif meta["fold"] == 10:
            pm_f10.append(row)

    pm_meta_p = os.path.join(PM_DIR, "metadata.csv")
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
            stem = os.path.splitext(os.path.basename(str(r[img_col]).strip()))[0].lower()
            for fp in by_stem.get(stem, []):
                _register_pm(eid, fp)

    for fp in all_pm_imgs:
        if fp in seen_pm_paths:
            continue
        base = os.path.basename(fp).split("__")[-1]
        m = re.search(r"(\d{1,5})", base)
        if m:
            _register_pm(int(m.group(1)), fp)

    pm_tr_norm = [r for r in pm_tr if r["is_pure_norm"]]
    pm_tr_abn = [r for r in pm_tr if not r["is_pure_norm"]]
    print(
        f"[v21 Real-Photo Setup] Arch={ARCH} | "
        f"PTB Tr={len(ptb_tr)} F9={len(ptb_f9)} F10={len(ptb_f10)} | "
        f"PM-ECG-ID Real Photos: Tr={len(pm_tr)} (NORM={len(pm_tr_norm)}, ABN={len(pm_tr_abn)}) | "
        f"F9={len(pm_f9)} | F10={len(pm_f10)}"
    )

    # 3) EXACT production normalize_ecg_to_clean_ink() from modal_app.py (100% train/serve parity)
    def normalize_ecg_to_clean_ink(img_bgr: np.ndarray) -> np.ndarray:
        if img_bgr.shape[0] != IMG_H or img_bgr.shape[1] != IMG_W:
            img_bgr = cv2.resize(img_bgr, (IMG_W, IMG_H), interpolation=cv2.INTER_AREA)
        b, g, r = cv2.split(img_bgr.astype(np.float32))
        pink_score = np.clip((r - np.minimum(g, b)) - 12.0, 0.0, 255.0)
        luma = 0.55 * r + 0.35 * g + 0.10 * b
        luma_no_grid = np.clip(luma + pink_score * 0.95, 0.0, 255.0)
        bg = cv2.GaussianBlur(luma_no_grid, (31, 31), 0)
        ink = np.clip(bg - luma_no_grid, 0.0, 255.0)
        hi = max(25.0, float(np.percentile(ink, 99.5)))
        clean_gray = np.clip(255.0 - (ink / hi) * 255.0, 0.0, 255.0).astype(np.uint8)
        clean_rgb = cv2.cvtColor(clean_gray, cv2.COLOR_GRAY2RGB)
        x = (clean_rgb.astype(np.float32) / 255.0 - IMAGENET_MEAN) / IMAGENET_STD
        return x.transpose(2, 0, 1)

    def apply_phone_augmentations(bgr: np.ndarray, rng: np.random.Generator, is_real: bool) -> np.ndarray:
        h, w = bgr.shape[:2]
        # Mild border crop (simulates phone framing)
        if rng.random() < 0.55:
            cy0, cy1 = int(h * rng.uniform(0.0, 0.06)), int(h * rng.uniform(0.94, 1.0))
            cx0, cx1 = int(w * rng.uniform(0.0, 0.06)), int(w * rng.uniform(0.94, 1.0))
            if cy1 > cy0 + 64 and cx1 > cx0 + 64:
                bgr = bgr[cy0:cy1, cx0:cx1]
        # Slight camera tilt / perspective
        if rng.random() < 0.50:
            hh, ww = bgr.shape[:2]
            ang = float(rng.uniform(-3.5, 3.5))
            M = cv2.getRotationMatrix2D((ww / 2.0, hh / 2.0), ang, 1.0)
            bgr = cv2.warpAffine(bgr, M, (ww, hh), borderMode=cv2.BORDER_REPLICATE)
        # Uneven hospital room lighting / warm shadow gradient
        if rng.random() < (0.55 if is_real else 0.45):
            hh, ww = bgr.shape[:2]
            gx = np.linspace(float(rng.uniform(0.75, 1.08)), float(rng.uniform(0.75, 1.08)), ww, dtype=np.float32)
            gy = np.linspace(float(rng.uniform(0.80, 1.06)), float(rng.uniform(0.80, 1.06)), hh, dtype=np.float32)
            grad = np.outer(gy, gx)[:, :, None]
            bgr = np.clip(bgr.astype(np.float32) * grad, 0, 255).astype(np.uint8)
        # Mild Gaussian blur (phone autofocus softness)
        if rng.random() < 0.25:
            k = int(rng.choice([3, 5]))
            bgr = cv2.GaussianBlur(bgr, (k, k), 0)
        # Phone JPEG re-compression
        if rng.random() < 0.40:
            q = int(rng.integers(50, 92))
            ok, enc = cv2.imencode(".jpg", bgr, [int(cv2.IMWRITE_JPEG_QUALITY), q])
            if ok:
                bgr = cv2.imdecode(enc, cv2.IMREAD_COLOR)
        return bgr

    def add_artifacts(sig: np.ndarray, rng: np.random.Generator, wander_prob=0.45, emg_prob=0.25) -> np.ndarray:
        s = sig.copy()
        n = s.shape[0]
        if rng.random() < wander_prob:
            t = np.linspace(0, 1, n, dtype=np.float32)
            for ch in range(s.shape[1]):
                if rng.random() < 0.40:
                    s[:, ch] += float(rng.uniform(0.10, 0.35)) * np.sin(
                        2 * math.pi * float(rng.uniform(0.2, 0.85)) * t + float(rng.uniform(0, 2 * math.pi))
                    )
        if rng.random() < emg_prob:
            s += rng.normal(0.0, float(rng.uniform(0.012, 0.032)), size=s.shape).astype(np.float32)
        return s

    GRID_STYLES = [
        ((246, 242, 250), (206, 182, 224), (234, 222, 242)),  # Classic rose hospital thermal paper
        ((242, 236, 252), (218, 198, 240), (232, 220, 246)),  # Warm pink grid
        ((240, 245, 252), (205, 218, 242), (226, 234, 248)),  # Cool blue-gray grid
        ((246, 246, 246), (215, 215, 215), (234, 234, 234)),  # Grayscale photocopy
    ]

    def render_thin_ecg(sig: np.ndarray, rng: np.random.Generator, mode="3x4+1", wander=False, aug=False) -> np.ndarray:
        H, W = 768, 1152  # Render at crisp thermal resolution then downsample inside normalize_ecg_to_clean_ink
        if wander or aug:
            sig = add_artifacts(sig, rng, wander_prob=0.80 if (wander and not aug) else 0.40, emg_prob=0.25 if aug else 0.0)
        bg_c, lg_c, sm_c = GRID_STYLES[int(rng.integers(0, len(GRID_STYLES)))] if aug else GRID_STYLES[0]
        canvas = np.full((H, W, 3), bg_c, dtype=np.uint8)
        px_mm = (W - 60) / 250.0
        step_sm = max(4, int(round(px_mm)))
        step_lg = max(20, int(round(px_mm * 5)))
        for x in range(0, W, step_sm):
            c = lg_c if (x % step_lg < step_sm) else sm_c
            cv2.line(canvas, (x, 0), (x, H), c, 1)
        for y in range(0, H, step_sm):
            c = lg_c if (y % step_lg < step_sm) else sm_c
            cv2.line(canvas, (0, y), (W, y), c, 1)

        ink_v = int(rng.integers(24, 58)) if aug else 46
        ink = (ink_v, ink_v + 2, ink_v + 4)
        thick = 2 if (aug and rng.random() < 0.20) else 1  # 80% realistic thin thermal ink (thickness=1)
        n_s = sig.shape[0]
        px_mv = px_mm * 10.0

        if mode == "6x2":
            col_w, row_h, half = (W - 60) // 2, (H - 48) // 6, n_s // 2
            for r_idx in range(6):
                yc = 24 + r_idx * row_h + row_h // 2
                for c_idx, l_idx in enumerate([r_idx, r_idx + 6]):
                    x0 = 30 + c_idx * col_w
                    s = sig[c_idx * half : (c_idx + 1) * half, l_idx]
                    xs = np.linspace(x0, x0 + col_w - 8, len(s)).astype(np.int32)
                    ys = np.clip(yc - (s * px_mv), 8, H - 8).astype(np.int32)
                    cv2.polylines(canvas, [np.stack([xs, ys], axis=1)], False, ink, thick, cv2.LINE_AA)
        else:
            lead_names = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]
            rows_n = 4 if mode == "3x4+1" else 3
            row_h = H // rows_n
            left_pad = 44
            col_w = (W - left_pad - 20) // 4
            seg = n_s // 4
            for row_i in range(rows_n):
                y0 = int((row_i + 0.55) * row_h)
                cal_h = int(round(px_mv))
                cal_pts = np.array(
                    [[10, y0], [16, y0], [16, y0 - cal_h], [32, y0 - cal_h], [32, y0], [38, y0]],
                    dtype=np.int32,
                ).reshape(-1, 1, 2)
                cv2.polylines(canvas, [cal_pts], False, ink, 1, cv2.LINE_AA)
                if row_i < 3:
                    for col_i in range(4):
                        l_idx = col_i * 3 + row_i
                        x0 = left_pad + col_i * col_w
                        s0, s1 = col_i * seg, min(n_s, (col_i + 1) * seg)
                        xs = np.linspace(x0 + 4, x0 + col_w - 4, s1 - s0).astype(np.int32)
                        ys = np.clip(y0 - (sig[s0:s1, l_idx] * px_mv), 8, H - 8).astype(np.int32)
                        cv2.polylines(canvas, [np.stack([xs, ys], axis=1)], False, ink, thick, cv2.LINE_AA)
                        cv2.putText(
                            canvas, lead_names[l_idx], (x0 + 6, y0 - int(row_h * 0.28)),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.48, (60, 62, 68), 1, cv2.LINE_AA,
                        )
                else:
                    xs = np.linspace(left_pad + 4, W - 20, n_s).astype(np.int32)
                    ys = np.clip(y0 - (sig[:, 1] * px_mv), 8, H - 8).astype(np.int32)
                    cv2.polylines(canvas, [np.stack([xs, ys], axis=1)], False, ink, thick, cv2.LINE_AA)
                    cv2.putText(
                        canvas, "II", (left_pad + 6, y0 - int(row_h * 0.28)),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.48, (60, 62, 68), 1, cv2.LINE_AA,
                    )

        if aug:
            canvas = apply_phone_augmentations(canvas, rng, is_real=False)
        return normalize_ecg_to_clean_ink(canvas)

    def predict_wfdb(m_eval, recs, mode="3x4+1", wander=False, seed=33) -> Tuple[np.ndarray, np.ndarray]:
        m_eval.eval()
        rng = np.random.default_rng(seed)
        lgs, ys = [], []
        with torch.no_grad():
            for i in range(0, len(recs), 32):
                batch = recs[i : i + 32]
                xs = np.stack([
                    render_thin_ecg(np.nan_to_num(wfdb.rdsamp(r["path"])[0].astype(np.float32)), rng, mode, wander, False)
                    for r in batch
                ])
                with torch.amp.autocast("cuda", dtype=torch.bfloat16):
                    lgs.append(m_eval(torch.from_numpy(xs).to(device)).float().cpu().numpy())
                ys.append(np.stack([r["y"] for r in batch]))
        return np.concatenate(lgs), np.concatenate(ys)

    def predict_real_photos(m_eval, recs) -> Tuple[np.ndarray, np.ndarray, List[bool]]:
        m_eval.eval()
        lgs, ys, pure_flags = [], [], []
        if not recs:
            return np.zeros((0, len(CLASSES)), dtype=np.float32), np.zeros((0, len(CLASSES)), dtype=np.float32), []
        with torch.no_grad():
            for i in range(0, len(recs), 32):
                batch = recs[i : i + 32]
                xs, bys, bflags = [], [], []
                for r in batch:
                    im = cv2.imread(r["path"])
                    if im is None:
                        continue
                    xs.append(normalize_ecg_to_clean_ink(im))
                    bys.append(r["y"])
                    bflags.append(r["is_pure_norm"])
                if not xs:
                    continue
                with torch.amp.autocast("cuda", dtype=torch.bfloat16):
                    lgs.append(m_eval(torch.from_numpy(np.stack(xs)).to(device)).float().cpu().numpy())
                ys.append(np.stack(bys))
                pure_flags.extend(bflags)
        if not lgs:
            return np.zeros((0, len(CLASSES)), dtype=np.float32), np.zeros((0, len(CLASSES)), dtype=np.float32), []
        return np.concatenate(lgs), np.concatenate(ys), pure_flags

    def macro_auc(Y: np.ndarray, L: np.ndarray) -> float:
        P = 1.0 / (1.0 + np.exp(-np.clip(L, -30, 30)))
        aucs = [
            roc_auc_score(Y[:, j], P[:, j])
            for j in range(len(CLASSES))
            if Y[:, j].sum() > 0 and (1 - Y[:, j]).sum() > 0
        ]
        return round(float(np.mean(aucs)), 4) if aucs else 0.0

    def eval_clinical_metrics(L_f10, Y_f10, L_pm, Y_pm, pm_pure, pa, pb, gate=0.40) -> Dict[str, Any]:
        P_f10 = 1.0 / (1.0 + np.exp(-np.clip(L_f10 * pa + pb, -30, 30)))
        lat_idx = c2i["LATERAL_MI"]
        lat_pos = Y_f10[:, lat_idx] == 1.0
        lat_hit = int(((P_f10[lat_pos, lat_idx] >= gate)).sum()) if lat_pos.sum() > 0 else 0
        lat_n = int(lat_pos.sum())

        f10_norm = (Y_f10[:, NSR_IDX] == 1.0) & (Y_f10.sum(axis=1) == 1.0)
        f10_fp = int((P_f10[f10_norm][:, CRITICAL_INDICES].max(axis=1) >= gate).sum()) if f10_norm.sum() > 0 else 0
        f10_norm_n = int(f10_norm.sum())

        pm_fp, pm_norm_n, pm_crit_hit, pm_crit_n, pm_auc = 0, 0, 0, 0, 0.0
        if len(L_pm) > 0:
            P_pm = 1.0 / (1.0 + np.exp(-np.clip(L_pm * pa + pb, -30, 30)))
            pm_auc = macro_auc(Y_pm, L_pm * pa + pb)
            pure_mask = np.array(pm_pure, dtype=bool)
            pm_norm_n = int(pure_mask.sum())
            if pm_norm_n > 0:
                pm_fp = int((P_pm[pure_mask][:, CRITICAL_INDICES].max(axis=1) >= gate).sum())
            crit_mask = Y_pm[:, CRITICAL_INDICES].sum(axis=1) > 0
            pm_crit_n = int(crit_mask.sum())
            if pm_crit_n > 0:
                pm_crit_hit = int((P_pm[crit_mask][:, CRITICAL_INDICES].max(axis=1) >= gate).sum())

        return {
            "f10_thin_auc": macro_auc(Y_f10, L_f10),
            "f10_thin_norm_fp": f"{f10_fp}/{f10_norm_n} ({round(100*f10_fp/max(1,f10_norm_n), 2)}%)",
            "f10_thin_lat_mi_at_040": f"{lat_hit}/{lat_n} ({round(100*lat_hit/max(1,lat_n), 1)}%)",
            "pm_f10_real_auc": pm_auc,
            "pm_f10_norm_fp_at_040": f"{pm_fp}/{pm_norm_n} ({round(100*pm_fp/max(1,pm_norm_n), 1)}%)",
            "pm_f10_crit_hit_at_040": f"{pm_crit_hit}/{pm_crit_n} ({round(100*pm_crit_hit/max(1,pm_crit_n), 1)}%)",
            "pm_f10_fp_count": pm_fp,
            "pm_f10_norm_n": pm_norm_n,
        }

    def fit_fold9_calibration(m_eval) -> Tuple[np.ndarray, np.ndarray, Dict[str, float]]:
        L9_3, Y9_3 = predict_wfdb(m_eval, ptb_f9, "3x4+1", False, 99)
        L9_6, Y9_6 = predict_wfdb(m_eval, ptb_f9[:450], "6x2", True, 101)
        L9_pm, Y9_pm, _ = predict_real_photos(m_eval, pm_f9)
        # Include PM-ECG-ID Fold-9 real photos (repeated 3x so Platt calibration respects real phone domain!)
        L_parts = [L9_3, L9_6] + ([L9_pm] * 3 if len(L9_pm) > 0 else [])
        Y_parts = [Y9_3, Y9_6] + ([Y9_pm] * 3 if len(Y9_pm) > 0 else [])
        L_cal = np.concatenate(L_parts, axis=0)
        Y_cal = np.concatenate(Y_parts, axis=0)

        pa = np.ones(len(CLASSES), dtype=np.float32)
        pb = np.zeros(len(CLASSES), dtype=np.float32)
        thrs: Dict[str, float] = {}
        for j, cname in enumerate(CLASSES):
            yj = Y_cal[:, j].astype(int)
            lj = L_cal[:, j].reshape(-1, 1)
            if yj.sum() >= 15 and (1 - yj).sum() >= 15:
                lr = LogisticRegression(C=1.0, max_iter=500)
                lr.fit(lj, yj)
                pa[j] = float(np.clip(lr.coef_[0][0], 0.3, 4.0))
                pb[j] = float(np.clip(lr.intercept_[0], -6.0, 6.0))
            pj = 1.0 / (1.0 + np.exp(-np.clip(pa[j] * L_cal[:, j] + pb[j], -30, 30)))
            if yj.sum() >= 30:
                best_t, best_f = 0.35, -1.0
                for t in np.linspace(0.08, 0.55, 48):
                    f = fbeta_score(yj, (pj >= t).astype(int), beta=1.5, zero_division=0)
                    if f > best_f:
                        best_f, best_t = f, float(t)
                thrs[cname] = round(best_t, 3)
            else:
                thrs[cname] = 0.35
        return pa, pb, thrs

    # 4) Load v20 ConvNeXt-Small & measure EXACT baseline on Fold-10 under production preprocessing
    model = timm.create_model(ARCH, pretrained=False, num_classes=len(CLASSES), drop_rate=0.25, drop_path_rate=0.15).to(device)
    model.load_state_dict(ck_v20["state_dict"])
    v20_pa = np.array(ck_v20["platt_a"], dtype=np.float32)
    v20_pb = np.array(ck_v20["platt_b"], dtype=np.float32)

    L10_b3, Y10 = predict_wfdb(model, ptb_f10, "3x4+1", False, 33)
    L10_b6, _ = predict_wfdb(model, ptb_f10[:500], "6x2", True, 77)
    L10_bpm, Y10_pm, pm10_pure = predict_real_photos(model, pm_f10)
    base_metrics = eval_clinical_metrics(L10_b3, Y10, L10_bpm, Y10_pm, pm10_pure, v20_pa, v20_pb, gate=0.40)
    base_metrics["f10_6x2_wander_auc"] = macro_auc(Y10[:500], L10_b6)
    print(f"\n=== BASELINE v20 ConvNeXt-Small (Fold-10, exact modal_app preprocessing) ===\n{json.dumps(base_metrics, indent=2)}")

    # 5) Build balanced v21 Training Mix (strictly Folds 1-8)
    ema_model = copy.deepcopy(model).eval()
    rng_mix = np.random.default_rng(42)

    # Oversample under-detected critical classes in PTB-XL Folds 1-8 (LATERAL_MI, HIGH_GRADE_AV_BLOCK, WPW)
    boost_indices = [c2i[c] for c in ["LATERAL_MI", "HIGH_GRADE_AV_BLOCK", "WPW_PREEXCITATION"] if c in c2i]
    ptb_boost = [r for r in ptb_tr if r["y"][boost_indices].sum() > 0]
    ptb_base_sub = [ptb_tr[i] for i in rng_mix.choice(len(ptb_tr), size=min(3200, len(ptb_tr)), replace=False)]

    # Balance real phone photos: target ~1,800 real photo samples/epoch with 2.5x weight on NORM hard negatives
    pm_norm_rep = max(1, int(round(1000 / max(1, len(pm_tr_norm))))) if pm_tr_norm else 0
    pm_abn_rep = max(1, int(round(800 / max(1, len(pm_tr_abn))))) if pm_tr_abn else 0
    train_rows = ptb_base_sub + ptb_boost + (pm_tr_norm * pm_norm_rep) + (pm_tr_abn * pm_abn_rep)
    print(
        f"[v21 Epoch Mix] Total={len(train_rows)}/ep | "
        f"PTB-Thin={len(ptb_base_sub)} + RareBoost={len(ptb_boost)} | "
        f"PM-Real-NORM={len(pm_tr_norm)*pm_norm_rep} (x{pm_norm_rep}) + PM-Real-ABN={len(pm_tr_abn)*pm_abn_rep} (x{pm_abn_rep})"
    )

    class V21RealPhotoDataset(Dataset):
        def __init__(self, rows):
            self.rows = rows

        def __len__(self):
            return len(self.rows)

        def __getitem__(self, idx):
            r = self.rows[idx]
            rng = np.random.default_rng()
            if r["kind"] == "real_photo":
                im = cv2.imread(r["path"])
                im = apply_phone_augmentations(im, rng, is_real=True)
                return torch.from_numpy(normalize_ecg_to_clean_ink(im)), torch.from_numpy(r["y"])
            sig, _ = wfdb.rdsamp(r["path"])
            u = rng.random()
            mode = "6x2" if u < 0.25 else ("3x4" if u < 0.35 else "3x4+1")
            return torch.from_numpy(render_thin_ecg(np.nan_to_num(sig.astype(np.float32)), rng, mode, True, True)), torch.from_numpy(r["y"])

    dl = DataLoader(V21RealPhotoDataset(train_rows), batch_size=24, shuffle=True, num_workers=6, pin_memory=True, drop_last=True)
    EPOCHS = 6
    opt = torch.optim.AdamW(model.parameters(), lr=2.5e-5, weight_decay=1e-2)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=EPOCHS * len(dl), eta_min=2e-6)
    loss_fn = nn.BCEWithLogitsLoss()

    f9_sub = ptb_f9[:400]
    best_sd, best_score = None, -1e9

    for ep in range(1, EPOCHS + 1):
        t0 = time.time()
        model.train()
        tot_loss = 0.0
        for xb, yb in dl:
            xb, yb = xb.to(device, non_blocking=True), yb.to(device, non_blocking=True)
            opt.zero_grad(set_to_none=True)
            with torch.amp.autocast("cuda", dtype=torch.bfloat16):
                loss = loss_fn(model(xb), yb)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            opt.step()
            sched.step()
            tot_loss += float(loss.item())
            with torch.no_grad():
                for p_ema, p in zip(ema_model.parameters(), model.parameters()):
                    p_ema.mul_(0.985).add_(p, alpha=0.015)

        L9_s, Y9_s = predict_wfdb(ema_model, f9_sub, "3x4+1", False, 55)
        L9_pm, Y9_pm, pm9_pure = predict_real_photos(ema_model, pm_f9)
        m9 = eval_clinical_metrics(L9_s, Y9_s, L9_pm, Y9_pm, pm9_pure, v20_pa, v20_pb, gate=0.40)
        # Model selection strictly on Fold-9 (thin AUC + real photo AUC - real photo FP penalty)
        fp_rate_9 = m9["pm_f10_fp_count"] / max(1, m9["pm_f10_norm_n"])
        score = 0.50 * m9["f10_thin_auc"] + 0.50 * m9["pm_f10_real_auc"] - 0.15 * fp_rate_9
        print(
            f"Ep {ep}/{EPOCHS} ({time.time()-t0:.0f}s) | loss={tot_loss/len(dl):.4f} | "
            f"F9_thin_AUC={m9['f10_thin_auc']} | F9_PM_AUC={m9['pm_f10_real_auc']} | "
            f"F9_PM_FP={m9['pm_f10_norm_fp_at_040']} | score={score:.4f}"
        )
        if m9["f10_thin_auc"] >= 0.960 and score > best_score:
            best_score = score
            best_sd = {k: v.cpu().clone() for k, v in ema_model.state_dict().items()}

    if best_sd is not None:
        ema_model.load_state_dict(best_sd)

    # 6) Refit Fold-9 Platt Calibration (including Fold-9 real phone photos) & evaluate ONCE on Fold-10
    pa, pb, thrs = fit_fold9_calibration(ema_model)
    L10_n3, _ = predict_wfdb(ema_model, ptb_f10, "3x4+1", False, 33)
    L10_n6, _ = predict_wfdb(ema_model, ptb_f10[:500], "6x2", True, 77)
    L10_npm, _, _ = predict_real_photos(ema_model, pm_f10)
    cand_metrics = eval_clinical_metrics(L10_n3, Y10, L10_npm, Y10_pm, pm10_pure, pa, pb, gate=0.40)
    cand_metrics["f10_6x2_wander_auc"] = macro_auc(Y10[:500], L10_n6)

    print(f"\n=== CANDIDATE v21 ConvNeXt-Small (Fold-10, exact modal_app preprocessing) ===\n{json.dumps(cand_metrics, indent=2)}")

    cand_ck = {
        "arch": ARCH,
        "version": "v21_convnext_small_realphoto_hardneg",
        "classes": CLASSES,
        "img_h": IMG_H,
        "img_w": IMG_W,
        "state_dict": {k: v.cpu().clone() for k, v in ema_model.state_dict().items()},
        "platt_a": pa.tolist(),
        "platt_b": pb.tolist(),
        "thresholds": thrs,
        "metrics_f10_v20_baseline": base_metrics,
        "metrics_f10_v21_candidate": cand_metrics,
    }
    torch.save(cand_ck, V21_PATH)
    vol.commit()
    print(f"\nSaved v21 candidate permanently to {V21_PATH} (v20 preserved untouched).")


@app.local_entrypoint()
def main():
    train_v21_realphoto.remote()
