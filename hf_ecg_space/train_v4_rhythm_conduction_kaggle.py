#!/usr/bin/env python3
"""
Code Blue ECG — v4 TURBO Rhythm, AV-Block & Conduction Specialist (Chapman-Shaoxing-Ningbo 45,152 ECGs)
========================================================================================================
Designed specifically for Kaggle GPU (Free T4 / P100 / T4x2) or Colab GPU — ZERO Modal dependency!
Solves the exact Arm E & Arm B rhythm/conduction gaps where PTB-XL alone had too few examples:
  - Separates Mobitz I (Wenckebach) vs Mobitz II / 2:1 AVB vs Complete Heart Block (3rd-degree CHB)
  - Dedicated Ventricular Tachycardia (VT) vs SVT vs Atrial Flutter vs AFib vs WPW
  - Dedicated RBBB, LBBB, LAFB, Pacemaker, Early Repolarization, Sinus Tachy, Sinus Brady, Pure NSR
  - Auto-downloads PhysioNet ecg-arrhythmia v1.0.0 (45,152 12-lead ECGs, 2.3 GB zip, CC BY 4.0)
  - Downsamples 500Hz -> 100Hz float16 in RAM for 6x faster epochs (~6-8 min/epoch on T4/P100)
  - Strict 80% Train / 10% Val (Platt calibration + <=1% False CRITICAL gate) / 10% Locked Test
  - Exports:
      * <out_dir>/codeblue_v4_rhythm_conduction_fp32.onnx
      * <out_dir>/v4_rhythm_conduction_report.json

Run on Kaggle (New Notebook -> Settings -> Accelerator: GPU T4 x2 or P100, Internet: ON):
  !pip -q install -U timm wfdb onnx onnxruntime onnxscript opencv-python-headless scikit-learn scipy pandas
  !python3 -u train_v4_rhythm_conduction_kaggle.py --data_dir /kaggle/tmp/chapman --out_dir /kaggle/working/CodeBlue_v4_Rhythm --epochs 10
"""
import argparse
import json
import math
import os
import re
import subprocess
import time
from typing import Any, Dict, List, Tuple

import cv2
import numpy as np
import timm
import torch
import torch.nn as nn
import torch.nn.functional as F
import wfdb
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from torch.utils.data import DataLoader, Dataset, WeightedRandomSampler

IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)

HEADS_V4_RHY = [
    "PURE_NSR",                   # 0  - Normal sinus rhythm
    "SINUS_TACHYCARDIA",          # 1  - Sinus tachycardia
    "SINUS_BRADYCARDIA",          # 2  - Sinus bradycardia
    "ATRIAL_FIBRILLATION",        # 3  - AFib
    "ATRIAL_FLUTTER",             # 4  - Atrial flutter
    "SVT_NARROW",                 # 5  - SVT / PSVT / AVNRT / AVRT
    "VENTRICULAR_TACHYCARDIA",    # 6  - VT (CRITICAL)
    "FIRST_DEGREE_AV_BLOCK",      # 7  - 1st-degree AVB
    "MOBITZ_I_AV_BLOCK",          # 8  - 2nd-degree Mobitz I (Wenckebach)
    "HIGH_GRADE_OR_MOBITZ_II",    # 9  - 2nd-degree Mobitz II / 2:1 / High-grade AVB
    "COMPLETE_HEART_BLOCK",       # 10 - 3rd-degree Complete Heart Block (CRITICAL)
    "RBBB",                       # 11 - Complete / Incomplete RBBB
    "LBBB",                       # 12 - Complete / Incomplete LBBB
    "LAFB",                       # 13 - Left Anterior Fascicular Block
    "WPW_PATTERN",                # 14 - Wolff-Parkinson-White / Pre-excitation
    "PACEMAKER_RHYTHM",           # 15 - Paced rhythm
    "EARLY_REPOLARIZATION",       # 16 - Benign Early Repolarization
    "PVC_ECTOPY",                 # 17 - Ventricular ectopy / PVCs
]
CRITICAL_IDX = [6, 10]  # VT, Complete Heart Block

# Official PhysioNet Chapman-Shaoxing-Ningbo SNOMED-CT code mapping
SNOMED_MAP: Dict[str, str] = {
    "426783006": "PURE_NSR",
    "427084000": "SINUS_TACHYCARDIA",
    "426177001": "SINUS_BRADYCARDIA",
    "164889003": "ATRIAL_FIBRILLATION",
    "164890007": "ATRIAL_FLUTTER",
    "426761007": "SVT_NARROW",     # Supraventricular tachycardia
    "713422000": "SVT_NARROW",     # Atrial tachycardia
    "233896004": "SVT_NARROW",     # AVNRT
    "233897008": "SVT_NARROW",     # AVRT
    "164895002": "VENTRICULAR_TACHYCARDIA",
    "425856008": "VENTRICULAR_TACHYCARDIA",
    "270492004": "FIRST_DEGREE_AV_BLOCK",
    "54016002":  "MOBITZ_I_AV_BLOCK",
    "28189009":  "HIGH_GRADE_OR_MOBITZ_II",
    "195042002": "HIGH_GRADE_OR_MOBITZ_II",  # 2nd degree AVB (non-Mobitz-I)
    "27885002":  "COMPLETE_HEART_BLOCK",
    "59118001":  "RBBB",
    "713427006": "RBBB",
    "713426002": "RBBB",
    "164909002": "LBBB",
    "733534002": "LBBB",
    "445118002": "LAFB",
    "74390002":  "WPW_PATTERN",
    "195060002": "WPW_PATTERN",
    "10370003":  "PACEMAKER_RHYTHM",
    "428417006": "EARLY_REPOLARIZATION",
    "427172004": "PVC_ECTOPY",
    "164884008": "PVC_ECTOPY",
}


def ensure_chapman(data_dir: str) -> str:
    os.makedirs(data_dir, exist_ok=True)
    wfdb_root = None
    for root, dirs, _ in os.walk(data_dir):
        if "WFDBRecords" in dirs:
            wfdb_root = os.path.join(root, "WFDBRecords")
            break
    if wfdb_root and os.path.isdir(wfdb_root):
        print(f"[Data] Found existing Chapman WFDBRecords at {wfdb_root}", flush=True)
        return wfdb_root

    zip_path = os.path.join(data_dir, "ecg_arrhythmia_100.zip")
    url = "https://physionet.org/content/ecg-arrhythmia/get-zip/1.0.0/"
    print(f"[Data] Downloading Chapman-Shaoxing-Ningbo 45,152 ECGs (2.3 GB) from PhysioNet...", flush=True)
    subprocess.run(["wget", "-q", "--show-progress", "-O", zip_path, url], check=True)
    print("[Data] Unzipping archive...", flush=True)
    subprocess.run(["unzip", "-q", "-o", zip_path, "-d", data_dir], check=True)
    os.remove(zip_path)
    for root, dirs, _ in os.walk(data_dir):
        if "WFDBRecords" in dirs:
            return os.path.join(root, "WFDBRecords")
    raise RuntimeError("WFDBRecords folder not found after unzip!")


def parse_hea_dx(hea_path: str) -> List[str]:
    codes: List[str] = []
    try:
        with open(hea_path, "r", encoding="utf-8", errors="ignore") as f:
            for line in f:
                if line.startswith("#Dx:"):
                    raw = line.split(":", 1)[1].strip()
                    codes = [c.strip() for c in raw.split(",") if c.strip()]
                    break
    except Exception:
        pass
    return codes


def normalize_clean_ink_fast(img_bgr: np.ndarray, img_h: int, img_w: int) -> np.ndarray:
    rs = img_bgr if (img_bgr.shape[0] == img_h and img_bgr.shape[1] == img_w) else cv2.resize(img_bgr, (img_w, img_h), interpolation=cv2.INTER_AREA)
    f = rs.astype(np.float32)
    b, g, r = f[:, :, 0], f[:, :, 1], f[:, :, 2]
    pink = np.clip((r - np.minimum(g, b)) - 12.0, 0.0, 255.0)
    no_grid = np.clip(0.55 * r + 0.35 * g + 0.10 * b + pink * 0.95, 0.0, 255.0)
    small = cv2.resize(no_grid, (img_w // 4, img_h // 4), interpolation=cv2.INTER_AREA)
    bg = cv2.resize(cv2.GaussianBlur(small, (9, 9), 0), (img_w, img_h), interpolation=cv2.INTER_LINEAR)
    ink = np.clip(bg - no_grid, 0.0, 255.0)
    p99 = float(np.percentile(ink[::2, ::2], 99.4))
    if p99 > 6.0:
        ink = np.clip(ink * (255.0 / p99), 0.0, 255.0)
    gray = np.clip(255.0 - ink, 0.0, 255.0) / 255.0
    x = np.empty((3, img_h, img_w), dtype=np.float32)
    x[0] = (gray - IMAGENET_MEAN[0]) / IMAGENET_STD[0]
    x[1] = (gray - IMAGENET_MEAN[1]) / IMAGENET_STD[1]
    x[2] = (gray - IMAGENET_MEAN[2]) / IMAGENET_STD[2]
    return x


def render_ecg_fast(sig_12x1000: np.ndarray, rng: np.random.Generator, img_h: int, img_w: int, augment: bool) -> np.ndarray:
    H, W = img_h, img_w
    styles = [
        ((242, 234, 252), (212, 198, 245), (172, 148, 232)),
        ((238, 252, 242), (202, 238, 210), (156, 212, 168)),
        ((234, 244, 248), (206, 220, 228), (178, 194, 204)),
        ((252, 252, 252), (226, 226, 226), (192, 192, 192)),
        ((253, 253, 253), None, None),
    ]
    bg_c, minor_c, major_c = styles[int(rng.integers(0, len(styles)))] if augment else styles[0]
    img = np.full((H, W, 3), bg_c, dtype=np.uint8)
    if minor_c is not None:
        step = int(rng.choice([6, 7, 8])) if augment else 7
        img[:, ::step] = minor_c
        img[::step, :] = minor_c
        img[:, :: step * 5] = major_c
        img[:: step * 5, :] = major_c

    gain = float(rng.choice([10.0, 10.0, 10.0, 5.0, 20.0])) if augment else 10.0
    speed = float(rng.choice([25.0, 25.0, 25.0, 50.0])) if augment else 25.0
    px_per_mv = (H * 0.088) * (gain / 10.0)
    ink_val = int(rng.integers(10, 52)) if augment else 18
    ink_c = (ink_val, ink_val, ink_val)
    lw = int(rng.choice([1, 2, 2])) if augment else 2
    n_vis = max(250, int(round(1000 * min(1.0, 25.0 / speed))))

    grid_layout = [
        [(0, "I"), (3, "aVR"), (6, "V1"), (9, "V4")],
        [(1, "II"), (4, "aVL"), (7, "V2"), (10, "V5")],
        [(2, "III"), (5, "aVF"), (8, "V3"), (11, "V6")],
    ]
    x_m = 18
    col_w = (W - 2 * x_m) // 4
    row_ys = [int(H * 0.17), int(H * 0.40), int(H * 0.63)]
    for r_i, row_spec in enumerate(grid_layout):
        yc = row_ys[r_i]
        for c_i, (li, lname) in enumerate(row_spec):
            x0 = x_m + c_i * col_w
            a = int(c_i * n_vis / 4)
            b = max(a + 20, int((c_i + 1) * n_vis / 4))
            seg = sig_12x1000[li, a:b]
            xs = np.linspace(x0 + 4, x0 + col_w - 4, len(seg), dtype=np.int32)
            ys = np.clip((yc - seg * px_per_mv).astype(np.int32), 4, H - 4)
            cv2.polylines(img, [np.stack([xs, ys], 1)], False, ink_c, lw, cv2.LINE_AA)
            cv2.putText(img, lname, (x0 + 6, max(16, yc - 28)), cv2.FONT_HERSHEY_SIMPLEX, 0.42, ink_c, 1, cv2.LINE_AA)
    # Full 10s Lead II rhythm strip (crucial for AV blocks, VT, SVT, Flutter!)
    yc_r = int(H * 0.86)
    seg_r = sig_12x1000[1, :n_vis]
    xs_r = np.linspace(x_m + 4, W - x_m - 4, len(seg_r), dtype=np.int32)
    ys_r = np.clip((yc_r - seg_r * px_per_mv).astype(np.int32), 4, H - 4)
    cv2.polylines(img, [np.stack([xs_r, ys_r], 1)], False, ink_c, lw, cv2.LINE_AA)

    if augment:
        if rng.random() < 0.45:
            M = cv2.getRotationMatrix2D((W / 2, H / 2), float(rng.uniform(-2.2, 2.2)), float(rng.uniform(0.96, 1.03)))
            img = cv2.warpAffine(img, M, (W, H), borderMode=cv2.BORDER_REPLICATE)
        if rng.random() < 0.4:
            _, enc = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), int(rng.integers(55, 92))])
            img = cv2.imdecode(enc, cv2.IMREAD_COLOR)
    return img


class CodeBlueV4RhythmNet(nn.Module):
    def __init__(self, arch: str):
        super().__init__()
        self.backbone = timm.create_model(arch, pretrained=True, num_classes=0, global_pool="avg")
        dim = self.backbone.num_features
        self.drop = nn.Dropout(0.25)
        self.head = nn.Linear(dim, len(HEADS_V4_RHY))

    def forward(self, x):
        return self.head(self.drop(self.backbone(x)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data_dir", type=str, default="/kaggle/tmp/chapman")
    ap.add_argument("--out_dir", type=str, default="/kaggle/working/CodeBlue_v4_Rhythm")
    ap.add_argument("--epochs", type=int, default=10)
    ap.add_argument("--max_per_common", type=int, default=3500, help="Cap huge common classes (NSR/Brady) to keep epochs ~6-8m while keeping 100% of rare classes")
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--backbone", type=str, default="convnext_tiny.fb_in22k_ft_in1k_384")
    ap.add_argument("--img_h", type=int, default=448)
    ap.add_argument("--img_w", type=int, default=672)
    ap.add_argument("--num_workers", type=int, default=2)
    args = ap.parse_args()

    t0 = time.time()
    torch.manual_seed(20261213)
    np.random.seed(20261213)
    torch.backends.cudnn.benchmark = True
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    os.makedirs(args.out_dir, exist_ok=True)

    vram = torch.cuda.get_device_properties(0).total_memory / (1024 ** 3) if torch.cuda.is_available() else 0
    bs, grad_accum = (24, 1) if vram >= 32 else (16, 2)
    print(f"[GPU KAGGLE] {torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'CPU'} ({vram:.1f} GB) -> {args.backbone} @ {args.img_h}x{args.img_w} | bs={bs}, accum={grad_accum}", flush=True)

    wfdb_root = ensure_chapman(args.data_dir)
    h2i = {h: i for i, h in enumerate(HEADS_V4_RHY)}
    rare_idx = {5, 6, 8, 9, 10, 12, 13, 14, 15, 16}  # SVT, VT, Mobitz I, Mobitz II, CHB, LBBB, LAFB, WPW, Paced, Early Repol

    all_recs: List[Dict[str, Any]] = []
    for root, _, files in os.walk(wfdb_root):
        for fn in sorted(files):
            if not fn.endswith(".hea"):
                continue
            hea_p = os.path.join(root, fn)
            dx = parse_hea_dx(hea_p)
            y = np.zeros(len(HEADS_V4_RHY), dtype=np.float32)
            for c in dx:
                if c in SNOMED_MAP:
                    y[h2i[SNOMED_MAP[c]]] = 1.0
            # Pure NSR cannot coexist with any arrhythmia/block
            if y[0] == 1.0 and y[1:].sum() > 0:
                y[0] = 0.0
            if y.sum() == 0:
                continue
            all_recs.append({"stem": hea_p[:-4], "y": y, "is_rare": bool(any(y[i] == 1.0 for i in rare_idx))})

    rng_split = np.random.default_rng(42)
    rng_split.shuffle(all_recs)

    # Keep 100% of rare arrhythmias/blocks + balanced sample of huge common classes (~22k total -> fits cleanly in RAM!)
    selected: List[Dict[str, Any]] = []
    common_counts = {0: 0, 1: 0, 2: 0, 3: 0}
    for rec in all_recs:
        if rec["is_rare"] or rec["y"][4] == 1 or rec["y"][7] == 1 or rec["y"][11] == 1 or rec["y"][17] == 1:
            selected.append(rec)
        else:
            main_c = int(np.argmax(rec["y"]))
            if common_counts.get(main_c, 0) < args.max_per_common:
                common_counts[main_c] = common_counts.get(main_c, 0) + 1
                selected.append(rec)

    n_tot = len(selected)
    n_tr = int(n_tot * 0.80)
    n_va = int(n_tot * 0.10)
    tr_items, va_items, te_items = selected[:n_tr], selected[n_tr : n_tr + n_va], selected[n_tr + n_va :]
    print(f"[Chapman-Ningbo] Selected {n_tot} records -> Train={len(tr_items)} | Val={len(va_items)} | Test={len(te_items)}", flush=True)
    for i, h in enumerate(HEADS_V4_RHY):
        print(f"  Head {i:02d} {h:24s}: train_pos={int(sum(it['y'][i] for it in tr_items))}", flush=True)

    # Preload downsampled 100Hz signals (12 x 1000 float16) into RAM once!
    print(f"[RAM Cache] Loading {n_tot} 12-lead signals (500Hz -> 100Hz float16)...", flush=True)
    t_ram = time.time()
    sig_cache: List[np.ndarray] = []
    valid_flags: List[bool] = []
    for idx, it in enumerate(selected):
        try:
            rec = wfdb.rdrecord(it["stem"])
            sig = np.nan_to_num(rec.p_signal, 0.0)
            if sig.shape[1] >= 12 and sig.shape[0] >= 1000:
                # 500Hz -> 100Hz (stride 5), take 1000 samples (10s)
                step = max(1, sig.shape[0] // 1000)
                s100 = sig[::step, :12][:1000]
                if s100.shape[0] < 1000:
                    s100 = np.pad(s100, ((0, 1000 - s100.shape[0]), (0, 0)))
                # Normalize microvolts to mV if needed
                if np.percentile(np.abs(s100), 99) > 25.0:
                    s100 = s100 / 1000.0
                it["cache_idx"] = len(sig_cache)
                sig_cache.append(s100.T.astype(np.float16))
                valid_flags.append(True)
            else:
                valid_flags.append(False)
        except Exception:
            valid_flags.append(False)
        if (idx + 1) % 5000 == 0:
            print(f"  cached {idx+1}/{n_tot} ({time.time()-t_ram:.1f}s)", flush=True)

    tr_items = [it for it in tr_items if "cache_idx" in it]
    va_items = [it for it in va_items if "cache_idx" in it]
    te_items = [it for it in te_items if "cache_idx" in it]
    print(f"[RAM Cache] Ready in {time.time()-t_ram:.1f}s ({len(sig_cache)} valid signals)", flush=True)

    class RhythmDataset(Dataset):
        def __init__(self, items, augment: bool):
            self.items = items
            self.augment = augment

        def __len__(self):
            return len(self.items)

        def __getitem__(self, idx):
            it = self.items[idx]
            rng = np.random.default_rng(None if self.augment else (idx + 555))
            sig_12 = sig_cache[it["cache_idx"]].astype(np.float32)
            bgr = render_ecg_fast(sig_12, rng, args.img_h, args.img_w, self.augment)
            x = normalize_clean_ink_fast(bgr, args.img_h, args.img_w)
            return torch.from_numpy(x), torch.from_numpy(it["y"].copy())

    # Oversample rare critical/conduction arrhythmias (VT, CHB, Mobitz I/II, SVT, WPW)
    weights = [4.5 if (it["y"][6] > 0 or it["y"][10] > 0 or it["y"][8] > 0 or it["y"][9] > 0) else (2.5 if it["is_rare"] else 1.0) for it in tr_items]
    tr_loader = DataLoader(RhythmDataset(tr_items, True), batch_size=bs, sampler=WeightedRandomSampler(weights, len(tr_items), replacement=True), num_workers=args.num_workers, pin_memory=True)
    va_loader = DataLoader(RhythmDataset(va_items, False), batch_size=bs, shuffle=False, num_workers=args.num_workers, pin_memory=True)
    te_loader = DataLoader(RhythmDataset(te_items, False), batch_size=bs, shuffle=False, num_workers=args.num_workers, pin_memory=True)

    model = CodeBlueV4RhythmNet(args.backbone).to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=2e-2)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=args.epochs, eta_min=1e-6)
    scaler = torch.amp.GradScaler("cuda", enabled=(device.type == "cuda"))

    last_ckpt = os.path.join(args.out_dir, "last_rhythm_v4.pt")
    start_ep, best_auc, best_state = 1, -1.0, None
    if os.path.exists(last_ckpt):
        ck = torch.load(last_ckpt, map_location="cpu", weights_only=False)
        model.load_state_dict(ck["model"])
        opt.load_state_dict(ck["opt"])
        sched.load_state_dict(ck["sched"])
        start_ep = int(ck["epoch"]) + 1
        best_auc = float(ck["best_auc"])
        best_state = ck["best_state"]
        print(f"[Resume] Resuming from epoch {start_ep}/{args.epochs} (best_auc={best_auc:.4f})", flush=True)

    def focal_bce(logits, targets, alpha=0.75, gamma=2.0):
        p = torch.sigmoid(logits)
        bce = F.binary_cross_entropy_with_logits(logits, targets, reduction="none")
        pt = targets * p + (1.0 - targets) * (1.0 - p)
        return ((targets * alpha + (1.0 - targets) * (1.0 - alpha)) * ((1.0 - pt) ** gamma) * bce).mean()

    n_steps = len(tr_loader)
    for ep in range(start_ep, args.epochs + 1):
        model.train()
        tr_loss = 0.0
        t_ep = time.time()
        opt.zero_grad(set_to_none=True)
        for step, (x, y) in enumerate(tr_loader, 1):
            x, y = x.to(device, non_blocking=True), y.to(device, non_blocking=True)
            with torch.amp.autocast("cuda", enabled=(device.type == "cuda")):
                loss = focal_bce(model(x), y) / grad_accum
            scaler.scale(loss).backward()
            if step % grad_accum == 0 or step == n_steps:
                scaler.unscale_(opt)
                torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
                scaler.step(opt)
                scaler.update()
                opt.zero_grad(set_to_none=True)
            tr_loss += float(loss.item()) * grad_accum
            if step % 200 == 0 or step == n_steps:
                el = time.time() - t_ep
                eta = (el / step) * (n_steps - step) / 60.0
                print(f"  [Ep {ep:02d}/{args.epochs} | {step:4d}/{n_steps} | loss={tr_loss/step:.4f} | {step/el:.1f} bt/s | ETA {eta:.1f}m]", flush=True)
        sched.step()

        model.eval()
        lgs, ys = [], []
        with torch.no_grad():
            for x, y in va_loader:
                with torch.amp.autocast("cuda", enabled=(device.type == "cuda")):
                    lgs.append(model(x.to(device, non_blocking=True)).cpu().numpy())
                ys.append(y.numpy())
        lg_v, y_v = np.concatenate(lgs), np.concatenate(ys)
        p_v = 1.0 / (1.0 + np.exp(-np.clip(lg_v, -20, 20)))
        aucs = [roc_auc_score(y_v[:, i], p_v[:, i]) for i in range(len(HEADS_V4_RHY)) if y_v[:, i].sum() >= 3]
        macro_auc = float(np.mean(aucs)) if aucs else 0.0
        print(f"==> Epoch {ep:02d}/{args.epochs} ({(time.time()-t_ep)/60:.1f}m) | Val Macro-AUC (18 heads) = {macro_auc:.4f}", flush=True)
        if macro_auc > best_auc:
            best_auc = macro_auc
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}
        torch.save({"epoch": ep, "model": model.state_dict(), "opt": opt.state_dict(), "sched": sched.state_dict(), "best_auc": best_auc, "best_state": best_state}, last_ckpt)

    model.load_state_dict(best_state)
    model.eval()

    def eval_all(loader):
        lgs, ys = [], []
        with torch.no_grad():
            for x, y in loader:
                with torch.amp.autocast("cuda", enabled=(device.type == "cuda")):
                    lgs.append(model(x.to(device, non_blocking=True)).cpu().numpy())
                ys.append(y.numpy())
        return np.concatenate(lgs), np.concatenate(ys)

    va_lg, va_y = eval_all(va_loader)
    te_lg, te_y = eval_all(te_loader)

    platt_a, platt_b, thresholds = {}, {}, {}
    te_cal = np.zeros_like(te_lg)
    nsr_va = va_y[:, 0] == 1
    for i, h in enumerate(HEADS_V4_RHY):
        if va_y[:, i].sum() >= 5 and (va_y[:, i] == 0).sum() >= 5:
            lr_c = LogisticRegression()
            lr_c.fit(va_lg[:, [i]], va_y[:, i])
            a, b = float(lr_c.coef_[0][0]), float(lr_c.intercept_[0])
        else:
            a, b = 1.0, 0.0
        platt_a[h], platt_b[h] = round(a, 5), round(b, 5)
        va_p = 1.0 / (1.0 + np.exp(-np.clip(a * va_lg[:, i] + b, -20, 20)))
        te_cal[:, i] = 1.0 / (1.0 + np.exp(-np.clip(a * te_lg[:, i] + b, -20, 20)))
        best_thr, best_sens = 0.50, -1.0
        for thr in np.linspace(0.15, 0.90, 76):
            if i in CRITICAL_IDX and nsr_va.any() and float((va_p[nsr_va] >= thr).mean()) > 0.005:
                continue
            pos = va_y[:, i] == 1
            sens = float((va_p[pos] >= thr).mean()) if pos.any() else 0.0
            if sens > best_sens:
                best_sens, best_thr = sens, float(thr)
        thresholds[h] = round(best_thr, 3)

    report = {
        "model": "codeblue_v4_rhythm_conduction",
        "dataset": "PhysioNet Chapman-Shaoxing-Ningbo v1.0.0 (45,152 ECGs)",
        "backbone": args.backbone,
        "img_h": args.img_h,
        "img_w": args.img_w,
        "heads": HEADS_V4_RHY,
        "platt_a": platt_a,
        "platt_b": platt_b,
        "thresholds": thresholds,
        "test_per_head": {
            h: {
                "n_pos": int((te_y[:, i] == 1).sum()),
                "auc": round(float(roc_auc_score(te_y[:, i], te_cal[:, i])), 4) if (te_y[:, i] == 1).sum() >= 3 else None,
                "sens_at_thr": round(float((te_cal[te_y[:, i] == 1, i] >= thresholds[h]).mean()), 4) if (te_y[:, i] == 1).sum() >= 1 else None,
            }
            for i, h in enumerate(HEADS_V4_RHY)
        },
    }

    onnx_path = os.path.join(args.out_dir, "codeblue_v4_rhythm_conduction_fp32.onnx")
    rep_path = os.path.join(args.out_dir, "v4_rhythm_conduction_report.json")
    model_cpu = CodeBlueV4RhythmNet(args.backbone).cpu().eval()
    model_cpu.load_state_dict(best_state)
    torch.onnx.export(model_cpu, torch.randn(1, 3, args.img_h, args.img_w), onnx_path, input_names=["image"], output_names=["logits"], opset_version=17, dynamic_axes={"image": {0: "batch"}})
    with open(rep_path, "w") as f:
        json.dump(report, f, indent=2)
    print(f"DONE in {(time.time()-t0)/60:.1f} min -> {onnx_path}", flush=True)
    print(json.dumps(report["test_per_head"], indent=2), flush=True)


if __name__ == "__main__":
    main()
