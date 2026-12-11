"""
Code Blue ECG — v4 ONNX Runtime Specialist Adapter (STEMI/NSTEMI + QT/Long-QT)
Drop-in module for hf_ecg_space/modal_app.py and Cloud Run serving.
Gracefully returns None for any v4 model file not yet present in models_dir.
"""
import json
import os
from typing import Any, Dict, Optional

import cv2
import numpy as np
import onnxruntime as ort

IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)
LEADS_12 = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]


def _sigmoid(x: np.ndarray) -> np.ndarray:
    return 1.0 / (1.0 + np.exp(-np.clip(x, -20.0, 20.0)))


def _ort_session(path: str, threads: int = 4) -> ort.InferenceSession:
    so = ort.SessionOptions()
    so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    so.intra_op_num_threads = threads
    return ort.InferenceSession(path, sess_options=so, providers=["CPUExecutionProvider"])


def _prep_clean_ink(img_bgr: np.ndarray, img_h: int, img_w: int) -> np.ndarray:
    """Exact serve-parity clean-ink normalizer matching v4 training scripts."""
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
    x = ((rgb - IMAGENET_MEAN) / IMAGENET_STD).transpose(2, 0, 1).astype(np.float32)
    return x[None, :, :, :]


class CodeBlueV4SpecialistEngine:
    def __init__(self, models_dir: str = "/vol/models_v4", threads: int = 4):
        self.models_dir = models_dir
        self.st_sess: Optional[ort.InferenceSession] = None
        self.st_meta: Optional[Dict[str, Any]] = None
        self.qt_sess: Optional[ort.InferenceSession] = None
        self.qt_meta: Optional[Dict[str, Any]] = None

        st_onnx = os.path.join(models_dir, "codeblue_v4_stemi_nstemi_fp32.onnx")
        st_rep = os.path.join(models_dir, "v4_stemi_nstemi_report.json")
        if os.path.exists(st_onnx) and os.path.exists(st_rep):
            self.st_sess = _ort_session(st_onnx, threads)
            with open(st_rep) as f:
                self.st_meta = json.load(f)

        qt_onnx = os.path.join(models_dir, "codeblue_v4_qt_specialist_fp32.onnx")
        qt_rep = os.path.join(models_dir, "v4_qt_specialist_report.json")
        if os.path.exists(qt_onnx) and os.path.exists(qt_rep):
            self.qt_sess = _ort_session(qt_onnx, threads)
            with open(qt_rep) as f:
                self.qt_meta = json.load(f)

    def predict_stemi_nstemi(self, img_bgr: np.ndarray) -> Optional[Dict[str, Any]]:
        if self.st_sess is None or self.st_meta is None:
            return None
        x = _prep_clean_ink(img_bgr, int(self.st_meta["img_h"]), int(self.st_meta["img_w"]))
        lg, st_mm, t_mv = self.st_sess.run(None, {"image": x})
        heads = self.st_meta["heads"]
        pa = self.st_meta.get("platt_a", {})
        pb = self.st_meta.get("platt_b", {})
        thrs = self.st_meta.get("thresholds", {})

        probs: Dict[str, float] = {}
        fired = []
        for i, h in enumerate(heads):
            z = float(pa.get(h, 1.0)) * float(lg[0][i]) + float(pb.get(h, 0.0))
            p = float(_sigmoid(np.array(z)))
            probs[h] = round(p, 4)
            if p >= float(thrs.get(h, 0.5)):
                fired.append(h)

        return {
            "probs_v4_stemi": probs,
            "fired_v4_stemi": fired,
            "st_j60_mm_v4": {ld: round(float(st_mm[0][i]), 3) for i, ld in enumerate(LEADS_12)},
            "t_amp_mv_v4": {ld: round(float(t_mv[0][i]), 3) for i, ld in enumerate(LEADS_12)},
        }

    def predict_qt(self, img_bgr: np.ndarray) -> Optional[Dict[str, Any]]:
        if self.qt_sess is None or self.qt_meta is None:
            return None
        x = _prep_clean_ink(img_bgr, int(self.qt_meta["img_h"]), int(self.qt_meta["img_w"]))
        reg_norm, logvar, cls_lg = self.qt_sess.run(None, {"image": x})
        mean = np.array(self.qt_meta["reg_mean"], dtype=np.float32)
        std = np.array(self.qt_meta["reg_std"], dtype=np.float32)
        reg = reg_norm[0] * std + mean
        sigma_qtcf = float(np.sqrt(np.exp(float(logvar[0][0]))) * std[2])

        platt = self.qt_meta.get("platt", {})
        thrs = self.qt_meta.get("thresholds", {})
        p480 = float(_sigmoid(np.array(platt["LQT_480"]["a"] * cls_lg[0][0] + platt["LQT_480"]["b"])))
        p500 = float(_sigmoid(np.array(platt["LQT_500"]["a"] * cls_lg[0][1] + platt["LQT_500"]["b"])))
        max_sigma = float(self.qt_meta.get("max_reliable_sigma_ms", 22.0))
        qtc_reliable = bool(sigma_qtcf <= max_sigma)

        return {
            "qt_ms": round(float(reg[0]), 1),
            "qtc_bazett_ms": round(float(reg[1]), 1),
            "qtc_fridericia_ms": round(float(reg[2]), 1),
            "hr_bpm": round(float(reg[3]), 1),
            "qrs_ms": round(float(reg[4]), 1),
            "qtc_sigma_ms": round(sigma_qtcf, 1),
            "qtc_reliable": qtc_reliable,
            "p_long_qt_480": round(p480, 4),
            "p_long_qt_500": round(p500, 4),
            "long_qt_480_fired": bool(qtc_reliable and p480 >= float(thrs.get("LQT_480", 0.70))),
            "long_qt_500_fired": bool(qtc_reliable and p500 >= float(thrs.get("LQT_500", 0.75))),
        }
