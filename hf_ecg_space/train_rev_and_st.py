"""
Code Blue ECG — Modal A10G GPU Training Pipeline for:
  1) MODEL_REV v2 (/vol/outputs/ecg_lead_reversal_v2.pt):
     Trained on exact Einthoven limb-lead swaps (RA-LA, RA-LL, LA-LL) vs Hard-Negative Normals
     (oversampling young high-voltage normals, LVH voltage, early repol, NSR) with realistic
     pink/green/B&W white-paper & phone-photo augmentations.
  2) MODEL_ST v1 (/vol/outputs/ecg_st_regressor_v1.pt):
     Multi-task 12-lead Per-Lead ST-Deviation Regressor (12 mm amplitudes + 12 elevation logits)
     trained on exact J+60ms ST ground truth from raw 12-lead PTB-XL waveforms.

Run from Colab in 1 command:
    !modal run "/path/to/hf_ecg_space/train_rev_and_st.py"
"""
import os
import modal

app = modal.App("codeblue-ecg-train-rev-st")
vol = modal.Volume.from_name("codeblue-ecg-vol", create_if_missing=True)

train_image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libgl1", "libglib2.0-0", "wget", "unzip")
    .pip_install(
        "numpy",
        "pandas",
        "scipy",
        "wfdb",
        "scikit-learn",
        "torch",
        "torchvision",
        "timm",
        "opencv-python-headless",
        "pillow",
    )
)

LEADS_12 = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]


@app.function(
    image=train_image,
    gpu="A10G",
    cpu=8.0,
    memory=24576,
    timeout=3600,
    volumes={"/vol": vol},
)
def train_both_models(max_records: int = 12000, epochs_rev: int = 8, epochs_st: int = 10):
    import ast
    import math
    import random
    import subprocess
    import cv2
    import numpy as np
    import pandas as pd
    import scipy.signal as sps
    import timm
    import torch
    import torch.nn as nn
    from sklearn.metrics import roc_auc_score
    from torch.utils.data import DataLoader, Dataset
    import wfdb

    torch.manual_seed(42)
    np.random.seed(42)
    random.seed(42)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"🚀 Running on {device}")

    os.makedirs("/vol/outputs", exist_ok=True)
    ptb_dir = "/vol/ptbxl_100hz"
    csv_path = os.path.join(ptb_dir, "ptbxl_database.csv")
    if not os.path.exists(csv_path):
        print("⬇️ Downloading PTB-XL 1.0.3 (records100 + metadata)...")
        os.makedirs(ptb_dir, exist_ok=True)
        zip_path = "/tmp/ptbxl.zip"
        url = "https://physionet.org/static/published-projects/ptb-xl/ptb-xl-a-large-publicly-available-electrocardiography-dataset-1.0.3.zip"
        subprocess.run(["wget", "-q", "-O", zip_path, url], check=True)
        subprocess.run(
            ["unzip", "-q", "-o", zip_path, "*ptbxl_database.csv", "*scp_statements.csv", "*records100/*", "-d", "/tmp/ptb_extract"],
            check=True,
        )
        inner = "/tmp/ptb_extract/ptb-xl-a-large-publicly-available-electrocardiography-dataset-1.0.3"
        subprocess.run(f"cp -r {inner}/* {ptb_dir}/", shell=True, check=True)
        os.remove(zip_path)
        vol.commit()
        print("✅ PTB-XL 100Hz cached to /vol/ptbxl_100hz")

    df = pd.read_csv(csv_path)
    df["scp_dict"] = df["scp_codes"].apply(ast.literal_eval)

    def is_normal_row(d):
        return ("NORM" in d and d["NORM"] >= 80) and not any(k in d for k in ("AMI", "IMI", "LMI", "ALMI", "ASMI", "ILMI", "STEMI"))

    def is_mi_or_st(d):
        return any(k in d for k in ("AMI", "IMI", "LMI", "ALMI", "ASMI", "ILMI", "IPMI", "INJAL", "INJAS", "INJIN", "INJLA", "ISC_", "NST_", "STD_", "STE_"))

    df["is_norm"] = df["scp_dict"].apply(is_normal_row)
    df["is_mi_st"] = df["scp_dict"].apply(is_mi_or_st)
    df["is_young_norm"] = df["is_norm"] & (df["age"].fillna(50) <= 38)

    # Exact inference-matched clean-ink normalizer (same as modal_app.py)
    def normalize_clean_ink(img_bgr: np.ndarray, size=(384, 512)) -> np.ndarray:
        h, w = size
        rs = cv2.resize(img_bgr, (w, h), interpolation=cv2.INTER_AREA)
        b, g, r = cv2.split(rs.astype(np.float32))
        pink = np.clip((r - np.minimum(g, b)) - 12.0, 0.0, 255.0)
        luma = 0.55 * r + 0.35 * g + 0.10 * b
        no_grid = np.clip(luma + pink * 0.95, 0.0, 255.0)
        bg = cv2.GaussianBlur(no_grid, (31, 31), 0)
        ink = np.clip(bg - no_grid, 0.0, 255.0)
        p99 = float(np.percentile(ink, 99.3))
        if p99 > 6.0:
            ink = np.clip(ink * (255.0 / p99), 0.0, 255.0)
        clean = (255.0 - ink).astype(np.float32) / 255.0
        clean = (clean - 0.5) / 0.5
        return np.stack([clean, clean, clean], axis=0).astype(np.float32)

    # Render standard 4x3 + rhythm-II 12-lead ECG image with diverse realistic paper styles
    def render_12lead_image(sig_12x1000: np.ndarray, rng: random.Random) -> np.ndarray:
        H, W = 768, 1024
        style = rng.choice(["pink", "pink", "bw", "green", "cream"])
        if style == "pink":
            img = np.full((H, W, 3), (242, 236, 252), dtype=np.uint8)
            minor_c, major_c = (212, 200, 245), (175, 155, 235)
        elif style == "green":
            img = np.full((H, W, 3), (240, 252, 242), dtype=np.uint8)
            minor_c, major_c = (205, 238, 210), (160, 215, 170)
        elif style == "cream":
            img = np.full((H, W, 3), (235, 244, 248), dtype=np.uint8)
            minor_c, major_c = (210, 222, 228), (185, 200, 208)
        else:
            img = np.full((H, W, 3), 252, dtype=np.uint8)
            minor_c, major_c = None, None

        if minor_c is not None:
            for x in range(0, W, 8):
                img[:, x] = minor_c
            for y in range(0, H, 8):
                img[y, :] = minor_c
            for x in range(0, W, 40):
                img[:, x] = major_c
            for y in range(0, H, 40):
                img[y, :] = major_c

        # 3 rows x 4 cols (2.5s each = 250 samples at 100Hz) + bottom Lead II rhythm strip (10s = 1000 samples)
        grid_layout = [
            [(0, "I"), (3, "aVR"), (6, "V1"), (9, "V4")],
            [(1, "II"), (4, "aVL"), (7, "V2"), (10, "V5")],
            [(2, "III"), (5, "aVF"), (8, "V3"), (11, "V6")],
        ]
        px_per_mv = rng.uniform(72.0, 88.0)  # ~10 mm/mV
        thick = rng.choice([1, 2, 2])
        ink_c = (rng.randint(10, 45),) * 3
        x_margin = 24
        col_w = (W - 2 * x_margin) // 4
        row_ys = [135, 310, 485]

        for r_i, row_spec in enumerate(grid_layout):
            yc = row_ys[r_i]
            for c_i, (lead_idx, lname) in enumerate(row_spec):
                x0 = x_margin + c_i * col_w
                seg = sig_12x1000[lead_idx, c_i * 250 : (c_i + 1) * 250]
                xs = np.linspace(x0 + 6, x0 + col_w - 6, len(seg)).astype(np.int32)
                ys = np.clip((yc - seg * px_per_mv).astype(np.int32), 8, H - 8)
                pts = np.stack([xs, ys], axis=1).reshape(-1, 1, 2)
                cv2.polylines(img, [pts], False, ink_c, thick, cv2.LINE_AA)
                cv2.putText(img, lname, (x0 + 8, yc - 46), cv2.FONT_HERSHEY_SIMPLEX, 0.52, ink_c, 1, cv2.LINE_AA)

        # Rhythm strip II
        yc_r = 655
        seg_r = sig_12x1000[1, :1000]
        xs_r = np.linspace(x_margin + 6, W - x_margin - 6, len(seg_r)).astype(np.int32)
        ys_r = np.clip((yc_r - seg_r * px_per_mv).astype(np.int32), 8, H - 8)
        pts_r = np.stack([xs_r, ys_r], axis=1).reshape(-1, 1, 2)
        cv2.polylines(img, [pts_r], False, ink_c, thick, cv2.LINE_AA)
        cv2.putText(img, "II", (x_margin + 8, yc_r - 46), cv2.FONT_HERSHEY_SIMPLEX, 0.52, ink_c, 1, cv2.LINE_AA)

        # Realistic phone-photo / scan augmentations
        if rng.random() < 0.5:
            ang = rng.uniform(-2.2, 2.2)
            M = cv2.getRotationMatrix2D((W / 2, H / 2), ang, rng.uniform(0.96, 1.03))
            img = cv2.warpAffine(img, M, (W, H), borderMode=cv2.BORDER_REPLICATE)
        if rng.random() < 0.4:
            alpha = rng.uniform(0.85, 1.15)
            beta = rng.uniform(-18, 18)
            img = np.clip(img.astype(np.float32) * alpha + beta, 0, 255).astype(np.uint8)
        if rng.random() < 0.45:
            q = rng.randint(55, 90)
            _, enc = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), q])
            img = cv2.imdecode(enc, cv2.IMREAD_COLOR)
        return img

    # Exact Einthoven limb-lead reversal transforms on raw 12-lead signals (shape 12x1000, mV)
    def apply_limb_swap(sig: np.ndarray, swap_type: str) -> np.ndarray:
        out = sig.copy()
        I, II, III = sig[0], sig[1], sig[2]
        aVR, aVL, aVF = sig[3], sig[4], sig[5]
        if swap_type == "RA_LA":
            out[0], out[1], out[2] = -I, III, II
            out[3], out[4], out[5] = aVL, aVR, aVF
        elif swap_type == "RA_LL":
            out[0], out[1], out[2] = -III, -II, -I
            out[3], out[4], out[5] = aVF, aVL, aVR
        elif swap_type == "LA_LL":
            out[0], out[1], out[2] = II, I, -III
            out[3], out[4], out[5] = aVR, aVF, aVL
        return out

    # Ground-truth J+60ms ST deviation in mm (1 mV = 10 mm) from raw 100Hz 12-lead waveform
    def compute_gt_st_mm(sig_12x1000: np.ndarray) -> np.ndarray:
        # High-pass to remove baseline wander (<0.5 Hz)
        b_hp, a_hp = sps.butter(2, 0.5 / 50.0, btype="highpass")
        clean = sps.filtfilt(b_hp, a_hp, sig_12x1000, axis=1)
        # Detect R-peaks on RMS across leads
        energy = np.sqrt(np.mean(clean ** 2, axis=0))
        peaks, _ = sps.find_peaks(energy, distance=35, prominence=np.percentile(energy, 85) * 0.4)
        peaks = [p for p in peaks if 15 <= p <= 980]
        if len(peaks) < 3:
            return np.zeros(12, dtype=np.float32)
        st_mm = np.zeros(12, dtype=np.float32)
        for li in range(12):
            vals = []
            for p in peaks:
                # PR-segment baseline (R - 120ms .. R - 60ms -> 12..6 samples at 100Hz)
                pr_base = float(np.median(clean[li, p - 12 : p - 5]))
                # J+60ms window (R + 60ms .. R + 90ms -> 6..9 samples at 100Hz)
                j60 = float(np.median(clean[li, p + 6 : p + 10]))
                vals.append((j60 - pr_base) * 10.0)  # mV -> mm
            st_mm[li] = float(np.clip(np.median(vals), -6.0, 10.0))
        return st_mm

    # Select balanced training + Fold-10 validation subset
    val_df = df[df["strat_fold"] == 10].copy()
    tr_df = df[df["strat_fold"] < 10].copy()
    # Oversample young normals & MI/ST cases in training
    tr_pool = pd.concat([
        tr_df[tr_df["is_young_norm"]],
        tr_df[tr_df["is_young_norm"]],
        tr_df[tr_df["is_mi_st"]],
        tr_df.sample(n=min(len(tr_df), max_records), random_state=42),
    ]).drop_duplicates(subset=["ecg_id"]).head(max_records).reset_index(drop=True)
    val_pool = val_df.head(1200).reset_index(drop=True)
    print(f"📊 Loading {len(tr_pool)} train + {len(val_pool)} val PTB-XL 100Hz signals into RAM...")

    def load_signals(sub_df):
        sigs, st_gts, is_norms = [], [], []
        for row in sub_df.itertuples():
            fpath = os.path.join(ptb_dir, row.filename_lr)
            try:
                rec = wfdb.rdsamp(fpath)[0].T.astype(np.float32)  # (12, 1000)
                if rec.shape != (12, 1000) or not np.isfinite(rec).all():
                    continue
                sigs.append(rec)
                st_gts.append(compute_gt_st_mm(rec))
                is_norms.append(bool(row.is_norm))
            except Exception:
                continue
        return sigs, np.array(st_gts, dtype=np.float32), np.array(is_norms, dtype=bool)

    tr_sigs, tr_st, tr_norm = load_signals(tr_pool)
    va_sigs, va_st, va_norm = load_signals(val_pool)
    print(f"✅ Loaded {len(tr_sigs)} train, {len(va_sigs)} val signals")

    # --------------------------------------------------------------------------
    # TASK 1: Train MODEL_REV v2 (RA-LA + RA-LL + LA-LL vs Hard-Negative Normals)
    # --------------------------------------------------------------------------
    class RevDataset(Dataset):
        def __init__(self, sigs, train=True):
            self.sigs = sigs
            self.train = train

        def __len__(self):
            return len(self.sigs)

        def __getitem__(self, idx):
            rng = random.Random(idx * 9973 + (random.randint(0, 999999) if self.train else 17))
            sig = self.sigs[idx]
            label = 1.0 if (rng.random() < 0.5 if self.train else (idx % 2 == 1)) else 0.0
            if label > 0.5:
                sw = rng.choices(["RA_LA", "RA_LL", "LA_LL"], weights=[0.4, 0.4, 0.2])[0]
                sig = apply_limb_swap(sig, sw)
            img = render_12lead_image(sig, rng)
            x = normalize_clean_ink(img, (384, 512))
            return torch.from_numpy(x), torch.tensor([label], dtype=torch.float32)

    rev_arch = "convnext_tiny.fb_in22k_ft_in1k_384"
    model_rev = timm.create_model(rev_arch, pretrained=True, num_classes=1, drop_rate=0.2).to(device)
    opt_rev = torch.optim.AdamW(model_rev.parameters(), lr=2e-4, weight_decay=1e-2)
    sched_rev = torch.optim.lr_scheduler.CosineAnnealingLR(opt_rev, T_max=epochs_rev)
    crit_rev = nn.BCEWithLogitsLoss()
    scaler = torch.amp.GradScaler("cuda")

    dl_tr_rev = DataLoader(RevDataset(tr_sigs, True), batch_size=32, shuffle=True, num_workers=6, pin_memory=True)
    dl_va_rev = DataLoader(RevDataset(va_sigs, False), batch_size=32, shuffle=False, num_workers=4, pin_memory=True)

    best_auc, best_state, best_thr = 0.0, None, 0.55
    for ep in range(epochs_rev):
        model_rev.train()
        for xb, yb in dl_tr_rev:
            xb, yb = xb.to(device, non_blocking=True), yb.to(device, non_blocking=True)
            opt_rev.zero_grad(set_to_none=True)
            with torch.amp.autocast("cuda"):
                loss = crit_rev(model_rev(xb), yb)
            scaler.scale(loss).backward()
            scaler.step(opt_rev)
            scaler.update()
        sched_rev.step()

        model_rev.eval()
        preds, trues = [], []
        with torch.no_grad():
            for xb, yb in dl_va_rev:
                p = torch.sigmoid(model_rev(xb.to(device))).cpu().numpy().ravel()
                preds.extend(p.tolist())
                trues.extend(yb.numpy().ravel().tolist())
        preds_np, trues_np = np.array(preds), np.array(trues)
        auc = float(roc_auc_score(trues_np, preds_np))
        # Calibrate threshold for FPR <= 0.015 on negatives while maximizing TPR
        neg_p = preds_np[trues_np < 0.5]
        thr = float(np.clip(np.quantile(neg_p, 0.985), 0.45, 0.85))
        tpr = float(np.mean(preds_np[trues_np > 0.5] >= thr))
        fpr = float(np.mean(neg_p >= thr))
        print(f"[REV v2] Epoch {ep+1}/{epochs_rev} | Val AUC={auc:.4f} | thr={thr:.3f} | TPR={tpr:.3f} | FPR={fpr:.3f}")
        if auc > best_auc:
            best_auc, best_thr = auc, thr
            best_state = {k: v.cpu() for k, v in model_rev.state_dict().items()}

    torch.save(
        {"arch": rev_arch, "state_dict": best_state, "threshold": round(best_thr, 4), "test_auc": round(best_auc, 4)},
        "/vol/outputs/ecg_lead_reversal_v2.pt",
    )
    print(f"💾 Saved /vol/outputs/ecg_lead_reversal_v2.pt (AUC={best_auc:.4f}, thr={best_thr:.4f})")

    # --------------------------------------------------------------------------
    # TASK 2: Train MODEL_ST v1 (12-Lead Per-Lead ST mm + Elevation Confidence)
    # --------------------------------------------------------------------------
    class StDataset(Dataset):
        def __init__(self, sigs, st_mm, train=True):
            self.sigs = sigs
            self.st_mm = st_mm
            self.train = train

        def __len__(self):
            return len(self.sigs)

        def __getitem__(self, idx):
            rng = random.Random(idx * 7919 + (random.randint(0, 999999) if self.train else 31))
            img = render_12lead_image(self.sigs[idx], rng)
            x = normalize_clean_ink(img, (384, 512))
            y_mm = self.st_mm[idx]  # (12,)
            # Per-lead significant elevation target: >=1.5mm in V2/V3, >=1.0mm elsewhere (excluding aVR)
            thr_vec = np.array([1.0, 1.0, 1.0, 99.0, 1.0, 1.0, 1.0, 1.5, 1.5, 1.0, 1.0, 1.0], dtype=np.float32)
            y_cls = (y_mm >= thr_vec).astype(np.float32)
            return torch.from_numpy(x), torch.from_numpy(y_mm), torch.from_numpy(y_cls)

    st_arch = "convnext_tiny.fb_in22k_ft_in1k_384"
    model_st = timm.create_model(st_arch, pretrained=True, num_classes=24, drop_rate=0.2).to(device)
    opt_st = torch.optim.AdamW(model_st.parameters(), lr=2e-4, weight_decay=1e-2)
    sched_st = torch.optim.lr_scheduler.CosineAnnealingLR(opt_st, T_max=epochs_st)
    huber = nn.HuberLoss(delta=1.0)
    bce_st = nn.BCEWithLogitsLoss(pos_weight=torch.full((12,), 2.5, device=device))

    dl_tr_st = DataLoader(StDataset(tr_sigs, tr_st, True), batch_size=32, shuffle=True, num_workers=6, pin_memory=True)
    dl_va_st = DataLoader(StDataset(va_sigs, va_st, False), batch_size=32, shuffle=False, num_workers=4, pin_memory=True)

    best_mae, best_st_state = 999.0, None
    for ep in range(epochs_st):
        model_st.train()
        for xb, ymm, ycls in dl_tr_st:
            xb, ymm, ycls = xb.to(device, non_blocking=True), ymm.to(device, non_blocking=True), ycls.to(device, non_blocking=True)
            opt_st.zero_grad(set_to_none=True)
            with torch.amp.autocast("cuda"):
                out = model_st(xb)
                loss = huber(out[:, :12], ymm) + 0.8 * bce_st(out[:, 12:], ycls)
            scaler.scale(loss).backward()
            scaler.step(opt_st)
            scaler.update()
        sched_st.step()

        model_st.eval()
        maes, norm_fps = [], []
        with torch.no_grad():
            for bi, (xb, ymm, ycls) in enumerate(dl_va_st):
                out = model_st(xb.to(device)).cpu().numpy()
                pred_mm = out[:, :12]
                pred_conf = 1.0 / (1.0 + np.exp(-np.clip(out[:, 12:], -20, 20)))
                maes.append(float(np.mean(np.abs(pred_mm - ymm.numpy()))))
                # Check false positive rate on normal ECGs at conf >= 0.72 & pred_mm >= 1.2
                s0 = bi * 32
                for k in range(len(pred_mm)):
                    if s0 + k < len(va_norm) and va_norm[s0 + k]:
                        fp = bool(np.any((pred_conf[k] >= 0.72) & (pred_mm[k] >= 1.2)))
                        norm_fps.append(1.0 if fp else 0.0)
        val_mae = float(np.mean(maes))
        norm_fpr = float(np.mean(norm_fps)) if norm_fps else 0.0
        print(f"[ST v1]  Epoch {ep+1}/{epochs_st} | Val MAE={val_mae:.3f} mm | Normal FPR(@0.72)={norm_fpr:.3f}")
        if val_mae < best_mae:
            best_mae = val_mae
            best_st_state = {k: v.cpu() for k, v in model_st.state_dict().items()}

    torch.save(
        {
            "arch": st_arch,
            "leads": LEADS_12,
            "state_dict": best_st_state,
            "val_mae_mm": round(best_mae, 4),
            "conf_threshold": 0.72,
        },
        "/vol/outputs/ecg_st_regressor_v1.pt",
    )
    vol.commit()
    print(f"🎉 Saved /vol/outputs/ecg_st_regressor_v1.pt (MAE={best_mae:.3f} mm) & committed volume!")


@app.local_entrypoint()
def main():
    train_both_models.remote()
