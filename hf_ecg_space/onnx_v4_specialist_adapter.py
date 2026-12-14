"""
Code Blue ECG — v4 ONNX Runtime Specialist Adapter
(1) STEMI / NSTEMI / Mimics + Per-Lead ST(J+60) & T-amp Specialist
(2) QT / QTcF / Uncertainty (sigma) / Long-QT Specialist
(3) Rhythm / AV-Block / Conduction Specialist (Chapman-Shaoxing-Ningbo 18 heads)

Drop-in module for hf_ecg_space/modal_app.py and Cloud Run serving.
Gracefully returns None for any v4 model file not yet present in models_dir.
"""
import json
import os
from typing import Any, Dict, List, Optional

import cv2
import numpy as np
import onnxruntime as ort

IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)
LEADS_12 = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]


def _sigmoid(x: float) -> float:
    z = float(np.clip(float(x), -30.0, 30.0))
    return float(1.0 / (1.0 + np.exp(-z)))


def _ort_session(path: str, threads: int = 2) -> ort.InferenceSession:
    so = ort.SessionOptions()
    so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    so.intra_op_num_threads = threads
    return ort.InferenceSession(path, sess_options=so, providers=["CPUExecutionProvider"])


def _prep_clean_ink(img_bgr: np.ndarray, img_h: int, img_w: int) -> np.ndarray:
    """Exact serve-parity clean-ink normalizer matching all v4 training scripts."""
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


def _st_territory_corroboration(st_map: Dict[str, float]) -> Dict[str, bool]:
    """Check anatomical contiguous ST elevation/depression from v4's own st_j60_mm head."""
    def _v(ld: str) -> float:
        return float(st_map.get(ld, 0.0))

    ant_hits = sum(1 for ld in ("V1", "V2", "V3", "V4") if _v(ld) >= (1.5 if ld in ("V2", "V3") else 1.0))
    inf_hits = sum(1 for ld in ("II", "III", "aVF") if _v(ld) >= 0.85)
    inf_recip = sum(1 for ld in ("I", "aVL") if _v(ld) <= -0.5)
    lat_hits = sum(1 for ld in ("I", "aVL", "V5", "V6") if _v(ld) >= 0.85)
    post_dep = sum(1 for ld in ("V1", "V2", "V3") if _v(ld) <= -0.8)

    return {
        "ACUTE_STEMI_ANTERIOR": ant_hits >= 2,
        "ACUTE_STEMI_INFERIOR": (inf_hits >= 2) or (inf_hits >= 1 and max(_v("II"), _v("III"), _v("aVF")) >= 1.2 and inf_recip >= 1),
        "ACUTE_STEMI_LATERAL": lat_hits >= 2,
        "ACUTE_STEMI_POSTERIOR": post_dep >= 2,
    }


class CodeBlueV4SpecialistEngine:
    def __init__(self, models_dir: str = "/vol/models_v4", threads: int = 2):
        self.models_dir = models_dir
        self.st_sess: Optional[ort.InferenceSession] = None
        self.st_meta: Optional[Dict[str, Any]] = None
        self.qt_sess: Optional[ort.InferenceSession] = None
        self.qt_meta: Optional[Dict[str, Any]] = None
        self.rhy_sess: Optional[ort.InferenceSession] = None
        self.rhy_meta: Optional[Dict[str, Any]] = None

        st_onnx = os.path.join(models_dir, "codeblue_v4_stemi_nstemi_fp32.onnx")
        st_rep = os.path.join(models_dir, "v4_stemi_nstemi_report.json")
        if os.path.exists(st_onnx) and os.path.exists(st_rep):
            self.st_sess = _ort_session(st_onnx, threads)
            with open(st_rep, "r", encoding="utf-8") as f:
                self.st_meta = json.load(f)

        qt_onnx = os.path.join(models_dir, "codeblue_v4_qt_specialist_fp32.onnx")
        qt_rep = os.path.join(models_dir, "v4_qt_specialist_report.json")
        if os.path.exists(qt_onnx) and os.path.exists(qt_rep):
            self.qt_sess = _ort_session(qt_onnx, threads)
            with open(qt_rep, "r", encoding="utf-8") as f:
                self.qt_meta = json.load(f)

        rhy_onnx = os.path.join(models_dir, "codeblue_v4_rhythm_conduction_fp32.onnx")
        rhy_rep = os.path.join(models_dir, "v4_rhythm_conduction_report.json")
        if os.path.exists(rhy_onnx) and os.path.exists(rhy_rep):
            self.rhy_sess = _ort_session(rhy_onnx, threads)
            with open(rhy_rep, "r", encoding="utf-8") as f:
                self.rhy_meta = json.load(f)

        # (4) Code Blue v5 Rare-ER Specialist (ConvNeXt-Tiny 448x672, 10 heads)
        self.rare_sess: Optional[ort.InferenceSession] = None
        self.rare_meta: Optional[Dict[str, Any]] = None
        rare_candidates = [
            (os.path.join(models_dir, "codeblue_v5_rare_er_fp32.onnx"), os.path.join(models_dir, "v5_rare_er_report.json")),
            ("/vol/models_v5/codeblue_v5_rare_er_fp32.onnx", "/vol/models_v5/v5_rare_er_report.json"),
            ("/vol/codeblue_v5_rare_er_fp32.onnx", "/vol/v5_rare_er_report.json"),
        ]
        for r_onnx, r_rep in rare_candidates:
            if os.path.exists(r_onnx):
                self.rare_sess = _ort_session(r_onnx, threads)
                if os.path.exists(r_rep):
                    with open(r_rep, "r", encoding="utf-8") as f:
                        self.rare_meta = json.load(f)
                else:
                    # Embedded verified Colab calibration fallback if JSON wasn't copied alongside ONNX
                    self.rare_meta = {
                        "img_h": 448,
                        "img_w": 672,
                        "heads": [
                            "BRUGADA_TYPE_1", "DE_WINTER_T_WAVES", "HYPERKALEMIA", "ACUTE_PERICARDITIS",
                            "VENTRICULAR_TACHYCARDIA", "WELLENS_SYNDROME", "ACUTE_STEMI_POSTERIOR",
                            "SINUS_BRADYCARDIA", "PVC_ECTOPY", "PURE_NSR",
                        ],
                        "platt_a": {
                            "BRUGADA_TYPE_1": 1.1279, "DE_WINTER_T_WAVES": 1.09133, "HYPERKALEMIA": 1.11511,
                            "ACUTE_PERICARDITIS": 1.21497, "VENTRICULAR_TACHYCARDIA": 0.75036, "WELLENS_SYNDROME": 1.0194,
                            "ACUTE_STEMI_POSTERIOR": 0.74784, "SINUS_BRADYCARDIA": 0.84993, "PVC_ECTOPY": 0.76088, "PURE_NSR": 0.92659,
                        },
                        "platt_b": {
                            "BRUGADA_TYPE_1": -0.13974, "DE_WINTER_T_WAVES": -0.12828, "HYPERKALEMIA": -4.26279,
                            "ACUTE_PERICARDITIS": -2.92155, "VENTRICULAR_TACHYCARDIA": -2.0433, "WELLENS_SYNDROME": -1.98651,
                            "ACUTE_STEMI_POSTERIOR": -1.82527, "SINUS_BRADYCARDIA": -1.33665, "PVC_ECTOPY": -1.63687, "PURE_NSR": -1.11508,
                        },
                        "thresholds": {
                            "BRUGADA_TYPE_1": 0.35, "DE_WINTER_T_WAVES": 0.35, "HYPERKALEMIA": 0.35,
                            "ACUTE_PERICARDITIS": 0.35, "VENTRICULAR_TACHYCARDIA": 0.35, "WELLENS_SYNDROME": 0.35,
                            "ACUTE_STEMI_POSTERIOR": 0.35, "SINUS_BRADYCARDIA": 0.35, "PVC_ECTOPY": 0.35, "PURE_NSR": 0.5015,
                        },
                    }
                break

        # (5) Code Blue v5.3 Chamber & Voltage Specialist (ConvNeXt-Small 448x672, 7 heads; 4 accepted)
        self.cv_sess: Optional[ort.InferenceSession] = None
        self.cv_meta: Optional[Dict[str, Any]] = None
        cv_candidates = [
            (os.path.join(models_dir, "codeblue_v5_chamber_voltage_fp32.onnx"), os.path.join(models_dir, "v5_chamber_voltage_report.json")),
            ("/vol/models_v5/codeblue_v5_chamber_voltage_fp32.onnx", "/vol/models_v5/v5_chamber_voltage_report.json"),
            ("/vol/codeblue_v5_chamber_voltage_fp32.onnx", "/vol/v5_chamber_voltage_report.json"),
        ]
        for cv_onnx, cv_rep in cv_candidates:
            if os.path.exists(cv_onnx):
                self.cv_sess = _ort_session(cv_onnx, threads)
                if os.path.exists(cv_rep):
                    with open(cv_rep, "r", encoding="utf-8") as f:
                        self.cv_meta = json.load(f)
                else:
                    self.cv_meta = {
                        "img_size": [448, 672],
                        "heads": ["LAE", "RAE", "LOW_VOLTAGE", "VENTRICULAR_TRIGEMINY", "LONG_QT", "IVCD", "PURE_NSR"],
                        "platt_a": {"LAE": 0.49368, "RAE": 0.87751, "LOW_VOLTAGE": 0.65983, "VENTRICULAR_TRIGEMINY": 0.56, "LONG_QT": 0.4539, "IVCD": 0.66943, "PURE_NSR": 1.03693},
                        "platt_b": {"LAE": -1.68785, "RAE": -0.68328, "LOW_VOLTAGE": -0.49192, "VENTRICULAR_TRIGEMINY": -2.10946, "LONG_QT": -0.85936, "IVCD": -1.22621, "PURE_NSR": 1.07015},
                        "thresholds": {"LAE": 0.52, "RAE": 0.24, "LOW_VOLTAGE": 0.5, "VENTRICULAR_TRIGEMINY": 0.15, "LONG_QT": 0.42, "IVCD": 0.54, "PURE_NSR": 0.47},
                    }
                break

    def status(self) -> Dict[str, bool]:
        return {
            "stemi_nstemi": self.st_sess is not None,
            "qt_specialist": self.qt_sess is not None,
            "rhythm_conduction": self.rhy_sess is not None,
            "rare_er_v5": self.rare_sess is not None,
            "chamber_voltage_v5": self.cv_sess is not None,
        }

    def any_loaded(self) -> bool:
        return any(self.status().values())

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
        for i, h in enumerate(heads):
            z = float(pa.get(h, 1.0)) * float(lg[0][i]) + float(pb.get(h, 0.0))
            probs[h] = round(_sigmoid(z), 4)

        st_j60_map = {ld: round(float(st_mm[0][i]), 3) for i, ld in enumerate(LEADS_12)}
        t_amp_map = {ld: round(float(t_mv[0][i]), 3) for i, ld in enumerate(LEADS_12)}
        corrob = _st_territory_corroboration(st_j60_map)

        p_nsr = probs.get("PURE_NSR", 0.0)
        p_lbbb = probs.get("MIMIC_LBBB", 0.0)
        p_lvh = probs.get("MIMIC_LVH_STRAIN", 0.0)
        strong_mimic = (p_lbbb >= 0.65) or (p_lvh >= 0.70)

        fired: List[str] = []
        corroborated_territories: List[str] = []
        stemi_heads = {
            "ACUTE_STEMI_ANTERIOR",
            "ACUTE_STEMI_INFERIOR",
            "ACUTE_STEMI_LATERAL",
            "ACUTE_STEMI_POSTERIOR",
        }

        for h in heads:
            p = probs[h]
            thr = float(thrs.get(h, 0.5))
            if h in stemi_heads:
                has_st_support = corrob.get(h, False)
                if has_st_support:
                    corroborated_territories.append(h)
                if p_nsr >= 0.70 and not (p >= 0.60 and has_st_support):
                    continue
                if strong_mimic and not (p >= 0.55 and has_st_support):
                    continue
                if h == "ACUTE_STEMI_INFERIOR":
                    # Fold-10 AUC is 0.9790 but small Fold-9 N compressed Platt intercept (-2.80);
                    # rescue with contiguous inferior ST elevation corroboration when NSR is low.
                    if p >= thr or (p >= 0.06 and has_st_support and p_nsr < 0.40):
                        fired.append(h)
                else:
                    # Tighten combined 4-territory STEMI FPR below 1.0% by requiring either
                    # higher standalone probability (>=0.35) or ST-head anatomical corroboration.
                    if (p >= max(thr, 0.35) and p_nsr < 0.55) or (p >= thr and has_st_support and p_nsr < 0.55):
                        fired.append(h)
            else:
                if p >= thr:
                    fired.append(h)

        return {
            "probs_v4_stemi": probs,
            "fired_v4_stemi": fired,
            "stemi_corroborated_territories": corroborated_territories,
            "st_j60_mm_v4": st_j60_map,
            "t_amp_mv_v4": t_amp_map,
        }

    def predict_qt(self, img_bgr: np.ndarray) -> Optional[Dict[str, Any]]:
        if self.qt_sess is None or self.qt_meta is None:
            return None
        x = _prep_clean_ink(img_bgr, int(self.qt_meta["img_h"]), int(self.qt_meta["img_w"]))
        reg_norm, logvar, cls_lg = self.qt_sess.run(None, {"image": x})
        mean = np.array(self.qt_meta["reg_mean"], dtype=np.float32)
        std = np.array(self.qt_meta["reg_std"], dtype=np.float32)
        reg = reg_norm[0] * std + mean
        sigma_qtcf = float(np.sqrt(np.exp(float(np.clip(logvar[0][0], -10.0, 6.0)))) * std[2])

        platt = self.qt_meta.get("platt", {})
        thrs = self.qt_meta.get("thresholds", {})
        p480 = _sigmoid(float(platt["LQT_480"]["a"]) * float(cls_lg[0][0]) + float(platt["LQT_480"]["b"]))
        p500 = _sigmoid(float(platt["LQT_500"]["a"]) * float(cls_lg[0][1]) + float(platt["LQT_500"]["b"]))
        max_sigma = float(self.qt_meta.get("max_reliable_sigma_ms", 22.0))
        qtc_reliable = bool(sigma_qtcf <= max_sigma)
        qtcf_ms = float(reg[2])

        # Self-consistency between 7.67ms-MAE QTcF regression and Platt-calibrated LQT heads
        lqt480_fired = bool(qtc_reliable and p480 >= float(thrs.get("LQT_480", 0.20)) and qtcf_ms >= 460.0)
        lqt500_fired = bool(qtc_reliable and p500 >= float(thrs.get("LQT_500", 0.20)) and qtcf_ms >= 485.0)

        return {
            "qt_ms": round(float(reg[0]), 1),
            "qtc_bazett_ms": round(float(reg[1]), 1),
            "qtc_fridericia_ms": round(qtcf_ms, 1),
            "hr_bpm": round(float(reg[3]), 1),
            "qrs_ms": round(float(reg[4]), 1),
            "qtc_sigma_ms": round(sigma_qtcf, 1),
            "qtc_reliable": qtc_reliable,
            "p_long_qt_480": round(p480, 4),
            "p_long_qt_500": round(p500, 4),
            "long_qt_480_fired": lqt480_fired,
            "long_qt_500_fired": lqt500_fired,
        }

    def predict_rhythm_conduction(
        self,
        img_bgr: np.ndarray,
        p_nsr_external: Optional[float] = None,
    ) -> Optional[Dict[str, Any]]:
        if self.rhy_sess is None or self.rhy_meta is None:
            return None
        x = _prep_clean_ink(img_bgr, int(self.rhy_meta["img_h"]), int(self.rhy_meta["img_w"]))
        (lg,) = self.rhy_sess.run(None, {"image": x})
        heads = self.rhy_meta["heads"]
        pa = self.rhy_meta.get("platt_a", {})
        pb = self.rhy_meta.get("platt_b", {})
        thrs = self.rhy_meta.get("thresholds", {})

        # Calibrated clinical floors derived from Chapman-Ningbo Test Report:
        # - AFib/Flutter have high dataset prior (n_pos=1383 Flutter) -> raise floor to 0.65
        # - PURE_NSR had n_pos=0 in Chapman-Ningbo -> rely on Model 1 PURE_NSR (AUC 0.961) as guard
        # - HIGH_GRADE_OR_MOBITZ_II had strong Platt compression (b=-2.804) -> rescue >= 0.12 with AVB/brady context
        min_floors = {
            "ATRIAL_FIBRILLATION": 0.65,
            "ATRIAL_FLUTTER": 0.65,
            "SVT_NARROW": 0.40,
            "FIRST_DEGREE_AV_BLOCK": 0.40,
            "MOBITZ_I_AV_BLOCK": 0.35,
            "VENTRICULAR_TACHYCARDIA": 0.20,
            "COMPLETE_HEART_BLOCK": 0.25,
            "HIGH_GRADE_OR_MOBITZ_II": 0.25,
            "RBBB": 0.40,
            "LBBB": 0.40,
            "LAFB": 0.40,
            "WPW_PATTERN": 0.40,
            "PACEMAKER_RHYTHM": 0.40,
            "EARLY_REPOLARIZATION": 0.40,
            "PVC_ECTOPY": 0.40,
        }

        probs: Dict[str, float] = {}
        for i, h in enumerate(heads):
            z = float(pa.get(h, 1.0)) * float(lg[0][i]) + float(pb.get(h, 0.0))
            probs[h] = round(_sigmoid(z), 4)

        # Prefer Model 1 PURE_NSR (AUC 0.961, sens 98.9%) because Model 3 PURE_NSR had n_pos=0
        p_nsr_eff = float(p_nsr_external) if p_nsr_external is not None else float(probs.get("PURE_NSR", 0.0))
        fired: List[str] = []
        for h in heads:
            if h in ("PURE_NSR", "SINUS_TACHYCARDIA", "SINUS_BRADYCARDIA"):
                continue
            p = probs[h]
            eff_thr = max(float(thrs.get(h, 0.40)), float(min_floors.get(h, 0.40)))
            if p >= eff_thr:
                fired.append(h)

        # Rescue HIGH_GRADE_OR_MOBITZ_II (AUC 0.9703, Platt b=-2.80429) when brady/AVB corroborates & NSR is low
        p_hg = probs.get("HIGH_GRADE_OR_MOBITZ_II", 0.0)
        if (
            "HIGH_GRADE_OR_MOBITZ_II" not in fired
            and p_hg >= 0.12
            and p_nsr_eff < 0.30
            and (
                probs.get("SINUS_BRADYCARDIA", 0.0) >= 0.30
                or probs.get("COMPLETE_HEART_BLOCK", 0.0) >= 0.12
                or probs.get("MOBITZ_I_AV_BLOCK", 0.0) >= 0.20
                or probs.get("FIRST_DEGREE_AV_BLOCK", 0.0) >= 0.30
            )
        ):
            fired.append("HIGH_GRADE_OR_MOBITZ_II")

        # Strict NSR dominance guard for critical VT/CHB/High-Grade AVB (preserve 0 false CRITICALs)
        if p_nsr_eff >= 0.35:
            fired = [
                h for h in fired
                if h not in ("VENTRICULAR_TACHYCARDIA", "COMPLETE_HEART_BLOCK", "HIGH_GRADE_OR_MOBITZ_II")
                or probs.get(h, 0.0) >= 0.70
            ]

        return {
            "probs_v4_rhythm": probs,
            "fired_v4_rhythm": fired,
            "nsr_guard_p": round(p_nsr_eff, 4),
        }

    def predict_rare_er(
        self,
        img_bgr: np.ndarray,
        p_nsr_external: Optional[float] = None,
    ) -> Optional[Dict[str, Any]]:
        if self.rare_sess is None or self.rare_meta is None:
            return None
        x = _prep_clean_ink(img_bgr, int(self.rare_meta.get("img_h", 448)), int(self.rare_meta.get("img_w", 672)))
        (lg,) = self.rare_sess.run(None, {"image": x})
        heads = self.rare_meta["heads"]
        pa = self.rare_meta.get("platt_a", {})
        pb = self.rare_meta.get("platt_b", {})
        thrs = self.rare_meta.get("thresholds", {})

        probs: Dict[str, float] = {}
        for i, h in enumerate(heads):
            z = float(pa.get(h, 1.0)) * float(lg[0][i]) + float(pb.get(h, 0.0))
            probs[h] = round(_sigmoid(z), 4)

        p_nsr_own = float(probs.get("PURE_NSR", 0.0))
        p_nsr_eff = max(p_nsr_own, float(p_nsr_external)) if p_nsr_external is not None else p_nsr_own

        # Calibrated clinical floors with strict false-CRITICAL suppression
        critical_set = {
            "BRUGADA_TYPE_1", "DE_WINTER_T_WAVES", "HYPERKALEMIA",
            "VENTRICULAR_TACHYCARDIA", "WELLENS_SYNDROME", "ACUTE_STEMI_POSTERIOR",
        }
        min_floors = {
            "BRUGADA_TYPE_1": 0.45,
            "DE_WINTER_T_WAVES": 0.45,
            "HYPERKALEMIA": 0.42,
            "ACUTE_PERICARDITIS": 0.45,
            "VENTRICULAR_TACHYCARDIA": 0.42,
            "WELLENS_SYNDROME": 0.45,
            "ACUTE_STEMI_POSTERIOR": 0.25,  # AUROC 0.9874, compressed Platt b=-1.825
            "SINUS_BRADYCARDIA": 0.45,
            "PVC_ECTOPY": 0.45,
        }

        # Commercial compliance: disable BRUGADA_TYPE_1 neural head (trained on Brugada-HUCA CC BY-SA 4.0).
        # Type-1 Brugada is handled by strict textbook clinical morphology criteria in the hybrid engine.
        probs["BRUGADA_TYPE_1"] = 0.0
        fired: List[str] = []
        for h in heads:
            if h in ("PURE_NSR", "BRUGADA_TYPE_1"):
                continue
            p = probs[h]
            floor = min_floors.get(h, 0.45)
            thr = float(thrs.get(h, 0.35))
            eff_thr = floor if h == "ACUTE_STEMI_POSTERIOR" else max(thr, floor)
            if h in critical_set and p_nsr_eff >= 0.72 and p < 0.75:
                continue
            if h == "ACUTE_STEMI_POSTERIOR" and p_nsr_eff >= 0.45 and p < 0.40:
                continue
            if p >= eff_thr:
                fired.append(h)

        return {
            "probs_v5_rare_er": probs,
            "fired_v5_rare_er": fired,
            "nsr_guard_p": round(p_nsr_eff, 4),
        }

    def predict_chamber_voltage(
        self,
        img_bgr: np.ndarray,
        p_nsr_external: Optional[float] = None,
    ) -> Optional[Dict[str, Any]]:
        if self.cv_sess is None or self.cv_meta is None:
            return None
        img_sz = self.cv_meta.get("img_size", [448, 672])
        img_h = int(self.cv_meta.get("img_h", img_sz[0] if isinstance(img_sz, list) and len(img_sz) >= 2 else 448))
        img_w = int(self.cv_meta.get("img_w", img_sz[1] if isinstance(img_sz, list) and len(img_sz) >= 2 else 672))
        x = _prep_clean_ink(img_bgr, img_h, img_w)
        input_name = self.cv_sess.get_inputs()[0].name
        (lg,) = self.cv_sess.run(None, {input_name: x})
        heads = self.cv_meta["heads"]
        pa = self.cv_meta.get("platt_a", {})
        pb = self.cv_meta.get("platt_b", {})
        thrs = self.cv_meta.get("thresholds", {})

        probs: Dict[str, float] = {}
        for i, h in enumerate(heads):
            z = float(pa.get(h, 1.0)) * float(lg[0][i]) + float(pb.get(h, 0.0))
            probs[h] = round(_sigmoid(z), 4)

        p_nsr_own = float(probs.get("PURE_NSR", 0.0))
        p_nsr_eff = max(p_nsr_own, float(p_nsr_external)) if p_nsr_external is not None else p_nsr_own

        # Only fire the 4 Fold-10 validated high-AUROC heads; keep LAE (0.737) & IVCD (0.775) telemetry-only.
        accepted_floors = {
            "RAE": 0.30,
            "LOW_VOLTAGE": 0.50,
            "VENTRICULAR_TRIGEMINY": 0.25,
            "LONG_QT": 0.45,
        }
        fired: List[str] = []
        for h, floor in accepted_floors.items():
            if h not in probs:
                continue
            p = probs[h]
            eff_thr = max(float(thrs.get(h, floor)), floor)
            if p_nsr_eff >= 0.70 and p < 0.75:
                continue
            if p >= eff_thr:
                fired.append(h)

        return {
            "probs_v5_chamber_voltage": probs,
            "fired_v5_chamber_voltage": fired,
            "accepted_heads": list(accepted_floors.keys()),
            "nsr_guard_p": round(p_nsr_eff, 4),
        }

    def predict_all(self, img_bgr: np.ndarray) -> Dict[str, Any]:
        stemi = self.predict_stemi_nstemi(img_bgr)
        p_nsr_m1 = None
        if isinstance(stemi, dict):
            st_probs = stemi.get("probs_v4_stemi")
            if isinstance(st_probs, dict) and "PURE_NSR" in st_probs:
                p_nsr_m1 = float(st_probs["PURE_NSR"])
        return {
            "loaded": self.status(),
            "stemi": stemi,
            "qt": self.predict_qt(img_bgr),
            "rhythm": self.predict_rhythm_conduction(img_bgr, p_nsr_external=p_nsr_m1),
            "rare_er": self.predict_rare_er(img_bgr, p_nsr_external=p_nsr_m1),
            "chamber_voltage": self.predict_chamber_voltage(img_bgr, p_nsr_external=p_nsr_m1),
        }
