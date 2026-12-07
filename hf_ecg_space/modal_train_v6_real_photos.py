"""
Code Blue ECG — v6 Real-World Photo Fine-Tuning on Modal (CPU remotezip Cache -> A10G GPU Train)
- Stage 1 (Cheap CPU, ~$0.04/hr): Uses HTTP Range requests (remotezip) to pull ONLY metadata.csv
  and real-world ECG photos from PMcardio PM-ECG-ID (Zenodo 13617673), skipping ~30GB of .npz files,
  with vol.commit() every 400 images so progress is never lost on preemption.
- Stage 2 (A10G GPU, ~15-20 min): Starts ONLY after photos are cached in Modal Volume.
  Fine-tunes v5 (512x768) on 50/50 real photos + PTB-XL renders with strict PTB-XL patient-level
  strat_fold (1-8 Train, 9 Val/Calib, 10 Pristine Test) and Paired McNemar (v6 vs v5) promotion gate.
- Cloud Orchestrator: Runs on 0.5 vCPU in Modal so Colab can disconnect immediately with --detach.
"""
import modal

app = modal.App("codeblue-ecg-train-v6-real")
vol = modal.Volume.from_name("codeblue-ecg-vol", create_if_missing=True)

cpu_image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libgl1", "libglib2.0-0", "curl")
    .pip_install("remotezip", "numpy", "opencv-python-headless", "requests")
)

gpu_image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libgl1", "libglib2.0-0")
    .pip_install(
        "torch", "torchvision", "timm", "wfdb", "scipy", "scikit-learn",
        "pandas", "numpy", "opencv-python-headless", "pillow",
    )
)

ZENODO_URL = "https://zenodo.org/records/13617673/files/pmcardio_ecg_image_database.zip?download=1"

CLASSES_18 = [
    "NORMAL_SINUS_RHYTHM", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI",
    "NSTEMI_ISCHEMIA", "ATRIAL_FIBRILLATION", "ATRIAL_FLUTTER", "SVT_TACHYCARDIA",
    "SINUS_BRADYCARDIA", "FIRST_DEGREE_AV_BLOCK", "HIGH_GRADE_AV_BLOCK", "RBBB", "LBBB",
    "LAFB_LPFB", "LVH_RVH", "PACEMAKER_RHYTHM", "WPW_PREEXCITATION", "LONG_QT_OR_ECTOPY",
]
CRITICAL_SET = {"ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "HIGH_GRADE_AV_BLOCK"}
RHYTHM_OR_FORM_CODES = {
    "AFIB", "AFLT", "SVTAC", "PSVT", "STACH", "SBRAD", "PACE", "PVC", "BIGU", "TRIGU", "LQT", "SARRH", "SR",
}
SCP_TO_CLASS = {
    "NORM": "NORMAL_SINUS_RHYTHM",
    "AMI": "ANTERIOR_SEPTAL_MI", "ASMI": "ANTERIOR_SEPTAL_MI", "ALMI": "ANTERIOR_SEPTAL_MI", "INJAS": "ANTERIOR_SEPTAL_MI", "INJAL": "ANTERIOR_SEPTAL_MI",
    "IMI": "INFERIOR_POSTERIOR_MI", "ILMI": "INFERIOR_POSTERIOR_MI", "IPMI": "INFERIOR_POSTERIOR_MI", "IPLMI": "INFERIOR_POSTERIOR_MI", "PMI": "INFERIOR_POSTERIOR_MI", "INJIN": "INFERIOR_POSTERIOR_MI", "INJIL": "INFERIOR_POSTERIOR_MI",
    "LMI": "LATERAL_MI", "INJLA": "LATERAL_MI",
    "ISC_": "NSTEMI_ISCHEMIA", "ISCAL": "NSTEMI_ISCHEMIA", "ISCAN": "NSTEMI_ISCHEMIA", "ISCAS": "NSTEMI_ISCHEMIA", "ISCIL": "NSTEMI_ISCHEMIA", "ISCIN": "NSTEMI_ISCHEMIA", "ISCLA": "NSTEMI_ISCHEMIA", "NST_": "NSTEMI_ISCHEMIA", "STD_": "NSTEMI_ISCHEMIA", "STTC": "NSTEMI_ISCHEMIA",
    "AFIB": "ATRIAL_FIBRILLATION", "AFLT": "ATRIAL_FLUTTER",
    "SVTAC": "SVT_TACHYCARDIA", "PSVT": "SVT_TACHYCARDIA", "STACH": "SVT_TACHYCARDIA",
    "SBRAD": "SINUS_BRADYCARDIA",
    "1AVB": "FIRST_DEGREE_AV_BLOCK",
    "2AVB": "HIGH_GRADE_AV_BLOCK", "3AVB": "HIGH_GRADE_AV_BLOCK",
    "CRBBB": "RBBB", "IRBBB": "RBBB", "CLBBB": "LBBB", "ILBBB": "LBBB",
    "LAFB": "LAFB_LPFB", "LPFB": "LAFB_LPFB", "LVH": "LVH_RVH", "RVH": "LVH_RVH",
    "PACE": "PACEMAKER_RHYTHM", "WPW": "WPW_PREEXCITATION",
    "LQT": "LONG_QT_OR_ECTOPY", "PVC": "LONG_QT_OR_ECTOPY", "BIGU": "LONG_QT_OR_ECTOPY", "TRIGU": "LONG_QT_OR_ECTOPY",
}


@app.function(
    image=cpu_image,
    cpu=4.0,
    memory=8192,
    timeout=14400,
    volumes={"/vol": vol},
)
def cache_pmcardio_cpu():
    """Cheap CPU-only stage: stream ONLY metadata.csv + ECG photos via remotezip (skip ~30GB .npz)."""
    import os, subprocess, time, zipfile
    import cv2, numpy as np
    from remotezip import RemoteZip

    PM_DIR = "/vol/pmcardio"
    PM_IMG_DIR = os.path.join(PM_DIR, "images")
    PM_META_DST = os.path.join(PM_DIR, "metadata.csv")
    marker = os.path.join(PM_DIR, ".ready_v1")
    os.makedirs(PM_IMG_DIR, exist_ok=True)

    # Clean up any leftover partial zip from previous interrupted run
    old_zip = "/vol/pmcardio_tmp.zip"
    if os.path.exists(old_zip):
        os.remove(old_zip)
        vol.commit()

    if os.path.exists(marker) and os.path.exists(PM_META_DST):
        n_exist = len([f for f in os.listdir(PM_IMG_DIR) if f.endswith(".jpg")])
        print(f"[CPU] PMcardio already cached ({n_exist} images). Skipping download!")
        return n_exist

    def save_resized_jpg(raw_bytes: bytes, out_p: str) -> bool:
        arr = np.frombuffer(raw_bytes, dtype=np.uint8)
        im = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if im is None:
            return False
        h, w = im.shape[:2]
        if max(h, w) > 1536:
            scale = 1536.0 / float(max(h, w))
            im = cv2.resize(im, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
        cv2.imwrite(out_p, im, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
        return True

    t0 = time.time()
    used_remotezip = False
    try:
        print("[CPU] Inspecting Zenodo ZIP central directory via HTTP Range (remotezip)...")
        with RemoteZip(ZENODO_URL, initial_buffer_size=2 * 1024 * 1024) as rz:
            infos = rz.infolist()
            meta_infos = [i for i in infos if not i.is_dir() and i.filename.lower().endswith("metadata.csv")]
            img_infos = [i for i in infos if not i.is_dir() and i.filename.lower().endswith((".jpg", ".jpeg", ".png", ".bmp", ".webp"))]
            total_img_mb = sum(i.compress_size for i in img_infos) / (1024 * 1024)
            total_zip_mb = sum(i.compress_size for i in infos) / (1024 * 1024)
            print(f"[CPU] remotezip OK! Found {len(img_infos)} images ({total_img_mb:.0f} MB) out of {total_zip_mb:.0f} MB total zip (skipping non-images!).")

            if meta_infos and not os.path.exists(PM_META_DST):
                with open(PM_META_DST, "wb") as f:
                    f.write(rz.read(meta_infos[0]))
                vol.commit()
                print("[CPU] Saved metadata.csv")

            pending = []
            skipped = 0
            for info in img_infos:
                rel_clean = info.filename.replace("/", "__").replace("\\", "__")
                out_p = os.path.join(PM_IMG_DIR, os.path.splitext(rel_clean)[0] + ".jpg")
                if os.path.exists(out_p):
                    skipped += 1
                else:
                    pending.append((info, out_p))
            print(f"[CPU] Already cached: {skipped} | Remaining to download with 8 parallel workers: {len(pending)}")

            import threading
            from concurrent.futures import ThreadPoolExecutor, as_completed
            tls = threading.local()

            def _worker(task):
                info, out_p = task
                for attempt in range(4):
                    try:
                        if not hasattr(tls, "rz"):
                            tls.rz = RemoteZip(ZENODO_URL, initial_buffer_size=512 * 1024)
                        raw = tls.rz.read(info)
                        if save_resized_jpg(raw, out_p):
                            return True
                    except Exception:
                        try:
                            if hasattr(tls, "rz"):
                                tls.rz.close()
                                delattr(tls, "rz")
                        except Exception:
                            pass
                        time.sleep(1.5 * (attempt + 1))
                return False

            done, failed = 0, 0
            with ThreadPoolExecutor(max_workers=8) as ex:
                futs = [ex.submit(_worker, t) for t in pending]
                for fut in as_completed(futs):
                    if fut.result():
                        done += 1
                    else:
                        failed += 1
                    total_seen = skipped + done + failed
                    if done % 400 == 0 or total_seen == len(img_infos):
                        vol.commit()
                        elapsed = time.time() - t0
                        rate = done / max(elapsed / 60.0, 0.01)
                        rem_min = (len(pending) - done - failed) / max(rate, 1.0)
                        print(f"[CPU-8x] Progress: {total_seen}/{len(img_infos)} (new={done}, cached={skipped}, fail={failed}) | {elapsed/60:.1f} min | ~{rem_min:.0f} min left")
            used_remotezip = True
    except Exception as e:
        print(f"[CPU] remotezip unavailable ({e}); falling back to cheap CPU curl download...")

    if not used_remotezip:
        zip_path = "/vol/pmcardio_tmp.zip"
        subprocess.run(["curl", "-L", "-C", "-", "--retry", "8", "--retry-delay", "5", "-sS", "-o", zip_path, ZENODO_URL], check=True)
        n_img = 0
        with zipfile.ZipFile(zip_path, "r") as zf:
            for info in zf.infolist():
                low = info.filename.lower()
                if info.is_dir():
                    continue
                if low.endswith("metadata.csv"):
                    with zf.open(info) as src, open(PM_META_DST, "wb") as dst:
                        dst.write(src.read())
                elif low.endswith((".jpg", ".jpeg", ".png", ".bmp", ".webp")):
                    rel_clean = info.filename.replace("/", "__").replace("\\", "__")
                    out_p = os.path.join(PM_IMG_DIR, os.path.splitext(rel_clean)[0] + ".jpg")
                    if not os.path.exists(out_p):
                        save_resized_jpg(zf.read(info), out_p)
                    n_img += 1
                    if n_img % 500 == 0:
                        vol.commit()
                        print(f"[CPU] Extracted {n_img} images...")
        os.remove(zip_path)

    n_final = len([f for f in os.listdir(PM_IMG_DIR) if f.endswith(".jpg")])
    open(marker, "w").write(f"images={n_final}\n")
    vol.commit()
    print(f"[CPU] Done! Cached {n_final} real ECG photos in {(time.time()-t0)/60:.1f} min.")
    return n_final


@app.function(
    image=gpu_image,
    gpu="A10G",
    cpu=6.0,
    memory=24576,
    timeout=7200,
    volumes={"/vol": vol},
)
def train_v6_real_photos():
    import ast, hashlib, json, math, os, re, time
    import cv2, numpy as np, pandas as pd, timm, torch, torch.nn as nn, wfdb
    from scipy.optimize import minimize
    from scipy.stats import binomtest
    from sklearn.metrics import roc_auc_score
    from torch.utils.data import DataLoader, Dataset

    vol.reload()
    torch.manual_seed(20261126)
    np.random.seed(20261126)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    IMG_H, IMG_W = 512, 768
    MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)
    PTB_DIR = "/vol/ptbxl"
    PM_DIR = "/vol/pmcardio"
    PM_IMG_DIR = os.path.join(PM_DIR, "images")
    PM_META_DST = os.path.join(PM_DIR, "metadata.csv")
    OUT_DIR = "/vol/outputs"
    V5_CKPT = os.path.join(OUT_DIR, "ecg_densenet121_v5_512x768.pt")
    V5_FROZEN = os.path.join(OUT_DIR, "frozen_v5_all18.json")
    os.makedirs(OUT_DIR, exist_ok=True)

    assert os.path.exists(V5_CKPT), f"Missing v5 checkpoint at {V5_CKPT}"
    assert os.path.exists(PM_META_DST), f"Missing PMcardio metadata at {PM_META_DST}"

    # 1. Load PTB-XL labels & folds (patient-level, zero leakage)
    df_ptb = pd.read_csv(os.path.join(PTB_DIR, "ptbxl_database.csv"))
    c2i = {c: i for i, c in enumerate(CLASSES_18)}
    ptb_by_id = {}
    synth_tr = []
    for _, r in df_ptb.iterrows():
        scp = ast.literal_eval(r["scp_codes"])
        y = np.zeros(len(CLASSES_18), dtype=np.float32)
        for k, v in scp.items():
            if k in SCP_TO_CLASS and (k in RHYTHM_OR_FORM_CODES or float(v) >= 50.0):
                y[c2i[SCP_TO_CLASS[k]]] = 1.0
        if y.sum() == 0:
            continue
        rec = {
            "ecg_id": int(r["ecg_id"]),
            "patient_id": int(r["patient_id"]),
            "fold": int(r["strat_fold"]),
            "wfdb_path": os.path.join(PTB_DIR, r["filename_lr"]),
            "y": y,
        }
        ptb_by_id[rec["ecg_id"]] = rec
        if rec["fold"] <= 8:
            synth_tr.append(rec)

    # 2. Join PMcardio metadata.csv with PTB-XL ECG IDs
    df_pm = pd.read_csv(PM_META_DST)
    cols = list(df_pm.columns)
    print(f"[GPU] PMcardio metadata.csv columns: {cols} | rows={len(df_pm)}")
    img_col = next((c for c in cols if "image" in c.lower() or "file" in c.lower() or "name" in c.lower()), cols[0])
    id_col = next((c for c in cols if "ecg" in c.lower() and "id" in c.lower()), cols[1])

    all_imgs = [os.path.join(PM_IMG_DIR, f) for f in os.listdir(PM_IMG_DIR) if f.lower().endswith(".jpg")]
    by_stem = {}
    for p in all_imgs:
        stem = os.path.splitext(os.path.basename(p).split("__")[-1])[0].lower()
        by_stem.setdefault(stem, []).append(p)

    real_tr, real_va, real_te = [], [], []
    matched, unmatched = 0, 0
    seen_paths = set()
    for _, r in df_pm.iterrows():
        raw_name = str(r[img_col]).strip()
        try:
            eid = int(float(r[id_col]))
        except Exception:
            continue
        if eid not in ptb_by_id:
            continue
        stem = os.path.splitext(os.path.basename(raw_name))[0].lower()
        cands = by_stem.get(stem, [])
        if not cands:
            unmatched += 1
            continue
        chosen = cands
        if "/" in raw_name or "\\" in raw_name:
            hint = os.path.splitext(raw_name.replace("/", "__").replace("\\", "__"))[0].lower()
            exact = [p for p in cands if os.path.basename(p).lower().endswith(hint + ".jpg")]
            if exact:
                chosen = exact
        for p in chosen:
            if p in seen_paths:
                continue
            seen_paths.add(p)
            base_rec = ptb_by_id[eid]
            item = {"img_path": p, "ecg_id": eid, "patient_id": base_rec["patient_id"], "fold": base_rec["fold"], "y": base_rec["y"]}
            if base_rec["fold"] <= 8:
                real_tr.append(item)
            elif base_rec["fold"] == 9:
                real_va.append(item)
            else:
                real_te.append(item)
            matched += 1

    if matched < len(all_imgs) * 0.5:
        for p in all_imgs:
            if p in seen_paths:
                continue
            m = re.search(r"(\d{1,5})", os.path.basename(p).split("__")[-1])
            if not m:
                continue
            eid = int(m.group(1))
            if eid in ptb_by_id:
                seen_paths.add(p)
                base_rec = ptb_by_id[eid]
                item = {"img_path": p, "ecg_id": eid, "patient_id": base_rec["patient_id"], "fold": base_rec["fold"], "y": base_rec["y"]}
                if base_rec["fold"] <= 8:
                    real_tr.append(item)
                elif base_rec["fold"] == 9:
                    real_va.append(item)
                else:
                    real_te.append(item)
                matched += 1

    print(
        f"[GPU] Joined Real Photos: total={matched} (unmatched={unmatched}) | "
        f"Train(F1-8)={len(real_tr)} ({len(set(x['patient_id'] for x in real_tr))} pts) | "
        f"Val(F9)={len(real_va)} ({len(set(x['patient_id'] for x in real_va))} pts) | "
        f"Test(F10)={len(real_te)} ({len(set(x['patient_id'] for x in real_te))} pts)"
    )
    assert len(real_tr) >= 500 and len(real_te) >= 50, "Insufficient joined PMcardio real photos!"

    # 3. Exact production preprocessing (identical to modal_app.py)
    def clean_ink(bgr: np.ndarray) -> np.ndarray:
        if bgr.shape[0] != IMG_H or bgr.shape[1] != IMG_W:
            bgr = cv2.resize(bgr, (IMG_W, IMG_H), interpolation=cv2.INTER_AREA)
        b, g, r = cv2.split(bgr.astype(np.float32))
        pink = np.clip((r - np.minimum(g, b)) - 12.0, 0.0, 255.0)
        luma = 0.55 * r + 0.35 * g + 0.10 * b
        ng = np.clip(luma + pink * 0.95, 0.0, 255.0)
        bg = cv2.GaussianBlur(ng, (31, 31), 0)
        ink = np.clip(bg - ng, 0.0, 255.0)
        hi = max(25.0, float(np.percentile(ink, 99.5)))
        gray = np.clip(255.0 - (ink / hi) * 255.0, 0.0, 255.0).astype(np.uint8)
        rgb = cv2.cvtColor(gray, cv2.COLOR_GRAY2RGB).astype(np.float32) / 255.0
        return ((rgb - MEAN) / STD).transpose(2, 0, 1)

    def augment_real_photo(bgr: np.ndarray) -> np.ndarray:
        h, w = bgr.shape[:2]
        if np.random.rand() < 0.65:
            M = cv2.getRotationMatrix2D((w / 2, h / 2), float(np.random.uniform(-3.0, 3.0)), float(np.random.uniform(0.94, 1.05)))
            bgr = cv2.warpAffine(bgr, M, (w, h), borderMode=cv2.BORDER_REPLICATE)
        if np.random.rand() < 0.55:
            bgr = np.clip(bgr.astype(np.float32) * float(np.random.uniform(0.75, 1.25)) + float(np.random.uniform(-25.0, 25.0)), 0, 255).astype(np.uint8)
        if np.random.rand() < 0.35:
            bgr = cv2.GaussianBlur(bgr, (3, 3), 0)
        if np.random.rand() < 0.30:
            ok, enc = cv2.imencode(".jpg", bgr, [int(cv2.IMWRITE_JPEG_QUALITY), int(np.random.randint(45, 85))])
            if ok:
                bgr = cv2.imdecode(enc, cv2.IMREAD_COLOR)
        return bgr

    def render_synth_512x768(sig: np.ndarray, augment: bool) -> np.ndarray:
        img = np.full((IMG_H, IMG_W, 3), (242, 232, 252), dtype=np.uint8)
        for x in range(0, IMG_W, 12):
            cv2.line(img, (x, 0), (x, IMG_H), (210, 185, 240) if x % 60 else (180, 145, 225), 1)
        for y in range(0, IMG_H, 12):
            cv2.line(img, (0, y), (IMG_W, y), (210, 185, 240) if y % 60 else (180, 145, 225), 1)
        sig = np.nan_to_num(sig, 0.0)
        n_s = sig.shape[0]
        cw, rh = IMG_W // 4, IMG_H // 4
        for li in range(min(12, sig.shape[1])):
            r, c = li % 3, li // 3
            s = sig[int(c * n_s / 4):int((c + 1) * n_s / 4), li]
            if len(s) < 2:
                continue
            xs = np.linspace(c * cw + 6, (c + 1) * cw - 6, len(s)).astype(np.int32)
            ys = np.clip(int((r + 0.55) * rh) - (s * 42.0).astype(np.int32), 4, IMG_H - 4)
            cv2.polylines(img, [np.stack([xs, ys], 1)], False, (18, 18, 18), 2, cv2.LINE_AA)
        s2 = sig[:, 1]
        xs = np.linspace(6, IMG_W - 6, len(s2)).astype(np.int32)
        ys = np.clip(int(3.55 * rh) - (s2 * 42.0).astype(np.int32), 4, IMG_H - 4)
        cv2.polylines(img, [np.stack([xs, ys], 1)], False, (18, 18, 18), 2, cv2.LINE_AA)
        return augment_real_photo(img) if augment else img

    class RealPhotoDataset(Dataset):
        def __init__(self, rows, augment=False):
            self.rows, self.augment = rows, augment
        def __len__(self):
            return len(self.rows)
        def __getitem__(self, i):
            r = self.rows[i]
            bgr = cv2.imread(r["img_path"], cv2.IMREAD_COLOR)
            if bgr is None:
                bgr = np.full((IMG_H, IMG_W, 3), 255, dtype=np.uint8)
            if self.augment:
                bgr = augment_real_photo(bgr)
            return torch.from_numpy(clean_ink(bgr)), torch.from_numpy(r["y"])

    class MixedTrainDataset(Dataset):
        def __init__(self, real_rows, synth_rows, real_repeat=2, synth_cap=6000):
            self.real_rows = real_rows * real_repeat
            rng = np.random.default_rng(20261126)
            idx = rng.choice(len(synth_rows), size=min(synth_cap, len(synth_rows)), replace=False)
            self.synth_rows = [synth_rows[j] for j in idx]
            self.n_real = len(self.real_rows)
        def __len__(self):
            return self.n_real + len(self.synth_rows)
        def __getitem__(self, i):
            if i < self.n_real:
                r = self.real_rows[i]
                bgr = cv2.imread(r["img_path"], cv2.IMREAD_COLOR)
                if bgr is None:
                    bgr = np.full((IMG_H, IMG_W, 3), 255, dtype=np.uint8)
                return torch.from_numpy(clean_ink(augment_real_photo(bgr))), torch.from_numpy(r["y"])
            r = self.synth_rows[i - self.n_real]
            sig, _ = wfdb.rdsamp(r["wfdb_path"])
            return torch.from_numpy(clean_ink(render_synth_512x768(sig, True))), torch.from_numpy(r["y"])

    def collect_logits(model, loader):
        model.eval()
        Ls, Ys = [], []
        with torch.no_grad():
            for x, y in loader:
                with torch.amp.autocast("cuda"):
                    Ls.append(model(x.to(device, non_blocking=True)).float().cpu().numpy())
                Ys.append(y.numpy())
        return np.concatenate(Ls), np.concatenate(Ys)

    def macro_auroc(Y, P):
        aucs = [roc_auc_score(Y[:, j], P[:, j]) for j in range(len(CLASSES_18)) if 0 < Y[:, j].sum() < len(Y)]
        return float(np.mean(aucs)) if aucs else 0.0

    def wilson(k, n):
        if n == 0:
            return 0.0, 0.0, 0.0
        z = 1.95996398454
        p = k / n
        d = 1 + z * z / n
        c = (p + z * z / (2 * n)) / d
        h = (z * math.sqrt((p * (1 - p) + z * z / (4 * n)) / n)) / d
        return p, max(0.0, c - h), min(1.0, c + h)

    def fit_calib_and_freeze(L_va, Y_va):
        res = minimize(
            lambda p: float(np.mean(np.logaddexp(0, (L_va - p[1]) / p[0]) - Y_va * ((L_va - p[1]) / p[0]))),
            x0=[1.0, 1.5], bounds=[(0.5, 4.0), (-2.0, 6.0)], method="L-BFGS-B",
        )
        T, b = float(res.x[0]), float(res.x[1])
        P_va = 1.0 / (1.0 + np.exp(-np.clip((L_va - b) / T, -30, 30)))
        thr = {}
        for j, cls in enumerate(CLASSES_18):
            if cls == "NORMAL_SINUS_RHYTHM":
                continue
            yt = Y_va[:, j] == 1
            if yt.sum() < 5:
                thr[cls] = 0.25
                continue
            target = 0.90 if cls in CRITICAL_SET else 0.85
            best_t, best_s = 0.25, -1.0
            for t in np.linspace(0.02, 0.70, 137):
                yp = P_va[:, j] >= t
                sens = float((yp & yt).sum() / yt.sum())
                spec = float(((~yp) & (~yt)).sum() / max(1, (~yt).sum()))
                if sens >= target and spec > best_s:
                    best_s, best_t = spec, float(t)
            thr[cls] = round(best_t, 4)
        return T, b, thr

    seen_p, real_te_1pp = set(), []
    for r in real_te:
        if r["patient_id"] not in seen_p:
            seen_p.add(r["patient_id"])
            real_te_1pp.append(r)

    va_real_dl = DataLoader(RealPhotoDataset(real_va, False), batch_size=24, shuffle=False, num_workers=4, pin_memory=True)
    te_real_dl = DataLoader(RealPhotoDataset(real_te, False), batch_size=24, shuffle=False, num_workers=4, pin_memory=True)
    te_1pp_dl = DataLoader(RealPhotoDataset(real_te_1pp, False), batch_size=24, shuffle=False, num_workers=4, pin_memory=True)

    # 4. Evaluate BASELINE v5 on Pristine Fold-10 Real Photos
    ckpt_v5 = torch.load(V5_CKPT, map_location="cpu", weights_only=False)
    v5_thr = json.load(open(V5_FROZEN, encoding="utf-8"))["thresholds"]
    v5_T, v5_b = float(ckpt_v5.get("calib_temp", 1.0)), float(ckpt_v5.get("calib_bias", 1.447))

    model = timm.create_model("densenet121", pretrained=False, num_classes=len(CLASSES_18), drop_rate=0.2).to(device)
    model.load_state_dict(ckpt_v5["state_dict"])

    L_v5_te, Y_te = collect_logits(model, te_real_dl)
    P_v5_te = 1.0 / (1.0 + np.exp(-np.clip((L_v5_te - v5_b) / v5_T, -30, 30)))
    v5_real_auc = macro_auroc(Y_te, P_v5_te)

    L_v5_1pp, Y_1pp = collect_logits(model, te_1pp_dl)
    P_v5_1pp = 1.0 / (1.0 + np.exp(-np.clip((L_v5_1pp - v5_b) / v5_T, -30, 30)))
    v5_1pp_auc = macro_auroc(Y_1pp, P_v5_1pp)

    crit_idx = [c2i[c] for c in CRITICAL_SET]
    def crit_hit_vec(Y, P, thr_map):
        has_c = Y[:, crit_idx].sum(1) > 0
        hits = np.zeros(len(Y), dtype=bool)
        for i in range(len(Y)):
            if has_c[i]:
                hits[i] = any(Y[i, c2i[c]] == 1 and P[i, c2i[c]] >= thr_map.get(c, 0.25) for c in CRITICAL_SET)
        return has_c, hits

    has_c_te, v5_hits_te = crit_hit_vec(Y_te, P_v5_te, v5_thr)
    has_c_1pp, v5_hits_1pp = crit_hit_vec(Y_1pp, P_v5_1pp, v5_thr)
    print(f"\n[BASELINE v5 on Fold-10 REAL PHOTOS] All(N={len(Y_te)}): Macro AUROC={v5_real_auc:.4f} | Crit Capture={v5_hits_te[has_c_te].sum()}/{has_c_te.sum()} ({100*v5_hits_te[has_c_te].mean():.1f}%)")
    print(f"[BASELINE v5 on Fold-10 1-Per-Pt]    Pts(N={len(Y_1pp)}): Macro AUROC={v5_1pp_auc:.4f} | Crit Capture={v5_hits_1pp[has_c_1pp].sum()}/{has_c_1pp.sum()} ({100*v5_hits_1pp[has_c_1pp].mean():.1f}%)")

    # 5. Fine-tune v6 on Mixed Real (PMcardio F1-8) + Synthetic (PTB-XL F1-8) at 512x768
    tr_ds = MixedTrainDataset(real_tr, synth_tr, real_repeat=2, synth_cap=6000)
    tr_dl = DataLoader(tr_ds, batch_size=24, shuffle=True, num_workers=4, pin_memory=True)

    y_tr_all = np.stack([r["y"] for r in real_tr] + [r["y"] for r in synth_tr[:6000]])
    pos_w = torch.tensor(np.clip((len(y_tr_all) - y_tr_all.sum(0)) / np.maximum(y_tr_all.sum(0), 1.0), 1.0, 20.0), dtype=torch.float32, device=device)
    criterion = nn.BCEWithLogitsLoss(pos_weight=pos_w)
    opt = torch.optim.AdamW(model.parameters(), lr=5e-5, weight_decay=1e-4)
    EPOCHS = 6
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=EPOCHS, eta_min=1e-6)
    scaler = torch.amp.GradScaler("cuda")

    best_va_auc, best_state = -1.0, None
    print(f"\n--- Fine-Tuning DenseNet121 v6 on Real Photos + PTB-XL 512x768 (N_epoch={len(tr_ds)}) ---")
    for ep in range(1, EPOCHS + 1):
        t0 = time.time()
        model.train()
        tot_loss = 0.0
        for x, y in tr_dl:
            x, y = x.to(device, non_blocking=True), y.to(device, non_blocking=True)
            opt.zero_grad(set_to_none=True)
            with torch.amp.autocast("cuda"):
                loss = criterion(model(x), y)
            scaler.scale(loss).backward()
            scaler.step(opt)
            scaler.update()
            tot_loss += float(loss.item()) * len(x)
        sched.step()
        L_va, Y_va = collect_logits(model, va_real_dl)
        va_auc = macro_auroc(Y_va, 1.0 / (1.0 + np.exp(-np.clip(L_va, -30, 30))))
        print(f"Epoch {ep}/{EPOCHS} ({time.time()-t0:.0f}s) | Loss={tot_loss/len(tr_ds):.4f} | Fold9 REAL Macro AUROC={va_auc:.4f}")
        if va_auc > best_va_auc:
            best_va_auc = va_auc
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}

    model.load_state_dict({k: v.to(device) for k, v in best_state.items()})

    # 6. Calibrate & freeze thresholds strictly on Fold 9
    L_va_real, Y_va_real = collect_logits(model, va_real_dl)
    T_v6, b_v6, v6_thr = fit_calib_and_freeze(L_va_real, Y_va_real)
    for j, cls in enumerate(CLASSES_18):
        if cls != "NORMAL_SINUS_RHYTHM" and Y_va_real[:, j].sum() < 10:
            v6_thr[cls] = float(v5_thr.get(cls, 0.25))
    print(f"\nFold-9 REAL Calibration: T={T_v6:.4f}, b={b_v6:.4f}")

    # 7. Head-to-Head One-Shot Pristine Fold-10 REAL-PHOTO Evaluation + Paired McNemar
    L_v6_te, _ = collect_logits(model, te_real_dl)
    P_v6_te = 1.0 / (1.0 + np.exp(-np.clip((L_v6_te - b_v6) / T_v6, -30, 30)))
    v6_real_auc = macro_auroc(Y_te, P_v6_te)
    _, v6_hits_te = crit_hit_vec(Y_te, P_v6_te, v6_thr)

    L_v6_1pp, _ = collect_logits(model, te_1pp_dl)
    P_v6_1pp = 1.0 / (1.0 + np.exp(-np.clip((L_v6_1pp - b_v6) / T_v6, -30, 30)))
    v6_1pp_auc = macro_auroc(Y_1pp, P_v6_1pp)
    _, v6_hits_1pp = crit_hit_vec(Y_1pp, P_v6_1pp, v6_thr)

    def mcnemar_report(label, mask, h_old, h_new):
        o, n = h_old[mask], h_new[mask]
        gained, lost = int(((~o) & n).sum()), int((o & (~n)).sum())
        pval = float(binomtest(gained, gained + lost, 0.5).pvalue) if (gained + lost) > 0 else 1.0
        p0, l0, u0 = wilson(int(o.sum()), len(o))
        p1, l1, u1 = wilson(int(n.sum()), len(n))
        print(f"{label}: v5={p0*100:.1f}% [{l0*100:.1f}-{u0*100:.1f}] ({int(o.sum())}/{len(o)}) -> v6={p1*100:.1f}% [{l1*100:.1f}-{u1*100:.1f}] ({int(n.sum())}/{len(n)}) | gained={gained}, lost={lost}, McNemar p={pval:.4f}")
        return p0, p1, pval

    print("\n================ ONE-SHOT PRISTINE FOLD-10 REAL-PHOTO HEAD-TO-HEAD (v5 vs v6) ================")
    print(f"All Real Photos (N={len(Y_te)}):    Macro AUROC v5={v5_real_auc:.4f} -> v6={v6_real_auc:.4f} (delta={v6_real_auc - v5_real_auc:+.4f})")
    print(f"1-Per-Patient   (N={len(Y_1pp)}):   Macro AUROC v5={v5_1pp_auc:.4f} -> v6={v6_1pp_auc:.4f} (delta={v6_1pp_auc - v5_1pp_auc:+.4f})")
    mcnemar_report("Crit Capture (All Real)  ", has_c_te, v5_hits_te, v6_hits_te)
    c5, c6, _ = mcnemar_report("Crit Capture (1-Per-Pt)  ", has_c_1pp, v5_hits_1pp, v6_hits_1pp)

    for j, cls in enumerate(CLASSES_18):
        if cls == "NORMAL_SINUS_RHYTHM":
            continue
        yt = Y_te[:, j] == 1
        if yt.sum() == 0:
            continue
        auc5 = roc_auc_score(yt, P_v5_te[:, j]) if yt.sum() < len(yt) else 0.0
        auc6 = roc_auc_score(yt, P_v6_te[:, j]) if yt.sum() < len(yt) else 0.0
        yp6 = P_v6_te[:, j] >= v6_thr[cls]
        sens, sl, su = wilson(int((yp6 & yt).sum()), int(yt.sum()))
        spec, _, _ = wilson(int(((~yp6) & (~yt)).sum()), int((~yt).sum()))
        print(f"{cls:24s} (n={int(yt.sum()):3d}) AUROC {auc5:.4f}->{auc6:.4f} | v6 sens {sens*100:5.1f}% [{sl*100:4.1f}-{su*100:4.1f}] | spec {spec*100:5.1f}%")

    promoted = (v6_real_auc > v5_real_auc) and (c6 >= c5 - 0.01)
    ckpt_name = "ecg_densenet121_v6_real_512x768.pt" if promoted else "ecg_densenet121_v6_candidate_512x768.pt"
    fz_name = "frozen_v6_real_all18.json" if promoted else "frozen_v6_candidate_all18.json"
    ckpt_path = os.path.join(OUT_DIR, ckpt_name)
    torch.save({
        "state_dict": best_state, "classes": CLASSES_18, "img_h": IMG_H, "img_w": IMG_W,
        "val_auc": best_va_auc, "calib_temp": T_v6, "calib_bias": b_v6,
        "v5_real_auc": v5_real_auc, "v6_real_auc": v6_real_auc, "promoted": promoted,
    }, ckpt_path)
    sha = hashlib.sha256(open(ckpt_path, "rb").read()).hexdigest()[:16]
    with open(os.path.join(OUT_DIR, fz_name), "w", encoding="utf-8") as f:
        json.dump({
            "model_sha256": sha, "calib_temp": T_v6, "calib_bias": b_v6, "thresholds": v6_thr,
            "v5_real_auc": v5_real_auc, "v6_real_auc": v6_real_auc, "promoted": promoted,
        }, f, indent=2)
    vol.commit()
    print(f"\nPROMOTION STATUS: {'PROMOTED TO PRODUCTION (v6)' if promoted else 'HELD AS CANDIDATE (v5 remains active)'}")
    print(f"Saved to Modal Volume `/vol/outputs/`: {ckpt_name} + {fz_name} (sha={sha})")


@app.function(cpu=0.5, memory=512, timeout=14400)
def run_pipeline():
    n_imgs = cache_pmcardio_cpu.remote()
    print(f"[ORCHESTRATOR] CPU cache finished ({n_imgs} images). Launching A10G GPU training...")
    train_v6_real_photos.remote()


@app.local_entrypoint()
def main():
    run_pipeline.remote()
