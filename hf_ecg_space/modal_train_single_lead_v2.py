"""
Code Blue ECG — Single-Lead Educational Deep Classifier (v2, 15 Classes, 256x768)

Upgrades over v1 (0.9118 Fold-10 Macro AUROC):
  1. Exact Aspect-Preserving Letterbox Parity: short/square strips (2.5s-5s) are padded
     left/right with clean white to 256x768 instead of stretching 3x horizontally (eliminates
     narrow-QRS -> fake LBBB distortion on short textbook strips!).
  2. Adds 15th class: VT_VF_TORSADES (Monomorphic VT, Torsades de Pointes, VF).
  3. Physiological synthetic rhythm augmentation (Folds 1-8 ONLY, zero leakage into F9/F10):
     Mobitz I (Wenckebach), Mobitz II (3:2, 4:3, 2:1), Complete 3rd-Degree AV Block,
     and Monomorphic VT / Torsades / VF at 2.5s, 5s, and 10s strip lengths.
  4. STRICT ZERO-LEAKAGE: Train = PTB-XL Folds 1-8 (+ synth) | Platt = Fold-9 | Eval = Fold-10.

Saves permanently to: /vol/outputs/ecg_single_lead_v2_256x768.pt (does NOT touch 12-lead models).

Run in Colab:
  !modal run --detach "/content/drive/Othercomputers/My Laptop/codeblue-sounds/hf_ecg_space/modal_train_single_lead_v2.py"
"""
import ast
import json
import math
import os
import time
from typing import Any, Dict, List, Tuple

import modal

app = modal.App("codeblue-train-single-lead-v2")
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


@app.function(
    image=image,
    gpu="A100",
    cpu=8.0,
    memory=32768,
    timeout=3600,
    volumes={"/vol": vol},
)
def train_single_lead_v2():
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
    OUT_DIR = "/vol/outputs"
    OUT_PATH = os.path.join(OUT_DIR, "ecg_single_lead_v2_256x768.pt")
    ARCH = "tf_efficientnetv2_s.in21k_ft_in1k"
    IMG_H, IMG_W = 256, 768

    CLASSES = [
        "NORMAL_SINUS_RHYTHM",
        "SINUS_TACHYCARDIA",
        "SINUS_BRADYCARDIA",
        "ATRIAL_FIBRILLATION",
        "ATRIAL_FLUTTER",
        "SVT_TACHYCARDIA",
        "FIRST_DEGREE_AV_BLOCK",
        "HIGH_GRADE_AV_BLOCK",
        "RBBB",
        "LBBB",
        "LVH_RVH",
        "STEMI_ST_ELEVATION",
        "ISCHEMIA_ST_T_CHANGES",
        "WPW_OR_PVC_ECTOPY",
        "VT_VF_TORSADES",
    ]
    c2i = {c: i for i, c in enumerate(CLASSES)}

    SCP_MAP = {
        "NORM": "NORMAL_SINUS_RHYTHM",
        "STACH": "SINUS_TACHYCARDIA",
        "SBRAD": "SINUS_BRADYCARDIA",
        "AFIB": "ATRIAL_FIBRILLATION",
        "AFLT": "ATRIAL_FLUTTER",
        "SVTAC": "SVT_TACHYCARDIA", "PSVT": "SVT_TACHYCARDIA",
        "1AVB": "FIRST_DEGREE_AV_BLOCK",
        "2AVB": "HIGH_GRADE_AV_BLOCK", "3AVB": "HIGH_GRADE_AV_BLOCK",
        "CRBBB": "RBBB", "IRBBB": "RBBB",
        "CLBBB": "LBBB", "ILBBB": "LBBB",
        "LVH": "LVH_RVH", "RVH": "LVH_RVH",
        "AMI": "STEMI_ST_ELEVATION", "ASMI": "STEMI_ST_ELEVATION", "ALMI": "STEMI_ST_ELEVATION",
        "IMI": "STEMI_ST_ELEVATION", "IPMI": "STEMI_ST_ELEVATION", "LMI": "STEMI_ST_ELEVATION",
        "INJAS": "STEMI_ST_ELEVATION", "INJIN": "STEMI_ST_ELEVATION", "INJAL": "STEMI_ST_ELEVATION",
        "ISC_": "ISCHEMIA_ST_T_CHANGES", "ISCAL": "ISCHEMIA_ST_T_CHANGES", "ISCAN": "ISCHEMIA_ST_T_CHANGES",
        "ISCAS": "ISCHEMIA_ST_T_CHANGES", "ISCIN": "ISCHEMIA_ST_T_CHANGES", "NST_": "ISCHEMIA_ST_T_CHANGES",
        "STD_": "ISCHEMIA_ST_T_CHANGES", "STTC": "ISCHEMIA_ST_T_CHANGES", "LNGQT": "ISCHEMIA_ST_T_CHANGES",
        "WPW": "WPW_OR_PVC_ECTOPY", "PVC": "WPW_OR_PVC_ECTOPY",
    }

    IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)

    def aspect_pad_bgr(img_bgr: np.ndarray) -> np.ndarray:
        """Preserve horizontal 25mm/s scale on short/square strips instead of 3x stretching."""
        h, w = img_bgr.shape[:2]
        aspect = float(w) / float(max(1, h))
        if aspect < 2.2:
            # Cap horizontal stretch at <= 1.2x, scale height to IMG_H, pad left/right white
            new_w = min(IMG_W, max(160, int(round(IMG_H * aspect * 1.05))))
            rs = cv2.resize(img_bgr, (new_w, IMG_H), interpolation=cv2.INTER_AREA)
            canvas = np.full((IMG_H, IMG_W, 3), 255, dtype=np.uint8)
            x0 = (IMG_W - new_w) // 2
            canvas[:, x0:x0 + new_w] = rs
            return canvas
        return cv2.resize(img_bgr, (IMG_W, IMG_H), interpolation=cv2.INTER_AREA)

    def normalize_strip(img_bgr: np.ndarray) -> np.ndarray:
        img_bgr = aspect_pad_bgr(img_bgr)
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

    GRID_THEMES = [
        ((246, 232, 248), (205, 162, 218), (234, 210, 240)),
        ((242, 224, 245), (188, 138, 205), (225, 195, 234)),
        ((236, 244, 252), (185, 206, 236), (218, 230, 246)),
        ((238, 248, 240), (182, 220, 192), (218, 238, 224)),
        ((244, 244, 244), (198, 198, 198), (226, 226, 226)),
        ((250, 250, 250), (242, 242, 242), (248, 248, 248)),
    ]

    def render_1d_to_bgr(sig: np.ndarray, dur_sec: float, rng: np.random.Generator, augment: bool) -> np.ndarray:
        """Render 1D ECG signal at natural 25mm/s paper aspect (short strips stay short/square!)."""
        # At 10s -> width 768 (76.8 px/sec); at 3s -> width ~230-260 (near-square!)
        nat_w = int(np.clip(round(dur_sec * 76.8), 210, IMG_W))
        bg_c, maj_c, min_c = GRID_THEMES[int(rng.integers(0, len(GRID_THEMES)))] if augment else GRID_THEMES[0]
        img = np.full((IMG_H, nat_w, 3), bg_c, dtype=np.uint8)
        sm = 6 if not augment else int(rng.choice([5, 6, 7]))
        for gx in range(0, nat_w, sm):
            cv2.line(img, (gx, 0), (gx, IMG_H), maj_c if (gx // sm) % 5 == 0 else min_c, 1)
        for gy in range(0, IMG_H, sm):
            cv2.line(img, (0, gy), (nat_w, gy), maj_c if (gy // sm) % 5 == 0 else min_c, 1)

        s = sig.astype(np.float32)
        s = s - float(np.median(s))
        scale = float(rng.uniform(48.0, 82.0)) if augment else 62.0
        base_y = IMG_H * (float(rng.uniform(0.46, 0.58)) if augment else 0.52)
        xs = np.linspace(8, nat_w - 8, len(s)).astype(np.int32)
        ys = np.clip(base_y - s * scale, 10, IMG_H - 10).astype(np.int32)
        pts = np.stack([xs, ys], axis=1).reshape(-1, 1, 2)
        ink_col = (18, 18, 22) if not augment else (int(rng.integers(10, 45)), int(rng.integers(10, 45)), int(rng.integers(10, 50)))
        thick = 2 if (not augment or rng.random() < 0.72) else 1
        cv2.polylines(img, [pts], False, ink_col, thick, cv2.LINE_AA)
        if augment and rng.random() < 0.25:
            lbl = str(rng.choice(["II", "Lead II", "V1", "V2", "25 mm/s"]))
            cv2.putText(img, lbl, (12, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (40, 40, 45), 1, cv2.LINE_AA)
        if augment and rng.random() < 0.30:
            img = cv2.GaussianBlur(img, (3, 3), 0)
        return img

    def gauss(t: np.ndarray, mu: float, sd: float, amp: float) -> np.ndarray:
        return amp * np.exp(-0.5 * ((t - mu) / max(1e-4, sd)) ** 2)

    def synth_high_grade_avb(dur_sec: float, rng: np.random.Generator) -> np.ndarray:
        """Synthesize realistic Mobitz I, Mobitz II (3:2 / 4:3 / 2:1), or 3rd-Degree Complete HB."""
        fs = 100
        n = int(round(dur_sec * fs))
        t = np.arange(n, dtype=np.float32) / fs
        sig = np.zeros(n, dtype=np.float32)
        kind = str(rng.choice(["mobitz1", "mobitz2", "mobitz2", "complete"]))
        p_amp = float(rng.uniform(0.14, 0.24))
        r_amp = float(rng.uniform(0.95, 1.55))
        t_amp = float(rng.uniform(0.22, 0.42))
        s_amp = float(rng.uniform(-0.35, -0.10))

        def add_p(tc: float):
            nonlocal sig
            sig += gauss(t, tc, 0.028, p_amp)

        def add_qrst(tc: float, wide: bool = False):
            nonlocal sig
            if wide:
                sig += gauss(t, tc, 0.042, r_amp * 0.9) + gauss(t, tc + 0.055, 0.038, -r_amp * 0.65)
                sig += gauss(t, tc + 0.24, 0.065, -t_amp * 0.85)
            else:
                sig += gauss(t, tc - 0.025, 0.009, -0.10) + gauss(t, tc, 0.014, r_amp) + gauss(t, tc + 0.028, 0.012, s_amp)
                sig += gauss(t, tc + 0.22, 0.048, t_amp)

        if kind == "mobitz1":
            pp = float(rng.uniform(0.68, 0.92))
            cyc = int(rng.choice([3, 4]))
            t0 = float(rng.uniform(0.15, 0.35))
            idx = 0
            while t0 < dur_sec - 0.15:
                add_p(t0)
                step = idx % cyc
                if step < cyc - 1:
                    pr = 0.16 + step * float(rng.uniform(0.055, 0.085))
                    add_qrst(t0 + pr, wide=False)
                t0 += pp
                idx += 1
        elif kind == "mobitz2":
            pp = float(rng.uniform(0.68, 0.95))
            cyc = int(rng.choice([2, 3, 4]))
            pr = float(rng.uniform(0.15, 0.21))
            t0 = float(rng.uniform(0.15, 0.32))
            idx = 0
            while t0 < dur_sec - 0.15:
                add_p(t0)
                if (idx % cyc) != (cyc - 1):
                    add_qrst(t0 + pr, wide=bool(rng.random() < 0.25))
                t0 += pp
                idx += 1
        else:  # 3rd-degree complete AV block (AV dissociation)
            pp = float(rng.uniform(0.62, 0.88))
            rr = float(rng.uniform(1.35, 1.95))
            tp = float(rng.uniform(0.12, 0.40))
            while tp < dur_sec - 0.10:
                add_p(tp)
                tp += pp
            tq = float(rng.uniform(0.20, 0.70))
            wide = bool(rng.random() < 0.65)
            while tq < dur_sec - 0.15:
                add_qrst(tq, wide=wide)
                tq += rr
        sig += rng.normal(0.0, 0.012, size=n).astype(np.float32)
        return sig

    def synth_vt_vf_tdp(dur_sec: float, rng: np.random.Generator) -> np.ndarray:
        """Synthesize Monomorphic VT, Torsades de Pointes, or Ventricular Fibrillation."""
        fs = 100
        n = int(round(dur_sec * fs))
        t = np.arange(n, dtype=np.float32) / fs
        kind = str(rng.choice(["vt", "vt", "tdp", "vf"]))
        if kind == "vt":
            freq = float(rng.uniform(2.5, 3.8))  # 150-228 bpm
            ph = float(rng.uniform(0, 6.28))
            sig = 1.15 * np.sin(2 * np.pi * freq * t + ph) + 0.35 * np.sin(4 * np.pi * freq * t + ph + 0.6)
        elif kind == "tdp":
            freq = float(rng.uniform(3.2, 4.6))
            env = 0.35 + 0.85 * np.abs(np.sin(2 * np.pi * float(rng.uniform(0.28, 0.55)) * t + float(rng.uniform(0, 3.14))))
            sig = env * np.sin(2 * np.pi * freq * t)
        else:
            sig = np.zeros(n, dtype=np.float32)
            for _ in range(5):
                f = float(rng.uniform(3.0, 7.5))
                sig += float(rng.uniform(0.22, 0.45)) * np.sin(2 * np.pi * f * t + float(rng.uniform(0, 6.28)))
        sig += rng.normal(0.0, 0.025, size=n).astype(np.float32)
        return sig.astype(np.float32)

    def pick_informative_lead(y: np.ndarray, rng: np.random.Generator) -> int:
        if y[c2i["RBBB"]] > 0 or y[c2i["LBBB"]] > 0:
            return int(rng.choice([6, 7, 11, 0]))
        if y[c2i["LVH_RVH"]] > 0:
            return int(rng.choice([6, 7, 10, 11]))
        if y[c2i["STEMI_ST_ELEVATION"]] > 0 or y[c2i["ISCHEMIA_ST_T_CHANGES"]] > 0:
            return int(rng.choice([1, 2, 5, 7, 8, 9, 10, 11]))
        if y[c2i["ATRIAL_FLUTTER"]] > 0:
            return int(rng.choice([1, 2, 5, 6]))
        return int(rng.choice([1, 1, 1, 6, 7, 10]))

    RHYTHM_SCPS = {"STACH", "SBRAD", "AFIB", "AFLT", "SVTAC", "PSVT", "PVC", "1AVB", "2AVB", "3AVB"}
    df = pd.read_csv(os.path.join(PTB_DIR, "ptbxl_database.csv"))
    tr_rows, f9_rows, f10_rows = [], [], []
    seen9, seen10 = set(), set()
    for _, row in df.iterrows():
        fold = int(row["strat_fold"])
        pid = int(row["patient_id"])
        y = np.zeros(len(CLASSES), dtype=np.float32)
        for k, v in ast.literal_eval(row["scp_codes"]).items():
            if k in SCP_MAP and (k in RHYTHM_SCPS or float(v) >= 50.0):
                y[c2i[SCP_MAP[k]]] = 1.0
        if y.sum() == 0:
            continue
        item = (os.path.join(PTB_DIR, str(row["filename_lr"])), y)
        if fold <= 8:
            tr_rows.append(item)
        elif fold == 9 and pid not in seen9:
            seen9.add(pid)
            f9_rows.append(item)
        elif fold == 10 and pid not in seen10:
            seen10.add(pid)
            f10_rows.append(item)

    # Balance rare rhythm/AVB classes in Folds 1-8 + subsample per epoch (~10k like fast v1!)
    rare_classes = ["SINUS_TACHYCARDIA", "SINUS_BRADYCARDIA", "ATRIAL_FLUTTER", "SVT_TACHYCARDIA", "FIRST_DEGREE_AV_BLOCK", "HIGH_GRADE_AV_BLOCK", "WPW_OR_PVC_ECTOPY"]
    boost_rows = []
    for cname in rare_classes:
        ci = c2i[cname]
        matched = [r for r in tr_rows if r[1][ci] > 0]
        if matched:
            rep = max(1, min(8, int(round(500 / len(matched)))))
            boost_rows.extend(matched * rep)
    rng_sub = np.random.default_rng(42)
    base_sub = [tr_rows[i] for i in rng_sub.choice(len(tr_rows), size=min(6000, len(tr_rows)), replace=False)]
    epoch_rows = base_sub + boost_rows
    print(f"[Single-Lead v2] Classes={len(CLASSES)} | Tr={len(tr_rows)} (epoch={len(epoch_rows)+1400}) | F9={len(f9_rows)} | F10={len(f10_rows)}", flush=True)

    class SingleLeadV2Dataset(Dataset):
        def __init__(self, items, train: bool, synth_avb: int = 0, synth_vt: int = 0):
            self.items = items
            self.train = train
            self.synth_avb = synth_avb
            self.synth_vt = synth_vt
            self.total = len(items) + synth_avb + synth_vt

        def __len__(self):
            return self.total

        def __getitem__(self, idx):
            rng = np.random.default_rng() if self.train else np.random.default_rng(10000 + idx)
            if idx < len(self.items):
                path, y = self.items[idx]
                try:
                    sig12, _ = wfdb.rdsamp(path)
                    sig12 = sig12.astype(np.float32)
                except Exception:
                    sig12 = np.zeros((1000, 12), dtype=np.float32)
                lead = pick_informative_lead(y, rng) if self.train else 1
                sig1 = sig12[:, lead]
                if self.train:
                    dur = float(rng.choice([2.8, 3.5, 5.0, 7.0, 10.0, 10.0]))
                    n_s = min(len(sig1), int(round(dur * 100)))
                    s0 = int(rng.integers(0, max(1, len(sig1) - n_s + 1)))
                    seg = sig1[s0:s0 + n_s]
                else:
                    dur = 10.0
                    seg = sig1
                img = render_1d_to_bgr(seg, dur, rng, augment=self.train)
                return torch.from_numpy(normalize_strip(img)), torch.from_numpy(y.copy())
            elif idx < len(self.items) + self.synth_avb:
                dur = float(rng.choice([2.8, 3.5, 5.0, 7.5, 10.0]))
                seg = synth_high_grade_avb(dur, rng)
                y = np.zeros(len(CLASSES), dtype=np.float32)
                y[c2i["HIGH_GRADE_AV_BLOCK"]] = 1.0
                img = render_1d_to_bgr(seg, dur, rng, augment=True)
                return torch.from_numpy(normalize_strip(img)), torch.from_numpy(y)
            else:
                dur = float(rng.choice([2.8, 3.5, 5.0, 7.5, 10.0]))
                seg = synth_vt_vf_tdp(dur, rng)
                y = np.zeros(len(CLASSES), dtype=np.float32)
                y[c2i["VT_VF_TORSADES"]] = 1.0
                img = render_1d_to_bgr(seg, dur, rng, augment=True)
                return torch.from_numpy(normalize_strip(img)), torch.from_numpy(y)

    tr_ds = SingleLeadV2Dataset(epoch_rows, train=True, synth_avb=700, synth_vt=700)
    f9_ds = SingleLeadV2Dataset(f9_rows, train=False)
    f10_ds = SingleLeadV2Dataset(f10_rows, train=False)

    tr_dl = DataLoader(tr_ds, batch_size=48, shuffle=True, num_workers=8, pin_memory=True, drop_last=True)
    f9_dl = DataLoader(f9_ds, batch_size=64, shuffle=False, num_workers=6, pin_memory=True)
    f10_dl = DataLoader(f10_ds, batch_size=64, shuffle=False, num_workers=6, pin_memory=True)

    y_all = np.stack([y for _, y in epoch_rows], axis=0)
    pos_counts = y_all.sum(axis=0)
    pos_counts[c2i["HIGH_GRADE_AV_BLOCK"]] += 700.0
    pos_counts[c2i["VT_VF_TORSADES"]] += 700.0
    neg_counts = (len(epoch_rows) + 1400.0) - pos_counts
    pos_w = torch.tensor(np.clip(neg_counts / np.maximum(pos_counts, 1.0), 1.0, 12.0), dtype=torch.float32, device=device)

    model = timm.create_model(ARCH, pretrained=True, num_classes=len(CLASSES), drop_rate=0.25).to(device)
    criterion = nn.BCEWithLogitsLoss(pos_weight=pos_w)
    optimizer = torch.optim.AdamW(model.parameters(), lr=3e-4, weight_decay=1e-4)
    epochs = 10
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs, eta_min=1e-6)
    scaler = torch.amp.GradScaler("cuda")

    def eval_loader(dl):
        model.eval()
        lg_list, y_list = [], []
        with torch.no_grad():
            for xb, yb in dl:
                xb = xb.to(device, non_blocking=True)
                with torch.amp.autocast("cuda"):
                    lg = model(xb)
                lg_list.append(lg.float().cpu().numpy())
                y_list.append(yb.numpy())
        lg_all = np.concatenate(lg_list, axis=0)
        y_true = np.concatenate(y_list, axis=0)
        aucs = {}
        for ci, cn in enumerate(CLASSES):
            if y_true[:, ci].sum() >= 2 and (1 - y_true[:, ci]).sum() >= 2:
                aucs[cn] = round(float(roc_auc_score(y_true[:, ci], lg_all[:, ci])), 4)
        macro = round(float(np.mean(list(aucs.values()))), 4)
        return lg_all, y_true, aucs, macro

    best_auc, best_state = -1.0, None
    for ep in range(1, epochs + 1):
        t0 = time.time()
        model.train()
        tot_loss, nb = 0.0, 0
        for xb, yb in tr_dl:
            xb, yb = xb.to(device, non_blocking=True), yb.to(device, non_blocking=True)
            optimizer.zero_grad(set_to_none=True)
            with torch.amp.autocast("cuda"):
                loss = criterion(model(xb), yb)
            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()
            tot_loss += float(loss.item())
            nb += 1
        scheduler.step()
        _, _, _, f9_macro = eval_loader(f9_dl)
        print(f"Ep {ep}/{epochs} ({time.time()-t0:.0f}s) | loss={tot_loss/max(1,nb):.4f} | F9 Macro AUROC={f9_macro}", flush=True)
        if f9_macro > best_auc:
            best_auc = f9_macro
            best_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}

    model.load_state_dict(best_state)
    f9_lg, f9_y, _, _ = eval_loader(f9_dl)
    # Per-class Platt calibration on Fold-9 (default identity for synthetic-only VT_VF_TORSADES)
    platt_a = np.ones(len(CLASSES), dtype=np.float32)
    platt_b = np.zeros(len(CLASSES), dtype=np.float32)
    thresholds = {}
    for ci, cn in enumerate(CLASSES):
        if f9_y[:, ci].sum() >= 3:
            lr = LogisticRegression(C=1.0, max_iter=300)
            lr.fit(f9_lg[:, ci:ci + 1], f9_y[:, ci].astype(int))
            platt_a[ci] = float(lr.coef_[0, 0])
            platt_b[ci] = float(lr.intercept_[0])
            probs = 1.0 / (1.0 + np.exp(-np.clip(platt_a[ci] * f9_lg[:, ci] + platt_b[ci], -30, 30)))
            best_t, best_f = 0.35, -1.0
            for th in np.linspace(0.20, 0.70, 26):
                f = float(fbeta_score(f9_y[:, ci].astype(int), (probs >= th).astype(int), beta=1.5, zero_division=0))
                if f > best_f:
                    best_f, best_t = f, float(th)
            thresholds[cn] = round(best_t, 3)
        else:
            thresholds[cn] = 0.50

    _, _, f10_aucs, f10_macro = eval_loader(f10_dl)
    print(f"\n=== SINGLE-LEAD v2 HELD-OUT FOLD-10 (N={len(f10_rows)}) ===")
    print(f"Macro AUROC = {f10_macro}")
    print(json.dumps(f10_aucs, indent=2))

    # Sanity check on 100 fresh held-out short (2.8s-3.5s) synthetic Mobitz II & VT strips
    rng_t = np.random.default_rng(9999)
    avb_hits, vt_hits = 0, 0
    model.eval()
    with torch.no_grad():
        for _ in range(50):
            img = render_1d_to_bgr(synth_high_grade_avb(float(rng_t.choice([2.8, 3.5])), rng_t), 3.0, rng_t, True)
            xb = torch.from_numpy(normalize_strip(img)).unsqueeze(0).to(device)
            p = 1.0 / (1.0 + np.exp(-np.clip(platt_a * model(xb).cpu().numpy()[0] + platt_b, -30, 30)))
            if int(np.argmax(p)) == c2i["HIGH_GRADE_AV_BLOCK"]:
                avb_hits += 1
        for _ in range(50):
            img = render_1d_to_bgr(synth_vt_vf_tdp(float(rng_t.choice([2.8, 3.5])), rng_t), 3.0, rng_t, True)
            xb = torch.from_numpy(normalize_strip(img)).unsqueeze(0).to(device)
            p = 1.0 / (1.0 + np.exp(-np.clip(platt_a * model(xb).cpu().numpy()[0] + platt_b, -30, 30)))
            if int(np.argmax(p)) == c2i["VT_VF_TORSADES"]:
                vt_hits += 1
    print(f"Short-Strip (2.8s-3.5s) Sanity Check: Mobitz/AVB Top-1={avb_hits}/50 | VT/TdP/VF Top-1={vt_hits}/50")

    os.makedirs(OUT_DIR, exist_ok=True)
    torch.save({
        "arch": ARCH,
        "classes": CLASSES,
        "img_h": IMG_H,
        "img_w": IMG_W,
        "aspect_pad": True,
        "model_state": best_state,
        "platt_a": platt_a.tolist(),
        "platt_b": platt_b.tolist(),
        "thresholds": thresholds,
        "fold10_macro_auroc": f10_macro,
        "fold10_per_class_auroc": f10_aucs,
    }, OUT_PATH)
    vol.commit()
    print(f"Saved Single-Lead v2 permanently to {OUT_PATH}")


@app.local_entrypoint()
def main():
    train_single_lead_v2.remote()
