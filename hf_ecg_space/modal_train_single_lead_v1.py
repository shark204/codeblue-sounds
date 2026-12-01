"""
Code Blue ECG — Single-Lead Educational Deep Classifier (v1, 14 Specific Classes, 256x768)

Trains a dedicated EfficientNetV2-S classifier specifically for SINGLE-LEAD / RHYTHM STRIP
images (textbook strips, ICU monitors, exam questions, and phone-photographed strips):
  - Multi-length strips: 2.5s, 3.5s, 5.0s, 6.0s, 8.0s, 10.0s (prevents HR/scale confusion!)
  - Multi-lead sampling: Lead II (primary rhythm), V1/V2 (BBB, Wellens, Posterior, Flutter),
    V5/V6 (LVH, Lateral MI, LBBB), aVF/III (Inferior MI)
  - Full textbook & real-world appearance diversity:
      * Pink/rose, red, blue, green, grayscale/B&W photocopy, and gridless backgrounds
      * Thin (1px) to bold (3px) traces, charcoal/black/dark-blue ink
      * Synthetic textbook labels/annotations ("II", "V2", "PR = 0.34s", "Figure ...", boxes)
      * Phone-camera tilt, shadow gradients, mild blur, crop margins, JPEG compression
  - STRICT ZERO-LEAKAGE: Train = PTB-XL Folds 1-8 | Platt Calibration = Fold-9 | Eval = Fold-10.

Saves permanently to: /vol/outputs/ecg_single_lead_v1_256x768.pt (does NOT touch 12-lead models).

Run in Colab:
  !modal run --detach hf_ecg_space/modal_train_single_lead_v1.py
"""
import ast
import copy
import json
import math
import os
import time
from typing import Any, Dict, List, Tuple

import modal

app = modal.App("codeblue-train-single-lead-v1")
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
def train_single_lead_v1():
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
    OUT_PATH = os.path.join(OUT_DIR, "ecg_single_lead_v1_256x768.pt")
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
    RHYTHM_SCPS = {"STACH", "SBRAD", "AFIB", "AFLT", "SVTAC", "PSVT", "PVC", "1AVB", "2AVB", "3AVB"}

    # Best leads to sample per condition so the single-lead strip actually shows the textbook morphology!
    # PTB-XL lead order: 0:I, 1:II, 2:III, 3:aVR, 4:aVL, 5:aVF, 6:V1, 7:V2, 8:V3, 9:V4, 10:V5, 11:V6
    def pick_informative_lead(y: np.ndarray, rng: np.random.Generator) -> int:
        if y[c2i["RBBB"]] > 0 or y[c2i["LBBB"]] > 0:
            return int(rng.choice([6, 7, 11, 0]))  # V1, V2, V6, I
        if y[c2i["LVH_RVH"]] > 0:
            return int(rng.choice([6, 7, 10, 11]))  # V1, V2, V5, V6
        if y[c2i["STEMI_ST_ELEVATION"]] > 0 or y[c2i["ISCHEMIA_ST_T_CHANGES"]] > 0:
            return int(rng.choice([1, 2, 5, 7, 8, 9, 10, 11]))  # II, III, aVF, V2-V6
        if y[c2i["ATRIAL_FLUTTER"]] > 0:
            return int(rng.choice([1, 2, 5, 6]))  # II, III, aVF, V1
        return int(rng.choice([1, 1, 1, 6, 7, 10]))  # Mostly Lead II + V1/V2/V5

    IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)

    def normalize_strip(img_bgr: np.ndarray) -> np.ndarray:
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

    GRID_THEMES = [
        ((246, 232, 248), (205, 162, 218), (234, 210, 240)),  # Textbook pink/rose
        ((242, 224, 245), (188, 138, 205), (225, 195, 234)),  # Deep pink
        ((236, 244, 252), (185, 206, 236), (218, 230, 246)),  # Blue hospital grid
        ((238, 248, 240), (182, 220, 192), (218, 238, 224)),  # Green grid
        ((244, 244, 244), (198, 198, 198), (226, 226, 226)),  # Grayscale photocopy
        ((250, 250, 250), (242, 242, 242), (248, 248, 248)),  # Near-gridless textbook diagram
    ]
    LEAD_NAMES = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]
    TEXTBOOK_CAPTIONS = ["Lead II", "V2", "V1", "PR", "Rhythm Strip", "25 mm/s", "10 mm/mV", ""]

    def render_single_lead(sig12: np.ndarray, lead_idx: int, rng: np.random.Generator, aug: bool) -> np.ndarray:
        H, W = 256, 768
        n_total = sig12.shape[0]  # 10 seconds at 100 Hz = 1000 samples
        # Multi-length textbook strips: 3.0s to 10.0s!
        dur_sec = float(rng.choice([3.5, 4.5, 6.0, 7.5, 10.0])) if aug else 6.0
        n_win = max(250, min(n_total, int(round(n_total * (dur_sec / 10.0)))))
        start = int(rng.integers(0, max(1, n_total - n_win + 1))) if aug else 0
        s = sig12[start : start + n_win, lead_idx].copy()

        # Baseline wander & mild EMG noise
        if aug and rng.random() < 0.45:
            t = np.linspace(0, 1, len(s), dtype=np.float32)
            s += float(rng.uniform(0.06, 0.25)) * np.sin(2 * math.pi * float(rng.uniform(0.2, 0.9)) * t + float(rng.uniform(0, 6.28)))
        if aug and rng.random() < 0.25:
            s += rng.normal(0.0, float(rng.uniform(0.01, 0.03)), size=s.shape).astype(np.float32)

        bg_c, lg_c, sm_c = GRID_THEMES[int(rng.integers(0, len(GRID_THEMES)))] if aug else GRID_THEMES[0]
        canvas = np.full((H, W, 3), bg_c, dtype=np.uint8)
        # Scale grid proportionally to dur_sec (25 mm/s -> dur_sec * 25 small squares across width)
        px_mm = (W - 36) / (dur_sec * 25.0)
        step_sm = max(3, int(round(px_mm)))
        step_lg = max(15, int(round(px_mm * 5)))
        for x in range(0, W, step_sm):
            cv2.line(canvas, (x, 0), (x, H), lg_c if (x % step_lg < step_sm) else sm_c, 1)
        for y in range(0, H, step_sm):
            cv2.line(canvas, (0, y), (W, y), lg_c if (y % step_lg < step_sm) else sm_c, 1)

        # Amplitude gain (10 mm/mV with slight textbook variation)
        gain_mult = float(rng.uniform(0.82, 1.25)) if aug else 1.0
        px_mv = px_mm * 10.0 * gain_mult
        y0 = int(H * (float(rng.uniform(0.46, 0.60)) if aug else 0.54))
        xs = np.linspace(18, W - 18, len(s)).astype(np.int32)
        ys = np.clip(y0 - s * px_mv, 10, H - 10).astype(np.int32)

        ink_v = int(rng.integers(15, 65)) if aug else 32
        ink = (ink_v, ink_v, ink_v)
        thick = int(rng.choice([1, 1, 2, 2, 3])) if aug else 2
        cv2.polylines(canvas, [np.stack([xs, ys], axis=1)], False, ink, thick, cv2.LINE_AA)

        # Synthetic textbook text/annotations so printed labels NEVER confuse the model!
        if aug and rng.random() < 0.55:
            lbl = LEAD_NAMES[lead_idx] if rng.random() < 0.65 else str(rng.choice(TEXTBOOK_CAPTIONS))
            if lbl:
                cv2.putText(
                    canvas, lbl, (int(rng.integers(10, 60)), int(rng.integers(24, 58))),
                    cv2.FONT_HERSHEY_SIMPLEX, float(rng.uniform(0.5, 0.85)), (45, 45, 50), 1, cv2.LINE_AA,
                )

        # Phone camera augmentations (tilt, uneven lighting, blur, JPEG compression)
        if aug:
            if rng.random() < 0.45:
                ang = float(rng.uniform(-3.0, 3.0))
                M = cv2.getRotationMatrix2D((W / 2.0, H / 2.0), ang, 1.0)
                canvas = cv2.warpAffine(canvas, M, (W, H), borderMode=cv2.BORDER_REPLICATE)
            if rng.random() < 0.50:
                gx = np.linspace(float(rng.uniform(0.76, 1.08)), float(rng.uniform(0.76, 1.08)), W, dtype=np.float32)
                gy = np.linspace(float(rng.uniform(0.82, 1.06)), float(rng.uniform(0.82, 1.06)), H, dtype=np.float32)
                canvas = np.clip(canvas.astype(np.float32) * np.outer(gy, gx)[:, :, None], 0, 255).astype(np.uint8)
            if rng.random() < 0.25:
                canvas = cv2.GaussianBlur(canvas, (3, 3), 0)
            if rng.random() < 0.40:
                q = int(rng.integers(48, 92))
                ok, enc = cv2.imencode(".jpg", canvas, [int(cv2.IMWRITE_JPEG_QUALITY), q])
                if ok:
                    canvas = cv2.imdecode(enc, cv2.IMREAD_COLOR)
        return normalize_strip(canvas)

    # Load PTB-XL strictly split by strat_fold
    df = pd.read_csv(os.path.join(PTB_DIR, "ptbxl_database.csv"))
    tr_rows, f9_rows, f10_rows = [], [], []
    seen9, seen10 = set(), set()
    for _, r in df.iterrows():
        f = int(r["strat_fold"])
        pid = int(r["patient_id"])
        y = np.zeros(len(CLASSES), dtype=np.float32)
        for k, v in ast.literal_eval(r["scp_codes"]).items():
            if k in SCP_MAP and SCP_MAP[k] in c2i and (k in RHYTHM_SCPS or float(v) >= 50.0):
                y[c2i[SCP_MAP[k]]] = 1.0
        if y.sum() == 0:
            continue
        item = {"path": os.path.join(PTB_DIR, r["filename_lr"]), "y": y}
        if f <= 8:
            tr_rows.append(item)
        elif f == 9 and pid not in seen9:
            seen9.add(pid)
            f9_rows.append(item)
        elif f == 10 and pid not in seen10:
            seen10.add(pid)
            f10_rows.append(item)

    # Balance rare rhythm/AVB classes in training Folds 1-8
    rare_classes = ["SINUS_TACHYCARDIA", "SINUS_BRADYCARDIA", "ATRIAL_FLUTTER", "SVT_TACHYCARDIA", "FIRST_DEGREE_AV_BLOCK", "HIGH_GRADE_AV_BLOCK", "WPW_OR_PVC_ECTOPY"]
    boost_rows = []
    for cname in rare_classes:
        ci = c2i[cname]
        matched = [r for r in tr_rows if r["y"][ci] > 0]
        if matched:
            rep = max(1, min(8, int(round(600 / len(matched)))))
            boost_rows.extend(matched * rep)
    rng_sub = np.random.default_rng(42)
    base_sub = [tr_rows[i] for i in rng_sub.choice(len(tr_rows), size=min(6500, len(tr_rows)), replace=False)]
    epoch_rows = base_sub + boost_rows
    print(f"[Single-Lead v1] Classes={len(CLASSES)} | Tr={len(tr_rows)} (epoch={len(epoch_rows)}) | F9={len(f9_rows)} | F10={len(f10_rows)}")

    class SingleLeadDS(Dataset):
        def __init__(self, rows):
            self.rows = rows

        def __len__(self):
            return len(self.rows)

        def __getitem__(self, idx):
            r = self.rows[idx]
            rng = np.random.default_rng()
            sig, _ = wfdb.rdsamp(r["path"])
            sig = np.nan_to_num(sig.astype(np.float32))
            li = pick_informative_lead(r["y"], rng)
            return torch.from_numpy(render_single_lead(sig, li, rng, aug=True)), torch.from_numpy(r["y"])

    def predict_split(m_eval, recs, seed=33) -> Tuple[np.ndarray, np.ndarray]:
        m_eval.eval()
        rng = np.random.default_rng(seed)
        lgs, ys = [], []
        with torch.no_grad():
            for i in range(0, len(recs), 48):
                batch = recs[i : i + 48]
                xs = []
                for r in batch:
                    sig, _ = wfdb.rdsamp(r["path"])
                    sig = np.nan_to_num(sig.astype(np.float32))
                    xs.append(render_single_lead(sig, 1, rng, aug=False))  # Honest Lead-II rhythm strip eval
                with torch.amp.autocast("cuda", dtype=torch.bfloat16):
                    lgs.append(m_eval(torch.from_numpy(np.stack(xs)).to(device)).float().cpu().numpy())
                ys.append(np.stack([r["y"] for r in batch]))
        return np.concatenate(lgs), np.concatenate(ys)

    def macro_auc(Y: np.ndarray, L: np.ndarray) -> float:
        P = 1.0 / (1.0 + np.exp(-np.clip(L, -30, 30)))
        aucs = [roc_auc_score(Y[:, j], P[:, j]) for j in range(len(CLASSES)) if Y[:, j].sum() > 0 and (1 - Y[:, j]).sum() > 0]
        return round(float(np.mean(aucs)), 4)

    model = timm.create_model(ARCH, pretrained=True, num_classes=len(CLASSES), drop_rate=0.2).to(device)
    dl = DataLoader(SingleLeadDS(epoch_rows), batch_size=48, shuffle=True, num_workers=6, pin_memory=True, drop_last=True)

    EPOCHS = 10
    opt = torch.optim.AdamW(model.parameters(), lr=3.0e-4, weight_decay=1e-2)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=EPOCHS * len(dl), eta_min=1e-5)
    loss_fn = nn.BCEWithLogitsLoss()

    best_auc, best_sd = -1.0, None
    f9_sub = f9_rows[:600]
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
        L9, Y9 = predict_split(model, f9_sub, seed=55)
        auc9 = macro_auc(Y9, L9)
        print(f"Ep {ep}/{EPOCHS} ({time.time()-t0:.0f}s) | loss={tot_loss/len(dl):.4f} | F9 Macro AUROC={auc9}")
        if auc9 > best_auc:
            best_auc = auc9
            best_sd = {k: v.cpu().clone() for k, v in model.state_dict().items()}

    if best_sd is not None:
        model.load_state_dict(best_sd)

    # Fit strict Fold-9 Platt calibration + thresholds
    L9_full, Y9_full = predict_split(model, f9_rows, seed=99)
    pa = np.ones(len(CLASSES), dtype=np.float32)
    pb = np.zeros(len(CLASSES), dtype=np.float32)
    thrs: Dict[str, float] = {}
    for j, cname in enumerate(CLASSES):
        yj = Y9_full[:, j].astype(int)
        lj = L9_full[:, j].reshape(-1, 1)
        if yj.sum() >= 10 and (1 - yj).sum() >= 10:
            lr = LogisticRegression(C=1.0, max_iter=500)
            lr.fit(lj, yj)
            pa[j] = float(np.clip(lr.coef_[0][0], 0.3, 4.0))
            pb[j] = float(np.clip(lr.intercept_[0], -6.0, 6.0))
        pj = 1.0 / (1.0 + np.exp(-np.clip(pa[j] * L9_full[:, j] + pb[j], -30, 30)))
        if yj.sum() >= 15:
            best_t, best_f = 0.30, -1.0
            for t in np.linspace(0.10, 0.55, 46):
                f = fbeta_score(yj, (pj >= t).astype(int), beta=1.2, zero_division=0)
                if f > best_f:
                    best_f, best_t = f, float(t)
            thrs[cname] = round(best_t, 3)
        else:
            thrs[cname] = 0.30

    # Evaluate ONCE on strictly held-out Fold-10
    L10, Y10 = predict_split(model, f10_rows, seed=33)
    P10 = 1.0 / (1.0 + np.exp(-np.clip(L10 * pa + pb, -30, 30)))
    per_class = {}
    for j, cname in enumerate(CLASSES):
        if Y10[:, j].sum() > 0 and (1 - Y10[:, j]).sum() > 0:
            per_class[cname] = round(float(roc_auc_score(Y10[:, j], P10[:, j])), 4)
    f10_macro = macro_auc(Y10, L10 * pa + pb)
    print(f"\n=== SINGLE-LEAD v1 HELD-OUT FOLD-10 (N={len(f10_rows)}) ===")
    print(f"Macro AUROC = {f10_macro}")
    print(json.dumps(per_class, indent=2))

    torch.save(
        {
            "arch": ARCH,
            "version": "single_lead_v1_effnetv2s_256x768",
            "classes": CLASSES,
            "img_h": IMG_H,
            "img_w": IMG_W,
            "state_dict": {k: v.cpu().clone() for k, v in model.state_dict().items()},
            "platt_a": pa.tolist(),
            "platt_b": pb.tolist(),
            "thresholds": thrs,
            "f10_macro_auroc": f10_macro,
            "f10_per_class_auroc": per_class,
        },
        OUT_PATH,
    )
    vol.commit()
    print(f"Saved Single-Lead v1 model permanently to {OUT_PATH}")


@app.local_entrypoint()
def main():
    train_single_lead_v1.remote()
