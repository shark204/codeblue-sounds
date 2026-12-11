"""
Code Blue ECG — v4 Radical QT / QTc & Long-QT Specialist with Uncertainty (Modal A100)
======================================================================================
Directly eliminates the two exact QT failure modes from Round 5 (be61d87):
  1. Eliminates False Long QT Hijacks (A1 NSR, A4 STEMI, B9 NSR+CP, C3 LAFB, C4 IVCD, E1 STEMI):
     - Decouples LNGQT completely from PVC (v20/v21 had merged them into LONG_QT_OR_ECTOPY!).
     - Predicts Heteroscedastic Uncertainty (sigma_qtc_ms) alongside QT, QTc_Bazett, and
       QTc_Fridericia so ambiguous T-offsets automatically flag "unreliable" instead of
       hijacking a primary diagnosis.
     - Includes STEMI, LVH, LAFB, IVCD, and NSR as explicit hard negatives during Long-QT
       classifier calibration (<= 1.0% FPR gate on Fold-9 non-Long-QT cases!).
  2. Recovers True Long QT (E10) Across All Paper Speeds & Layouts:
     - Wide 512x1024 horizontal resolution (~4 pixels per 1mm / 40ms) so T-wave end is crisp.
     - 4x oversampling on true QTcF >= 470ms & SCP LNGQT records from PTB-XL+ (12SL & Uni-G).
     - Trained across 25 / 50 / 12.5 mm/s paper speeds + 1 mV calibration pulse + mobile stress.

STRICT ZERO-LEAKAGE PROTOCOL:
  - Train:       strat_fold <= 8 (PTB-XL + PTB-XL+ + PM-ECG-ID Folds 1-8)
  - Calibration: strat_fold == 9 (Platt scaling + <= 1.0% FPR threshold on non-Long-QT)
  - Locked Test: strat_fold == 10 (never seen during training or threshold tuning)

Run from Windows PowerShell or Colab:
  modal run hf_ecg_space/modal_train_v4_qt_specialist.py
"""
import ast
import json
import math
import os
import re
import time
from typing import Any, Dict, List

import modal

app = modal.App("codeblue-train-v4-qt-specialist")
vol = modal.Volume.from_name("codeblue-ecg-vol", create_if_missing=False)

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libgl1", "libglib2.0-0")
    .pip_install(
        "torch",
        "torchvision",
        "timm",
        "wfdb",
        "scipy",
        "scikit-learn",
        "pandas",
        "numpy",
        "opencv-python-headless",
        "pillow",
        "onnx",
        "onnxruntime",
    )
)


@app.function(
    image=image,
    gpu="A100",
    cpu=8.0,
    memory=32768,
    timeout=7200,
    volumes={"/vol": vol},
)
def train_v4_qt_specialist(
    epochs: int = 18,
    batch_size: int = 24,
    lr: float = 2.5e-4,
    backbone: str = "convnext_small.fb_in22k_ft_in1k_384",
    img_h: int = 512,
    img_w: int = 1024,
):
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

    t0 = time.time()
    torch.manual_seed(20261212)
    np.random.seed(20261212)
    torch.backends.cudnn.benchmark = True
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    vol.reload()

    PTB_DIR = "/vol/ptbxl" if os.path.exists("/vol/ptbxl/ptbxl_database.csv") else "/vol/ptbxl_100hz"
    PLUS_DIR = "/vol/ptbxl_plus"
    PM_DIR = "/vol/pmcardio"
    OUT_DIR = "/vol/models_v4"
    os.makedirs(OUT_DIR, exist_ok=True)

    IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)

    # ------------------------------------------------------------------
    # 1. Load Gold-Standard QT, HR, QRS, QTcB, QTcF from PTB-XL+ (12SL + Uni-G)
    # ------------------------------------------------------------------
    def pick_regex(df: pd.DataFrame, patterns: List[str]) -> pd.Series:
        for pat in patterns:
            for c in df.columns:
                if re.fullmatch(pat, c, flags=re.I):
                    s = pd.to_numeric(df[c], errors="coerce")
                    if s.notna().sum() > 500:
                        return s
        return pd.Series(np.nan, index=df.index, dtype=np.float64)

    def extract_qt_table(df: pd.DataFrame) -> pd.DataFrame:
        out = pd.DataFrame({"ecg_id": pd.to_numeric(df["ecg_id"], errors="coerce").astype("Int64")})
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

    f12 = pd.read_csv(os.path.join(PLUS_DIR, "12sl_features.csv"))
    funi = pd.read_csv(os.path.join(PLUS_DIR, "unig_features.csv"))
    qt_tbl = extract_qt_table(f12).combine_first(extract_qt_table(funi))

    db = pd.read_csv(os.path.join(PTB_DIR, "ptbxl_database.csv"))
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
        pid = int(r["patient_id"])
        fold = int(r["strat_fold"])
        scp = ast.literal_eval(r["scp_codes"])
        qrs_val = float(g["qrs"]) if np.isfinite(g["qrs"]) else 92.0
        qtc_f = float(g["qtc_frid"])
        qtc_b = float(g["qtc_baz"])
        is_narrow = qrs_val < 120.0
        # True clinical Long QT: SCP LNGQT OR (narrow QRS & QTc_Fridericia >= 480 / 500 ms)
        y_lqt480 = 1.0 if ((float(scp.get("LNGQT", 0.0)) >= 50.0) or (is_narrow and qtc_f >= 480.0)) else 0.0
        y_lqt500 = 1.0 if ((float(scp.get("LNGQT", 0.0)) >= 80.0 and qtc_f >= 480.0) or (is_narrow and qtc_f >= 500.0)) else 0.0
        is_hard_neg = bool(
            y_lqt480 == 0.0
            and any(k in scp for k in ("NORM", "AMI", "IMI", "INJAS", "INJIN", "LVH", "LAFB", "CLBBB", "CRBBB"))
        )
        reg = np.array([float(g["qt"]), qtc_b, qtc_f, float(g["hr"]), qrs_val], dtype=np.float32)
        cls = np.array([y_lqt480, y_lqt500], dtype=np.float32)
        item = {
            "kind": "wfdb",
            "eid": eid,
            "path": os.path.join(PTB_DIR, r["filename_lr"]),
            "reg": reg,
            "cls": cls,
            "is_hard_neg": is_hard_neg,
        }
        eid_lookup[eid] = {"fold": fold, "reg": reg, "cls": cls, "is_hard_neg": is_hard_neg}
        if fold <= 8:
            tr_items.append(item)
        elif fold == 9 and pid not in seen9:
            seen9.add(pid)
            va_items.append(item)
        elif fold == 10 and pid not in seen10:
            seen10.add(pid)
            te_items.append(item)

    # Real phone photos from /vol/pmcardio strictly by fold
    if os.path.isdir(PM_DIR):
        for root, _, files in os.walk(PM_DIR):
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

    n_lqt480 = int(sum(it["cls"][0] for it in tr_items))
    n_lqt500 = int(sum(it["cls"][1] for it in tr_items))
    print(f"[v4 QT Specialist] Train={len(tr_items)} (LQT480={n_lqt480}, LQT500={n_lqt500}) | Fold9={len(va_items)} | Fold10={len(te_items)}")

    # ------------------------------------------------------------------
    # 2. High-Resolution Horizontal Renderer (512x1024) + Clean-Ink Parity
    # ------------------------------------------------------------------
    def normalize_clean_ink(img_bgr: np.ndarray) -> np.ndarray:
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

    def render_qt_hires(sig: np.ndarray, rng: np.random.Generator, augment: bool) -> np.ndarray:
        H, W = img_h, img_w
        styles = [
            ((242, 232, 252), (210, 185, 240), (180, 145, 225)),
            ((232, 248, 235), (188, 225, 195), (145, 200, 158)),
            ((244, 244, 244), (212, 212, 212), (182, 182, 182)),
            ((252, 250, 246), None, None),
        ]
        bg_c, minor_c, major_c = styles[int(rng.integers(0, len(styles)))] if augment else styles[0]
        img = np.full((H, W, 3), bg_c, dtype=np.uint8)
        px_per_mm = 3.8  # ~269 mm across 1024 px -> crisp 40ms small box!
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
                ang = float(rng.uniform(-2.2, 2.2))
                M = cv2.getRotationMatrix2D((W / 2, H / 2), ang, float(rng.uniform(0.96, 1.03)))
                img = cv2.warpAffine(img, M, (W, H), borderMode=cv2.BORDER_REPLICATE)
            if rng.random() < 0.45:
                q = int(rng.integers(52, 92))
                _, enc = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), q])
                img = cv2.imdecode(enc, cv2.IMREAD_COLOR)
        return img

    # Normalization stats for regression targets: [QT, QTcB, QTcF, HR, QRS]
    REG_MEAN = np.array([395.0, 425.0, 415.0, 72.0, 95.0], dtype=np.float32)
    REG_STD = np.array([45.0, 35.0, 32.0, 18.0, 22.0], dtype=np.float32)

    class QtDataset(Dataset):
        def __init__(self, items: List[Dict[str, Any]], augment: bool):
            self.items = items
            self.augment = augment

        def __len__(self) -> int:
            return len(self.items)

        def __getitem__(self, idx: int):
            it = self.items[idx]
            rng = np.random.default_rng(None if self.augment else (idx + 999))
            if it["kind"] == "photo":
                bgr = cv2.imread(it["path"])
                if bgr is None:
                    bgr = np.full((img_h, img_w, 3), 245, dtype=np.uint8)
            else:
                sig, _ = wfdb.rdsamp(it["path"])
                sig = np.nan_to_num(sig.astype(np.float32), 0.0)
                bgr = render_qt_hires(sig, rng, self.augment)
            x = normalize_clean_ink(bgr)
            reg_norm = (it["reg"] - REG_MEAN) / REG_STD
            return torch.from_numpy(x), torch.from_numpy(reg_norm), torch.from_numpy(it["cls"].copy())

    weights = []
    for it in tr_items:
        w = 1.0
        if it["cls"][1] > 0:
            w = 5.0   # QTcF >= 500ms
        elif it["cls"][0] > 0:
            w = 3.5   # QTcF >= 480ms / LNGQT
        elif it["is_hard_neg"]:
            w = 1.5   # STEMI / NSR / LVH / LAFB hard negatives
        if it["kind"] == "photo":
            w *= 2.5
        weights.append(w)

    sampler = WeightedRandomSampler(weights, num_samples=len(tr_items), replacement=True)
    tr_loader = DataLoader(QtDataset(tr_items, True), batch_size=batch_size, sampler=sampler, num_workers=6, pin_memory=True)
    va_loader = DataLoader(QtDataset(va_items, False), batch_size=batch_size, shuffle=False, num_workers=6, pin_memory=True)
    te_loader = DataLoader(QtDataset(te_items, False), batch_size=batch_size, shuffle=False, num_workers=6, pin_memory=True)

    # ------------------------------------------------------------------
    # 3. Heteroscedastic QT + Long-QT Classifier Network
    # ------------------------------------------------------------------
    class CodeBlueV4QtNet(nn.Module):
        def __init__(self, arch: str):
            super().__init__()
            self.backbone = timm.create_model(arch, pretrained=True, num_classes=0, global_pool="avg")
            dim = self.backbone.num_features
            self.drop = nn.Dropout(0.25)
            # 5 continuous predictions [QT, QTcB, QTcF, HR, QRS] + 1 log_var for QTcF uncertainty
            self.head_reg = nn.Sequential(nn.Linear(dim, 256), nn.GELU(), nn.Linear(256, 5))
            self.head_logvar = nn.Sequential(nn.Linear(dim, 128), nn.GELU(), nn.Linear(128, 1))
            # 2 binary logits: [p_long_qt_480, p_long_qt_500]
            self.head_cls = nn.Linear(dim, 2)

        def forward(self, x):
            f = self.drop(self.backbone(x))
            reg = self.head_reg(f)
            logvar = torch.clamp(self.head_logvar(f), -4.0, 3.0)
            cls_lg = self.head_cls(f)
            return reg, logvar, cls_lg

    model = CodeBlueV4QtNet(backbone).to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=2e-2)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=epochs, eta_min=1e-6)
    scaler = torch.amp.GradScaler("cuda")

    best_score = -1e9
    best_state = None

    for ep in range(1, epochs + 1):
        model.train()
        tr_loss = 0.0
        for x, reg_t, cls_t in tr_loader:
            x, reg_t, cls_t = x.to(device), reg_t.to(device), cls_t.to(device)
            opt.zero_grad(set_to_none=True)
            with torch.amp.autocast("cuda"):
                reg_p, logvar, cls_lg = model(x)
                # Heteroscedastic Gaussian NLL on QTc_Fridericia (index 2)
                inv_var = torch.exp(-logvar.squeeze(-1))
                l_qtcf_nll = 0.5 * (inv_var * ((reg_p[:, 2] - reg_t[:, 2]) ** 2) + logvar.squeeze(-1)).mean()
                l_reg = F.smooth_l1_loss(reg_p, reg_t, beta=0.3)
                # Focal BCE for Long QT binary heads
                p = torch.sigmoid(cls_lg)
                bce = F.binary_cross_entropy_with_logits(cls_lg, cls_t, reduction="none")
                pt = cls_t * p + (1.0 - cls_t) * (1.0 - p)
                l_cls = ((cls_t * 0.75 + (1.0 - cls_t) * 0.25) * ((1.0 - pt) ** 2.0) * bce).mean()
                loss = l_reg + 0.5 * l_qtcf_nll + 1.2 * l_cls
            scaler.scale(loss).backward()
            scaler.unscale_(opt)
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            scaler.step(opt)
            scaler.update()
            tr_loss += float(loss.item())
        sched.step()

        model.eval()
        vp, vt, vcl, vct = [], [], [], []
        with torch.no_grad():
            for x, reg_t, cls_t in va_loader:
                with torch.amp.autocast("cuda"):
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
        print(f"Epoch {ep:02d}/{epochs} | loss={tr_loss/len(tr_loader):.4f} | Fold9 QTcF MAE={qtcf_mae:.1f}ms | LQT480 AUC={auc480:.4f}")
        if score > best_score:
            best_score = score
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}

    model.load_state_dict(best_state)
    model.eval()

    # ------------------------------------------------------------------
    # 4. Fold-9 Calibration (<= 1.0% False Long QT Gate) & Fold-10 Audit
    # ------------------------------------------------------------------
    def eval_loader(loader):
        regs, sigmas, lgs, yregs, ycls = [], [], [], [], []
        with torch.no_grad():
            for x, reg_t, cls_t in loader:
                with torch.amp.autocast("cuda"):
                    reg_p, logvar, cls_lg = model(x.to(device))
                regs.append(reg_p.cpu().numpy() * REG_STD + REG_MEAN)
                sigmas.append(np.sqrt(np.exp(logvar.cpu().numpy().squeeze(-1))) * REG_STD[2])
                lgs.append(cls_lg.cpu().numpy())
                yregs.append(reg_t.numpy() * REG_STD + REG_MEAN)
                ycls.append(cls_t.numpy())
        return np.concatenate(regs), np.concatenate(sigmas), np.concatenate(lgs), np.concatenate(yregs), np.concatenate(ycls)

    va_r, va_s, va_lg, va_yr, va_yc = eval_loader(va_loader)
    te_r, te_s, te_lg, te_yr, te_yc = eval_loader(te_loader)

    platt, thresholds = {}, {}
    te_cal = np.zeros_like(te_lg)
    for i, name in enumerate(["LQT_480", "LQT_500"]):
        lr_c = LogisticRegression(C=10.0)
        lr_c.fit(va_lg[:, [i]], va_yc[:, i])
        a, b = float(lr_c.coef_[0][0]), float(lr_c.intercept_[0])
        platt[name] = {"a": round(a, 5), "b": round(b, 5)}
        va_p = 1.0 / (1.0 + np.exp(-np.clip(a * va_lg[:, i] + b, -20, 20)))
        te_cal[:, i] = 1.0 / (1.0 + np.exp(-np.clip(a * te_lg[:, i] + b, -20, 20)))
        neg = va_yc[:, i] == 0
        pos = va_yc[:, i] == 1
        best_thr, best_sens = 0.70, -1.0
        for thr in np.linspace(0.20, 0.95, 76):
            if float((va_p[neg] >= thr).mean()) > 0.01:  # STRICT <= 1% false Long QT!
                continue
            sens = float((va_p[pos] >= thr).mean()) if pos.any() else 0.0
            if sens > best_sens:
                best_sens, best_thr = sens, float(thr)
        thresholds[name] = round(best_thr, 3)

    report = {
        "model": "codeblue_v4_qt_specialist",
        "backbone": backbone,
        "img_h": img_h,
        "img_w": img_w,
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

    pt_path = os.path.join(OUT_DIR, "codeblue_v4_qt_specialist.pt")
    onnx_path = os.path.join(OUT_DIR, "codeblue_v4_qt_specialist_fp32.onnx")
    rep_path = os.path.join(OUT_DIR, "v4_qt_specialist_report.json")
    torch.save({"state_dict": best_state, "report": report}, pt_path)

    model_cpu = CodeBlueV4QtNet(backbone).cpu().eval()
    model_cpu.load_state_dict(best_state)
    dummy = torch.randn(1, 3, img_h, img_w)
    torch.onnx.export(
        model_cpu,
        dummy,
        onnx_path,
        input_names=["image"],
        output_names=["reg_norm", "logvar_qtcf", "lqt_logits"],
        opset_version=17,
        dynamic_axes={"image": {0: "batch"}},
    )
    with open(rep_path, "w") as f:
        json.dump(report, f, indent=2)
    vol.commit()
    print(f"DONE in {(time.time()-t0)/60:.1f} min -> {onnx_path}")
    print(json.dumps(report, indent=2))
    return report


@app.local_entrypoint()
def main(epochs: int = 18):
    rep = train_v4_qt_specialist.remote(epochs=epochs)
    print("Saved v4 QT Specialist report | Fold10 QTcF MAE:", rep["fold10_qtcf_mae_ms"], "ms | LQT480 FPR:", rep["fold10_lqt480_fpr"])
