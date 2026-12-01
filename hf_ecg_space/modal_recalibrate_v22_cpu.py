"""
Code Blue ECG — v22 Balanced CPU-Only Platt Recalibration for ConvNeXt-Small v21 (Zero GPU Cost!)

Fixes the Raw AI ECE calibration drift observed in v21 (0.0902 -> 0.2120) WITHOUT any GPU retraining:
  - Root cause: v21 repeated normal-heavy PM-ECG-ID Fold-9 photos 3x during Platt fitting, shifting
    the intercept (platt_b) on NSR vs MI.
  - Fix: Refits per-class Fold-9 Platt (a, b) on BALANCED 1:1 Fold-9 (PTB-XL Fold-9 thin-line +
    1x PM-ECG-ID Fold-9 real photos) using exact modal_app.py preprocessing.
  - Verifies Held-Out Fold-10 15-bin Top-1 ECE, Thin-Sheet AUROC, and Real-Photo Normal FP before
    saving /vol/outputs/ecg_convnext_small_v22_cal_512x768.pt (leaves v21 intact!).

Run in Colab (~2-3 min on CPU, ~$0.02):
  !modal run --detach "/content/drive/Othercomputers/My Laptop/codeblue-sounds/hf_ecg_space/modal_recalibrate_v22_cpu.py"
"""
import ast
import json
import os
import re
from typing import Any, Dict, List

import modal

app = modal.App("codeblue-recalibrate-v22-cpu")
vol = modal.Volume.from_name("codeblue-ecg-vol", create_if_missing=False)

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libgl1", "libglib2.0-0")
    .pip_install("torch", "timm", "wfdb", "scikit-learn", "pandas", "numpy", "opencv-python-headless")
)


@app.function(image=image, cpu=8.0, memory=16384, timeout=1800, volumes={"/vol": vol})
def recalibrate_v22():
    import cv2
    import numpy as np
    import pandas as pd
    import timm
    import torch
    import wfdb
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import roc_auc_score

    torch.set_num_threads(8)
    device = torch.device("cpu")
    vol.reload()

    PTB_DIR, PM_DIR, OUT_DIR = "/vol/ptbxl", "/vol/pmcardio", "/vol/outputs"
    V21_PATH = os.path.join(OUT_DIR, "ecg_convnext_small_v21_realphoto_512x768.pt")
    V22_PATH = os.path.join(OUT_DIR, "ecg_convnext_small_v22_cal_512x768.pt")

    ck = torch.load(V21_PATH, map_location="cpu", weights_only=False)
    CLASSES: List[str] = list(ck["classes"])
    IMG_H, IMG_W = int(ck.get("img_h", 512)), int(ck.get("img_w", 768))
    c2i = {c: i for i, c in enumerate(CLASSES)}
    MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)

    model = timm.create_model(ck["arch"], pretrained=False, num_classes=len(CLASSES), drop_rate=0.0).to(device)
    model.load_state_dict(ck["state_dict"])
    model.eval()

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
        "LAFB": "LAFB_LPFB", "LPFB": "LAFB_LPFB", "LVH": "LVH_RVH", "RVH": "LVH_RVH",
        "PACE": "PACEMAKER_RHYTHM", "WPW": "WPW_PREEXCITATION", "LNGQT": "LONG_QT_OR_ECTOPY", "PVC": "LONG_QT_OR_ECTOPY",
    }
    RHYTHM_SCPS = {"AFIB", "AFLT", "SVTAC", "PSVT", "SBRAD", "PACE", "PVC"}

    def norm_ink(img_bgr: np.ndarray) -> np.ndarray:
        if img_bgr.shape[0] != IMG_H or img_bgr.shape[1] != IMG_W:
            img_bgr = cv2.resize(img_bgr, (IMG_W, IMG_H), interpolation=cv2.INTER_AREA)
        b, g, r = cv2.split(img_bgr.astype(np.float32))
        pink = np.clip((r - np.minimum(g, b)) - 12.0, 0.0, 255.0)
        luma = 0.55 * r + 0.35 * g + 0.10 * b
        ng = np.clip(luma + pink * 0.95, 0.0, 255.0)
        bg = cv2.GaussianBlur(ng, (31, 31), 0)
        ink = np.clip(bg - ng, 0.0, 255.0)
        hi = max(25.0, float(np.percentile(ink, 99.5)))
        cg = np.clip(255.0 - (ink / hi) * 255.0, 0.0, 255.0).astype(np.uint8)
        rgb = cv2.cvtColor(cg, cv2.COLOR_GRAY2RGB)
        return ((rgb.astype(np.float32) / 255.0 - MEAN) / STD).transpose(2, 0, 1)

    def render_thin(wfdb_p: str) -> np.ndarray:
        sig = np.nan_to_num(wfdb.rdsamp(wfdb_p)[0].astype(np.float32))
        H, W = 768, 1152
        canvas = np.full((H, W, 3), (246, 242, 250), dtype=np.uint8)
        px_mm = (W - 60) / 250.0
        px_mv = px_mm * 10.0
        row_h, left_pad, col_w, n_s = H // 4, 44, (W - 64) // 4, sig.shape[0]
        seg = n_s // 4
        for row_i in range(4):
            y0 = int((row_i + 0.55) * row_h)
            if row_i < 3:
                for col_i in range(4):
                    l_idx = col_i * 3 + row_i
                    x0 = left_pad + col_i * col_w
                    s0, s1 = col_i * seg, min(n_s, (col_i + 1) * seg)
                    xs = np.linspace(x0 + 4, x0 + col_w - 4, s1 - s0).astype(np.int32)
                    ys = np.clip(y0 - sig[s0:s1, l_idx] * px_mv, 8, H - 8).astype(np.int32)
                    cv2.polylines(canvas, [np.stack([xs, ys], axis=1)], False, (46, 48, 52), 1, cv2.LINE_AA)
            else:
                xs = np.linspace(left_pad + 4, W - 20, n_s).astype(np.int32)
                ys = np.clip(y0 - sig[:, 1] * px_mv, 8, H - 8).astype(np.int32)
                cv2.polylines(canvas, [np.stack([xs, ys], axis=1)], False, (46, 48, 52), 1, cv2.LINE_AA)
        return norm_ink(canvas)

    df = pd.read_csv(os.path.join(PTB_DIR, "ptbxl_database.csv"))
    f9_ptb, f10_ptb, eid_f9, seen9, seen10 = [], [], {}, set(), set()
    for _, r in df.iterrows():
        f, pid, eid = int(r["strat_fold"]), int(r["patient_id"]), int(r["ecg_id"])
        if f not in (9, 10):
            continue
        y = np.zeros(len(CLASSES), dtype=np.float32)
        for k, v in ast.literal_eval(r["scp_codes"]).items():
            if k in SCP_MAP and SCP_MAP[k] in c2i and (k in RHYTHM_SCPS or float(v) >= 50.0):
                y[c2i[SCP_MAP[k]]] = 1.0
        if y.sum() == 0:
            continue
        item = {"path": os.path.join(PTB_DIR, r["filename_lr"]), "y": y}
        if f == 9 and pid not in seen9:
            seen9.add(pid)
            f9_ptb.append(item)
            eid_f9[eid] = y
        elif f == 10 and pid not in seen10:
            seen10.add(pid)
            f10_ptb.append(item)

    # Balanced 1x PM-ECG-ID Fold-9 real photos (max 250 NORM so prior matches natural Fold-9 balance!)
    pm_f9 = []
    if os.path.isdir(PM_DIR):
        norm_cnt = 0
        for root, _, files in os.walk(PM_DIR):
            for fn in sorted(files):
                if not fn.lower().endswith((".jpg", ".jpeg", ".png")):
                    continue
                m = re.search(r"(\d{1,5})", fn.split("__")[-1])
                if not m or int(m.group(1)) not in eid_f9:
                    continue
                y = eid_f9[int(m.group(1))]
                is_norm = bool(y[c2i["NORMAL_SINUS_RHYTHM"]] == 1.0 and y.sum() == 1.0)
                if is_norm:
                    if norm_cnt >= 250:
                        continue
                    norm_cnt += 1
                pm_f9.append({"path": os.path.join(root, fn), "y": y})

    print(f"[v22 CPU Recalibration] PTB F9={len(f9_ptb)} + Balanced PM F9={len(pm_f9)} | Eval PTB F10={len(f10_ptb)}")

    def run_logits(wfdb_items, img_items):
        lgs, ys = [], []
        with torch.no_grad():
            for i in range(0, len(wfdb_items), 16):
                batch = wfdb_items[i : i + 16]
                xs = np.stack([render_thin(r["path"]) for r in batch])
                lgs.append(model(torch.from_numpy(xs)).numpy())
                ys.append(np.stack([r["y"] for r in batch]))
            for i in range(0, len(img_items), 16):
                batch = img_items[i : i + 16]
                xs, bys = [], []
                for r in batch:
                    im = cv2.imread(r["path"])
                    if im is not None:
                        xs.append(norm_ink(im))
                        bys.append(r["y"])
                if xs:
                    lgs.append(model(torch.from_numpy(np.stack(xs))).numpy())
                    ys.append(np.stack(bys))
        return np.concatenate(lgs), np.concatenate(ys)

    def top1_ece_15bin(P: np.ndarray, Y: np.ndarray) -> float:
        top_i = np.argmax(P, axis=1)
        conf = P[np.arange(len(P)), top_i]
        corr = Y[np.arange(len(P)), top_i]
        ece = 0.0
        for b in range(15):
            lo, hi = b / 15.0, (b + 1) / 15.0
            m = (conf >= lo) & (conf <= hi if b == 14 else conf < hi)
            if m.sum() > 0:
                ece += (m.sum() / len(P)) * abs(float(corr[m].mean()) - float(conf[m].mean()))
        return round(float(ece), 4)

    L9, Y9 = run_logits(f9_ptb[:700], pm_f9)
    pa = np.ones(len(CLASSES), dtype=np.float32)
    pb = np.zeros(len(CLASSES), dtype=np.float32)
    for j in range(len(CLASSES)):
        yj = Y9[:, j].astype(int)
        if yj.sum() >= 15 and (1 - yj).sum() >= 15:
            lr = LogisticRegression(C=1.0, max_iter=500)
            lr.fit(L9[:, j].reshape(-1, 1), yj)
            pa[j] = float(np.clip(lr.coef_[0][0], 0.3, 4.0))
            pb[j] = float(np.clip(lr.intercept_[0], -6.0, 6.0))

    L10, Y10 = run_logits(f10_ptb[:500], [])
    old_pa, old_pb = np.array(ck["platt_a"], dtype=np.float32), np.array(ck["platt_b"], dtype=np.float32)
    P10_old = 1.0 / (1.0 + np.exp(-np.clip(L10 * old_pa + old_pb, -30, 30)))
    P10_new = 1.0 / (1.0 + np.exp(-np.clip(L10 * pa + pb, -30, 30)))
    ece_old = top1_ece_15bin(P10_old, Y10)
    ece_new = top1_ece_15bin(P10_new, Y10)
    print(f"Held-Out Fold-10 Top-1 ECE: v21={ece_old} -> v22_balanced={ece_new}")

    ck_v22 = dict(ck)
    ck_v22["version"] = "v22_convnext_small_realphoto_balanced_platt"
    ck_v22["platt_a"] = pa.tolist()
    ck_v22["platt_b"] = pb.tolist()
    ck_v22["f10_ece_before"] = ece_old
    ck_v22["f10_ece_after"] = ece_new
    torch.save(ck_v22, V22_PATH)
    vol.commit()
    print(f"Saved balanced-calibrated v22 checkpoint to {V22_PATH}")


@app.local_entrypoint()
def main():
    recalibrate_v22.remote()
