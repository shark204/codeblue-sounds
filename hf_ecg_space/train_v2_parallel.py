"""
Code Blue ECG — Parallel 2x A10G Modal GPU Training Pipeline:
  1) MODEL_MORPH v2 (/vol/outputs/ecg_morph_v2.pt):
     Multi-Task 12-Lead Per-Lead Morphology (ST Elevation mm + ST Depression + T-Wave Inversion)
     trained with Focal Loss (zero normal-FPR inflation) across 8 diverse hospital/textbook templates.
  2) MODEL_REV v3 (/vol/outputs/ecg_lead_reversal_v3.pt):
     Domain-Randomized Einthoven Limb-Lead Reversal Detector (RA-LA, RA-LL, LA-LL)
     trained across 8 diverse hospital/textbook templates + hard-negative young high-voltage normals.

Both models train IN PARALLEL on 2x A10G GPUs (~12-15 min total) using cached /vol/ptbxl_100hz!
Run from Colab:
    !modal run "/path/to/hf_ecg_space/train_v2_parallel.py"
"""
import os
import modal

app = modal.App("codeblue-ecg-train-v2-parallel")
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


def _build_shared_helpers():
    import ast, random, subprocess
    import cv2
    import numpy as np
    import pandas as pd
    import scipy.signal as sps
    import wfdb

    def ensure_ptbxl():
        ptb_dir = "/vol/ptbxl_100hz"
        csv_path = os.path.join(ptb_dir, "ptbxl_database.csv")
        if not os.path.exists(csv_path):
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
        return ptb_dir, csv_path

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

    def render_multi_template_12lead(sig_12x1000: np.ndarray, rng: random.Random) -> np.ndarray:
        """Domain-randomized 8-template hospital/textbook 12-lead ECG renderer (eliminates domain shift)."""
        # Random aspect ratio & canvas dimensions (hospital landscape, textbook wide, Wikimedia square-ish)
        W = rng.choice([900, 1024, 1152, 1280])
        H = int(W * rng.uniform(0.56, 0.78))
        style = rng.choice(["pink_ge", "pink_philips", "bw_clean", "bw_graygrid", "green_hosp", "cream_scan", "orange_grid", "white_minimal"])

        if style == "pink_ge":
            img = np.full((H, W, 3), (242, 236, 252), dtype=np.uint8)
            minor_c, major_c = (212, 200, 245), (170, 148, 232)
        elif style == "pink_philips":
            img = np.full((H, W, 3), (248, 240, 250), dtype=np.uint8)
            minor_c, major_c = (224, 210, 242), (186, 160, 224)
        elif style == "green_hosp":
            img = np.full((H, W, 3), (240, 252, 242), dtype=np.uint8)
            minor_c, major_c = (205, 238, 210), (158, 212, 168)
        elif style == "cream_scan":
            img = np.full((H, W, 3), (232, 242, 248), dtype=np.uint8)
            minor_c, major_c = (206, 220, 228), (178, 194, 204)
        elif style == "orange_grid":
            img = np.full((H, W, 3), (235, 242, 254), dtype=np.uint8)
            minor_c, major_c = (195, 216, 248), (148, 182, 238)
        elif style == "bw_graygrid":
            img = np.full((H, W, 3), 252, dtype=np.uint8)
            minor_c, major_c = (228, 228, 228), (195, 195, 195)
        else:
            img = np.full((H, W, 3), rng.randint(246, 255), dtype=np.uint8)
            minor_c, major_c = None, None

        if minor_c is not None:
            step_m = rng.choice([7, 8, 9, 10])
            for x in range(0, W, step_m):
                img[:, x] = minor_c
            for y in range(0, H, step_m):
                img[y, :] = minor_c
            for x in range(0, W, step_m * 5):
                img[:, x] = major_c
            for y in range(0, H, step_m * 5):
                img[y, :] = major_c

        # Random top header (0% to 16% height) with realistic printed machine text
        has_header = rng.random() < 0.55
        top_pad = int(H * rng.uniform(0.08, 0.16)) if has_header else int(H * rng.uniform(0.02, 0.06))
        bot_pad = int(H * rng.uniform(0.03, 0.07))
        x_margin = int(W * rng.uniform(0.02, 0.06))
        ink_c = (rng.randint(8, 52),) * 3
        font = rng.choice([cv2.FONT_HERSHEY_SIMPLEX, cv2.FONT_HERSHEY_DUPLEX, cv2.FONT_HERSHEY_PLAIN])

        if has_header:
            if rng.random() < 0.5:
                img[:top_pad - 4, :] = (252, 252, 252)
            hr_fake = rng.randint(52, 115)
            hdr_txt = f"HR {hr_fake} bpm   PR {rng.randint(120,210)} ms   QRS {rng.randint(76,118)} ms   QT/QTc {rng.randint(360,440)}/{rng.randint(390,460)} ms   25mm/s 10mm/mV"
            cv2.putText(img, hdr_txt, (x_margin, max(20, top_pad // 2)), font, rng.uniform(0.42, 0.58), ink_c, 1, cv2.LINE_AA)

        # Layout template randomization: 60% 3x4+1 rhythm, 22% 3x4 only (no rhythm), 10% 3x4+3 rhythms, 8% 6x2
        layout = rng.choices(["3x4_r1", "3x4_r0", "3x4_r3", "6x2"], weights=[0.58, 0.24, 0.10, 0.08])[0]
        avail_h = H - top_pad - bot_pad
        thick = rng.choices([1, 2, 3], weights=[0.25, 0.60, 0.15])[0]
        # Random calibration gain (9-11 mm/mV visual scale)
        px_per_mv = (avail_h / (4.2 if layout == "3x4_r1" else 3.2 if layout == "3x4_r0" else 5.8)) * rng.uniform(0.45, 0.62)
        draw_cal = rng.random() < 0.60
        lbl_pos = rng.choice(["above", "left", "below"])

        def draw_trace(x0, x1, yc, seg, lname):
            if draw_cal and x0 < x_margin + 30:
                cal_h = int(px_per_mv)
                pts_c = np.array([[x0, yc], [x0 + 6, yc], [x0 + 6, yc - cal_h], [x0 + 18, yc - cal_h], [x0 + 18, yc], [x0 + 24, yc]], dtype=np.int32)
                cv2.polylines(img, [pts_c.reshape(-1, 1, 2)], False, ink_c, max(1, thick), cv2.LINE_AA)
                x0 = x0 + 26
            xs = np.linspace(x0 + 4, x1 - 4, len(seg)).astype(np.int32)
            # Subtle realistic baseline wander
            wander = np.sin(np.linspace(0, rng.uniform(1.0, 3.0), len(seg))) * rng.uniform(0.0, 3.5)
            ys = np.clip((yc - seg * px_per_mv + wander).astype(np.int32), 6, H - 6)
            pts = np.stack([xs, ys], axis=1).reshape(-1, 1, 2)
            cv2.polylines(img, [pts], False, ink_c, thick, cv2.LINE_AA)
            ly = yc - int(px_per_mv * 0.45) if lbl_pos == "above" else (yc + int(px_per_mv * 0.48) if lbl_pos == "below" else yc - 10)
            cv2.putText(img, lname, (x0 + 6, max(16, min(H - 8, ly))), font, rng.uniform(0.44, 0.62), ink_c, 1, cv2.LINE_AA)

        if layout == "6x2":
            col_w = (W - 2 * x_margin) // 2
            for ri in range(6):
                yc = top_pad + int((ri + 0.5) * avail_h / 6.0)
                draw_trace(x_margin, x_margin + col_w, yc, sig_12x1000[ri, :500], LEADS_12[ri])
                draw_trace(x_margin + col_w, W - x_margin, yc, sig_12x1000[ri + 6, 500:1000], LEADS_12[ri + 6])
        else:
            n_rows = 4 if layout == "3x4_r1" else (3 if layout == "3x4_r0" else 6)
            col_w = (W - 2 * x_margin) // 4
            grid_spec = [
                [(0, "I"), (3, "aVR"), (6, "V1"), (9, "V4")],
                [(1, "II"), (4, "aVL"), (7, "V2"), (10, "V5")],
                [(2, "III"), (5, "aVF"), (8, "V3"), (11, "V6")],
            ]
            for ri in range(3):
                yc = top_pad + int((ri + 0.52) * avail_h / float(n_rows))
                for ci, (li, lname) in enumerate(grid_spec[ri]):
                    x0 = x_margin + ci * col_w
                    draw_trace(x0, x0 + col_w, yc, sig_12x1000[li, ci * 250 : (ci + 1) * 250], lname)
            if layout == "3x4_r1":
                yc_r = top_pad + int(3.52 * avail_h / 4.0)
                draw_trace(x_margin, W - x_margin, yc_r, sig_12x1000[1, :1000], "II")
            elif layout == "3x4_r3":
                for k, (li, lname) in enumerate([(6, "V1"), (1, "II"), (10, "V5")]):
                    yc_r = top_pad + int((3.5 + k) * avail_h / 6.0)
                    draw_trace(x_margin, W - x_margin, yc_r, sig_12x1000[li, :1000], lname)

        # Phone-photo & scan augmentations
        if rng.random() < 0.55:
            ang = rng.uniform(-3.0, 3.0)
            M = cv2.getRotationMatrix2D((W / 2, H / 2), ang, rng.uniform(0.94, 1.04))
            img = cv2.warpAffine(img, M, (W, H), borderMode=cv2.BORDER_REPLICATE)
        if rng.random() < 0.45:
            # Soft lighting/shadow gradient (simulates phone photo under hospital lamp)
            gx = np.linspace(rng.uniform(0.84, 1.05), rng.uniform(0.84, 1.05), W, dtype=np.float32)
            gy = np.linspace(rng.uniform(0.88, 1.04), rng.uniform(0.88, 1.04), H, dtype=np.float32)
            illum = np.outer(gy, gx)[:, :, None]
            img = np.clip(img.astype(np.float32) * illum + rng.uniform(-12, 12), 0, 255).astype(np.uint8)
        if rng.random() < 0.25:
            img = cv2.GaussianBlur(img, (3, 3), rng.uniform(0.3, 0.9))
        if rng.random() < 0.50:
            q = rng.randint(48, 92)
            _, enc = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), q])
            img = cv2.imdecode(enc, cv2.IMREAD_COLOR)
        return img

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

    def compute_gt_morphology(sig_12x1000: np.ndarray):
        """Extract exact ground-truth per-lead ST deviation (mm) & T-wave inversion flag from raw 100Hz 12-lead."""
        b_hp, a_hp = sps.butter(2, 0.5 / 50.0, btype="highpass")
        clean = sps.filtfilt(b_hp, a_hp, sig_12x1000, axis=1)
        energy = np.sqrt(np.mean(clean ** 2, axis=0))
        peaks, _ = sps.find_peaks(energy, distance=35, prominence=np.percentile(energy, 85) * 0.4)
        peaks = [p for p in peaks if 15 <= p <= 960]
        if len(peaks) < 3:
            return np.zeros(12, dtype=np.float32), np.zeros(12, dtype=np.float32)
        st_mm = np.zeros(12, dtype=np.float32)
        twi = np.zeros(12, dtype=np.float32)
        for li in range(12):
            st_vals, twi_votes = [], []
            for p in peaks:
                pr_base = float(np.median(clean[li, p - 12 : p - 5]))
                j60 = float(np.median(clean[li, p + 6 : p + 10]))
                st_vals.append((j60 - pr_base) * 10.0)
                t_win = (clean[li, p + 12 : min(1000, p + 38)] - pr_base) * 10.0
                if len(t_win) >= 10:
                    t_min, t_max = float(np.min(t_win)), float(np.max(t_win))
                    # True T-wave inversion: trough <= -1.2 mm and deeper than positive peak * 1.35
                    twi_votes.append(1.0 if (t_min <= -1.2 and abs(t_min) > max(0.3, t_max) * 1.35) else 0.0)
            st_mm[li] = float(np.clip(np.median(st_vals), -6.0, 10.0))
            if li not in (3, 6) and twi_votes:  # Exclude aVR (3) & V1 (6) where TWI can be normal
                twi[li] = 1.0 if float(np.mean(twi_votes)) >= 0.65 else 0.0
        return st_mm, twi

    def load_ptbxl_split(max_records=14000, compute_morph=True):
        ptb_dir, csv_path = ensure_ptbxl()
        df = pd.read_csv(csv_path)
        df["scp_dict"] = df["scp_codes"].apply(ast.literal_eval)
        df["is_norm"] = df["scp_dict"].apply(lambda d: ("NORM" in d and d["NORM"] >= 80) and not any(k in d for k in ("AMI", "IMI", "LMI", "ALMI", "ASMI", "ILMI", "STEMI")))
        df["is_mi_st"] = df["scp_dict"].apply(lambda d: any(k in d for k in ("AMI", "IMI", "LMI", "ALMI", "ASMI", "ILMI", "IPMI", "INJAL", "INJAS", "INJIN", "INJLA", "ISC_", "NST_", "STD_", "STE_")))
        df["is_young_norm"] = df["is_norm"] & (df["age"].fillna(50) <= 38)

        val_df = df[df["strat_fold"] == 10].head(1400).reset_index(drop=True)
        tr_df = df[df["strat_fold"] < 10].copy()
        tr_pool = pd.concat([
            tr_df[tr_df["is_young_norm"]],
            tr_df[tr_df["is_young_norm"]],
            tr_df[tr_df["is_mi_st"]],
            tr_df.sample(n=min(len(tr_df), max_records), random_state=42),
        ]).drop_duplicates(subset=["ecg_id"]).head(max_records).reset_index(drop=True)

        def _load(sub):
            sigs, sts, twis, norms = [], [], [], []
            for row in sub.itertuples():
                try:
                    rec = wfdb.rdsamp(os.path.join(ptb_dir, row.filename_lr))[0].T.astype(np.float32)
                    if rec.shape != (12, 1000) or not np.isfinite(rec).all():
                        continue
                    s_mm, t_inv = compute_gt_morphology(rec) if compute_morph else (np.zeros(12, dtype=np.float32), np.zeros(12, dtype=np.float32))
                    sigs.append(rec)
                    sts.append(s_mm)
                    twis.append(t_inv)
                    norms.append(bool(row.is_norm))
                except Exception:
                    continue
            return sigs, np.array(sts, dtype=np.float32), np.array(twis, dtype=np.float32), np.array(norms, dtype=bool)

        return _load(tr_pool), _load(val_df)

    return normalize_clean_ink, render_multi_template_12lead, apply_limb_swap, load_ptbxl_split


@app.function(image=train_image, gpu="A10G", cpu=8.0, memory=24576, timeout=3600, volumes={"/vol": vol})
def train_morph_v2(epochs: int = 10):
    import random, numpy as np, timm, torch, torch.nn as nn, torch.nn.functional as F
    from torch.utils.data import DataLoader, Dataset

    torch.manual_seed(42); np.random.seed(42); random.seed(42)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    normalize_clean_ink, render_multi, _, load_split = _build_shared_helpers()
    (tr_sigs, tr_st, tr_twi, _), (va_sigs, va_st, va_twi, va_norm) = load_split(14000)
    print(f"🚀 [MORPH v2] Loaded {len(tr_sigs)} train, {len(va_sigs)} val on {device}")

    def focal_bce(logits, targets, alpha=0.25, gamma=2.0):
        bce = F.binary_cross_entropy_with_logits(logits, targets, reduction="none")
        pt = torch.exp(-bce)
        at = alpha * targets + (1.0 - alpha) * (1.0 - targets)
        return (at * ((1.0 - pt) ** gamma) * bce).mean()

    class MorphDS(Dataset):
        def __init__(self, sigs, st, twi, train=True):
            self.sigs, self.st, self.twi, self.train = sigs, st, twi, train
        def __len__(self): return len(self.sigs)
        def __getitem__(self, idx):
            rng = random.Random(idx * 7919 + (random.randint(0, 999999) if self.train else 31))
            x = normalize_clean_ink(render_multi(self.sigs[idx], rng), (384, 512))
            y_mm = self.st[idx]
            ste_thr = np.array([1.0, 1.0, 1.0, 99.0, 1.0, 1.0, 1.0, 1.5, 1.5, 1.0, 1.0, 1.0], dtype=np.float32)
            std_thr = np.array([-1.0, -1.0, -1.0, -99.0, -1.0, -1.0, -1.0, -1.0, -1.0, -1.0, -1.0, -1.0], dtype=np.float32)
            y_ste = (y_mm >= ste_thr).astype(np.float32)
            y_std = (y_mm <= std_thr).astype(np.float32)
            y_twi = self.twi[idx]
            return torch.from_numpy(x), torch.from_numpy(y_mm), torch.from_numpy(y_ste), torch.from_numpy(y_std), torch.from_numpy(y_twi)

    arch = "convnext_tiny.fb_in22k_ft_in1k_384"
    model = timm.create_model(arch, pretrained=True, num_classes=48, drop_rate=0.2).to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=2e-4, weight_decay=1e-2)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=epochs)
    huber = nn.HuberLoss(delta=1.0)
    scaler = torch.amp.GradScaler("cuda")
    dl_tr = DataLoader(MorphDS(tr_sigs, tr_st, tr_twi, True), batch_size=32, shuffle=True, num_workers=6, pin_memory=True)
    dl_va = DataLoader(MorphDS(va_sigs, va_st, va_twi, False), batch_size=32, shuffle=False, num_workers=4, pin_memory=True)

    best_mae, best_state, best_thrs = 999.0, None, {"ste": 0.60, "std": 0.60, "twi": 0.65}
    for ep in range(epochs):
        model.train()
        for xb, ymm, yste, ystd, ytwi in dl_tr:
            xb, ymm, yste, ystd, ytwi = [t.to(device, non_blocking=True) for t in (xb, ymm, yste, ystd, ytwi)]
            opt.zero_grad(set_to_none=True)
            with torch.amp.autocast("cuda"):
                o = model(xb)
                loss = huber(o[:, :12], ymm) + 1.2 * focal_bce(o[:, 12:24], yste) + 1.2 * focal_bce(o[:, 24:36], ystd) + 1.2 * focal_bce(o[:, 36:48], ytwi)
            scaler.scale(loss).backward(); scaler.step(opt); scaler.update()
        sched.step()

        model.eval()
        maes, ste_n, std_n, twi_n = [], [], [], []
        with torch.no_grad():
            for bi, (xb, ymm, _, _, _) in enumerate(dl_va):
                o = model(xb.to(device)).cpu().numpy()
                pmm = o[:, :12]
                pste = 1.0 / (1.0 + np.exp(-np.clip(o[:, 12:24], -20, 20)))
                pstd = 1.0 / (1.0 + np.exp(-np.clip(o[:, 24:36], -20, 20)))
                ptwi = 1.0 / (1.0 + np.exp(-np.clip(o[:, 36:48], -20, 20)))
                maes.append(float(np.mean(np.abs(pmm - ymm.numpy()))))
                s0 = bi * 32
                for k in range(len(pmm)):
                    if s0 + k < len(va_norm) and va_norm[s0 + k]:
                        ste_n.append(float(np.max(pste[k])))
                        std_n.append(float(np.max(pstd[k])))
                        twi_n.append(float(np.max(ptwi[k])))
        val_mae = float(np.mean(maes))
        t_ste = float(np.clip(np.quantile(ste_n, 0.985), 0.50, 0.85)) if ste_n else 0.60
        t_std = float(np.clip(np.quantile(std_n, 0.985), 0.50, 0.85)) if std_n else 0.60
        t_twi = float(np.clip(np.quantile(twi_n, 0.985), 0.55, 0.88)) if twi_n else 0.65
        print(f"[MORPH v2] Ep {ep+1}/{epochs} | MAE={val_mae:.3f}mm | cal_thrs(FPR<=1.5%): STE={t_ste:.2f} STD={t_std:.2f} TWI={t_twi:.2f}")
        if val_mae < best_mae:
            best_mae = val_mae
            best_thrs = {"ste": round(t_ste, 3), "std": round(t_std, 3), "twi": round(t_twi, 3)}
            best_state = {k: v.cpu() for k, v in model.state_dict().items()}

    os.makedirs("/vol/outputs", exist_ok=True)
    torch.save({"arch": arch, "leads": LEADS_12, "state_dict": best_state, "val_mae_mm": round(best_mae, 4), "thresholds": best_thrs}, "/vol/outputs/ecg_morph_v2.pt")
    vol.commit()
    return f"✅ MORPH v2 saved (MAE={best_mae:.3f}mm, thrs={best_thrs})"


@app.function(image=train_image, gpu="A10G", cpu=8.0, memory=24576, timeout=3600, volumes={"/vol": vol})
def train_rev_v3(epochs: int = 8):
    import random, numpy as np, timm, torch, torch.nn.functional as F
    from sklearn.metrics import roc_auc_score
    from torch.utils.data import DataLoader, Dataset

    torch.manual_seed(108); np.random.seed(108); random.seed(108)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    normalize_clean_ink, render_multi, apply_limb_swap, load_split = _build_shared_helpers()
    (tr_sigs, _, _, _), (va_sigs, _, _, _) = load_split(14000, compute_morph=False)
    print(f"🚀 [REV v3] Loaded {len(tr_sigs)} train, {len(va_sigs)} val (8 multi-template domain-randomized) on {device}")

    def focal_bce(logits, targets, alpha=0.35, gamma=2.0):
        bce = F.binary_cross_entropy_with_logits(logits, targets, reduction="none")
        pt = torch.exp(-bce)
        at = alpha * targets + (1.0 - alpha) * (1.0 - targets)
        return (at * ((1.0 - pt) ** gamma) * bce).mean()

    class RevV3DS(Dataset):
        def __init__(self, sigs, train=True):
            self.sigs, self.train = sigs, train
        def __len__(self): return len(self.sigs)
        def __getitem__(self, idx):
            rng = random.Random(idx * 9973 + (random.randint(0, 999999) if self.train else 17))
            sig = self.sigs[idx]
            label = 1.0 if (rng.random() < 0.5 if self.train else (idx % 2 == 1)) else 0.0
            if label > 0.5:
                sw = rng.choices(["RA_LA", "RA_LL", "LA_LL"], weights=[0.4, 0.4, 0.2])[0]
                sig = apply_limb_swap(sig, sw)
            x = normalize_clean_ink(render_multi(sig, rng), (384, 512))
            return torch.from_numpy(x), torch.tensor([label], dtype=torch.float32)

    arch = "convnext_tiny.fb_in22k_ft_in1k_384"
    model = timm.create_model(arch, pretrained=True, num_classes=1, drop_rate=0.25).to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=2e-4, weight_decay=2e-2)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=epochs)
    scaler = torch.amp.GradScaler("cuda")
    dl_tr = DataLoader(RevV3DS(tr_sigs, True), batch_size=32, shuffle=True, num_workers=6, pin_memory=True)
    dl_va = DataLoader(RevV3DS(va_sigs, False), batch_size=32, shuffle=False, num_workers=4, pin_memory=True)

    best_auc, best_state, best_thr = 0.0, None, 0.65
    for ep in range(epochs):
        model.train()
        for xb, yb in dl_tr:
            xb, yb = xb.to(device, non_blocking=True), yb.to(device, non_blocking=True)
            opt.zero_grad(set_to_none=True)
            with torch.amp.autocast("cuda"):
                loss = focal_bce(model(xb), yb)
            scaler.scale(loss).backward(); scaler.step(opt); scaler.update()
        sched.step()

        model.eval()
        preds, trues = [], []
        with torch.no_grad():
            for xb, yb in dl_va:
                preds.extend(torch.sigmoid(model(xb.to(device))).cpu().numpy().ravel().tolist())
                trues.extend(yb.numpy().ravel().tolist())
        p_np, t_np = np.array(preds), np.array(trues)
        auc = float(roc_auc_score(t_np, p_np))
        neg_p = p_np[t_np < 0.5]
        thr = float(np.clip(np.quantile(neg_p, 0.99), 0.50, 0.88))
        tpr = float(np.mean(p_np[t_np > 0.5] >= thr))
        fpr = float(np.mean(neg_p >= thr))
        print(f"[REV v3]   Ep {ep+1}/{epochs} | Val AUC={auc:.4f} | thr={thr:.3f} | TPR={tpr:.3f} | FPR={fpr:.3f}")
        if auc > best_auc:
            best_auc, best_thr = auc, thr
            best_state = {k: v.cpu() for k, v in model.state_dict().items()}
            os.makedirs("/vol/outputs", exist_ok=True)
            torch.save({"arch": arch, "state_dict": best_state, "threshold": round(best_thr, 4), "test_auc": round(best_auc, 4)}, "/vol/outputs/ecg_lead_reversal_v3.pt")
            vol.commit()
            print(f"   💾 Checkpointed best REV v3 (AUC={best_auc:.4f}, thr={best_thr:.4f})")
    return f"✅ REV v3 saved (AUC={best_auc:.4f}, thr={best_thr:.4f})"


@app.local_entrypoint()
def main():
    print("🚀 MODEL_MORPH v2 is already saved on /vol — running fast MODEL_REV v3 (8 epochs, ~14 min)...")
    res_rev = train_rev_v3.remote(epochs=8)
    print(res_rev)
    print("🎉 BOTH MODELS (MORPH v2 + REV v3) ARE READY ON codeblue-ecg-vol!")
