#!/usr/bin/env python3
"""
Code Blue ECG v6.2 — Real-ECG Production Gate Benchmark
Evaluates newly trained INT8 ONNX models:
  1. rare_er_v62_int8.onnx
  2. low_n_v62_int8.onnx
  3. codeblue_v42_arrest_12lead_int8.onnx

Usage:
  # 1) Labeled subfolders (e.g., real_ecgs/STEMI/*.jpg, real_ecgs/NSR/*.png):
  python benchmark_v62_onnx.py --models-dir F:\\codeblue-sounds\\v62_colab_outputs --real-dir F:\\real_ecgs

  # 2) Quick ad-hoc folder of real ECG images (prints Top-3 per image + saves CSV):
  python benchmark_v62_onnx.py --models-dir F:\\codeblue-sounds\\v62_colab_outputs --real-dir F:\\test_images --unlabeled
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
import time
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
from PIL import Image

try:
    import onnxruntime as ort
except ImportError:
    print("ERROR: onnxruntime is not installed. Run: pip install onnxruntime pillow numpy scikit-learn")
    sys.exit(1)

try:
    from sklearn.metrics import roc_auc_score
    HAS_SKLEARN = True
except ImportError:
    HAS_SKLEARN = False

IMG_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32).reshape(1, 3, 1, 1)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32).reshape(1, 3, 1, 1)

# Fallback class lists matching the Colab & Kaggle v6.2 notebooks if *_meta.json is absent
DEFAULT_CLASSES: Dict[str, List[str]] = {
    "rare_er_v62_int8.onnx": [
        "NORMAL_SINUS_RHYTHM",
        "BRUGADA_TYPE_1",
        "LONG_QT_CRITICAL",
        "DE_WINTER_T_WAVES",
        "WELLENS_SYNDROME",
        "HYPERKALEMIA_SEVERE",
        "PRE_EXCITED_AFIB",
        "COMPLETE_HEART_BLOCK",
        "ELECTRICAL_ALTERNANS",
    ],
    "low_n_v62_int8.onnx": [
        "NORMAL_SINUS_RHYTHM",
        "MOBITZ_II_AV_BLOCK",
        "HIGH_GRADE_AV_BLOCK",
        "POSTERIOR_STEMI",
        "SGARBOSSA_POSITIVE",
        "TRIFASCICULAR_BLOCK_PATTERN",
        "PACEMAKER_MALFUNCTION",
    ],
    "codeblue_v42_arrest_12lead_int8.onnx": [
        "NORMAL_SINUS_RHYTHM",
        "VFIB_COARSE",
        "VFIB_FINE",
        "TORSADES_DE_POINTES",
        "VT_MONOMORPHIC",
        "ASYSTOLE",
    ],
}

NSR_ALIASES = {"NSR", "NORMAL", "NORMAL_SINUS_RHYTHM", "SINUS_RHYTHM"}


def sigmoid(x: np.ndarray) -> np.ndarray:
    return 1.0 / (1.0 + np.exp(-np.clip(x, -40.0, 40.0)))


def softmax(x: np.ndarray) -> np.ndarray:
    e = np.exp(x - np.max(x, axis=-1, keepdims=True))
    return e / np.sum(e, axis=-1, keepdims=True)


def preprocess_image(img_path: Path, height: int, width: int) -> np.ndarray:
    with Image.open(img_path) as im:
        im = im.convert("RGB").resize((width, height), Image.Resampling.BILINEAR)
        arr = np.asarray(im, dtype=np.float32) / 255.0
    arr = np.transpose(arr, (2, 0, 1))[None, ...]  # (1, 3, H, W)
    return (arr - IMAGENET_MEAN) / IMAGENET_STD


def load_model_bundle(onnx_path: Path) -> Dict:
    sess_opts = ort.SessionOptions()
    sess_opts.intra_op_num_threads = 2
    sess = ort.InferenceSession(str(onnx_path), sess_options=sess_opts, providers=["CPUExecutionProvider"])
    inp = sess.get_inputs()[0]
    out = sess.get_outputs()[0]

    # Infer spatial size from ONNX input shape if fixed, else default 384x512
    shape = inp.shape
    h = int(shape[2]) if len(shape) == 4 and isinstance(shape[2], int) else 384
    w = int(shape[3]) if len(shape) == 4 and isinstance(shape[3], int) else 512

    # Try loading sidecar metadata JSON if present
    classes: Optional[List[str]] = None
    temperature = 1.0
    for cand in [
        onnx_path.with_name(onnx_path.stem.replace("_int8", "") + "_meta.json"),
        onnx_path.with_suffix(".json"),
    ]:
        if cand.exists():
            try:
                meta = json.loads(cand.read_text(encoding="utf-8"))
                if isinstance(meta.get("classes"), list) and meta["classes"]:
                    classes = [str(c) for c in meta["classes"]]
                if isinstance(meta.get("temperature_T"), (int, float)) and meta["temperature_T"] > 0:
                    temperature = float(meta["temperature_T"])
                break
            except Exception:
                pass

    out_dim = out.shape[-1] if isinstance(out.shape[-1], int) else None
    if classes is None:
        classes = DEFAULT_CLASSES.get(onnx_path.name)
    if classes is None or (out_dim is not None and len(classes) != out_dim):
        n = out_dim or (len(classes) if classes else 1)
        classes = [f"CLASS_{i}" for i in range(n)]

    is_multiclass = "arrest" in onnx_path.name.lower()
    return {
        "name": onnx_path.name,
        "path": onnx_path,
        "sess": sess,
        "input_name": inp.name,
        "output_name": out.name,
        "height": h,
        "width": w,
        "classes": classes,
        "temperature": temperature,
        "is_multiclass": is_multiclass,
    }


def collect_images(real_dir: Path, force_unlabeled: bool) -> Tuple[List[Tuple[Path, Optional[str]]], bool]:
    subdirs = [p for p in sorted(real_dir.iterdir()) if p.is_dir()]
    if subdirs and not force_unlabeled:
        items: List[Tuple[Path, Optional[str]]] = []
        for sd in subdirs:
            label = sd.name.strip().upper()
            for f in sorted(sd.rglob("*")):
                if f.is_file() and f.suffix.lower() in IMG_EXTS:
                    items.append((f, label))
        if items:
            return items, True

    flat_items = [
        (f, None)
        for f in sorted(real_dir.rglob("*"))
        if f.is_file() and f.suffix.lower() in IMG_EXTS
    ]
    return flat_items, False


def main() -> None:
    parser = argparse.ArgumentParser(description="Code Blue v6.2 Real-ECG ONNX Benchmark")
    parser.add_argument("--models-dir", required=True, help="Folder containing v6.2 *_int8.onnx files")
    parser.add_argument("--real-dir", required=True, help="Folder of real ECG images (flat or class subfolders)")
    parser.add_argument("--threshold", type=float, default=0.50, help="Positive decision threshold (default: 0.50)")
    parser.add_argument("--unlabeled", action="store_true", help="Force unlabeled Top-3 inspection mode")
    parser.add_argument("--out-csv", default="v62_benchmark_report.csv", help="Output CSV path")
    args = parser.parse_args()

    models_dir = Path(args.models_dir)
    real_dir = Path(args.real_dir)
    if not models_dir.exists():
        print(f"ERROR: models-dir not found: {models_dir}")
        sys.exit(1)
    if not real_dir.exists():
        print(f"ERROR: real-dir not found: {real_dir}")
        sys.exit(1)

    onnx_files = sorted(models_dir.glob("*_int8.onnx"))
    if not onnx_files:
        onnx_files = sorted(models_dir.glob("*.onnx"))
    if not onnx_files:
        print(f"ERROR: No .onnx files found in {models_dir}")
        sys.exit(1)

    bundles = [load_model_bundle(p) for p in onnx_files]
    images, is_labeled = collect_images(real_dir, args.unlabeled)
    if not images:
        print(f"ERROR: No ECG images ({', '.join(sorted(IMG_EXTS))}) found in {real_dir}")
        sys.exit(1)

    print(f"Loaded {len(bundles)} ONNX model(s) | Found {len(images)} real ECG image(s) | Mode: {'LABELED' if is_labeled else 'UNLABELED'}")
    for b in bundles:
        print(f"  - {b['name']} | input=1x3x{b['height']}x{b['width']} | classes={len(b['classes'])} | T={b['temperature']}")

    csv_rows: List[Dict[str, object]] = []

    for b in bundles:
        print(f"\n================ {b['name']} ================")
        latencies_ms: List[float] = []
        y_true_per_class: Dict[str, List[int]] = {c: [] for c in b["classes"]}
        y_prob_per_class: Dict[str, List[float]] = {c: [] for c in b["classes"]}
        nsr_total = 0
        nsr_fp = 0

        for img_path, true_label in images:
            x = preprocess_image(img_path, b["height"], b["width"])
            t0 = time.perf_counter()
            logits = b["sess"].run([b["output_name"]], {b["input_name"]: x})[0][0]
            dt_ms = (time.perf_counter() - t0) * 1000.0
            latencies_ms.append(dt_ms)

            scaled = logits / b["temperature"]
            probs = softmax(scaled) if b["is_multiclass"] else sigmoid(scaled)

            top_idx = np.argsort(probs)[::-1][:3]
            top3_str = " | ".join(f"{b['classes'][i]}:{probs[i]:.3f}" for i in top_idx)

            csv_rows.append({
                "model": b["name"],
                "image": str(img_path.relative_to(real_dir)),
                "true_label": true_label or "",
                "top1_class": b["classes"][top_idx[0]],
                "top1_prob": round(float(probs[top_idx[0]]), 4),
                "top3": top3_str,
                "latency_ms": round(dt_ms, 1),
            })

            if not is_labeled:
                print(f"  [{dt_ms:5.1f}ms] {img_path.name:32s} -> {top3_str}")
            else:
                norm_true = "NORMAL_SINUS_RHYTHM" if true_label in NSR_ALIASES else (true_label or "")
                if norm_true == "NORMAL_SINUS_RHYTHM":
                    nsr_total += 1
                    non_nsr_max = max(
                        (float(probs[i]) for i, c in enumerate(b["classes"]) if c not in NSR_ALIASES),
                        default=0.0,
                    )
                    if non_nsr_max >= args.threshold:
                        nsr_fp += 1
                for i, c in enumerate(b["classes"]):
                    y_true_per_class[c].append(1 if norm_true == c else 0)
                    y_prob_per_class[c].append(float(probs[i]))

        mean_ms = float(np.mean(latencies_ms))
        p95_ms = float(np.percentile(latencies_ms, 95))
        print(f"Latency: mean={mean_ms:.1f} ms | p95={p95_ms:.1f} ms")

        if is_labeled:
            aucs: List[float] = []
            recalls: List[float] = []
            for c in b["classes"]:
                yt = np.array(y_true_per_class[c])
                yp = np.array(y_prob_per_class[c])
                pos = int(yt.sum())
                if pos == 0:
                    continue
                tp = int(((yp >= args.threshold) & (yt == 1)).sum())
                rec = tp / pos
                recalls.append(rec)
                auc_str = "N/A"
                if HAS_SKLEARN and pos < len(yt):
                    auc = float(roc_auc_score(yt, yp))
                    aucs.append(auc)
                    auc_str = f"{auc:.4f}"
                print(f"  {c:30s} | n={pos:3d} | Recall@{args.threshold:.2f}={rec*100:5.1f}% | AUROC={auc_str}")

            nsr_fpr = (nsr_fp / nsr_total) if nsr_total > 0 else 0.0
            mean_rec = float(np.mean(recalls)) if recalls else 0.0
            macro_auc = float(np.mean(aucs)) if aucs else 0.0
            print(f"Summary -> Macro AUROC: {macro_auc:.4f} | Mean Recall: {mean_rec*100:.1f}% | NSR FP Rate: {nsr_fpr*100:.1f}% ({nsr_fp}/{nsr_total})")

            gate_ok = (nsr_fpr <= 0.05) and (mean_rec >= 0.85 or not recalls) and (p95_ms <= 250.0)
            print("PRODUCTION GATE:", "PASS (Safe for Shadow/Canary)" if gate_ok else "HOLD (Needs Real-ECG Fine-Tuning before Production)")

    out_csv = Path(args.out_csv)
    with out_csv.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=["model", "image", "true_label", "top1_class", "top1_prob", "top3", "latency_ms"])
        writer.writeheader()
        writer.writerows(csv_rows)
    print(f"\nSaved detailed CSV report -> {out_csv.resolve()}")


if __name__ == "__main__":
    main()
