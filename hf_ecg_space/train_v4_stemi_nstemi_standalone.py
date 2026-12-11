#!/usr/bin/env python3
"""
Code Blue ECG — v4 Acute STEMI / NSTEMI & 12-Lead ST/T Specialist (Pure PyTorch — Zero Modal)
=============================================================================================
Works directly on Google Colab (Free T4 / Pro L4 / A100), Kaggle (T4x2 / P100), or GCP GPU!
  - Auto-downloads PTB-XL 1.0.3 (records100) + PTB-XL+ (12sl_features.csv, unig_features.csv)
    directly from PhysioNet into --data_dir (skips download if already cached).
  - Auto-scales batch_size + gradient accumulation to fit available GPU VRAM (zero OOM).
  - Resume-safe: saves last_stemi.pt every epoch to --out_dir (e.g. Google Drive) so if
    Colab disconnects, re-running continues from the exact last epoch.
  - Strict Zero-Leakage Protocol:
      * Train:       PTB-XL strat_fold <= 8 (+ optional --pm_dir real phone photos Folds 1-8)
      * Calibration: PTB-XL strat_fold == 9 (Platt scaling + <= 1.0% False CRITICAL gate)
      * Locked Test: PTB-XL strat_fold == 10 (never seen during training or threshold tuning)
  - Exports:
      * <out_dir>/codeblue_v4_stemi_nstemi_fp32.onnx
      * <out_dir>/v4_stemi_nstemi_report.json

Example (Colab / Kaggle / GCP):
  python3 hf_ecg_space/train_v4_stemi_nstemi_standalone.py \
      --data_dir /content/ecg_data \
      --out_dir /content/drive/MyDrive/CodeBlue_v4_Models \
      --epochs 18
"""
import argparse
import ast
import json
import math
import os
import re
import subprocess
import time
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
import pandas as pd
import scipy.signal as sps
import timm
import torch
import torch.nn as nn
import torch.nn.functional as F
import wfdb
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from torch.utils.data import DataLoader, Dataset, WeightedRandomSampler

LEADS_12 = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]
HEADS_V4_ST = [
    "ACUTE_STEMI_ANTERIOR",
    "ACUTE_STEMI_INFERIOR",
    "ACUTE_STEMI_LATERAL",
    "ACUTE_STEMI_POSTERIOR",
    "NSTEMI_STD_TWI",
    "OLD_Q_WAVE_MI",
    "MIMIC_LVH_STRAIN",
    "MIMIC_LBBB",
    "MIMIC_RBBB",
    "PURE_NSR",
]
IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)


def wilson_ci(k: int, n: int, z: float = 1.95996) -> List[float]:
    if n <= 0:
        return [0.0, 0.0]
    p = k / n
    d = 1.0 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt((p * (1 - p) + z * z / (4 * n)) / n) / d
    return [round(max(0.0, c - h) * 100.0, 1), round(min(1.0, c + h) * 100.0, 1)]


def ensure_datasets(data_dir: str) -> Tuple[str, str]:
    """Download PTB-XL 1.0.3 (records100) and PTB-XL+ feature CSVs from PhysioNet if missing."""
    ptb_dir = os.path.join(data_dir, "ptbxl")
    plus_dir = os.path.join(data_dir, "ptbxl_plus")
    os.makedirs(ptb_dir, exist_ok=True)
    os.makedirs(plus_dir, exist_ok=True)

    csv_path = os.path.join(ptb_dir, "ptbxl_database.csv")
    if not os.path.exists(csv_path):
        print("[Data] Downloading PTB-XL 1.0.3 (records100 + metadata) from PhysioNet...")
        zip_path = os.path.join(data_dir, "ptbxl_103.zip")
        url = "https://physionet.org/static/published-projects/ptb-xl/ptb-xl-a-large-publicly-available-electrocardiography-dataset-1.0.3.zip"
        subprocess.run(["wget", "-q", "--show-progress", "-O", zip_path, url], check=True)
        ext_dir = os.path.join(data_dir, "_ptb_extract")
        subprocess.run(
            ["unzip", "-q", "-o", zip_path, "*ptbxl_database.csv", "*scp_statements.csv", "*records100/*", "-d", ext_dir],
            check=True,
        )
        inner = os.path.join(ext_dir, "ptb-xl-a-large-publicly-available-electrocardiography-dataset-1.0.3")
        subprocess.run(f'cp -r "{inner}"/* "{ptb_dir}/"', shell=True, check=True)
        os.remove(zip_path)
        subprocess.run(["rm", "-rf", ext_dir], check=False)
        print("[Data] PTB-XL 1.0.3 ready:", ptb_dir)

    for fn in ("12sl_features.csv", "unig_features.csv"):
        dst = os.path.join(plus_dir, fn)
        if os.path.exists(dst) and os.path.getsize(dst) > 100_000:
            continue
        for ver in ("1.0.1", "1.0.0"):
            url = f"https://physionet.org/files/ptb-xl-plus/{ver}/features/{fn}"
            try:
                print(f"[Data] Downloading PTB-XL+ {fn} (v{ver})...")
                urllib.request.urlretrieve(url, dst)
                if os.path.getsize(dst) > 100_000:
                    print(f"[Data] Saved {dst} ({os.path.getsize(dst)//1024//1024} MB)")
                    break
            except Exception as e:
                print(f"[Data] v{ver} failed ({e}), trying fallback...")
    return ptb_dir, plus_dir


def load_plus_per_lead(plus_dir: str) -> Tuple[Dict[int, np.ndarray], Dict[int, np.ndarray]]:
    st_map: Dict[int, np.ndarray] = {}
    t_map: Dict[int, np.ndarray] = {}
    for fn in ("12sl_features.csv", "unig_features.csv"):
        p = os.path.join(plus_dir, fn)
        if not os.path.exists(p):
            continue
        dfp = pd.read_csv(p)
        id_col = "ecg_id" if "ecg_id" in dfp.columns else dfp.columns[0]
        cols = list(dfp.columns)
        st_cols, t_cols = [], []
        for ld in LEADS_12:
            sc = next(
                (c for c in cols if re.fullmatch(rf"(ST_Amp_J60|ST_J60|ST_Amp_Mid|ST_Elev|ST_Amp)_{ld}", c, re.I)),
                None,
            )
            tc = next(
                (c for c in cols if re.fullmatch(rf"(T_Amp|T_Pos_Amp|T_Max_Amp)_{ld}", c, re.I)),
                None,
            )
            st_cols.append(sc)
            t_cols.append(tc)
        if sum(c is not None for c in st_cols) < 10:
            continue
        for _, r in dfp.iterrows():
            try:
                eid = int(r[id_col])
            except Exception:
                continue
            if eid in st_map:
                continue
            st_v = np.zeros(12, dtype=np.float32)
            t_v = np.zeros(12, dtype=np.float32)
            ok_st = 0
            for i in range(12):
                if st_cols[i] is not None and pd.notna(r[st_cols[i]]):
                    val = float(r[st_cols[i]])
                    if abs(val) > 25.0:
                        val = val / 100.0
                    elif abs(val) <= 2.5:
                        val = val * 10.0
                    st_v[i] = float(np.clip(val, -8.0, 12.0))
                    ok_st += 1
                if t_cols[i] is not None and pd.notna(r[t_cols[i]]):
                    tv = float(r[t_cols[i]])
                    if abs(tv) > 25.0:
                        tv = tv / 1000.0
                    t_v[i] = float(np.clip(tv, -2.5, 2.5))
            if ok_st >= 10:
                st_map[eid] = st_v
                t_map[eid] = t_v
    return st_map, t_map


def compute_st_t_from_signal(sig_12xN: np.ndarray, fs: int = 100) -> Tuple[np.ndarray, np.ndarray]:
    sos = sps.butter(2, [0.5, 40.0], btype="bandpass", fs=fs, output="sos")
    filt = sps.sosfiltfilt(sos, sig_12xN, axis=1)
    peaks, _ = sps.find_peaks(np.abs(filt[1]), distance=int(0.32 * fs), prominence=0.25)
    if len(peaks) < 2:
        return np.zeros(12, dtype=np.float32), np.zeros(12, dtype=np.float32)
    st_mm = np.zeros(12, dtype=np.float32)
    t_mv = np.zeros(12, dtype=np.float32)
    pre, j60 = int(0.14 * fs), int(0.08 * fs)
    t_lo, t_hi = int(0.14 * fs), int(0.36 * fs)
    for li in range(12):
        sts, ts = [], []
        for p in peaks:
            if p - pre < 0 or p + t_hi >= filt.shape[1]:
                continue
            iso = float(np.median(filt[li, p - pre : p - int(0.06 * fs)]))
            sts.append((float(filt[li, p + j60]) - iso) * 10.0)
            tw_seg = filt[li, p + t_lo : p + t_hi] - iso
            ts.append(float(tw_seg[int(np.argmax(np.abs(tw_seg)))]))
        if sts:
            st_mm[li] = float(np.clip(np.median(sts), -8.0, 12.0))
            t_mv[li] = float(np.clip(np.median(ts), -2.5, 2.5))
    return st_mm, t_mv


def normalize_ecg_clean_ink(img_bgr: np.ndarray, img_h: int, img_w: int) -> np.ndarray:
    rs = cv2.resize(img_bgr, (img_w, img_h), interpolation=cv2.INTER_AREA)
    b, g, r = cv2.split(rs.astype(np.float32))
    pink = np.clip((r - np.minimum(g, b)) - 12.0, 0.0, 255.0)
    luma = 0.55 * r + 0.35 * g + 0.10 * b
    no_grid = np.clip(luma + pink * 0.95, 0.0, 255.0)
    bg = cv2.GaussianBlur(no_grid, (31, 31), 0)
    ink = np.clip(bg - no_grid, 0.0, 255.0)
    p99 = float(np.percentile(ink, 99.4))
    if p99 > 6.0:
        ink = np.clip(ink * (255.0 / p99), 0.0, 255.0)
    gray = np.clip(255.0 - ink, 0.0, 255.0).astype(np.uint8)
    rgb = cv2.cvtColor(gray, cv2.COLOR_GRAY2RGB).astype(np.float32) / 255.0
    return ((rgb - IMAGENET_MEAN) / IMAGENET_STD).transpose(2, 0, 1).astype(np.float32)


def render_ecg_hires(sig_12x1000: np.ndarray, rng: np.random.Generator, img_h: int, img_w: int, augment: bool) -> np.ndarray:
    H, W = img_h, img_w
    styles = [
        ((242, 234, 252), (212, 198, 245), (172, 148, 232)),
        ((248, 240, 250), (224, 210, 242), (186, 160, 224)),
        ((238, 252, 242), (202, 238, 210), (156, 212, 168)),
        ((234, 244, 248), (206, 220, 228), (178, 194, 204)),
        ((252, 252, 252), (226, 226, 226), (192, 192, 192)),
        ((253, 253, 253), None, None),
    ]
    bg_c, minor_c, major_c = styles[int(rng.integers(0, len(styles)))] if augment else styles[0]
    img = np.full((H, W, 3), bg_c, dtype=np.uint8)
    if minor_c is not None:
        step = int(rng.choice([7, 8, 9])) if augment else 8
        for x in range(0, W, step):
            img[:, x] = major_c if (x // step) % 5 == 0 else minor_c
        for y in range(0, H, step):
            img[y, :] = major_c if (y // step) % 5 == 0 else minor_c

    layout = str(rng.choice(["3x4", "3x4", "3x4", "6x2"])) if augment else "3x4"
    gain = float(rng.choice([10.0, 10.0, 10.0, 5.0, 20.0])) if augment else 10.0
    speed = float(rng.choice([25.0, 25.0, 25.0, 50.0])) if augment else 25.0
    px_per_mv = (56.0 if layout == "3x4" else 38.0) * (gain / 10.0)
    ink_val = int(rng.integers(10, 52)) if augment else 18
    ink_c = (ink_val, ink_val, ink_val)
    lw = int(rng.choice([1, 2, 2])) if augment else 2
    n_vis = max(250, int(round(1000 * min(1.0, 25.0 / speed))))

    if layout == "3x4":
        grid_layout = [
            [(0, "I"), (3, "aVR"), (6, "V1"), (9, "V4")],
            [(1, "II"), (4, "aVL"), (7, "V2"), (10, "V5")],
            [(2, "III"), (5, "aVF"), (8, "V3"), (11, "V6")],
        ]
        x_m = 28
        col_w = (W - 2 * x_m) // 4
        row_ys = [int(H * 0.17), int(H * 0.40), int(H * 0.63)]
        for r_i, row_spec in enumerate(grid_layout):
            yc = row_ys[r_i]
            for c_i, (li, lname) in enumerate(row_spec):
                x0 = x_m + c_i * col_w
                a = int(c_i * n_vis / 4)
                b = max(a + 20, int((c_i + 1) * n_vis / 4))
                seg = sig_12x1000[li, a:b]
                xs = np.linspace(x0 + 6, x0 + col_w - 6, len(seg)).astype(np.int32)
                ys = np.clip((yc - seg * px_per_mv).astype(np.int32), 6, H - 6)
                cv2.polylines(img, [np.stack([xs, ys], 1)], False, ink_c, lw, cv2.LINE_AA)
                cv2.putText(img, lname, (x0 + 8, max(20, yc - 36)), cv2.FONT_HERSHEY_SIMPLEX, 0.5, ink_c, 1, cv2.LINE_AA)
        yc_r = int(H * 0.86)
        seg_r = sig_12x1000[1, :n_vis]
        xs_r = np.linspace(x_m + 6, W - x_m - 6, len(seg_r)).astype(np.int32)
        ys_r = np.clip((yc_r - seg_r * px_per_mv).astype(np.int32), 6, H - 6)
        cv2.polylines(img, [np.stack([xs_r, ys_r], 1)], False, ink_c, lw, cv2.LINE_AA)
    else:
        x_m = 28
        col_w = (W - 2 * x_m) // 2
        rh = (H - 36) // 6
        for li in range(12):
            c_i, r_i = li // 6, li % 6
            yc = int((r_i + 0.55) * rh) + 18
            x0 = x_m + c_i * col_w
            a = int(c_i * n_vis / 2)
            b = max(a + 20, int((c_i + 1) * n_vis / 2))
            seg = sig_12x1000[li, a:b]
            xs = np.linspace(x0 + 6, x0 + col_w - 6, len(seg)).astype(np.int32)
            ys = np.clip((yc - seg * px_per_mv).astype(np.int32), 6, H - 6)
            cv2.polylines(img, [np.stack([xs, ys], 1)], False, ink_c, lw, cv2.LINE_AA)
            cv2.putText(img, LEADS_12[li], (x0 + 8, max(16, yc - 24)), cv2.FONT_HERSHEY_SIMPLEX, 0.45, ink_c, 1, cv2.LINE_AA)

    if augment:
        if rng.random() < 0.55:
            M = cv2.getRotationMatrix2D((W / 2, H / 2), float(rng.uniform(-2.5, 2.5)), float(rng.uniform(0.95, 1.04)))
            img = cv2.warpAffine(img, M, (W, H), borderMode=cv2.BORDER_REPLICATE)
        if rng.random() < 0.45:
            img = np.clip(img.astype(np.float32) * float(rng.uniform(0.82, 1.18)) + float(rng.uniform(-20, 20)), 0, 255).astype(np.uint8)
        if rng.random() < 0.5:
            _, enc = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), int(rng.integers(50, 92))])
            img = cv2.imdecode(enc, cv2.IMREAD_COLOR)
    return img


class CodeBlueV4StemiNet(nn.Module):
    def __init__(self, arch: str):
        super().__init__()
        self.backbone = timm.create_model(arch, pretrained=True, num_classes=0, global_pool="avg")
        dim = self.backbone.num_features
        self.drop = nn.Dropout(0.25)
        self.head_cls = nn.Linear(dim, len(HEADS_V4_ST))
        self.head_st = nn.Sequential(nn.Linear(dim, 256), nn.GELU(), nn.Linear(256, 12))
        self.head_t = nn.Sequential(nn.Linear(dim, 256), nn.GELU(), nn.Linear(256, 12))

    def forward(self, x):
        f = self.drop(self.backbone(x))
        return self.head_cls(f), self.head_st(f), self.head_t(f)


def auto_vram_schedule() -> Tuple[int, int]:
    """Select (batch_size, grad_accum) automatically based on GPU VRAM."""
    if not torch.cuda.is_available():
        return 4, 4
    vram_gb = torch.cuda.get_device_properties(0).total_memory / (1024 ** 3)
    name = torch.cuda.get_device_name(0)
    if vram_gb >= 36:
        bs, acc = 24, 1
    elif vram_gb >= 20:
        bs, acc = 14, 2
    else:
        bs, acc = 8, 3   # Safe for T4 15GB / P100 16GB at 640x960!
    print(f"[GPU] {name} ({vram_gb:.1f} GB VRAM) -> batch_size={bs}, grad_accum={acc} (effective={bs*acc})")
    return bs, acc


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data_dir", type=str, default="/content/ecg_data")
    ap.add_argument("--pm_dir", type=str, default="")
    ap.add_argument("--out_dir", type=str, default="/content/v4_outputs")
    ap.add_argument("--epochs", type=int, default=18)
    ap.add_argument("--lr", type=float, default=2.5e-4)
    ap.add_argument("--backbone", type=str, default="convnext_small.fb_in22k_ft_in1k_384")
    ap.add_argument("--img_h", type=int, default=640)
    ap.add_argument("--img_w", type=int, default=960)
    ap.add_argument("--num_workers", type=int, default=2)
    args = ap.parse_args()

    t0 = time.time()
    torch.manual_seed(20261211)
    np.random.seed(20261211)
    torch.backends.cudnn.benchmark = True
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    os.makedirs(args.out_dir, exist_ok=True)
    bs, grad_accum = auto_vram_schedule()

    ptb_dir, plus_dir = ensure_datasets(args.data_dir)
    st_plus, t_plus = load_plus_per_lead(plus_dir)
    print(f"[v4 STEMI/NSTEMI] Loaded PTB-XL+ per-lead ST/T for {len(st_plus)} records.")

    h2i = {h: i for i, h in enumerate(HEADS_V4_ST)}
    df = pd.read_csv(os.path.join(ptb_dir, "ptbxl_database.csv"))

    def build_targets(scp: Dict[str, float], st_mm: np.ndarray, t_mv: np.ndarray) -> np.ndarray:
        y = np.zeros(len(HEADS_V4_ST), dtype=np.float32)
        def has(codes, thr=50.0):
            return any(float(scp.get(c, 0.0)) >= thr for c in codes)

        ant_ste = (st_mm[7] >= 1.8 and st_mm[8] >= 1.8) or (st_mm[6] >= 1.0 and st_mm[7] >= 1.5) or (st_mm[8] >= 1.2 and st_mm[9] >= 1.2)
        inf_ste = sum(st_mm[i] >= 0.95 for i in (1, 2, 5)) >= 2
        lat_ste = (st_mm[0] >= 0.95 and st_mm[4] >= 0.95) or (st_mm[10] >= 0.95 and st_mm[11] >= 0.95)
        post_std = sum(st_mm[i] <= -0.9 for i in (6, 7, 8)) >= 2
        std_twi = sum(st_mm[i] <= -0.8 for i in (0, 1, 4, 5, 8, 9, 10, 11)) >= 2 or sum(t_mv[i] <= -0.18 for i in (0, 1, 4, 5, 7, 8, 9, 10, 11)) >= 2

        is_lbbb = has(["CLBBB", "ILBBB"])
        is_rbbb = has(["CRBBB", "IRBBB"])
        is_lvh = has(["LVH"])
        is_pure_norm = has(["NORM"], 80.0) and not has(
            ["AMI", "ASMI", "ALMI", "IMI", "IPMI", "PMI", "LMI", "INJAS", "INJIN", "INJAL", "INJLA", "ISC_", "NST_", "STD_", "STE_", "CLBBB", "CRBBB", "LVH"],
            20.0,
        )

        if has(["INJAS", "INJAP"]) or (has(["AMI", "ASMI", "ALMI", "ILMI"]) and ant_ste and not is_lbbb):
            y[h2i["ACUTE_STEMI_ANTERIOR"]] = 1.0
        if has(["INJIN", "INJIL"]) or (has(["IMI", "IPLMI"]) and inf_ste and not is_lbbb):
            y[h2i["ACUTE_STEMI_INFERIOR"]] = 1.0
        if has(["INJAL", "INJLA"]) or (has(["LMI", "ALMI", "ILMI"]) and lat_ste and not is_lbbb):
            y[h2i["ACUTE_STEMI_LATERAL"]] = 1.0
        if has(["PMI", "IPMI"]) and (post_std or inf_ste) and not is_lbbb:
            y[h2i["ACUTE_STEMI_POSTERIOR"]] = 1.0

        any_acute = y[0:4].sum() > 0
        if has(["AMI", "ASMI", "ALMI", "IMI", "ILMI", "IPLMI", "LMI"]) and not any_acute:
            y[h2i["OLD_Q_WAVE_MI"]] = 1.0
        if (has(["ISC_", "ISCAL", "ISCAN", "ISCAS", "ISCIL", "ISCIN", "ISCLA", "NST_", "STD_", "STTC"]) or std_twi) and not any_acute and not is_lbbb and not is_pure_norm:
            y[h2i["NSTEMI_STD_TWI"]] = 1.0
        if is_lvh:
            y[h2i["MIMIC_LVH_STRAIN"]] = 1.0
        if is_lbbb:
            y[h2i["MIMIC_LBBB"]] = 1.0
        if is_rbbb:
            y[h2i["MIMIC_RBBB"]] = 1.0
        if is_pure_norm and not any_acute:
            y[h2i["PURE_NSR"]] = 1.0
        return y

    tr_items, va_items, te_items = [], [], []
    seen9, seen10 = set(), set()
    eid_lookup: Dict[int, Dict[str, Any]] = {}

    for _, r in df.iterrows():
        eid, pid, fold = int(r["ecg_id"]), int(r["patient_id"]), int(r["strat_fold"])
        scp = ast.literal_eval(r["scp_codes"])
        st_mm = st_plus.get(eid)
        t_mv = t_plus.get(eid)
        has_plus = st_mm is not None
        if st_mm is None:
            st_mm, t_mv = np.zeros(12, dtype=np.float32), np.zeros(12, dtype=np.float32)
        y = build_targets(scp, st_mm, t_mv)
        if y.sum() == 0:
            continue
        item = {"kind": "wfdb", "path": os.path.join(ptb_dir, r["filename_lr"]), "y": y, "st_mm": st_mm, "t_mv": t_mv, "has_plus": has_plus}
        eid_lookup[eid] = {"fold": fold, "y": y, "st_mm": st_mm, "t_mv": t_mv, "has_plus": has_plus}
        if fold <= 8:
            tr_items.append(item)
        elif fold == 9 and pid not in seen9:
            seen9.add(pid)
            va_items.append(item)
        elif fold == 10 and pid not in seen10:
            seen10.add(pid)
            te_items.append(item)

    if args.pm_dir and os.path.isdir(args.pm_dir):
        for root, _, files in os.walk(args.pm_dir):
            for fn in sorted(files):
                if not fn.lower().endswith((".jpg", ".jpeg", ".png")):
                    continue
                m = re.search(r"(\d{5})_(?:lr|hr)", fn)
                if not m:
                    continue
                meta = eid_lookup.get(int(m.group(1)))
                if meta is None:
                    continue
                p_item = {"kind": "photo", "path": os.path.join(root, fn), **meta}
                if meta["fold"] <= 8:
                    tr_items.append(p_item)
                elif meta["fold"] == 9:
                    va_items.append(p_item)
                elif meta["fold"] == 10:
                    te_items.append(p_item)

    print(f"[v4 STEMI/NSTEMI] Train={len(tr_items)} | Fold9={len(va_items)} | Fold10={len(te_items)}")

    class StemiDataset(Dataset):
        def __init__(self, items, augment: bool):
            self.items = items
            self.augment = augment

        def __len__(self):
            return len(self.items)

        def __getitem__(self, idx):
            it = self.items[idx]
            rng = np.random.default_rng(None if self.augment else (idx + 777))
            st_mm, t_mv = it["st_mm"].copy(), it["t_mv"].copy()
            if it["kind"] == "photo":
                bgr = cv2.imread(it["path"])
                if bgr is None:
                    bgr = np.full((args.img_h, args.img_w, 3), 245, dtype=np.uint8)
            else:
                sig, _ = wfdb.rdsamp(it["path"])
                sig_12 = np.nan_to_num(sig.T.astype(np.float32), 0.0)
                if not it["has_plus"]:
                    st_mm, t_mv = compute_st_t_from_signal(sig_12, fs=100)
                bgr = render_ecg_hires(sig_12, rng, args.img_h, args.img_w, self.augment)
            x = normalize_ecg_clean_ink(bgr, args.img_h, args.img_w)
            return torch.from_numpy(x), torch.from_numpy(it["y"].copy()), torch.from_numpy(st_mm), torch.from_numpy(t_mv)

    weights = []
    for it in tr_items:
        w = 3.5 if it["y"][0:4].sum() > 0 else (1.8 if (it["y"][4] > 0 or it["y"][5] > 0) else (1.6 if it["y"][6:9].sum() > 0 else 1.0))
        if it["kind"] == "photo":
            w *= 2.5
        weights.append(w)

    tr_loader = DataLoader(StemiDataset(tr_items, True), batch_size=bs, sampler=WeightedRandomSampler(weights, len(tr_items), replacement=True), num_workers=args.num_workers, pin_memory=True)
    va_loader = DataLoader(StemiDataset(va_items, False), batch_size=bs, shuffle=False, num_workers=args.num_workers, pin_memory=True)
    te_loader = DataLoader(StemiDataset(te_items, False), batch_size=bs, shuffle=False, num_workers=args.num_workers, pin_memory=True)

    model = CodeBlueV4StemiNet(args.backbone).to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=2e-2)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=args.epochs, eta_min=1e-6)
    scaler = torch.amp.GradScaler("cuda", enabled=(device.type == "cuda"))

    last_ckpt = os.path.join(args.out_dir, "last_stemi.pt")
    start_ep, best_score, best_state = 1, -1e9, None
    if os.path.exists(last_ckpt):
        ck = torch.load(last_ckpt, map_location="cpu", weights_only=False)
        model.load_state_dict(ck["model"])
        opt.load_state_dict(ck["opt"])
        sched.load_state_dict(ck["sched"])
        start_ep = int(ck["epoch"]) + 1
        best_score = float(ck["best_score"])
        best_state = ck["best_state"]
        print(f"[Resume] Loaded {last_ckpt} -> resuming from epoch {start_ep}/{args.epochs} (best_score={best_score:.4f})")

    def focal_bce(logits, targets, alpha=0.75, gamma=2.0):
        p = torch.sigmoid(logits)
        bce = F.binary_cross_entropy_with_logits(logits, targets, reduction="none")
        pt = targets * p + (1.0 - targets) * (1.0 - p)
        w = targets * alpha + (1.0 - targets) * (1.0 - alpha)
        return (w * ((1.0 - pt) ** gamma) * bce).mean()

    def tail_weighted_huber(pred, target, tail_thr=1.0, tail_mult=4.0, beta=0.35):
        err = F.smooth_l1_loss(pred, target, beta=beta, reduction="none")
        return (err * (1.0 + tail_mult * (torch.abs(target) >= tail_thr).float())).mean()

    for ep in range(start_ep, args.epochs + 1):
        model.train()
        tr_loss = 0.0
        opt.zero_grad(set_to_none=True)
        for step, (x, y, st_t, tw_t) in enumerate(tr_loader, 1):
            x, y, st_t, tw_t = x.to(device), y.to(device), st_t.to(device), tw_t.to(device)
            with torch.amp.autocast("cuda", enabled=(device.type == "cuda")):
                lg, p_st, p_t = model(x)
                loss = (focal_bce(lg, y) + 0.45 * tail_weighted_huber(p_st, st_t, 1.0, 4.0, 0.35) + 0.25 * tail_weighted_huber(p_t, tw_t, 0.25, 2.5, 0.10)) / grad_accum
            scaler.scale(loss).backward()
            if step % grad_accum == 0 or step == len(tr_loader):
                scaler.unscale_(opt)
                torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
                scaler.step(opt)
                scaler.update()
                opt.zero_grad(set_to_none=True)
            tr_loss += float(loss.item()) * grad_accum
        sched.step()

        model.eval()
        all_lg, all_y, all_pst, all_yst = [], [], [], []
        with torch.no_grad():
            for x, y, st_t, _ in va_loader:
                with torch.amp.autocast("cuda", enabled=(device.type == "cuda")):
                    lg, p_st, _ = model(x.to(device))
                all_lg.append(lg.cpu().numpy())
                all_y.append(y.numpy())
                all_pst.append(p_st.cpu().numpy())
                all_yst.append(st_t.numpy())
        lg_v, y_v = np.concatenate(all_lg), np.concatenate(all_y)
        pst_v, yst_v = np.concatenate(all_pst), np.concatenate(all_yst)
        p_v = 1.0 / (1.0 + np.exp(-np.clip(lg_v, -20, 20)))
        aucs = [roc_auc_score(y_v[:, i], p_v[:, i]) for i in range(5) if y_v[:, i].sum() >= 5]
        mean_auc = float(np.mean(aucs)) if aucs else 0.0
        tm = np.abs(yst_v) >= 1.0
        tail_mae = float(np.mean(np.abs(pst_v[tm] - yst_v[tm]))) if tm.any() else 0.0
        score = mean_auc - 0.15 * tail_mae
        print(f"Epoch {ep:02d}/{args.epochs} | loss={tr_loss/len(tr_loader):.4f} | Fold9 STEMI/NSTEMI AUC={mean_auc:.4f} | Tail(|ST|>=1mm) MAE={tail_mae:.3f}mm")
        if score > best_score:
            best_score = score
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}
        torch.save({"epoch": ep, "model": model.state_dict(), "opt": opt.state_dict(), "sched": sched.state_dict(), "best_score": best_score, "best_state": best_state}, last_ckpt)

    model.load_state_dict(best_state)
    model.eval()

    def run_eval(loader):
        lgs, ys = [], []
        with torch.no_grad():
            for x, y, _, _ in loader:
                with torch.amp.autocast("cuda", enabled=(device.type == "cuda")):
                    lg, _, _ = model(x.to(device))
                lgs.append(lg.cpu().numpy())
                ys.append(y.numpy())
        return np.concatenate(lgs), np.concatenate(ys)

    va_lg, va_y = run_eval(va_loader)
    te_lg, te_y = run_eval(te_loader)

    platt_a, platt_b, thresholds = {}, {}, {}
    va_cal, te_cal = np.zeros_like(va_lg), np.zeros_like(te_lg)
    neg_va = (va_y[:, 0:4].sum(axis=1) == 0) & ((va_y[:, 9] == 1) | (va_y[:, 6:9].sum(axis=1) > 0))

    for i, h in enumerate(HEADS_V4_ST):
        if va_y[:, i].sum() >= 5 and (va_y[:, i] == 0).sum() >= 5:
            lr_cal = LogisticRegression(C=10.0)
            lr_cal.fit(va_lg[:, [i]], va_y[:, i])
            a, b = float(lr_cal.coef_[0][0]), float(lr_cal.intercept_[0])
        else:
            a, b = 1.0, 0.0
        platt_a[h], platt_b[h] = round(a, 5), round(b, 5)
        va_cal[:, i] = 1.0 / (1.0 + np.exp(-np.clip(a * va_lg[:, i] + b, -20, 20)))
        te_cal[:, i] = 1.0 / (1.0 + np.exp(-np.clip(a * te_lg[:, i] + b, -20, 20)))
        best_thr, best_sens = 0.50, -1.0
        for thr in np.linspace(0.15, 0.90, 76):
            if i < 4 and neg_va.any() and float((va_cal[neg_va, i] >= thr).mean()) > 0.01:
                continue
            pos = va_y[:, i] == 1
            sens = float((va_cal[pos, i] >= thr).mean()) if pos.any() else 0.0
            if sens > best_sens:
                best_sens, best_thr = sens, float(thr)
        thresholds[h] = round(best_thr, 3)

    neg_te = (te_y[:, 0:4].sum(axis=1) == 0) & ((te_y[:, 9] == 1) | (te_y[:, 6:9].sum(axis=1) > 0))
    fc = int((te_cal[neg_te, 0:4] >= np.array([thresholds[h] for h in HEADS_V4_ST[:4]])).any(axis=1).sum())
    n_neg = int(neg_te.sum())
    report = {
        "model": "codeblue_v4_stemi_nstemi",
        "backbone": args.backbone,
        "img_h": args.img_h,
        "img_w": args.img_w,
        "heads": HEADS_V4_ST,
        "leads": LEADS_12,
        "platt_a": platt_a,
        "platt_b": platt_b,
        "thresholds": thresholds,
        "fold10_false_critical_rate": f"{fc}/{n_neg} ({100.0*fc/max(1,n_neg):.2f}%)",
        "fold10_false_critical_ci95": wilson_ci(fc, n_neg),
        "fold10_per_head": {
            h: {
                "n_pos": int((te_y[:, i] == 1).sum()),
                "auc": round(float(roc_auc_score(te_y[:, i], te_cal[:, i])), 4) if (te_y[:, i] == 1).sum() >= 3 else None,
                "sens_at_thr": round(float((te_cal[te_y[:, i] == 1, i] >= thresholds[h]).mean()), 4) if (te_y[:, i] == 1).sum() >= 1 else None,
            }
            for i, h in enumerate(HEADS_V4_ST)
        },
    }

    onnx_path = os.path.join(args.out_dir, "codeblue_v4_stemi_nstemi_fp32.onnx")
    rep_path = os.path.join(args.out_dir, "v4_stemi_nstemi_report.json")
    model_cpu = CodeBlueV4StemiNet(args.backbone).cpu().eval()
    model_cpu.load_state_dict(best_state)
    torch.onnx.export(model_cpu, torch.randn(1, 3, args.img_h, args.img_w), onnx_path, input_names=["image"], output_names=["logits", "st_j60_mm", "t_amp_mv"], opset_version=17, dynamic_axes={"image": {0: "batch"}})
    with open(rep_path, "w") as f:
        json.dump(report, f, indent=2)
    print(f"DONE in {(time.time()-t0)/60:.1f} min -> {onnx_path}")
    print(json.dumps(report["fold10_per_head"], indent=2))
    print("Fold-10 False CRITICAL on NSR+Mimics:", report["fold10_false_critical_rate"])


if __name__ == "__main__":
    main()
