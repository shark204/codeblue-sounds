#!/usr/bin/env python3
"""
Code Blue ECG — v4 QT / QTc & Long-QT Uncertainty Specialist (Pure PyTorch — Zero Modal)
========================================================================================
Works directly on Google Colab (Free T4 / Pro L4 / A100), Kaggle (T4x2 / P100), or GCP GPU!
  - Auto-downloads PTB-XL 1.0.3 (records100) + PTB-XL+ (12sl_features.csv, unig_features.csv)
    directly from PhysioNet into --data_dir (skips download if already cached).
  - Auto-scales batch_size + gradient accumulation to fit available GPU VRAM (zero OOM).
  - Resume-safe: saves last_qt.pt every epoch to --out_dir (e.g. Google Drive) so if Colab
    disconnects, re-running continues cleanly from the last completed epoch.
  - Decouples LNGQT from PVC, predicts [QT, QTc_Bazett, QTc_Fridericia, HR, QRS] +
    Heteroscedastic sigma_qtc_ms uncertainty + calibrated LQT_480 / LQT_500 heads with
    <= 1.0% False Long-QT gate on Fold-9.
  - Exports:
      * <out_dir>/codeblue_v4_qt_specialist_fp32.onnx
      * <out_dir>/v4_qt_specialist_report.json

Example (Colab / Kaggle / GCP):
  python3 hf_ecg_space/train_v4_qt_specialist_standalone.py \
      --data_dir /content/ecg_data \
      --out_dir /content/drive/MyDrive/CodeBlue_v4_Models \
      --epochs 18
"""
import argparse
import ast
import json
import os
import re
import subprocess
import time
import urllib.request
from typing import Any, Dict, List, Tuple

import cv2
import numpy as np
import pandas as pd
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
REG_MEAN = np.array([395.0, 425.0, 415.0, 72.0, 95.0], dtype=np.float32)
REG_STD = np.array([45.0, 35.0, 32.0, 18.0, 22.0], dtype=np.float32)


def ensure_datasets(data_dir: str) -> Tuple[str, str]:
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
                    break
            except Exception as e:
                print(f"[Data] v{ver} failed ({e}), trying fallback...")
    return ptb_dir, plus_dir


def pick_regex(df: pd.DataFrame, patterns: List[str]) -> pd.Series:
    for pat in patterns:
        for c in df.columns:
            if re.fullmatch(pat, c, flags=re.I):
                s = pd.to_numeric(df[c], errors="coerce")
                if s.notna().sum() > 500:
                    return s
    return pd.Series(np.nan, index=df.index, dtype=np.float64)


def extract_qt_table(df: pd.DataFrame) -> pd.DataFrame:
    id_col = "ecg_id" if "ecg_id" in df.columns else df.columns[0]
    out = pd.DataFrame({"ecg_id": pd.to_numeric(df[id_col], errors="coerce").astype("Int64")})
    rr = pick_regex(df, [r"RR_Mean_Global", r"RR_Int_Global", r"RR_Mean.*", r"RR_.*Global"])
    hr = pick_regex(df, [r"Ventricular_Rate.*", r"HR_Global", r"Heart_Rate.*", r"HR"])
    hr_from_rr = np.where((rr > 250) & (rr < 2500), 60000.0 / rr, np.nan)
    out["hr"] = np.where(np.isfinite(hr) & (hr >= 25) & (hr <= 240), hr, hr_from_rr)
    out["qrs"] = pick_regex(df, [r"QRS_Dur_Global", r"QRS_Dur", r"QRS_Int_Global", r"QRS_Dur_II"])
    out["qt"] = pick_regex(df, [r"QT_Int_Global", r"QT_Int", r"QT_Dur.*Global", r"QT_Int_II"])
    rr_sec = np.where((out["hr"] >= 25) & (out["hr"] <= 240), 60.0 / out["hr"], np.nan)
    out["qtc_baz"] = np.where(np.isfinite(out["qt"]) & np.isfinite(rr_sec) & (rr_sec > 0.25), out["qt"] / np.sqrt(rr_sec), np.nan)
    out["qtc_frid"] = np.where(np.isfinite(out["qt"]) & np.isfinite(rr_sec) & (rr_sec > 0.25), out["qt"] / np.cbrt(rr_sec), np.nan)
    for col, lo, hi in [("qrs", 45, 250), ("qt", 220, 700), ("qtc_baz", 280, 720), ("qtc_frid", 280, 700)]:
        out.loc[(out[col] < lo) | (out[col] > hi), col] = np.nan
    return out.dropna(subset=["ecg_id"]).set_index("ecg_id")


def normalize_clean_ink(img_bgr: np.ndarray, img_h: int, img_w: int) -> np.ndarray:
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


def draw_cal_pulse(img, x0, y0, px_per_mv, px_per_mm, speed_mm_s, col, lw):
    w_px = max(4, int(round((speed_mm_s * 0.2) * px_per_mm)))
    h_px = max(8, int(round(px_per_mv)))
    pts = np.array(
        [[x0, y0], [x0 + 3, y0], [x0 + 3, y0 - h_px], [x0 + 3 + w_px, y0 - h_px], [x0 + 3 + w_px, y0], [x0 + 6 + w_px, y0]],
        dtype=np.int32,
    )
    cv2.polylines(img, [pts], False, col, lw, cv2.LINE_AA)


def render_qt_hires(sig: np.ndarray, rng: np.random.Generator, img_h: int, img_w: int, augment: bool) -> np.ndarray:
    H, W = img_h, img_w
    styles = [
        ((242, 232, 252), (210, 185, 240), (180, 145, 225)),
        ((232, 248, 235), (188, 225, 195), (145, 200, 158)),
        ((244, 244, 244), (212, 212, 212), (182, 182, 182)),
        ((252, 250, 246), None, None),
    ]
    bg_c, minor_c, major_c = styles[int(rng.integers(0, len(styles)))] if augment else styles[0]
    img = np.full((H, W, 3), bg_c, dtype=np.uint8)
    px_per_mm = 3.8
    step_sm = max(3, int(round(px_per_mm)))
    if minor_c is not None:
        for x in range(0, W, step_sm):
            img[:, x] = major_c if (x // step_sm) % 5 == 0 else minor_c
        for y in range(0, H, step_sm):
            img[y, :] = major_c if (y // step_sm) % 5 == 0 else minor_c

    speed = float(rng.choice([25.0, 25.0, 25.0, 50.0, 12.5])) if augment else 25.0
    gain = float(rng.choice([10.0, 10.0, 10.0, 5.0, 20.0])) if augment else 10.0
    px_per_mv = 42.0 * (gain / 10.0)
    ink_val = int(rng.integers(10, 52)) if augment else 18
    ink_c = (ink_val, ink_val, ink_val)
    lw = int(rng.choice([1, 2, 2])) if augment else 2
    n_vis = max(250, int(round(sig.shape[0] * min(1.0, 25.0 / speed))))

    cw, rh = (W - 32) // 4, (H - 28) // 4
    for r_i in range(4):
        draw_cal_pulse(img, 5, int((r_i + 0.55) * rh), px_per_mv, px_per_mm, speed, ink_c, lw)
    for li in range(min(12, sig.shape[1])):
        r_i, c_i = li % 3, li // 3
        a = int(c_i * n_vis / 4)
        b = max(a + 20, int((c_i + 1) * n_vis / 4))
        s = sig[a:b, li]
        xs = np.linspace(32 + c_i * cw + 4, 32 + (c_i + 1) * cw - 4, len(s)).astype(np.int32)
        ys = np.clip(int((r_i + 0.55) * rh) - (s * px_per_mv).astype(np.int32), 4, H - 24)
        cv2.polylines(img, [np.stack([xs, ys], 1)], False, ink_c, lw, cv2.LINE_AA)
    s2 = sig[:n_vis, 1]
    xs = np.linspace(32, W - 8, len(s2)).astype(np.int32)
    ys = np.clip(int(3.55 * rh) - (s2 * px_per_mv).astype(np.int32), 4, H - 24)
    cv2.polylines(img, [np.stack([xs, ys], 1)], False, ink_c, lw, cv2.LINE_AA)
    cv2.putText(img, f"{speed:g}mm/s  {gain:g}mm/mV", (34, H - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.45, ink_c, 1, cv2.LINE_AA)

    if augment:
        if rng.random() < 0.5:
            M = cv2.getRotationMatrix2D((W / 2, H / 2), float(rng.uniform(-2.2, 2.2)), float(rng.uniform(0.96, 1.03)))
            img = cv2.warpAffine(img, M, (W, H), borderMode=cv2.BORDER_REPLICATE)
        if rng.random() < 0.45:
            _, enc = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), int(rng.integers(52, 92))])
            img = cv2.imdecode(enc, cv2.IMREAD_COLOR)
    return img


class CodeBlueV4QtNet(nn.Module):
    def __init__(self, arch: str):
        super().__init__()
        self.backbone = timm.create_model(arch, pretrained=True, num_classes=0, global_pool="avg")
        dim = self.backbone.num_features
        self.drop = nn.Dropout(0.25)
        self.head_reg = nn.Sequential(nn.Linear(dim, 256), nn.GELU(), nn.Linear(256, 5))
        self.head_logvar = nn.Sequential(nn.Linear(dim, 128), nn.GELU(), nn.Linear(128, 1))
        self.head_cls = nn.Linear(dim, 2)

    def forward(self, x):
        f = self.drop(self.backbone(x))
        return self.head_reg(f), torch.clamp(self.head_logvar(f), -4.0, 3.0), self.head_cls(f)


def auto_vram_schedule() -> Tuple[int, int]:
    if not torch.cuda.is_available():
        return 4, 4
    vram_gb = torch.cuda.get_device_properties(0).total_memory / (1024 ** 3)
    name = torch.cuda.get_device_name(0)
    if vram_gb >= 36:
        bs, acc = 24, 1
    elif vram_gb >= 20:
        bs, acc = 16, 2
    else:
        bs, acc = 10, 3   # Safe for T4 15GB / P100 16GB at 512x1024!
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
    ap.add_argument("--img_h", type=int, default=512)
    ap.add_argument("--img_w", type=int, default=1024)
    ap.add_argument("--num_workers", type=int, default=2)
    args = ap.parse_args()

    t0 = time.time()
    torch.manual_seed(20261212)
    np.random.seed(20261212)
    torch.backends.cudnn.benchmark = True
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    os.makedirs(args.out_dir, exist_ok=True)
    bs, grad_accum = auto_vram_schedule()

    ptb_dir, plus_dir = ensure_datasets(args.data_dir)
    f12 = pd.read_csv(os.path.join(plus_dir, "12sl_features.csv"))
    funi = pd.read_csv(os.path.join(plus_dir, "unig_features.csv"))
    qt_tbl = extract_qt_table(f12).combine_first(extract_qt_table(funi))

    db = pd.read_csv(os.path.join(ptb_dir, "ptbxl_database.csv"))
    tr_items, va_items, te_items = [], [], []
    seen9, seen10 = set(), set()
    eid_lookup: Dict[int, Dict[str, Any]] = {}

    for _, r in db.iterrows():
        eid = int(r["ecg_id"])
        if eid not in qt_tbl.index:
            continue
        g = qt_tbl.loc[eid]
        if not (np.isfinite(g["qt"]) and np.isfinite(g["hr"]) and np.isfinite(g["qtc_frid"])):
            continue
        pid, fold = int(r["patient_id"]), int(r["strat_fold"])
        scp = ast.literal_eval(r["scp_codes"])
        qrs_val = float(g["qrs"]) if np.isfinite(g["qrs"]) else 92.0
        qtc_f, qtc_b = float(g["qtc_frid"]), float(g["qtc_baz"])
        is_narrow = qrs_val < 120.0
        y_lqt480 = 1.0 if ((float(scp.get("LNGQT", 0.0)) >= 50.0) or (is_narrow and qtc_f >= 480.0)) else 0.0
        y_lqt500 = 1.0 if ((float(scp.get("LNGQT", 0.0)) >= 80.0 and qtc_f >= 480.0) or (is_narrow and qtc_f >= 500.0)) else 0.0
        is_hard_neg = bool(y_lqt480 == 0.0 and any(k in scp for k in ("NORM", "AMI", "IMI", "INJAS", "INJIN", "LVH", "LAFB", "CLBBB", "CRBBB")))
        reg = np.array([float(g["qt"]), qtc_b, qtc_f, float(g["hr"]), qrs_val], dtype=np.float32)
        cls = np.array([y_lqt480, y_lqt500], dtype=np.float32)
        item = {"kind": "wfdb", "path": os.path.join(ptb_dir, r["filename_lr"]), "reg": reg, "cls": cls, "is_hard_neg": is_hard_neg}
        eid_lookup[eid] = {"fold": fold, "reg": reg, "cls": cls, "is_hard_neg": is_hard_neg}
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

    print(f"[v4 QT Specialist] Train={len(tr_items)} | Fold9={len(va_items)} | Fold10={len(te_items)}")

    class QtDataset(Dataset):
        def __init__(self, items, augment: bool):
            self.items = items
            self.augment = augment

        def __len__(self):
            return len(self.items)

        def __getitem__(self, idx):
            it = self.items[idx]
            rng = np.random.default_rng(None if self.augment else (idx + 999))
            if it["kind"] == "photo":
                bgr = cv2.imread(it["path"])
                if bgr is None:
                    bgr = np.full((args.img_h, args.img_w, 3), 245, dtype=np.uint8)
            else:
                sig, _ = wfdb.rdsamp(it["path"])
                bgr = render_qt_hires(np.nan_to_num(sig.astype(np.float32), 0.0), rng, args.img_h, args.img_w, self.augment)
            x = normalize_clean_ink(bgr, args.img_h, args.img_w)
            return torch.from_numpy(x), torch.from_numpy((it["reg"] - REG_MEAN) / REG_STD), torch.from_numpy(it["cls"].copy())

    weights = []
    for it in tr_items:
        w = 5.0 if it["cls"][1] > 0 else (3.5 if it["cls"][0] > 0 else (1.5 if it["is_hard_neg"] else 1.0))
        if it["kind"] == "photo":
            w *= 2.5
        weights.append(w)

    tr_loader = DataLoader(QtDataset(tr_items, True), batch_size=bs, sampler=WeightedRandomSampler(weights, len(tr_items), replacement=True), num_workers=args.num_workers, pin_memory=True)
    va_loader = DataLoader(QtDataset(va_items, False), batch_size=bs, shuffle=False, num_workers=args.num_workers, pin_memory=True)
    te_loader = DataLoader(QtDataset(te_items, False), batch_size=bs, shuffle=False, num_workers=args.num_workers, pin_memory=True)

    model = CodeBlueV4QtNet(args.backbone).to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=2e-2)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=args.epochs, eta_min=1e-6)
    scaler = torch.amp.GradScaler("cuda", enabled=(device.type == "cuda"))

    last_ckpt = os.path.join(args.out_dir, "last_qt.pt")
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

    for ep in range(start_ep, args.epochs + 1):
        model.train()
        tr_loss = 0.0
        opt.zero_grad(set_to_none=True)
        for step, (x, reg_t, cls_t) in enumerate(tr_loader, 1):
            x, reg_t, cls_t = x.to(device), reg_t.to(device), cls_t.to(device)
            with torch.amp.autocast("cuda", enabled=(device.type == "cuda")):
                reg_p, logvar, cls_lg = model(x)
                inv_var = torch.exp(-logvar.squeeze(-1))
                l_qtcf_nll = 0.5 * (inv_var * ((reg_p[:, 2] - reg_t[:, 2]) ** 2) + logvar.squeeze(-1)).mean()
                l_reg = F.smooth_l1_loss(reg_p, reg_t, beta=0.3)
                p = torch.sigmoid(cls_lg)
                bce = F.binary_cross_entropy_with_logits(cls_lg, cls_t, reduction="none")
                pt = cls_t * p + (1.0 - cls_t) * (1.0 - p)
                l_cls = ((cls_t * 0.75 + (1.0 - cls_t) * 0.25) * ((1.0 - pt) ** 2.0) * bce).mean()
                loss = (l_reg + 0.5 * l_qtcf_nll + 1.2 * l_cls) / grad_accum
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
        vp, vt, vcl, vct = [], [], [], []
        with torch.no_grad():
            for x, reg_t, cls_t in va_loader:
                with torch.amp.autocast("cuda", enabled=(device.type == "cuda")):
                    reg_p, _, cls_lg = model(x.to(device))
                vp.append(reg_p.cpu().numpy() * REG_STD + REG_MEAN)
                vt.append(reg_t.numpy() * REG_STD + REG_MEAN)
                vcl.append(cls_lg.cpu().numpy())
                vct.append(cls_t.numpy())
        vp_a, vt_a = np.concatenate(vp), np.concatenate(vt)
        vcl_a, vct_a = np.concatenate(vcl), np.concatenate(vct)
        qtcf_mae = float(np.mean(np.abs(vp_a[:, 2] - vt_a[:, 2])))
        p480 = 1.0 / (1.0 + np.exp(-np.clip(vcl_a[:, 0], -20, 20)))
        auc480 = float(roc_auc_score(vct_a[:, 0], p480)) if vct_a[:, 0].sum() >= 5 else 0.0
        score = auc480 - 0.015 * qtcf_mae
        print(f"Epoch {ep:02d}/{args.epochs} | loss={tr_loss/len(tr_loader):.4f} | Fold9 QTcF MAE={qtcf_mae:.1f}ms | LQT480 AUC={auc480:.4f}")
        if score > best_score:
            best_score = score
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}
        torch.save({"epoch": ep, "model": model.state_dict(), "opt": opt.state_dict(), "sched": sched.state_dict(), "best_score": best_score, "best_state": best_state}, last_ckpt)

    model.load_state_dict(best_state)
    model.eval()

    def eval_loader(loader):
        regs, lgs, yregs, ycls = [], [], [], []
        with torch.no_grad():
            for x, reg_t, cls_t in loader:
                with torch.amp.autocast("cuda", enabled=(device.type == "cuda")):
                    reg_p, _, cls_lg = model(x.to(device))
                regs.append(reg_p.cpu().numpy() * REG_STD + REG_MEAN)
                lgs.append(cls_lg.cpu().numpy())
                yregs.append(reg_t.numpy() * REG_STD + REG_MEAN)
                ycls.append(cls_t.numpy())
        return np.concatenate(regs), np.concatenate(lgs), np.concatenate(yregs), np.concatenate(ycls)

    va_r, va_lg, va_yr, va_yc = eval_loader(va_loader)
    te_r, te_lg, te_yr, te_yc = eval_loader(te_loader)

    platt, thresholds = {}, {}
    te_cal = np.zeros_like(te_lg)
    for i, name in enumerate(["LQT_480", "LQT_500"]):
        lr_c = LogisticRegression(C=10.0)
        lr_c.fit(va_lg[:, [i]], va_yc[:, i])
        a, b = float(lr_c.coef_[0][0]), float(lr_c.intercept_[0])
        platt[name] = {"a": round(a, 5), "b": round(b, 5)}
        va_p = 1.0 / (1.0 + np.exp(-np.clip(a * va_lg[:, i] + b, -20, 20)))
        te_cal[:, i] = 1.0 / (1.0 + np.exp(-np.clip(a * te_lg[:, i] + b, -20, 20)))
        neg, pos = va_yc[:, i] == 0, va_yc[:, i] == 1
        best_thr, best_sens = 0.70, -1.0
        for thr in np.linspace(0.20, 0.95, 76):
            if float((va_p[neg] >= thr).mean()) > 0.01:
                continue
            sens = float((va_p[pos] >= thr).mean()) if pos.any() else 0.0
            if sens > best_sens:
                best_sens, best_thr = sens, float(thr)
        thresholds[name] = round(best_thr, 3)

    report = {
        "model": "codeblue_v4_qt_specialist",
        "backbone": args.backbone,
        "img_h": args.img_h,
        "img_w": args.img_w,
        "reg_names": ["qt_ms", "qtc_bazett_ms", "qtc_fridericia_ms", "hr_bpm", "qrs_ms"],
        "reg_mean": REG_MEAN.tolist(),
        "reg_std": REG_STD.tolist(),
        "platt": platt,
        "thresholds": thresholds,
        "max_reliable_sigma_ms": 22.0,
        "fold10_qtcf_mae_ms": round(float(np.mean(np.abs(te_r[:, 2] - te_yr[:, 2]))), 2),
        "fold10_lqt480_auc": round(float(roc_auc_score(te_yc[:, 0], te_cal[:, 0])), 4),
        "fold10_lqt480_fpr": round(float((te_cal[te_yc[:, 0] == 0, 0] >= thresholds["LQT_480"]).mean()), 4),
        "fold10_lqt480_sens": round(float((te_cal[te_yc[:, 0] == 1, 0] >= thresholds["LQT_480"]).mean()), 4),
    }

    onnx_path = os.path.join(args.out_dir, "codeblue_v4_qt_specialist_fp32.onnx")
    rep_path = os.path.join(args.out_dir, "v4_qt_specialist_report.json")
    model_cpu = CodeBlueV4QtNet(args.backbone).cpu().eval()
    model_cpu.load_state_dict(best_state)
    torch.onnx.export(model_cpu, torch.randn(1, 3, args.img_h, args.img_w), onnx_path, input_names=["image"], output_names=["reg_norm", "logvar_qtcf", "lqt_logits"], opset_version=17, dynamic_axes={"image": {0: "batch"}})
    with open(rep_path, "w") as f:
        json.dump(report, f, indent=2)
    print(f"DONE in {(time.time()-t0)/60:.1f} min -> {onnx_path}")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
