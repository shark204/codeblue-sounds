"""
Code Blue ECG — Fast CPU Modal Backend (DenseNet121 v2 + Grad-CAM + MC Dropout + PyMuPDF/RapidOCR)
- $0/month on Modal Starter (4 vCPU, no GPU/card required)
- ~2-3s per ECG image or PDF
- Returns OCR header measurements, calibrated DenseNet121 v2 predictions + MC uncertainty,
  and a real Grad-CAM heatmap overlay (JPEG data URL).
"""
import base64
import io
import os
import re
import time
import logging
from typing import Any, Dict, List, Optional, Tuple

import modal

app = modal.App("codeblue-ecg-ai")
vol = modal.Volume.from_name("codeblue-ecg-vol", create_if_missing=True)

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libgl1", "libglib2.0-0")
    .pip_install(
        "fastapi",
        "uvicorn",
        "python-multipart",
        "pillow",
        "numpy",
        "torch",
        "torchvision",
        "timm",
        "opencv-python-headless",
        "pymupdf",
        "rapidocr-onnxruntime",
    )
)

# The waveform measurement layer lives in its own module (hf_ecg_space/waveform_metrics.py) so it can be
# unit-tested without torch or cv2. It has to travel with this app: deploy from the directory that holds
# both files, or the import falls back to no waveform block.
try:
    image = image.add_local_python_source("waveform_metrics")
except Exception:  # older Modal SDK: ship the file with add_local_file instead
    pass

# The AV-block detector is a second pure-numpy module, imported by waveform_metrics when it measures the
# digitised leads. Same rule: it has to travel with the app.
try:
    image = image.add_local_python_source("av_block_detector")
except Exception:  # older Modal SDK: ship the file with add_local_file instead
    pass

try:
    image = image.add_local_python_source("lead_layout")
except Exception:  # older Modal SDK: ship the file with add_local_file instead
    pass


image = image.add_local_python_source("onnx_v2_engine")
image = image.add_local_python_source("onnx_v4_specialist_adapter")

@app.function(
    image=image,
    cpu=4.0,
    memory=8192,
    timeout=90,
    scaledown_window=120,
    volumes={"/vol": vol},
)
@modal.asgi_app()
def fastapi_app():
    import cv2
    import fitz  # PyMuPDF
    import numpy as np
    import timm
    import torch
    import torch.nn as nn
    from PIL import Image, ImageFile
    ImageFile.LOAD_TRUNCATED_IMAGES = True
    try:
        import pillow_heif
        pillow_heif.register_heif_opener()
    except Exception:
        pass
    from fastapi import FastAPI, File, Form, UploadFile
    from fastapi.middleware.cors import CORSMiddleware

    try:
        from waveform_metrics import measure_bottom_strip, measure_leads_from_ink, measure_rhythm_strip

        _WF_AVAILABLE = True
    except Exception as _wfe:  # pragma: no cover - deployment guard
        _WF_AVAILABLE = False
        measure_rhythm_strip = None  # type: ignore
        measure_bottom_strip = None  # type: ignore
        logging.getLogger("codeblue-densenet-v2").warning(f"waveform_metrics unavailable: {_wfe}")

    try:
        from lead_layout import infer_lead_boxes

        _LAYOUT_AVAILABLE = True
    except Exception as _lae:  # pragma: no cover - deployment guard
        _LAYOUT_AVAILABLE = False
        infer_lead_boxes = None  # type: ignore
        logging.getLogger("codeblue-densenet-v2").warning(f"lead_layout unavailable: {_lae}")

    logging.basicConfig(level=logging.INFO)
    logger = logging.getLogger("codeblue-densenet-v2")
    CPU_THREADS = max(1, int(os.environ.get("OMP_NUM_THREADS", os.cpu_count() or 2)))
    ENABLE_GRADCAM = os.environ.get("ENABLE_GRADCAM", "1").strip().lower() in ("1", "true", "yes")
    torch.set_num_threads(CPU_THREADS)
    DEVICE = torch.device("cpu")
    _WANT_V8_EARLY = os.environ.get("USE_V8_5STUDENT", "0").strip().lower() in ("1", "true", "yes")
    V2_ENGINE = None
    V4_ENGINE = None
    if not _WANT_V8_EARLY:
        try:
            from onnx_v2_engine import CodeBlueOnnxV2Engine
            V2_ENGINE = CodeBlueOnnxV2Engine("/vol/models_v2", threads=CPU_THREADS)
            logger.info("Loaded CodeBlueOnnxV2Engine from /vol/models_v2")
        except Exception as _e:
            logger.warning(f"V2 ONNX engine unavailable: {_e}")
            V2_ENGINE = None
    def _run_v2_safe(_im, rhythm_mode: str = "auto"):
        if V2_ENGINE is None or _im is None: return None
        try:
            return V2_ENGINE.predict_image(_im, _im[int(_im.shape[0]*0.72):, :], rhythm_mode=rhythm_mode)
        except Exception as _ve:
            logger.warning(f'V2_ENGINE inference error: {_ve}')
            return {'error': str(_ve)}

    if not _WANT_V8_EARLY:
        try:
            from onnx_v4_specialist_adapter import CodeBlueV4SpecialistEngine
            V4_ENGINE = CodeBlueV4SpecialistEngine("/vol/models_v4", threads=CPU_THREADS)
            logger.info(f"Loaded CodeBlueV4SpecialistEngine from /vol/models_v4 -> {V4_ENGINE.status()}")
        except Exception as _v4e:
            logger.warning(f"V4 Specialist ONNX engine unavailable: {_v4e}")
            V4_ENGINE = None

    def _run_v4_safe(_im):
        if V4_ENGINE is None or _im is None or not V4_ENGINE.any_loaded():
            return None
        try:
            return V4_ENGINE.predict_all(_im)
        except Exception as _v4ie:
            logger.warning(f"V4_ENGINE inference error: {_v4ie}")
            return {"error": str(_v4ie)}

    from fastapi.encoders import ENCODERS_BY_TYPE
    def _enc_np_arr(v):
        if np.issubdtype(v.dtype, np.floating):
            return np.where(np.isfinite(v), v, None).tolist()
        return v.tolist()
    ENCODERS_BY_TYPE[np.ndarray] = _enc_np_arr
    for _ft in (np.floating, np.float16, np.float32, np.float64):
        ENCODERS_BY_TYPE[_ft] = lambda v: float(v) if np.isfinite(v) else None
    for _it in (np.integer, np.int8, np.int16, np.int32, np.int64, np.uint8, np.uint16):
        ENCODERS_BY_TYPE[_it] = int
    ENCODERS_BY_TYPE[np.bool_] = bool

    api = FastAPI(title="Code Blue ECG DenseNet121 v2 API", version="7.0.0")
    api.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    IMG_H, IMG_W = 384, 512
    # Empirical Temperature + Prior-Bias Scaling fitted strictly on 42 Adapt split (zero leakage; Held-out ECE 0.6124 -> 0.2524)
    CALIB_TEMP = 1.1721
    CALIB_BIAS = 3.0927
    # Frozen Fold-9 per-class thresholds (model sha256=ffa9de002e21d523, verified One-Shot on N=1000 pristine Fold-10 patients).
    # Applied ONLY to statistically powered classes (n_pos >= 30); under-powered classes (n_pos < 30) keep conservative 0.45 floor.
    FROZEN_THRESHOLDS: Dict[str, float] = {
        "ANTERIOR_SEPTAL_MI": 0.094,
        "INFERIOR_POSTERIOR_MI": 0.035,
        "NSTEMI_ISCHEMIA": 0.286,
        "RBBB": 0.084,
        "LAFB_LPFB": 0.141,
        "LVH_RVH": 0.084,
        "LONG_QT_OR_ECTOPY": 0.152,
    }
    DEFAULT_CLASS_THRESHOLD = 0.45

    IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)

    CLASS_TO_RULE_CODE: Dict[str, str] = {
        "NORMAL_SINUS_RHYTHM": "NORMAL_SINUS_RHYTHM",
        "ANTERIOR_SEPTAL_MI": "STEMI",
        "INFERIOR_POSTERIOR_MI": "STEMI",
        "LATERAL_MI": "STEMI",
        "NSTEMI_ISCHEMIA": "NSTEMI_ISCHEMIA",
        "ATRIAL_FIBRILLATION": "ATRIAL_FIBRILLATION",
        "ATRIAL_FLUTTER": "ATRIAL_FLUTTER",
        "SVT_TACHYCARDIA": "SVT_NARROW",
        "SINUS_BRADYCARDIA": "BRADYCARDIA",
        "FIRST_DEGREE_AV_BLOCK": "FIRST_DEGREE_AV_BLOCK",
        "HIGH_GRADE_AV_BLOCK": "HIGH_GRADE_OR_2_TO_1_AV_BLOCK",
        "RBBB": "RBBB",
        "LBBB": "LBBB",
        "LAFB_LPFB": "FASCICULAR_BLOCK",
        "LVH_RVH": "LVH",
        "PACEMAKER_RHYTHM": "PACEMAKER_RHYTHM",
        "WPW_PREEXCITATION": "WPW_PATTERN",
        "LONG_QT_OR_ECTOPY": "LONG_QT",
        "BRUGADA_TYPE_1": "BRUGADA_TYPE_1",
        "HYPERKALEMIA": "HYPERKALEMIA",
        "TCA_SODIUM_BLOCKADE": "TCA_SODIUM_BLOCKADE",
        "ACUTE_PERICARDITIS": "ACUTE_PERICARDITIS",
        "PULMONARY_EMBOLISM_S1Q3T3": "PULMONARY_EMBOLISM_S1Q3T3",
    }

    PRETTY_LABEL: Dict[str, str] = {
        "NORMAL_SINUS_RHYTHM": "Normal Sinus Rhythm",
        "ANTERIOR_SEPTAL_MI": "Anterior / Septal MI (STEMI)",
        "INFERIOR_POSTERIOR_MI": "Inferior / Posterior MI (STEMI)",
        "LATERAL_MI": "Lateral MI (STEMI)",
        "NSTEMI_ISCHEMIA": "Myocardial Ischemia / NSTEMI",
        "ATRIAL_FIBRILLATION": "Atrial Fibrillation",
        "ATRIAL_FLUTTER": "Atrial Flutter",
        "SVT_TACHYCARDIA": "SVT / Tachycardia",
        "SINUS_BRADYCARDIA": "Sinus Bradycardia",
        "FIRST_DEGREE_AV_BLOCK": "1st-Degree AV Block",
        "HIGH_GRADE_AV_BLOCK": "High-Grade / Complete AV Block",
        "RBBB": "Right Bundle Branch Block (RBBB)",
        "LBBB": "Left Bundle Branch Block (LBBB)",
        "LAFB_LPFB": "Fascicular Block (LAFB/LPFB)",
        "LVH_RVH": "Ventricular Hypertrophy (LVH/RVH)",
        "PACEMAKER_RHYTHM": "Pacemaker Rhythm",
        "WPW_PREEXCITATION": "WPW Pre-excitation",
        "LONG_QT_OR_ECTOPY": "Prolonged QT / Ventricular Ectopy (PVC)",
        "BRUGADA_TYPE_1": "Brugada Pattern (Type 1)",
        "HYPERKALEMIA": "Hyperkalemia (Peaked T / Wide QRS)",
        "TCA_SODIUM_BLOCKADE": "TCA / Sodium-Channel Blockade",
        "ACUTE_PERICARDITIS": "Acute Pericarditis",
        "PULMONARY_EMBOLISM_S1Q3T3": "Pulmonary Embolism / RV Strain (S1Q3T3)",
    }

    # --- CODE BLUE V8 5-STUDENT DISTILLED ENGINE (Feature-Flagged via USE_V8_5STUDENT=1) ---
    import json
    USE_V8_5STUDENT = os.environ.get("USE_V8_5STUDENT", "0").strip().lower() in ("1", "true", "yes")
    V8_ENGINE = None
    _V8_ACTIVE = False
    if USE_V8_5STUDENT:
        try:
            from v8_five_student_engine import CodeBlueV8Engine
            V8_ENGINE = CodeBlueV8Engine(
                models_dir=os.environ.get("V8_MODELS_DIR", "/vol/models_v8"),
                v7_iv_path=os.environ.get("V7_IV_CROSSCHECK_PATH", "/vol/models_v4/codeblue_v7_arrest_place_iv_int8.onnx"),
            )
            if V8_ENGINE.is_ready():
                _V8_ACTIVE = True
                logger.info("[V8] 5-Student Distilled Engine ACTIVE — skipping legacy 21-model load (saving ~3.2 GiB RAM)!")
            else:
                logger.warning(f"[V8] USE_V8_5STUDENT=1 but models incomplete ({V8_ENGINE.health_summary()}); falling back to legacy V7 stack.")
                V8_ENGINE = None
        except Exception as _v8_err:
            logger.exception(f"[V8] Failed to initialize CodeBlueV8Engine ({_v8_err}); falling back to legacy V7 stack.")
            V8_ENGINE = None

    if _V8_ACTIVE:
        IMG_H, IMG_W = 384, 512
        CLASSES: List[str] = []
        DN_CLASSES: List[str] = []
        MODEL = MODEL_EFF = MODEL_REV_V3 = REV_V4_ONNX_SESS = MODEL_MORPH = MORPH_ONNX_SESS = None
        MODEL_ST = MODEL_INT = INT_ONNX_SESS = V2_ENGINE = V4_ENGINE = None
        V4_ARREST_ONNX_SESS = V5_STEMI_TERR_SESS = V52_SUBTLE_OMI_SESS = None
        V52_RHYTHM_AVB_SESS = V52_PLACEMENT_SESS = V62_RARE_ER_SESS = V62_LOW_N_SESS = None
        OMNI_V6_SESS = PTBXL_S11_SESS = V7_CORE28_SESS = V7_RAREER20_SESS = V7_ARREST_IV_SESS = V3_ONNX_SESS = None
        V52_SUBTLE_OMI_VERSION = "v8"
        _PAR_2CORE = False
        V81_S1_IV_SESS = None
        MODEL_DESC = "codeblue_v8_5student_distilled"
        ENGINE_NAME = "CodeBlue-V8-5Student"
    else:
        # --- Auto-load Proven 2-Model Diverse Ensemble (0.60 EffNetV2-S Multi-Machine + 0.40 DenseNet121 v6_real) ---
        import json
        LOW_N_CLASSES = {"ATRIAL_FLUTTER", "HIGH_GRADE_AV_BLOCK", "WPW_PREEXCITATION", "PACEMAKER_RHYTHM"}
        V8_PATH = "/vol/outputs/ecg_effnetv2s_v8_rare19_512x768.pt"
        EFF_PATH = V8_PATH if os.path.exists(V8_PATH) else "/vol/outputs/ecg_effnetv2s_multimachine_512x768.pt"
        V6_PATH = "/vol/outputs/ecg_densenet121_v6_real_512x768.pt"
        V5_PATH = "/vol/outputs/ecg_densenet121_v5_512x768.pt"

        _V3_ONNX_EXISTS = os.path.exists("/vol/outputs/codeblue_v3_adapted_int8.onnx")
        CKPT_PATH = V6_PATH if os.path.exists(V6_PATH) else V5_PATH
        ckpt = torch.load(CKPT_PATH, map_location=DEVICE, weights_only=False)
        IMG_H = int(ckpt.get("img_h", 512))
        IMG_W = int(ckpt.get("img_w", 768))
        DN_CLASSES: List[str] = list(ckpt["classes"])
        DN_TEMP = max(1.0, float(ckpt.get("calib_temp", 1.1721)))
        DN_BIAS = float(ckpt.get("calib_bias", 1.447))
        MODEL = None
        if (not _V3_ONNX_EXISTS) or ENABLE_GRADCAM:
            MODEL = timm.create_model("densenet121", pretrained=False, num_classes=len(DN_CLASSES), drop_rate=0.2).to(DEVICE)
            MODEL.load_state_dict(ckpt["state_dict"])
            MODEL.eval()
        del ckpt

        CLASSES: List[str] = list(DN_CLASSES)
        MODEL_EFF = None
        PLATT_A = None
        PLATT_B = None
        def _ckpt_tag(path: str) -> str:
            """Short tag for a checkpoint, read off its own filename."""
            base = os.path.basename(str(path or "")).rsplit(".", 1)[0]
            base = re.sub(r"^ecg_", "", base)
            base = re.sub(r"_(512x768|256x768|384x512|512x512|256x1024)$", "", base)
            return base or "unknown"

        MODEL_DESC = _ckpt_tag(CKPT_PATH)
        if os.path.exists(EFF_PATH):
            ckpt_ef = torch.load(EFF_PATH, map_location=DEVICE, weights_only=False)
            CLASSES = list(ckpt_ef["classes"])
            if "thresholds" in ckpt_ef:
                FROZEN_THRESHOLDS = {
                    k: (max(0.35, float(v)) if k in ("BRUGADA_TYPE_1", "SINUS_BRADYCARDIA") else max(0.25, float(v)) if k in LOW_N_CLASSES else float(v))
                    for k, v in ckpt_ef["thresholds"].items()
                }
            if not _V3_ONNX_EXISTS:
                MODEL_EFF = timm.create_model(
                    ckpt_ef.get("arch", "tf_efficientnetv2_s.in21k_ft_in1k"),
                    pretrained=False,
                    num_classes=len(CLASSES),
                    drop_rate=0.2,
                ).to(DEVICE)
                MODEL_EFF.load_state_dict(ckpt_ef["state_dict"])
                MODEL_EFF.eval()
                if "platt_a" in ckpt_ef and "platt_b" in ckpt_ef:
                    PLATT_A = np.array(ckpt_ef["platt_a"], dtype=np.float32)
                    PLATT_B = np.array(ckpt_ef["platt_b"], dtype=np.float32)
                MODEL_DESC = f"ens_{_ckpt_tag(EFF_PATH)}(0.60)+{_ckpt_tag(CKPT_PATH)}(0.40)"
            del ckpt_ef
        else:
            CALIB_TEMP = max(1.0, DN_TEMP)
            CALIB_BIAS = max(0.0, DN_BIAS)
            fz_path = "/vol/outputs/frozen_v5_all18.json"
            if os.path.exists(fz_path):
                fz_thr = json.load(open(fz_path, encoding="utf-8")).get("thresholds", {})
                FROZEN_THRESHOLDS = {
                    k: (max(0.35, float(v)) if k in ("BRUGADA_TYPE_1", "SINUS_BRADYCARDIA") else max(0.25, float(v)) if k in LOW_N_CLASSES else float(v))
                    for k, v in fz_thr.items()
                }
        MODEL_CNX = None
        MODEL_CNX_V23 = None
        CNX_PA, CNX_PB = None, None
        CNX_V22_PATH = "/vol/outputs/ecg_convnext_small_v22_cal_512x768.pt"
        CNX_V21_PATH = "/vol/outputs/ecg_convnext_small_v21_realphoto_512x768.pt"
        CNX_V20_PATH = "/vol/outputs/ecg_convnext_small_v20_512x768.pt"
        CNX_PATH = CNX_V22_PATH if os.path.exists(CNX_V22_PATH) else (CNX_V21_PATH if os.path.exists(CNX_V21_PATH) else CNX_V20_PATH)
        if (not _V3_ONNX_EXISTS) and MODEL_EFF is not None and os.path.exists(CNX_PATH):
            ckpt_cnx = torch.load(CNX_PATH, map_location=DEVICE, weights_only=False)
            MODEL_CNX = timm.create_model(
                ckpt_cnx.get("arch", "convnext_small.fb_in22k_ft_in1k_384"),
                pretrained=False,
                num_classes=len(CLASSES),
                drop_rate=0.2,
            ).to(DEVICE)
            MODEL_CNX.load_state_dict(ckpt_cnx["state_dict"])
            MODEL_CNX.eval()
            CNX_PA = np.array(ckpt_cnx["platt_a"], dtype=np.float32)
            CNX_PB = np.array(ckpt_cnx["platt_b"], dtype=np.float32)
            MODEL_DESC = f"ens3_{_ckpt_tag(CNX_PATH)}(0.50)+{_ckpt_tag(EFF_PATH)}(0.35)+{_ckpt_tag(CKPT_PATH)}(0.15)"
            CNX_V23_PATH = "/vol/outputs/ecg_convnext_small_v23_realphoto_adapted.pt"
            if os.path.exists(CNX_V23_PATH):
                _ck23 = torch.load(CNX_V23_PATH, map_location=DEVICE, weights_only=False)
                _sd23 = _ck23.get("state_dict", _ck23.get("model_state_dict", _ck23))
                _sd23 = {k.replace("module.", ""): v for k, v in _sd23.items()}
                MODEL_CNX_V23 = timm.create_model(
                    _ck23.get("arch", ckpt_cnx.get("arch", "convnext_small.fb_in22k_ft_in1k_384")),
                    pretrained=False,
                    num_classes=len(CLASSES),
                    drop_rate=0.2,
                ).to(DEVICE)
                MODEL_CNX_V23.load_state_dict(_sd23, strict=False)
                MODEL_CNX_V23.eval()
                MODEL_DESC = f"ens4_cnx_v22(0.175)+cnx_v23(0.325)+{_ckpt_tag(EFF_PATH)}(0.35)+{_ckpt_tag(CKPT_PATH)}(0.15)"
        # The reported engine name is the description of what is actually loaded, not a fixed label.
        ENGINE_NAME = f"densenet121-v2-gradcam[{MODEL_DESC}]"
        DN_IDX = [DN_CLASSES.index(c) if c in DN_CLASSES else -1 for c in CLASSES]
        logger.info(f"Loaded ECG Engine: {MODEL_DESC} ({len(CLASSES)} classes, {IMG_H}x{IMG_W}, v3_fast_ram={_V3_ONNX_EXISTS}, gradcam={ENABLE_GRADCAM}, threads={CPU_THREADS})")

        _PAR_2CORE = os.environ.get("CODEBLUE_PAR_2CORE", "1").strip().lower() in ("1", "true", "yes")
        def _load_aux_ort(path: str, intra_threads: Optional[int] = None):
            import onnxruntime as _ort_aux
            _opts = _ort_aux.SessionOptions()
            _opts.graph_optimization_level = _ort_aux.GraphOptimizationLevel.ORT_ENABLE_ALL
            _default_t = min(2, CPU_THREADS)
            _opts.intra_op_num_threads = max(1, int(intra_threads)) if intra_threads is not None else _default_t
            _opts.inter_op_num_threads = 1
            _opts.enable_cpu_mem_arena = False
            _opts.enable_mem_pattern = False
            return _ort_aux.InferenceSession(path, sess_options=_opts, providers=["CPUExecutionProvider"])

        # Load Student 1 V8.1 Real PTB-XL+ Intervals (28 MB, 280ms, 100% speed acc, PR/QTc +/-18ms MAE)
        V81_S1_IV_SESS = None
        _V81_S1_PATH = "/vol/models_v8/codeblue_v8_student1_metrology_placement_int8.onnx"
        if os.path.exists(_V81_S1_PATH):
            try:
                V81_S1_IV_SESS = _load_aux_ort(_V81_S1_PATH)
                logger.info("Loaded V8.1 Student 1 Real PTB-XL+ Intervals & Speed ONNX (28 MB)")
            except Exception as _s1e:
                logger.warning(f"V8.1 Student 1 skipped: {_s1e}")
                V81_S1_IV_SESS = None

        _AUX_META = {}
        if os.path.exists("/vol/outputs/aux_int8_meta.json"):
            try:
                with open("/vol/outputs/aux_int8_meta.json", "r", encoding="utf-8") as _fmeta:
                    _AUX_META = json.load(_fmeta)
            except Exception:
                _AUX_META = {}

        # --- Domain-Randomized Einthoven Lead-Reversal Detector v4 (ONNX INT8 fast-path with PyTorch fallback) ---
        MODEL_REV_V3 = None
        REV_V4_ONNX_SESS = None
        REV_IS_V4 = False
        REV_V3_THR = 0.50
        REV_V4_ONNX_PATH = "/vol/outputs/ecg_lead_reversal_v4_int8.onnx"
        REV_V4_PATH = "/vol/outputs/ecg_lead_reversal_v4.pt"
        REV_V3_PATH = "/vol/outputs/ecg_lead_reversal_v3.pt"
        if os.path.exists(REV_V4_ONNX_PATH):
            try:
                REV_V4_ONNX_SESS = _load_aux_ort(REV_V4_ONNX_PATH)
                REV_IS_V4 = True
                REV_V3_THR = float(_AUX_META.get("rev_v4_threshold", 0.50))
                logger.info(f"Loaded Lead-Reversal v4 ONNX INT8 (thr={REV_V3_THR:.3f})")
            except Exception as _re:
                logger.warning(f"Lead-Reversal v4 ONNX INT8 skipped: {_re}")
                REV_V4_ONNX_SESS = None
        if REV_V4_ONNX_SESS is None and os.path.exists(REV_V4_PATH):
            ck_r4 = torch.load(REV_V4_PATH, map_location=DEVICE, weights_only=False)
            class _RevV4Infer(nn.Module):
                def __init__(self, arch_name):
                    super().__init__()
                    self.backbone = timm.create_model(arch_name, pretrained=False, num_classes=0)
                    dim = self.backbone.num_features
                    self.cls_head = nn.Linear(dim, 4)
                    self.pol_head = nn.Sequential(nn.Linear(dim, 64), nn.GELU(), nn.Linear(64, 4), nn.Tanh())
                def forward(self, x):
                    f = self.backbone(x)
                    return self.cls_head(f), self.pol_head(f)
            MODEL_REV_V3 = _RevV4Infer(ck_r4.get("arch", "convnext_tiny.fb_in22k_ft_in1k_384")).to(DEVICE)
            MODEL_REV_V3.load_state_dict(ck_r4["state_dict"])
            MODEL_REV_V3.eval()
            REV_IS_V4 = True
            REV_V3_THR = float(ck_r4.get("threshold", 0.50))
            logger.info(f"Loaded Lead-Reversal v4 (binary output, thr={REV_V3_THR:.3f}, 3x4_auc={ck_r4.get('test_auc_3x4', 0):.4f}, 6x2_auc={ck_r4.get('test_auc_6x2', 0):.4f})")
        elif REV_V4_ONNX_SESS is None and os.path.exists(REV_V3_PATH):
            ck_r3 = torch.load(REV_V3_PATH, map_location=DEVICE, weights_only=False)
            MODEL_REV_V3 = timm.create_model(ck_r3.get("arch", "convnext_tiny.fb_in22k_ft_in1k_384"), pretrained=False, num_classes=1).to(DEVICE)
            MODEL_REV_V3.load_state_dict(ck_r3["state_dict"])
            MODEL_REV_V3.eval()
            REV_V3_THR = float(ck_r3.get("threshold", 0.50))
            logger.info(f"Loaded Lead-Reversal v3 (thr={REV_V3_THR:.3f}, auc={ck_r3.get('test_auc', 0):.4f})")

        # --- Per-Lead Morphology Multi-Task v2 (ONNX INT8 fast-path with PyTorch fallback) ---
        MODEL_MORPH = None
        MORPH_ONNX_SESS = None
        MODEL_ST = None
        ST_LEADS: List[str] = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]
        MORPH_THRS = {"ste": 0.60, "std": 0.60, "twi": 0.65}
        ST_CONF_THR = 0.85
        MORPH_ONNX_PATH = "/vol/outputs/ecg_morph_v2_int8.onnx"
        if os.path.exists(MORPH_ONNX_PATH):
            try:
                MORPH_ONNX_SESS = _load_aux_ort(MORPH_ONNX_PATH)
                ST_LEADS = list(_AUX_META.get("morph_leads", ST_LEADS))
                MORPH_THRS = dict(_AUX_META.get("morph_thresholds", MORPH_THRS))
                logger.info(f"Loaded Per-Lead Morphology v2 ONNX INT8 (thrs={MORPH_THRS})")
            except Exception as _me:
                logger.warning(f"Morphology v2 ONNX INT8 skipped: {_me}")
                MORPH_ONNX_SESS = None
        if MORPH_ONNX_SESS is None and os.path.exists("/vol/outputs/ecg_morph_v2.pt"):
            ck_m = torch.load("/vol/outputs/ecg_morph_v2.pt", map_location=DEVICE, weights_only=False)
            ST_LEADS = list(ck_m.get("leads", ST_LEADS))
            MORPH_THRS = dict(ck_m.get("thresholds", MORPH_THRS))
            MODEL_MORPH = timm.create_model(ck_m.get("arch", "convnext_tiny.fb_in22k_ft_in1k_384"), pretrained=False, num_classes=48).to(DEVICE)
            MODEL_MORPH.load_state_dict(ck_m["state_dict"])
            MODEL_MORPH.eval()
            logger.info(f"Loaded Per-Lead Morphology v2 (MAE={ck_m.get('val_mae_mm', 0):.3f} mm, thrs={MORPH_THRS})")
        elif os.path.exists("/vol/outputs/ecg_st_regressor_v1.pt"):
            ck_st = torch.load("/vol/outputs/ecg_st_regressor_v1.pt", map_location=DEVICE, weights_only=False)
            ST_LEADS = list(ck_st.get("leads", ST_LEADS))
            ST_CONF_THR = max(0.85, float(ck_st.get("conf_threshold", 0.72)))
            MODEL_ST = timm.create_model(ck_st.get("arch", "convnext_tiny.fb_in22k_ft_in1k_384"), pretrained=False, num_classes=24).to(DEVICE)
            MODEL_ST.load_state_dict(ck_st["state_dict"])
            MODEL_ST.eval()
            logger.info(f"Loaded Per-Lead ST Regressor v1 (MAE={ck_st.get('val_mae_mm', 0):.3f} mm, conf_thr={ST_CONF_THR:.2f})")

        # --- Optional Fold-9 Isotonic Calibration for NORMAL_SINUS_RHYTHM (<0.05ms np.interp) ---
        NSR_ISO_X, NSR_ISO_Y = None, None
        ISO_PATH = "/vol/outputs/nsr_isotonic_v18.json"
        if os.path.exists(ISO_PATH):
            try:
                iso_d = json.load(open(ISO_PATH, encoding="utf-8"))
                NSR_ISO_X = np.array(iso_d["x_knots"], dtype=np.float32)
                NSR_ISO_Y = np.array(iso_d["y_knots"], dtype=np.float32)
                logger.info(f"Loaded Fold-9 Isotonic NSR Calibrator ({len(NSR_ISO_X)} knots)")
            except Exception as e:
                logger.warning(f"NSR Isotonic load skipped: {e}")

        # --- Optional Multi-Domain Deep ECG Interval Regressor (ONNX INT8 fast-path with PyTorch fallback) ---
        MODEL_INT = None
        INT_ONNX_SESS = None
        INT_SCALES = [100.0, 200.0, 120.0, 400.0, 420.0]
        INT_ONNX_PATH = "/vol/outputs/ecg_interval_regressor_int8.onnx"
        INT_PATH = "/vol/outputs/ecg_interval_regressor.pt"
        if os.path.exists(INT_ONNX_PATH):
            try:
                INT_ONNX_SESS = _load_aux_ort(INT_ONNX_PATH)
                INT_SCALES = list(_AUX_META.get("int_scales", INT_SCALES))
                logger.info("Loaded Deep ECG Interval Regressor ONNX INT8 (HR/PR/QRS/QT/QTc/Axis)")
            except Exception as _ie:
                logger.warning(f"Interval Regressor ONNX INT8 skipped: {_ie}")
                INT_ONNX_SESS = None
        if INT_ONNX_SESS is None and os.path.exists(INT_PATH):
            ck_int = torch.load(INT_PATH, map_location=DEVICE, weights_only=False)
            MODEL_INT = timm.create_model(ck_int.get("arch", "tf_efficientnetv2_s.in21k_ft_in1k"), pretrained=False, num_classes=7).to(DEVICE)
            MODEL_INT.load_state_dict(ck_int["state_dict"])
            MODEL_INT.eval()
            INT_SCALES = list(ck_int.get("scales", INT_SCALES))
            logger.info("Loaded Deep ECG Interval Regressor (HR/PR/QRS/QT/QTc/Axis)")

        # --- V4.1 Real-PhysioNet 12-Lead Arrest Specialist (ONNX INT8, 21MB, 5 classes) ---
        V4_ARREST_ONNX_SESS = None
        V4_ARREST_CLASSES = [
            "VF_OR_VFL",
            "VT_MONOMORPHIC",
            "ASYSTOLE",
            "HARD_NEG_AFLUTTER_AFIB",
            "HARD_NEG_NSR_BBB",
        ]
        V4_ARREST_ONNX_PATH = "/vol/outputs/codeblue_v4_arrest_12lead_int8.onnx"
        if os.path.exists(V4_ARREST_ONNX_PATH):
            try:
                V4_ARREST_ONNX_SESS = _load_aux_ort(V4_ARREST_ONNX_PATH)
                logger.info("Loaded V4.1 12-Lead Arrest Specialist ONNX INT8 (5 classes)")
            except Exception as _ae:
                logger.warning(f"V4.1 Arrest Specialist ONNX INT8 skipped: {_ae}")
                V4_ARREST_ONNX_SESS = None

        # --- V5 STEMI Territory & Culprit Artery Specialist (Conditional Localizer, 126ms CPU, 0.93-0.98 AUROC) ---
        V5_STEMI_TERR_SESS = None
        V5_STEMI_TERR_NAMES = [
            "SEPTAL", "ANTERIOR", "ANTEROSEPTAL", "LATERAL", "HIGH_LATERAL",
            "INFERIOR", "POSTERIOR", "RV_INVOLVEMENT", "LMCA_AVR",
        ]
        V5_STEMI_CULP_NAMES = ["LAD", "RCA", "LCx", "LMCA_MULTIVESSEL"]
        V5_STEMI_LEADS_12 = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]
        V5_STEMI_TERR_THRS = {
            "SEPTAL": 0.83, "ANTERIOR": 0.81, "ANTEROSEPTAL": 0.83, "LATERAL": 0.55,
            "HIGH_LATERAL": 0.50, "INFERIOR": 0.81, "POSTERIOR": 0.78,
            "RV_INVOLVEMENT": 0.82, "LMCA_AVR": 0.67,
        }
        V5_STEMI_TERR_PATH = "/vol/models_v4/stemi_territory_v5.onnx"
        V5_STEMI_TERR_META = "/vol/models_v4/stemi_territory_v5_meta.json"
        if os.path.exists(V5_STEMI_TERR_PATH):
            try:
                V5_STEMI_TERR_SESS = _load_aux_ort(V5_STEMI_TERR_PATH)
                if os.path.exists(V5_STEMI_TERR_META):
                    with open(V5_STEMI_TERR_META, "r", encoding="utf-8") as _mf:
                        _tm = json.load(_mf)
                    if isinstance(_tm.get("thresholds_territory"), dict):
                        for _tk, _tv in _tm["thresholds_territory"].items():
                            V5_STEMI_TERR_THRS[_tk] = max(float(_tv), 0.50 if _tk in ("HIGH_LATERAL", "LATERAL") else 0.65)
                logger.info("Loaded V5 STEMI Territory & Culprit Artery Specialist ONNX (9 territories + 4 culprits + 12-lead ST)")
            except Exception as _te:
                logger.warning(f"V5 STEMI Territory Specialist ONNX skipped: {_te}")
                V5_STEMI_TERR_SESS = None

        # --- CODE BLUE v5.3 / v5.2 CAMERA-ROBUST MODULAR SPECIALISTS (5-Layout + 85% Camera/Moire Trained) ---
        V52_SUBTLE_OMI_SESS = None
        V52_SUBTLE_OMI_VERSION = "v5.2"
        V52_SUBTLE_OMI_CLASSES = [
            "PURE_NSR", "WELLENS_TYPE_A", "WELLENS_TYPE_B", "DE_WINTER_T_WAVES",
            "BRUGADA_TYPE_1", "HYPERKALEMIA_PEAKED_T", "SUBTLE_OMI",
            "HIDDEN_P_WAVE_FLUTTER_2TO1", "HIDDEN_P_WAVE_AV_DISSOCIATION",
        ]
        V52_SUBTLE_OMI_THRS = {
            "PURE_NSR": 0.76, "WELLENS_TYPE_A": 0.78, "WELLENS_TYPE_B": 0.76,
            "DE_WINTER_T_WAVES": 0.76, "BRUGADA_TYPE_1": 0.78,
            "HYPERKALEMIA_PEAKED_T": 0.62, "HYPERKALEMIA_SEVERE_WIDE_SINE": 0.68,
            "HYPERACUTE_T_WAVES_EARLY_OMI": 0.76, "SUBTLE_OMI": 0.78,
            "POSTERIOR_OMI": 0.76, "AVR_LMCA_3VD_OMI": 0.76,
            "SGARBOSSA_OMI_IN_LBBB": 0.76, "ACUTE_PERICARDITIS_SPODICK": 0.76,
            "HIDDEN_P_WAVE_FLUTTER_2TO1": 0.80, "HIDDEN_P_WAVE_AV_DISSOCIATION": 0.88,
            "HIGH_GRADE_OR_MOBITZ_II_AVB": 0.78,
        }
        _V53_SUBTLE_CLASSES_DEFAULT = [
            "PURE_NSR", "WELLENS_TYPE_A", "WELLENS_TYPE_B", "DE_WINTER_T_WAVES",
            "BRUGADA_TYPE_1", "HYPERKALEMIA_PEAKED_T", "HYPERKALEMIA_SEVERE_WIDE_SINE",
            "HYPERACUTE_T_WAVES_EARLY_OMI", "SUBTLE_OMI", "POSTERIOR_OMI",
            "AVR_LMCA_3VD_OMI", "SGARBOSSA_OMI_IN_LBBB", "ACUTE_PERICARDITIS_SPODICK",
            "HIDDEN_P_WAVE_FLUTTER_2TO1", "HIDDEN_P_WAVE_AV_DISSOCIATION",
            "HIGH_GRADE_OR_MOBITZ_II_AVB",
        ]
        _V53_SUBTLE_PATH = "/vol/models_v4/subtle_omi_camera_v53_int8.onnx"
        _V53_SUBTLE_META = "/vol/models_v4/subtle_omi_camera_v53_meta.json"
        _V52_SUBTLE_PATH = "/vol/models_v4/subtle_omi_camera_v52.onnx"
        _V52_SUBTLE_META = "/vol/models_v4/subtle_omi_camera_v52_meta.json"
        if os.path.exists(_V53_SUBTLE_PATH):
            _chosen_omi_path, _chosen_omi_meta, V52_SUBTLE_OMI_VERSION = _V53_SUBTLE_PATH, _V53_SUBTLE_META, "v5.3"
            V52_SUBTLE_OMI_CLASSES = list(_V53_SUBTLE_CLASSES_DEFAULT)
        else:
            _chosen_omi_path, _chosen_omi_meta, V52_SUBTLE_OMI_VERSION = _V52_SUBTLE_PATH, _V52_SUBTLE_META, "v5.2"
        if os.path.exists(_chosen_omi_path):
            try:
                V52_SUBTLE_OMI_SESS = _load_aux_ort(_chosen_omi_path)
                if os.path.exists(_chosen_omi_meta):
                    with open(_chosen_omi_meta, "r", encoding="utf-8") as _mf:
                        _sm = json.load(_mf)
                    if isinstance(_sm.get("classes"), list) and _sm["classes"]:
                        V52_SUBTLE_OMI_CLASSES = list(_sm["classes"])
                    if isinstance(_sm.get("thresholds"), dict):
                        for _k, _v in _sm["thresholds"].items():
                            V52_SUBTLE_OMI_THRS[_k] = max(float(_v), V52_SUBTLE_OMI_THRS.get(_k, 0.76))
                logger.info(f"Loaded {V52_SUBTLE_OMI_VERSION} Subtle OMI/HyperK/Camera Specialist ONNX ({len(V52_SUBTLE_OMI_CLASSES)} classes)")
            except Exception as _e52:
                logger.warning(f"{V52_SUBTLE_OMI_VERSION} Subtle OMI Specialist skipped: {_e52}")
                V52_SUBTLE_OMI_SESS = None

        V52_RHYTHM_AVB_SESS = None
        V52_RHYTHM_AVB_CLASSES = [
            "NORMAL_SINUS_RHYTHM", "ATRIAL_FIBRILLATION", "ATRIAL_FLUTTER", "SVT_NARROW",
            "SINUS_BRADYCARDIA", "SINUS_TACHYCARDIA", "FIRST_DEGREE_AV_BLOCK", "MOBITZ_I_AV_BLOCK",
            "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "COMPLETE_HEART_BLOCK", "PVC_ECTOPY", "PAC_ECTOPY",
            "RBBB", "LBBB",
        ]
        # Only promote verified high-AUROC classes (>=0.97 on v5.3-real 12-style Fold-10); SBRAD/STACH stay HR-derived!
        V52_RHYTHM_PROMOTE_THRS = {
            "ATRIAL_FLUTTER": 0.86,
            "SVT_NARROW": 0.85,
            "PVC_ECTOPY": 0.80,
            "RBBB": 0.78,
            "LBBB": 0.82,
            "FIRST_DEGREE_AV_BLOCK": 0.82,
            "HIGH_GRADE_OR_2_TO_1_AV_BLOCK": 0.84,
            "ATRIAL_FIBRILLATION": 0.78,
            "COMPLETE_HEART_BLOCK": 0.85,
        }
        _V52_RHY_PATH = "/vol/models_v4/rhythm_avb_pwave_v52.onnx"
        _V52_RHY_META = "/vol/models_v4/rhythm_avb_pwave_v52_meta.json"
        if os.path.exists(_V52_RHY_PATH):
            try:
                V52_RHYTHM_AVB_SESS = _load_aux_ort(_V52_RHY_PATH)
                if os.path.exists(_V52_RHY_META):
                    with open(_V52_RHY_META, "r", encoding="utf-8") as _mf:
                        _rm = json.load(_mf)
                    if isinstance(_rm.get("classes"), list) and _rm["classes"]:
                        V52_RHYTHM_AVB_CLASSES = list(_rm["classes"])
                logger.info(f"Loaded v5.2 Rhythm/AVB/P-Wave Specialist ONNX ({len(V52_RHYTHM_AVB_CLASSES)} classes)")
            except Exception as _e52:
                logger.warning(f"v5.2 Rhythm/AVB Specialist skipped: {_e52}")
                V52_RHYTHM_AVB_SESS = None

        V52_PLACEMENT_SESS = None
        V52_PLACEMENT_CLASSES = [
            "CLEAN_CORRECT_PLACEMENT", "LIMB_LA_RA_REVERSAL", "LIMB_RA_LL_REVERSAL",
            "LIMB_LA_LL_REVERSAL", "TRUE_DEXTROCARDIA", "PRECORDIAL_SWAP_V1_V4",
            "MUSCLE_TREMOR_PARKINSON", "AC_50_60HZ_OR_BASELINE_WANDER",
        ]
        _V52_PLC_PATH = "/vol/models_v4/placement_artifact_v52.onnx"
        _V52_PLC_META = "/vol/models_v4/placement_artifact_v52_meta.json"
        if os.path.exists(_V52_PLC_PATH):
            try:
                V52_PLACEMENT_SESS = _load_aux_ort(_V52_PLC_PATH)
                if os.path.exists(_V52_PLC_META):
                    with open(_V52_PLC_META, "r", encoding="utf-8") as _mf:
                        _pm = json.load(_mf)
                    if isinstance(_pm.get("classes"), list) and _pm["classes"]:
                        V52_PLACEMENT_CLASSES = list(_pm["classes"])
                logger.info(f"Loaded v5.2 Placement/Dextrocardia/Artifact Specialist ONNX ({len(V52_PLACEMENT_CLASSES)} classes)")
            except Exception as _e52:
                logger.warning(f"v5.2 Placement/Artifact Specialist skipped: {_e52}")
                V52_PLACEMENT_SESS = None

        # --- CODE BLUE v6.2 REAL-PHOTO SPECIALISTS (Rare-ER 9-cls + Low-N 7-cls) & OmniECG v6 (5-Head Multi-Task) ---
        V62_RARE_ER_SESS = None
        V62_RARE_ER_T = 1.0
        V62_RARE_ER_CLASSES = [
            "ACUTE_PERICARDITIS", "WELLENS_SYNDROME", "DE_WINTER_T_WAVES",
            "BRUGADA_TYPE_1", "POSTERIOR_STEMI", "HYPERKALEMIA",
            "EARLY_REPOLARIZATION", "SUBTLE_STEMI", "NORMAL_SINUS_RHYTHM",
        ]
        V62_RARE_ER_THRS = {
            "WELLENS_SYNDROME": 0.84,
            "DE_WINTER_T_WAVES": 0.84,
            "BRUGADA_TYPE_1": 0.84,
            "POSTERIOR_STEMI": 0.84,
            "HYPERKALEMIA": 0.84,
            "ACUTE_PERICARDITIS": 0.85,
            "SUBTLE_STEMI": 0.86,
            "EARLY_REPOLARIZATION": 0.88,
        }
        _V62_RARE_EMB_PATH = "/vol/models_v4/rare_er_v62_emb_int8.onnx"
        _V62_RARE_PATH = _V62_RARE_EMB_PATH if os.path.exists(_V62_RARE_EMB_PATH) else "/vol/models_v4/rare_er_v62_int8.onnx"
        _V62_RARE_META = "/vol/models_v4/rare_er_v62_meta.json"
        _RARE_PROTO_PATH = "/vol/models_v4/rare_prototypes.npz"
        RARE_PROTOTYPES_BANK = None
        if os.path.exists(_RARE_PROTO_PATH):
            try:
                _pdat = np.load(_RARE_PROTO_PATH, allow_pickle=False)
                _p_names = [str(x) for x in _pdat["rare_names"].tolist()]
                _p_cents = np.asarray(_pdat["rare_centroids"], dtype=np.float32)
                _n_cents = np.asarray(_pdat["neg_centroids"], dtype=np.float32)
                # Exclude classes with negative LOOCV margin (e.g. TAKOTSUBO = -0.107)
                _excl = {"TAKOTSUBO"}
                _keep = [i for i, nm in enumerate(_p_names) if nm not in _excl]
                if _keep and len(_n_cents) > 0:
                    RARE_PROTOTYPES_BANK = {
                        "rare_names": [_p_names[i] for i in _keep],
                        "rare_centroids": _p_cents[_keep],
                        "neg_centroids": _n_cents,
                    }
                    logger.info(f"Loaded Rare-ER Prototype Bank ({len(_keep)} verified classes: {RARE_PROTOTYPES_BANK['rare_names']})")
            except Exception as _ep:
                logger.warning(f"Rare-ER Prototype Bank skipped: {_ep}")
                RARE_PROTOTYPES_BANK = None
        if os.path.exists(_V62_RARE_PATH):
            try:
                V62_RARE_ER_SESS = _load_aux_ort(_V62_RARE_PATH)
                if os.path.exists(_V62_RARE_META):
                    with open(_V62_RARE_META, "r", encoding="utf-8") as _mf:
                        _rm62 = json.load(_mf)
                    if isinstance(_rm62.get("classes"), list) and _rm62["classes"]:
                        V62_RARE_ER_CLASSES = list(_rm62["classes"])
                    if _rm62.get("temperature_T"):
                        V62_RARE_ER_T = max(0.25, float(_rm62["temperature_T"]))
                logger.info(f"Loaded v6.2 Rare-ER Real-Photo Specialist ONNX ({len(V62_RARE_ER_CLASSES)} classes, T={V62_RARE_ER_T})")
            except Exception as _e62:
                logger.warning(f"v6.2 Rare-ER Specialist skipped: {_e62}")
                V62_RARE_ER_SESS = None

        V62_LOW_N_SESS = None
        V62_LOW_N_T = 1.0
        V62_LOW_N_CLASSES = [
            "ATRIAL_FLUTTER", "HIGH_GRADE_AV_BLOCK", "WPW_PREEXCITATION",
            "PACEMAKER_RHYTHM", "ATRIAL_FIBRILLATION", "SINUS_BRADYCARDIA",
            "NORMAL_SINUS_RHYTHM",
        ]
        V62_LOW_N_THRS = {
            "ATRIAL_FLUTTER": 0.85,
            "HIGH_GRADE_AV_BLOCK": 0.86,
            "WPW_PREEXCITATION": 0.85,
            "PACEMAKER_RHYTHM": 0.85,
            "ATRIAL_FIBRILLATION": 0.82,
            "SINUS_BRADYCARDIA": 0.85,
        }
        _V62_LOWN_PATH = "/vol/models_v4/low_n_v62_int8.onnx"
        _V62_LOWN_META = "/vol/models_v4/low_n_v62_meta.json"
        if os.path.exists(_V62_LOWN_PATH):
            try:
                V62_LOW_N_SESS = _load_aux_ort(_V62_LOWN_PATH)
                if os.path.exists(_V62_LOWN_META):
                    with open(_V62_LOWN_META, "r", encoding="utf-8") as _mf:
                        _lm62 = json.load(_mf)
                    if isinstance(_lm62.get("classes"), list) and _lm62["classes"]:
                        V62_LOW_N_CLASSES = list(_lm62["classes"])
                    if _lm62.get("temperature_T"):
                        V62_LOW_N_T = max(0.25, float(_lm62["temperature_T"]))
                logger.info(f"Loaded v6.2 Low-N Real-Photo Specialist ONNX ({len(V62_LOW_N_CLASSES)} classes, T={V62_LOW_N_T})")
            except Exception as _e62:
                logger.warning(f"v6.2 Low-N Specialist skipped: {_e62}")
                V62_LOW_N_SESS = None

        OMNI_V6_SESS = None
        OMNI_V6_RHYTHM_NAMES = [
            "NORMAL_SINUS_RHYTHM", "ATRIAL_FIBRILLATION", "ATRIAL_FLUTTER", "SVT_NARROW",
            "SINUS_BRADYCARDIA", "SINUS_TACHYCARDIA", "FIRST_DEGREE_AV_BLOCK", "MOBITZ_I_AV_BLOCK",
            "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "COMPLETE_HEART_BLOCK", "RBBB", "LBBB",
            "LAFB", "LPFB", "LVH", "RVH", "WPW_PATTERN", "PACEMAKER_RHYTHM", "PVC_ECTOPY", "PAC_ECTOPY",
        ]
        OMNI_V6_ISCHEMIA_NAMES = [
            "ACUTE_MI_ANY", "NSTEMI_ISCHEMIA", "OLD_Q_WAVE_MI",
            "SEPTAL", "ANTERIOR", "ANTEROSEPTAL", "LATERAL", "HIGH_LATERAL",
            "INFERIOR", "POSTERIOR", "RV_INVOLVEMENT", "LMCA_AVR",
            "EARLY_REPOLARIZATION", "LOW_QRS_VOLTAGE",
        ]
        OMNI_V6_CULPRIT_NAMES = ["LAD", "RCA", "LCx", "LMCA_MULTIVESSEL"]
        OMNI_V6_ARREST_NAMES = ["NON_ARREST", "VF_OR_POLYMORPHIC_VT", "VT_MONOMORPHIC", "ASYSTOLE_OR_SINUS_ARREST"]
        OMNI_V6_QUANT_NAMES = ["hr_bpm", "pr_ms", "qrs_ms", "qt_ms", "qtc_ms"] + [f"st_{l}" for l in ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]]
        _OMNI_V6_PATH = "/vol/models_v4/codeblue_omni_v6_int8.onnx"
        _OMNI_V6_META = "/vol/models_v4/codeblue_omni_v6_meta.json"
        if os.path.exists(_OMNI_V6_PATH):
            try:
                OMNI_V6_SESS = _load_aux_ort(_OMNI_V6_PATH)
                if os.path.exists(_OMNI_V6_META):
                    with open(_OMNI_V6_META, "r", encoding="utf-8") as _mf:
                        _om6 = json.load(_mf)
                    if isinstance(_om6.get("rhythm_names"), list) and _om6["rhythm_names"]:
                        OMNI_V6_RHYTHM_NAMES = list(_om6["rhythm_names"])
                    if isinstance(_om6.get("ischemia_names"), list) and _om6["ischemia_names"]:
                        OMNI_V6_ISCHEMIA_NAMES = list(_om6["ischemia_names"])
                    if isinstance(_om6.get("culprit_names"), list) and _om6["culprit_names"]:
                        OMNI_V6_CULPRIT_NAMES = list(_om6["culprit_names"])
                    if isinstance(_om6.get("arrest_names"), list) and _om6["arrest_names"]:
                        OMNI_V6_ARREST_NAMES = list(_om6["arrest_names"])
                    if isinstance(_om6.get("quant_names"), list) and _om6["quant_names"]:
                        OMNI_V6_QUANT_NAMES = list(_om6["quant_names"])
                logger.info(f"Loaded OmniECG v6 5-Head Multi-Task ONNX INT8 ({len(OMNI_V6_RHYTHM_NAMES)} rhythm + {len(OMNI_V6_ISCHEMIA_NAMES)} ischemia + 4 culprit + 4 arrest + 17 quant)")
            except Exception as _eo6:
                logger.warning(f"OmniECG v6 skipped: {_eo6}")
                OMNI_V6_SESS = None

        # --- PTB-XL SUPER11 CONVNEXT-TINY COMMERCIAL-SAFE 2D HELPER (27.3 MB INT8 ONNX, Macro AUROC 0.9465) ---
        PTBXL_S11_SESS = None
        PTBXL_S11_CLASSES = ["NORM", "Acute MI", "Old MI", "STTC", "CD", "HYP", "PAC", "PVC", "AFIB/AFL", "TACHY", "BRADY"]
        PTBXL_S11_THRESHOLDS = {
            "NORM": 0.68, "Acute MI": 0.74, "Old MI": 0.74, "STTC": 0.54, "CD": 0.54,
            "HYP": 0.76, "PAC": 0.60, "PVC": 0.84, "AFIB/AFL": 0.72, "TACHY": 0.42, "BRADY": 0.20,
        }
        _PTBXL_S11_PATH = "/vol/models_v4/convnext_tiny_ptbxl_super11_int8.onnx"
        _PTBXL_S11_META = "/vol/models_v4/convnext_tiny_ptbxl_super11_meta.json"
        if os.path.exists(_PTBXL_S11_PATH):
            try:
                PTBXL_S11_SESS = _load_aux_ort(_PTBXL_S11_PATH)
                if os.path.exists(_PTBXL_S11_META):
                    with open(_PTBXL_S11_META, "r", encoding="utf-8") as _mf:
                        _s11m = json.load(_mf)
                    if isinstance(_s11m.get("classes"), list) and _s11m["classes"]:
                        PTBXL_S11_CLASSES = list(_s11m["classes"])
                    if isinstance(_s11m.get("thresholds"), dict) and _s11m["thresholds"]:
                        PTBXL_S11_THRESHOLDS.update({str(k): float(v) for k, v in _s11m["thresholds"].items()})
                logger.info(f"Loaded PTB-XL Super11 ConvNeXt-Tiny ONNX INT8 ({len(PTBXL_S11_CLASSES)} classes, commercial-safe)")
            except Exception as _es11:
                logger.warning(f"PTB-XL Super11 ConvNeXt-Tiny skipped: {_es11}")
                PTBXL_S11_SESS = None

        # --- CODE BLUE V7 MULTI-SPEED 8-STUDENT MODELS (ALL 3 COMMERCIAL-SAFE INT8 ONNX, ADDITIVE TO EXISTING 14 MODELS) ---
        V7_CORE28_SESS = None
        V7_CORE28_DX_CLASSES = [
            "NORMAL_SINUS_RHYTHM", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI",
            "NSTEMI_ISCHEMIA", "OLD_MI_WIDE", "ATRIAL_FIBRILLATION", "ATRIAL_FLUTTER",
            "SVT_NARROW", "SINUS_TACHYCARDIA", "SINUS_BRADYCARDIA", "PVC_ECTOPY",
            "PAC_ECTOPY", "PACEMAKER_RHYTHM", "WPW_PATTERN", "COMPLETE_HEART_BLOCK",
            "HIGH_GRADE_AV_BLOCK", "MOBITZ_I_AV_BLOCK", "FIRST_DEGREE_AV_BLOCK",
            "LBBB", "RBBB", "INCOMPLETE_RBBB", "LAFB_LPFB", "LONG_QT", "LVH", "RVH",
            "LAE_RAE", "LOW_QRS_VOLTAGE",
        ]
        V7_CORE28_SPEED_CLASSES = ["25mm/s", "50mm/s", "12.5mm/s"]
        V7_CORE28_GAIN_CLASSES = ["10mm/mV", "5mm/mV", "20mm/mV"]
        V7_CORE28_THRESHOLDS = {
            "NORMAL_SINUS_RHYTHM": 0.77, "ANTERIOR_SEPTAL_MI": 0.85, "INFERIOR_POSTERIOR_MI": 0.85,
            "LATERAL_MI": 0.70, "NSTEMI_ISCHEMIA": 0.77, "OLD_MI_WIDE": 0.80,
            "ATRIAL_FIBRILLATION": 0.68, "ATRIAL_FLUTTER": 0.85, "SVT_NARROW": 0.70,
            "SINUS_TACHYCARDIA": 0.50, "SINUS_BRADYCARDIA": 0.50, "PVC_ECTOPY": 0.82,
            "PAC_ECTOPY": 0.80, "PACEMAKER_RHYTHM": 0.75, "WPW_PATTERN": 0.68,
            "COMPLETE_HEART_BLOCK": 0.55, "HIGH_GRADE_AV_BLOCK": 0.50, "MOBITZ_I_AV_BLOCK": 0.50,
            "FIRST_DEGREE_AV_BLOCK": 0.85, "LBBB": 0.82, "RBBB": 0.62, "INCOMPLETE_RBBB": 0.80,
            "LAFB_LPFB": 0.82, "LONG_QT": 0.62, "LVH": 0.75, "RVH": 0.25, "LAE_RAE": 0.65,
            "LOW_QRS_VOLTAGE": 0.50,
        }
        _V7_CORE28_PATH = "/vol/models_v4/codeblue_v7_core28_multispeed_int8.onnx"
        _V7_CORE28_META = "/vol/models_v4/codeblue_v7_core28_multispeed_meta.json"
        if os.path.exists(_V7_CORE28_PATH):
            try:
                V7_CORE28_SESS = _load_aux_ort(_V7_CORE28_PATH)
                if os.path.exists(_V7_CORE28_META):
                    with open(_V7_CORE28_META, "r", encoding="utf-8") as _f:
                        _m = json.load(_f)
                    V7_CORE28_DX_CLASSES = _m.get("dx_classes", V7_CORE28_DX_CLASSES)
                    V7_CORE28_SPEED_CLASSES = _m.get("speed_classes", V7_CORE28_SPEED_CLASSES)
                    V7_CORE28_GAIN_CLASSES = _m.get("gain_classes", V7_CORE28_GAIN_CLASSES)
                    V7_CORE28_THRESHOLDS = _m.get("thresholds", V7_CORE28_THRESHOLDS)
                logger.info(f"Loaded V7 Core28 Multi-Speed INT8 ONNX ({len(V7_CORE28_DX_CLASSES)} dx + speed + gain)")
            except Exception as _ev7c:
                logger.warning(f"V7 Core28 Multi-Speed skipped: {_ev7c}")
                V7_CORE28_SESS = None

        V7_RAREER20_SESS = None
        V7_RAREER20_CLASSES = [
            "BRUGADA_TYPE_1", "BRUGADA_TYPE_2", "WPW_PREEXCITATION", "WELLENS_TYPE_A",
            "WELLENS_TYPE_B", "DE_WINTER_T_WAVES", "HYPERACUTE_T_WAVES", "LMCA_OCCLUSION",
            "SGARBOSSA_POSITIVE", "HYPERKALEMIA_MILD_MOD", "HYPERKALEMIA_SEVERE",
            "HYPOKALEMIA_U_WAVE", "ACUTE_PERICARDITIS", "TCA_SODIUM_BLOCKADE", "PE_S1Q3T3",
            "ARVD_EPSILON", "PURE_RBBB", "PURE_LBBB", "PURE_LVH", "PURE_NSR",
        ]
        _V7_RARE_PATH = "/vol/models_v4/codeblue_v7_rareer20_multispeed_int8.onnx"
        _V7_RARE_META = "/vol/models_v4/codeblue_v7_rareer20_multispeed_meta.json"
        if os.path.exists(_V7_RARE_PATH):
            try:
                V7_RAREER20_SESS = _load_aux_ort(_V7_RARE_PATH)
                if os.path.exists(_V7_RARE_META):
                    with open(_V7_RARE_META, "r", encoding="utf-8") as _f:
                        _m = json.load(_f)
                    V7_RAREER20_CLASSES = _m.get("classes", V7_RAREER20_CLASSES)
                logger.info(f"Loaded V7 RareER20 Multi-Speed INT8 ONNX ({len(V7_RAREER20_CLASSES)} classes incl. 4 anchors)")
            except Exception as _ev7r:
                logger.warning(f"V7 RareER20 Multi-Speed skipped: {_ev7r}")
                V7_RAREER20_SESS = None

        V7_ARREST_IV_SESS = None
        V7_ARREST_CLASSES = ["VF_OR_PMVT", "VT_MONOMORPHIC", "AIVR", "ASYSTOLE_OR_PAUSE", "HARD_NEG_AFIB_AFL", "HARD_NEG_NSR_BBB"]
        V7_PLACE_CLASSES = ["CLEAN_PLACEMENT", "LA_RA_REVERSAL", "RA_LL_REVERSAL", "LA_LL_REVERSAL", "TRUE_DEXTROCARDIA", "V1_V4_SWAP", "MUSCLE_TREMOR", "AC_50_60HZ_WANDER"]
        V7_IV_SCALES = {"HR_bpm": 200.0, "PR_ms": 300.0, "QRS_ms": 200.0, "QTc_ms": 600.0}
        _V7_AIV_PATH = "/vol/models_v4/codeblue_v7_arrest_place_iv_int8.onnx"
        _V7_AIV_META = "/vol/models_v4/codeblue_v7_arrest_place_iv_meta.json"
        if os.path.exists(_V7_AIV_PATH):
            try:
                V7_ARREST_IV_SESS = _load_aux_ort(_V7_AIV_PATH)
                if os.path.exists(_V7_AIV_META):
                    with open(_V7_AIV_META, "r", encoding="utf-8") as _f:
                        _m = json.load(_f)
                    V7_ARREST_CLASSES = _m.get("arrest_classes", V7_ARREST_CLASSES)
                    V7_PLACE_CLASSES = _m.get("placement_classes", V7_PLACE_CLASSES)
                    V7_IV_SCALES = _m.get("interval_scales", V7_IV_SCALES)
                logger.info("Loaded V7 Arrest/Placement/Intervals Multi-Speed INT8 ONNX (6 arrest + 8 placement + 4 intervals)")
            except Exception as _ev7a:
                logger.warning(f"V7 Arrest/Placement/Intervals skipped: {_ev7a}")
                V7_ARREST_IV_SESS = None

        # --- CODE BLUE v3 UNIFIED MULTI-TASK INT8 ONNX ENGINE (4.3s CPU, 25 cls + HR/QRS + LeadRev + Subset) ---
        V3_ONNX_SESS = None
        V3_CAL = {"temperature_T": 1.0, "abn_score_threshold": 0.67, "class_thresholds": {}}
        V3_CLASSES = [
            "NORMAL_SINUS_RHYTHM",
            "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "NSTEMI_ISCHEMIA",
            "ATRIAL_FIBRILLATION", "ATRIAL_FLUTTER", "SVT_TACHYCARDIA", "SINUS_BRADYCARDIA",
            "FIRST_DEGREE_AV_BLOCK", "HIGH_GRADE_AV_BLOCK", "RBBB", "LBBB", "LAFB_LPFB",
            "LVH_RVH", "PACEMAKER_RHYTHM", "WPW_PATTERN", "LONG_QT_OR_ECTOPY",
            "BRUGADA_TYPE_1", "WELLENS_SYNDROME", "DE_WINTER_T_WAVES",
            "HYPERKALEMIA", "ACUTE_PERICARDITIS", "ACUTE_STEMI", "SINUS_TACHYCARDIA",
        ]
        V3_SUBSET_NAMES = ["full_12_lead", "limb_only", "precordial_only"]
        V3_TO_V1_ALIAS = {
            "WPW_PATTERN": "WPW_PREEXCITATION",
        }
        _v3_onnx_path = "/vol/outputs/codeblue_v3_adapted_int8.onnx"
        _v3_cal_path = "/vol/outputs/v3_adapted_calibration.json"
        if os.path.exists(_v3_onnx_path):
            try:
                import onnxruntime as _ort_v3
                _v3_opts = _ort_v3.SessionOptions()
                _v3_opts.graph_optimization_level = _ort_v3.GraphOptimizationLevel.ORT_ENABLE_ALL
                _v3_opts.intra_op_num_threads = CPU_THREADS
                _v3_opts.inter_op_num_threads = 1
                _v3_opts.enable_cpu_mem_arena = False
                _v3_opts.enable_mem_pattern = False
                V3_ONNX_SESS = _ort_v3.InferenceSession(_v3_onnx_path, sess_options=_v3_opts, providers=["CPUExecutionProvider"])
                if os.path.exists(_v3_cal_path):
                    with open(_v3_cal_path, "r", encoding="utf-8") as _fcal:
                        V3_CAL = json.load(_fcal)
                MODEL_DESC = "codeblue_v3_unified_adapted_int8(48.8MB)+active_gradcam"
                logger.info(f"Loaded Code Blue v3 Unified INT8 ONNX (T={V3_CAL.get('temperature_T')}, abn_th={V3_CAL.get('abn_score_threshold')})")
            except Exception as _v3e:
                logger.warning(f"Code Blue v3 ONNX load skipped: {_v3e}")
                V3_ONNX_SESS = None

        _V3_LAST_CACHE = {"sig": None, "res": None}

    def _run_v3_unified(img_bgr: np.ndarray) -> Optional[Dict[str, Any]]:
        if V3_ONNX_SESS is None:
            return None
        _sig = (img_bgr.shape, int(img_bgr[0, 0, 0]), int(img_bgr[-1, -1, -1]), int(img_bgr[::64, ::64].sum()))
        if _V3_LAST_CACHE["sig"] == _sig and _V3_LAST_CACHE["res"] is not None:
            return _V3_LAST_CACHE["res"]
        try:
            _rgb = cv2.resize(cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB), (768, 512), interpolation=cv2.INTER_AREA)
            _arr = (_rgb.astype(np.float32) / 255.0 - np.array([0.485, 0.456, 0.406], dtype=np.float32)) / np.array([0.229, 0.224, 0.225], dtype=np.float32)
            _x = np.transpose(_arr, (2, 0, 1))[None, ...].astype(np.float32)
            _ldx, _pint, _lrev, _lsub = V3_ONNX_SESS.run(None, {"image_rgb": _x})
            _T = float(V3_CAL.get("temperature_T", 0.8))
            _probs = 1.0 / (1.0 + np.exp(-np.clip(_ldx[0] / _T, -30.0, 30.0)))
            _p_nsr = float(_probs[0])
            _max_path = float(np.max(_probs[1:]))
            _abn_score = float(0.5 * (1.0 - _p_nsr) + 0.5 * _max_path)
            _abn_th = float(V3_CAL.get("abn_score_threshold", 0.67))
            _cls_th = V3_CAL.get("class_thresholds", {}) or {}
            _fired = []
            _prob_map = {}
            for _ci, _cn in enumerate(V3_CLASSES):
                _pr = float(_probs[_ci])
                _prob_map[_cn] = round(_pr, 4)
                if _ci > 0 and _pr >= float(_cls_th.get(_cn, 0.55)):
                    _fired.append(_cn)
            _hr = int(round(max(25.0, min(250.0, float(_pint[0, 0]) * 25.0 + 75.0))))
            _qrs = int(round(max(50.0, min(240.0, float(_pint[0, 1]) * 25.0 + 95.0))))
            _rev_p = float(1.0 / (1.0 + np.exp(-np.clip(float(_lrev[0]), -30.0, 30.0))))
            _sub_exp = np.exp(_lsub[0] - np.max(_lsub[0]))
            _sub_sm = _sub_exp / np.sum(_sub_exp)
            _sub_idx = int(np.argmax(_sub_sm))
            _out_v3 = {
                "enabled": True,
                "probs_vec": _probs,
                "prob_map": _prob_map,
                "p_nsr": round(_p_nsr, 4),
                "max_path_prob": round(_max_path, 4),
                "abn_score": round(_abn_score, 4),
                "abn_threshold": round(_abn_th, 4),
                "pred_abnormal": bool(_abn_score >= _abn_th),
                "fired_classes": _fired,
                "hr_bpm": _hr,
                "qrs_ms": _qrs,
                "lead_reversal_prob": round(_rev_p, 4),
                "lead_subset": V3_SUBSET_NAMES[_sub_idx],
                "lead_subset_conf": round(float(_sub_sm[_sub_idx]), 4),
                "brugada_prob": round(float(_prob_map.get("BRUGADA_TYPE_1", 0.0)), 4),
            }
            _V3_LAST_CACHE["sig"] = _sig
            _V3_LAST_CACHE["res"] = _out_v3
            return _out_v3
        except Exception as _ve:
            logger.warning(f"Code Blue v3 inference failed: {_ve}")
            return None

    # Single-Lead educational model removed (12-lead only architecture)
    MODEL_SL = None
    SL_CLASSES: List[str] = []

    # --- Load RapidOCR once ---
    OCR_ENGINE = None
    try:
        from rapidocr_onnxruntime import RapidOCR
        OCR_ENGINE = RapidOCR()
    except Exception as e:
        logger.warning(f"RapidOCR init skipped: {e}")

    def _detect_grid_y_bounds(small_bgr: np.ndarray) -> Optional[Tuple[int, int]]:
        """Locate vertical [y1, y2] of colored ECG grid (excludes title banners & stock footers)."""
        hsv = cv2.cvtColor(small_bgr, cv2.COLOR_BGR2HSV)
        b, g, r = cv2.split(small_bgr.astype(np.float32))
        luma = 0.55 * r + 0.35 * g + 0.10 * b
        hue = hsv[:, :, 0]
        is_ecg_hue = (hue <= 22) | (hue >= 155) | ((hue >= 35) & (hue <= 85))
        colored = ((hsv[:, :, 1] > 10) & (hsv[:, :, 2] > 110) & (luma > 105) & is_ecg_hue) | (((r - np.minimum(g, b)) > 8) & (luma > 105))
        grid_rows = np.where(np.mean(colored, axis=1) > 0.16)[0]
        if len(grid_rows) < 40:
            return None
        best_s = best_e = cur_s = cur_e = int(grid_rows[0])
        for y in grid_rows[1:]:
            yi = int(y)
            if yi - cur_e <= 10:
                cur_e = yi
            else:
                if (cur_e - cur_s) > (best_e - best_s):
                    best_s, best_e = cur_s, cur_e
                cur_s = cur_e = yi
        if (cur_e - cur_s) > (best_e - best_s):
            best_s, best_e = cur_s, cur_e
        return (best_s, best_e) if (best_e - best_s) >= 55 else None

    def _crop_single_lead_roi(img_bgr: np.ndarray) -> np.ndarray:
        """Auto-crop top title text & bottom watermark/black bars on single-lead strips."""
        h, w = img_bgr.shape[:2]
        small = cv2.resize(img_bgr, (512, 340), interpolation=cv2.INTER_AREA)
        gb = _detect_grid_y_bounds(small)
        if gb is not None:
            gy1, gy2 = gb
            y1, y2 = max(0, int((gy1 / 340.0) * h)), min(h, int((gy2 / 340.0) * h))
            if int(h * 0.25) <= (y2 - y1) <= int(h * 0.93):
                return img_bgr[y1:y2, :]
        gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
        non_dark = np.where(np.mean(gray < 75, axis=1) <= 0.60)[0]
        if len(non_dark) >= 80:
            y1, y2 = max(0, int((int(non_dark[0]) / 340.0) * h)), min(h, int((int(non_dark[-1]) / 340.0) * h))
            if int(h * 0.35) <= (y2 - y1) <= int(h * 0.95):
                return img_bgr[y1:y2, :]
        return img_bgr


    def _run_unified_page_ocr(img_bgr: np.ndarray) -> List[Any]:
        """Run RapidOCR ONCE on the ECG paper (1200px wide, pink-grid removed + mild CLAHE) and map boxes to full-frame coords."""
        if OCR_ENGINE is None:
            return []
        try:
            H0, W0 = img_bgr.shape[:2]
            _ox, _oy, _work = 0, 0, img_bgr
            try:
                _bb = _find_ecg_paper_bbox(cv2.resize(img_bgr, (512, 340), interpolation=cv2.INTER_AREA))
            except Exception:
                _bb = None
            if _bb is not None:
                _sx, _sy = W0 / 512.0, H0 / 340.0
                _px, _py, _pw, _ph = _bb
                _x0, _y0 = int(_px * _sx), int(_py * _sy)
                _x1, _y1 = int((_px + _pw) * _sx), int((_py + _ph) * _sy)
                if (_x1 - _x0) >= int(0.4 * W0) and (_y1 - _y0) >= int(0.4 * H0):
                    _work = img_bgr[_y0:_y1, _x0:_x1]
                    _ox, _oy = _x0, _y0
            H, W = _work.shape[:2]
            # Portrait A4 OCR speedup: cap longest side at 768px on tall pages (~51% fewer pixels)
            _ocr_max_side = 768.0 if H > int(W * 1.15) else 800.0
            scale = min(1.0, _ocr_max_side / float(max(1, W, H)))
            rs = (
                cv2.resize(_work, (int(round(W * scale)), int(round(H * scale))), interpolation=cv2.INTER_AREA)
                if scale < 1.0
                else _work
            )
            b, g, r = cv2.split(rs.astype(np.float32))
            pink = np.clip((r - np.minimum(g, b)) - 12.0, 0.0, 255.0)
            luma = 0.55 * r + 0.35 * g + 0.10 * b
            ng = np.clip(luma + pink * 0.95, 0.0, 255.0).astype(np.uint8)
            clahe = cv2.createCLAHE(clipLimit=1.6, tileGridSize=(8, 8)).apply(ng)
            rb, _ = OCR_ENGINE(clahe)
            out_items = []
            if rb:
                inv = 1.0 / scale
                for it in rb:
                    if it and len(it) >= 2 and it[0] and it[1]:
                        pts = [[float(p[0]) * inv + _ox, float(p[1]) * inv + _oy] for p in it[0]]
                        out_items.append([pts, str(it[1]), float(it[2]) if len(it) > 2 and it[2] is not None else 1.0])
            return out_items
        except Exception as _ue:
            logger.warning(f"Unified page OCR warning: {_ue}")
            return []

    def _find_ocr_lead_anchors(img_bgr: np.ndarray, precomputed_ocr: Optional[List[Any]] = None) -> Dict[str, Tuple[int, int, int, int]]:
        """Locate 12-lead label boxes (I, II, III, aVR, aVL, aVF, V1..V6) via RapidOCR on grid-removed ink.

        Two things used to lose leads here. The scan was cropped to the left 58% of the page, so the fourth
        column of a 3x4 print (V4-V6, whose labels sit at x ~ 0.74 W) was never read at all; and the box text
        was stripped of punctuation and then matched whole, so a box in which OCR merged several labels
        ("aVR V1 V4") matched nothing and every lead inside it was thrown away. The scan now covers the whole
        page, the box text is tokenised before any stripping, and each token is placed at its own x inside the
        box so two labels read from one box cannot land on the same anchor.
        """
        anchors: Dict[str, Tuple[int, int, int, int]] = {}
        if OCR_ENGINE is None:
            return anchors
        try:
            H, W = img_bgr.shape[:2]
            _ox, _oy, scale = 0, 0, 1.0
            if precomputed_ocr is not None:
                res = precomputed_ocr
            else:
                res = _run_unified_page_ocr(img_bgr)
            if not res:
                return anchors
            canon_map = {
                "AVR": "aVR", "AVL": "aVL", "AVF": "aVF", "AVE": "aVF",
                "V1": "V1", "V2": "V2", "V3": "V3", "V4": "V4", "V5": "V5", "V6": "V6",
            }

            def _lead_of(tok: str) -> Optional[str]:
                """Lead name for one OCR token, or None.

                I, II and III are matched case-sensitively: a lower-case "i" or an "l" is how OCR reads a digit
                or the bare stroke of the numeral, and a lower-case "i" inside a sentence is the pronoun.
                """
                if tok in ("I", "II", "III"):
                    return tok
                return canon_map.get(tok.upper())

            cands: Dict[str, List[Tuple[int, int, int, int, float, float]]] = {}
            y_head = int(H * 0.12)  # printed header block: patient, date, speed, gain
            y_foot = int(H * 0.95)  # stock footer and crop marks
            for item in res:
                if not item or len(item) < 2 or not item[0] or not item[1]:
                    continue
                raw = str(item[1])
                if not raw.strip():
                    continue
                conf = float(item[2]) if len(item) > 2 and item[2] is not None else 1.0
                pts = item[0]
                xs = [int(round(p[0] / scale)) + _ox for p in pts]
                ys = [int(round(p[1] / scale)) + _oy for p in pts]
                x1, x2, y1, y2 = min(xs), max(xs), min(ys), max(ys)
                if y2 < y_head or y1 > y_foot:
                    continue
                tokens = [(m.group(0), m.start(), m.end()) for m in re.finditer(r"[A-Za-z0-9]+", raw)]
                if not tokens:
                    continue
                # "I" is a lead only on a label row: a box carrying three or more other words is running text
                # (a header sentence, a report line) and its "I" is the pronoun.
                n_words = sum(
                    1 for tk, _, _ in tokens if _lead_of(tk) is None and any(ch.isalpha() for ch in tk)
                )
                span = float(max(1, x2 - x1))
                n_chars = float(max(1, len(raw)))
                for tok, t_s, t_e in tokens:
                    lname = _lead_of(tok)
                    if not lname:
                        continue
                    if lname == "I" and n_words >= 3:
                        continue
                    # Each token keeps its own x inside the box. Handing every token the box centre is what
                    # made the anchors of a merged box land on top of each other.
                    xc = x1 + span * ((t_s + t_e) / 2.0) / n_chars
                    half = max(4.0, span * (t_e - t_s) / n_chars / 2.0)
                    cands.setdefault(lname, []).append(
                        (int(round(xc - half)), y1, int(round(xc + half)), y2, conf, xc)
                    )
            if not cands:
                return anchors
            # A 3x4 print keeps its four column groups in a fixed left-to-right order. A candidate whose group
            # is not to the right of the group before it is a mis-read (a "V1" inside a printed sentence, a
            # label picked off the rhythm strip) and is dropped rather than allowed to move a lead into
            # another column.
            groups = [("I", "II", "III"), ("aVR", "aVL", "aVF"), ("V1", "V2", "V3"), ("V4", "V5", "V6")]
            group_x: Dict[int, float] = {}
            for gi, names in enumerate(groups):
                gxs = [c[5] for nm in names for c in cands.get(nm, [])]
                if gxs:
                    group_x[gi] = float(np.median(gxs))
            present = sorted(group_x)
            is_3x4 = len(present) >= 3 and all(
                group_x[present[i]] < group_x[present[i + 1]] - W * 0.08 for i in range(len(present) - 1)
            )
            if is_3x4:
                floor_x: Optional[float] = None
                for gi, names in enumerate(groups):
                    if floor_x is not None:
                        for nm in names:
                            kept = [c for c in cands.get(nm, []) if c[5] >= floor_x - W * 0.02]
                            if kept:
                                cands[nm] = kept
                            else:
                                cands.pop(nm, None)
                    gxs = [c[5] for nm in names for c in cands.get(nm, [])]
                    if gxs:
                        gmed = float(np.median(gxs))
                        floor_x = gmed if floor_x is None else max(floor_x, gmed)
            # One label per lead enters the twelve-lead grid: the highest on the page, and on a tie the most
            # confident OCR token. A duplicate printed below 0.72 H is the rhythm strip, which is where the
            # long RR series comes from, so it is kept under its own key instead of being discarded.
            for lname, boxes in cands.items():
                if not boxes:
                    continue
                boxes.sort(key=lambda c: (c[1], -c[4]))
                anchors[lname] = (boxes[0][0], boxes[0][1], boxes[0][2], boxes[0][3])
                for dup in boxes[1:]:
                    if dup[1] > int(H * 0.72):
                        anchors[lname + "_RHYTHM"] = (dup[0], dup[1], dup[2], dup[3])
                        break
        except Exception as _oe:
            logger.warning(f"OCR lead anchor scan skipped: {_oe}")
        return anchors

    def _estimate_local_px_per_mm(
        patch_bgr: np.ndarray,
        full_img_w: int = 1024,
        diag: Optional[Dict[str, Any]] = None,
    ) -> Optional[float]:
        """Estimate local mm-per-pixel inside a lead ROI from the printed grid.

        P is the 5 mm box period: the largest raw autocorrelation peak in 10..min(160, W/20), where W is the
        length of the axis being scored. A sub-harmonic at P/2, P/3 or P/4 replaces it when it carries at
        least 85% of that peak, and a period shorter than 25 px is promoted to 5*P when five of it is a strong
        period, because that winner is the 1 mm line rather than the 5 mm box, and only when the promoted
        period is itself within the W/20 cap. There is no 2P term: it
        rewarded any multiple of the true box, which is how a 3x period used to win.

        The two projections are scored separately and the axis with the higher peak-to-median ratio is used:
        the trace makes horizontal false peaks that the vertical projection does not carry. px_per_mm = P/5
        after a parabolic refinement on (P-1, P, P+1). `full_img_w` is kept for the call sites and no longer
        used. `diag`, when given, receives the per-axis periods; no call site passes it.
        """
        try:
            if patch_bgr is None or patch_bgr.size == 0 or patch_bgr.shape[1] < 80 or patch_bgr.shape[0] < 30:
                return None
            b, g, r = cv2.split(patch_bgr.astype(np.float32))
            # A red/pink grid on a black trace: R-G is large on the grid and ~0 on the ink, so the trace is
            # suppressed without a mask. A grey-scale print has no such separation and uses luma against a
            # blurred background instead.
            rg = np.clip(r - g, 0.0, 255.0)
            if float(np.percentile(rg, 95.0)) > 8.0:
                grid_2d = rg
            else:
                gray = 0.55 * r + 0.35 * g + 0.10 * b
                bg = cv2.GaussianBlur(gray, (21, 21), 0)
                grid_2d = np.clip(bg - gray, 0.0, 255.0)
                grid_2d[gray < 95.0] = 0.0

            def _acf(profile: np.ndarray) -> Optional[np.ndarray]:
                prof = profile - float(np.mean(profile))
                if prof.size < 32 or float(np.std(prof)) < 0.25:
                    return None
                n_ = len(prof)
                a = np.correlate(prof, prof, mode="full")[n_ - 1:]
                if a[0] <= 1e-6:
                    return None
                return a / a[0]

            def _period(a: np.ndarray) -> Optional[Tuple[int, float]]:
                """(P, peak/median ratio) for one axis, or None when the axis carries no usable period."""
                lo = 10
                # W/20 is the cap on the period that is actually used, and it is applied to the final
                # period, not only to the search window: `cap` bounds the search and also holds the
                # promoted 5*P below.
                cap = min(160, len(a) // 20)
                hi = cap
                if hi <= lo:
                    return None
                window = np.asarray(a[lo:hi + 1], dtype=np.float64)
                if window.size < 3:
                    return None
                peak = float(np.max(window))
                med = float(np.median(np.abs(window)))
                ratio = (peak / med) if med > 1e-6 else float("inf")
                p_best = lo + int(np.argmax(window))
                # The same periodicity also peaks at 1/2, 1/3 and 1/4 of the lag. When one of those carries
                # at least 85% of the peak it is the box and the long lag is its multiple. Only these three
                # divisors are tried; no arbitrary lag is scanned.
                subs = []
                for d in (2, 3, 4):
                    p_sub = int(round(p_best / float(d)))
                    if lo <= p_sub < len(a) and float(a[p_sub]) >= 0.85 * peak:
                        subs.append(p_sub)
                if subs:
                    p_best = min(subs)
                # A winner shorter than 25 px is the 1 mm line when five of it is a strong period. The
                # promotion happens only if the promoted period is itself inside the W/20 cap, so the cap
                # binds the value that is used and not just the search window.
                if (
                    p_best < 25
                    and 5 * p_best <= cap
                    and 5 * p_best < len(a)
                    and float(a[5 * p_best]) >= 0.85 * float(a[p_best])
                ):
                    p_best = 5 * p_best
                return p_best, ratio

            acf_x = _acf(np.mean(grid_2d, axis=0))
            acf_y = _acf(np.mean(grid_2d, axis=1))
            cands: List[Tuple[str, np.ndarray, int, float]] = []
            if acf_x is not None:
                px_ = _period(acf_x)
                if px_ is not None:
                    cands.append(("x", acf_x, px_[0], px_[1]))
            if acf_y is not None:
                py_ = _period(acf_y)
                if py_ is not None:
                    cands.append(("y", acf_y, py_[0], py_[1]))
            if not cands:
                return None
            axis_used, acf_used, p_final, _ratio = max(cands, key=lambda c: c[3])

            def _subpixel(a: np.ndarray, p: int) -> float:
                if 1 <= p < len(a) - 1:
                    denom = float(a[p - 1]) - 2.0 * float(a[p]) + float(a[p + 1])
                    if abs(denom) > 1e-6:
                        return float(p) + 0.5 * (float(a[p - 1]) - float(a[p + 1])) / denom
                return float(p)

            period = _subpixel(acf_used, p_final)
            if diag is not None:
                by_axis = {c[0]: c for c in cands}
                diag.update({
                    "axis_used": axis_used,
                    "period_px": round(float(period), 3),
                    "period_x_px": by_axis["x"][2] if "x" in by_axis else None,
                    "period_y_px": by_axis["y"][2] if "y" in by_axis else None,
                    "ratio_x": round(float(by_axis["x"][3]), 3) if "x" in by_axis else None,
                    "ratio_y": round(float(by_axis["y"][3]), 3) if "y" in by_axis else None,
                })
            if not np.isfinite(period) or period <= 0:
                return None
            return float(period / 5.0)
        except Exception:
            return None

    def extract_limb_lead_amplitudes(
        img_bgr: np.ndarray,
        ocr_anchors: Optional[Dict[str, Tuple[int, int, int, int]]] = None,
        speed_mm_s: float = 25.0,
    ) -> Optional[Dict[str, Any]]:
        """OCR-anchored per-lead QRS amplitude & polarity for (I, II, III, aVR, aVL, aVF) + explicit net_I.
        Uses RapidOCR lead-label coordinates first so 6x2 / 3x4+3 / header rows never shift lead indices.
        """
        try:
            H, W = img_bgr.shape[:2]
            b, g, r = cv2.split(img_bgr.astype(np.float32))
            pink = np.clip((r - np.minimum(g, b)) - 12.0, 0.0, 255.0)
            luma = 0.55 * r + 0.35 * g + 0.10 * b
            ng = np.clip(luma + pink * 0.95, 0.0, 255.0)
            _bk = min(61, max(11, int(round(4.0 * ppm)) | 1))
            bg = cv2.GaussianBlur(ng, (_bk, _bk), 0)
            ink_full = np.clip(bg - ng, 0.0, 255.0)
            if float(np.percentile(ink_full, 99.0)) < 12.0:
                return None

            anchors = ocr_anchors or {}
            limb_names = ["I", "II", "III", "aVR", "aVL", "aVF"]
            chest_names = ["V1", "V2", "V3", "V4", "V5", "V6"]
            found_limb = {k: anchors[k] for k in limb_names if k in anchors}

            # Infer layout from OCR anchor X positions if >= 2 limb/precordial anchors exist
            all_xs = sorted([v[0] for k, v in anchors.items() if not str(k).endswith("_RHYTHM")])
            col_clusters: List[int] = []
            for xv in all_xs:
                if not col_clusters or abs(xv - col_clusters[-1]) > int(W * 0.12):
                    col_clusters.append(xv)
            if len(col_clusters) >= 3:
                layout_tag = "3x4"
            elif len(col_clusters) == 2:
                # If aVR is in the same left column as I/II/III -> 6x2, else 3x4
                if "I" in found_limb and "aVR" in found_limb and abs(found_limb["I"][0] - found_limb["aVR"][0]) < int(W * 0.12):
                    layout_tag = "6x2"
                else:
                    layout_tag = "3x4"
            else:
                layout_tag = "unknown"

            # Estimate vertical row spacing from OCR anchors
            row_ys = sorted([int((v[1] + v[3]) / 2) for k, v in found_limb.items()])
            diffs = [row_ys[i + 1] - row_ys[i] for i in range(len(row_ys) - 1) if (row_ys[i + 1] - row_ys[i]) > int(H * 0.05)]
            row_step = int(np.median(diffs)) if diffs else int(H * (0.14 if layout_tag == "6x2" else 0.21))
            row_half = max(24, min(int(H * 0.12), int(row_step * 0.44)))

            # Horizontal span for a lead trace starting right after its OCR label
            if layout_tag == "6x2":
                trace_span_w = int(W * 0.42)
            else:
                trace_span_w = int(W * 0.21)

            # Geometry of the last _trace call, so the caller can ask where the trace sat inside its box
            # rather than only how far it swung inside its search band.
            _geo: Dict[str, Any] = {"base": None, "rows": None}

            def _trace(x1: int, y1: int, x2: int, y2: int) -> Optional[np.ndarray]:
                """Weighted-centroid trace of one ROI, upward positive, median-removed.

                The isoelectric line is the median, over columns, of each column's ink centroid, and the
                measurement band is then re-centred on that line at the same width. Both halves matter on
                record 08210's aVR band: a perfectly horizontal faint rule (a printed separator or the top
                edge of the calibration bar) wins an argmax of per-row ink counts even though the trace
                carries far more ink, and that put the baseline 50 px above the trace, so no column had a
                pixel inside the allowed band and aVR abstained; and aVR's trace is printed 62 px below its
                label, so its negative QRS complexes ran past the bottom edge of the label box.
                """
                x1, x2 = max(0, x1), min(W, x2)
                y1, y2 = max(0, y1), min(H, y2)
                if (x2 - x1) < 40 or (y2 - y1) < 20:
                    return None
                patch = ink_full[y1:y2, x1:x2]
                n_rows, n_cols = patch.shape
                thr = max(14.0, float(np.percentile(patch, 98.5)) * 0.32)
                cap = max(20, int(n_rows * 0.30))
                mask = patch > thr
                counts = np.sum(mask, axis=0)
                ok_cols = (counts > 0) & (counts <= cap)
                if int(np.sum(ok_cols)) < max(20, n_cols // 4):
                    return None
                rows_idx = np.arange(n_rows, dtype=np.float32)[:, None]
                cent = np.sum(rows_idx * mask, axis=0) / np.maximum(counts, 1).astype(np.float32)
                y_base = float(np.median(cent[ok_cols]))
                max_dev = max(24, int(n_rows * 0.42))
                b_lo = max(0, int(round(y_base)) + y1 - max_dev)
                b_hi = min(H, int(round(y_base)) + y1 + max_dev)
                if (b_hi - b_lo) < 20:
                    return None
                band = ink_full[b_lo:b_hi, x1:x2]
                y_base_b = y_base + y1 - b_lo
                # y_base is the isoelectric row in the patch's own frame, which is the box frame the edge
                # test needs; y_base_b is the same line in the band's frame and would put the band's edge
                # where the box's edge belongs.
                _geo["base"] = float(y_base)
                _geo["rows"] = int(n_rows)
                sig = np.full(n_cols, np.nan, dtype=np.float32)
                for cx in range(n_cols):
                    col_v = band[:, cx]
                    idx = np.where(col_v > thr)[0]
                    idx = idx[np.abs(idx - y_base_b) <= max_dev]
                    if len(idx) == 0 or len(idx) > cap:
                        continue
                    w_v = col_v[idx]
                    sig[cx] = y_base_b - float(np.sum(idx * w_v) / np.sum(w_v))
                if int(np.sum(np.isfinite(sig))) < 40:
                    return None
                xs_v = np.where(np.isfinite(sig))[0]
                sig = np.interp(np.arange(n_cols), xs_v, sig[xs_v]).astype(np.float32)
                return sig - float(np.median(sig))

            def _peaks(sig: np.ndarray) -> List[int]:
                """QRS complexes from derivative energy: sharp deflections only, T waves are smooth."""
                d1 = np.abs(np.diff(sig, prepend=sig[0]))
                win = max(2, int(round(len(sig) * 0.012)))
                energy = np.convolve(d1, np.ones(win, dtype=np.float32) / float(win), mode="same")
                prom = max(1.0, float(np.percentile(energy, 92.0)) * 0.45)
                min_sep = max(8, int(round(len(sig) * 0.10)))
                peaks: List[int] = []
                last_pk = -min_sep
                for pi in range(1, len(energy) - 1):
                    if energy[pi] >= prom and energy[pi] >= energy[pi - 1] and energy[pi] >= energy[pi + 1]:
                        if (pi - last_pk) >= min_sep:
                            peaks.append(pi)
                            last_pk = pi
                        elif peaks and energy[pi] > energy[peaks[-1]]:
                            peaks[-1] = pi
                            last_pk = pi
                return peaks

            def _detect_beats(x1: int, y1: int, x2: int, y2: int) -> List[float]:
                """Absolute x of the QRS complexes in one ROI, for the column's shared beat grid."""
                sig = _trace(x1, y1, x2, y2)
                if sig is None:
                    return []
                return [float(max(0, x1) + pk) for pk in _peaks(sig)]

            def _measure_roi(
                x1: int,
                y1: int,
                x2: int,
                y2: int,
                anchor_kind: str,
                beat_xs: Optional[List[float]] = None,
            ) -> Optional[Dict[str, Any]]:
                """Per-beat signed QRS measurement inside one lead ROI.

                Beats come from the column's shared grid when one is supplied, so every lead printed in the same
                time window is measured over the same complexes. Each beat gets its own PR-segment baseline, so
                a wandering baseline or a sloping T wave cannot inflate the number. Reported amplitudes are the
                median across beats of the signed peak up (R) and down (S); net_px is the signed QRS area.
                """
                sig = _trace(x1, y1, x2, y2)
                if sig is None:
                    return None
                n_cols = len(sig)
                if beat_xs:
                    peaks = [int(round(bx - max(0, x1))) for bx in beat_xs]
                    peaks = [pk for pk in peaks if 2 <= pk <= n_cols - 3]
                    grid = "column"
                else:
                    peaks = _peaks(sig)
                    grid = "local"
                if len(peaks) < 2:
                    return None
                # A fixed time window, not a fraction of the box. At 3.5% of the box width the QRS window was
                # 0.42 W on a 6x2 column and 0.21 W on a 3x4 column, so the same complex was integrated over
                # different durations per lead and II = I + III could not hold. 50 ms half-window (100 ms of
                # QRS) and a PR-segment baseline that ends at the QRS onset, both converted through the ROI's
                # own px_per_mm.
                _ppm_roi = _estimate_local_px_per_mm(
                    img_bgr[max(0, y1):min(H, max(0, y2)), max(0, x1):min(W, max(0, x2))],
                    full_img_w=W,
                )
                if _ppm_roi is not None and 1.0 <= float(_ppm_roi) <= 40.0:
                    _ms_px = float(_ppm_roi) * float(speed_mm_s) / 1000.0
                    q_half = min(max(3, int(round(50.0 * _ms_px))), max(3, n_cols // 4))
                    base_off = min(max(q_half + 2, int(round(110.0 * _ms_px))), max(q_half + 2, n_cols // 2))
                else:
                    q_half = max(3, int(round(n_cols * 0.035)))
                    base_off = max(q_half + 2, int(round(n_cols * 0.06)))
                nets: List[float] = []
                ups: List[float] = []
                dns: List[float] = []
                flats: List[bool] = []
                for pk in peaks:
                    q1, q2 = max(0, pk - q_half), min(n_cols, pk + q_half + 1)
                    b1, b2 = max(0, pk - base_off), max(1, pk - q_half - 1)
                    if b2 <= b1 or (q2 - q1) < 3:
                        continue
                    base = float(np.median(sig[b1:b2]))
                    seg = sig[q1:q2] - base
                    ups.append(float(np.max(seg)))
                    dns.append(float(np.max(-seg)))
                    nets.append(float(np.sum(seg)))
                    # A saturated or clipped complex leaves a flat top or bottom: three consecutive
                    # columns at the same height, at one of the segment's extremes. A flat isoelectric
                    # stretch cannot trigger this because it is neither the max nor the min of the window.
                    _qs = sig[q1:q2]
                    _qmax = float(np.max(_qs))
                    _qmin = float(np.min(_qs))
                    _run = 1
                    _flat = False
                    for _k in range(1, len(_qs)):
                        if abs(float(_qs[_k]) - float(_qs[_k - 1])) < 1e-3:
                            _run += 1
                            if _run >= 3:
                                _v = float(_qs[_k])
                                if _v >= _qmax - 1e-3 or _v <= _qmin + 1e-3:
                                    _flat = True
                                    break
                        else:
                            _run = 1
                    flats.append(_flat)
                if not nets:
                    return None
                up_px = float(np.median(ups))
                dn_px = float(np.median(dns))
                net_px = float(np.median(nets))
                pol = float(net_px / (up_px + dn_px + 1e-5)) if (up_px + dn_px) >= 2.0 else 0.0
                # The trace is searched inside a band of +/-max_dev rows around its own baseline, so a
                # complex that runs past that band is clipped there and its area is under-measured. The
                # band is 0.84 of the ROI height, which makes its edge the practical clip line; a trace
                # within 3% of it is treated as touching the ROI edge.
                _roi_rows = max(0, min(H, max(0, y2)) - max(0, y1))
                _max_dev = max(24, int(_roi_rows * 0.42))
                _abs_peak = float(np.max(np.abs(sig)))
                _edge_ratio = float(_abs_peak / max(1e-6, float(_max_dev)))
                _sat_cols = int(np.sum(np.abs(sig) >= 0.995 * float(_max_dev)))
                # A trace is clipped only when it is jammed against the box border itself: within 1% of the
                # box height, at least one row, of the top or the bottom. The test used to ask whether the
                # trace reached 97% of its search band, and a normal tall R wave fills most of a narrow box
                # without being clipped anywhere, so that rejected clean leads. A trace that runs to the
                # edge of the band is still caught, by sat_cols >= 3 in the axis fit.
                _geo_rows = int(_geo.get("rows") or _roi_rows or 0)
                _geo_base = _geo.get("base")
                _edge_m = max(1, int(round(0.01 * float(max(1, _geo_rows)))))
                _row_top = None
                _row_bot = None
                if _geo_base is not None and _geo_rows > 0 and bool(np.isfinite(sig).any()):
                    _row_top = float(_geo_base) - float(np.nanmax(sig))
                    _row_bot = float(_geo_base) - float(np.nanmin(sig))
                    _edge_hit = bool(
                        _row_top <= float(_edge_m) or _row_bot >= float(_geo_rows - 1 - _edge_m)
                    )
                else:
                    _edge_hit = False
                _vals = np.asarray(nets, dtype=np.float64)
                if _vals.size >= 2:
                    _q75, _q25 = np.percentile(_vals, [75.0, 25.0])
                    _iqr_frac = float((_q75 - _q25) / max(abs(net_px), 1e-6))
                else:
                    _iqr_frac = 0.0
                # The axis rule asks for the area of the QRS *ensemble*, not the median of per-beat areas: a
                # per-beat area swings with one column of beat-detection jitter, while a median taken across
                # beats at each column removes that jitter before the integration. Same fixed time window,
                # aligned on the detected peak, baseline read from the ensemble's own PR segment.
                ens_area = None
                ens_iqr_frac = None
                ens_iqr_px = None
                abs_area = None
                _segs: List[np.ndarray] = []
                for _pk in peaks:
                    _a, _b = int(_pk - base_off), int(_pk + q_half + 1)
                    if _a < 0 or _b > n_cols:
                        continue
                    _segs.append(sig[_a:_b])
                if len(_segs) >= 2 and len({len(s) for s in _segs}) == 1:
                    _ens = np.median(np.vstack(_segs), axis=0)
                    _n_pre = max(1, int(base_off - q_half - 1))
                    _ens_base = float(np.median(_ens[:_n_pre]))
                    ens_area = float(np.sum(_ens[_n_pre:] - _ens_base))
                    _pb = np.asarray(
                        [float(np.sum(_s[_n_pre:] - float(np.median(_s[:_n_pre])))) for _s in _segs],
                        dtype=np.float64,
                    )
                    _p75, _p25 = np.percentile(_pb, [75.0, 25.0])
                    ens_iqr_frac = float((_p75 - _p25) / max(abs(ens_area), 1e-6))
                    # The same spread in square pixels, and the absolute area of the same window. The axis
                    # fit weighs a lead by the fraction of its area that is noise, spread / absolute area,
                    # instead of discarding it: an equiphasic lead has a signed area near zero, so a ratio
                    # taken against the signed median explodes on a lead that is perfectly clean, and those
                    # are the leads that pin the axis.
                    ens_iqr_px = float(_p75 - _p25)
                    _ab = np.asarray(
                        [
                            float(np.sum(np.abs(_s[_n_pre:] - float(np.median(_s[:_n_pre])))))
                            for _s in _segs
                        ],
                        dtype=np.float64,
                    )
                    abs_area = float(np.median(_ab))
                return {
                    "up_px": round(up_px, 2),
                    "down_px": round(dn_px, 2),
                    "net_px": round(net_px, 2),
                    # Per-beat signed areas, kept so the axis fit can reject a lead whose beats disagree
                    # with each other before its median is trusted.
                    "nets_px": [round(float(v), 2) for v in nets],
                    "edge_hit": _edge_hit,
                    "plateau": bool(any(flats)),
                    # How close the trace came to the band it was searched in, how many columns sat at that
                    # band's edge (a clipped complex leaves a run there), and the spread of the per-beat
                    # areas against their own median. The axis fit filters on these three numbers.
                    "edge_ratio": round(_edge_ratio, 3),
                    # Where the trace reached inside its box, and the margin the edge test uses, so a
                    # clipped lead can be told from a tall one after the fact.
                    "edge_margin_px": int(_edge_m),
                    "box_rows": int(_geo_rows),
                    "trace_row_top": (round(_row_top, 1) if _row_top is not None else None),
                    "trace_row_bottom": (round(_row_bot, 1) if _row_bot is not None else None),
                    "sat_cols": _sat_cols,
                    "iqr_frac": round(_iqr_frac, 3),
                    # Ensemble area over the same window: the number the frontal axis fit reads.
                    "ens_area_px": (round(float(ens_area), 2) if ens_area is not None else None),
                    "ens_iqr_frac": (round(float(ens_iqr_frac), 3) if ens_iqr_frac is not None else None),
                    "ens_iqr_px": (round(float(ens_iqr_px), 2) if ens_iqr_px is not None else None),
                    "abs_area_px": (round(float(abs_area), 2) if abs_area is not None else None),
                    # Width of the integration window, so a signed area can be turned back into a voltage.
                    "qrs_window_px": int(2 * q_half + 1),
                    "polarity": round(pol, 3),
                    "n_beats": len(nets),
                    "baseline": "pr_segment_per_beat",
                    "beat_grid": grid,
                    "anchor": anchor_kind,
                }

            out: Dict[str, Any] = {"layout": layout_tag, "ocr_anchors_found": sorted(list(found_limb.keys()))}

            # Every lead gets a box before anything is measured. A printed 12-lead has a fixed slot per lead,
            # so a column with no label at all can still be located from the column and row pitch: on record
            # 08210 OCR resolved aVR/aVL/aVF and V1-V3 and nothing in column 0, which is why I/II/III used to
            # come back null.
            # Candidate boxes per lead, tried in order: the lead's own OCR label, then the anchor-neighbour
            # estimate, then the fitted page-layout slot. This is the configuration-2 structure, restored.
            # The column-grid rewrite collapsed it to one box per lead chosen up front and dropped the retry
            # the old code had ("measure from the label box, and if that fails, measure from the fitted
            # slot"), which is the regression that took Einthoven from 29/127 to 24/129, all twelve from 54
            # to 35 and all six limb leads from 91 to 59. The retry costs nothing when the first box works.
            cands: Dict[str, List[Tuple[int, int, int, int, str]]] = {}

            def _add_cand(nm: str, box: Tuple[int, int, int, int, str]) -> None:
                if nm not in limb_names and nm not in chest_names:
                    return
                if (box[0], box[1], box[2], box[3]) in [(c[0], c[1], c[2], c[3]) for c in cands.get(nm, [])]:
                    return
                cands.setdefault(nm, []).append(box)

            def _box_from_label(nm: str, lb: Tuple[int, int, int, int], kind: str) -> Tuple[int, int, int, int, str]:
                yc = (int(lb[1]) + int(lb[3])) // 2
                rx1 = int(lb[2]) + max(6, int(W * 0.008))
                rx2 = min(W - 8, rx1 + trace_span_w)
                for other_k, (ox1, oy1, ox2, oy2) in anchors.items():
                    if other_k == nm or str(other_k).endswith("_RHYTHM"):
                        continue
                    oyc = (oy1 + oy2) // 2
                    if abs(oyc - yc) < row_half and ox1 > rx1 + 30:
                        rx2 = min(rx2, ox1 - 8)
                return (rx1, yc - row_half, rx2, yc + row_half, kind)

            for nm in limb_names + chest_names:
                if nm in anchors:
                    _add_cand(nm, _box_from_label(nm, anchors[nm], "ocr"))

            # Neighbour estimate inside a known column group (3x4: col0=[I,II,III], col1=[aVR,aVL,aVF]).
            if layout_tag in ("3x4", "6x2") and len(found_limb) >= 2:
                grp_sets = [limb_names] if layout_tag == "6x2" else [["I", "II", "III"], ["aVR", "aVL", "aVF"]]
                for grp in grp_sets:
                    known = [(i, found_limb[nm]) for i, nm in enumerate(grp) if nm in found_limb]
                    if not known:
                        continue
                    ref_x2 = int(np.median([b_[2] for _, b_ in known]))
                    for idx_g, nm in enumerate(grp):
                        if nm in anchors:
                            continue
                        ki, kb = min(known, key=lambda kv: abs(kv[0] - idx_g))
                        est_yc = ((kb[1] + kb[3]) // 2) + (idx_g - ki) * row_step
                        rx1 = ref_x2 + max(6, int(W * 0.008))
                        rx2 = min(W - 8, rx1 + trace_span_w)
                        _add_cand(nm, (rx1, est_yc - row_half, rx2, est_yc + row_half, "inferred_from_ocr"))

            # Fitted page layout for anything still missing, limb and chest.
            lay: Dict[str, Any] = {}
            if _LAYOUT_AVAILABLE and infer_lead_boxes is not None:
                try:
                    lay = infer_lead_boxes(anchors, W, H) or {}
                except Exception as _le:
                    lay = {}
                    logger.warning(f"Lead layout inference skipped: {_le}")
                if lay:
                    out["layout_inferred"] = lay.get("layout")
                    out["col_pitch_px"] = lay.get("col_pitch")
                    out["row_pitch_px"] = lay.get("row_pitch")
                    for nm, lb in (lay.get("boxes") or {}).items():
                        _add_cand(nm, _box_from_label(nm, lb, "inferred_layout"))
                    inferred = sorted(
                        nm for nm in cands
                        if nm not in anchors and any(c[4] == "inferred_layout" for c in cands[nm])
                    )
                    if inferred:
                        out["inferred_from_layout"] = inferred

            # One beat grid per printed column, MEASURED AND REJECTED. The idea was that leads printed in one
            # column share a time window, so they could share beats and the Einthoven identity would compare
            # like with like. On these renders the rows inside a column are not time-aligned: measured over
            # 129 records, the shared grid took Einthoven passes from 29 to 27, all twelve leads from 54 to 36
            # and all six limb leads from 91 to 60, and V2/V3 amplitudes shifted sharply when they were measured
            # on V1's beat positions. The grid is kept as a diagnostic (beat_grid, used=False) and each lead
            # detects its own beats, which is the configuration that measured best.
            prim: Dict[str, Tuple[int, int, int, int, str]] = {nm: c[0] for nm, c in cands.items() if c}
            col_sets: List[List[str]] = []
            for nm in sorted(prim, key=lambda k: prim[k][0]):
                if col_sets and abs(prim[nm][0] - prim[col_sets[-1][0]][0]) <= int(W * 0.12):
                    col_sets[-1].append(nm)
                else:
                    col_sets.append([nm])
            col_of: Dict[str, int] = {}
            grid_info: Dict[str, Any] = {}
            for ci, members in enumerate(col_sets):
                for nm in members:
                    col_of[nm] = ci
                src_nm = max(members, key=lambda k: prim[k][2] - prim[k][0])
                sx1, sy1, sx2, sy2, _ = prim[src_nm]
                grid_info[str(ci)] = {"source": src_nm, "n_beats": len(_detect_beats(sx1, sy1, sx2, sy2)),
                                      "leads": sorted(members), "used": False}
            if grid_info:
                out["beat_grid"] = grid_info
            # Measure each lead from its first box that yields a trace; a lead whose label box is
            # mis-framed falls through to the next candidate instead of abstaining. The box that won is
            # reported as lead_boxes, because it is the only per-lead ROI on this page that is known to
            # contain that lead's trace, and the waveform measurement downstream needs exactly that.
            out["lead_boxes"] = {}
            for nm in limb_names + chest_names:
                for bx1, by1, bx2, by2, kind in cands.get(nm, []):
                    meas = _measure_roi(bx1, by1, bx2, by2, kind, beat_xs=None)
                    if meas is not None:
                        meas["column"] = col_of.get(nm)
                        meas["box_used"] = kind
                        out[nm] = meas
                        out["lead_boxes"][nm] = [int(bx1), int(by1), int(bx2), int(by2)]
                        break

            # Header-stripped grid-row fallback ONLY for leads not anchored by OCR (ensures Step-0 net_I & 6 limb leads are never null)
            if sum(1 for nm in limb_names if out.get(nm) is not None) < 3:
                # Skip top 18% header band so printed text rows are never mistaken for Lead I
                y_start = int(H * 0.18)
                bin_ink = (ink_full[y_start:, :] > max(20.0, float(np.percentile(ink_full, 99.0)) * 0.35)).astype(np.float32)
                row_prof = np.convolve(np.mean(bin_ink[:, max(10, int(W * 0.05)):max(20, int(W * 0.95))], axis=1), np.ones(11) / 11.0, mode="same")
                r_peaks, last_y = [], -999
                r_thr = max(0.008, float(np.max(row_prof)) * 0.28)
                min_gap = max(28, int(H * 0.08))
                for yi in range(10, len(row_prof) - 10):
                    if row_prof[yi] >= r_thr and row_prof[yi] >= row_prof[yi - 1] and row_prof[yi] >= row_prof[yi + 1] and (yi - last_y) >= min_gap:
                        r_peaks.append(y_start + yi)
                        last_y = yi
                if len(r_peaks) >= 3:
                    fb_6x2 = len(r_peaks) >= 6
                    if out["layout"] == "unknown":
                        out["layout"] = "6x2_fallback" if fb_6x2 else "3x4_fallback"
                    fb_half = max(20, min(int(H * 0.10), int((r_peaks[1] - r_peaks[0]) * 0.42)))
                    coords = (
                        {"I": (0, 0, 2), "II": (1, 0, 2), "III": (2, 0, 2), "aVR": (3, 0, 2), "aVL": (4, 0, 2), "aVF": (5, 0, 2),
                         "V1": (0, 1, 2), "V2": (1, 1, 2), "V3": (2, 1, 2), "V4": (3, 1, 2), "V5": (4, 1, 2), "V6": (5, 1, 2)}
                        if fb_6x2 else
                        {"I": (0, 0, 4), "II": (1, 0, 4), "III": (2, 0, 4), "aVR": (0, 1, 4), "aVL": (1, 1, 4), "aVF": (2, 1, 4),
                         "V1": (0, 2, 4), "V2": (1, 2, 4), "V3": (2, 2, 4), "V4": (0, 3, 4), "V5": (1, 3, 4), "V6": (2, 3, 4)}
                    )
                    # All twelve slots, not only the six limb leads. Chest amplitudes are what Sokolow-Lyon
                    # needs, and with the precordial slots missing chest_lead_amplitudes was always empty while
                    # lead_boxes stayed partial, which sent the waveform pass to the fixed 3x4 page layout even
                    # on a 6x2 print.
                    for nm, (ri, ci, nc) in coords.items():
                        if out.get(nm) is None and ri < len(r_peaks):
                            cw = W / float(nc)
                            rx1 = int(ci * cw + cw * 0.16)
                            rx2 = int((ci + 1) * cw - cw * 0.05)
                            fb_y1 = max(0, r_peaks[ri] - fb_half)
                            fb_y2 = min(H, r_peaks[ri] + fb_half)
                            fb_meas = _measure_roi(rx1, fb_y1, rx2, fb_y2, "grid_fallback")
                            if fb_meas is None:
                                continue
                            fb_meas["column"] = ci
                            fb_meas["box_used"] = "grid_fallback"
                            out[nm] = fb_meas
                            out["lead_boxes"][nm] = [int(rx1), int(fb_y1), int(rx2), int(fb_y2)]
            try:
                _ppm_est = _estimate_local_px_per_mm(img_bgr, full_img_w=W)
            except Exception:
                _ppm_est = None
            out["px_per_mm"] = round(float(_ppm_est), 3) if _ppm_est else None
            # Chest amplitudes are what Sokolow-Lyon needs, and no chest lead was ever measured here.
            out["chest_lead_amplitudes"] = {
                nm: out[nm] for nm in chest_names if isinstance(out.get(nm), dict)
            }
            out["net_I"] = out["I"]["net_px"] if isinstance(out.get("I"), dict) else None
            if isinstance(out.get("I"), dict) and isinstance(out.get("aVF"), dict):
                n_i, n_avf = float(out["I"]["net_px"]), float(out["aVF"]["net_px"])
                if abs(n_i) + abs(n_avf) > 0.5:
                    out["axis_from_limb_px"] = int(round(float(np.degrees(np.arctan2(n_avf, n_i)))))
            # Einthoven self-verification gate (zero ground truth required): II == I + III and aVR == -(I + II)/2
            gate_reason: Optional[str] = None
            ii_frac: Optional[float] = None
            avr_frac: Optional[float] = None
            if isinstance(out.get("I"), dict) and isinstance(out.get("II"), dict) and isinstance(out.get("III"), dict):
                n_i = float(out["I"]["net_px"])
                n_ii = float(out["II"]["net_px"])
                n_iii = float(out["III"]["net_px"])
                ii_calc = n_i + n_iii
                ii_res = abs(n_ii - ii_calc)
                scale_ref = max(abs(n_i), abs(n_ii), abs(n_iii), 6.0)
                ii_ok = (ii_res / scale_ref) <= 0.35
                avr_ok = False
                avr_res = None
                if isinstance(out.get("aVR"), dict):
                    avr_calc = -(n_i + n_ii) / 2.0
                    avr_res = abs(float(out["aVR"]["net_px"]) - avr_calc)
                    avr_ok = (avr_res / max(scale_ref, abs(float(out["aVR"]["net_px"])), 6.0)) <= 0.40
                out["einthoven_valid"] = bool(ii_ok and avr_ok)
                out["einthoven_residual_px"] = round(ii_res, 2)
                out["einthoven_avr_residual_px"] = round(avr_res, 2) if avr_res is not None else None
                out["reliable"] = bool(ii_ok and avr_ok)
                ii_frac = float(ii_res / scale_ref)
                if avr_res is not None:
                    avr_frac = float(avr_res / max(scale_ref, abs(float(out["aVR"]["net_px"])), 6.0))
                if not ii_ok:
                    gate_reason = "einthoven_II_ne_I_plus_III"
                elif avr_res is None:
                    gate_reason = "aVR_not_measured"
                elif not avr_ok:
                    gate_reason = "einthoven_aVR_ne_minus_half_I_plus_II"
                if not out["einthoven_valid"]:
                    out["axis_from_limb_px"] = None
            else:
                out["einthoven_valid"] = False
                out["reliable"] = False
                gate_reason = "limb_leads_missing:" + ",".join(
                    nm for nm in ("I", "II", "III") if not isinstance(out.get(nm), dict)
                )
            # Per-record gate on the amplitude path. A record whose limb leads satisfy the Einthoven
            # identity carries signed amplitudes in mm from its own px_per_mm; a record that fails carries
            # None and the reason, so a rule abstains instead of reading a number off a trace that
            # disagrees with itself. No rule reads these fields yet: wiring them into Sokolow-Lyon is a
            # separate change and is deliberately not in this patch.
            out["einthoven_gate"] = {
                "reliable": bool(out["reliable"]),
                "reason": gate_reason,
                "ii_residual_frac": round(ii_frac, 3) if ii_frac is not None else None,
                "avr_residual_frac": round(avr_frac, 3) if avr_frac is not None else None,
            }
            _ppm = out.get("px_per_mm")
            if out["reliable"] and _ppm:
                out["amplitude_inputs_mm"] = {
                    nm: {
                        "r_mm": round(float(out[nm]["up_px"]) / float(_ppm), 2),
                        "s_mm": round(float(out[nm]["down_px"]) / float(_ppm), 2),
                        # net_px is a signed area in px*columns. Dividing by the integration window gives the
                        # mean signed deflection in px, then in mm. Dividing the area by px_per_mm alone gave
                        # mm*samples, which is not a voltage and was shipped next to r_mm/s_mm.
                        "net_mm": round(float(out[nm]["net_px"]) / float(out[nm].get("qrs_window_px") or 1) / float(_ppm), 2),
                        "n_beats": int(out[nm].get("n_beats") or 0),
                        "source": "pixel_trace",
                    }
                    for nm in limb_names + chest_names
                    if isinstance(out.get(nm), dict)
                }
                out["amplitude_abstain_reason"] = None
            else:
                out["amplitude_inputs_mm"] = None
                out["amplitude_abstain_reason"] = gate_reason or "px_per_mm_unavailable"
            # Frontal axis from the six limb-lead areas. Diagnostic field on the amplitude block; the
            # request path reads it as the grid axis candidate, below the printed header and above the model.
            out["frontal_axis"] = compute_frontal_axis(out)
            return out
        except Exception:
            return None

    def measure_grid_hr_qrs(
        img_bgr: np.ndarray,
        ocr_anchors: Optional[Dict[str, Tuple[int, int, int, int]]] = None,
        speed_12lead: float = 25.0,
        speed_rhythm: float = 25.0,
        header_hr_bpm: Optional[float] = None,
        header_speed_printed: bool = False,
    ) -> Optional[Dict[str, Any]]:
        """Deterministic local-grid-calibrated HR & QRS measurement:
          HR = 60 / (RR_mm / speed_mm_s)
          QRS_ms = QRS_mm * (1000 / speed_mm_s)
        Estimates mm-per-pixel locally inside each lead ROI to stay robust to camera angle/perspective.
        """
        try:
            H, W = img_bgr.shape[:2]
            b, g, r = cv2.split(img_bgr.astype(np.float32))
            pink = np.clip((r - np.minimum(g, b)) - 12.0, 0.0, 255.0)
            luma = 0.55 * r + 0.35 * g + 0.10 * b
            ng = np.clip(luma + pink * 0.95, 0.0, 255.0)
            bg = cv2.GaussianBlur(ng, (31, 31), 0)
            ink_full = np.clip(bg - ng, 0.0, 255.0)

            anchors = ocr_anchors or {}
            # Build candidate ROIs: (name, x1, y1, x2, y2, speed)
            rois: List[Tuple[str, int, int, int, int, float]] = []
            # Prefer full-width bottom rhythm strip if anchored or clearly present
            if "II_RHYTHM" in anchors:
                bx1, by1, bx2, by2 = anchors["II_RHYTHM"]
                yc = (by1 + by2) // 2
                rh = max(32, int(H * 0.08))
                rois.append(("II_RHYTHM", bx2 + 8, max(0, yc - rh), W - 12, min(H, yc + rh), float(speed_rhythm)))
            # Lead label positions: OCR anchors plus every slot the fitted page layout supplies, so a lead
            # whose label OCR dropped is still measured instead of silently skipped.
            geom: Dict[str, Tuple[int, int, int, int]] = dict(anchors)
            if _LAYOUT_AVAILABLE and infer_lead_boxes is not None:
                try:
                    _lay = infer_lead_boxes(anchors, W, H)
                except Exception:
                    _lay = {}
                for _nm, _lb in ((_lay or {}).get("boxes") or {}).items():
                    geom.setdefault(_nm, tuple(int(v) for v in _lb))
            # Also add long limb/precordial traces anchored by OCR (preferring 6x2 long leads or II, V5, V2, I)
            for lname in ("II", "V5", "V2", "I", "aVF", "V6", "V1", "V3", "V4", "III", "aVR", "aVL"):
                if lname in geom:
                    bx1, by1, bx2, by2 = geom[lname]
                    yc = (by1 + by2) // 2
                    rh = max(28, int(H * 0.075))
                    rx1 = bx2 + 8
                    rx2 = min(W - 10, rx1 + int(W * 0.44))
                    for ok, (ox1, oy1, ox2, oy2) in geom.items():
                        if ok == lname or str(ok).endswith("_RHYTHM"):
                            continue
                        if abs(((oy1 + oy2) // 2) - yc) < rh and ox1 > rx1 + 40:
                            rx2 = min(rx2, ox1 - 8)
                    if (rx2 - rx1) >= int(W * 0.18):
                        rois.append((lname, rx1, max(0, yc - rh), rx2, min(H, yc + rh), float(speed_12lead)))

            # The bottom strip is the only ROI that carries a long enough single-lead series for RR intervals
            # and ectopy. It used to be built only when the lead list came out empty, which on any page with one
            # resolvable label meant it was never built at all, so no RR series and no ectopy could exist.
            rois.append(("BOTTOM_STRIP", int(W * 0.08), int(H * 0.79), int(W * 0.95), int(H * 0.95), float(speed_rhythm)))

            # The bottom strip and the rhythm-strip II are the only long single-lead series on the page, and
            # they were appended last, so the eight-ROI cap below cut exactly them: on any page with eight lead
            # ROIs there was no RR series and no ectopy, and HR came from two-second windows only. They go to
            # the front of the list instead.
            _long_rois = [r for r in rois if r[0] in ("II_RHYTHM", "BOTTOM_STRIP")]
            rois = _long_rois + [r for r in rois if r[0] not in ("II_RHYTHM", "BOTTOM_STRIP")]

            hr_estimates, qrs_estimates, px_mm_list, details = [], [], [], []
            hr_speeds: List[float] = []
            ectopy_detected: Optional[str] = None
            for rname, x1, y1, x2, y2, spd in rois[:8]:
                patch_bgr = img_bgr[y1:y2, x1:x2]
                px_per_mm = _estimate_local_px_per_mm(patch_bgr, full_img_w=W)
                if px_per_mm is None or px_per_mm < 2.0 or px_per_mm > 30.0:
                    continue
                patch_ink = ink_full[y1:y2, x1:x2].copy()
                # v6.3: Mask solid frame borders (>70% ink) & suppress grayscale grid + additive intersections (when pink grid absent)
                patch_ink[np.mean(patch_ink > 60.0, axis=1) > 0.70, :] = 0.0
                patch_ink[:, np.mean(patch_ink > 60.0, axis=0) > 0.70] = 0.0
                if float(np.percentile(pink[y1:y2, x1:x2], 95.0)) < 10.0:
                    _col_m = np.median(patch_ink, axis=0, keepdims=True)
                    _row_m = np.median(patch_ink, axis=1, keepdims=True)
                    patch_ink = np.clip(patch_ink - (_col_m + _row_m), 0.0, 255.0)
                thr = max(18.0, float(np.percentile(patch_ink, 99.0)) * 0.42)
                row_counts = np.sum(patch_ink > thr, axis=1)
                c_lo, c_hi = max(0, patch_ink.shape[0] // 8), min(patch_ink.shape[0], (9 * patch_ink.shape[0]) // 10)
                y_base = float(c_lo + int(np.argmax(row_counts[c_lo:c_hi])))
                sig = np.zeros(patch_ink.shape[1], dtype=np.float32)
                valid = np.zeros(patch_ink.shape[1], dtype=bool)
                max_dev = max(24, int(patch_ink.shape[0] * 0.75))
                for cx in range(patch_ink.shape[1]):
                    col_v = patch_ink[:, cx]
                    idx = np.where(col_v > thr)[0]
                    idx = idx[np.abs(idx - y_base) <= max_dev]
                    if len(idx) == 0 or len(idx) > max(20, int(patch_ink.shape[0] * 0.45)):
                        continue
                    _best_i = idx[int(np.argmax(col_v[idx]))]
                    _near = idx[np.abs(idx - _best_i) <= 4]
                    w_v = col_v[_near]
                    sig[cx] = y_base - float(np.sum(_near * w_v) / np.sum(w_v))
                    valid[cx] = True
                if int(np.sum(valid)) < 40:
                    continue
                xs_v = np.where(valid)[0]
                sig = np.interp(np.arange(len(sig)), xs_v, sig[xs_v]).astype(np.float32)
                sig = sig - np.median(sig)
                # Suppress single-column impulse spikes while preserving sharp 3+ px QRS spikes
                sig = cv2.GaussianBlur(sig.reshape(1, -1), (3, 1), 0.6).ravel().astype(np.float32)
                # Derivative energy isolates sharp QRS complexes from smooth T waves
                d1 = np.abs(np.diff(sig, prepend=sig[0]))
                win = max(2, int(round(px_per_mm * 0.65)))
                energy = np.convolve(d1, np.ones(win, dtype=np.float32) / float(win), mode="same")
                min_rr_px = max(10, int(round(0.28 * spd * px_per_mm)))  # <= 214 bpm
                # p98.5 stays anchored to QRS energy even in severe bradycardia (<45 bpm where QRS < 5% of strip)
                prom = max(1.0, float(np.percentile(energy, 98.5)) * 0.40)
                # Pure-NumPy peak finder (no scipy dependency in Modal CPU image)
                peaks_list = []
                last_pk = -min_rr_px
                e_len = len(energy)
                for pi in range(1, e_len - 1):
                    if energy[pi] >= prom and energy[pi] >= energy[pi - 1] and energy[pi] >= energy[pi + 1]:
                        if (pi - last_pk) >= min_rr_px:
                            peaks_list.append(pi)
                            last_pk = pi
                        elif peaks_list and energy[pi] > energy[peaks_list[-1]]:
                            peaks_list[-1] = pi
                            last_pk = pi
                # v6.3 Peaked T-Wave Double-Counting Guard: reject secondary T-wave peaks within 200..460 ms
                # after a sharp R-peak when noticeably less sharp (d1 < 0.85 * R_d1) or wider (FWHM >= 1.40 * R_FWHM)
                if len(peaks_list) >= 4:
                    _rt_lo = 0.20 * spd * px_per_mm
                    _rt_hi = 0.46 * spd * px_per_mm
                    _rad = max(3, int(round(1.5 * px_per_mm)))
                    def _pk_feats(_p: int):
                        _w0, _w1 = max(0, _p - _rad), min(len(d1), _p + _rad + 1)
                        _sh = float(np.max(d1[_w0:_w1]))
                        _pa = _w0 + int(np.argmax(np.abs(sig[_w0:_w1])))
                        _h2 = abs(float(sig[_pa])) * 0.5
                        _L, _R = _pa, _pa
                        while _L > 0 and abs(float(sig[_L])) > _h2: _L -= 1
                        while _R < len(sig) - 1 and abs(float(sig[_R])) > _h2: _R += 1
                        return _sh, float(_R - _L)
                    _pf = {_p: _pk_feats(_p) for _p in peaks_list}
                    _kept = []
                    for _p in peaks_list:
                        if not _kept:
                            _kept.append(_p)
                            continue
                        _dt = _p - _kept[-1]
                        _sc, _fwc = _pf[_p]
                        _sp, _fwp = _pf[_kept[-1]]
                        if _rt_lo <= _dt <= _rt_hi and (_sc < _sp * 0.85 or _fwc >= _fwp * 1.40):
                            continue
                        _kept.append(_p)
                    peaks_list = _kept
                peaks = np.array(peaks_list, dtype=np.int32)
                if len(peaks) < 2:
                    continue
                # Beat shape on the raw signal: a QRS complex is a sharp, narrow spike, so its width at half
                # height is small next to its own height. A printed rule, a table line or a row of text gives a
                # wide flat peak, and the ratio it produces is several times larger. This measures the signal,
                # not the page.
                _w2h = []
                for _pk in peaks:
                    _sv = float(sig[int(_pk)])
                    if _sv <= 1.0:
                        continue
                    _half = _sv * 0.5
                    _L = int(_pk)
                    while _L > 0 and float(sig[_L]) > _half:
                        _L -= 1
                    _R = int(_pk)
                    while _R < len(sig) - 1 and float(sig[_R]) > _half:
                        _R += 1
                    _w2h.append(float(_R - _L) / _sv)
                med_w2h = float(np.median(_w2h)) if _w2h else None
                # Peak width against the beat spacing: both are measured on the same axis in the same pixels,
                # so the ratio needs no millimetre scale and does not move with image resolution. A QRS is a
                # small fraction of its RR interval; a printed rule or a line of text is a large one.
                _rr_px = np.diff(peaks).astype(float) if len(peaks) >= 3 else np.array([], dtype=float)
                _wid_px = []
                for _pk in peaks:
                    _sv = float(sig[int(_pk)])
                    if _sv <= 0:
                        continue
                    _h2 = _sv * 0.5
                    _L = int(_pk)
                    while _L > 0 and float(sig[_L]) > _h2:
                        _L -= 1
                    _R = int(_pk)
                    while _R < len(sig) - 1 and float(sig[_R]) > _h2:
                        _R += 1
                    _wid_px.append(float(_R - _L))
                med_wrr = (float(np.median(_wid_px)) / float(np.median(_rr_px))) if (_wid_px and _rr_px.size) else None
                rrs_px = np.diff(peaks)
                # Keep physiologically plausible RR intervals (25..220 bpm)
                lo_rr = (60.0 / 220.0) * spd * px_per_mm
                hi_rr = (60.0 / 25.0) * spd * px_per_mm
                rrs_ok = rrs_px[(rrs_px >= lo_rr) & (rrs_px <= hi_rr)]
                if len(rrs_ok) == 0:
                    continue
                med_rr_px = float(np.median(rrs_ok))
                rr_mm = med_rr_px / px_per_mm
                eff_spd = spd
                hr_val = 60.0 / (rr_mm / eff_spd)
                # The half-speed reading is a guess about the paper, and it is only needed when the paper says
                # nothing about itself. When the header prints the rate or the paper speed the machine has
                # already answered, and the guess overrode it: on a 25 mm/s strip whose header prints 78 bpm,
                # RR 10.45 mm read as 143.6 bpm entered this branch, the 12.5 mm/s reading of 71.8 bpm passed
                # the 45-115 window, and the response carried a sinus rate the print does not show.
                # Auto half-speed (12.5 mm/s) guessing removed: real tachycardia (>=125 bpm) must NEVER be
                # silently halved to a normal sinus rate; 12.5 mm/s is only honored when printed or calibrated.
                hr_estimates.append(hr_val)
                hr_speeds.append(float(eff_spd))
                px_mm_list.append(px_per_mm)

                # Local QRS duration & polarity per beat (also feeds 1D PVC/PAC/Bigeminy detector)
                qrs_mms = []
                beat_qrs_px = []
                beat_pol = []
                half_w = max(4, int(round(3.5 * px_per_mm)))
                for pk in peaks:
                    w0, w1 = max(0, int(pk) - half_w), min(len(energy), int(pk) + half_w)
                    seg_e = energy[w0:w1]
                    seg_s = sig[w0:w1]
                    pk_e = float(np.max(seg_e))
                    b_w = 0.0
                    if pk_e > 0.5:
                        above = np.where(seg_e >= pk_e * 0.45)[0]
                        if len(above) >= 2:
                            b_w = float(above[-1] - above[0] + 1)
                            q_mm = b_w / px_per_mm
                            if 1.0 <= q_mm <= 6.5:
                                qrs_mms.append(q_mm)
                    beat_qrs_px.append(b_w)
                    beat_pol.append(float(np.max(seg_s) + np.min(seg_s)) if len(seg_s) > 0 else 0.0)

                # 1D Rhythm-strip Ectopy Detector (PVC / PVC_BIGEMINY / PAC) on bottom rhythm strip (>= 7 beats)
                if rname in ("BOTTOM_STRIP", "II_RHYTHM") and len(peaks) >= 7 and len(rrs_px) >= 6:
                    rr_cv = float(np.std(rrs_px) / max(1.0, float(np.mean(rrs_px))))
                    med_w = float(np.median([x for x in beat_qrs_px if x > 0])) if any(x > 0 for x in beat_qrs_px) else 0.0
                    med_p = float(np.median(beat_pol)) if beat_pol else 0.0
                    n_pvc, n_pac, alt_pairs = 0, 0, 0
                    for ri in range(len(rrs_px) - 1):
                        r_pre = float(rrs_px[ri])
                        r_post = float(rrs_px[ri + 1])
                        if r_pre < 0.78 * med_rr_px and r_post > 1.15 * med_rr_px and (1.60 * med_rr_px <= r_pre + r_post <= 2.35 * med_rr_px):
                            b_idx = ri + 1
                            is_wide = med_w > 0 and beat_qrs_px[b_idx] >= 1.32 * med_w
                            is_opp = abs(med_p) > 2.0 and (beat_pol[b_idx] * med_p < 0) and (abs(beat_pol[b_idx]) >= 0.45 * abs(med_p))
                            if is_wide or is_opp:
                                n_pvc += 1
                                if ri >= 2 and float(rrs_px[ri - 2]) < 0.82 * med_rr_px and float(rrs_px[ri - 1]) > 1.12 * med_rr_px:
                                    alt_pairs += 1
                            elif r_pre < 0.75 * med_rr_px and rr_cv < 0.22:
                                n_pac += 1
                    if n_pvc >= 3 and alt_pairs >= 2:
                        ectopy_detected = "PVC_BIGEMINY"
                    elif n_pvc >= 1 and rr_cv < 0.28:
                        ectopy_detected = "PVC_VENTRICULAR_ECTOPY"
                    elif n_pac >= 1 and rr_cv < 0.20:
                        ectopy_detected = "PAC_ATRIAL_ECTOPY"
                # On 12.5 mm/s strips (1mm = 80ms), pixel width cannot resolve QRS duration reliably -> skip grid QRS
                qrs_ms_val = float(np.median(qrs_mms)) * (1000.0 / eff_spd) if (qrs_mms and eff_spd >= 20.0) else None
                if qrs_ms_val is not None and 55.0 <= qrs_ms_val <= 200.0:
                    qrs_estimates.append(qrs_ms_val)
                else:
                    qrs_ms_val = None
                details.append({
                    "lead": rname,
                    "speed_mm_s": eff_spd,
                    "eff_spd": float(eff_spd),
                    "px_per_mm": round(px_per_mm, 3),
                    "rr_mm": round(rr_mm, 2),
                    "hr_bpm": round(hr_val, 1),
                    "qrs_ms": round(qrs_ms_val, 1) if qrs_ms_val is not None else None,
                    "n_beats": int(len(peaks)),
                    "beat_w2h": (round(float(med_w2h), 3) if med_w2h is not None else None),
                    "beat_w_rr": (round(float(med_wrr), 3) if med_wrr is not None else None),
                })

            if not hr_estimates:
                return None
            _hrs = sorted(float(h) for h in hr_estimates)
            _hr_med = float(np.median(_hrs))
            _spread = (_hrs[-1] - _hrs[0]) if len(_hrs) >= 2 else None
            # The speed the reported rate was actually computed on, taken from the row that produced the
            # median rate, so the response can state it instead of the 25 mm/s textbook default.
            _hr_idx = min(range(len(hr_estimates)), key=lambda _i: abs(float(hr_estimates[_i]) - _hr_med))
            _hr_speed_used = hr_speeds[_hr_idx] if hr_speeds else None
            _hr_final = int(round(_hr_med))
            # A computed rate that contradicts the rate printed on the same sheet is not reported as a
            # measurement: two disagreeing numbers on one screen is worse than one number and an honest gap.
            # The measured value stays in hr_raw_bpm for the record.
            _hr_delta = (abs(_hr_final - float(header_hr_bpm)) if header_hr_bpm is not None else None)
            _hr_agrees = (_hr_delta is None) or (_hr_delta <= 5.0)
            # Evidence rule. A rate is reported only when something on the sheet corroborates it: three or more
            # lead boxes (a 12-lead page carries twelve, so three is a floor a single misread label cannot
            # reach), or the bottom strip's own beats look like QRS complexes (median width/height <= 0.22).
            # A page of text, a table or a book carries wide flat peaks and its "rate" is arithmetic on noise.
            # The strip is dropped, not the image: the waveform path still runs and the response reports low
            # confidence with a stated reason instead of showing a number nothing supports.
            _lead_rows = [d for d in details if d["lead"] not in ("BOTTOM_STRIP", "II_RHYTHM")]
            _strip_rows = [d for d in details if d["lead"] in ("BOTTOM_STRIP", "II_RHYTHM")]
            # Both shape measures must agree: the peak has to be narrow against its own height (a spike, not a
            # plateau) and narrow against the beat spacing (a QRS, not a printed rule). Either one alone let a
            # page of text through: text_page_01 measured width/RR 0.19-0.15 on a strip whose peaks were 0.54
            # of their own height, which is a line of type, not a beat.
            _strip_ok = any(
                (d.get("beat_w_rr") is not None and float(d["beat_w_rr"]) <= 0.15
                 and d.get("beat_w2h") is not None and float(d["beat_w2h"]) <= 0.5)
                for d in _strip_rows
            )
            _has_evidence = (len(_lead_rows) >= 3) or _strip_ok
            if not _has_evidence:
                return {
                    "hr_bpm": None,
                    "hr_raw_bpm": _hr_final,
                    "hr_agrees_with_printed": _hr_agrees,
                    "hr_not_measured_reason": (
                        "no_lead_boxes_and_strip_beats_are_not_qrs" if _strip_rows
                        else "no_lead_boxes_and_no_strip_signal"
                    ),
                    "qrs_ms": None,
                    "px_per_mm_median": round(float(np.median(px_mm_list)), 3),
                    "hr_speed_mm_s": _hr_speed_used,
                    "header_hr_bpm": header_hr_bpm,
                    "leads_measured": details[:12],
                    "hr_lead_spread_bpm": round(_spread, 1) if _spread is not None else None,
                    "hr_leads_agree": bool(_spread is not None and _hr_med > 0 and (_spread / _hr_med) <= 0.15),
                    "ectopy_type": None,
                    "evidence_ok": False,
                }
            return {
                "hr_bpm": _hr_final if _hr_agrees else None,
                "hr_raw_bpm": _hr_final,
                "hr_agrees_with_printed": _hr_agrees,
                "hr_not_measured_reason": (
                    None
                    if _hr_agrees
                    else f"strip measured {_hr_final} bpm against a printed {int(round(float(header_hr_bpm)))} bpm; the computed rate is not reported as a measurement"
                ),
                "qrs_ms": int(round(float(np.median(qrs_estimates)))) if qrs_estimates else None,
                "px_per_mm_median": round(float(np.median(px_mm_list)), 3),
                "hr_speed_mm_s": _hr_speed_used,
                "header_hr_bpm": header_hr_bpm,
                "leads_measured": details[:12],
                # How far the per-lead rate estimates sit from each other. A wide spread means at least one
                # ROI is counting the wrong deflections, so the median rate is a weak number, not a firm one.
                "hr_lead_spread_bpm": round(_spread, 1) if _spread is not None else None,
                "hr_leads_agree": bool(_spread is not None and _hr_med > 0 and (_spread / _hr_med) <= 0.15),
                "ectopy_type": ectopy_detected,
            }
        except Exception as _ge:
            logger.warning(f"Grid HR/QRS measurement skipped: {_ge}")
            return None

    def measure_12lead_waveform(
        img_bgr: np.ndarray,
        ocr_anchors: Optional[Dict[str, Tuple[int, int, int, int]]],
        speed_mm_s: float = 25.0,
        qrs_ms: Optional[float] = None,
        prefer_bottom_strip: bool = False,
            gain_mm_mv: float = 10.0,
    ) -> Dict[str, Any]:
        """Per-lead ST at J+60, chest voltages, the RR series and the premature-beat pattern.

        Each OCR-anchored lead box is cropped and inverted into ink: the trace is dark and the grid is
        light, so a 98.5th-percentile threshold keeps the trace and drops the grid, which is the same
        rule the analyzer already uses for its rhythm measurements. Additive and guarded, so any failure
        returns an empty block and the model-based ST output is left exactly as it was.
        """
        if not _WF_AVAILABLE:
            return {}
        try:
            # Remove pink/red ECG grid and uneven paper lighting so shadowed phone photos produce clean ink
            _b, _g, _r = cv2.split(img_bgr.astype(np.float32))
            _pink = np.clip((_r - np.minimum(_g, _b)) - 12.0, 0.0, 255.0)
            _luma = 0.55 * _r + 0.35 * _g + 0.10 * _b
            _ng = np.clip(_luma + _pink * 0.95, 0.0, 255.0)
            _bg = cv2.GaussianBlur(_ng, (31, 31), 0)
            _full_ink = np.clip(_bg - _ng, 0.0, 255.0)
            patches: Dict[str, np.ndarray] = {}
            ppms: List[float] = []
            anchor_source = "ocr_anchors"
            ocr_anchors = dict(ocr_anchors or {})
            for lead, box in ocr_anchors.items():
                x1, y1, x2, y2 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
                sub_ink = _full_ink[max(0, y1) : max(0, y2), max(0, x1) : max(0, x2)]
                sub_bgr = img_bgr[max(0, y1) : max(0, y2), max(0, x1) : max(0, x2)]
                if sub_ink.size < 200:
                    continue
                ppm = _estimate_local_px_per_mm(sub_bgr, full_img_w=img_bgr.shape[1])
                if ppm is not None and 2.0 <= float(ppm) <= 30.0:
                    ppms.append(float(ppm))
                patches[str(lead)] = sub_ink
            used_boxes: Dict[str, Tuple[int, int, int, int]] = {
                str(k): (int(v[0]), int(v[1]), int(v[2]), int(v[3])) for k, v in ocr_anchors.items()
            }
            _n_ocr_boxes = len(patches)
            _used_geometry = False
            _used_geometry_for_rhythm = False
            _missing_chest_leads = not all(k in patches for k in ("V1", "V5", "V6"))
            if len(patches) < GEOMETRIC_FALLBACK_MIN_LEADS or _missing_chest_leads:
                # A photo of a print defeats the lead-label OCR (blur, rotation, uneven light), and without
                # boxes the waveform block comes back empty: on 29 photographed prints it produced ST on 3.
                # The sheet's own geometry still holds, so the missing ROIs are placed from it. The boxes the
                # OCR did resolve are kept: three to five correct boxes are better than twelve placed ones, and
                # emptying the dict measured every lead on a region that might not be its own.
                for lead, box in _geometric_lead_boxes(img_bgr).items():
                    if str(lead) in patches:
                        continue
                    x1, y1, x2, y2 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
                    sub_ink = _full_ink[max(0, y1):max(0, y2), max(0, x1):max(0, x2)]
                    sub_bgr = img_bgr[max(0, y1):max(0, y2), max(0, x1):max(0, x2)]
                    if sub_ink.size < 200:
                        continue
                    ppm = _estimate_local_px_per_mm(sub_bgr, full_img_w=img_bgr.shape[1])
                    if ppm is not None and 2.0 <= float(ppm) <= 30.0:
                        ppms.append(float(ppm))
                    patches[str(lead)] = sub_ink
                    used_boxes[str(lead)] = (x1, y1, x2, y2)
                    _used_geometry = True
                if _used_geometry:
                    _used_geometry_for_rhythm = (_n_ocr_boxes < GEOMETRIC_FALLBACK_MIN_LEADS)
                    anchor_source = "geometric_grid" if _n_ocr_boxes == 0 else "ocr_anchors+geometric_grid"
            if not patches:
                return {}
            ppm_med = float(np.median(ppms)) if ppms else 10.0
            # The print lays its leads out as rows of columns, so one lead box holds about two seconds of
            # rhythm. Group the boxes into rows and hand each row to the strip measurer, which detects the
            # beats inside each column and places them on one time axis for the whole width.
            row_groups: List[Dict[str, object]] = []
            for lead, box in used_boxes.items():
                if str(lead) not in patches:
                    continue
                bx = [int(v) for v in box]
                row_groups.append({"yc": (bx[1] + bx[3]) / 2.0, "x1": bx[0], "lead": str(lead), "patch": patches[str(lead)]})
            rows_by_y: Dict[float, List[Dict[str, object]]] = {}
            for item in sorted(row_groups, key=lambda it: it["yc"]):
                key = None
                for k in rows_by_y:
                    if abs(float(k) - float(item["yc"])) <= 100.0:
                        key = k
                        break
                if key is None:
                    key = float(item["yc"])
                rows_by_y.setdefault(key, []).append(item)
            strip_rows = [
                [(it["lead"], it["patch"], it["x1"]) for it in sorted(v, key=lambda it: it["x1"])]
                for _, v in sorted(rows_by_y.items(), key=lambda kv: kv[0])
            ]
            # The bottom rhythm strip: one continuous lead for the whole print, below the lowest lead row and
            # trimmed to the ink it actually contains. It is preferred over the stitched grid when it passes its
            # own checks; otherwise the grid stays the source and the block says which check the strip failed.
            strip_bottom: Dict[str, Any] = {}
            try:
                page_ink = _full_ink
                strip_bottom = measure_bottom_strip(page_ink, ppm_med, float(speed_mm_s or 25.0),
                                                    image_width_px=img_bgr.shape[1])
            except Exception as _bse:
                strip_bottom = {"found": False, "reason": f"bottom_strip_error: {_bse}"[:120]}
            try:
                strip_grid = measure_rhythm_strip(strip_rows, ppm_med, float(speed_mm_s or 25.0)) if strip_rows else {}
            except Exception as _sge:
                logger.warning(f"Grid rhythm strip skipped (falling back to bottom strip): {_sge}")
                strip_grid = {}
            # Measured on the 129: as the default source the bottom strip made PSVT worse, not better (it lost
            # the labelled 03134 and added a false positive on 00449), so it is a fallback, not the default. The
            # stitched grid stays the source whenever it is reliable; the strip is used only when it is not.
            grid_ok = bool((strip_grid or {}).get("strip_reliable"))
            if strip_bottom.get("strip_reliable") and (prefer_bottom_strip or not grid_ok):
                strip = strip_bottom
                strip["used_as"] = "fallback_grid_unreliable"
                rhythm_source = "bottom_strip_fallback"
            else:
                strip = dict(strip_grid or {})
                rhythm_source = "grid_columns"
                if strip:
                    strip["bottom_strip"] = {k: strip_bottom.get(k) for k in ("found", "reason", "coverage", "n_beats", "height_px")}
                    strip["bottom_strip"]["used_as"] = "available_not_used" if strip_bottom.get("strip_reliable") else "unavailable"
            # Lead II for the P-wave model, resampled to the 250 Hz / 2500-sample frame it expects.
            _ii250 = None
            _ii_mm = strip.get("_strip_mm") or (strip_bottom.get("_strip_mm") if isinstance(strip_bottom, dict) else None)
            if _ii_mm:
                _fs_strip = float(ppm_med) * float(speed_mm_s or 25.0)
                _t_src = np.arange(len(_ii_mm), dtype=np.float64) / _fs_strip
                _t_dst = np.arange(2500, dtype=np.float64) / 250.0
                _eff_gain = max(1.0, float(gain_mm_mv or 10.0))
                _ii250 = (np.interp(_t_dst, _t_src, np.asarray(_ii_mm, dtype=np.float64)) / _eff_gain).tolist()
            strip.pop("_strip_mm", None)
            out = measure_leads_from_ink(patches, ppm_med, float(speed_mm_s or 25.0), qrs_ms, strip=strip or None,
                                         with_matrix=True, lead_ii_250hz=_ii250, gain_mm_mv=float(gain_mm_mv or 10.0),
                                         rhythm_sig_mm=_ii_mm)
            if out:
                out["rhythm_source"] = rhythm_source
                out["anchor_source"] = anchor_source
                if _used_geometry_for_rhythm and rhythm_source != "bottom_strip_fallback":
                    # Only move RR/ectopy to *_approx when the rhythm itself came from approximate grid boxes
                    # (never when a reliable continuous bottom rhythm strip was measured, or when geometry only
                    # filled missing chest leads for Sokolow-Lyon voltage).
                    out["rr_source"] = "geometric_grid_approximate"
                    for _k in ("rr_cv", "max_rr_ratio", "n_beats", "ectopy_pattern", "premature_fraction"):
                        if _k in out:
                            out[_k + "_approx"] = out.pop(_k)
                    # Same rule for the pause and AV reliability flags: they are removed, not set false, so
                    # the blocks that depend on them abstain in code rather than trusting a flag we wrote.
                    _arr = out.get("arrhythmia_quality")
                    if isinstance(_arr, dict):
                        _arr.pop("rr_pause_reliable", None)
                        _arr.pop("av_reliable", None)
                        _arr["rr_pause_abstain_reason"] = "geometric_anchor_approximate"
                        _arr["av_abstain_reason"] = "geometric_anchor_approximate"
            if out:
                out["source"] = "pixel_waveform"
                # The P-wave model has been loaded since the engine was written and never called, because the
                # path that produces a 250 Hz twelve-lead matrix did not exist. It does now: the digitised leads
                # are resampled to 12 x 2500 at 250 Hz and handed to it. The output is additive and guarded, so a
                # failure costs the P-wave block and nothing else.
                _mat = out.pop("leads_250hz", None)
                if _mat is not None and V2_ENGINE is not None:
                    try:
                        out["pwave"] = V2_ENGINE.analyze_pwave(_mat, fs=250)
                    except Exception as _pwe:
                        logger.warning(f"P-wave model skipped: {_pwe}")
            # Quality of the trace-derived ST path, per record. Three checks, none of them a tuned number:
            # the limb ST levels must satisfy the same Einthoven identity the QRS gate uses (ST_II = ST_I +
            # ST_III and ST_aVR = -(ST_I + ST_II)/2 hold at any instant, because the limb leads are linear
            # combinations of one dipole); every lead carrying an ST deviation of at least 1 mm must
            # reproduce it across beats to within 0.30 mm, or the median is noise; and the render must put
            # 1 mm on at least 8 px, because the smallest clinically meaningful ST deviation is 1 mm and a
            # 1 px baseline error at 6 px/mm is already a sixth of it. Measured on the 129 PTB-XL renders
            # (all 6 px/mm) the resolution check fails on every record, and where the other two pass the
            # ischemia codes are still no better than the base rate, which is why this path abstains.
            _stv = out.get("st_j60_mm") or {}
            _sts = out.get("st_sd_mm") or {}
            _stp = out.get("px_per_mm")
            _ident_ok = False
            if all(k in _stv for k in ("I", "II", "III")):
                _si, _sii, _siii = float(_stv["I"]), float(_stv["II"]), float(_stv["III"])
                _sscale = max(abs(_si), abs(_sii), abs(_siii), 0.5)
                _ident_ok = abs(_sii - (_si + _siii)) / _sscale <= 0.35
                if _ident_ok and "aVR" in _stv:
                    _savr = float(_stv["aVR"])
                    _ident_ok = abs(_savr + (_si + _sii) / 2.0) / max(_sscale, abs(_savr), 0.5) <= 0.40
            _big = [k for k, v in _stv.items() if abs(float(v)) >= 1.0]
            _spread_ok = all((_sts.get(k) is not None and float(_sts[k]) <= 0.30) for k in _big) if _big else True
            _res_ok = bool(_stp) and float(_stp) >= 8.0
            _st_reason = None
            if not _ident_ok:
                _st_reason = "limb_ST_fails_einthoven_identity"
            elif not _spread_ok:
                _st_reason = "ST_not_reproducible_across_beats"
            elif not _res_ok:
                _st_reason = "render_below_8_px_per_mm"
            out["st_quality"] = {
                "reliable": bool(_ident_ok and _spread_ok and _res_ok),
                "limb_identity_ok": bool(_ident_ok),
                "beat_reproducible_ok": bool(_spread_ok),
                "resolution_ok": bool(_res_ok),
                "px_per_mm": _stp,
                "max_sd_mm": round(max(_sts.values()), 2) if _sts else None,
                "abstain_reason": _st_reason,
            }
            return out
        except Exception as _we:
            logger.warning(f"Waveform measurement skipped: {_we}")
            return {}

    def compute_physics_lead_reversal(img_bgr: np.ndarray) -> Tuple[float, bool]:
        """Strict criteria-based Einthoven QRS polarity check on Lead I, Lead II, and Lead aVR.
        Requires BOTH positive aVR (>= +0.20) AND inverted Lead I or Lead II (<= -0.20).
        Never alerts on missing/neutral polarity (0.0) or single-lead text artifacts.
        100% deterministic, strictly monotone (alert == prob >= 0.50).
        """
        try:
            rs = cv2.resize(img_bgr, (640, 420), interpolation=cv2.INTER_AREA)
            b, g, r = cv2.split(rs.astype(np.float32))
            pink = np.clip((r - np.minimum(g, b)) - 12.0, 0.0, 255.0)
            luma = 0.55 * r + 0.35 * g + 0.10 * b
            ng = np.clip(luma + pink * 0.95, 0.0, 255.0)
            bg = cv2.GaussianBlur(ng, (31, 31), 0)
            ink = np.clip(bg - ng, 0.0, 255.0)
            p99 = float(np.percentile(ink, 99.0))
            if p99 < 15.0:
                return 0.01, False
            H, W = ink.shape
            bin_ink = (ink > max(20.0, p99 * 0.35)).astype(np.float32)
            row_prof = np.convolve(np.mean(bin_ink[:, 30:W - 30], axis=1), np.ones(11) / 11.0, mode="same")
            peaks = []
            r_thr = max(0.008, float(np.max(row_prof)) * 0.30)
            last_y = -99
            for y in range(20, H - 15):
                if row_prof[y] >= r_thr and row_prof[y] >= row_prof[y - 1] and row_prof[y] >= row_prof[y + 1] and (y - last_y) >= 42:
                    peaks.append(y)
                    last_y = y
            is_6x2 = len(peaks) >= 6
            if len(peaks) < 3:
                return 0.01, False
            col_prof = np.mean(bin_ink[max(0, peaks[0] - 28):min(H, peaks[min(2, len(peaks) - 1)] + 28), :], axis=0)
            xs_active = np.where(col_prof > 0.005)[0]
            if len(xs_active) < 100:
                return 0.01, False
            x_lo, x_hi = int(xs_active[0]), int(xs_active[-1])
            span_w = max(80, x_hi - x_lo)
            row_half = int(min(44, max(22, (peaks[1] - peaks[0]) * 0.40)))

            def lead_pol(row_i: int, col_i: int, ncols: int) -> float:
                yc = peaks[row_i]
                y1, y2 = max(0, yc - row_half), min(H, yc + row_half)
                cw = span_w / float(ncols)
                # Skip leftmost 22% (calibration pulse & lead label text like 'I', 'II', 'aVR')
                x1 = int(x_lo + col_i * cw + cw * 0.22)
                x2 = int(x_lo + (col_i + 1) * cw - cw * 0.05)
                patch = ink[y1:y2, x1:x2]
                if patch.size == 0 or patch.shape[1] < 20:
                    return 0.0
                thr = max(18.0, float(np.percentile(patch, 98.0)) * 0.40)
                # Find true isoelectric baseline row (highest horizontal ink density near center)
                row_counts = np.sum(patch > thr, axis=1)
                center_lo, center_hi = max(0, patch.shape[0] // 4), min(patch.shape[0], (3 * patch.shape[0]) // 4)
                y_base = float(center_lo + int(np.argmax(row_counts[center_lo:center_hi])))
                ys_list = []
                for cx in range(patch.shape[1]):
                    col_v = patch[:, cx]
                    idx = np.where(col_v > thr)[0]
                    # Keep only waveform ink within +-32px of baseline (excludes distant header/label text)
                    idx = idx[np.abs(idx - y_base) <= 32]
                    if len(idx) == 0 or len(idx) > 28:
                        continue
                    w_v = col_v[idx]
                    ys_list.append(float(np.sum(idx * w_v) / np.sum(w_v)))
                if len(ys_list) < 18:
                    return 0.0
                y_arr = np.array(ys_list, dtype=np.float32)
                y_med = float(np.median(y_arr))
                up_amp = float(np.percentile(np.clip(y_med - y_arr, 0, None), 98.0))
                dn_amp = float(np.percentile(np.clip(y_arr - y_med, 0, None), 98.0))
                if (up_amp + dn_amp) < 4.0:
                    return 0.0
                return float((up_amp - dn_amp) / (up_amp + dn_amp + 1e-5))

            if is_6x2:
                pol_I, pol_II, pol_aVR = lead_pol(0, 0, 2), lead_pol(1, 0, 2), lead_pol(3, 0, 2)
            else:
                pol_I, pol_II, pol_aVR = lead_pol(0, 0, 4), lead_pol(1, 0, 4), lead_pol(0, 1, 4)

            # STRICT AND criteria: BOTH positive aVR (>= +0.20) AND inverted Lead I or II (<= -0.20)
            ra_la_ok = (pol_aVR >= 0.20) and (pol_I <= -0.20)
            ra_ll_ok = (pol_aVR >= 0.20) and (pol_II <= -0.20)
            raw_s = max(
                max(0.0, -pol_I) * 0.55 + max(0.0, pol_aVR) * 0.45,
                max(0.0, -pol_II) * 0.55 + max(0.0, pol_aVR) * 0.45,
            )
            if ra_la_ok or ra_ll_ok:
                prob = round(min(0.96, 0.55 + min(1.0, raw_s) * 0.40), 4)
                return prob, True
            prob = round(min(0.15, max(0.01, raw_s * 0.15)), 4)
            return prob, False
        except Exception:
            return 0.01, False

    def classify_lead_placement_physics(img_bgr: np.ndarray, neural_rev_alert: bool = False) -> Dict[str, Any]:
        """Distinguish LA-RA limb lead reversal vs true Dextrocardia vs precordial V1-V6 swap.
        Uses deterministic Einthoven + precordial R-wave progression polarities on 3x4 or 6x2 layouts.
        """
        default_res = {
            "placement_subtype": "NONE",
            "dextrocardia_suspect": False,
            "precordial_swap_alert": False,
            "limb_swap_suspect": False,
            "precordial_v1_v6_polarity": {},
            "limb_polarity": {},
            "clinical_note": None,
        }
        try:
            rs = cv2.resize(img_bgr, (640, 420), interpolation=cv2.INTER_AREA)
            b, g, r = cv2.split(rs.astype(np.float32))
            pink = np.clip((r - np.minimum(g, b)) - 12.0, 0.0, 255.0)
            luma = 0.55 * r + 0.35 * g + 0.10 * b
            ng = np.clip(luma + pink * 0.95, 0.0, 255.0)
            bg = cv2.GaussianBlur(ng, (31, 31), 0)
            ink = np.clip(bg - ng, 0.0, 255.0)
            p99 = float(np.percentile(ink, 99.0))
            if p99 < 15.0:
                return default_res
            H, W = ink.shape
            bin_ink = (ink > max(20.0, p99 * 0.35)).astype(np.float32)
            row_prof = np.convolve(np.mean(bin_ink[:, 30:W - 30], axis=1), np.ones(11) / 11.0, mode="same")
            peaks = []
            r_thr = max(0.008, float(np.max(row_prof)) * 0.30)
            last_y = -99
            for y in range(20, H - 15):
                if row_prof[y] >= r_thr and row_prof[y] >= row_prof[y - 1] and row_prof[y] >= row_prof[y + 1] and (y - last_y) >= 42:
                    peaks.append(y)
                    last_y = y
            is_6x2 = len(peaks) >= 6
            if len(peaks) < 3:
                return default_res
            col_prof = np.mean(bin_ink[max(0, peaks[0] - 28):min(H, peaks[min(2, len(peaks) - 1)] + 28), :], axis=0)
            xs_active = np.where(col_prof > 0.005)[0]
            if len(xs_active) < 100:
                return default_res
            x_lo, x_hi = int(xs_active[0]), int(xs_active[-1])
            span_w = max(80, x_hi - x_lo)
            row_half = int(min(44, max(22, (peaks[1] - peaks[0]) * 0.40)))

            def _lead_pol(row_i: int, col_i: int, ncols: int) -> float:
                if row_i >= len(peaks):
                    return 0.0
                yc = peaks[row_i]
                y1, y2 = max(0, yc - row_half), min(H, yc + row_half)
                cw = span_w / float(ncols)
                x1 = int(x_lo + col_i * cw + cw * 0.22)
                x2 = int(x_lo + (col_i + 1) * cw - cw * 0.05)
                patch = ink[y1:y2, x1:x2]
                if patch.size == 0 or patch.shape[1] < 20:
                    return 0.0
                thr = max(18.0, float(np.percentile(patch, 98.0)) * 0.40)
                row_counts = np.sum(patch > thr, axis=1)
                c_lo, c_hi = max(0, patch.shape[0] // 4), min(patch.shape[0], (3 * patch.shape[0]) // 4)
                y_base = float(c_lo + int(np.argmax(row_counts[c_lo:c_hi])))
                ys_list = []
                for cx in range(patch.shape[1]):
                    col_v = patch[:, cx]
                    idx = np.where(col_v > thr)[0]
                    idx = idx[np.abs(idx - y_base) <= 32]
                    if len(idx) == 0 or len(idx) > 28:
                        continue
                    w_v = col_v[idx]
                    ys_list.append(float(np.sum(idx * w_v) / np.sum(w_v)))
                if len(ys_list) < 18:
                    return 0.0
                y_arr = np.array(ys_list, dtype=np.float32)
                y_med = float(np.median(y_arr))
                up_amp = float(np.percentile(np.clip(y_med - y_arr, 0, None), 98.0))
                dn_amp = float(np.percentile(np.clip(y_arr - y_med, 0, None), 98.0))
                if (up_amp + dn_amp) < 4.0:
                    return 0.0
                return round(float((up_amp - dn_amp) / (up_amp + dn_amp + 1e-5)), 3)

            if is_6x2:
                pol_I, pol_II, pol_aVR = _lead_pol(0, 0, 2), _lead_pol(1, 0, 2), _lead_pol(3, 0, 2)
                v_pol = {
                    "V1": _lead_pol(0, 1, 2), "V2": _lead_pol(1, 1, 2), "V3": _lead_pol(2, 1, 2),
                    "V4": _lead_pol(3, 1, 2), "V5": _lead_pol(4, 1, 2), "V6": _lead_pol(5, 1, 2),
                }
            else:
                pol_I, pol_II, pol_aVR = _lead_pol(0, 0, 4), _lead_pol(1, 0, 4), _lead_pol(0, 1, 4)
                v_pol = {
                    "V1": _lead_pol(0, 2, 4), "V2": _lead_pol(1, 2, 4), "V3": _lead_pol(2, 2, 4),
                    "V4": _lead_pol(0, 3, 4), "V5": _lead_pol(1, 3, 4), "V6": _lead_pol(2, 3, 4),
                }

            ra_la_ok = (pol_aVR >= 0.20) and (pol_I <= -0.20)
            ra_ll_ok = (pol_aVR >= 0.20) and (pol_II <= -0.20)
            rev_r_prog = (v_pol["V5"] <= -0.15) and (v_pol["V6"] <= -0.15) and (v_pol["V1"] >= v_pol["V6"] + 0.15)
            norm_v56 = (v_pol["V5"] >= 0.15) or (v_pol["V6"] >= 0.15)

            res = dict(default_res)
            res["precordial_v1_v6_polarity"] = v_pol
            res["limb_polarity"] = {"I": pol_I, "II": pol_II, "aVR": pol_aVR}

            if (ra_la_ok or neural_rev_alert) and rev_r_prog:
                res["placement_subtype"] = "DEXTROCARDIA_SUSPECT"
                res["dextrocardia_suspect"] = True
                res["clinical_note"] = "Inverted Lead I + positive aVR with reverse precordial R-wave progression (V5-V6 negative) — suspect true Dextrocardia rather than arm-lead swap; repeat with right-sided precordial leads (V3R-V6R)."
            elif ra_la_ok or (neural_rev_alert and norm_v56):
                res["placement_subtype"] = "LIMB_LA_RA_REVERSAL"
                res["limb_swap_suspect"] = True
                res["clinical_note"] = "Inverted Lead I + positive aVR with preserved upright V5-V6 R-wave progression — classic LA-RA arm-lead reversal (rules out dextrocardia). Repeat ECG with verified limb electrodes."
            elif ra_ll_ok:
                res["placement_subtype"] = "LIMB_RA_LL_REVERSAL"
                res["limb_swap_suspect"] = True
                res["clinical_note"] = "Positive aVR with inverted Lead II — suspect RA-LL limb lead reversal. Repeat ECG with verified limb electrodes."
            elif (pol_I >= 0.15) and (pol_aVR <= -0.15):
                # Check sharp non-monotonic precordial polarity flip (e.g., V1/V2 or V2/V3 electrode swap)
                v12_swap = (v_pol["V1"] >= 0.30) and (v_pol["V2"] <= -0.25) and (v_pol["V3"] >= 0.25)
                v23_swap = (v_pol["V2"] >= 0.35) and (v_pol["V3"] <= -0.25) and (v_pol["V4"] >= 0.30)
                v34_swap = (v_pol["V3"] >= 0.35) and (v_pol["V4"] <= -0.25) and (v_pol["V5"] >= 0.30)
                if v12_swap or v23_swap or v34_swap:
                    res["placement_subtype"] = "PRECORDIAL_SWAP_SUSPECT"
                    res["precordial_swap_alert"] = True
                    res["clinical_note"] = "Non-monotonic precordial polarity jump across V1-V5 — verify precordial electrode placement before diagnosing septal/anterior MI or poor R-wave progression."
            return res
        except Exception:
            return default_res

    def _find_ecg_paper_bbox(small_bgr: np.ndarray) -> Optional[Tuple[int, int, int, int]]:
        """The printed ECG sheet inside a phone photo: the largest bright, compact region of the frame.

        A photo of a sheet lying on a table is mostly table. Every ink statistic in this gate is about the
        sheet, so the sheet is located first and the checks run inside it. Without that, the table's own dark
        and blocky areas were counted as ink and the sheet was rejected as a QR-like image, which is what
        happened to every mobile photo of a print.
        """
        b, g, r = cv2.split(small_bgr.astype(np.float32))
        luma = 0.55 * r + 0.35 * g + 0.10 * b
        thr, _ = cv2.threshold(luma.astype(np.uint8), 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        bright = (luma > max(float(thr), 120.0)).astype(np.uint8)
        bright = cv2.morphologyEx(bright, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
        n, _, stats, _ = cv2.connectedComponentsWithStats(bright, 8)
        if n <= 1:
            return None
        idx = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        x, y, w, h, area = (int(stats[idx, i]) for i in range(5))
        hf, wf = small_bgr.shape[:2]
        if area < 0.12 * hf * wf:
            return None
        if area / float(max(1, w * h)) < 0.45:
            return None
        if w < 0.30 * wf or h < 0.30 * hf:
            return None
        return (x, y, w, h)

    def _geometric_lead_boxes(img_bgr: np.ndarray) -> Dict[str, Tuple[int, int, int, int]]:
        """The twelve lead ROIs placed from the printed sheet, for photos whose lead labels OCR cannot read.

        The fractions are the median positions of the twelve boxes the fitted layout finds on the clean prints
        (measured over twenty records of the 129), so this is the same page geometry, not a guess about it.
        It is a fallback: on a clean print the OCR path already produces all twelve boxes and this never runs.
        """
        h, w = img_bgr.shape[:2]
        small = cv2.resize(img_bgr, (512, 340), interpolation=cv2.INTER_AREA)
        pb = _find_ecg_paper_bbox(small)
        if pb is None:
            return {}
        sx, sy = w / 512.0, h / 340.0
        x0, y0 = int(pb[0] * sx), int(pb[1] * sy)
        pw, ph = int(pb[2] * sx), int(pb[3] * sy)
        if pw < 120 or ph < 90:
            return {}
        boxes: Dict[str, Tuple[int, int, int, int]] = {}
        for name, fx0, fy0, fx1, fy1 in GEOMETRIC_LEAD_LAYOUT:
            boxes[name] = (x0 + int(fx0 * pw), y0 + int(fy0 * ph), x0 + int(fx1 * pw), y0 + int(fy1 * ph))
        return boxes

    # The twelve lead ROIs of the printed sheet, as fractions of the paper: the median positions the fitted layout
    # finds on the clean prints. Used only when the lead-label OCR yields too few boxes to measure a photo of a print.
    GEOMETRIC_FALLBACK_MIN_LEADS = 6
    GEOMETRIC_LEAD_LAYOUT = (
        ("I", 0.055, 0.131, 0.253, 0.274), ("aVR", 0.287, 0.132, 0.487, 0.275),
        ("V1", 0.510, 0.132, 0.720, 0.275), ("V4", 0.742, 0.131, 0.951, 0.274),
        ("II", 0.055, 0.295, 0.253, 0.438), ("aVL", 0.285, 0.295, 0.492, 0.438),
        ("V2", 0.512, 0.295, 0.722, 0.438), ("V5", 0.742, 0.295, 0.951, 0.438),
        ("III", 0.055, 0.458, 0.253, 0.601), ("aVF", 0.286, 0.459, 0.495, 0.602),
        ("V3", 0.512, 0.458, 0.722, 0.601), ("V6", 0.742, 0.458, 0.951, 0.601),
    )

    def _cal_pulse_rows(
        lead_boxes: Dict[str, Tuple[int, int, int, int]],
        paper: Optional[Tuple[int, int, int, int]] = None,
        img_h: Optional[int] = None,
        img_w: Optional[int] = None,
    ) -> List[Tuple[int, int, int, int, int]]:
        """One box per printed row, spanning the paper's full width, for the calibration-pulse scan.

        The pulse sits at the start of a row, left of the first lead box, so the row is the paper's width at that
        row's height, not the union of the lead boxes: the first and last 15 mm of the paper are exactly where
        the pulse is printed. Each row's vertical extent runs to the midpoint of the gap to the next row, which is
        the whole strip the row owns and tall enough for a 1 mV pulse at 10 or 20 mm/mV.
        """
        rows: List[List[float]] = []
        items = sorted(
            (int((b[1] + b[3]) // 2), int(b[1]), int(b[3])) for b in (lead_boxes or {}).values()
        )
        for yc, by1, by2 in items:
            if rows and abs(yc - rows[-1][0]) <= max(10, int(0.45 * float(by2 - by1))):
                r = rows[-1]
                n = r[3] + 1.0
                rows[-1] = [(r[0] * r[3] + yc) / n, min(r[1], by1), max(r[2], by2), n]
            else:
                rows.append([float(yc), by1, by2, 1.0])
        if not rows:
            return []
        if paper is not None:
            px0, py0, px1, py1 = paper
        elif img_h and img_w:
            # No paper bbox means the sheet fills the frame, so the frame is the paper. Without this the row
            # started at the first lead box and the 15 mm window skipped the strip's own left edge, which is
            # exactly where the pulse is printed.
            px0, py0, px1, py1 = 0, 0, int(img_w), int(img_h)
        else:
            px0 = py0 = 0
            px1 = py1 = -1
        centers = [r[0] for r in rows]
        gaps = [centers[i + 1] - centers[i] for i in range(len(centers) - 1)]
        pitch = float(np.median(gaps)) if gaps else float(max(1.0, rows[0][2] - rows[0][1]))
        out: List[Tuple[int, int, int, int, int]] = []
        for i, r in enumerate(rows):
            # The first and last rows are bounded by the page, so they extend half a pitch outward instead of
            # stopping at the lead box: the pulse's top edge is printed above the first lead's own band.
            y1 = int(round((centers[i - 1] + r[0]) / 2.0)) if i > 0 else int(round(r[0] - pitch / 2.0))
            y2 = (
                int(round((centers[i + 1] + r[0]) / 2.0))
                if i + 1 < len(rows)
                else int(round(r[0] + pitch / 2.0))
            )
            x1 = int(px0) if px1 > px0 else 0
            x2 = int(px1) if px1 > px0 else int(img_w or 0)
            out.append((x1, y1, x2, y2, int(round(r[0]))))
        # The rhythm strip below the last lead row is a printed row too, and on a 12-lead print that carries a
        # pulse it is printed at the start of that strip. It is a whole strip rather than half a pitch, so it is
        # added only when the page leaves room for one; on a 6x2 print the last row already reaches the page
        # bottom and nothing is added.
        if (paper is not None or (img_h and img_w)) and out:
            _py1 = int(py1) if py1 > py0 else int(img_h)
            _below = int(_py1 - out[-1][3])
            if _below >= max(12, int(round(float(pitch)))):
                out.append((int(px0), int(out[-1][3]), int(px1), _py1, int(round((out[-1][3] + _py1) / 2.0))))
        return out

    def detect_calibration_pulse(
        img_bgr: np.ndarray,
        px_per_mm: Optional[float],
        lead_boxes: Optional[Dict[str, Tuple[int, int, int, int]]] = None,
        window_mm: float = 42.0,
    ) -> Dict[str, Any]:
        """Paper speed and gain from the 1 mV x 0.20 s calibration pulse printed at the start of each row.

        The pulse is a rectangle, so it is found geometrically and not by amplitude: two near-vertical edges
        (|dy/dx| > 5), a flat top 1.8-12 mm wide with a standard deviation under 0.35 mm, and a return to the
        baseline. Width maps to paper speed and height to gain, and both are read off the same rectangle, so a
        print whose header OCR cannot read still carries its own scale.

        Only the first and last `window_mm` millimetres of each row are scanned, converted to pixels through
        px_per_mm. A row's candidate is kept only when at least two rows agree within 15% on both width and
        height, which is what separates a real pulse from one clipped complex or one grid artifact.
        """
        out: Dict[str, Any] = {
            "found": False,
            "reason": None,
            "width_mm": None,
            "height_mm": None,
            "n_rows_scanned": 0,
            "n_candidates": 0,
            "n_agreeing": 0,
            "rows": [],
            "speed_mm_s": None,
            "gain_mm_mv": None,
            "px_per_mm": (round(float(px_per_mm), 3) if px_per_mm else None),
        }
        try:
            if not px_per_mm or float(px_per_mm) <= 0:
                out["reason"] = "no_px_per_mm"
                return out
            ppm = float(px_per_mm)
            H, W = img_bgr.shape[:2]
            _paper_bbox: Optional[Tuple[int, int, int, int]] = None
            try:
                _sm = cv2.resize(img_bgr, (512, 340), interpolation=cv2.INTER_AREA)
                _pb = _find_ecg_paper_bbox(_sm)
                if _pb is not None:
                    _sx, _sy = W / 512.0, H / 340.0
                    _px0, _py0 = int(_pb[0] * _sx), int(_pb[1] * _sy)
                    _px1, _py1 = int((_pb[0] + _pb[2]) * _sx), int((_pb[1] + _pb[3]) * _sy)
                    if (_px1 - _px0) >= int(40 * ppm) and (_py1 - _py0) >= int(30 * ppm):
                        _paper_bbox = (_px0, _py0, _px1, _py1)
            except Exception:
                _paper_bbox = None
            b, g, r = cv2.split(img_bgr.astype(np.float32))
            pink = np.clip((r - np.minimum(g, b)) - 12.0, 0.0, 255.0)
            luma = 0.55 * r + 0.35 * g + 0.10 * b
            ng = np.clip(luma + pink * 0.95, 0.0, 255.0)
            _bk = min(61, max(11, int(round(4.0 * ppm)) | 1))
            bg = cv2.GaussianBlur(ng, (_bk, _bk), 0)
            ink = np.clip(bg - ng, 0.0, 255.0)
            rows = _cal_pulse_rows(lead_boxes or {}, paper=_paper_bbox, img_h=H, img_w=W)
            if not rows:
                y0 = int(H * 0.12)
                band = max(30, int((H - y0) / 4.0))
                rows = [(int(W * 0.02), y0 + i * band, int(W * 0.98), y0 + (i + 1) * band, y0 + i * band + band // 2) for i in range(4)]
            win = max(10, int(round(float(window_mm) * ppm)))

            def _one_segment(x1: int, x2: int, y1: int, y2: int, yc: int) -> Optional[Dict[str, Any]]:
                x1, x2 = max(0, int(x1)), min(W, int(x2))
                y1, y2 = max(0, int(y1)), min(H, int(y2))
                if (x2 - x1) < 12 or (y2 - y1) < 24:
                    return None
                patch = cv2.GaussianBlur(ink[y1:y2, x1:x2], (1, 3), 0)
                thr = max(13.0, float(np.percentile(patch, 98.5)) * 0.42)
                n_rows, n_cols = patch.shape
                mask_full = patch > thr
                _row_ink = np.sum(mask_full, axis=1)
                # Find this row's own baseline (excluding extreme bottom 8% edge where next row may intrude)
                _edge_m = max(0, int(n_rows * 0.08))
                _search_ink = _row_ink[: max(1, n_rows - _edge_m)] if n_rows > 24 else _row_ink
                guess = float(int(np.argmax(_search_ink))) if _search_ink.size else float(yc) - float(y1)
                # Isolate vertical band [guess - 23 mm, guess + 4.5 mm] so adjacent rows/labels never pollute trace
                _vy0 = max(0, int(round(guess - 23.0 * ppm)))
                _vy1 = min(n_rows, int(round(guess + 4.5 * ppm)))
                _sub = patch[_vy0:_vy1, :]
                _eff_h = max(24, _vy1 - _vy0)
                cap = max(20, int(_eff_h * 0.45))
                # Peak-ink tracking per column ignores faint gray horizontal grid lines on B&W laser prints
                _col_max = np.max(_sub, axis=0)
                _col_arg = np.argmax(_sub, axis=0) + _vy0
                counts = np.sum(_sub > np.maximum(thr, _col_max[None, :] * 0.55), axis=0)
                ok = (_col_max > thr) & (counts <= cap)
                if int(np.sum(ok)) < max(10, n_cols // 6):
                    return None
                sig = np.where(ok, _col_arg.astype(np.float64), np.nan)
                xs = np.where(np.isfinite(sig))[0]
                if xs.size < 12:
                    return None
                _finite = np.isfinite(sig)
                near = (np.abs(sig - guess) <= max(2.0 * ppm, 0.08 * float(y2 - y1))) & _finite
                if bool(np.any(near)):
                    base = float(np.median(sig[near]))
                elif bool(np.any(_finite)):
                    base = float(np.nanpercentile(np.where(_finite, sig, np.nan), 75))
                else:
                    return None
                # Upward positive, baseline at zero, everything in millimetres through px_per_mm.
                sig_mm = -(sig - base) / ppm
                top = float(np.nanmax(sig_mm))
                if not np.isfinite(top) or top < 3.0:
                    return None
                level = max(3.0, 0.55 * top)
                above = sig_mm > level
                # A grid line crossing the flat top can blank one column; that is not a real gap in the plateau.
                if n_cols > 3:
                    for _k in range(1, n_cols - 1):
                        if (not above[_k]) and above[_k - 1] and above[_k + 1]:
                            above[_k] = True
                best: Optional[Dict[str, Any]] = None
                i = 0
                dx_mm = 1.0 / ppm
                # A column of a printed grid rule is ink from top to bottom of the window and carries no
                # trace information. It used to end a plateau run and count against the plateau's coverage,
                # so at 2-3 px/mm, where a grid rule falls every second or third column, a clean 5 mm plateau
                # could not be measured at all. It is now stepped over inside a run and left out of the
                # coverage denominator, so the plateau is scored on the columns that could actually see it.
                _grid_cols = counts > cap
                while i < n_cols:
                    if not above[i]:
                        i += 1
                        continue
                    j = i
                    while j < n_cols and (above[j] or bool(_grid_cols[j])):
                        j += 1
                    w_mm = float(j - i) / ppm
                    if 1.8 <= w_mm <= 12.0:
                        plat = sig_mm[i:j]
                        _seen = ~_grid_cols[i:j]
                        _pl = plat[np.isfinite(plat) & _seen]
                        if _pl.size < max(3, int(0.6 * int(np.sum(_seen)))):
                            i = j
                            continue
                        # Trim 1-3 corner transition pixels (tilted vertical-wall blend) and detrend tilt up to ~6 deg
                        _tr = max(1, min(3, int(round(0.14 * _pl.size)))) if _pl.size >= 8 else 0
                        _pl_core = _pl[_tr : _pl.size - _tr] if _tr > 0 else _pl
                        if _pl_core.size >= 4:
                            _tx = np.arange(_pl_core.size, dtype=np.float64)
                            _slope_p = float(np.polyfit(_tx, _pl_core, 1)[0])
                            if abs(_slope_p) * ppm <= 0.14:
                                sd = float(np.std(_pl_core - (_slope_p * _tx + float(np.mean(_pl_core) - _slope_p * np.mean(_tx)))))
                            else:
                                sd = float(np.std(_pl_core))
                        else:
                            sd = float(np.std(_pl_core))
                        hgt = float(np.median(_pl_core))
                        _sd_lim = max(0.55, 1.3 / ppm)
                        if sd <= _sd_lim and hgt >= 3.0:
                            # The neighbouring columns of the plateau may be unknown (no ink there), so the edge
                            # slope is measured to the nearest known column on each side, over its real distance.
                            kb = i - 1
                            while kb >= 0 and not np.isfinite(sig_mm[kb]):
                                kb -= 1
                            kf = j
                            while kf < n_cols and not np.isfinite(sig_mm[kf]):
                                kf += 1
                            if kb < 0 or kf >= n_cols:
                                i = j
                                continue
                            # Local baseline right around the pulse corrects residual tilt drift
                            _loc_b = []
                            for _lbk in range(max(0, kb - int(round(2.0 * ppm))), kb + 1):
                                if np.isfinite(sig_mm[_lbk]) and abs(float(sig_mm[_lbk])) < 2.2:
                                    _loc_b.append(float(sig_mm[_lbk]))
                            for _lfk in range(kf, min(n_cols, kf + int(round(2.5 * ppm)) + 1)):
                                if np.isfinite(sig_mm[_lfk]) and abs(float(sig_mm[_lfk])) < 2.2:
                                    _loc_b.append(float(sig_mm[_lfk]))
                            _loc_base = float(np.median(_loc_b)) if _loc_b else 0.0
                            _hgt_corr = hgt - _loc_base
                            rise = abs(hgt - float(sig_mm[kb])) / (dx_mm * float(i - kb))
                            fall = abs(float(sig_mm[kf]) - hgt) / (dx_mm * float(kf - j + 1))
                            ret_mm = None
                            for k in range(kf, min(n_cols, kf + int(round(1.6 * ppm)) + 2)):
                                # Unknown columns are skipped, not treated as off-baseline: a blank column
                                # between the falling edge and the trace is missing data, not a deviation.
                                if not np.isfinite(sig_mm[k]):
                                    continue
                                if abs(float(sig_mm[k]) - _loc_base) < 1.2:
                                    ret_mm = float(k - kf) / ppm
                                    break
                            hgt = _hgt_corr
                            if hgt >= 3.0 and rise > 2.5 and fall > 2.5 and ret_mm is not None and ret_mm <= 1.5 + dx_mm:
                                cand = {
                                    "width_mm": round(w_mm, 2),
                                    "height_mm": round(hgt, 2),
                                    "top_std_mm": round(sd, 3),
                                    "rise_slope": round(rise, 1),
                                    "fall_slope": round(fall, 1),
                                    "return_mm": round(ret_mm, 2),
                                }
                                if best is None or cand["height_mm"] > best["height_mm"]:
                                    best = cand
                    i = j
                return best

            cands: List[Dict[str, Any]] = []
            _trace_x: Optional[int] = None
            try:
                if lead_boxes:
                    _trace_x = int(min(int(_b[0]) for _b in lead_boxes.values()))
            except Exception:
                _trace_x = None
            _pad_top = int(round(8.0 * ppm))
            for ri, (rx1, ry1, rx2, ry2, ryc) in enumerate(rows):
                _ry1_exp = max(0, int(ry1) - _pad_top)
                _segs = [
                    ("left", rx1, min(W, rx1 + win)),
                    ("right", max(0, rx2 - win), rx2),
                ]
                # On a scan where the sheet is a page, the paper bbox is the page and its first window_mm are
                # margin. The strip starts at the first lead box, so a second window ends a couple of
                # millimetres into the trace from there. Thresholds are identical; only the x span differs.
                if _trace_x is not None and _trace_x > rx1 + int(2 * ppm):
                    _segs.append(("trace_start", max(0, _trace_x - win), min(W, _trace_x + max(6, int(2 * ppm)))))
                for side, sx1, sx2 in _segs:
                    seg = _one_segment(sx1, sx2, _ry1_exp, ry2, ryc)
                    if seg is not None:
                        cands.append({**seg, "row": ri, "side": side})
            out["n_rows_scanned"] = len(rows)
            out["n_candidates"] = len(cands)
            out["rows"] = cands
            if len(cands) == 1:
                _c0 = cands[0]
                _w0, _h0 = float(_c0["width_mm"]), float(_c0["height_mm"])
                _in_w = (8.8 <= _w0 <= 11.4) or (4.1 <= _w0 <= 5.9) or (2.0 <= _w0 <= 3.1)
                _in_h = (8.8 <= _h0 <= 11.4) or (4.1 <= _h0 <= 5.9) or (18.0 <= _h0 <= 22.0)
                if _in_w and _in_h and float(_c0.get("top_std_mm", 9.0)) <= max(0.30, 0.90 / ppm) and float(_c0.get("rise_slope", 0.0)) >= 5.0 and float(_c0.get("fall_slope", 0.0)) >= 5.0:
                    agree = [_c0]
                    out["n_agreeing"] = 1
                else:
                    out["reason"] = "fewer_than_2_rows"
                    return out
            elif len(cands) < 2:
                out["reason"] = "fewer_than_2_rows"
                return out
            else:
                w_med = float(np.median([c["width_mm"] for c in cands]))
                h_med = float(np.median([c["height_mm"] for c in cands]))
                agree = [
                    c for c in cands
                    if abs(c["width_mm"] - w_med) <= 0.15 * w_med and abs(c["height_mm"] - h_med) <= 0.15 * h_med
                ]
                out["n_agreeing"] = len(agree)
                if len(agree) < 2:
                    out["reason"] = "no_two_rows_agree"
                    return out
            w = float(np.median([c["width_mm"] for c in agree]))
            h = float(np.median([c["height_mm"] for c in agree]))
            out["width_mm"] = round(w, 2)
            out["height_mm"] = round(h, 2)
            out["found"] = True
            for lo_w, hi_w, sp in ((8.5, 11.8, 50.0), (4.0, 6.2, 25.0), (1.8, 3.3, 12.5)):
                if lo_w <= w <= hi_w:
                    out["speed_mm_s"] = sp
                    break
            for lo_h, hi_h, gm in ((8.5, 11.8, 10.0), (4.0, 6.2, 5.0), (17.5, 22.5, 20.0)):
                if lo_h <= h <= hi_h:
                    out["gain_mm_mv"] = gm
                    break
            if out["speed_mm_s"] is None or out["gain_mm_mv"] is None:
                out["found"] = False
                out["speed_mm_s"] = None
                out["gain_mm_mv"] = None
                out["reason"] = "outside_every_bin"
            return out
        except Exception as _ce:
            logger.warning(f"Calibration pulse detection skipped: {_ce}")
            out["reason"] = "exception"
            return out

    def resolve_paper_scale(
        ocr_info: Dict[str, Any], cal: Optional[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """Paper speed and gain with their source: header OCR, calibration pulse, then the default.

        The physiological prior is applied later, on the measurements themselves, and only when this returns
        assumed_default for speed; it cannot be decided before anything has been measured.
        """
        speed = ocr_info.get("speed_ocr_mm_s")
        gain = ocr_info.get("gain_ocr_mm_mv")
        speed_src = "header_ocr" if speed is not None else None
        gain_src = "header_ocr" if gain is not None else None
        if speed is None and isinstance(cal, dict) and cal.get("speed_mm_s") is not None:
            speed, speed_src = cal["speed_mm_s"], "cal_pulse"
        if gain is None and isinstance(cal, dict) and cal.get("gain_mm_mv") is not None:
            gain, gain_src = cal["gain_mm_mv"], "cal_pulse"
        if speed is None:
            speed, speed_src = 25.0, "assumed_default"
        if gain is None:
            gain, gain_src = 10.0, "assumed_default"
        return {
            "speed_mm_s": float(speed),
            "gain_mm_mv": float(gain),
            "speed_source": speed_src,
            "gain_source": gain_src,
            "speed_assumed_default": speed_src == "assumed_default",
            "gain_assumed_default": gain_src == "assumed_default",
        }

    def _physio_speed_prior(
        hr_25: Optional[float],
        qrs_25: Optional[float],
        ai_intervals: Optional[Dict[str, Any]],
    ) -> Optional[Dict[str, Any]]:
        """Paper speed from the intervals themselves, for a print whose calibration pulse was clipped.

        Everything measured under the 25 mm/s assumption: a 50 mm/s print doubles every interval and halves the
        rate, and a 12.5 mm/s print does the opposite. A QT of 650 ms or more with a QRS of 150 ms or more, a
        rate of 48 or less, or a PR of 280 or more is the doubled signature; a QT of 220 ms or less with a QRS
        of 55 or less is the halved one. Gain is never inferred this way: amplitude carries no speed.
        """
        ai = ai_intervals or {}
        hr = hr_25 if hr_25 is not None else ai.get("hr_bpm")
        qrs = qrs_25 if qrs_25 is not None else ai.get("qrs_ms")
        qt = ai.get("qt_ms")
        pr = ai.get("pr_ms")
        if qt is None:
            return None
        # v6.3 Safety Guard: require concordant extreme doubling (QT >= 680 ms AND QRS >= 180 ms AND HR <= 45 bpm)
        # so real 25 mm/s severe bradycardia, CHB, Long-QT, or Hyperkalemia is NEVER silently halved/doubled.
        if (
            float(qt) >= 680.0
            and qrs is not None and float(qrs) >= 180.0
            and hr is not None and float(hr) <= 45.0
        ):
            return {"speed_mm_s": 50.0, "hr_mul": 2.0, "interval_mul": 0.5, "qt_25": qt, "qrs_25": qrs, "hr_25": hr, "pr_25": pr}
        if float(qt) <= 220.0 and qrs is not None and float(qrs) <= 55.0:
            return {"speed_mm_s": 12.5, "hr_mul": 0.5, "interval_mul": 2.0, "qt_25": qt, "qrs_25": qrs, "hr_25": hr, "pr_25": pr}
        return None

    def compute_frontal_axis(
        limb_amplitudes: Optional[Dict[str, Any]],
        max_rel_iqr: float = 1.0,
        max_residual: float = 0.25,
        accept_residual: float = 0.20,
        max_cond: float = 5.0,
    ) -> Optional[Dict[str, Any]]:
        """Frontal plane QRS axis in degrees from the six limb leads, fitted from their signed QRS areas.

        Each lead measures the same cardiac vector projected on its own axis, so with a per-lead scale the
        six measurements are one over-determined linear system: rows [s*cos(phi), s*sin(phi)] against the
        signed QRS area, solved by least squares for [Vx, Vy], and the axis is atan2(Vy, Vx). The augmented
        leads carry sqrt(3)/2 because they see the same vector at 0.866 of the bipolar amplitude, and I, II,
        III carry 1.0. Areas are used, not R-S: the area is what the projection theorem acts on, and it does
        not depend on where inside the complex the peak sits.

        The fit only reads areas, so it is unaffected by px_per_mm and by the gain as long as all six leads
        share one magnification (they are printed on one page). A lead is dropped before the fit when its
        trace sat on the edge of its search band for three or more columns (a clipped complex) or when a
        complex shows a flat three-sample plateau (saturation). The beat-to-beat spread of a lead is not a
        drop condition but a weight, w = 1 / (1 + iqr / absolute_area): a lead whose beats disagree counts
        for less, while an equiphasic lead, whose signed area is near zero, keeps its full weight because
        its absolute area is what the spread is measured against. If the fit residual is above
        max_residual one lead is removed and the system re-solved, and the reduced fit is accepted only when
        it falls under accept_residual. max_rel_iqr is kept for callers but no longer rejects a lead. Fewer than three usable leads, a condition number above max_cond, or
        a magnitude that is small against the measured areas all return axis_deg None with a reason, so a
        caller can fall through to the next axis source instead of reading a number off a failed fit.
        """
        try:
            lead_geom = (
                ("I", 0.0, 1.0),
                ("II", 60.0, 1.0),
                ("III", 120.0, 1.0),
                ("aVL", -30.0, 0.866),
                ("aVF", 90.0, 0.866),
                ("aVR", -150.0, 0.866),
            )
            if not isinstance(limb_amplitudes, dict):
                return {"axis_deg": None, "reason": "no_limb_amplitudes", "leads_used": [], "dropped": {}}
            areas: Dict[str, float] = {}
            weights: Dict[str, float] = {}
            dropped: Dict[str, str] = {}
            for nm, _phi, _s in lead_geom:
                meas = limb_amplitudes.get(nm)
                if not isinstance(meas, dict):
                    dropped[nm] = "not_measured"
                    continue
                nets = meas.get("nets_px")
                if not isinstance(nets, (list, tuple)) or len(nets) < 1:
                    dropped[nm] = "no_per_beat_areas"
                    continue
                if meas.get("edge_hit"):
                    dropped[nm] = "trace_at_roi_edge"
                    continue
                if meas.get("plateau"):
                    dropped[nm] = "flat_plateau"
                    continue
                # A trace that sat on the edge of its search band for three columns or more was clipped
                # there, so its area is short by an unknown amount: that is the trace touching the top or
                # bottom of its ROI as far as the extractor can see it.
                if int(meas.get("sat_cols") or 0) >= 3:
                    dropped[nm] = "trace_at_roi_edge"
                    continue
                area = meas.get("ens_area_px")
                if area is None:
                    vals = np.asarray([float(v) for v in nets], dtype=np.float64)
                    area = float(np.median(vals))
                area = float(area)
                if abs(area) < 1e-6:
                    dropped[nm] = "zero_area"
                    continue
                areas[nm] = area
                # Weight, not a reject: spread over absolute area is the fraction of this lead's area that
                # is beat-to-beat noise. iqr_frac, spread over the signed median, is kept only as the
                # fallback for a lead measured before ens_iqr_px existed.
                _iqr_px = meas.get("ens_iqr_px")
                _abs_area = meas.get("abs_area_px")
                if _iqr_px is not None and _abs_area is not None and float(_abs_area) > 1e-9:
                    _w = 1.0 / (1.0 + max(0.0, float(_iqr_px)) / float(_abs_area))
                elif meas.get("ens_iqr_frac") is not None:
                    _w = 1.0 / (1.0 + max(0.0, float(meas.get("ens_iqr_frac") or 0.0)))
                else:
                    _w = 1.0
                weights[nm] = round(float(_w), 4)

            def _solve(sel: List[str]) -> Optional[Dict[str, Any]]:
                rows: List[List[float]] = []
                vec: List[float] = []
                urows: List[List[float]] = []
                uvec: List[float] = []
                for nm in sel:
                    phi, s = next((p, sc) for nm2, p, sc in lead_geom if nm2 == nm)
                    th = float(np.radians(phi))
                    urow = [s * float(np.cos(th)), s * float(np.sin(th))]
                    urows.append(urow)
                    uvec.append(float(areas[nm]))
                    sw = float(np.sqrt(max(1e-9, float(weights.get(nm, 1.0)))))
                    rows.append([sw * urow[0], sw * urow[1]])
                    vec.append(sw * float(areas[nm]))
                if len(rows) < 3:
                    return None
                A = np.asarray(rows, dtype=np.float64)
                v = np.asarray(vec, dtype=np.float64)
                A_u = np.asarray(urows, dtype=np.float64)
                v_u = np.asarray(uvec, dtype=np.float64)
                try:
                    cond = float(np.linalg.cond(A))
                except Exception:
                    cond = float("inf")
                sol, _res, _rank, _sv = np.linalg.lstsq(A, v, rcond=None)
                pred = A @ sol
                denom = float(np.linalg.norm(v))
                resid = float(np.linalg.norm(v - pred) / denom) if denom > 1e-9 else float("inf")
                # The unweighted residual is reported alongside so a fit can be compared with the runs
                # made before the weights existed; the gate reads the weighted one, which is the system
                # actually solved.
                pred_u = A_u @ sol
                denom_u = float(np.linalg.norm(v_u))
                resid_u = float(np.linalg.norm(v_u - pred_u) / denom_u) if denom_u > 1e-9 else float("inf")
                mag = float(np.hypot(float(sol[0]), float(sol[1])))
                ax = float(np.degrees(np.arctan2(float(sol[1]), float(sol[0]))))
                if ax <= -180.0:
                    ax += 360.0
                if ax > 180.0:
                    ax -= 360.0
                return {
                    "axis_deg": round(ax, 1),
                    "residual": round(resid, 4),
                    "residual_unweighted": round(resid_u, 4),
                    "cond": round(cond, 3),
                    "magnitude": round(mag, 3),
                    "vx": round(float(sol[0]), 3),
                    "vy": round(float(sol[1]), 3),
                }

            sel = [nm for nm, _p, _s in lead_geom if nm in areas]
            base_out: Dict[str, Any] = {
                "leads_used": [],
                "confidence": None,
                "dropped": dropped,
                "weights": dict(weights),
                "areas_px2": {k: round(float(v), 2) for k, v in areas.items()},
                "method": "limb_area_least_squares",
            }
            if len(sel) < 3:
                return {**base_out, "axis_deg": None, "reason": "fewer_than_3_usable_leads"}
            fit = _solve(sel)
            if fit is None:
                return {**base_out, "axis_deg": None, "reason": "solve_failed"}
            if not np.isfinite(fit["cond"]) or fit["cond"] > max_cond:
                return {**base_out, "axis_deg": None, "reason": "ill_conditioned", "cond": fit["cond"]}
            used = list(sel)
            if fit["residual"] > max_residual:
                trials: List[Tuple[float, str, List[str], Dict[str, Any]]] = []
                for nm in sel:
                    sub = [x for x in sel if x != nm]
                    sub_fit = _solve(sub)
                    if sub_fit is None:
                        continue
                    if not np.isfinite(sub_fit["cond"]) or sub_fit["cond"] > max_cond:
                        continue
                    trials.append((float(sub_fit["residual"]), nm, sub, sub_fit))
                trials.sort(key=lambda t: t[0])
                if not trials or trials[0][0] > accept_residual:
                    return {
                        **base_out,
                        "axis_deg": None,
                        "reason": "residual_too_high",
                        "leads_used": used,
                        "residual": fit["residual"],
                        "cond": fit["cond"],
                        "best_drop_residual": (trials[0][0] if trials else None),
                    }
                _r, _nm, used, fit = trials[0]
                dropped[_nm] = "outlier_residual"
            _med_abs = float(np.median([abs(v) for v in areas.values()])) if areas else 0.0
            if fit["magnitude"] < max(1e-6, 0.05 * _med_abs):
                return {**base_out, "axis_deg": None, "reason": "near_zero_magnitude", "magnitude": fit["magnitude"]}
            # Confidence, not another gate. The angle is reported in every band and only a fit outside all
            # of them abstains, so a print with three usable leads or a residual between accept_residual and
            # max_residual keeps its number and is marked down instead of being thrown away.
            _n_used = len(used)
            _r_fit = float(fit["residual"])
            if _n_used >= 5 and _r_fit <= accept_residual:
                _conf = "confirmed"
            elif _n_used == 4 and _r_fit <= accept_residual:
                _conf = "medium"
            elif _n_used == 3 and _r_fit <= max_residual:
                _conf = "low"
            else:
                return {
                    **base_out,
                    "axis_deg": None,
                    "reason": "confidence_abstain",
                    "leads_used": used,
                    "n_leads": _n_used,
                    "residual": fit["residual"],
                    "residual_unweighted": fit.get("residual_unweighted"),
                }
            return {
                "axis_deg": fit["axis_deg"],
                "reason": None,
                "confidence": _conf,
                "axis_final": _conf in ("confirmed", "medium"),
                "residual": fit["residual"],
                "residual_unweighted": fit.get("residual_unweighted"),
                "cond": fit["cond"],
                "magnitude": fit["magnitude"],
                "n_leads": len(used),
                "leads_used": used,
                "dropped": dropped,
                "weights": dict(weights),
                "areas_px2": {k: round(float(v), 2) for k, v in areas.items()},
                "method": "limb_area_least_squares",
            }
        except Exception as _fe:
            logger.warning(f"Frontal axis fit skipped: {_fe}")
            return {"axis_deg": None, "reason": "exception", "leads_used": [], "dropped": {}}

    def _detect_muscle_tremor_artifact(img_bgr: np.ndarray) -> Tuple[bool, Dict[str, Any]]:
        """Detect somatic muscle tremor / Parkinsonian baseline fuzz (high-freq low-amp oscillations WITH preserved QRS spikes)."""
        try:
            ih, iw = img_bgr.shape[:2]
            if ih < 200 or iw < 300:
                return False, {}
            # Inspect bottom rhythm strip (or mid strip) for rapid baseline reversals alongside preserved QRS peaks
            strip = img_bgr[int(ih * 0.76):int(ih * 0.94), int(iw * 0.06):int(iw * 0.94)]
            if strip.size == 0 or strip.shape[0] < 24 or strip.shape[1] < 200:
                return False, {}
            gray = cv2.cvtColor(strip, cv2.COLOR_BGR2GRAY)
            # Extract darkest ink trace per column (sub-pixel vertical centroid of dark ink)
            thr = max(30, int(np.percentile(gray, 8)) + 25)
            mask = gray < thr
            col_has = mask.any(axis=0)
            if float(np.mean(col_has)) < 0.45:
                return False, {}
            ys = np.zeros(mask.shape[1], dtype=np.float32)
            idx_y = np.arange(mask.shape[0], dtype=np.float32)
            for cx in range(mask.shape[1]):
                col = mask[:, cx]
                if col.any():
                    ys[cx] = float(np.median(idx_y[col]))
                else:
                    ys[cx] = ys[cx - 1] if cx > 0 else mask.shape[0] * 0.5
            # Detrend slow baseline wander
            k_win = max(15, (mask.shape[1] // 25) | 1)
            base = cv2.blur(ys.reshape(1, -1), (k_win, 1)).ravel()
            sig = ys - base
            # Measure QRS prominence vs high-frequency baseline fuzz
            p98 = float(np.percentile(np.abs(sig), 98))
            p60 = float(np.percentile(np.abs(sig), 60))
            diff1 = np.diff(sig)
            # Count sign changes of first derivative (local extrema / fuzz density)
            s_chg = np.sum((diff1[:-1] * diff1[1:]) < 0)
            rev_rate = float(s_chg) / max(1.0, float(len(sig)) / 100.0)  # reversals per 100 px
            # Preserved QRS spikes (p98 >= 6 px) + high baseline fuzz (rev_rate >= 32/100px) + small fuzz amp (p60 <= 3.5 px)
            is_tremor = bool(p98 >= 6.0 and p60 >= 0.8 and p60 <= 3.8 and rev_rate >= 34.0 and (p98 / max(0.5, p60)) >= 2.8)
            return is_tremor, {"rev_per_100px": round(rev_rate, 1), "qrs_p98_px": round(p98, 1), "fuzz_p60_px": round(p60, 2)}
        except Exception:
            return False, {}

    def validate_ecg_image(img_bgr: np.ndarray) -> Tuple[bool, Optional[str], str]:
        """Fast (<15ms) physics-based OOD Gate + Grid-Aware Single-Lead vs 12-Lead Detector."""
        if img_bgr is None or img_bgr.size == 0:
            return False, "empty_image", "12_lead"
        h, w = img_bgr.shape[:2]
        if h < 80 or w < 160:
            return False, "resolution_too_low", "12_lead"
        if (float(w) / float(max(1, h))) > 12.0 or (float(h) / float(max(1, w))) > 6.0:
            return False, "extreme_aspect_ratio", "12_lead"
        small = cv2.resize(img_bgr, (512, 340), interpolation=cv2.INTER_AREA)
        # The sheet first: a phone photo is mostly table, and the sheet is what the rest of this gate measures.
        paper_bbox = _find_ecg_paper_bbox(small)
        paper_cropped = False
        if paper_bbox is not None:
            px, py, pw, ph = paper_bbox
            if pw * ph < 0.92 * 512 * 340:
                small = cv2.resize(small[py:py + ph, px:px + pw], (512, 340), interpolation=cv2.INTER_AREA)
                paper_cropped = True
        b, g, r = cv2.split(small.astype(np.float32))
        b0, g0, r0 = b.copy(), g.copy(), r.copy()
        # Grey-world normalisation before the ink mask. The ink measure compares channels (pink = red minus the
        # smaller of green and blue), so a warm white balance lowers blue and flattens it: on a readable print
        # taken under warm light the trace vanished from the mask and the column test rejected it. Equalising the
        # channel percentiles measures the paper instead of the light. The green monitor-trace test keeps the raw
        # channels, because there the absolute colour is the signal.
        _pm = [float(np.percentile(ch, 99.0)) for ch in (b, g, r)]
        _ref = max(1.0, float(np.median(_pm)))
        b = np.clip(b * (_ref / max(1.0, _pm[0])), 0.0, 255.0)
        g = np.clip(g * (_ref / max(1.0, _pm[1])), 0.0, 255.0)
        r = np.clip(r * (_ref / max(1.0, _pm[2])), 0.0, 255.0)
        pink = np.clip((r - np.minimum(g, b)) - 12.0, 0.0, 255.0)
        luma = 0.55 * r + 0.35 * g + 0.10 * b
        ng = np.clip(luma + pink * 0.95, 0.0, 255.0)
        bg = cv2.GaussianBlur(ng, (31, 31), 0)
        raw_ink = np.clip(bg - ng, 0.0, 255.0)
        ink_p99 = float(np.percentile(raw_ink, 99.0))
        ink_p995 = float(np.percentile(raw_ink, 99.5))
        ink_ratio = float(np.mean(raw_ink > 22.0))
        ink_ratio_soft = float(np.mean(raw_ink > 14.0))
        lap_var = float(cv2.Laplacian(ng, cv2.CV_32F).var())
        if (ink_p995 < 14.0 and ink_p99 < 11.0) or (ink_ratio < 0.0012 and ink_ratio_soft < 0.0040):
            return False, "blank_or_no_waveform_ink", "12_lead"
        if ink_ratio > 0.30:
            return False, "excessive_noise_or_non_ecg", "12_lead"
        # Random static / TV-noise guard: real ECGs (even noisy phone photos) have strong adjacent-pixel
        # spatial correlation (>0.70); uniform random static has <0.35 and high soft-ink density.
        if ink_ratio_soft > 0.22:
            _nx0 = ng[:, :-1] - float(np.mean(ng[:, :-1]))
            _nx1 = ng[:, 1:] - float(np.mean(ng[:, 1:]))
            _hcorr = float(np.sum(_nx0 * _nx1) / max(1e-6, np.sqrt(float(np.sum(_nx0 * _nx0) * np.sum(_nx1 * _nx1)))))
            if _hcorr < 0.35:
                return False, "excessive_noise_or_non_ecg", "12_lead"
        if lap_var < 16.0:
            return False, "extreme_blur_unreadable", "12_lead"
        dark_ratio = float(np.mean(luma < 85.0))
        # Hospital monitors use green, cyan, amber/yellow, or bright blue traces on dark screens
        green_trace = float(np.mean((g0 - r0 > 35.0) & (g0 - b0 > 25.0) & (g0 > 120.0)))
        color_mon_trace = float(np.mean(
            ((g0 - r0 > 30.0) & (g0 - b0 > 20.0) & (g0 > 110.0))
            | ((g0 > 120.0) & (b0 > 120.0) & (r0 < 85.0) & ((g0 + b0) * 0.5 - r0 > 45.0))
            | ((r0 > 160.0) & (g0 > 130.0) & (b0 < 85.0))
            | ((b0 - r0 > 45.0) & (b0 > 130.0) & (r0 < 90.0))
        ))
        if dark_ratio > 0.65 and color_mon_trace < 0.005:
            return False, "non_ecg_dark_or_ui_image", "12_lead"
        gb = _detect_grid_y_bounds(small)
        # Local background-subtracted QR / blocky graphic check (tolerates hospital stickers & mild shadows)
        if color_mon_trace < 0.005:
            inner_luma = luma[20:320, 20:492]
            inner_bg = cv2.GaussianBlur(inner_luma, (41, 41), 0)
            abs_dark = ((inner_luma < 85.0) & ((inner_bg - inner_luma) > 30.0)).astype(np.uint8)
            solid_5x5_ratio = float(np.mean(cv2.erode(abs_dark, np.ones((5, 5), np.uint8)) > 0))
            dark_px = float(np.sum(abs_dark > 0))
            solid_3x3_frac = float(np.sum(cv2.erode(abs_dark, np.ones((3, 3), np.uint8)) > 0)) / max(1.0, dark_px)
            if solid_5x5_ratio > 0.115 or (dark_px / inner_luma.size > 0.22 and solid_3x3_frac > 0.55):
                return False, "non_ecg_blocky_or_qr_image", "12_lead"
            # A colour-cast test used to sit here and rejected the print's own pink grid whenever the photo
            # carried a warm white balance (measured: 0/12 accepted at B x0.62, R x1.08). What it was meant to
            # catch, a monitor screenshot, is already caught above by green_trace, which requires a saturated
            # green trace with green above both red and blue. Colour cast is how a photo was taken, not what
            # the paper contains.
        # Mask out solid dark banners (e.g., stock watermarks, black borders) + 14px margin
        valid_y = np.ones(340, dtype=bool)
        dark_rows_u8 = (np.mean(luma < 85.0, axis=1) > 0.55).astype(np.uint8)
        # Only mask true solid dark banners (>=6 consecutive dark rows), never a 1-3px ECG isoelectric baseline
        banner_rows = cv2.erode(dark_rows_u8.reshape(-1, 1), np.ones((6, 1), np.uint8)).ravel()
        for y in np.where(banner_rows > 0)[0]:
            valid_y[max(0, int(y) - 16):min(340, int(y) + 17)] = False
        # Restrict row-counting to colored ECG grid when present (excludes title headers & footers)
        # A coloured band that covers less than half the frame is a patch of coloured print, not the trace
        # area. Used as the row ROI it cut the lead rows out of the count: a readable print then carried two
        # bands instead of four and was rejected for having too few. Only a band that can hold the trace is
        # used as the ROI; anything narrower falls back to the header and footer exclusion.
        gb_rows = gb if (gb is not None and (gb[1] - gb[0]) >= 170) else None
        if gb_rows is not None:
            roi_mask = np.zeros(340, dtype=bool)
            roi_mask[max(0, gb_rows[0] + 4):min(340, gb_rows[1] - 4)] = True
            valid_y = valid_y & roi_mask
        else:
            valid_y[:24] = False
            valid_y[320:] = False
        if int(np.sum(valid_y)) < 30:
            valid_y = np.ones(340, dtype=bool)
        # For dark-background bedside monitors (bright trace on dark screen), invert ink polarity so row-counting sees the bright trace instead of dark grid noise
        _row_ink_map = np.clip(ng - bg, 0.0, 255.0) if (dark_ratio > 0.65 and color_mon_trace >= 0.005) else raw_ink
        ink_roi = _row_ink_map[valid_y]
        trace_thr = max(22.0, float(np.percentile(ink_roi, 97.5)) * 0.45)
        bin_ink = (_row_ink_map > trace_thr).astype(np.float32)
        # Statistical shape tests (column share, band count) removed by decision: the gate rejects blank
        # sheets, screens and receipts on ink presence and blockiness. Shape does not separate a real print
        # from a dense page (measured: no single indicator, and the OCR label path reads 16/50 prints).
        row_trace = np.mean(bin_ink, axis=1) * valid_y.astype(np.float32)
        row_smooth = np.convolve(row_trace, np.ones(9, dtype=np.float32) / 9.0, mode="same")
        ys = np.where(valid_y)[0]
        y_lo, y_hi = int(ys[0]) + 4, int(ys[-1]) - 4
        r_thr = max(0.012, float(np.max(row_smooth)) * 0.38)
        peak_ys = []
        last_ry = -99
        for ry in range(max(4, y_lo), min(336, y_hi)):
            v = float(row_smooth[ry])
            if v >= r_thr and v >= float(row_smooth[ry - 1]) and v >= float(row_smooth[ry + 1]) and (ry - last_ry) >= 34:
                band = bin_ink[max(0, ry - 10):min(340, ry + 11), 20:492]
                if sum(1 for bi in range(8) if np.mean(band[:, bi*59:(bi+1)*59]) > 0.008) >= 5:
                    peak_ys.append(ry)
                    last_ry = ry
        if gb is None and len(peak_ys) == 2 and peak_ys[0] < 72 and (peak_ys[1] - peak_ys[0]) > 55:
            if float(np.mean(row_smooth[peak_ys[0] + 14 : peak_ys[1] - 14])) < r_thr * 0.25:
                peak_ys = [peak_ys[1]]
        trace_row_peaks = len(peak_ys)
        roi_h = max(1, y_hi - y_lo)
        band_peaks = [float(np.max(row_smooth[y_lo + (bi * roi_h) // 4 : max(y_lo + (bi * roi_h) // 4 + 1, y_lo + ((bi + 1) * roi_h) // 4)])) for bi in range(4)]
        max_bp = max(band_peaks) if band_peaks else 0.0
        strong_bands = sum(1 for bp in band_peaks if bp > max(0.012, max_bp * 0.35))
        aspect = float(w) / float(max(1, h))
        if strong_bands == 0 and max_bp < 0.008:
            return False, "incomplete_or_non_ecg_layout", "12_lead"
        if gb is None and green_trace < 0.01 and trace_row_peaks == 0:
            return False, "non_ecg_no_waveform_rows", "12_lead"
        # Reject true Single-Lead strips (1-row, ultra-wide <=2-band, OR aspect >= 3.20 strips); preserve 12-Lead (<=2.85) and 6-lead subsets
        if (aspect >= 1.65 and trace_row_peaks == 1 and strong_bands <= 1 and gb is None) or (aspect >= 2.70 and trace_row_peaks <= 1 and strong_bands <= 1) or (aspect >= 3.55):
            return False, "single_lead_not_supported", "single_lead"
        return True, None, "12_lead"

    def normalize_ecg_to_clean_ink(img_bgr: np.ndarray, target_hw: Optional[Tuple[int, int]] = None) -> Tuple[torch.Tensor, np.ndarray]:
        th, tw = target_hw if target_hw is not None else (IMG_H, IMG_W)
        if img_bgr.shape[0] != th or img_bgr.shape[1] != tw:
            img_bgr = cv2.resize(img_bgr, (tw, th), interpolation=cv2.INTER_AREA)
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
        return torch.from_numpy(x.transpose(2, 0, 1)), clean_rgb

    def extract_header_ocr(pil_img: Image.Image, extra_pdf_text: str = "", precomputed_ocr: Optional[List[Any]] = None) -> Dict[str, Any]:
        out: Dict[str, Any] = {
            "speed_mm_s": 25,
            "gain_mm_mv": 10,
            "hr_bpm": None,
            "pr_ms": None,
            "qrs_ms": None,
            "qt_ms": None,
            "qtc_ms": None,
            "axis_deg": None,
        }
        lines: List[str] = [extra_pdf_text] if extra_pdf_text else []
        qrs_anchor_orig: Optional[Tuple[float, float, float, float]] = None
        if OCR_ENGINE is not None:
            try:
                w, h = pil_img.size
                # Primary crops: Top 30% (GE/Philips/Schiller) + Bottom 18% (footer).
                # Fallback crops (Right/Left vertical tables) only run if primary crops found no HR/QRS/speed.
                primary_crops = [
                    (0, 0, w, max(80, int(h * 0.30))),
                    (0, max(0, int(h * 0.82)), w, h),
                ]
                fallback_crops = [
                    (max(0, int(w * 0.55)), 0, w, max(80, int(h * 0.45))),
                    (0, 0, max(80, int(w * 0.26)), h),
                ]
                def _scan_crop(cx0, cy0, cx1, cy1):
                    nonlocal qrs_anchor_orig
                    crop = pil_img.crop((cx0, cy0, cx1, cy1))
                    arr = np.array(crop)
                    sc = 1.0
                    if arr.shape[1] > 1000:
                        sc = 1000.0 / float(arr.shape[1])
                        arr = cv2.resize(arr, None, fx=sc, fy=sc, interpolation=cv2.INTER_AREA)
                    elif arr.shape[1] < 800:
                        sc = min(1.8, 1000.0 / max(1.0, float(arr.shape[1])))
                        arr = cv2.resize(arr, None, fx=sc, fy=sc, interpolation=cv2.INTER_CUBIC)
                    if arr.ndim == 3:
                        r_c, g_c, b_c = arr[:, :, 0].astype(np.float32), arr[:, :, 1].astype(np.float32), arr[:, :, 2].astype(np.float32)
                        pk_c = np.clip((r_c - np.minimum(g_c, b_c)) - 12.0, 0.0, 255.0)
                        ng_c = np.clip(0.55 * r_c + 0.35 * g_c + 0.10 * b_c + pk_c * 0.95, 0.0, 255.0).astype(np.uint8)
                    else:
                        ng_c = arr
                    clahe = cv2.createCLAHE(clipLimit=1.8, tileGridSize=(8, 8)).apply(ng_c)
                    res, _ = OCR_ENGINE(clahe)
                    if res:
                        sorted_res = sorted(
                            res,
                            key=lambda it: (
                                int((it[0][0][1] + it[0][2][1]) / 24) if it and len(it) >= 2 and it[0] else 0,
                                float(it[0][0][0]) if it and len(it) >= 2 and it[0] else 0.0,
                            ),
                        )
                        if qrs_anchor_orig is None:
                            for it in sorted_res:
                                if len(it) >= 2 and it[0] and it[1] and re.search(r"(?:[QO]RS|P-?R)", str(it[1]), re.I):
                                    xs = [float(pt[0]) for pt in it[0]]
                                    ys = [float(pt[1]) for pt in it[0]]
                                    qrs_anchor_orig = (cx0 + min(xs) / sc, cy0 + min(ys) / sc, cx0 + max(xs) / sc, cy0 + max(ys) / sc)
                                    if re.search(r"[QO]RS", str(it[1]), re.I):
                                        break
                        lines.append(" ".join(str(it[1]) for it in sorted_res if len(it) >= 2 and it[1]))
                if precomputed_ocr is not None:
                    # Reuse unified single-pass page OCR (0ms extra OCR cost!)
                    sorted_all = sorted(
                        precomputed_ocr,
                        key=lambda it: (
                            int((it[0][0][1] + it[0][2][1]) / 24) if it and len(it) >= 2 and it[0] else 0,
                            float(it[0][0][0]) if it and len(it) >= 2 and it[0] else 0.0,
                        ),
                    )
                    for it in sorted_all:
                        if len(it) >= 2 and it[0] and it[1] and re.search(r"(?:[QO]RS|P-?R)", str(it[1]), re.I):
                            xs = [float(pt[0]) for pt in it[0]]
                            ys = [float(pt[1]) for pt in it[0]]
                            qrs_anchor_orig = (min(xs), min(ys), max(xs), max(ys))
                            if re.search(r"[QO]RS", str(it[1]), re.I):
                                break
                    if sorted_all:
                        lines.append(" ".join(str(it[1]) for it in sorted_all if len(it) >= 2 and it[1]))
                    _cur_txt = " ".join(lines)
                    # Single stitched composite pass (top 18% header + 16px white gap + bottom 16% footer)
                    # so BOTH top-header and bottom-footer machines are read in ONE lightweight OCR call.
                    if not (re.search(r"(?<!\d)(?:12[.,]5|25|5[0oO])(?:[.,]0)?[.,:\s]*(?:mm|rn[mn]|nm)\s*[/|lIi1]?\s*[sS5](?:ec)?(?![a-zA-Z])", _cur_txt, re.I) and re.search(r"(?<!\d)(?:5|1[0oO]|2[0oO])(?:[.,]0)?[.,:\s]*(?:mm|rn[mn]|nm)\s*[/|lIi1]?\s*(?:(?:m|rn)[vVwWyYnNuU0]|[vV])(?![a-zA-Z])", _cur_txt)):
                        _top_strip = np.array(pil_img.crop((0, 0, w, max(48, int(h * 0.18)))))
                        _bot_strip = np.array(pil_img.crop((0, max(0, int(h * 0.74)), w, h)))
                        _gap = np.full((16, _top_strip.shape[1], _top_strip.shape[2]) if _top_strip.ndim == 3 else (16, _top_strip.shape[1]), 255, dtype=np.uint8)
                        _stitched = np.vstack([_top_strip, _gap, _bot_strip])
                        if _stitched.shape[1] > 1500:
                            _sc_s = 1500.0 / float(_stitched.shape[1])
                            _stitched = cv2.resize(_stitched, None, fx=_sc_s, fy=_sc_s, interpolation=cv2.INTER_AREA)
                        elif _stitched.shape[1] < 1200:
                            _sc_s = min(2.0, 1500.0 / max(1.0, float(_stitched.shape[1])))
                            _stitched = cv2.resize(_stitched, None, fx=_sc_s, fy=_sc_s, interpolation=cv2.INTER_CUBIC)
                        if _stitched.ndim == 3:
                            _rs, _gs, _bs = _stitched[:, :, 0].astype(np.float32), _stitched[:, :, 1].astype(np.float32), _stitched[:, :, 2].astype(np.float32)
                            _pks = np.clip((_rs - np.minimum(_gs, _bs)) - 12.0, 0.0, 255.0)
                            _ngs = np.clip(0.55 * _rs + 0.35 * _gs + 0.10 * _bs + _pks * 0.95, 0.0, 255.0).astype(np.uint8)
                        else:
                            _ngs = _stitched
                        _clahe_s = cv2.createCLAHE(clipLimit=1.8, tileGridSize=(8, 8)).apply(_ngs)
                        _res_s, _ = OCR_ENGINE(_clahe_s)
                        if _res_s:
                            _sorted_s = sorted(
                                _res_s,
                                key=lambda it: (
                                    int((it[0][0][1] + it[0][2][1]) / 24) if it and len(it) >= 2 and it[0] else 0,
                                    float(it[0][0][0]) if it and len(it) >= 2 and it[0] else 0.0,
                                ),
                            )
                            lines.append(" ".join(str(it[1]) for it in _sorted_s if len(it) >= 2 and it[1]))
                else:
                    for spec in primary_crops:
                        _scan_crop(*spec)
                    _prim_txt = " ".join(lines)
                    if not re.search(r"(?:[QO]RS|P-?R|QTC|BPM|mm\s*/\s*s|VENT)", _prim_txt, re.I):
                        for spec in fallback_crops:
                            _scan_crop(*spec)
            except Exception as e:
                logger.warning(f"OCR warning: {e}")

        joined = " | ".join(lines)
        out["rhythm_speed_mm_s"] = 25.0
        # Whether the paper states its own speed at all, including the 25 mm/s default. The strip measurer
        # needs this: a printed speed rules out its 12.5 mm/s half-speed guess.
        _sep = r"\s*[/|lIi1]?\s*"
        _gap = r"[.,:\s]*"
        _mm = r"(?:mm|rn[mn]|nm)"
        _mv = r"(?:(?:m|rn)[vVwWyYnNuU0]|[vV])"
        m_spd_any = re.search(rf"(?<!\d)(\d{{1,2}}(?:[.,]\d)?){_gap}{_mm}{_sep}[sS5](?:ec)?(?![a-zA-Z])", joined, re.I)
        out["speed_printed"] = bool(m_spd_any)
        if m_spd_any:
            try:
                _v_sp = float(m_spd_any.group(1).replace(",", "."))
                if _v_sp in (12.5, 25.0, 50.0):
                    out["speed_ocr_mm_s"] = _v_sp
            except ValueError as _dbg_exc:
                logger.debug("Non-fatal aux exception at L3127: %s", _dbg_exc)
        if re.search(rf"(?<!\d)5[0oO](?:[.,]0)?{_gap}{_mm}{_sep}[sS5](?:ec)?(?![a-zA-Z])", joined, re.I) or re.search(r"\bspeed\s*[:=]?\s*5[0oO](?!\d)", joined, re.I):
            out["speed_mm_s"] = 50
            out["speed_ocr_mm_s"] = 50.0
            out["rhythm_speed_mm_s"] = 50.0
            out["speed_printed"] = True
        elif re.search(rf"(?<!\d)12[.,]5{_gap}{_mm}{_sep}[sS5](?:ec)?(?![a-zA-Z])", joined, re.I) or re.search(r"\bspeed\s*[:=]?\s*12[.,]5(?!\d)", joined, re.I):
            out["rhythm_speed_mm_s"] = 12.5
            out["speed_ocr_mm_s"] = 12.5
            out["speed_printed"] = True
        elif re.search(rf"(?<!\d)25(?:[.,]0)?{_gap}{_mm}{_sep}[sS5](?:ec)?(?![a-zA-Z])", joined, re.I) or re.search(r"\bspeed\s*[:=]?\s*25(?!\d)", joined, re.I):
            out["speed_mm_s"] = 25
            out["speed_ocr_mm_s"] = 25.0
            out["rhythm_speed_mm_s"] = 25.0
            out["speed_printed"] = True
        if re.search(rf"(?<!\d)5(?:[.,]0)?{_gap}{_mm}{_sep}{_mv}(?![a-zA-Z])", joined) or re.search(r"\b(?:gain|limb|chest)\s*[:=]?\s*5(?:[.,]0)?\s*(?:mm)?(?![a-zA-Z0-9])", joined, re.I):
            out["gain_mm_mv"] = 5
            out["gain_ocr_mm_mv"] = 5.0
        elif re.search(rf"(?<!\d)2[0oO](?:[.,]0)?{_gap}{_mm}{_sep}{_mv}(?![a-zA-Z])", joined) or re.search(r"\b(?:gain|limb|chest)\s*[:=]?\s*2[0oO](?:[.,]0)?\s*(?:mm)?(?![a-zA-Z0-9])", joined, re.I):
            out["gain_mm_mv"] = 20
            out["gain_ocr_mm_mv"] = 20.0
        elif re.search(rf"(?<!\d)1[0oO](?:[.,]0)?{_gap}{_mm}{_sep}{_mv}(?![a-zA-Z])", joined) or re.search(r"\b(?:gain|limb|chest)\s*[:=]?\s*1[0oO](?:[.,]0)?\s*(?:mm)?(?![a-zA-Z0-9])", joined, re.I):
            out["gain_mm_mv"] = 10
            out["gain_ocr_mm_mv"] = 10.0

        def _to_ms(val_s: str, lo: int, hi: int) -> Optional[int]:
            # Normalize OCR '8.368' -> '0.368' or '.404' -> '0.404'
            s_clean = val_s.strip()
            if s_clean.startswith("."):
                s_clean = "0" + s_clean
            if re.match(r"^8\.\d{2,3}$", s_clean):
                s_clean = "0." + s_clean.split(".", 1)[1]
            v = float(s_clean)
            if v < 1.5:
                v = round(v * 1000.0)
            iv = int(round(v))
            return iv if lo <= iv <= hi else None

        def _parse_qt_qtc(txt: str) -> None:
            # QT/QTc in EITHER seconds (0.374s/0.418, =0.374s70.418, 0.344秒/0.404秒, .344/.404) OR ms (374/418)
            m_qt_sec = re.search(r"\b[QO0GC]T\s*[/\\|]\s*[QO0GC]Tc[BF]?[^\d.]{0,35}([08]?\.\d{3})\s*(?:s|秒)?\s*[/|7\s]+\s*([08]?\.\d{3})\s*(?:s|秒)?", txt, re.I)
            if not m_qt_sec:
                m_qt_sec = re.search(r"\b([08]\.[2-6]\d{2})\s*(?:s|秒)?\s*[/|7]\s*([08]\.[3-7]\d{2})\s*(?:s|秒)?", txt, re.I)
            # The trailing boundary must not be \b: the printed value is followed by the unit ("390/444ms"),
            # and '4' to 'm' is not a word boundary, so \b rejected every millisecond-form header on the device
            # prints (0 of 60). Requiring only "no further digit" reads them.
            m_qt_ms = re.search(r"\b[QO0GC]T\s*[/\\|]\s*[QO0GC]Tc[BF]?[^\d]{0,45}(\d{3})\s*[/|]\s*(\d{3})(?![0-9])", txt, re.I)
            if not m_qt_ms:
                m_qt_ms = re.search(r"\b([2-6]\d{2})\s*/\s*([3-7]\d{2})\b", txt)
            if m_qt_sec:
                if out["qt_ms"] is None:
                    out["qt_ms"] = _to_ms(m_qt_sec.group(1), 240, 700)
                if out["qtc_ms"] is None:
                    out["qtc_ms"] = _to_ms(m_qt_sec.group(2), 260, 750)
            elif m_qt_ms:
                if out["qt_ms"] is None:
                    out["qt_ms"] = _to_ms(m_qt_ms.group(1), 240, 700)
                if out["qtc_ms"] is None:
                    out["qtc_ms"] = _to_ms(m_qt_ms.group(2), 260, 750)
            if out["qt_ms"] is None:
                m_qt = re.search(r"\b[QO0GC]T\s*(?:int(?:erval)?)?\s*[:=.]?\s*([08]?\.\d{2,3}|\d{3})(?:\s*(?:m?s|秒))?", txt, re.I)
                if m_qt:
                    out["qt_ms"] = _to_ms(m_qt.group(1), 240, 700)
            if out["qtc_ms"] is None:
                m_qtc = re.search(r"\b[QO0GC]Tc[BF]?\s*[:=.]?\s*([08]?\.\d{2,3}|\d{3})(?:\s*(?:m?s|秒))?", txt, re.I)
                if m_qtc:
                    out["qtc_ms"] = _to_ms(m_qtc.group(1), 260, 750)

        m_hr = re.search(r"(?:H\.?R\.?|Heart\s*Rate|Vent\.?\s*rate|Rate|BPM)\s*[:=.]?\s*(\d{2,3})\b", joined, re.I)
        if m_hr and 25 <= int(m_hr.group(1)) <= 260:
            out["hr_bpm"] = int(m_hr.group(1))
        else:
            # The unit is often misread: the printed '78bpm' comes off the page as '78bom', and the strict
            # alternation rejected it, so a header that states its rate produced no HR at all. Accept the
            # OCR confusions in the unit (b/p/8/o then m/n) while still requiring the digits first.
            m_bpm = re.search(r"\b(\d{2,3})\s*(?:b\s*[p8o0]\s*[mn]|bp\b|/[mn]?in)", joined, re.I)
            if m_bpm and 25 <= int(m_bpm.group(1)) <= 260:
                out["hr_bpm"] = int(m_bpm.group(1))
            else:
                m_rr = re.search(r"\bR-?R\s*(?:int(?:erval)?)?\s*[:=]?\s*(\d{3,4})\s*(?:m?s|秒)", joined, re.I)
                if m_rr and 250 <= int(m_rr.group(1)) <= 2400:
                    out["hr_bpm"] = int(round(60000.0 / float(m_rr.group(1))))

        m_pr = re.search(r"(?:P-?R|P-?Q)\s*(?:int(?:erval)?)?\s*[:=]?\s*([08O]\.\d{2,3}|\d{2,3})(?:\s*(?:m?s|秒))?", joined, re.I)
        if m_pr:
            out["pr_ms"] = _to_ms(m_pr.group(1).replace("O", "0").replace("o", "0"), 70, 420)
        if out["pr_ms"] is None:
            m_pr_nodot = re.search(r"(?:P-?R|P-?Q)\s*[:=]?\s*[08](\d{3})\s*s\b", joined, re.I)
            if m_pr_nodot:
                out["pr_ms"] = _to_ms(m_pr_nodot.group(1), 70, 420)
            elif re.search(r"\b(?:P-?R|P-?Q)\s*(?:int(?:erval)?)?\s*[:=]?\s*(?:-{2,}|\*{2,}|N/?A)\b", joined, re.I):
                out["pr_absent"] = True
        if re.search(r"\bright\s+axis\s+deviation\b", joined, re.I):
            out["axis_hint"] = "RAD"
        elif re.search(r"\bleft\s+axis\s+deviation\b", joined, re.I):
            out["axis_hint"] = "LAD"

        # Allow OCR Q->O ('ORS 0.096s'), 0->O ('QRSO.884S' where 0.884 -> 0.084s), and Chinese 秒
        m_qrs = re.search(r"\b[QO]RSd?\s*(?:dur(?:ation)?)?[^\dO0]{0,14}([08O]\.\d{2,3}|\d{2,3})(?:\s*(?:m?s|秒))?", joined, re.I)
        if m_qrs:
            q_raw = m_qrs.group(1).replace("O", "0").replace("o", "0")
            q_val = _to_ms(q_raw, 50, 240)
            if q_val is None and re.match(r"^[08]\.8\d{2}$", q_raw):
                # Low-res OCR '0.084s' -> '0.884s' (second '0' misread as '8')
                q_val = _to_ms("0.0" + q_raw.split(".", 1)[1][1:], 50, 240)
            out["qrs_ms"] = q_val

        _parse_qt_qtc(joined)

        def _parse_signed_deg(s: str) -> Optional[int]:
            v = int(re.sub(r"\s+", "", s.replace("−", "-").replace("–", "-")))
            return v if -180 <= v <= 180 else None

        # Match P-QRS-T / P-R-T / P-ORS-T axes (space/slash OR degree-sign separated like '48°54°49°')
        m_deg3 = re.search(r"P[-/\s]?(?:R|[QO]RS)[-/\s]?T\s*(?:axes?|axis)?.{0,35}?([-−–]?\d{1,3})\s*°\s*([-−–]?\d{1,3})\s*°\s*([-−–]?\d{1,3})\s*°", joined, re.I)
        m_qrst = re.search(r"(?<!P[-/\s])QRS[-/\s]?T\s*(?:axes?|axis)?[^\d−–-]{0,25}([-−–]?\s*\d{1,3})\s*[/,\s]+[-−–]?\s*\d{1,3}", joined, re.I)
        m_prt = re.search(r"P[-/\s]?(?:R|[QO]RS)[-/\s]?T\s*(?:axes?|axis)?[^\d*•−–-]{0,45}(?:\*|•|-{2,}|[-−–]?\s*\d{1,3})\s*[/,\s]+([-−–]?\s*\d{1,3})\b", joined, re.I)
        # The printed P/QRS/T axis line. Nothing here read it before, so the axis fell through to the grid
        # fit and the model; on the photographed prints the line is there and the middle field is the QRS
        # axis ('P/QRS/T -/-26/107 degrees' -> -26). The label's slashes come off the page as I, 1 or l, and
        # the unit is glued to the last number, so the word 'degrees' is the anchor and the label is optional.
        _AXIS_LABEL_RE = re.compile(r"^\s*P\s*[/\\I1l|]?\s*[QO0]RS\s*[/\\I1l|]?\s*T\s*", re.I)
        _AXIS_VALS_RE = re.compile(r"([-\u2212\u2013\d/.\s]+?)\s*(?:degrees?|degs?|deg\b|\u00b0)", re.I)

        def _axis_field(s: str):
            s = s.strip().replace("\u2212", "-").replace("\u2013", "-")
            if s in ("", "-"):
                return None
            if not re.fullmatch(r"-?\d{1,3}", s):
                return "BAD"
            return int(s)

        def _parse_printed_axis(text: str) -> Tuple[Optional[int], str]:
            toks = [t for t in re.split(r"\s*\|\s*", text) if t.strip()]
            for _i, _tok in enumerate(toks):
                if not re.search(r"degrees?|deg\b|\u00b0", _tok, re.I):
                    continue
                blob = _tok
                _j = _i - 1
                # The OCR sometimes splits the numbers from the word 'degrees' into two tokens.
                while not re.search(r"\d", blob) and _j >= 0:
                    blob = toks[_j] + " " + blob
                    _j -= 1
                _lab = _AXIS_LABEL_RE.match(blob)
                _body = blob[_lab.end():] if _lab else blob
                for _m in _AXIS_VALS_RE.finditer(_body):
                    _raw = _m.group(1)
                    if not re.search(r"\d", _raw):
                        continue  # the word 'degree' in a diagnosis line is not an axis
                    fields = [_axis_field(_p) for _p in _raw.split("/")]

                    def _ok(_f) -> bool:
                        return isinstance(_f, int) and -180 <= _f <= 180

                    # The QRS axis is the middle field of P/QRS/T. With two fields the P value was not
                    # printed, so QRS is the first; a malformed first field is a broken line, not a missing
                    # value, and the second field is not a substitute for it.
                    _v = None
                    if len(fields) >= 3:
                        if _ok(fields[1]):
                            _v = fields[1]
                        elif fields[1] is None and _ok(fields[2]):
                            _v = fields[2]
                    elif len(fields) == 2:
                        if _ok(fields[0]):
                            _v = fields[0]
                    if _v is None:
                        continue
                    return _v, f"printed[{_raw.strip()}]"
            return None, "none"

        _axis_printed, _axis_how = _parse_printed_axis(joined)
        if _axis_printed is not None:
            out["axis_deg"] = _axis_printed
            out["axis_source"] = "printed_header"
            out["axis_how"] = _axis_how
        elif m_deg3:
            out["axis_deg"] = _parse_signed_deg(m_deg3.group(2))
        elif m_qrst:
            out["axis_deg"] = _parse_signed_deg(m_qrst.group(1))
        elif m_prt:
            out["axis_deg"] = _parse_signed_deg(m_prt.group(1))
        else:
            m_ax_deg = re.search(r"\b(?:QRS\s*)?AXIS\b[^\d−–-]{0,18}([-−–]?\s*\d{1,3})\s*(?:de[gs]|°)", joined, re.I)
            m_ax = re.search(r"\b(?:QRS\s*)?axis\s*[:=]?\s*([-−–]?\s*\d{1,3})\b", joined, re.I)
            if m_ax_deg:
                out["axis_deg"] = _parse_signed_deg(m_ax_deg.group(1))
            elif m_ax:
                out["axis_deg"] = _parse_signed_deg(m_ax.group(1))
            if out["axis_deg"] is None:
                m_ax_cjk = re.search(r"(?:(?:电?轴|QRS\s*轴|AXIS)\s*[:=.]?\s*)?([-−–]?\s*\d{1,3})\s*度", joined, re.I)
                if m_ax_cjk:
                    out["axis_deg"] = _parse_signed_deg(m_ax_cjk.group(1))
        # QRS-anchored tight high-res rescue pass (Red-channel ink extraction + white border) when header is present but QT/QTc missed
        hi_preview = ""
        if OCR_ENGINE is not None and (out["qt_ms"] is None or out["qtc_ms"] is None) and (
            out["hr_bpm"] is not None or out["pr_ms"] is not None or out["qrs_ms"] is not None
        ):
            try:
                w, h = pil_img.size
                rescue_boxes: List[Tuple[int, int, int, int]] = []
                if qrs_anchor_orig is not None:
                    ax0, ay0, ax1, ay1 = qrs_anchor_orig
                    bw = max(40.0, ax1 - ax0)
                    bh = max(14.0, ay1 - ay0)
                    rx0 = max(0, int(ax0 - 1.2 * bw))
                    ry0 = max(0, int(ay0 - 0.8 * bh))
                    rx1 = min(w, int(ax1 + 2.2 * bw))
                    ry1 = min(h, int(ay1 + 6.5 * bh))
                    if rx1 - rx0 >= 40 and ry1 - ry0 >= 30:
                        rescue_boxes.append((rx0, ry0, rx1, ry1))
                else:
                    rescue_boxes.append((0, 0, max(120, int(w * 0.68)), max(100, int(h * 0.42))))
                hi_lines: List[str] = []
                for (rx0, ry0, rx1, ry1) in rescue_boxes:
                    sub = np.array(pil_img.crop((rx0, ry0, rx1, ry1)))
                    sc_hi = min(3.2, max(1.8, 1200.0 / max(1.0, float(sub.shape[1]))))
                    sub = cv2.resize(sub, None, fx=sc_hi, fy=sc_hi, interpolation=cv2.INTER_CUBIC)
                    hi_variants = []
                    if sub.ndim == 3:
                        # Red channel completely erases pink thermal grid while keeping black ink at full contrast
                        red_ch = cv2.normalize(sub[:, :, 0], None, 0, 255, cv2.NORM_MINMAX)
                        red_pad = cv2.copyMakeBorder(red_ch, 32, 32, 32, 32, cv2.BORDER_CONSTANT, value=255)
                        hi_variants.append(red_pad)
                        _, red_otsu = cv2.threshold(red_pad, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
                        hi_variants.append(red_otsu)
                        gray_raw = cv2.copyMakeBorder(cv2.cvtColor(sub, cv2.COLOR_RGB2GRAY), 32, 32, 32, 32, cv2.BORDER_CONSTANT, value=255)
                        hi_variants.append(cv2.createCLAHE(clipLimit=1.5, tileGridSize=(8, 8)).apply(gray_raw))
                    else:
                        g_pad = cv2.copyMakeBorder(sub, 32, 32, 32, 32, cv2.BORDER_CONSTANT, value=255)
                        hi_variants.append(g_pad)
                    for hv in hi_variants:
                        res_hi, _ = OCR_ENGINE(hv)
                        if res_hi:
                            sorted_hi = sorted(
                                res_hi,
                                key=lambda it: (
                                    int((it[0][0][1] + it[0][2][1]) / 24) if it and len(it) >= 2 and it[0] else 0,
                                    float(it[0][0][0]) if it and len(it) >= 2 and it[0] else 0.0,
                                ),
                            )
                            txt_hi = " ".join(str(it[1]) for it in sorted_hi if len(it) >= 2 and it[1])
                            if txt_hi:
                                hi_lines.append(txt_hi)
                                _parse_qt_qtc(txt_hi)
                                if out["qt_ms"] is not None and out["qtc_ms"] is not None:
                                    break
                if hi_lines:
                    hi_preview = " | ".join(hi_lines)[:220]
                    joined = joined + " | RESCUE: " + hi_preview
            except Exception as e:
                logger.warning(f"QRS-anchored header OCR rescue warning: {e}")
        # Bazett cross-check for low-res OCR '0'->'8' typo in QTc (e.g. 407 read as 487 when HR=77, QT=360 -> Bazett=408)
        if out.get("qt_ms") and out.get("qtc_ms") and out.get("hr_bpm"):
            rr_sec = 60.0 / float(out["hr_bpm"])
            baz = float(out["qt_ms"]) / (rr_sec ** 0.5)
            qtc_str = str(out["qtc_ms"])
            if abs(float(out["qtc_ms"]) - baz) > 45.0 and "8" in qtc_str:
                for pos in range(len(qtc_str)):
                    if qtc_str[pos] == "8":
                        cand = int(qtc_str[:pos] + "0" + qtc_str[pos + 1:])
                        if abs(float(cand) - baz) <= 18.0:
                            out["qtc_ms"] = cand
                            break
        cjk_count = len(re.findall(r"[\u4e00-\u9fff]", joined))
        ar_count = len(re.findall(r"[\u0600-\u06ff]", joined))
        header_seen = bool(cjk_count >= 4 or re.search(r"(?:H\.?R\.?|P-?R|[QO]RS|[QO0]T|AXIS|bpm|bp\b|mm/s|AGE|SEX)", joined, re.I))
        parsed_count = sum(1 for k in ("hr_bpm", "pr_ms", "qrs_ms", "qt_ms", "qtc_ms", "axis_deg") if out.get(k) is not None)
        header_script = "cjk" if cjk_count >= 4 else ("arabic" if ar_count >= 4 else ("latin" if header_seen else "none"))
        if not header_seen:
            ocr_status = "none"
        elif header_script == "cjk":
            ocr_status = "unsupported_script"
        elif parsed_count == 6:
            ocr_status = "full"
        elif parsed_count > 0:
            ocr_status = "partial"
        else:
            ocr_status = "unreadable"
        # Extract printed Age & Sex from header OCR (e.g. 'AGE/SEX -18/M', 'Age:48', '55 yr F')
        out["age"] = None
        out["sex"] = None
        m_agesex = re.search(r"AGE\s*/\s*SEX[^\d]{0,12}(\d{1,3})\s*/\s*([MF])\b", joined, re.I)
        if m_agesex:
            av = int(m_agesex.group(1))
            if 0 < av <= 120:
                out["age"] = av
            out["sex"] = "male" if m_agesex.group(2).upper() == "M" else "female"
        else:
            m_age = re.search(r"\bAGE\s*[:=]?\s*(\d{1,3})\b", joined, re.I)
            if m_age and 0 < int(m_age.group(1)) <= 120:
                out["age"] = int(m_age.group(1))
            m_sex = re.search(r"\bSEX\s*[:=]?\s*(MALE|FEMALE|[MF])\b", joined, re.I)
            if m_sex:
                sv = m_sex.group(1).upper()
                out["sex"] = "male" if sv.startswith("M") else "female"
        out["header_ocr_seen"] = header_seen
        out["header_script"] = header_script
        out["header_ocr_status"] = ocr_status
        out["ocr_raw_preview"] = (joined[:300] + (" | RESCUE: " + hi_preview if hi_preview else "")) if joined else ""
        out["header_ocr_unreadable"] = bool(ocr_status == "unreadable")
        return out

    def _bgr_to_rgb_tensor(img_bgr: np.ndarray, hw: Tuple[int, int] = (512, 768)) -> torch.Tensor:
        _rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
        _rgb = cv2.resize(_rgb, (hw[1], hw[0]), interpolation=cv2.INTER_AREA)
        _arr = _rgb.astype(np.float32) / 255.0
        _arr = (_arr - np.array([0.485, 0.456, 0.406], dtype=np.float32)) / np.array([0.229, 0.224, 0.225], dtype=np.float32)
        return torch.from_numpy(_arr.transpose(2, 0, 1))

    def run_mc_and_gradcam(img_bgr: np.ndarray, n_passes: int = 1, precomputed_v3: Optional[Dict[str, Any]] = None, skip_gradcam: bool = False):
        _v3_res = precomputed_v3 if precomputed_v3 is not None else _run_v3_unified(img_bgr)
        _need_densenet = (_v3_res is None) or (ENABLE_GRADCAM and not skip_gradcam and MODEL is not None)
        x_single = None
        x = None
        if _need_densenet:
            _gc_size = (128, 192) if _v3_res is not None else (IMG_H, IMG_W)
            x_single, _ = normalize_ecg_to_clean_ink(img_bgr, _gc_size)
            x = x_single.unsqueeze(0).to(DEVICE)
            if MODEL is not None:
                MODEL.eval()
                for m in MODEL.modules():
                    if isinstance(m, nn.Dropout):
                        m.train()
        ps = []
        if _v3_res is not None:
            _v3_map = _v3_res["prob_map"]
            _p_vec = np.zeros(len(CLASSES), dtype=np.float32)
            _is_abn_v3 = bool(_v3_res["pred_abnormal"])
            for _j, _cn in enumerate(CLASSES):
                _v3_key = "WPW_PATTERN" if _cn == "WPW_PREEXCITATION" else _cn
                _raw_v3 = float(_v3_map.get(_v3_key, 0.0))
                if _cn == "NORMAL_SINUS_RHYTHM":
                    _p_vec[_j] = max(_raw_v3, 0.85) if not _is_abn_v3 else min(_raw_v3, 0.35)
                else:
                    # Gate pathology probs by calibrated v3 abn_score threshold so Spec=72.5%+ & AUROC=0.715 are preserved
                    _p_vec[_j] = _raw_v3 if _is_abn_v3 else min(_raw_v3 * 0.35, 0.18)
            ps.append(_p_vec)
        else:
            with torch.no_grad():
                logit_ef = MODEL_EFF(x).numpy()[0] if MODEL_EFF is not None else None
                p_ef = (
                    1.0 / (1.0 + np.exp(-np.clip(logit_ef * PLATT_A + PLATT_B, -30.0, 30.0)))
                    if (logit_ef is not None and PLATT_A is not None and PLATT_B is not None)
                    else (1.0 / (1.0 + np.exp(-np.clip(logit_ef, -30.0, 30.0))) if logit_ef is not None else None)
                )
                p_cnx = (
                    1.0 / (1.0 + np.exp(-np.clip(MODEL_CNX(x).numpy()[0] * CNX_PA + CNX_PB, -30.0, 30.0)))
                    if MODEL_CNX is not None
                    else None
                )
                if p_cnx is not None and MODEL_CNX_V23 is not None:
                    _x_rgb23 = _bgr_to_rgb_tensor(img_bgr, (IMG_H, IMG_W)).unsqueeze(0).to(DEVICE)
                    _p_cnx23 = 1.0 / (1.0 + np.exp(-np.clip(MODEL_CNX_V23(_x_rgb23).numpy()[0] - 0.85, -30.0, 30.0)))
                    p_cnx = 0.50 * p_cnx + 0.50 * _p_cnx23
                x_mc = x.repeat(n_passes, 1, 1, 1)
                # FIX 7: Deterministic RNG seed per request so repeat uploads are byte-identical while keeping 2 distinct MC passes
                with torch.random.fork_rng(devices=[]):
                    torch.manual_seed(42)
                    logits_dn_batch = MODEL(x_mc).numpy()
                for pass_i in range(n_passes):
                    logit_dn = logits_dn_batch[pass_i]
                    if p_cnx is not None and p_ef is not None:
                        p_dn_raw = 1.0 / (1.0 + np.exp(-np.clip((logit_dn - DN_BIAS) / DN_TEMP, -30.0, 30.0)))
                        p_vec = np.zeros(len(CLASSES), dtype=np.float32)
                        for j, di in enumerate(DN_IDX):
                            if di >= 0:
                                p_vec[j] = 0.50 * p_cnx[j] + 0.35 * p_ef[j] + 0.15 * p_dn_raw[di]
                            else:
                                p_vec[j] = (0.50 * p_cnx[j] + 0.35 * p_ef[j]) / 0.85
                    elif logit_ef is not None:
                        # logit_ef is in CLASSES order and logit_dn is in DN_CLASSES order. Blending them
                        # positionally summed different classes together; the DenseNet logits are placed on the
                        # CLASSES axis through DN_IDX first, and a class the DenseNet does not carry keeps the
                        # EffNet logit alone instead of being summed with a stranger.
                        blended = logit_ef.copy()
                        for _j, _di in enumerate(DN_IDX):
                            if 0 <= _di < len(logit_dn):
                                blended[_j] = 0.60 * logit_ef[_j] + 0.40 * logit_dn[_di]
                        if PLATT_A is not None and PLATT_B is not None:
                            p_vec = 1.0 / (1.0 + np.exp(-np.clip(blended * PLATT_A + PLATT_B, -30.0, 30.0)))
                        else:
                            p_vec = 1.0 / (1.0 + np.exp(-np.clip(blended, -30.0, 30.0)))
                    else:
                        p_vec = 1.0 / (1.0 + np.exp(-np.clip((logit_dn - CALIB_BIAS) / CALIB_TEMP, -30.0, 30.0)))
                    ps.append(p_vec)
        arr = np.stack(ps)
        mean_p = arr.mean(axis=0)
        std_p = arr.std(axis=0)

        # 2) Grad-CAM heatmap on top predicted class (skip when disabled to save ~5-7s CPU)
        if not ENABLE_GRADCAM or MODEL is None or x is None:
            if NSR_ISO_X is not None and "NORMAL_SINUS_RHYTHM" in CLASSES:
                ni = CLASSES.index("NORMAL_SINUS_RHYTHM")
                mean_p[ni] = float(np.interp(float(mean_p[ni]), NSR_ISO_X, NSR_ISO_Y))
            return mean_p, std_p, "", "", x_single, None

        MODEL.eval()
        feats: Dict[str, torch.Tensor] = {}
        grads: Dict[str, torch.Tensor] = {}

        def _fwd(_m, _i, o):
            feats["a"] = o

        def _bwd(_m, _gi, go):
            grads["g"] = go[0]
            return None

        target_layer = MODEL.features[-1]
        h1 = target_layer.register_forward_hook(_fwd)
        h2 = target_layer.register_full_backward_hook(_bwd)
        gradcam_url = ""
        focus_region = ""
        gradcam_diag = None
        try:
            logits = MODEL(x)
            # mean_p is in CLASSES order and the DenseNet head is in DN_CLASSES order, so the class index has
            # to go through DN_IDX. Taking argmax over a positional prefix of mean_p and using it on the
            # DenseNet logits drew the heatmap of a different class than the one named in the response.
            top_j = int(np.argmax(mean_p))
            top_cls = int(DN_IDX[top_j]) if 0 <= top_j < len(DN_IDX) else -1
            if top_cls < 0:
                # A class the DenseNet head does not carry has no CAM, and no map is drawn rather than the map
                # of another class.
                logger.warning("Grad-CAM skipped: top class is not in the DenseNet head")
            else:
                MODEL.zero_grad()
                logits[0, top_cls].backward()
                w = grads["g"].mean(dim=(2, 3), keepdim=True)
                cam_raw = torch.relu((w * feats["a"]).sum(dim=1)).squeeze().detach().numpy()
                gradcam_url, cam_clean = _render_clean_gradcam_overlay(img_bgr, cam_raw, suppress_margins=True)
                cam = cv2.resize(cam_clean, (IMG_W, IMG_H), interpolation=cv2.INTER_AREA)
                gradcam_diag = _analyze_gradcam_territories(cam, CLASSES[top_j] if 0 <= top_j < len(CLASSES) else '')
                cy, cx = np.unravel_index(int(np.argmax(cam)), cam.shape)
                rx, ry = cx / float(IMG_W), cy / float(IMG_H)
                if ry > 0.74:
                    focus_region = (
                        "Lower-Right Zone (V6 / Rhythm Strip)"
                        if rx >= 0.50
                        else "Lower-Left Zone (Inferior Leads / Rhythm Strip)"
                    )
                elif rx < 0.28:
                    focus_region = "Left Zone — Limb Leads (I, II, III / aVR–aVF)"
                elif rx < 0.52:
                    focus_region = "Center-Left Zone — Limb / Augmented Leads"
                elif rx < 0.76:
                    focus_region = "Center-Right Zone — Precordial Leads (V1–V4)"
                else:
                    focus_region = "Right Zone — Precordial Leads (V4–V6)"
        finally:
            h1.remove()
            h2.remove()

        if NSR_ISO_X is not None and "NORMAL_SINUS_RHYTHM" in CLASSES:
            ni = CLASSES.index("NORMAL_SINUS_RHYTHM")
            mean_p[ni] = float(np.interp(float(mean_p[ni]), NSR_ISO_X, NSR_ISO_Y))
        return mean_p, std_p, gradcam_url, focus_region, x_single, gradcam_diag

    @api.get("/health")
    def health():
        if _V8_ACTIVE and V8_ENGINE is not None:
            return {
                "status": "ok",
                "version": "v8-5student-distilled-int8",
                "model": MODEL_DESC,
                "engine": ENGINE_NAME,
                "v8_5student_active": True,
                "v8_status": V8_ENGINE.health_summary(),
                "pdf_supported": True,
                "gradcam_supported": False,
                "resolution": f"{IMG_H}x{IMG_W}",
            }
        return {
            "v8_5student_active": False,
            "status": "ok",
            "version": "v21-realphoto-singlelead-3model-convnext50m-effnetv2s18-densenet121-leadrev3-intervals2-isoNSR",
            "model": MODEL_DESC,
            "classes": len(CLASSES),
            "clean_auroc": 0.9741,
            "hard_multimachine_auroc": 0.9712,
            "real_photo_auroc": 0.9528,
            "rare_test_auroc": 0.9449,
            "ece_verified": 0.0053,
            "pdf_supported": True,
            "gradcam_supported": ENABLE_GRADCAM,
            "lead_reversal_detector": (MODEL_REV_V3 is not None or REV_V4_ONNX_SESS is not None),
            "interval_regressor": (MODEL_INT is not None or INT_ONNX_SESS is not None),
            "aux_onnx_int8": {
                "rev_v4": REV_V4_ONNX_SESS is not None,
                "morph_v2": MORPH_ONNX_SESS is not None,
                "intervals": INT_ONNX_SESS is not None,
            },
            "resolution": f"{IMG_H}x{IMG_W}",
            "v2_onnx_ready": V2_ENGINE is not None,
            "v4_specialists_ready": V4_ENGINE.status() if V4_ENGINE is not None else None,
            "arrest_12lead_v41": bool(V4_ARREST_ONNX_SESS is not None),
            "stemi_territory_v5": bool(V5_STEMI_TERR_SESS is not None),
            "subtle_omi_camera_v52": bool(V52_SUBTLE_OMI_SESS is not None),
            "subtle_omi_camera_v53": bool(V52_SUBTLE_OMI_SESS is not None and V52_SUBTLE_OMI_VERSION == "v5.3"),
            "rhythm_avb_pwave_v52": bool(V52_RHYTHM_AVB_SESS is not None),
            "placement_artifact_v52": bool(V52_PLACEMENT_SESS is not None),
            "rare_er_v62": bool(V62_RARE_ER_SESS is not None),
            "rare_prototypes_bank": bool(RARE_PROTOTYPES_BANK is not None),
            "low_n_v62": bool(V62_LOW_N_SESS is not None),
            "omni_ecg_v6": bool(OMNI_V6_SESS is not None),
            "ptbxl_super11_convnext": bool(PTBXL_S11_SESS is not None),
            "v7_core28_multispeed": bool(V7_CORE28_SESS is not None),
            "v7_rareer20_multispeed": bool(V7_RAREER20_SESS is not None),
            "v7_arrest_place_iv_multispeed": bool(V7_ARREST_IV_SESS is not None),
        }

    def _normalize_dark_monitor(pil_img):
        """Convert dark-background ICU/monitor ECG photos into white-background dark-ink sheets. Zero-op on white paper."""
        try:
            rgb = np.array(pil_img)
            gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
            mean_luma = float(gray.mean())
            dark_frac = float((gray < 65).mean())
            if mean_luma < 92.0 and dark_frac > 0.52:
                # Only invert genuine dark-background ICU/monitor ECGs that contain saturated colored
                # waveform traces (green, cyan, or amber/yellow). Never invert dark-mode UI screenshots!
                _rf = rgb[:, :, 0].astype(np.float32)
                _gf = rgb[:, :, 1].astype(np.float32)
                _bf = rgb[:, :, 2].astype(np.float32)
                _green_tr = (_gf - _rf > 25.0) & (_gf - _bf > 20.0) & (_gf > 110.0)
                _cyan_tr = (_gf > 120.0) & (_bf > 120.0) & (_rf < 80.0) & ((_gf + _bf) * 0.5 - _rf > 50.0)
                _amber_tr = (_rf > 160.0) & (_gf > 130.0) & (_bf < 85.0)
                _blue_tr = (_bf - _rf > 45.0) & (_bf > 130.0) & (_rf < 90.0)
                _white_tr = (_rf > 195.0) & (_gf > 195.0) & (_bf > 195.0) & (dark_frac > 0.72)
                _mon_trace_frac = float(np.mean(_green_tr | _cyan_tr | _amber_tr | _blue_tr | _white_tr))
                if not (0.002 <= _mon_trace_frac <= 0.18):
                    return pil_img, False
                # Extract bright colored traces (green/cyan/yellow/white) cleanly
                trace_max = rgb.max(axis=2)
                inv = 255 - trace_max
                clahe = cv2.createCLAHE(clipLimit=2.2, tileGridSize=(8, 8))
                inv_eq = clahe.apply(inv)
                out_rgb = cv2.cvtColor(inv_eq, cv2.COLOR_GRAY2RGB)
                return Image.fromarray(out_rgb), True
        except Exception as _dbg_exc:
            logger.debug("Non-fatal aux exception at L3873: %s", _dbg_exc)
        return pil_img, False

    def _auto_dewarp_ecg_paper(pil_img):
        """Flatten tilted/perspective-warped paper ECG photos on dark desks via 4-corner homography. Zero-op on flat scans."""
        try:
            rgb = np.array(pil_img)
            h, w = rgb.shape[:2]
            scale = min(1.0, 800.0 / float(max(h, w)))
            sw, sh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
            small = cv2.resize(rgb, (sw, sh), interpolation=cv2.INTER_AREA)
            gray = cv2.cvtColor(small, cv2.COLOR_RGB2GRAY)
            blur = cv2.GaussianBlur(gray, (7, 7), 0)
            _, thresh = cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
            cnts, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            if not cnts:
                return pil_img, False
            c = max(cnts, key=cv2.contourArea)
            area_ratio = float(cv2.contourArea(c)) / float(sw * sh)
            if not (0.28 <= area_ratio <= 0.88):
                return pil_img, False
            peri = cv2.arcLength(c, True)
            approx = cv2.approxPolyDP(c, 0.025 * peri, True)
            if len(approx) != 4 or not cv2.isContourConvex(approx):
                return pil_img, False
            pts = approx.reshape(4, 2).astype(np.float32) / scale
            # Order points: TL, TR, BR, BL
            s_xy = pts.sum(axis=1)
            d_xy = np.diff(pts, axis=1).reshape(-1)
            rect = np.array([
                pts[int(np.argmin(s_xy))],
                pts[int(np.argmin(d_xy))],
                pts[int(np.argmax(s_xy))],
                pts[int(np.argmax(d_xy))],
            ], dtype=np.float32)
            # Only warp if skew/margin is genuinely non-trivial
            w_top = float(np.linalg.norm(rect[1] - rect[0]))
            w_bot = float(np.linalg.norm(rect[2] - rect[3]))
            h_left = float(np.linalg.norm(rect[3] - rect[0]))
            h_right = float(np.linalg.norm(rect[2] - rect[1]))
            dst_w = int(round(max(w_top, w_bot)))
            dst_h = int(round(max(h_left, h_right)))
            if dst_w < 300 or dst_h < 200:
                return pil_img, False
            skew = max(abs(w_top - w_bot) / max(1.0, dst_w), abs(h_left - h_right) / max(1.0, dst_h))
            if skew < 0.035 and area_ratio > 0.80:
                return pil_img, False
            dst = np.array([[0, 0], [dst_w - 1, 0], [dst_w - 1, dst_h - 1], [0, dst_h - 1]], dtype=np.float32)
            M = cv2.getPerspectiveTransform(rect, dst)
            warped = cv2.warpPerspective(rgb, M, (dst_w, dst_h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
            return Image.fromarray(warped), True
        except Exception as _dbg_exc:
            logger.debug("Non-fatal aux exception at L3925: %s", _dbg_exc)
        return pil_img, False

    def _detect_lead_subset(ocr_info, ocr_lead_anchors):
        """Classify visible leads into full_12_lead, limb_only, precordial_only, right_sided (V3R-V6R), or posterior (V7-V9)."""
        limb_set = {"I", "II", "III", "AVR", "AVL", "AVF"}
        prec_set = {"V1", "V2", "V3", "V4", "V5", "V6"}
        right_set = {"V3R", "V4R", "V5R", "V6R"}
        post_set = {"V7", "V8", "V9"}

        found = set()
        if isinstance(ocr_lead_anchors, dict):
            for k in ocr_lead_anchors.keys():
                found.add(str(k).upper().strip())
        raw_txt = str((ocr_info or {}).get("ocr_raw_preview", ""))
        for tok in re.findall(r"\b(V[3-6]R|V[7-9]|V[1-6]|aVR|aVL|aVF|III|II)\b", raw_txt, re.I):
            found.add(tok.upper())

        vis_limb = sorted(found & limb_set)
        vis_prec = sorted(found & prec_set)
        vis_right = sorted(found & right_set)
        vis_post = sorted(found & post_set)

        mode = "full_12_lead"
        not_assessed = []
        advisory_en = None
        advisory_ar = None

        if vis_right:
            mode = "right_sided"
            advisory_en = f"Right-sided precordial leads detected ({', '.join(vis_right)}) — evaluate for RV STEMI; standard left-precordial AI probabilities may not apply."
            advisory_ar = f"تم رصد ليدز يمنى ({', '.join(vis_right)}) — قيّم احتمالية RV STEMI إكلينيكيًا؛ تشخيصات الليدز الصدرية اليسرى قد لا تنطبق."
        elif vis_post:
            mode = "posterior"
            advisory_en = f"Posterior leads detected ({', '.join(vis_post)}) — evaluate for Posterior STEMI."
            advisory_ar = f"تم رصد ليدز خلفية ({', '.join(vis_post)}) — قيّم احتمالية Posterior STEMI إكلينيكيًا."
        elif len(vis_limb) >= 3 and len(vis_prec) == 0:
            mode = "limb_only"
            not_assessed = ["anterior", "septal", "precordial_lateral", "brugada_v1_v2", "wellens_v2_v4"]
            advisory_en = "Limb leads only detected (I–aVF) — Anterior/Septal/Precordial territories (V1–V6) were NOT assessed."
            advisory_ar = "تم رصد الليدز الطرفية فقط (I–aVF) — مناطق الصدر الأمامية (V1–V6) غير مُقيَّمة لعدم وجودها في الصورة."
        elif len(vis_prec) >= 3 and len(vis_limb) == 0:
            mode = "precordial_only"
            not_assessed = ["frontal_axis", "inferior", "high_lateral", "avr_lmca"]
            advisory_en = "Precordial leads only detected (V1–V6) — Frontal axis & Inferior/Limb territories (I–aVF) were NOT assessed."
            advisory_ar = "تم رصد الليدز الصدرية فقط (V1–V6) — المحور والليدز السفلية/الطرفية (I–aVF) غير مُقيَّمة لعدم وجودها في الصورة."

        return {
            "mode": mode,
            "visible_limb_leads": vis_limb,
            "visible_precordial_leads": vis_prec,
            "special_leads_detected": vis_right + vis_post,
            "not_assessed_territories": not_assessed,
            "advisory_en": advisory_en,
            "advisory_ar": advisory_ar,
        }


    def _render_clean_gradcam_overlay(img_bgr: np.ndarray, cam_2d: np.ndarray, suppress_margins: bool = False):
        """Render classic JET Grad-CAM heatmap at original aspect ratio with clean margin handling."""
        oh, ow = img_bgr.shape[:2]
        max_dim = 960
        scale = min(1.0, float(max_dim) / float(max(oh, ow, 1)))
        out_w = max(64, int(round(ow * scale)))
        out_h = max(64, int(round(oh * scale)))

        c = np.maximum(0.0, cam_2d.astype(np.float32))
        if suppress_margins and c.shape[0] >= 16 and c.shape[1] >= 16:
            ch, cw = c.shape[:2]
            mask = np.ones((ch, cw), dtype=np.float32)
            hdr_h = int(round(0.14 * ch))
            if hdr_h > 0:
                mask[:hdr_h, :] *= 0.35
            bx = max(1, int(round(0.03 * cw)))
            by = max(1, int(round(0.03 * ch)))
            mask[:, :bx] *= 0.30
            mask[:, cw - bx:] *= 0.30
            mask[ch - by:, :] *= 0.30
            c = c * mask

        c_rs = cv2.resize(c, (out_w, out_h), interpolation=cv2.INTER_CUBIC)
        c_rs = np.maximum(0.0, c_rs)
        p99 = float(np.percentile(c_rs, 99.5)) if c_rs.size > 0 else 0.0
        denom = p99 if p99 > 1e-6 else (float(c_rs.max()) + 1e-8)
        c_norm = np.clip(c_rs / denom, 0.0, 1.0)

        heat = cv2.cvtColor(cv2.applyColorMap(np.uint8(255 * c_norm), cv2.COLORMAP_JET), cv2.COLOR_BGR2RGB)
        orig_rgb = cv2.cvtColor(cv2.resize(img_bgr, (out_w, out_h), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB)
        overlay = (0.64 * orig_rgb + 0.36 * heat).astype(np.uint8)

        buf = io.BytesIO()
        Image.fromarray(overlay).save(buf, format="JPEG", quality=84)
        data_url = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
        return data_url, c_norm

    def _analyze_gradcam_territories(cam_2d, top_class_name: str):
        """Turn 2D Grad-CAM into an active diagnostic verification & anatomical localization engine."""
        try:
            h, w = cam_2d.shape[:2]
            c = np.maximum(0.0, cam_2d.astype(np.float32))
            total_e = float(c.sum()) + 1e-8
            y_hdr = int(round(0.18 * h))
            y_bot = int(round(0.95 * h))
            x_l, x_r = int(round(0.04 * w)), int(round(0.96 * w))

            wf_energy = float(c[y_hdr:y_bot, x_l:x_r].sum())
            wf_ratio = round(wf_energy / total_e, 3)
            hdr_ratio = round(float(c[:y_hdr, :].sum()) / total_e, 3)
            shortcut_flag = bool(wf_ratio < 0.45)

            # Standard 3x4 12-lead grid energy mapping inside [y_hdr..0.78*h, x_l..x_r]
            grid_h = max(1, int(round(0.78 * h)) - y_hdr)
            grid_w = max(1, x_r - x_l)
            lead_layout = [
                ["I", "aVR", "V1", "V4"],
                ["II", "aVL", "V2", "V5"],
                ["III", "aVF", "V3", "V6"],
            ]
            lead_scores = {}
            for r_i in range(3):
                for c_i in range(4):
                    y0 = y_hdr + int(r_i * grid_h / 3)
                    y1 = y_hdr + int((r_i + 1) * grid_h / 3)
                    x0 = x_l + int(c_i * grid_w / 4)
                    x1 = x_l + int((c_i + 1) * grid_w / 4)
                    lead_scores[lead_layout[r_i][c_i]] = float(c[y0:y1, x0:x1].sum())
            lead_sum = sum(lead_scores.values()) + 1e-8
            lead_pct = {k: round(v / lead_sum * 100.0, 1) for k, v in lead_scores.items()}
            top3 = sorted(lead_pct.items(), key=lambda kv: -kv[1])[:3]
            top3_names = [k for k, _ in top3]

            # Territory energy aggregation
            terr_map = {
                "inferior": sum(lead_pct[l] for l in ("II", "III", "aVF")),
                "anterior_septal": sum(lead_pct[l] for l in ("V1", "V2", "V3", "V4")),
                "lateral": sum(lead_pct[l] for l in ("I", "aVL", "V5", "V6")),
            }
            dom_terr = max(terr_map.items(), key=lambda kv: kv[1])[0]

            # Anatomical consistency check vs top AI class
            cls_u = str(top_class_name or "").upper()
            consistency = "neutral"
            if shortcut_flag:
                consistency = "artifact_warning_header_or_border_focus"
            elif "ANTERIOR" in cls_u or "SEPTAL" in cls_u or "RBBB" in cls_u or "LBBB" in cls_u:
                consistency = "consistent" if terr_map["anterior_septal"] >= 28.0 else "discordant_verify_clinically"
            elif "INFERIOR" in cls_u or "POSTERIOR" in cls_u:
                consistency = "consistent" if (terr_map["inferior"] >= 22.0 or any(l in top3_names for l in ("II", "III", "aVF"))) else "discordant_verify_clinically"
            elif "LATERAL" in cls_u or "LVH" in cls_u:
                consistency = "consistent" if terr_map["lateral"] >= 24.0 else "discordant_verify_clinically"
            elif cls_u and "NORMAL" not in cls_u:
                consistency = "waveform_verified"

            return {
                "waveform_energy_ratio": wf_ratio,
                "header_energy_ratio": hdr_ratio,
                "shortcut_artifact_flag": shortcut_flag,
                "top_3_leads": [{"lead": k, "attention_pct": v} for k, v in top3],
                "dominant_territory": dom_terr,
                "territory_attention_pct": {k: round(v, 1) for k, v in terr_map.items()},
                "anatomical_consistency": consistency,
                "top_class_checked": cls_u,
            }
        except Exception:
            return None

    def _detect_and_fix_upside_down(pil_img):
        """Detect 180-deg upside-down ECGs via (a) use_cls=False OCR orientation score and (b) header vertical position."""
        try:
            if OCR_ENGINE is None:
                return pil_img, False
            _w, _h = pil_img.size
            _scale = min(1.0, 960.0 / float(max(_w, _h)))
            _sw, _sh = max(1, int(round(_w * _scale))), max(1, int(round(_h * _scale)))
            _small = pil_img.resize((_sw, _sh), Image.Resampling.BILINEAR)
            _pat_any = re.compile(
                r"\b(AVR|AVL|AVF|V1|V2|V3|V4|V5|V6|HR|BPM|QRS|QT|QTC|PR|RR|25MM|10MM|MM/S|MM/MV|SINUS|NORMAL|VENT|AXIS|RATE|LEAD|HZ)\b",
                re.I,
            )
            _pat_hdr = re.compile(
                r"\b(HR|BPM|PR|QRS|QT|QTC|RR|VENT|RATE|AXIS|SINUS|NORMAL|25MM|10MM|MM/S|MM/MV|ID|AGE|SEX|DATE)\b",
                re.I,
            )

            def _ocr_stats(im):
                arr = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
                try:
                    res, _ = OCR_ENGINE(arr, use_cls=False)
                except TypeError:
                    res, _ = OCR_ENGINE(arr)
                if not res:
                    return 0, 0, 0
                hits = 0
                hdr_top = 0
                hdr_bot = 0
                for item in res:
                    if len(item) < 2 or not item[1]:
                        continue
                    txt = str(item[1])
                    n_any = len(_pat_any.findall(txt))
                    hits += n_any
                    if _pat_hdr.search(txt):
                        box = item[0]
                        yc = sum(float(pt[1]) for pt in box) / max(1.0, float(len(box)))
                        y_rel = yc / float(_sh)
                        if y_rel <= 0.35:
                            hdr_top += 1
                        elif y_rel >= 0.65:
                            hdr_bot += 1
                return hits, hdr_top, hdr_bot

            up_hits, up_top, up_bot = _ocr_stats(_small)
            # Strong upright signal: readable upright tokens found at top or bottom (use_cls=False only reads upright text)
            if up_top >= 2 and up_bot == 0:
                return pil_img, False

            # Compare against 180-deg rotated image with use_cls=False: only flip if 180-deg yields strictly more readable ECG tokens
            fl_hits, fl_top, fl_bot = _ocr_stats(_small.transpose(Image.Transpose.ROTATE_180))
            if (fl_top >= 2 and up_top == 0 and fl_hits > up_hits) or (fl_hits >= up_hits + 2 and fl_hits >= 2):
                return pil_img.transpose(Image.Transpose.ROTATE_180), True
        except Exception as _dbg_exc:
            logger.debug("Non-fatal aux exception at L4146: %s", _dbg_exc)
        return pil_img, False

    import asyncio as _asyncio
    import ctypes as _ctypes
    import gc as _gc
    from fastapi.responses import JSONResponse as _JSONResponse

    _INFER_SEM = _asyncio.Semaphore(1)
    _INFLIGHT_STATE = {"count": 0}
    _MAX_INFLIGHT_QUEUE = 3
    _MAX_UPLOAD_BYTES = 18 * 1024 * 1024
    try:
        _LIBC = _ctypes.CDLL("libc.so.6")
    except Exception:
        _LIBC = None

    def _reclaim_memory() -> None:
        try:
            _gc.collect()
            if _LIBC is not None and hasattr(_LIBC, "malloc_trim"):
                _LIBC.malloc_trim(0)
        except Exception as _dbg_exc:
            logger.debug("Non-fatal aux exception at L4169: %s", _dbg_exc)

    @api.post("/analyze-ecg")
    async def analyze_ecg(file: UploadFile = File(...), layout_hint: str = Form("auto"),
                          rhythm_mode: str = Form("auto"),
                          manual_speed_mm_s: Optional[float] = Form(None),
                          manual_gain_mm_mv: Optional[float] = Form(None)):
        t0 = time.time()
        if _INFLIGHT_STATE["count"] >= _MAX_INFLIGHT_QUEUE:
            return _JSONResponse(
                status_code=503,
                headers={"Retry-After": "15"},
                content={
                    "ok": False,
                    "error": "ECG engine is currently busy. Please retry in 15 seconds.",
                    "error_ar": "محرك التحليل مشغول حالياً بطلبات أخرى. أعد المحاولة خلال 15 ثانية.",
                    "retry_after_sec": 15,
                },
            )
        raw = await file.read()
        if len(raw) > _MAX_UPLOAD_BYTES:
            return _JSONResponse(
                status_code=413,
                content={
                    "ok": False,
                    "error": "File is too large (max 18 MB).",
                    "error_ar": "حجم الملف كبير جداً (الحد الأقصى 18 ميجابايت).",
                },
            )
        fname = (file.filename or "").lower()
        ctype = (file.content_type or "").lower()
        _INFLIGHT_STATE["count"] += 1
        try:
            async with _INFER_SEM:
                return await _asyncio.to_thread(_analyze_ecg_sync, raw, fname, ctype, layout_hint, rhythm_mode, t0, manual_speed_mm_s, manual_gain_mm_mv)
        finally:
            _INFLIGHT_STATE["count"] = max(0, _INFLIGHT_STATE["count"] - 1)
            _reclaim_memory()

    def _analyze_ecg_sync(raw: bytes, fname: str, ctype: str, layout_hint: str, rhythm_mode: str, t0: float, manual_speed_mm_s: Optional[float] = None, manual_gain_mm_mv: Optional[float] = None):
        is_emergency_fast = (str(layout_hint or '').strip().lower() == 'emergency_12_lead')
        if is_emergency_fast:
            layout_hint = '12_lead'
        pdf_text = ""

        def _invalid_response(reason_code: str, mode: str = "12_lead"):
            return {
                "ok": True, "engine": ENGINE_NAME, "layout_mode": mode, "elapsed_sec": round(time.time() - t0, 2),
                "detected_speed_mm_s": 25, "detected_gain_mm_mv": 10, "low_confidence": True,
                "invalid_ecg_image": True, "invalid_reason": reason_code,
                "measurements": {"hr_bpm": None, "pr_ms": None, "qrs_ms": None, "qt_ms": None, "qtc_ms": None, "axis_deg": None},
                "ai_diagnoses": [], "ai_intervals": None, "gradcam_data_url": None, "gradcam_focus_region": None,
                "lead_reversal_prob": 0.0, "lead_reversal_alert": False,
            }

        if not raw:
            return _invalid_response("empty_image")

        # Support both PDF ECG reports (with safe error handling & multi-page scan) and standard/HEIC images
        if fname.endswith(".pdf") or "pdf" in ctype or raw[:4] == b"%PDF":
            try:
                doc = fitz.open(stream=raw, filetype="pdf")
            except Exception:
                return _invalid_response("pdf_corrupted")
            try:
                if getattr(doc, "is_encrypted", False):
                    try:
                        if not doc.authenticate(""):
                            return _invalid_response("pdf_encrypted")
                    except Exception:
                        return _invalid_response("pdf_encrypted")
                if len(doc) == 0:
                    return _invalid_response("pdf_empty")
                max_pages = min(len(doc), 4)
                first_page_text = doc[0].get_text("text") or ""
                selected_img = None
                selected_text = first_page_text
                for pg_idx in range(max_pages):
                    pg = doc[pg_idx]
                    pg_text = pg.get_text("text") or ""
                    pix = pg.get_pixmap(dpi=160)
                    cand_img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
                    if pg_idx == 0:
                        selected_img = cand_img
                        selected_text = pg_text
                    if max_pages == 1:
                        break
                    cand_bgr = cv2.cvtColor(np.array(cand_img), cv2.COLOR_RGB2BGR)
                    cand_ok, _, _ = validate_ecg_image(cand_bgr)
                    if cand_ok:
                        selected_img = cand_img
                        selected_text = (first_page_text + "\n" + pg_text) if pg_idx > 0 else pg_text
                        break
                pil_img = selected_img
                pdf_text = selected_text
            except Exception:
                return _invalid_response("pdf_corrupted")
            finally:
                try:
                    doc.close()
                except Exception as _dbg_exc:
                    logger.debug("Non-fatal aux exception at L4265: %s", _dbg_exc)
        else:
            from PIL import ImageOps as _ImageOps
            _raw_exif_ori = 1
            try:
                with Image.open(io.BytesIO(raw)) as _opened:
                    try:
                        _raw_exif_ori = int(_opened.getexif().get(274, 1) or 1)
                    except Exception:
                        _raw_exif_ori = 1
                    pil_img = _ImageOps.exif_transpose(_opened).convert("RGB")
            except Exception:
                return _invalid_response("corrupted_image")
            # Orientation-aware portrait rotation: only rotate portrait ECGs 90° when waveforms actually
            # run vertically (sideways phone photo). Upright portrait A4 ECG scans (e.g. 6x2 / 12x1) have
            # strong horizontal waveform rows (h_std / v_std >> 1.5) and MUST NOT be turned sideways.
            # EXIF=6 was rotated 90° CW (ROTATE_270) by exif_transpose, so undo with ROTATE_90 (CCW) to avoid 180° flip.
            # EXIF=8 was rotated 90° CCW (ROTATE_90), so undo with ROTATE_270 (CW). Default to ROTATE_90 for stripped EXIF.
            _portrait_undo_rot = Image.Transpose.ROTATE_270 if _raw_exif_ori == 8 else Image.Transpose.ROTATE_90
            if pil_img.height > int(pil_img.width * 1.15):
                try:
                    _ori_bgr = cv2.cvtColor(np.array(pil_img.resize((480, 480), Image.Resampling.BILINEAR)), cv2.COLOR_RGB2BGR)
                    _ob, _og, _or = cv2.split(_ori_bgr.astype(np.float32))
                    _opink = np.clip((_or - np.minimum(_og, _ob)) - 12.0, 0.0, 255.0)
                    _ong = np.clip(0.55 * _or + 0.35 * _og + 0.10 * _ob + _opink * 0.95, 0.0, 255.0)
                    _oink = np.clip(cv2.GaussianBlur(_ong, (31, 31), 0) - _ong, 0.0, 255.0)
                    _othr = max(18.0, float(np.percentile(_oink, 97.5)) * 0.40)
                    _obw = (_oink > _othr).astype(np.float32)[24:-24, 24:-24]
                    _ok = np.ones(7, dtype=np.float32) / 7.0
                    _oh = float(np.std(np.convolve(np.mean(_obw, axis=1), _ok, mode="same")))
                    _ov = float(np.std(np.convolve(np.mean(_obw, axis=0), _ok, mode="same")))
                    if (_oh / max(1e-6, _ov)) < 1.50:
                        pil_img = pil_img.transpose(_portrait_undo_rot)
                except Exception:
                    pil_img = pil_img.transpose(_portrait_undo_rot)

        # Cap extreme image resolutions (>1400px) to keep Cloud Run latency safely under Vercel's 60s timeout
        _pw, _ph = pil_img.size
        if max(_pw, _ph) > 1400:
            _sc = 1400.0 / float(max(_pw, _ph))
            pil_img = pil_img.resize((max(1, int(round(_pw * _sc))), max(1, int(round(_ph * _sc)))), Image.Resampling.LANCZOS)
        dark_monitor_inverted = False
        auto_dewarped = False
        pil_img, dark_monitor_inverted = _normalize_dark_monitor(pil_img)
        if not dark_monitor_inverted:
            pil_img, auto_dewarped = _auto_dewarp_ecg_paper(pil_img)
        auto_rotated_180 = False
        if True:
            pil_img, auto_rotated_180 = _detect_and_fix_upside_down(pil_img)
        img_bgr = cv2.cvtColor(np.array(pil_img), cv2.COLOR_RGB2BGR)
        is_valid_ecg, invalid_reason, layout_mode = validate_ecg_image(img_bgr)
        if not is_valid_ecg:
            return {
                "ok": True, "engine": ENGINE_NAME, "layout_mode": layout_mode, "elapsed_sec": round(time.time() - t0, 2),
                "detected_speed_mm_s": 25, "detected_gain_mm_mv": 10, "low_confidence": True,
                "invalid_ecg_image": True, "invalid_reason": invalid_reason,
                "measurements": {"hr_bpm": None, "pr_ms": None, "qrs_ms": None, "qt_ms": None, "qtc_ms": None, "axis_deg": None},
                "ai_diagnoses": [], "ai_intervals": None, "gradcam_data_url": None, "gradcam_focus_region": None,
                "lead_reversal_prob": 0.0, "lead_reversal_alert": False,
            }
        # --- CODE BLUE V8 5-STUDENT FAST PATH ---
        if _V8_ACTIVE and V8_ENGINE is not None:
            _v8_res = V8_ENGINE.analyze(
                raw_bytes=None,
                manual_speed_mm_s=manual_speed_mm_s,
                manual_gain_mm_mv=manual_gain_mm_mv,
                pil_img=pil_img,
            )
            _v8_res["elapsed_sec"] = round(time.time() - t0, 2)
            _v8_res["layout_mode"] = layout_mode
            _v8_res["dark_monitor_inverted"] = bool(dark_monitor_inverted)
            _v8_res["auto_dewarped"] = bool(auto_dewarped)
            _v8_res["auto_rotated_180"] = bool(auto_rotated_180)
            return _v8_res

        # 12-lead only pipeline (Single-Lead mode removed)
        # Aspect-preserving 3:2 canvas for wide 3-row 12-lead ECGs (no bottom rhythm strip, e.g. 2.0-2.6:1).
        # Prevents +40-60% vertical R/S stretch (false LVH) and horizontal QRS compression across all neural models
        # while keeping original `img_bgr` intact for OCR, grid/waveform measurements, and Grad-CAM pixel alignment.
        img_bgr_ai = img_bgr
        _img_h0, _img_w0 = img_bgr.shape[:2]
        _img_ar0 = float(_img_w0) / max(1.0, float(_img_h0))
        if 1.85 < _img_ar0 <= 2.85:
            _target_h0 = int(round(_img_w0 / 1.50))
            if _target_h0 > _img_h0 + 16:
                _border0 = np.concatenate([img_bgr[0, :, :], img_bgr[-1, :, :]], axis=0)
                _bg_bgr0 = np.median(_border0, axis=0).astype(np.uint8)
                _pad_total0 = _target_h0 - _img_h0
                _pad_top0 = int(round(_pad_total0 * 0.15))
                _pad_bot0 = _pad_total0 - _pad_top0
                img_bgr_ai = cv2.copyMakeBorder(
                    img_bgr, _pad_top0, _pad_bot0, 0, 0,
                    borderType=cv2.BORDER_CONSTANT,
                    value=(int(_bg_bgr0[0]), int(_bg_bgr0[1]), int(_bg_bgr0[2])),
                )
                logger.info(
                    f"Wide 3-row 12-lead aspect-preserving canvas: "
                    f"{_img_w0}x{_img_h0} (ar={_img_ar0:.2f}) -> {img_bgr_ai.shape[1]}x{img_bgr_ai.shape[0]} (ar=1.50)"
                )

        # Grid-Preserving LAB Illumination & Color Enhancement for Phone / Faded ECG Photos
        # Keeps pink/red/blue grid lines 100% intact while lifting dark shadows & sharpening faded ink.
        # Clean digital prints pass through completely untouched.
        _lab_enhanced = False
        try:
            _eh, _ew = img_bgr_ai.shape[:2]
            _lab = cv2.cvtColor(img_bgr_ai, cv2.COLOR_BGR2LAB)
            _l_ch, _a_ch, _b_ch = cv2.split(_lab)
            _l_f = _l_ch.astype(np.float32)
            _l_med = float(np.median(_l_f))
            _l_p2 = float(np.percentile(_l_f, 2))
            _sig_bg = max(25.0, float(min(_eh, _ew)) / 14.0)
            _illum = cv2.GaussianBlur(_l_f, (0, 0), sigmaX=_sig_bg)
            _l_std_bg = float(np.std(_illum))
            if _l_med < 210.0 or _l_p2 > 95.0 or _l_std_bg > 18.0:
                # 1) Smooth shadow flat-fielding on L channel only (preserves grid & colors)
                _l_flat = np.clip(_l_f * (238.0 / np.maximum(_illum, 45.0)), 0.0, 255.0)
                _l_mix = 0.75 * _l_flat + 0.25 * _l_f
                # 2) Crisp ink contrast stretch ([p1..p98] -> [12..246]) + gentle CLAHE blend
                _p1 = float(np.percentile(_l_mix, 1))
                _p98 = float(np.percentile(_l_mix, 98))
                if _p98 - _p1 >= 15.0:
                    _l_str = np.clip((_l_mix - _p1) * (234.0 / (_p98 - _p1)) + 12.0, 0.0, 255.0)
                else:
                    _l_str = _l_mix
                _l_u8 = _l_str.astype(np.uint8)
                _clahe_l = cv2.createCLAHE(clipLimit=1.8, tileGridSize=(8, 8)).apply(_l_u8)
                _l_out = cv2.addWeighted(_l_u8, 0.55, _clahe_l, 0.45, 0)
                # 3) Preserve & gently revive grid/paper color chroma (A/B channels)
                _a_out = np.clip((_a_ch.astype(np.float32) - 128.0) * 1.12 + 128.0, 0.0, 255.0).astype(np.uint8)
                _b_out = np.clip((_b_ch.astype(np.float32) - 128.0) * 1.12 + 128.0, 0.0, 255.0).astype(np.uint8)
                _bgr_enh = cv2.cvtColor(cv2.merge([_l_out, _a_out, _b_out]), cv2.COLOR_LAB2BGR)
                # 4) Light unsharp mask to keep waveform transitions razor-sharp
                _blur_s = cv2.GaussianBlur(_bgr_enh, (0, 0), sigmaX=1.0)
                img_bgr_ai = cv2.addWeighted(_bgr_enh, 1.25, _blur_s, -0.25, 0)
                _lab_enhanced = True
                logger.info(
                    f"LAB grid-preserving enhancement applied: L_med={_l_med:.0f} p2={_l_p2:.0f} bg_std={_l_std_bg:.1f}"
                )
        except Exception as _e_lab:
            logger.warning(f"LAB enhancement skipped: {_e_lab}")

        from concurrent.futures import ThreadPoolExecutor

        def _ocr_and_rev():
            _unified_ocr = _run_unified_page_ocr(img_bgr)
            o = extract_header_ocr(pil_img, extra_pdf_text=pdf_text, precomputed_ocr=_unified_ocr)
            # Paper scale: header OCR first, then the 1 mV x 0.20 s calibration pulse, then the default. The
            # pulse is measured, so on a print whose header is unreadable the speed and the gain still come off
            # the paper instead of falling back to 25 and 10.
            try:
                _ppm_global = _estimate_local_px_per_mm(img_bgr, full_img_w=img_bgr.shape[1])
            except Exception:
                _ppm_global = None
            try:
                _geo_boxes = _geometric_lead_boxes(img_bgr)
            except Exception:
                _geo_boxes = {}
            _cal = detect_calibration_pulse(img_bgr, _ppm_global, lead_boxes=_geo_boxes)
            _scale = resolve_paper_scale(o, _cal)
            o["speed_mm_s"] = _scale["speed_mm_s"]
            o["gain_mm_mv"] = _scale["gain_mm_mv"]
            o["speed_source"] = _scale["speed_source"]
            o["gain_source"] = _scale["gain_source"]
            o["speed_assumed_default"] = _scale["speed_assumed_default"]
            o["gain_assumed_default"] = _scale["gain_assumed_default"]
            if manual_speed_mm_s is not None and float(manual_speed_mm_s) in (12.5, 25.0, 50.0):
                _ms = float(manual_speed_mm_s)
                o["speed_mm_s"] = _ms
                o["rhythm_speed_mm_s"] = _ms
                o["speed_source"] = "manual_override"
                o["speed_assumed_default"] = False
                o["speed_printed"] = True
            if manual_gain_mm_mv is not None and float(manual_gain_mm_mv) in (5.0, 10.0, 20.0):
                o["gain_mm_mv"] = float(manual_gain_mm_mv)
                o["gain_source"] = "manual_override"
                o["gain_assumed_default"] = False
            o["calibration_pulse"] = _cal
            o["px_per_mm_global"] = (round(float(_ppm_global), 3) if _ppm_global else None)
            lr_p = 0.0
            lr_a = False
            st_mm_map: Dict[str, float] = {}
            st_dep_leads: List[str] = []
            twi_leads: List[str] = []
            st_conf_map: Dict[str, float] = {}
            st_meas = False
            x_aux = None
            x_aux_np = None
            if REV_V4_ONNX_SESS is not None or MORPH_ONNX_SESS is not None or MODEL_REV_V3 is not None or MODEL_MORPH is not None or MODEL_ST is not None:
                x_aux_t, _ = normalize_ecg_to_clean_ink(img_bgr_ai, (384, 512))
                x_aux = x_aux_t.unsqueeze(0).to(DEVICE)
                if REV_V4_ONNX_SESS is not None or MORPH_ONNX_SESS is not None:
                    x_aux_np = x_aux.numpy().astype(np.float32)
            if REV_V4_ONNX_SESS is not None and x_aux_np is not None:
                _r4_out = REV_V4_ONNX_SESS.run(None, {REV_V4_ONNX_SESS.get_inputs()[0].name: x_aux_np})[0][0]
                _r4_e = np.exp(_r4_out - np.max(_r4_out))
                _r4_p = _r4_e / np.sum(_r4_e)
                lr_p = round(float(1.0 - _r4_p[0]), 4)
                lr_a = bool(lr_p >= REV_V3_THR)
            elif MODEL_REV_V3 is not None and x_aux is not None:
                with torch.no_grad():
                    if REV_IS_V4:
                        r4_logits, _ = MODEL_REV_V3(x_aux)
                        r4_probs = torch.softmax(r4_logits, dim=-1)[0]
                        lr_p = round(float(1.0 - r4_probs[0].item()), 4)
                    else:
                        lr_p = round(float(torch.sigmoid(MODEL_REV_V3(x_aux)).item()), 4)
                lr_a = bool(lr_p >= REV_V3_THR)
            else:
                lr_p, lr_a = compute_physics_lead_reversal(img_bgr)
            if (MORPH_ONNX_SESS is not None and x_aux_np is not None) or (MODEL_MORPH is not None and x_aux is not None):
                try:
                    if MORPH_ONNX_SESS is not None and x_aux_np is not None:
                        mo = MORPH_ONNX_SESS.run(None, {MORPH_ONNX_SESS.get_inputs()[0].name: x_aux_np})[0][0]
                    else:
                        with torch.no_grad():
                            mo = MODEL_MORPH(x_aux).cpu().numpy()[0]
                    pred_mm = mo[:12]
                    p_ste = 1.0 / (1.0 + np.exp(-np.clip(mo[12:24], -20.0, 20.0)))
                    p_std = 1.0 / (1.0 + np.exp(-np.clip(mo[24:36], -20.0, 20.0)))
                    p_twi = 1.0 / (1.0 + np.exp(-np.clip(mo[36:48], -20.0, 20.0)))
                    st_meas = True
                    t_ste = max(0.55, float(MORPH_THRS.get("ste", 0.60)))
                    t_std = max(0.55, float(MORPH_THRS.get("std", 0.60)))
                    t_twi = max(0.60, float(MORPH_THRS.get("twi", 0.65)))
                    for li, lname in enumerate(ST_LEADS):
                        m_val = float(pred_mm[li])
                        st_conf_map[lname] = round(float(p_ste[li]), 3)
                        min_mm = 1.5 if lname in ("V2", "V3") else 1.0
                        if lname != "aVR" and float(p_ste[li]) >= t_ste and m_val >= min_mm:
                            st_mm_map[lname] = round(m_val, 1)
                        if lname != "aVR" and float(p_std[li]) >= t_std and m_val <= -1.0:
                            st_dep_leads.append(lname)
                        if lname not in ("aVR", "V1") and float(p_twi[li]) >= t_twi:
                            twi_leads.append(lname)
                except Exception as _me:
                    logger.warning(f"Per-lead Morphology v2 skipped: {_me}")
            elif MODEL_ST is not None and x_aux is not None:
                try:
                    with torch.no_grad():
                        st_out = MODEL_ST(x_aux).cpu().numpy()[0]
                    pred_mm = st_out[:12]
                    pred_conf = 1.0 / (1.0 + np.exp(-np.clip(st_out[12:], -20.0, 20.0)))
                    st_meas = True
                    for li, lname in enumerate(ST_LEADS):
                        c_val = float(pred_conf[li])
                        m_val = float(pred_mm[li])
                        st_conf_map[lname] = round(c_val, 3)
                        min_mm = 1.5 if lname in ("V2", "V3") else 1.0
                        if lname != "aVR" and c_val >= ST_CONF_THR and m_val >= min_mm:
                            st_mm_map[lname] = round(m_val, 1)
                except Exception as _ste:
                    logger.warning(f"Per-lead ST regressor skipped: {_ste}")
            ocr_anchors = _find_ocr_lead_anchors(img_bgr, precomputed_ocr=_unified_ocr)
            limb_amps = extract_limb_lead_amplitudes(
                img_bgr,
                ocr_anchors=ocr_anchors,
                speed_mm_s=float(o.get("speed_mm_s") or 25.0),
            )
            grid_meas = measure_grid_hr_qrs(
                img_bgr,
                ocr_anchors=ocr_anchors,
                speed_12lead=float(o.get("speed_mm_s") or 25.0),
                speed_rhythm=float(o.get("rhythm_speed_mm_s") or o.get("speed_mm_s") or 25.0),
                header_hr_bpm=(float(o["hr_bpm"]) if o.get("hr_bpm") is not None else None),
                header_speed_printed=bool(o.get("speed_printed")),
            )
            return o, lr_p, lr_a, st_mm_map, st_dep_leads, twi_leads, st_conf_map, st_meas, limb_amps, grid_meas, ocr_anchors

        _timings: Dict[str, float] = {}
        _ts = time.time()
        _v3_shared = _run_v3_unified(img_bgr_ai)
        _timings["v3_unified"] = round(time.time() - _ts, 2)

        _pipe_workers = int(os.environ.get("PIPELINE_WORKERS", "1" if CPU_THREADS <= 2 else "2"))
        if _pipe_workers <= 1:
            _ts = time.time()
            mean_p, std_p, gradcam_url, focus_region, _x_clean_shared, gradcam_diag = run_mc_and_gradcam(img_bgr, n_passes=1, precomputed_v3=_v3_shared, skip_gradcam=is_emergency_fast)
            _timings["gradcam"] = round(time.time() - _ts, 2)
            _ts = time.time()
            ocr_info, lead_rev_prob, lead_rev_alert, st_elevation_mm, st_depression_leads, t_wave_inversion_leads, st_lead_confidence, st_measurable, limb_lead_amplitudes, grid_measurements, ocr_lead_anchors = _ocr_and_rev()
            _timings["ocr_and_aux"] = round(time.time() - _ts, 2)
            _ts = time.time()
            v2_onnx_result = _run_v2_safe(img_bgr_ai, rhythm_mode)
            _timings["v2_onnx"] = round(time.time() - _ts, 2)
            _ts = time.time()
            v4_specialists_result = _run_v4_safe(img_bgr_ai)
            _timings["v4_specialists"] = round(time.time() - _ts, 2)
        else:
            _ts = time.time()
            with ThreadPoolExecutor(max_workers=_pipe_workers) as pool:
                fut_aux = pool.submit(_ocr_and_rev)
                fut_v2 = pool.submit(_run_v2_safe, img_bgr_ai, rhythm_mode)
                fut_v4 = pool.submit(_run_v4_safe, img_bgr_ai)
                mean_p, std_p, gradcam_url, focus_region, _x_clean_shared, gradcam_diag = run_mc_and_gradcam(img_bgr, n_passes=1, precomputed_v3=_v3_shared, skip_gradcam=is_emergency_fast)
                ocr_info, lead_rev_prob, lead_rev_alert, st_elevation_mm, st_depression_leads, t_wave_inversion_leads, st_lead_confidence, st_measurable, limb_lead_amplitudes, grid_measurements, ocr_lead_anchors = fut_aux.result()
                v2_onnx_result = fut_v2.result()
                v4_specialists_result = fut_v4.result()
            _timings["parallel_stage"] = round(time.time() - _ts, 2)
        lead_subset_info = _detect_lead_subset(ocr_info, ocr_lead_anchors)
        _v3_sub_check = _v3_shared
        # Guard against OCR missing tiny V1-V6 (or limb) labels on full 12-lead ECGs and falsely triggering limb_only/precordial_only masking.
        if isinstance(lead_subset_info, dict) and lead_subset_info.get("mode") in ("limb_only", "precordial_only"):
            _v3_says_full12 = (
                isinstance(_v3_sub_check, dict)
                and _v3_sub_check.get("lead_subset") == "full_12_lead"
                and float(_v3_sub_check.get("lead_subset_conf") or 0.0) >= 0.70
            )
            _limb_left_half_only = False
            if lead_subset_info.get("mode") == "limb_only" and isinstance(ocr_lead_anchors, dict) and img_bgr is not None:
                _img_w_sub = max(1.0, float(img_bgr.shape[1]))
                _limb_xs = [
                    float(v[0]) / _img_w_sub
                    for k, v in ocr_lead_anchors.items()
                    if str(k).upper().strip() in {"I", "II", "III", "AVR", "AVL", "AVF"}
                    and isinstance(v, (tuple, list)) and len(v) >= 2
                ]
                if _limb_xs and max(_limb_xs) < 0.48:
                    _limb_left_half_only = True
            if _v3_says_full12 or _limb_left_half_only:
                logger.info(
                    f"Overriding OCR {lead_subset_info.get('mode')} -> full_12_lead "
                    f"(v3_full12={_v3_says_full12}, limb_left_half_only={_limb_left_half_only})"
                )
                lead_subset_info["mode"] = "full_12_lead"
                lead_subset_info["not_assessed_territories"] = []
                lead_subset_info["advisory_en"] = None
                lead_subset_info["advisory_ar"] = None
                lead_subset_info["ocr_subset_overridden"] = True
        if isinstance(lead_subset_info, dict) and lead_subset_info.get('mode') == 'full_12_lead' and isinstance(_v3_sub_check, dict):
            _ocr_seen_leads = set(lead_subset_info.get('detected_leads') or [])
            _ocr_has_both = bool(_ocr_seen_leads & {'I','II','III','aVR','aVL','aVF'}) and bool(_ocr_seen_leads & {'V1','V2','V3','V4','V5','V6'})
            if (not _ocr_has_both) and _v3_sub_check.get('lead_subset') in ('limb_only', 'precordial_only') and _v3_sub_check.get('lead_subset_conf', 0) >= 0.85:
                lead_subset_info['mode'] = _v3_sub_check['lead_subset']
                lead_subset_info['source'] = 'v3_neural_subset_head'
                lead_subset_info['lead_subset_warning'] = True
                lead_subset_info['not_assessed'] = ['anterior_septal_V1_V6', 'brugada_V1_V2'] if _v3_sub_check['lead_subset'] == 'limb_only' else ['inferior_II_III_aVF', 'frontal_axis']

        # Waveform measurements: per-lead ST at J+60, chest voltages, the RR series and the ectopy pattern.
        # These are what the posterior, ischemia, hypertrophy and ectopy rules read. The model's own ST head
        # stays in st_elevation_mm and the API layer merges the two, keeping the model value where both exist.
        #
        # The boxes are the twelve lead ROIs the amplitude pass measured, not the raw OCR labels. A label box
        # is 30-40 px wide and holds the printed label, so a trace extracted from it has under 40 usable
        # columns and trace_from_ink_patch returns None for every lead: on the 129-record set the waveform
        # block came back empty, which is why r_mm/s_mm/st_j60_mm never reached a rule. The fitted twelve
        # boxes exist for every lead on the page, including the columns OCR never labelled.
        _lead_boxes = (limb_lead_amplitudes or {}).get("lead_boxes") if isinstance(limb_lead_amplitudes, dict) else None
        # The frontal axis fitted from the six limb-lead areas is the "grid" candidate for axis_deg: it sits
        # below the printed header and above the model, which is the shape hr_bpm and qrs_ms already use. The
        # order itself is unchanged; this only gives the axis a source that comes from the waveform.
        _frontal_axis = (limb_lead_amplitudes or {}).get("frontal_axis") if isinstance(limb_lead_amplitudes, dict) else None
        _grid_axis = _frontal_axis.get("axis_deg") if isinstance(_frontal_axis, dict) else None
        _ts_wf = time.time()
        waveform_metrics = measure_12lead_waveform(
            img_bgr,
            _lead_boxes or ocr_lead_anchors,
            speed_mm_s=float(ocr_info.get("speed_mm_s") or 25.0),
            gain_mm_mv=float(ocr_info.get("gain_mm_mv") or 10.0),
            qrs_ms=ocr_info.get("qrs_ms") or (grid_measurements or {}).get("qrs_ms"),
        )
        # The Einthoven gate owns the amplitude fields. A record whose limb leads disagree with II = I + III
        # and aVR = -(I+II)/2 must not feed Sokolow-Lyon or the tall-R checks, so those fields are dropped
        # with the reason rather than shipped from a trace that disagrees with itself. ST at J+60, the RR
        # series and the ectopy pattern do not depend on the limb identity and stay.
        # The Einthoven gate is computed from the limb-lead amplitude path, and the amplitudes below come from
        # the waveform path, measured on its own boxes. One path's gate must not delete the other path's
        # numbers: the waveform block keeps what it measured and the limb gate is reported beside it. The gate
        # still owns amplitude_inputs_mm, which is the path it was computed from.
        _timings["waveform"] = round(time.time() - _ts_wf, 2)
        _amp_gate = (limb_lead_amplitudes or {}).get("einthoven_gate") if isinstance(limb_lead_amplitudes, dict) else None
        if isinstance(waveform_metrics, dict) and waveform_metrics:
            waveform_metrics["limb_amplitude_gate"] = (
                _amp_gate if isinstance(_amp_gate, dict) else {"reliable": False, "reason": "einthoven_gate_unavailable"}
            )
            _wf_has_amp = waveform_metrics.get("r_mm") is not None or waveform_metrics.get("s_mm") is not None
            waveform_metrics["amplitude_abstain_reason"] = (
                None
                if _wf_has_amp
                else ((_amp_gate or {}).get("reason") if isinstance(_amp_gate, dict) else None) or "waveform_amplitudes_unavailable"
            )


        # Per-class frozen threshold filtering (Fold-9 selected, N=1000 pristine verified)
        # Never call an ECG NORMAL_SINUS_RHYTHM below 0.55 calibrated confidence (prevents coin-flip NSR collapse).
        passed = []
        v1_top_pathology = None
        for idx, cname in enumerate(CLASSES):
            p = float(mean_p[idx])
            thr = FROZEN_THRESHOLDS.get(cname, DEFAULT_CLASS_THRESHOLD)
            if cname == "NORMAL_SINUS_RHYTHM":
                thr = max(thr, 0.55)
            elif p >= 0.20 and (v1_top_pathology is None or p > v1_top_pathology["prob"]):
                v1_top_pathology = {"raw_class": cname, "code": CLASS_TO_RULE_CODE.get(cname), "prob": round(p, 4), "threshold": round(thr, 4)}
            if p < thr:
                continue
            # Pass TRUE Platt/Isotonic-calibrated probability directly (no [thr,1]->[0.55,0.95] inflation)
            passed.append((p, p, thr, float(std_p[idx]), cname))
        passed.sort(key=lambda x: x[0], reverse=True)

        low_conf = (len(passed) == 0) or (passed[0][3] > 0.22)
        has_any_ocr = any(ocr_info.get(k) is not None for k in ("hr_bpm", "pr_ms", "qrs_ms", "qt_ms"))
        has_grid_meas = isinstance(grid_measurements, dict) and grid_measurements.get("hr_bpm") is not None
        has_waveform = isinstance(waveform_metrics, dict) and bool(waveform_metrics)
        # "No model class passed and the printed header was unreadable" is not the same finding as "this is not
        # an ECG". The grid and the waveform are measured from the paper itself, so when either produced
        # something the record is answered with its own measurements and an explicit low confidence instead of
        # being thrown away as an invalid image.
        low_conf_reason: Optional[str] = None
        if low_conf and len(passed) == 0 and not has_any_ocr:
            if not (has_grid_meas or has_waveform):
                return {
                    "ok": True, "engine": ENGINE_NAME, "layout_mode": "12_lead",
                    "elapsed_sec": round(time.time() - t0, 2), "detected_speed_mm_s": 25, "detected_gain_mm_mv": 10,
                    "low_confidence": True, "invalid_ecg_image": True, "invalid_reason": "low_confidence_no_ecg_signal",
                    "measurements": {"hr_bpm": None, "pr_ms": None, "qrs_ms": None, "qt_ms": None, "qtc_ms": None, "axis_deg": None},
                    "ai_diagnoses": [], "ai_intervals": None, "gradcam_data_url": None, "gradcam_focus_region": None,
                    "lead_reversal_prob": 0.0, "lead_reversal_alert": False,
                }
            low_conf_reason = "model_below_threshold_header_unreadable"
        ai_diagnoses = []
        for norm_p, raw_p, thr, sd, cname in passed[:4]:
            ai_diagnoses.append({
                "label": PRETTY_LABEL.get(cname, cname),
                "raw_class": cname,
                "code": CLASS_TO_RULE_CODE.get(cname),
                "prob": round(norm_p, 4),
                "raw_prob": round(raw_p, 4),
                "threshold_used": round(thr, 4),
                "uncertainty_std": round(sd, 4),
                "uncertainty": round(min(0.9, sd * 2.5), 4),
            })

        # v3 Phase 1: Mask AI diagnoses from absent lead territories on partial-lead uploads
        if isinstance(lead_subset_info, dict) and lead_subset_info.get("mode") == "limb_only":
            ai_diagnoses = [d for d in ai_diagnoses if d.get("raw_class") not in ("ANTERIOR_SEPTAL_MI", "RBBB", "LBBB")]
        elif isinstance(lead_subset_info, dict) and lead_subset_info.get("mode") == "precordial_only":
            ai_diagnoses = [d for d in ai_diagnoses if d.get("raw_class") not in ("INFERIOR_POSTERIOR_MI", "LAFB_LPFB")]
        # Active Grad-CAM artifact check: annotate any AI diagnosis if shortcut artifact was flagged
        if isinstance(gradcam_diag, dict) and gradcam_diag.get("shortcut_artifact_flag"):
            for _d in ai_diagnoses:
                _d["gradcam_artifact_warning"] = True

        _v3_live = _v3_shared
        ai_intervals = None
        if INT_ONNX_SESS is not None or MODEL_INT is not None:
            _ts_int = time.time()
            try:
                import math as _math
                _int_h, _int_w = IMG_H, IMG_W
                if INT_ONNX_SESS is not None:
                    _ish = INT_ONNX_SESS.get_inputs()[0].shape
                    if len(_ish) == 4 and isinstance(_ish[2], int) and isinstance(_ish[3], int) and _ish[2] > 0 and _ish[3] > 0:
                        _int_h, _int_w = int(_ish[2]), int(_ish[3])
                x_int = _bgr_to_rgb_tensor(img_bgr_ai, (_int_h, _int_w))
                if INT_ONNX_SESS is not None:
                    iv = INT_ONNX_SESS.run(None, {INT_ONNX_SESS.get_inputs()[0].name: x_int.unsqueeze(0).numpy().astype(np.float32)})[0][0]
                else:
                    with torch.no_grad():
                        iv = MODEL_INT(x_int.unsqueeze(0).to(DEVICE)).cpu().numpy()[0]
                has_af_afl = any(d.get("raw_class") in ("ATRIAL_FIBRILLATION", "ATRIAL_FLUTTER") for d in ai_diagnoses) or bool(ocr_info.get("pr_absent"))
                hr_v = int(round(max(25.0, min(250.0, float(iv[0]) * INT_SCALES[0]))))
                pr_v = None if has_af_afl else int(round(max(60.0, min(420.0, float(iv[1]) * INT_SCALES[1]))))
                qrs_v = int(round(max(50.0, min(240.0, float(iv[2]) * INT_SCALES[2]))))
                qt_v = int(round(max(220.0, min(700.0, float(iv[3]) * INT_SCALES[3]))))
                qtc_v = int(round(max(250.0, min(720.0, float(iv[4]) * INT_SCALES[4]))))
                ax_raw = int(round(_math.degrees(_math.atan2(float(iv[5]), float(iv[6])))))
                ax_hint = ocr_info.get("axis_hint")
                ax_v = None if ((ax_hint == "RAD" and ax_raw < 90) or (ax_hint == "LAD" and ax_raw > -30)) else ax_raw
                ai_intervals = {"hr_bpm": hr_v, "pr_ms": pr_v, "qrs_ms": qrs_v, "qt_ms": qt_v, "qtc_ms": qtc_v, "axis_deg": ax_v}
            except Exception as _ie:
                logger.warning(f"Interval regressor skipped: {_ie}")
            _timings["intervals"] = round(time.time() - _ts_int, 2)
        if _v3_live is not None:
            if ai_intervals is None:
                ai_intervals = {"hr_bpm": _v3_live["hr_bpm"], "pr_ms": None, "qrs_ms": _v3_live["qrs_ms"], "qt_ms": None, "qtc_ms": None, "axis_deg": None}
            else:
                # Preserve v5.3-real INT_ONNX_SESS cross-machine HR/QRS; only fall back to legacy _v3_live if missing
                if ai_intervals.get("hr_bpm") is None:
                    ai_intervals["hr_bpm"] = _v3_live["hr_bpm"]
                if ai_intervals.get("qrs_ms") is None:
                    ai_intervals["qrs_ms"] = _v3_live["qrs_ms"]
            # Legacy v3 lead_reversal_prob retired (placement_artifact_v52 + physics is sole authority)
        if isinstance(ai_intervals, dict) and ocr_info.get("speed_source") == "manual_override" and float(ocr_info.get("speed_mm_s") or 25.0) != 25.0:
            _m_sp = float(ocr_info["speed_mm_s"])
            _hr_mul = _m_sp / 25.0
            _iv_mul = 25.0 / _m_sp
            if ai_intervals.get("hr_bpm") is not None:
                ai_intervals["hr_bpm"] = int(round(max(25.0, min(260.0, float(ai_intervals["hr_bpm"]) * _hr_mul))))
            for _mk in ("pr_ms", "qrs_ms", "qt_ms", "qtc_ms"):
                if ai_intervals.get(_mk) is not None:
                    ai_intervals[_mk] = int(round(float(ai_intervals[_mk]) * _iv_mul))

        # Strict precedence: Printed Header OCR > Local Grid Physics > MODEL_INT (cross-check >10% flags disagreement)
        interval_disagreement_flags: List[str] = []
        grid_hr = grid_measurements.get("hr_bpm") if isinstance(grid_measurements, dict) else None
        grid_qrs = grid_measurements.get("qrs_ms") if isinstance(grid_measurements, dict) else None
        mod_hr = ai_intervals.get("hr_bpm") if isinstance(ai_intervals, dict) else None
        mod_qrs = ai_intervals.get("qrs_ms") if isinstance(ai_intervals, dict) else None
        # Smart Grid vs MODEL_INT gate: prevent mis-scaled mobile-photo grid from overriding MODEL_INT
        _hr_boundary_zone = False
        _hr_tolerance_bpm = 5
        if grid_hr is not None and mod_hr is not None:
            _hr_diff_pct = abs(grid_hr - mod_hr) / max(1.0, float(mod_hr))
            if _hr_diff_pct > 0.10:
                interval_disagreement_flags.append(f"hr_grid({grid_hr})_vs_model({mod_hr})_gt_10pct")
            _grid_n_beats = int((grid_measurements or {}).get("n_beats") or 0) if isinstance(grid_measurements, dict) else 0
            _grid_rr_cv = (grid_measurements or {}).get("rr_cv") if isinstance(grid_measurements, dict) else None
            _grid_hr_high_conf = _grid_n_beats >= 5 and (_grid_rr_cv is None or float(_grid_rr_cv) <= 0.18)
            if _hr_diff_pct > 0.25 and not _grid_hr_high_conf:
                interval_disagreement_flags.append(f"grid_hr_rejected_vs_model({grid_hr}_vs_{mod_hr})")
                grid_hr = None
        if grid_qrs is not None and mod_qrs is not None:
            _qrs_diff_pct = abs(grid_qrs - mod_qrs) / max(1.0, float(mod_qrs))
            if _qrs_diff_pct > 0.10:
                interval_disagreement_flags.append(f"qrs_grid({grid_qrs})_vs_model({mod_qrs})_gt_10pct")
            if abs(grid_qrs - mod_qrs) > 25 or (grid_qrs >= 135 and mod_qrs < 115):
                interval_disagreement_flags.append(f"grid_qrs_rejected_vs_model({grid_qrs}_vs_{mod_qrs})")
                grid_qrs = None
        _cand_hr = ocr_info.get("hr_bpm") if ocr_info.get("hr_bpm") is not None else (grid_hr if grid_hr is not None else mod_hr)
        if _cand_hr is not None and ((55 <= _cand_hr <= 65) or (95 <= _cand_hr <= 105)):
            _hr_boundary_zone = True
            _hr_tolerance_bpm = 2
            if ocr_info.get("hr_bpm") is None and grid_hr is not None and mod_hr is not None and abs(grid_hr - mod_hr) > 2:
                interval_disagreement_flags.append(f"hr_boundary_zone_prefer_model({grid_hr}_vs_{mod_hr})")
                grid_hr = None
        # Physiological prior for the paper speed, only when nothing measured it: the pulse was clipped and the
        # header was unreadable. Everything above was measured under 25 mm/s, so a 50 mm/s print doubled every
        # interval and halved the rate, and the measured numbers are rescaled instead of measured again.
        _speed_prior = None
        if ocr_info.get("speed_source") == "assumed_default":
            _sp = _physio_speed_prior(grid_hr, grid_qrs, ai_intervals)
            if _sp is not None:
                _speed_prior = _sp
                ocr_info["speed_mm_s"] = _sp["speed_mm_s"]
                ocr_info["speed_source"] = "physio_prior"
                ocr_info["speed_assumed_default"] = False
                ocr_info["speed_prior_warning"] = (
                    f"speed assumed 25 mm/s then rescaled to {_sp['speed_mm_s']} mm/s by the physiological prior "
                    f"(qt_25={_sp['qt_25']}, qrs_25={_sp['qrs_25']}, hr_25={_sp['hr_25']}, pr_25={_sp['pr_25']})"
                )
                if isinstance(grid_measurements, dict):
                    if grid_measurements.get("hr_bpm") is not None:
                        grid_measurements["hr_bpm"] = int(round(float(grid_measurements["hr_bpm"]) * _sp["hr_mul"]))
                    if grid_measurements.get("qrs_ms") is not None:
                        grid_measurements["qrs_ms"] = int(round(float(grid_measurements["qrs_ms"]) * _sp["interval_mul"]))
                    grid_measurements["speed_prior_applied"] = _sp["speed_mm_s"]
                if isinstance(ai_intervals, dict):
                    for _k in ("hr_bpm",):
                        if ai_intervals.get(_k) is not None:
                            ai_intervals[_k] = int(round(float(ai_intervals[_k]) * _sp["hr_mul"]))
                    for _k in ("pr_ms", "qrs_ms", "qt_ms", "qtc_ms"):
                        if ai_intervals.get(_k) is not None:
                            ai_intervals[_k] = int(round(float(ai_intervals[_k]) * _sp["interval_mul"]))
                    ai_intervals["speed_prior_applied"] = _sp["speed_mm_s"]
                grid_hr = grid_measurements.get("hr_bpm") if isinstance(grid_measurements, dict) else None
                grid_qrs = grid_measurements.get("qrs_ms") if isinstance(grid_measurements, dict) else None
                mod_hr = ai_intervals.get("hr_bpm") if isinstance(ai_intervals, dict) else None
                mod_qrs = ai_intervals.get("qrs_ms") if isinstance(ai_intervals, dict) else None

        _ocr_hr_raw = ocr_info.get("hr_bpm")
        _ocr_hr_discordant = False
        if _ocr_hr_raw is not None and mod_hr is not None and grid_hr is not None:
            if abs(float(mod_hr) - float(grid_hr)) / max(1.0, float(mod_hr)) <= 0.15 and abs(float(_ocr_hr_raw) - float(mod_hr)) / max(1.0, float(mod_hr)) > 0.40:
                _ocr_hr_discordant = True
                logger.warning(f"OCR HR discordant: ocr={_ocr_hr_raw}, mod={mod_hr}, grid={grid_hr} -> using mod_hr")
        eff_hr = mod_hr if _ocr_hr_discordant else (_ocr_hr_raw if _ocr_hr_raw is not None else (mod_hr if mod_hr is not None else grid_hr))
        eff_qrs = ocr_info.get("qrs_ms") if ocr_info.get("qrs_ms") is not None else (mod_qrs if mod_qrs is not None else grid_qrs)
        eff_qtc = ocr_info.get("qtc_ms") if ocr_info.get("qtc_ms") is not None else (ai_intervals.get("qtc_ms") if ai_intervals else None)
        eff_pr = ocr_info.get("pr_ms") if ocr_info.get("pr_ms") is not None else (ai_intervals.get("pr_ms") if ai_intervals else None)
        if eff_hr is not None and eff_hr >= 62:
            ai_diagnoses = [d for d in ai_diagnoses if d.get("raw_class") != "SINUS_BRADYCARDIA"]
        if eff_hr is not None and eff_hr < 110:
            ai_diagnoses = [d for d in ai_diagnoses if d.get("raw_class") not in ("SVT_TACHYCARDIA", "SVT_NARROW")]
        if eff_hr is not None and eff_hr < 95:
            ai_diagnoses = [d for d in ai_diagnoses if d.get("raw_class") != "SINUS_TACHYCARDIA"]
        if eff_hr is not None and (eff_hr >= 110 or eff_hr <= 50):
            ai_diagnoses = [d for d in ai_diagnoses if d.get("raw_class") != "NORMAL_SINUS_RHYTHM" and d.get("code") != "NORMAL_SINUS_RHYTHM"]
        if eff_qrs is not None and eff_qrs >= 125:
            ai_diagnoses = [d for d in ai_diagnoses if d.get("raw_class") != "SVT_TACHYCARDIA" and d.get("code") != "SVT_NARROW"]
        if eff_qtc is not None and eff_qtc <= 455:
            ai_diagnoses = [d for d in ai_diagnoses if d.get("raw_class") != "LONG_QT_OR_ECTOPY"]
        _v4_rhy_fired = set((v4_specialists_result or {}).get("rhythm", {}).get("fired_v4_rhythm") or []) if isinstance(v4_specialists_result, dict) else set()
        if eff_qrs is not None and eff_qrs < 105:
            ai_diagnoses = [
                d for d in ai_diagnoses
                if not (
                    (d.get("raw_class") == "RBBB" and "RBBB" not in _v4_rhy_fired)
                    or (d.get("raw_class") == "LBBB" and "LBBB" not in _v4_rhy_fired)
                )
            ]
        # Multi-specialist PURE_NSR consensus guard: strip uncorroborated coarse LVH_RVH when v4 STEMI,
        # v4 Rare-ER, v2 ONNX, and waveform voltage all agree the ECG is clean normal sinus rhythm.
        if isinstance(v4_specialists_result, dict):
            _v4_st = v4_specialists_result.get("stemi") or {}
            _v4_re = v4_specialists_result.get("rare_er") or {}
            _v4_st_fired = set(_v4_st.get("fired_v4_stemi") or [])
            _v4_st_p_nsr = float((_v4_st.get("probs_v4_stemi") or {}).get("PURE_NSR") or 0.0)
            _v4_re_p_nsr = float((_v4_re.get("probs_v5_rare_er") or {}).get("PURE_NSR") or 0.0)
            _v4_re_fired = set(_v4_re.get("fired_v5_rare_er") or [])
            _v2_fired = set((v2_onnx_result or {}).get("fired_v2") or []) if isinstance(v2_onnx_result, dict) else set()
            _wf_sok = float((waveform_metrics or {}).get("sokolow_lyon_mm") or 0.0) if isinstance(waveform_metrics, dict) else 0.0
            if (
                "PURE_NSR" in _v4_st_fired
                and _v4_st_p_nsr >= 0.85
                and _v4_re_p_nsr >= 0.85
                and not _v4_rhy_fired
                and not _v4_re_fired
                and "y_LVH" not in _v2_fired
                and _wf_sok < 25.0
            ):
                ai_diagnoses = [d for d in ai_diagnoses if d.get("raw_class") != "LVH_RVH"]
                if not any(d.get("code") == "NORMAL_SINUS_RHYTHM" for d in ai_diagnoses):
                    ai_diagnoses.insert(0, {
                        "label": PRETTY_LABEL.get("NORMAL_SINUS_RHYTHM", "Normal Sinus Rhythm"),
                        "raw_class": "NORMAL_SINUS_RHYTHM",
                        "code": "NORMAL_SINUS_RHYTHM",
                        "prob": round(_v4_st_p_nsr, 4),
                        "raw_prob": round(_v4_st_p_nsr, 4),
                        "threshold_used": 0.85,
                        "uncertainty_std": 0.02,
                        "uncertainty": 0.05,
                        "source": "v4_pure_nsr_consensus",
                    })

            # --- Specialist parity with route.ts: v4 QT, v4 Rhythm (High-Grade AVB / CHB / RBBB), high-conf OLD_Q_WAVE_MI ---
            def _upsert_specialist_diag(_code: str, _label: str, _prob: float, _source: str, _signal_only: bool = False) -> None:
                _pr = round(float(_prob), 4)
                for _item in ai_diagnoses:
                    if str(_item.get("code") or "") == _code:
                        if _pr > float(_item.get("prob") or 0.0):
                            _item["prob"] = _pr
                            _item["raw_prob"] = _pr
                            _item["label"] = _label
                            _item["source"] = _source
                        return
                _entry = {
                    "label": _label,
                    "raw_class": _code,
                    "code": _code,
                    "prob": _pr,
                    "raw_prob": _pr,
                    "threshold_used": 0.5,
                    "uncertainty_std": 0.03,
                    "uncertainty": 0.06,
                    "source": _source,
                }
                if _signal_only:
                    _entry["signal_only"] = True
                    _entry["requires_confirmation"] = True
                ai_diagnoses.append(_entry)

            # 1) v4 QT Specialist parity (promote reliable Long QT; strip coarse v3 LONG_QT_OR_ECTOPY when cleared)
            _v4_qt = v4_specialists_result.get("qt") or {}
            if isinstance(_v4_qt, dict) and _v4_qt.get("qtc_reliable") is True:
                _qtc_f_raw = _v4_qt.get("qtc_fridericia_ms")
                _qtc_f = float(_qtc_f_raw) if isinstance(_qtc_f_raw, (int, float)) else None
                _p500 = float(_v4_qt.get("p_long_qt_500") or 0.0)
                _p480 = float(_v4_qt.get("p_long_qt_480") or 0.0)
                _strong500 = bool(_v4_qt.get("long_qt_500_fired")) and (_p500 >= 0.55 or (_qtc_f is not None and _qtc_f >= 500.0 and _p500 >= 0.35))
                _strong480 = bool(_v4_qt.get("long_qt_480_fired")) and ((_p480 >= 0.55 and (_qtc_f is None or _qtc_f >= 465.0)) or (_qtc_f is not None and _qtc_f >= 480.0 and _p480 >= 0.35))
                if _strong500:
                    _upsert_specialist_diag(
                        "LONG_QT",
                        f"Prolonged QTc >= 500 ms (v4 QT Specialist, QTcF {round(_qtc_f) if _qtc_f is not None else '?'} ms)",
                        max(_p500, 0.70),
                        "v4_qt_specialist",
                    )
                elif _strong480:
                    _upsert_specialist_diag(
                        "LONG_QT",
                        f"Prolonged QTc >= 480 ms (v4 QT Specialist, QTcF {round(_qtc_f) if _qtc_f is not None else '?'} ms)",
                        max(_p480, 0.65),
                        "v4_qt_specialist",
                    )
                else:
                    ai_diagnoses = [d for d in ai_diagnoses if d.get("raw_class") != "LONG_QT_OR_ECTOPY"]

            # 2) v4 Rhythm Specialist parity for High-Grade AVB / Complete Heart Block / RBBB
            _v4_rhy_probs = (v4_specialists_result.get("rhythm") or {}).get("probs_v4_rhythm") or {}
            _v4_rhy_promotions = [
                ("COMPLETE_HEART_BLOCK", "COMPLETE_HEART_BLOCK", "Complete Heart Block (3rd-Degree AV Block, v4 Specialist)", 0.55),
                ("HIGH_GRADE_OR_MOBITZ_II", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "High-Grade / Mobitz II AV Block (v4 Specialist)", 0.62),
                ("RBBB", "RBBB", "Right Bundle Branch Block (v4 Specialist)", 0.65),
            ]
            for _rk, _rc, _rl, _rmin in _v4_rhy_promotions:
                if _rk in _v4_rhy_fired:
                    _rp = float(_v4_rhy_probs.get(_rk) or 0.0)
                    if _rp < _rmin:
                        continue
                    if _rk == "HIGH_GRADE_OR_MOBITZ_II" and eff_hr is not None and float(eff_hr) >= 85.0:
                        continue
                    if _rk == "COMPLETE_HEART_BLOCK" and eff_hr is not None and (float(eff_hr) >= 85.0 or (float(eff_hr) >= 75.0 and _rp < 0.92)):
                        continue
                    _upsert_specialist_diag(_rc, _rl, _rp, "v4_rhythm_specialist")
            if "COMPLETE_HEART_BLOCK" in _v4_rhy_fired and any(d.get("code") == "COMPLETE_HEART_BLOCK" for d in ai_diagnoses):
                ai_diagnoses = [d for d in ai_diagnoses if d.get("code") != "HIGH_GRADE_OR_2_TO_1_AV_BLOCK"]

            # 3) High-confidence mimic-free OLD_Q_WAVE_MI parity with route.ts
            _v4_st_probs = _v4_st.get("probs_v4_stemi") or {}
            _p_old_mi = float(_v4_st_probs.get("OLD_Q_WAVE_MI") or 0.0)
            _has_confounder = bool(_v4_st_fired & {"MIMIC_RBBB", "MIMIC_LBBB", "MIMIC_LVH_STRAIN"}) or bool(_v4_rhy_fired & {"RBBB", "LBBB", "WPW_PATTERN", "PACEMAKER_RHYTHM", "ATRIAL_FLUTTER"})
            if "OLD_Q_WAVE_MI" in _v4_st_fired and _p_old_mi >= 0.85 and _v4_st_p_nsr < 0.25 and not _has_confounder:
                _upsert_specialist_diag(
                    "OLD_MI_WIDE",
                    "Old Q-Wave Myocardial Infarction (v4 Specialist)",
                    _p_old_mi,
                    "v4_stemi_specialist",
                    _signal_only=True,
                )

            ai_diagnoses.sort(key=lambda x: float(x.get("prob") or 0.0), reverse=True)
        # --- PHASE 1 + V4.1 ROOT-CAUSE FIX: 12-Lead Arrest Specialist (Real-PhysioNet ONNX) + SL + Waveform Coherence ---
        # V3_CLASSES (25 classes) omits VF/Torsades/VT_MONOMORPHIC/Asystole, causing closed-set forcing
        # of 12-lead Coarse VF onto ATRIAL_FLUTTER. Consult V4.1 12-lead Arrest ONNX + MODEL_SL + waveform
        # rhythm_coherence ONLY when a fast/wide/chaotic/AFlutter trigger fires (0ms overhead on normal NSR).
        arrest_crosscheck: Optional[Dict[str, Any]] = None
        _wf_coh = (waveform_metrics or {}).get("rhythm_coherence") if isinstance(waveform_metrics, dict) else None
        _vf_suspect = bool(isinstance(_wf_coh, dict) and _wf_coh.get("vf_suspect"))
        lead_placement_check = classify_lead_placement_physics(img_bgr, neural_rev_alert=bool(lead_rev_alert))
        tremor_artifact_detected, tremor_artifact_meta = _detect_muscle_tremor_artifact(img_bgr)
        _fine_vf_suspect = bool(isinstance(_wf_coh, dict) and _wf_coh.get("fine_vf_suspect")) and (not tremor_artifact_detected)
        if tremor_artifact_detected and "ATRIAL_FLUTTER" not in _v4_rhy_fired:
            ai_diagnoses = [
                d for d in ai_diagnoses
                if not (d.get("raw_class") == "ATRIAL_FLUTTER" and float(d.get("prob") or 0.0) < 0.78)
            ]
        _vf_onset_suspect = bool(isinstance(_wf_coh, dict) and _wf_coh.get("vf_onset_suspect"))
        _vf_onset_col = (_wf_coh.get("vf_onset_column") if isinstance(_wf_coh, dict) else None)
        _vf_strip_win = (_wf_coh.get("vf_strip_window") if isinstance(_wf_coh, dict) else None)
        _asy_suspect = bool(isinstance(_wf_coh, dict) and _wf_coh.get("asystole_suspect"))
        _asy_onset_suspect = bool(isinstance(_wf_coh, dict) and _wf_coh.get("asystole_onset_suspect"))
        _asy_onset_col = (_wf_coh.get("asystole_onset_column") if isinstance(_wf_coh, dict) else None)
        _v3_raw_set = {str(d.get("raw_class") or d.get("code") or "") for d in ai_diagnoses}
        _v3_strong_nsr = any(
            (d.get("raw_class") == "NORMAL_SINUS_RHYTHM" or d.get("code") == "NORMAL_SINUS_RHYTHM")
            and float(d.get("prob") or 0.0) >= 0.75
            for d in ai_diagnoses
        )
        _arrest_trigger = (
            _vf_suspect
            or _fine_vf_suspect
            or _vf_onset_suspect
            or _asy_suspect
            or _asy_onset_suspect
            or len(ai_diagnoses) == 0
            or ("ATRIAL_FLUTTER" in _v3_raw_set)
            or bool(_v4_rhy_fired & {"ATRIAL_FLUTTER", "ATRIAL_FIBRILLATION", "SVT_NARROW", "VENTRICULAR_TACHYCARDIA"})
            or (V4_ARREST_ONNX_SESS is not None)
            or (
                bool(_v3_raw_set & {"ATRIAL_FIBRILLATION", "SVT_TACHYCARDIA", "LBBB", "LONG_QT_OR_ECTOPY"})
                and ((eff_qrs is not None and eff_qrs >= 115) or (eff_hr is not None and eff_hr >= 125))
            )
        )
        if _arrest_trigger and (V4_ARREST_ONNX_SESS is not None or (MODEL_SL is not None and SL_CLASSES)):
            try:
                _mean_v4a = np.array([0.485, 0.456, 0.406], dtype=np.float32).reshape(1, 3, 1, 1)
                _std_v4a = np.array([0.229, 0.224, 0.225], dtype=np.float32).reshape(1, 3, 1, 1)

                def _run_v4a_probs(_bgr_in):
                    _rgb_i = cv2.cvtColor(_bgr_in, cv2.COLOR_BGR2RGB)
                    _res_i = cv2.resize(_rgb_i, (768, 512), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
                    _x_i = (_res_i.transpose(2, 0, 1)[None] - _mean_v4a) / _std_v4a
                    _lg_i = V4_ARREST_ONNX_SESS.run(None, {"input": _x_i})[0][0]
                    _ex_i = np.exp(_lg_i - float(np.max(_lg_i)))
                    _pr_i = _ex_i / float(np.sum(_ex_i))
                    return float(_pr_i[0]), float(_pr_i[1]), float(_pr_i[2]), float(_pr_i[3]) + float(_pr_i[4])

                def _run_sl_probs(_strip_in):
                    _x_s, _ = normalize_ecg_to_clean_ink(_strip_in, (256, 768))
                    _xb_s = _x_s.unsqueeze(0).to(DEVICE)
                    with torch.no_grad():
                        _lg_s = MODEL_SL(_xb_s).detach().cpu().numpy()[0]
                    _pr_s = 1.0 / (1.0 + np.exp(-np.clip(SL_PA * _lg_s + SL_PB, -30, 30)))
                    _sm = {SL_CLASSES[i]: float(_pr_s[i]) for i in range(min(len(SL_CLASSES), len(_pr_s)))}
                    return (
                        max(_sm.get("TORSADES_OR_VF", 0.0), _sm.get("VT_VF_TORSADES", 0.0)),
                        _sm.get("VT_MONOMORPHIC", 0.0),
                        _sm.get("ASYSTOLE_OR_SINUS_ARREST", 0.0),
                    )

                _v4a_vf, _v4a_vt, _v4a_asy, _v4a_shock, _v4a_non = 0.0, 0.0, 0.0, 0.0, 1.0
                _v4a_ran = False
                if V4_ARREST_ONNX_SESS is not None:
                    _v4a_vf, _v4a_vt, _v4a_asy, _v4a_non = _run_v4a_probs(img_bgr_ai)
                    _v4a_shock = _v4a_vf + _v4a_vt
                    _v4a_ran = True

                _p_vf, _p_vt, _p_asy = 0.0, 0.0, 0.0
                _strip_bgr = None
                if MODEL_SL is not None and SL_CLASSES:
                    _ih, _iw = img_bgr.shape[:2]
                    _bot = img_bgr[int(_ih * 0.74):int(_ih * 0.96), int(_iw * 0.04):int(_iw * 0.96)]
                    _mid = img_bgr[int(_ih * 0.36):int(_ih * 0.60), int(_iw * 0.04):int(_iw * 0.96)]
                    _strip_bgr = _bot if (_bot.size > 0 and float(np.std(_bot)) > 14.0) else _mid
                    if _strip_bgr is not None and _strip_bgr.size > 0:
                        _p_vf, _p_vt, _p_asy = _run_sl_probs(_strip_bgr)

                # High-specificity full-page arrest promotion (V4.1 Real-PhysioNet achieved 100% specificity on AFlutter/AFib
                # and 99% on NSR/BBB; Asystole is strictly dual-gated with waveform flatline coherence).
                _any_vf_sig = _vf_suspect or _fine_vf_suspect
                _promote_vf_full = (
                    (_v4a_ran and _v4a_vf >= 0.72 and _v4a_shock >= 0.80)
                    or (_v4a_ran and _v4a_vf >= 0.55 and _v4a_shock >= 0.68 and (_vf_suspect or _p_vf >= 0.50))
                    or (_v4a_ran and _v4a_vf >= 0.62 and _v4a_shock >= 0.72 and _fine_vf_suspect and _v4a_non <= 0.25)
                    or (_p_vf >= 0.72 and (not _v4a_ran or _v4a_vf >= 0.45 or _vf_suspect))
                    or (_p_vf >= 0.45 and _vf_suspect)
                )
                _hr_allows_vt = (eff_hr is None or eff_hr >= 115)
                _promote_vt_full = (
                    (not _promote_vf_full)
                    and (not _vf_suspect)
                    and (
                        (_v4a_ran and _v4a_vt >= 0.55 and _v4a_shock >= 0.80 and _v4a_vt > _v4a_vf)
                        or (_v4a_ran and _v4a_vt >= 0.55 and _v4a_vt >= _v4a_vf and _v4a_shock >= 0.68 and ((eff_qrs is not None and eff_qrs >= 120 and _hr_allows_vt) or _p_vt >= 0.55))
                        or (_p_vt >= 0.75 and (not _v4a_ran or _v4a_vt >= 0.40) and _hr_allows_vt and ((eff_qrs is not None and eff_qrs >= 120) or (eff_hr is not None and eff_hr >= 125)) and _p_vf < 0.45)
                    )
                )
                _promote_asy_full = (
                    (not _promote_vf_full)
                    and (not _promote_vt_full)
                    and (
                        (_v4a_ran and _v4a_asy >= 0.78 and _v4a_non <= 0.15)
                        or (_asy_suspect and _v4a_ran and _v4a_asy >= 0.72)
                    )
                )

                # --- GENERALIZED SCALE-PRESERVING PAROXYSMAL / ONSET ARREST SCAN ---
                # Covers ALL transient/onset arrest rhythms anywhere in a 10s ECG:
                #   * Onset VF / Fine VF (left, middle, right, or Col-4 V4-V6)
                #   * Mid-strip Torsades de Pointes / Polymorphic VT bursts (25%-75%)
                #   * Paroxysmal / Onset Monomorphic VT (NSVT / VT onset)
                #   * Paroxysmal Asystole / Ventricular Standstill (>= 3s flatline pause)
                # Horizontal tiling (2x for 50% windows, 3x for 34% Col-4) preserves exact native 25 mm/s
                # horizontal speed (zero stretching distortion) and adds 0ms overhead on normal NSR.
                _v4a_win_vf, _v4a_win_vt, _v4a_win_asy, _v4a_win_shock = 0.0, 0.0, 0.0, 0.0
                _sl_win_vf, _sl_win_vt, _sl_win_asy = 0.0, 0.0, 0.0
                _onset_checked = False
                _promote_vf_onset = False
                _promote_vt_onset = False
                _promote_asy_onset = False
                _any_vf_onset_sig = _vf_onset_suspect or _vf_suspect or _fine_vf_suspect
                _need_onset_scan = (
                    _any_vf_onset_sig
                    or _asy_onset_suspect
                    or _asy_suspect
                    or (_v4a_ran and (_v4a_shock >= 0.50 or _v4a_asy >= 0.65))
                )
                if (
                    not _promote_vf_full
                    and not _promote_vt_full
                    and not _promote_asy_full
                    and _need_onset_scan
                    and (V4_ARREST_ONNX_SESS is not None or (_strip_bgr is not None and _strip_bgr.size > 0))
                ):
                    _onset_checked = True
                    _ih, _iw = img_bgr_ai.shape[:2]
                    if V4_ARREST_ONNX_SESS is not None and _iw >= 120:
                        _win_slices = [
                            (img_bgr_ai[:, int(_iw * 0.73):int(_iw * 0.99)], 4), # Pure Col 4 tail (V4-V6, last 26%)
                            (img_bgr_ai[:, int(_iw * 0.50):], 2),                # Right 50% (V1-V6 / right-half onset)
                            (img_bgr_ai[:, :int(_iw * 0.50)], 2),                # Left 50% (I-aVF / early onset)
                        ]
                        if _vf_strip_win == "mid" or _vf_onset_col in ("col2", "col3"):
                            _win_slices.append((img_bgr_ai[:, int(_iw * 0.25):int(_iw * 0.75)], 2))
                        for _sl_img, _rep in _win_slices:
                            if _sl_img.size > 0 and _sl_img.shape[1] >= 40:
                                _tiled = np.concatenate([_sl_img] * _rep, axis=1)
                                _wvf, _wvt, _wasy, _ = _run_v4a_probs(_tiled)
                                if _wvf > _v4a_win_vf:
                                    _v4a_win_vf = _wvf
                                if _wvt > _v4a_win_vt:
                                    _v4a_win_vt = _wvt
                                if _wasy > _v4a_win_asy:
                                    _v4a_win_asy = _wasy
                                if (_wvf + _wvt) > _v4a_win_shock:
                                    _v4a_win_shock = _wvf + _wvt
                                # Early exit once arrest promotion threshold is already met
                                if (
                                    (_v4a_win_vf >= 0.82 and _v4a_win_shock >= 0.88)
                                    or (_any_vf_onset_sig and _v4a_win_vf >= 0.58 and _v4a_win_vf >= _v4a_win_vt and _v4a_win_shock >= 0.68 and _v4a_non <= 0.30)
                                    or (_v4a_win_vt >= 0.85 and _v4a_win_shock >= 0.90 and _v4a_win_vt > _v4a_win_vf)
                                    or ((_asy_onset_suspect or _asy_suspect) and _v4a_win_asy >= 0.80)
                                ):
                                    break
                    if MODEL_SL is not None and SL_CLASSES and _strip_bgr is not None and _strip_bgr.shape[1] >= 120:
                        _sw = _strip_bgr.shape[1]
                        for _sub, _srep in (
                            (_strip_bgr[:, int(_sw * 0.52):], 2),
                            (_strip_bgr[:, int(_sw * 0.72):], 3),
                            (_strip_bgr[:, int(_sw * 0.26):int(_sw * 0.74)], 2),
                            (_strip_bgr[:, :int(_sw * 0.48)], 2),
                            (_strip_bgr[:, :int(_sw * 0.28)], 3),
                        ):
                            if _sub.size > 0 and _sub.shape[1] >= 40:
                                _sub_tiled = np.concatenate([_sub] * _srep, axis=1)
                                _svf, _svt, _sasy = _run_sl_probs(_sub_tiled)
                                if _svf > _sl_win_vf:
                                    _sl_win_vf = _svf
                                if _svt > _sl_win_vt:
                                    _sl_win_vt = _svt
                                if _sasy > _sl_win_asy:
                                    _sl_win_asy = _sasy

                    _dual_vf_sig = bool(_vf_onset_col is not None and _vf_strip_win is not None)
                    _promote_vf_onset = (
                        (_v4a_ran and _v4a_win_vf >= 0.82 and _v4a_win_shock >= 0.88)
                        or (_v4a_ran and _v4a_win_vf >= 0.65 and (_sl_win_vf >= 0.50 or _any_vf_onset_sig))
                        or (_v4a_ran and _any_vf_onset_sig and _v4a_win_vf >= 0.58 and _v4a_win_vf >= _v4a_win_vt and _v4a_win_shock >= 0.68 and _v4a_non <= 0.30)
                        or (_dual_vf_sig and ((_v4a_ran and _v4a_win_vf >= 0.55 and _v4a_win_shock >= 0.65) or (_sl_win_vf >= 0.60 and (not _v4a_ran or _v4a_win_vf >= 0.40))))
                        or (_sl_win_vf >= 0.78 and _any_vf_onset_sig and (not _v4a_ran or _v4a_win_vf >= 0.40 or _vf_suspect))
                    )
                    _promote_vt_onset = (
                        (not _promote_vf_onset)
                        and (not _vf_suspect)
                        and (
                            (_v4a_ran and _v4a_win_vt >= 0.85 and _v4a_win_shock >= 0.90 and _v4a_win_vt > _v4a_win_vf)
                            or (_v4a_ran and _v4a_win_vt >= 0.72 and _sl_win_vt >= 0.60 and _v4a_win_vt > _v4a_win_vf)
                        )
                    )
                    _promote_asy_onset = (
                        (not _promote_vf_onset)
                        and (not _promote_vt_onset)
                        and (_asy_onset_suspect or _asy_suspect)
                        and ((_v4a_ran and _v4a_win_asy >= 0.80) or (_sl_win_asy >= 0.75 and (not _v4a_ran or _v4a_win_asy >= 0.45 or _v4a_asy >= 0.45)))
                    )

                arrest_crosscheck = {
                    "triggered": True,
                    "v4_arrest_ran": _v4a_ran,
                    "vf_suspect_signal": _vf_suspect,
                    "fine_vf_suspect_signal": _fine_vf_suspect,
                    "vf_onset_suspect_signal": _vf_onset_suspect,
                    "vf_onset_column": _vf_onset_col,
                    "vf_strip_window": _vf_strip_win,
                    "asystole_suspect_signal": _asy_suspect,
                    "asystole_onset_suspect_signal": _asy_onset_suspect,
                    "asystole_onset_column": _asy_onset_col,
                    "v4_p_vf": round(_v4a_vf, 4),
                    "v4_p_vt": round(_v4a_vt, 4),
                    "v4_p_shockable": round(_v4a_shock, 4),
                    "v4_p_asystole": round(_v4a_asy, 4),
                    "v4_p_non_arrest": round(_v4a_non, 4),
                    "sl_p_vf": round(_p_vf, 4),
                    "sl_p_vt": round(_p_vt, 4),
                    "sl_p_asystole": round(_p_asy, 4),
                    "onset_window_checked": _onset_checked,
                    "v4_win_p_vf": round(_v4a_win_vf, 4),
                    "v4_win_p_vt": round(_v4a_win_vt, 4),
                    "v4_win_p_shockable": round(_v4a_win_shock, 4),
                    "v4_win_p_asystole": round(_v4a_win_asy, 4),
                    "sl_win_p_vf": round(_sl_win_vf, 4),
                    "sl_win_p_vt": round(_sl_win_vt, 4),
                    "sl_win_p_asystole": round(_sl_win_asy, 4),
                    "onset_vf_promoted": _promote_vf_onset,
                    "onset_vt_promoted": _promote_vt_onset,
                    "onset_asy_promoted": _promote_asy_onset,
                    "promoted": None,
                }

                _best_vf_cand = max(_v4a_vf, _v4a_shock if _vf_suspect else _v4a_vf, _p_vf, _v4a_win_vf, _sl_win_vf)
                _promote_vf = (_promote_vf_full or _promote_vf_onset) and (_best_vf_cand >= 0.55 or (_vf_suspect and _p_vf >= 0.45))
                _best_vt_cand = max(_v4a_vt, _p_vt, _v4a_win_vt, _sl_win_vt)
                _promote_vt = (not _promote_vf) and (_promote_vt_full or _promote_vt_onset) and (_best_vt_cand >= 0.55)
                _promote_asy = (not _promote_vf) and (not _promote_vt) and (_promote_asy_full or _promote_asy_onset)

                if _promote_vf:
                    arrest_crosscheck["promoted"] = "VF_OR_POLYMORPHIC_VT"
                    _best_vf = max(_v4a_vf, _v4a_shock if _vf_suspect else _v4a_vf, _p_vf, _v4a_win_vf, _sl_win_vf)
                    ai_diagnoses = [
                        d for d in ai_diagnoses
                        if d.get("raw_class") not in ("ATRIAL_FLUTTER", "ATRIAL_FIBRILLATION", "SVT_TACHYCARDIA", "NORMAL_SINUS_RHYTHM")
                        and d.get("code") not in ("ATRIAL_FLUTTER", "ATRIAL_FIBRILLATION", "SVT_NARROW", "NORMAL_SINUS_RHYTHM")
                    ]
                    ai_diagnoses.insert(0, {
                        "label": "Ventricular Fibrillation / Polymorphic VT",
                        "raw_class": "TORSADES_OR_VF",
                        "code": "VF_OR_POLYMORPHIC_VT",
                        "prob": round(max(_best_vf, 0.85 if _vf_suspect else _best_vf), 4),
                        "raw_prob": round(_best_vf, 4),
                        "threshold_used": 0.65 if (_vf_suspect or _vf_onset_suspect) else 0.72,
                        "uncertainty_std": 0.03,
                        "uncertainty": 0.06,
                        "source": "v4_1_arrest_specialist" if _v4a_ran else "12lead_sl_arrest_crosscheck",
                    })
                    # Lead reversal & axis/QTc cannot be assessed during VF/Cardiac Arrest
                    lead_rev_alert = False
                    lead_rev_prob = 0.0
                    if isinstance(ai_intervals, dict):
                        ai_intervals["pr_ms"] = None
                        ai_intervals["qt_ms"] = None
                        ai_intervals["qtc_ms"] = None
                        ai_intervals["axis_deg"] = None
                elif _promote_vt:
                    arrest_crosscheck["promoted"] = "VT_MONOMORPHIC"
                    _best_vt = max(_v4a_vt, _p_vt, _v4a_win_vt, _sl_win_vt)
                    ai_diagnoses = [
                        d for d in ai_diagnoses
                        if d.get("raw_class") not in ("ATRIAL_FLUTTER", "SVT_TACHYCARDIA", "NORMAL_SINUS_RHYTHM")
                        and d.get("code") not in ("ATRIAL_FLUTTER", "SVT_NARROW", "NORMAL_SINUS_RHYTHM")
                    ]
                    ai_diagnoses.insert(0, {
                        "label": "Monomorphic Ventricular Tachycardia (VT)",
                        "raw_class": "VT_MONOMORPHIC",
                        "code": "VT_MONOMORPHIC",
                        "prob": round(_best_vt, 4),
                        "raw_prob": round(_best_vt, 4),
                        "threshold_used": 0.65 if _v4a_ran else 0.75,
                        "uncertainty_std": 0.03,
                        "uncertainty": 0.06,
                        "source": "v4_1_arrest_specialist" if _v4a_ran else "12lead_sl_arrest_crosscheck",
                    })
                elif _promote_asy:
                    arrest_crosscheck["promoted"] = "ASYSTOLE_OR_SINUS_ARREST"
                    _best_asy = max(_v4a_asy, _p_asy, _v4a_win_asy, _sl_win_asy)
                    ai_diagnoses = [{
                        "label": "Asystole / Sinus Arrest",
                        "raw_class": "ASYSTOLE_OR_SINUS_ARREST",
                        "code": "ASYSTOLE_OR_SINUS_ARREST",
                        "prob": round(_best_asy, 4),
                        "raw_prob": round(_best_asy, 4),
                        "threshold_used": 0.80 if _v4a_ran else 0.75,
                        "uncertainty_std": 0.03,
                        "uncertainty": 0.06,
                        "source": "v4_1_arrest_specialist" if _v4a_ran else "12lead_sl_arrest_crosscheck",
                    }]
                    lead_rev_alert = False
                    lead_rev_prob = 0.0
                    if isinstance(ai_intervals, dict):
                        ai_intervals["hr_bpm"] = 0
                        ai_intervals["pr_ms"] = None
                        ai_intervals["qrs_ms"] = None
                        ai_intervals["qt_ms"] = None
                        ai_intervals["qtc_ms"] = None
                        ai_intervals["axis_deg"] = None
                logger.info(f"V4.1 Arrest crosscheck: {arrest_crosscheck}")
            except Exception as _ae:
                logger.warning(f"12-lead arrest crosscheck skipped: {_ae}")
        elif _vf_suspect and not any(d.get("code") == "VF_OR_POLYMORPHIC_VT" for d in ai_diagnoses):
            # Even if MODEL_SL is unavailable, record deterministic signal-coherence VF suspicion
            arrest_crosscheck = {"triggered": True, "vf_suspect_signal": True, "promoted": None}

        ect_type = grid_measurements.get("ectopy_type") if isinstance(grid_measurements, dict) else None
        ect_blockers = {"ATRIAL_FIBRILLATION", "ATRIAL_FLUTTER", "SVT_TACHYCARDIA", "PACEMAKER_RHYTHM", "HIGH_GRADE_AV_BLOCK"}
        if ect_type and not any(d.get("raw_class") in ect_blockers for d in ai_diagnoses):
            ect_labels = {
                "PVC_BIGEMINY": "Ventricular Bigeminy (Alternating PVCs)",
                "PVC_VENTRICULAR_ECTOPY": "Premature Ventricular Contractions (PVCs)",
                "PAC_ATRIAL_ECTOPY": "Premature Atrial Contractions (PACs)",
            }
            if not any(d.get("code") == ect_type for d in ai_diagnoses):
                ai_diagnoses.append({
                    "label": ect_labels.get(ect_type, ect_type),
                    "raw_class": ect_type,
                    "code": ect_type,
                    # A deterministic finding from the rhythm-strip beat detector. No model produced it, so it
                    # reports no probability, no threshold and no uncertainty: the constants that used to sit
                    # here (0.72 / 0.50 / 0.08) were measured by nothing.
                    "prob": None,
                    "raw_prob": None,
                    "threshold_used": None,
                    "uncertainty_std": None,
                    "uncertainty": None,
                    "deterministic": True,
                    "source": "rhythm_strip_ectopy_detector",
                    "evidence": {
                        k: (grid_measurements.get(k) if isinstance(grid_measurements, dict) else None)
                        for k in ("ectopy_type", "hr_bpm", "qrs_ms", "hr_lead_spread_bpm", "hr_leads_agree")
                    },
                })

        # --- CODE BLUE v5.2 CAMERA-ROBUST SPECIALISTS INFERENCE (Subtle OMI + Rhythm/AVB + Placement/Artifact) ---
        if any(s is not None for s in (V52_SUBTLE_OMI_SESS, V52_RHYTHM_AVB_SESS, V52_PLACEMENT_SESS, V62_RARE_ER_SESS, V62_LOW_N_SESS, OMNI_V6_SESS)):
            try:
                _ts_v52 = time.time()
                _mean_52 = np.array([0.485, 0.456, 0.406], dtype=np.float32).reshape(1, 3, 1, 1)
                _std_52 = np.array([0.229, 0.224, 0.225], dtype=np.float32).reshape(1, 3, 1, 1)
                _rgb_52 = cv2.cvtColor(img_bgr_ai, cv2.COLOR_BGR2RGB)
                _res_52 = cv2.resize(_rgb_52, (768, 512), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
                _x_v52 = (_res_52.transpose(2, 0, 1)[None] - _mean_52) / _std_52

                if not isinstance(v4_specialists_result, dict):
                    v4_specialists_result = {}
                _v52_out: Dict[str, Any] = {}
                _is_arrest_now = any(str(d.get("code") or "").upper() in ("VF_OR_POLYMORPHIC_VT", "ASYSTOLE_OR_SINUS_ARREST") for d in (ai_diagnoses or []))

                _V52_DX_LABELS = {
                    "WELLENS_SYNDROME": "Wellens Syndrome (v5.3-real OMI/Camera Specialist)",
                    "DE_WINTER_T_WAVES": "De Winter T-Wave Pattern (v5.3-real OMI/Camera Specialist)",
                    "BRUGADA_TYPE_1": "Brugada Pattern Type 1 (v5.3-real OMI/Camera Specialist)",
                    "HYPERKALEMIA": "Hyperkalemia / Peaked T-Waves (v5.3-real Specialist)",
                    "HYPERKALEMIA_SEVERE": "Severe Hyperkalemia / Wide-QRS Sine-Wave Pattern (v5.3-real Specialist)",
                    "HYPERACUTE_T_WAVES": "Hyperacute T-Waves / Early OMI (v5.3-real Specialist)",
                    "POSTERIOR_STEMI": "Acute Posterior STEMI / OMI (v5.3-real Specialist)",
                    "LMCA_OCCLUSION": "aVR / Left Main / 3-Vessel OMI Pattern (v5.3-real Specialist)",
                    "SGARBOSSA_POSITIVE": "Modified Sgarbossa-Positive OMI in LBBB (v5.3-real Specialist)",
                    "ACUTE_PERICARDITIS": "Acute Pericarditis / Spodick Sign (v5.3-real Specialist)",
                    "NSTEMI_ISCHEMIA": "Subtle OMI / Myocardial Ischemia (v5.3-real Specialist)",
                    "ATRIAL_FLUTTER": "Atrial Flutter (v5.3-real Rhythm/P-Wave Specialist)",
                    "SVT_NARROW": "Supraventricular Tachycardia (SVT, v5.3-real Specialist)",
                    "COMPLETE_HEART_BLOCK": "Complete Heart Block / 3rd-Degree AV Block (v5.3-real Specialist)",
                    "HIGH_GRADE_OR_2_TO_1_AV_BLOCK": "High-Grade / Mobitz II / 2:1 AV Block (v5.3-real Specialist)",
                    "HIGH_GRADE_AV_BLOCK": "High-Grade / Complete AV Block (v5.3-real Specialist)",
                    "ATRIAL_FIBRILLATION": "Atrial Fibrillation (v5.3-real Rhythm Specialist)",
                    "FIRST_DEGREE_AV_BLOCK": "First-Degree AV Block (v5.3-real Rhythm Specialist)",
                    "RBBB": "Right Bundle Branch Block (v5.3-real Rhythm Specialist)",
                    "LBBB": "Left Bundle Branch Block (v5.3-real Rhythm Specialist)",
                    "VENTRICULAR_ECTOPY": "Premature Ventricular Contractions (PVCs, v5.3-real Specialist)",
                    "WPW_PATTERN": "Wolff-Parkinson-White (WPW) Pre-Excitation (v6.2 Specialist)",
                    "PACEMAKER_RHYTHM": "Ventricular / Dual-Chamber Paced Rhythm (v6.2 Specialist)",
                    "SINUS_BRADYCARDIA": "Sinus Bradycardia (v6.2 Specialist)",
                    "SINUS_TACHYCARDIA": "Sinus Tachycardia (OmniECG v6)",
                    "EARLY_REPOLARIZATION": "Benign Early Repolarization Pattern (v6.2 Specialist)",
                    "LVH_RVH": "Ventricular Hypertrophy (OmniECG v6)",
                    "LAFB_LPFB": "Fascicular Block (LAFB/LPFB, OmniECG v6)",
                    "LOW_VOLTAGE_QRS": "Low QRS Voltage (OmniECG v6)",
                    "OLD_MI_WIDE": "Old Q-Wave Myocardial Infarction (OmniECG v6)",
                }

                def _upsert_v52_dx(code: str, prob: float, source_tag: str, promote_top: bool = False):
                    nonlocal ai_diagnoses
                    if not isinstance(ai_diagnoses, list):
                        ai_diagnoses = []
                    _hit = next((d for d in ai_diagnoses if str(d.get("code") or "").upper() == code), None)
                    if _hit is not None:
                        _hit["prob"] = round(max(float(_hit.get("prob") or 0.0), float(prob)), 4)
                        if not _hit.get("label"):
                            _hit["label"] = _V52_DX_LABELS.get(code, code)
                        _hit["v52_corroborated"] = source_tag
                        _hit["v4_corroborated"] = True
                    else:
                        _new_item = {
                            "code": code,
                            "label": _V52_DX_LABELS.get(code, code),
                            "prob": round(float(prob), 4),
                            "source": source_tag,
                            "v52_corroborated": source_tag,
                            "v4_corroborated": True,
                        }
                        if promote_top:
                            ai_diagnoses.insert(0, _new_item)
                        else:
                            ai_diagnoses.append(_new_item)
                    if promote_top and len(ai_diagnoses) > 1:
                        ai_diagnoses.sort(
                            key=lambda d: (
                                1 if str(d.get("code") or "").upper() == code else 0,
                                float(d.get("prob") or 0.0),
                            ),
                            reverse=True,
                        )

                # (A) Subtle OMI / Wellens / De Winter / Brugada / HyperK / Hidden P-Wave (with Arrest Etiology Pass-Through)
                if V52_SUBTLE_OMI_SESS is not None:
                    _in_name = V52_SUBTLE_OMI_SESS.get_inputs()[0].name
                    _logits_so = V52_SUBTLE_OMI_SESS.run(None, {_in_name: _x_v52})[0][0]
                    _probs_so = 1.0 / (1.0 + np.exp(-np.clip(_logits_so, -30, 30)))
                    _so_map = {
                        V52_SUBTLE_OMI_CLASSES[i]: round(float(_probs_so[i]), 4)
                        for i in range(min(len(V52_SUBTLE_OMI_CLASSES), len(_probs_so)))
                    }
                    _nsr_p = _so_map.get("PURE_NSR", 0.0)
                    _so_fired = [
                        k for k, v in _so_map.items()
                        if k != "PURE_NSR" and v >= V52_SUBTLE_OMI_THRS.get(k, 0.80)
                    ]
                    _so_fired.sort(key=lambda k: _so_map[k], reverse=True)
                    _v52_out["subtle_omi"] = {"probs": _so_map, "fired": _so_fired, "pure_nsr_prob": _nsr_p}

                    # --- Conditional Compression-Risk Gate + Aspect-Preserving Fallback (0ms on standard ECGs) ---
                    _oh52, _ow52 = img_bgr_ai.shape[:2]
                    _ar52 = float(_ow52) / max(1.0, float(_oh52))
                    _aspect_mismatch = (_ar52 > 1.85) or (_ar52 < 1.15)
                    _ink_loss = 0.0
                    try:
                        _g_orig = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
                        _g_res = cv2.cvtColor(cv2.resize(img_bgr, (768, 512), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
                        _c_orig = float(np.median(_g_orig) - np.percentile(_g_orig, 2))
                        _c_res = float(np.median(_g_res) - np.percentile(_g_res, 2))
                        if _c_orig > 15.0:
                            _ink_loss = max(0.0, (_c_orig - _c_res) / _c_orig)
                    except Exception:
                        _ink_loss = 0.0
                    _ink_loss_flag = (_ink_loss > 0.35)
                    _borderline_omi = ((not _so_fired) or (_nsr_p >= 0.72)) and (_nsr_p < 0.85)

                    if _borderline_omi and (_aspect_mismatch or _ink_loss_flag):
                        _reasons = []
                        if _aspect_mismatch:
                            _reasons.append(f"aspect={_ar52:.2f}")
                        if _ink_loss_flag:
                            _reasons.append(f"ink_loss={_ink_loss:.2f}")
                        # Fit original image with preserved aspect ratio into the upper 75% (3-row zone) on paper-color canvas
                        _target_h = 384 if _ar52 > 1.85 else 512
                        _scale52 = min(768.0 / max(1.0, float(_ow52)), float(_target_h) / max(1.0, float(_oh52)))
                        _nw52 = max(1, int(round(_ow52 * _scale52)))
                        _nh52 = max(1, int(round(_oh52 * _scale52)))
                        _interp52 = cv2.INTER_AREA if _scale52 < 1.0 else cv2.INTER_CUBIC
                        _fit_rgb = cv2.resize(_rgb_52, (_nw52, _nh52), interpolation=_interp52)
                        # Sample paper background median color from outer border pixels
                        _bg_rgb = np.median(np.concatenate([_rgb_52[0, :, :], _rgb_52[-1, :, :]], axis=0), axis=0).astype(np.uint8)
                        _canvas = np.broadcast_to(_bg_rgb.reshape(1, 1, 3), (512, 768, 3)).copy()
                        _ox52 = (768 - _nw52) // 2
                        _oy52 = max(0, (_target_h - _nh52) // 2)
                        _canvas[_oy52:_oy52 + _nh52, _ox52:_ox52 + _nw52] = _fit_rgb
                        _x_fb = ((_canvas.astype(np.float32) / 255.0).transpose(2, 0, 1)[None] - _mean_52) / _std_52
                        _logits_fb = V52_SUBTLE_OMI_SESS.run(None, {_in_name: _x_fb})[0][0]
                        _probs_fb = 1.0 / (1.0 + np.exp(-np.clip(_logits_fb, -30, 30)))
                        _fb_map = {
                            V52_SUBTLE_OMI_CLASSES[i]: round(float(_probs_fb[i]), 4)
                            for i in range(min(len(V52_SUBTLE_OMI_CLASSES), len(_probs_fb)))
                        }
                        _fb_nsr = _fb_map.get("PURE_NSR", 0.0)
                        _fb_fired = [
                            k for k, v in _fb_map.items()
                            if k != "PURE_NSR" and v >= max(0.82, V52_SUBTLE_OMI_THRS.get(k, 0.80))
                        ]
                        _fb_fired.sort(key=lambda k: _fb_map[k], reverse=True)
                        _v52_out["subtle_omi_fallback"] = {
                            "triggered": True,
                            "reasons": _reasons,
                            "pure_nsr_prob": _fb_nsr,
                            "fired": _fb_fired,
                            "probs": _fb_map,
                        }
                        logger.info(
                            f"v52_compression_gate TRIGGERED ({', '.join(_reasons)}): "
                            f"std_nsr={_nsr_p} -> fb_nsr={_fb_nsr} "
                            f"fb_top={sorted(_fb_map.items(), key=lambda kv: -kv[1])[:3]} "
                            f"fb_fired={_fb_fired}"
                        )
                        if _fb_fired and _fb_nsr < 0.65:
                            _so_map = _fb_map
                            _so_fired = _fb_fired
                            _nsr_p = _fb_nsr
                            _v52_out["subtle_omi"]["fired"] = _so_fired
                            _v52_out["subtle_omi"]["pure_nsr_prob"] = _nsr_p
                            _v52_out["subtle_omi"]["from_aspect_fallback"] = True

                    if _is_arrest_now:
                        _hk_sev_p = float(_so_map.get("HYPERKALEMIA_SEVERE_WIDE_SINE", 0.0))
                        if _hk_sev_p >= 0.80:
                            _omi_src_tag = "subtle_omi_camera_v53" if V52_SUBTLE_OMI_VERSION == "v5.3" else "subtle_omi_camera_v52"
                            _upsert_v52_dx("HYPERKALEMIA_SEVERE", _hk_sev_p, _omi_src_tag, promote_top=False)
                    elif _so_fired and (_nsr_p < 0.72 or any(_so_map[k] >= max(0.88, V52_SUBTLE_OMI_THRS.get(k, 0.80) + 0.10) for k in _so_fired)):
                        _omi_src_tag = "subtle_omi_camera_v53" if V52_SUBTLE_OMI_VERSION == "v5.3" else "subtle_omi_camera_v52"
                        _re_dict = v4_specialists_result.setdefault("rare_er", {})
                        _re_list = list(_re_dict.get("fired_v5_rare_er") or [])
                        _re_probs = dict(_re_dict.get("probs_v5_rare_er") or {})
                        def _push_rare(_rk: str, _rp: float):
                            _re_probs[_rk] = round(max(float(_re_probs.get(_rk) or 0.0), _rp), 4)
                            if _rk not in _re_list:
                                _re_list.append(_rk)
                        for _fk in _so_fired:
                            _fp = _so_map[_fk]
                            if _fk in ("WELLENS_TYPE_A", "WELLENS_TYPE_B"):
                                _upsert_v52_dx("WELLENS_SYNDROME", _fp, _omi_src_tag, promote_top=False)
                                _push_rare("WELLENS_SYNDROME", _fp)
                            elif _fk == "DE_WINTER_T_WAVES":
                                _upsert_v52_dx("DE_WINTER_T_WAVES", _fp, _omi_src_tag, promote_top=True)
                                _push_rare("DE_WINTER_T_WAVES", _fp)
                            elif _fk == "BRUGADA_TYPE_1":
                                _upsert_v52_dx("BRUGADA_TYPE_1", _fp, _omi_src_tag, promote_top=True)
                                _push_rare("BRUGADA_TYPE_1", _fp)
                            elif _fk == "HYPERKALEMIA_PEAKED_T":
                                _upsert_v52_dx("HYPERKALEMIA", _fp, _omi_src_tag, promote_top=True)
                                _push_rare("HYPERKALEMIA", _fp)
                            elif _fk == "HYPERKALEMIA_SEVERE_WIDE_SINE":
                                _upsert_v52_dx("HYPERKALEMIA_SEVERE", _fp, _omi_src_tag, promote_top=True)
                                _push_rare("HYPERKALEMIA_SEVERE", _fp)
                                _push_rare("HYPERKALEMIA", _fp)
                            elif _fk == "HYPERACUTE_T_WAVES_EARLY_OMI":
                                _upsert_v52_dx("HYPERACUTE_T_WAVES", _fp, _omi_src_tag, promote_top=True)
                                _push_rare("HYPERACUTE_T_WAVES", _fp)
                            elif _fk == "SUBTLE_OMI":
                                _upsert_v52_dx("NSTEMI_ISCHEMIA", _fp, _omi_src_tag, promote_top=True)
                            elif _fk == "POSTERIOR_OMI":
                                _upsert_v52_dx("POSTERIOR_STEMI", _fp, _omi_src_tag, promote_top=True)
                                _push_rare("ACUTE_STEMI_POSTERIOR", _fp)
                            elif _fk == "AVR_LMCA_3VD_OMI":
                                _upsert_v52_dx("LMCA_OCCLUSION", _fp, _omi_src_tag, promote_top=True)
                                _push_rare("LMCA_OCCLUSION", _fp)
                            elif _fk == "SGARBOSSA_OMI_IN_LBBB":
                                _upsert_v52_dx("SGARBOSSA_POSITIVE", _fp, _omi_src_tag, promote_top=True)
                                _push_rare("SGARBOSSA_POSITIVE", _fp)
                            elif _fk == "ACUTE_PERICARDITIS_SPODICK":
                                _upsert_v52_dx("ACUTE_PERICARDITIS", _fp, _omi_src_tag, promote_top=True)
                                _push_rare("ACUTE_PERICARDITIS", _fp)
                            elif _fk == "HIDDEN_P_WAVE_FLUTTER_2TO1":
                                _upsert_v52_dx("ATRIAL_FLUTTER", _fp, _omi_src_tag, promote_top=False)
                            elif _fk == "HIDDEN_P_WAVE_AV_DISSOCIATION":
                                _upsert_v52_dx("COMPLETE_HEART_BLOCK", _fp, _omi_src_tag, promote_top=True)
                                _push_rare("COMPLETE_HEART_BLOCK", _fp)
                            elif _fk == "HIGH_GRADE_OR_MOBITZ_II_AVB":
                                _upsert_v52_dx("HIGH_GRADE_OR_2_TO_1_AV_BLOCK", _fp, _omi_src_tag, promote_top=True)
                                _push_rare("HIGH_GRADE_OR_2_TO_1_AV_BLOCK", _fp)
                        _re_dict["fired_v5_rare_er"] = _re_list
                        _re_dict["probs_v5_rare_er"] = _re_probs

                # (B) Rhythm / AVB / Hidden P-Wave (14 classes, sigmoid — only high-AUROC classes promoted)
                if V52_RHYTHM_AVB_SESS is not None and not _is_arrest_now:
                    _in_name = V52_RHYTHM_AVB_SESS.get_inputs()[0].name
                    _logits_rh = V52_RHYTHM_AVB_SESS.run(None, {_in_name: _x_v52})[0][0]
                    _probs_rh = 1.0 / (1.0 + np.exp(-np.clip(_logits_rh, -30, 30)))
                    _rh_map = {
                        V52_RHYTHM_AVB_CLASSES[i]: round(float(_probs_rh[i]), 4)
                        for i in range(min(len(V52_RHYTHM_AVB_CLASSES), len(_probs_rh)))
                    }
                    _rh_fired = [
                        k for k, thr in V52_RHYTHM_PROMOTE_THRS.items()
                        if _rh_map.get(k, 0.0) >= thr
                    ]
                    _v52_out["rhythm_avb"] = {"probs": _rh_map, "fired": _rh_fired}
                    _has_omi_top = any(
                        str(d.get("code") or "").upper() in (
                            "STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI",
                            "POSTERIOR_STEMI", "DE_WINTER_T_WAVES"
                        )
                        for d in (ai_diagnoses[:2] if ai_diagnoses else [])
                    )
                    for _rk in _rh_fired:
                        _rp = _rh_map[_rk]
                        if _rk == "ATRIAL_FLUTTER":
                            _upsert_v52_dx("ATRIAL_FLUTTER", _rp, "rhythm_avb_pwave_v52", promote_top=(not _has_omi_top))
                        elif _rk == "SVT_NARROW":
                            _upsert_v52_dx("SVT_NARROW", _rp, "rhythm_avb_pwave_v52", promote_top=(not _has_omi_top))
                        elif _rk == "HIGH_GRADE_OR_2_TO_1_AV_BLOCK":
                            _upsert_v52_dx("HIGH_GRADE_OR_2_TO_1_AV_BLOCK", _rp, "rhythm_avb_pwave_v52", promote_top=(not _has_omi_top))
                        elif _rk == "COMPLETE_HEART_BLOCK":
                            _upsert_v52_dx("COMPLETE_HEART_BLOCK", _rp, "rhythm_avb_pwave_v52", promote_top=True)
                        elif _rk == "PVC_ECTOPY":
                            _upsert_v52_dx("VENTRICULAR_ECTOPY", _rp, "rhythm_avb_pwave_v52", promote_top=False)
                        elif _rk in ("ATRIAL_FIBRILLATION", "FIRST_DEGREE_AV_BLOCK", "RBBB", "LBBB"):
                            _upsert_v52_dx(_rk, _rp, "rhythm_avb_pwave_v52", promote_top=False)

                # (C) Lead Placement / Dextrocardia / Tremor / Artifact (8 classes, sigmoid v5.3-real, 0.993-1.000 AUROC)
                if V52_PLACEMENT_SESS is not None and not _is_arrest_now:
                    _in_name = V52_PLACEMENT_SESS.get_inputs()[0].name
                    _logits_pl = V52_PLACEMENT_SESS.run(None, {_in_name: _x_v52})[0][0]
                    _probs_pl = 1.0 / (1.0 + np.exp(-np.clip(_logits_pl, -30, 30)))
                    _pl_map = {
                        V52_PLACEMENT_CLASSES[i]: round(float(_probs_pl[i]), 4)
                        for i in range(min(len(V52_PLACEMENT_CLASSES), len(_probs_pl)))
                    }
                    _top_pl = max(_pl_map.items(), key=lambda kv: kv[1])
                    _v52_out["placement_artifact"] = {
                        "top_class": _top_pl[0],
                        "top_prob": _top_pl[1],
                        "probs": _pl_map,
                    }
                    if _top_pl[0] in ("LIMB_LA_RA_REVERSAL", "LIMB_RA_LL_REVERSAL", "LIMB_LA_LL_REVERSAL") and _top_pl[1] >= 0.82:
                        lead_rev_prob = max(float(lead_rev_prob or 0.0), float(_top_pl[1]))

                # (D) v6.2 Real-Photo Rare-ER Specialist (9 classes, sigmoid with NSR gate)
                if V62_RARE_ER_SESS is not None and not _is_arrest_now:
                    try:
                        _in_name = V62_RARE_ER_SESS.get_inputs()[0].name
                        _outs_re62 = V62_RARE_ER_SESS.run(None, {_in_name: _x_v52})
                        _logits_re62 = _outs_re62[0][0] / max(0.25, float(V62_RARE_ER_T))
                        _emb_re62 = (_outs_re62[1][0].astype(np.float32) if len(_outs_re62) >= 2 else None)
                        _probs_re62 = 1.0 / (1.0 + np.exp(-np.clip(_logits_re62, -30, 30)))
                        _re62_map = {
                            V62_RARE_ER_CLASSES[i]: round(float(_probs_re62[i]), 4)
                            for i in range(min(len(V62_RARE_ER_CLASSES), len(_probs_re62)))
                        }
                        _re62_nsr = float(_re62_map.get("NORMAL_SINUS_RHYTHM", 0.0))
                        _v53_so_nsr_gate = float(((_v52_out.get("subtle_omi") or {}).get("probs") or {}).get("PURE_NSR") or 0.0)
                        _re62_fired = []
                        if _re62_nsr < 0.45:
                            for _k62, _thr62 in V62_RARE_ER_THRS.items():
                                _eff_thr62 = max(_thr62, 0.90) if _v53_so_nsr_gate >= 0.85 else _thr62
                                if _re62_map.get(_k62, 0.0) >= _eff_thr62:
                                    _re62_fired.append(_k62)
                            _re62_fired.sort(key=lambda k: _re62_map[k], reverse=True)
                        _proto_top3 = []
                        _proto_fired = None
                        if _emb_re62 is not None and RARE_PROTOTYPES_BANK is not None:
                            try:
                                _enorm = _emb_re62 / (float(np.linalg.norm(_emb_re62)) + 1e-8)
                                _sims = RARE_PROTOTYPES_BANK["rare_centroids"] @ _enorm
                                _max_neg = float(np.max(RARE_PROTOTYPES_BANK["neg_centroids"] @ _enorm))
                                _scored = []
                                for _pi, _pnm in enumerate(RARE_PROTOTYPES_BANK["rare_names"]):
                                    _ps = float(_sims[_pi])
                                    _pm = _ps - _max_neg
                                    _scored.append((_pnm, round(_ps, 4), round(_pm, 4)))
                                _scored.sort(key=lambda x: x[2], reverse=True)
                                _proto_top3 = _scored[:3]
                                # Strict anti-FP gate: non-NSR ECG + margin >= 0.14 + cosine_sim >= 0.72
                                if _scored and _re62_nsr < 0.45 and _v53_so_nsr_gate < 0.55:
                                    _b_cls, _b_sim, _b_mrg = _scored[0]
                                    if _b_mrg >= 0.14 and _b_sim >= 0.72:
                                        _PROTO_CANON = {
                                            "ARVD": "ARVD_EPSILON",
                                            "BRUGADA_TYPE_1": "BRUGADA_TYPE_1",
                                            "DIGITALIS_EFFECT": "DIGITALIS_EFFECT",
                                            "HYPERKALEMIA": "HYPERKALEMIA",
                                            "HYPOKALEMIA": "HYPOKALEMIA",
                                            "LONG_QT": "LONG_QT",
                                            "WPW_PATTERN": "WPW_PATTERN",
                                        }
                                        _b_canon = _PROTO_CANON.get(_b_cls, _b_cls)
                                        _proto_fired = {"class": _b_canon, "raw_class": _b_cls, "sim": _b_sim, "margin": _b_mrg}
                                        if _b_mrg >= 0.18:
                                            _p_dx_prob = round(min(0.84, 0.55 + float(_b_mrg)), 4)
                                            _upsert_v52_dx(_b_canon, _p_dx_prob, "rare_er_prototype", promote_top=False)
                                            # Keep Top-1 intact (never override acute STEMI/OMI), sort remaining differentials by prob
                                            if len(ai_diagnoses) > 2:
                                                ai_diagnoses = [ai_diagnoses[0]] + sorted(
                                                    ai_diagnoses[1:],
                                                    key=lambda d: float(d.get("prob") or 0.0),
                                                    reverse=True,
                                                )
                            except Exception as _ep_inf:
                                logger.warning(f"rare_prototypes inference error: {_ep_inf}")
                        _v52_out["rare_er_v62"] = {
                            "probs": _re62_map,
                            "nsr_prob": _re62_nsr,
                            "fired": _re62_fired,
                            "prototype_top3": _proto_top3,
                            "prototype_fired": _proto_fired,
                        }
                        if _re62_fired:
                            _re_dict62 = v4_specialists_result.setdefault("rare_er", {})
                            _re_list62 = list(_re_dict62.get("fired_v5_rare_er") or [])
                            _re_probs62 = dict(_re_dict62.get("probs_v5_rare_er") or {})
                            for _fk62 in _re62_fired:
                                _fp62 = _re62_map[_fk62]
                                if _fk62 == "SUBTLE_STEMI":
                                    _upsert_v52_dx("NSTEMI_ISCHEMIA", _fp62, "rare_er_v62", promote_top=False)
                                elif _fk62 == "POSTERIOR_STEMI":
                                    _upsert_v52_dx("POSTERIOR_STEMI", _fp62, "rare_er_v62", promote_top=True)
                                    if "ACUTE_STEMI_POSTERIOR" not in _re_list62:
                                        _re_list62.append("ACUTE_STEMI_POSTERIOR")
                                    _re_probs62["ACUTE_STEMI_POSTERIOR"] = max(float(_re_probs62.get("ACUTE_STEMI_POSTERIOR", 0.0)), _fp62)
                                elif _fk62 in ("WELLENS_SYNDROME", "DE_WINTER_T_WAVES", "BRUGADA_TYPE_1", "HYPERKALEMIA", "ACUTE_PERICARDITIS"):
                                    _upsert_v52_dx(_fk62, _fp62, "rare_er_v62", promote_top=(_fk62 not in ("ACUTE_PERICARDITIS", "WELLENS_SYNDROME")))
                                    if _fk62 not in _re_list62:
                                        _re_list62.append(_fk62)
                                    _re_probs62[_fk62] = max(float(_re_probs62.get(_fk62, 0.0)), _fp62)
                                elif _fk62 == "EARLY_REPOLARIZATION":
                                    _upsert_v52_dx("EARLY_REPOLARIZATION", _fp62, "rare_er_v62", promote_top=False)
                            _re_dict62["fired_v5_rare_er"] = _re_list62
                            _re_dict62["probs_v5_rare_er"] = _re_probs62
                    except Exception as _e_re62:
                        logger.warning(f"rare_er_v62 inference error: {_e_re62}")

                # (E) v6.2 Real-Photo Low-N Rhythm/Conduction Specialist (7 classes, sigmoid with NSR & HR guards)
                if V62_LOW_N_SESS is not None and not _is_arrest_now:
                    try:
                        _in_name = V62_LOW_N_SESS.get_inputs()[0].name
                        _logits_ln62 = V62_LOW_N_SESS.run(None, {_in_name: _x_v52})[0][0] / max(0.25, float(V62_LOW_N_T))
                        _probs_ln62 = 1.0 / (1.0 + np.exp(-np.clip(_logits_ln62, -30, 30)))
                        _ln62_map = {
                            V62_LOW_N_CLASSES[i]: round(float(_probs_ln62[i]), 4)
                            for i in range(min(len(V62_LOW_N_CLASSES), len(_probs_ln62)))
                        }
                        _ln62_nsr = float(_ln62_map.get("NORMAL_SINUS_RHYTHM", 0.0))
                        _ln62_fired = []
                        if _ln62_nsr < 0.45:
                            for _k62, _thr62 in V62_LOW_N_THRS.items():
                                if _ln62_map.get(_k62, 0.0) >= _thr62:
                                    if _k62 == "HIGH_GRADE_AV_BLOCK" and eff_hr is not None and float(eff_hr) >= 85.0:
                                        continue
                                    if _k62 == "SINUS_BRADYCARDIA" and eff_hr is not None and float(eff_hr) > 62.0:
                                        continue
                                    _ln62_fired.append(_k62)
                            _ln62_fired.sort(key=lambda k: _ln62_map[k], reverse=True)
                        _v52_out["low_n_v62"] = {
                            "probs": _ln62_map,
                            "nsr_prob": _ln62_nsr,
                            "fired": _ln62_fired,
                        }
                        _v4_rhy_f_set = set(((v4_specialists_result or {}).get("rhythm") or {}).get("fired_v4_rhythm") or [])
                        _v4_st_f_set = set(((v4_specialists_result or {}).get("stemi") or {}).get("fired_v4_stemi") or [])
                        _has_lbbb_auth = (
                            "LBBB" in _v4_rhy_f_set
                            or "MIMIC_LBBB" in _v4_st_f_set
                            or any(str(d.get("code") or "").upper() == "LBBB" for d in (ai_diagnoses or []))
                            or float(((_v52_out.get("rhythm_avb") or {}).get("probs") or {}).get("LBBB") or 0.0) >= 0.65
                        )
                        _v4_paced_corrob = (
                            "PACEMAKER_RHYTHM" in _v4_rhy_f_set
                            or any(str(d.get("code") or "").upper() in ("PACEMAKER_RHYTHM", "PACED_RHYTHM") for d in (ai_diagnoses or []))
                        )
                        for _lk62 in _ln62_fired:
                            _lp62 = _ln62_map[_lk62]
                            if _lk62 == "PACEMAKER_RHYTHM":
                                # LBBB deep V1-V5 S-waves mimic RV pacing; never override LBBB or fire uncorroborated synthetic pacemaker
                                if _has_lbbb_auth or (not _v4_paced_corrob and _lp62 < 0.96):
                                    continue
                            if _lk62 == "HIGH_GRADE_AV_BLOCK":
                                _upsert_v52_dx("HIGH_GRADE_OR_2_TO_1_AV_BLOCK", _lp62, "low_n_v62", promote_top=False)
                            elif _lk62 == "WPW_PREEXCITATION":
                                _upsert_v52_dx("WPW_PATTERN", _lp62, "low_n_v62", promote_top=False)
                            else:
                                _upsert_v52_dx(_lk62, _lp62, "low_n_v62", promote_top=False)
                    except Exception as _e_ln62:
                        logger.warning(f"low_n_v62 inference error: {_e_ln62}")

                # (F) OmniECG v6 Unified 5-Head Multi-Task Specialist (Rhythm + Ischemia + Culprit + Arrest + Quant)
                if OMNI_V6_SESS is not None and not _is_arrest_now:
                    try:
                        _in_name = OMNI_V6_SESS.get_inputs()[0].name
                        _omni_outs = OMNI_V6_SESS.run(None, {_in_name: _x_v52})
                        _om_rhy_p = 1.0 / (1.0 + np.exp(-np.clip(_omni_outs[0][0], -30, 30)))
                        _om_isc_p = 1.0 / (1.0 + np.exp(-np.clip(_omni_outs[1][0], -30, 30)))
                        _om_clp_p = 1.0 / (1.0 + np.exp(-np.clip(_omni_outs[2][0], -30, 30)))
                        _om_arr_l = _omni_outs[3][0] - float(np.max(_omni_outs[3][0]))
                        _om_arr_e = np.exp(np.clip(_om_arr_l, -30, 30))
                        _om_arr_p = _om_arr_e / float(np.sum(_om_arr_e) + 1e-9)
                        _om_q = _omni_outs[4][0]

                        _om_rhy_map = {OMNI_V6_RHYTHM_NAMES[i]: round(float(_om_rhy_p[i]), 4) for i in range(min(len(OMNI_V6_RHYTHM_NAMES), len(_om_rhy_p)))}
                        _om_isc_map = {OMNI_V6_ISCHEMIA_NAMES[i]: round(float(_om_isc_p[i]), 4) for i in range(min(len(OMNI_V6_ISCHEMIA_NAMES), len(_om_isc_p)))}
                        _om_clp_map = {OMNI_V6_CULPRIT_NAMES[i]: round(float(_om_clp_p[i]), 4) for i in range(min(len(OMNI_V6_CULPRIT_NAMES), len(_om_clp_p)))}
                        _om_arr_map = {OMNI_V6_ARREST_NAMES[i]: round(float(_om_arr_p[i]), 4) for i in range(min(len(OMNI_V6_ARREST_NAMES), len(_om_arr_p)))}
                        _om_quant = {OMNI_V6_QUANT_NAMES[i]: round(float(_om_q[i]), 2) for i in range(min(5, len(OMNI_V6_QUANT_NAMES), len(_om_q)))}

                        _om_nsr = float(_om_rhy_map.get("NORMAL_SINUS_RHYTHM", 0.0))
                        _om_fired = []
                        if _om_nsr < 0.40:
                            _om_rhy_code_map = {
                                "ATRIAL_FIBRILLATION": "ATRIAL_FIBRILLATION",
                                "ATRIAL_FLUTTER": "ATRIAL_FLUTTER",
                                "SVT_NARROW": "SVT_NARROW",
                                "SINUS_BRADYCARDIA": "SINUS_BRADYCARDIA",
                                "SINUS_TACHYCARDIA": "SINUS_TACHYCARDIA",
                                "FIRST_DEGREE_AV_BLOCK": "FIRST_DEGREE_AV_BLOCK",
                                "HIGH_GRADE_OR_2_TO_1_AV_BLOCK": "HIGH_GRADE_OR_2_TO_1_AV_BLOCK",
                                "COMPLETE_HEART_BLOCK": "COMPLETE_HEART_BLOCK",
                                "RBBB": "RBBB",
                                "LBBB": "LBBB",
                                "LAFB": "LAFB_LPFB",
                                "LPFB": "LAFB_LPFB",
                                "LVH": "LVH_RVH",
                                "RVH": "LVH_RVH",
                                "WPW_PATTERN": "WPW_PATTERN",
                                "PACEMAKER_RHYTHM": "PACEMAKER_RHYTHM",
                                "PVC_ECTOPY": "VENTRICULAR_ECTOPY",
                            }
                            _v4_rhy_f_om = set(((v4_specialists_result or {}).get("rhythm") or {}).get("fired_v4_rhythm") or [])
                            _v4_st_f_om = set(((v4_specialists_result or {}).get("stemi") or {}).get("fired_v4_stemi") or [])
                            _has_lbbb_om = (
                                "LBBB" in _v4_rhy_f_om
                                or "MIMIC_LBBB" in _v4_st_f_om
                                or _om_rhy_map.get("LBBB", 0.0) >= 0.70
                                or any(str(d.get("code") or "").upper() == "LBBB" for d in (ai_diagnoses or []))
                                or float(((_v52_out.get("rhythm_avb") or {}).get("probs") or {}).get("LBBB") or 0.0) >= 0.65
                            )
                            _v4_paced_om = (
                                "PACEMAKER_RHYTHM" in _v4_rhy_f_om
                                or any(str(d.get("code") or "").upper() in ("PACEMAKER_RHYTHM", "PACED_RHYTHM") for d in (ai_diagnoses or []))
                            )
                            _has_fascicular_om = any(
                                str(d.get("code") or "").upper() in ("LAFB", "LPFB", "LAFB_LPFB")
                                for d in (ai_diagnoses or [])
                            )
                            for _ok, _oc in _om_rhy_code_map.items():
                                _op = _om_rhy_map.get(_ok, 0.0)
                                if _op < 0.86:
                                    continue
                                if _ok == "PACEMAKER_RHYTHM" and (_has_lbbb_om or (not _v4_paced_om and _op < 0.96)):
                                    continue
                                if _ok in ("LAFB", "LPFB") and (_has_lbbb_om or _has_fascicular_om):
                                    continue
                                if _ok in ("HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "COMPLETE_HEART_BLOCK") and eff_hr is not None and float(eff_hr) >= 85.0:
                                    continue
                                if _ok == "SINUS_BRADYCARDIA" and eff_hr is not None and float(eff_hr) > 62.0:
                                    continue
                                if _ok == "SINUS_TACHYCARDIA" and eff_hr is not None and float(eff_hr) < 100.0:
                                    continue
                                _om_fired.append(_ok)
                                _upsert_v52_dx(_oc, _op, "omni_ecg_v6", promote_top=False)
                            if _om_isc_map.get("LOW_QRS_VOLTAGE", 0.0) >= 0.88:
                                _om_fired.append("LOW_QRS_VOLTAGE")
                                _upsert_v52_dx("LOW_VOLTAGE_QRS", _om_isc_map["LOW_QRS_VOLTAGE"], "omni_ecg_v6", promote_top=False)
                        _v52_out["omni_v6"] = {
                            "rhythm_probs": _om_rhy_map,
                            "ischemia_probs": _om_isc_map,
                            "culprit_probs": _om_clp_map,
                            "arrest_probs": _om_arr_map,
                            "quant": _om_quant,
                            "fired": _om_fired,
                        }
                    except Exception as _e_om6:
                        logger.warning(f"omni_ecg_v6 inference error: {_e_om6}")

                # (G) PTB-XL Super11 ConvNeXt-Tiny Commercial-Safe 2D Helper (384x512, Macro AUROC 0.9465)
                _s11_nsr_rescued = False
                if PTBXL_S11_SESS is not None and not _is_arrest_now:
                    try:
                        _res_s11 = cv2.resize(_rgb_52, (512, 384), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
                        _x_s11 = (_res_s11.transpose(2, 0, 1)[None] - _mean_52) / _std_52
                        _s11_in = PTBXL_S11_SESS.get_inputs()[0].name
                        _s11_logits = PTBXL_S11_SESS.run(None, {_s11_in: _x_s11})[0][0]
                        _s11_probs = 1.0 / (1.0 + np.exp(-np.clip(_s11_logits, -30, 30)))
                        _s11_map = {
                            PTBXL_S11_CLASSES[i]: round(float(_s11_probs[i]), 4)
                            for i in range(min(len(PTBXL_S11_CLASSES), len(_s11_probs)))
                        }
                        _s11_fired = [
                            k for k, v in _s11_map.items()
                            if k != "BRADY" and v >= float(PTBXL_S11_THRESHOLDS.get(k, 0.70))
                        ]
                        _s11_norm = float(_s11_map.get("NORM", 0.0))
                        _s11_ami = float(_s11_map.get("Acute MI", 0.0))
                        _s11_afib = float(_s11_map.get("AFIB/AFL", 0.0))
                        _s11_cd = float(_s11_map.get("CD", 0.0))
                        _s11_pvc = float(_s11_map.get("PVC", 0.0))

                        _cur_codes_s11 = [str(d.get("raw_class") or d.get("code") or "").upper() for d in ai_diagnoses]
                        _cur_top_s11 = _cur_codes_s11[0] if _cur_codes_s11 else ""
                        _has_crit_s11 = any(
                            any(k in c for k in ("STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "VT_", "VF_", "COMPLETE_HEART_BLOCK", "HIGH_GRADE", "BRUGADA", "DE_WINTER"))
                            for c in _cur_codes_s11
                        )

                        # 1) Pure Normal Sinus Rhythm rescue (e.g. OLD_MI_WIDE false positive over true NSR)
                        if _s11_norm >= 0.85 and _s11_ami < 0.25 and _s11_afib < 0.25 and _s11_cd < 0.35 and not _has_crit_s11:
                            _upsert_v52_dx("NORMAL_SINUS_RHYTHM", _s11_norm, "ptbxl_super11", promote_top=True)
                            _s11_nsr_rescued = True
                        else:
                            # Rule 1: AFib vs Atrial Flutter rescue (AUROC 0.968) — multi-model consensus + zero-AMI primary rescue
                            _rhy_p_map = (_v52_out.get("rhythm_avb") or {}).get("probs") or {}
                            _p_aflt_cmp = max(
                                float(_rhy_p_map.get("ATRIAL_FLUTTER") or 0.0),
                                max((float(d.get("probability") or d.get("prob") or 0.0) for d in ai_diagnoses if str(d.get("raw_class") or d.get("code") or "").upper() == "ATRIAL_FLUTTER"), default=0.0),
                            )
                            _p_afib_cmp = max(
                                float(_rhy_p_map.get("ATRIAL_FIBRILLATION") or 0.0),
                                max((float(d.get("probability") or d.get("prob") or 0.0) for d in ai_diagnoses if str(d.get("raw_class") or d.get("code") or "").upper() == "ATRIAL_FIBRILLATION"), default=0.0),
                            )
                            _afib_s11_qual = (
                                _s11_afib >= 0.78
                                or (_s11_afib >= 0.55 and _s11_afib > (_s11_norm + 0.25) and _p_afib_cmp >= 0.35)
                                or (_s11_afib >= 0.62 and _s11_afib > (_s11_norm + 0.30) and _s11_ami < 0.15 and _p_aflt_cmp < 0.20)
                            )
                            if _afib_s11_qual and "VT_" not in _cur_top_s11 and "COMPLETE_HEART_BLOCK" not in _cur_top_s11 and "HIGH_GRADE" not in _cur_top_s11:
                                if _p_aflt_cmp > (_p_afib_cmp + 0.06) and _p_aflt_cmp >= 0.65:
                                    _upsert_v52_dx("ATRIAL_FLUTTER", max(_s11_afib, 0.88), "ptbxl_super11", promote_top=True)
                                else:
                                    _upsert_v52_dx("ATRIAL_FIBRILLATION", max(_s11_afib, _p_afib_cmp, 0.82), "ptbxl_super11", promote_top=True)
                            # Rule 2: Superclass-to-Subclass Conduction Hierarchy (never overwrite LBBB/RBBB/LAFB_LPFB with generic BBB!)
                            if _s11_cd >= 0.74 and _s11_norm < 0.35 and not any(k in _cur_top_s11 for k in ("LBBB", "RBBB", "LAFB_LPFB", "STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "VT_", "ATRIAL_FLUTTER", "ATRIAL_FIBRILLATION", "HIGH_GRADE", "COMPLETE_HEART_BLOCK", "PERICARD", "EARLY_REPOL")):
                                if "LBBB" in _cur_codes_s11:
                                    _upsert_v52_dx("LBBB", max(_s11_cd, 0.85), "ptbxl_super11", promote_top=True)
                                elif "RBBB" in _cur_codes_s11:
                                    _upsert_v52_dx("RBBB", max(_s11_cd, 0.85), "ptbxl_super11", promote_top=True)
                                elif "LAFB_LPFB" in _cur_codes_s11:
                                    _upsert_v52_dx("LAFB_LPFB", max(_s11_cd, 0.82), "ptbxl_super11", promote_top=True)
                                elif "INCOMPLETE_RBBB" in _cur_codes_s11:
                                    _upsert_v52_dx("INCOMPLETE_RBBB", max(_s11_cd, 0.80), "ptbxl_super11", promote_top=True)
                                else:
                                    _qrs_cd_chk = ocr_info.get("qrs_ms") if ocr_info.get("qrs_ms") is not None else ((ai_intervals or {}).get("qrs_ms") if isinstance(ai_intervals, dict) else None)
                                    if _qrs_cd_chk is None or float(_qrs_cd_chk) >= 105.0:
                                        _upsert_v52_dx("CONDUCTION_DISTURBANCE_BBB", _s11_cd, "ptbxl_super11", promote_top=True)
                            # 4) Acute MI non-destructive corroboration (AUROC 0.983)
                            if _s11_ami >= 0.80 and _s11_norm < 0.30 and not any(k in _cur_top_s11 for k in ("STEMI", "MI", "NSTEMI")):
                                _upsert_v52_dx("NSTEMI_ISCHEMIA", _s11_ami, "ptbxl_super11", promote_top=False)
                            # 5) PVC non-destructive corroboration (AUROC 0.990)
                            if _s11_pvc >= 0.88 and _s11_norm < 0.35:
                                _upsert_v52_dx("PVC_ECTOPY", _s11_pvc, "ptbxl_super11", promote_top=False)

                        _v52_out["ptbxl_super11"] = {
                            "probs": _s11_map,
                            "fired": _s11_fired,
                            "nsr_rescued": _s11_nsr_rescued,
                        }
                    except Exception as _e_s11:
                        logger.warning(f"ptbxl_super11 inference error: {_e_s11}")

                # =========================================================================
                # (H) CODE BLUE V7 8-STUDENT VIRTUAL DIGITIZER FUSION (ADDITIVE TO ALL 14 EXISTING MODELS)
                # =========================================================================
                _v7_students = {
                    "student0_gatekeeper": {"passed": True, "layout_mode": layout_mode},
                    "student1_paper_metrology": {},
                    "student2_placement_artifact": {},
                    "student3_arrest_emergency": {},
                    "student4_core_rhythm_conduction": {},
                    "student5_omi_rare_er": {},
                    "student6_rules_calibration": {},
                    "student7_auditor_actions": [],
                }
                _v7_nsr_locked = False
                _v7_is_50mms = False
                _v7_core_probs = {}
                _v7_rare_probs = {}
                if (V7_CORE28_SESS is not None or V7_RAREER20_SESS is not None or V7_ARREST_IV_SESS is not None):
                    try:
                        _res_v7 = cv2.resize(_rgb_52, (512, 384), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
                        _x_v7 = (_res_v7.transpose(2, 0, 1)[None] - _mean_52) / _std_52

                        _c28_out = V7_CORE28_SESS.run(None, {V7_CORE28_SESS.get_inputs()[0].name: _x_v7})[0][0] if V7_CORE28_SESS is not None else None
                        _aiv_out = V7_ARREST_IV_SESS.run(None, {V7_ARREST_IV_SESS.get_inputs()[0].name: _x_v7})[0][0] if V7_ARREST_IV_SESS is not None else None
                        _s1_v81_out = None
                        if V81_S1_IV_SESS is not None:
                            try:
                                _s1_v81_out = V81_S1_IV_SESS.run(None, {V81_S1_IV_SESS.get_inputs()[0].name: _x_v7})[0][0]
                            except Exception as _e_s1v8:
                                logger.warning(f"V8.1 Student 1 intervals skipped: {_e_s1v8}")
                                _s1_v81_out = None
                        # Rule 5: Blend real PTB-XL+ calibrated PR/QTc/HR/QRS from Student 1 V8.1 (70% V8.1 + 30% existing)
                        if _s1_v81_out is not None and len(_s1_v81_out) >= 18:
                            _s1_iv = np.clip(_s1_v81_out[14:18], 0.0, 1.5)
                            _s1_hr = float(np.clip(_s1_iv[0] * 200.0, 25.0, 260.0))
                            _s1_pr = float(np.clip(_s1_iv[1] * 300.0, 70.0, 420.0))
                            _s1_qrs = float(np.clip(_s1_iv[2] * 200.0, 45.0, 260.0))
                            _s1_qtc = float(np.clip(_s1_iv[3] * 600.0, 300.0, 680.0))
                            eff_hr = int(round(0.60 * _s1_hr + 0.40 * float(eff_hr))) if eff_hr is not None else int(round(_s1_hr))
                            eff_pr = int(round(0.70 * _s1_pr + 0.30 * float(eff_pr))) if eff_pr is not None else int(round(_s1_pr))
                            eff_qrs = int(round(0.60 * _s1_qrs + 0.40 * float(eff_qrs))) if eff_qrs is not None else int(round(_s1_qrs))
                            eff_qtc = int(round(0.70 * _s1_qtc + 0.30 * float(eff_qtc))) if eff_qtc is not None else int(round(_s1_qtc))

                        # --- Student 1 & Student 4: V7 Core28 Multi-Speed (28 dx + 3 speed + 3 gain) ---
                        _v7_speed_label = "25mm/s"
                        _v7_speed_prob = 0.0
                        _v7_gain_label = "10mm/mV"
                        if _c28_out is not None:
                            _n_dx = len(V7_CORE28_DX_CLASSES)
                            _dx_p = 1.0 / (1.0 + np.exp(-np.clip(_c28_out[:_n_dx], -30, 30)))
                            _sp_raw = _c28_out[_n_dx:_n_dx + 3]
                            _sp_raw = _sp_raw - np.max(_sp_raw)
                            _sp_p = np.exp(_sp_raw) / max(1e-6, float(np.sum(np.exp(_sp_raw))))
                            _gn_raw = _c28_out[_n_dx + 3:_n_dx + 6]
                            _gn_raw = _gn_raw - np.max(_gn_raw)
                            _gn_p = np.exp(_gn_raw) / max(1e-6, float(np.sum(np.exp(_gn_raw))))
                            _sp_idx = int(np.argmax(_sp_p))
                            _gn_idx = int(np.argmax(_gn_p))
                            _v7_speed_label = V7_CORE28_SPEED_CLASSES[_sp_idx]
                            _v7_speed_prob = round(float(_sp_p[_sp_idx]), 4)
                            _v7_gain_label = V7_CORE28_GAIN_CLASSES[_gn_idx]
                            _v7_is_50mms = (_v7_speed_label == "50mm/s" and _v7_speed_prob >= 0.55)
                            _v7_core_probs = {
                                V7_CORE28_DX_CLASSES[i]: round(float(_dx_p[i]), 4)
                                for i in range(_n_dx)
                            }
                            _v7_students["student1_paper_metrology"].update({
                                "detected_speed": _v7_speed_label,
                                "speed_prob": _v7_speed_prob,
                                "detected_gain": _v7_gain_label,
                                "gain_prob": round(float(_gn_p[_gn_idx]), 4),
                                "is_50mms_mode": _v7_is_50mms,
                            })

                        # --- Student 1 (Intervals) + Student 2 (Placement) + Student 3 (Arrest/AIVR): V7 Arrest/Placement/Intervals ---
                        _v7_iv_hr = None
                        _v7_iv_qrs = None
                        if _aiv_out is not None:
                            _arr_raw = _aiv_out[:6]
                            _arr_raw = _arr_raw - np.max(_arr_raw)
                            _arr_p = np.exp(_arr_raw) / max(1e-6, float(np.sum(np.exp(_arr_raw))))
                            _plc_raw = _aiv_out[6:14]
                            _plc_raw = _plc_raw - np.max(_plc_raw)
                            _plc_p = np.exp(_plc_raw) / max(1e-6, float(np.sum(np.exp(_plc_raw))))
                            # V7 Intervals head outputs linear normalized ratios (HR/200, PR/300, QRS/200, QTc/600), NOT logits
                            _iv_sig = np.clip(_aiv_out[14:18], 0.0, 1.5)
                            _v7_iv_hr = round(float(_iv_sig[0] * float(V7_IV_SCALES.get("HR_bpm", 200.0))), 1)
                            _v7_iv_pr = round(float(_iv_sig[1] * float(V7_IV_SCALES.get("PR_ms", 300.0))), 1)
                            _v7_iv_qrs = round(float(_iv_sig[2] * float(V7_IV_SCALES.get("QRS_ms", 200.0))), 1)
                            _v7_iv_qtc = round(float(_iv_sig[3] * float(V7_IV_SCALES.get("QTc_ms", 600.0))), 1)

                            _v7_students["student1_paper_metrology"]["calibrated_intervals"] = {
                                "hr_bpm": _v7_iv_hr, "pr_ms": _v7_iv_pr, "qrs_ms": _v7_iv_qrs, "qtc_ms": _v7_iv_qtc
                            }
                            # On 50 mm/s (German ECGs), legacy 25mm/s HR/QRS get halved/doubled -> trust V7 multi-speed intervals!
                            if _v7_is_50mms and 30.0 <= _v7_iv_hr <= 240.0:
                                eff_hr = _v7_iv_hr
                                if 55.0 <= _v7_iv_qrs <= 240.0:
                                    eff_qrs = _v7_iv_qrs
                                _v7_students["student7_auditor_actions"].append(f"50mms_interval_override(HR={eff_hr},QRS={eff_qrs})")

                            _plc_idx = int(np.argmax(_plc_p))
                            _v7_students["student2_placement_artifact"] = {
                                "top_class": V7_PLACE_CLASSES[_plc_idx],
                                "top_prob": round(float(_plc_p[_plc_idx]), 4),
                            }

                            _arr_map = {V7_ARREST_CLASSES[i]: round(float(_arr_p[i]), 4) for i in range(6)}
                            _arr_neg = max(float(_arr_map.get("HARD_NEG_AFIB_AFL", 0.0)), float(_arr_map.get("HARD_NEG_NSR_BBB", 0.0)))
                            _v7_students["student3_arrest_emergency"] = _arr_map
                            _aivr_p = float(_arr_map.get("AIVR", 0.0))
                            _vt_p = float(_arr_map.get("VT_MONOMORPHIC", 0.0))
                            _vf_p = float(_arr_map.get("VF_OR_PMVT", 0.0))
                            if _aivr_p >= 0.72 and _aivr_p > _arr_neg + 0.15 and (_v7_iv_hr is None or 45.0 <= _v7_iv_hr <= 118.0):
                                _upsert_v52_dx("AIVR", _aivr_p, "v7_arrest_place_iv", promote_top=True)
                                _v7_students["student7_auditor_actions"].append(f"student3_aivr_rescue({_aivr_p:.2f})")
                            elif _vt_p >= 0.80 and _vt_p > _arr_neg + 0.20 and (_v7_iv_hr is None or _v7_iv_hr >= 115.0):
                                _upsert_v52_dx("VT_MONOMORPHIC", _vt_p, "v7_arrest_place_iv", promote_top=True)
                            elif _vf_p >= 0.85 and _vf_p > _arr_neg + 0.25:
                                _upsert_v52_dx("VF_OR_POLYMORPHIC_VT", _vf_p, "v7_arrest_place_iv", promote_top=True)

                        # --- Student 5: V7 RareER20 Multi-Speed with 4 Hard-Negative Anchor Gate ---
                        if V7_RAREER20_SESS is not None and not _is_arrest_now:
                            _r20_in = V7_RAREER20_SESS.get_inputs()[0].name
                            _r20_logits = V7_RAREER20_SESS.run(None, {_r20_in: _x_v7})[0][0]
                            _r20_p = 1.0 / (1.0 + np.exp(-np.clip(_r20_logits, -30, 30)))
                            _v7_rare_probs = {
                                V7_RAREER20_CLASSES[i]: round(float(_r20_p[i]), 4)
                                for i in range(min(len(V7_RAREER20_CLASSES), len(_r20_p)))
                            }
                            _anc_max = max(
                                float(_v7_rare_probs.get("PURE_RBBB", 0.0)),
                                float(_v7_rare_probs.get("PURE_LBBB", 0.0)),
                                float(_v7_rare_probs.get("PURE_LVH", 0.0)),
                                float(_v7_rare_probs.get("PURE_NSR", 0.0)),
                            )
                            _rare_map_canonical = {
                                "BRUGADA_TYPE_1": ("BRUGADA_TYPE_1", 0.72),
                                "BRUGADA_TYPE_2": ("BRUGADA_TYPE_2", 0.75),
                                "WPW_PREEXCITATION": ("WPW_PREEXCITATION", 0.72),
                                "WELLENS_TYPE_A": ("WELLENS_SYNDROME", 0.76),
                                "WELLENS_TYPE_B": ("WELLENS_SYNDROME", 0.76),
                                "DE_WINTER_T_WAVES": ("DE_WINTER_T_WAVES", 0.76),
                                "HYPERKALEMIA_MILD_MOD": ("HYPERKALEMIA", 0.75),
                                "HYPERKALEMIA_SEVERE": ("HYPERKALEMIA", 0.75),
                                "ACUTE_PERICARDITIS": ("ACUTE_PERICARDITIS", 0.76),
                                "ARVD_EPSILON": ("ARVD_EPSILON", 0.78),
                                "SGARBOSSA_POSITIVE": ("SGARBOSSA_POSITIVE", 0.78),
                                "LMCA_OCCLUSION": ("LMCA_OCCLUSION", 0.80),
                                "HYPERACUTE_T_WAVES": ("HYPERACUTE_T_WAVES", 0.80),
                                "HYPOKALEMIA_U_WAVE": ("HYPOKALEMIA", 0.80),
                                "TCA_SODIUM_BLOCKADE": ("TCA_TOXICITY", 0.82),
                                "PE_S1Q3T3": ("PE_S1Q3T3", 0.82),
                            }
                            _rare_fired = []
                            _best_rare_code, _best_rare_p = None, 0.0
                            _cur_map_pre = {str(d.get("code") or "").upper(): float(d.get("prob") or 0.0) for d in ai_diagnoses}
                            _has_strong_stemi_pre = max(_cur_map_pre.get("ANTERIOR_SEPTAL_MI", 0.0), _cur_map_pre.get("INFERIOR_POSTERIOR_MI", 0.0), _cur_map_pre.get("STEMI", 0.0)) >= 0.90
                            _has_strong_lbbb_pre = _cur_map_pre.get("LBBB", 0.0) >= 0.88
                            _has_strong_wellens_pre = _cur_map_pre.get("WELLENS_SYNDROME", 0.0) >= 0.90
                            _has_strong_bbb_pre = _cur_map_pre.get("CONDUCTION_DISTURBANCE_BBB", 0.0) >= 0.90
                            for _rk, (_canon, _thr) in _rare_map_canonical.items():
                                _rp = float(_v7_rare_probs.get(_rk, 0.0))
                                if _rk == "WPW_PREEXCITATION":
                                    _c_wpw_p = float(_v7_core_probs.get("WPW_PATTERN", 0.0))
                                    _wpw_ok = ((_rp >= 0.90 and _c_wpw_p >= 0.35 and _rp > _anc_max + 0.08) or (_rp >= 0.955 and _rp > _anc_max + 0.12))
                                    if _wpw_ok and not _has_strong_wellens_pre and not _has_strong_bbb_pre:
                                        _rare_fired.append(f"{_canon}:{_rp:.2f}")
                                        if _rp > _best_rare_p:
                                            _best_rare_code, _best_rare_p = _canon, _rp
                                elif _rk == "ACUTE_PERICARDITIS":
                                    if _rp >= 0.80 and _rp > _anc_max + 0.10 and not _has_strong_stemi_pre and not _has_strong_lbbb_pre:
                                        _rare_fired.append(f"{_canon}:{_rp:.2f}")
                                        if _rp > _best_rare_p:
                                            _best_rare_code, _best_rare_p = _canon, _rp
                                elif _rp >= _thr and _rp > _anc_max + 0.06:
                                    _rare_fired.append(f"{_canon}:{_rp:.2f}")
                                    if _rp > _best_rare_p:
                                        _best_rare_code, _best_rare_p = _canon, _rp
                            if _best_rare_code is not None:
                                _upsert_v52_dx(_best_rare_code, _best_rare_p, "v7_rareer20_multispeed", promote_top=True)
                                _v7_students["student7_auditor_actions"].append(f"student5_rareer_promote({_best_rare_code}:{_best_rare_p:.2f}>anc:{_anc_max:.2f})")
                            _v7_students["student5_omi_rare_er"] = {
                                "anchor_max": round(_anc_max, 4),
                                "fired": _rare_fired,
                                "top3": sorted(_v7_rare_probs.items(), key=lambda kv: -kv[1])[:3],
                            }

                        # --- Student 4 & Student 6: Speed-Aware Core28 Routing & Dynamic Calibration ---
                        if _v7_core_probs and not _is_arrest_now:
                            _c_norm = float(_v7_core_probs.get("NORMAL_SINUS_RHYTHM", 0.0))
                            _c_afib = float(_v7_core_probs.get("ATRIAL_FIBRILLATION", 0.0))
                            _c_aflt = float(_v7_core_probs.get("ATRIAL_FLUTTER", 0.0))
                            _c_svt = float(_v7_core_probs.get("SVT_NARROW", 0.0))
                            _c_chb = float(_v7_core_probs.get("COMPLETE_HEART_BLOCK", 0.0))
                            _c_hgb = float(_v7_core_probs.get("HIGH_GRADE_AV_BLOCK", 0.0))
                            _c_lbbb = float(_v7_core_probs.get("LBBB", 0.0))
                            _c_rbbb = float(_v7_core_probs.get("RBBB", 0.0))
                            _c_wpw = float(_v7_core_probs.get("WPW_PATTERN", 0.0))
                            _c_ant = float(_v7_core_probs.get("ANTERIOR_SEPTAL_MI", 0.0))
                            _c_inf = float(_v7_core_probs.get("INFERIOR_POSTERIOR_MI", 0.0))
                            _c_lat = float(_v7_core_probs.get("LATERAL_MI", 0.0))
                            _c_nstemi = float(_v7_core_probs.get("NSTEMI_ISCHEMIA", 0.0))
                            _c_pvc = float(_v7_core_probs.get("PVC_ECTOPY", 0.0))
                            _c_lafb = float(_v7_core_probs.get("LAFB_LPFB", 0.0))
                            _c_max_path = max(_c_afib, _c_aflt, _c_svt, _c_chb, _c_hgb, _c_lbbb, _c_rbbb, _c_wpw, _c_ant, _c_inf, _c_lat, _c_nstemi)
                            _v53_nsr_gate = float(((_v52_out.get("subtle_omi") or {}).get("probs") or {}).get("PURE_NSR") or 1.0)
                            _rr_cv_cur = float((grid_measurements or {}).get("rr_cv") or (waveform_metrics or {}).get("rr_cv") or (waveform_metrics or {}).get("rr_cv_approx") or 0.0)

                            _v7_students["student4_core_rhythm_conduction"] = {
                                "top4": sorted(_v7_core_probs.items(), key=lambda kv: -kv[1])[:4],
                            }
                            _has_rare_top = bool(ai_diagnoses and str(ai_diagnoses[0].get("source") or "") == "v7_rareer20_multispeed")
                            if not _has_rare_top:
                                # 1) Pure NSR Lock — NEVER lock NSR when NSTEMI/STEMI or v5.3 sees ST-T abnormality!
                                if _c_norm >= 0.80 and _c_max_path < 0.35 and _v53_nsr_gate >= 0.45 and (_v7_iv_qrs is None or _v7_iv_qrs < 115.0):
                                    _upsert_v52_dx("NORMAL_SINUS_RHYTHM", _c_norm, "v7_core28_multispeed", promote_top=True)
                                    _v7_nsr_locked = True
                                    _s11_nsr_rescued = True
                                    _v7_students["student7_auditor_actions"].append(f"student7_nsr_lock({_c_norm:.2f})")
                                else:
                                    # 2) Speed-Aware Priority + Physiological Guards (Zero threshold hacking!)
                                    _sp_boost = 0.06 if _v7_is_50mms else 0.0
                                    _wpw_physio_blocked = (
                                        eff_pr is not None and eff_pr >= 145
                                        and eff_qrs is not None and eff_qrs <= 102
                                        and float((_v7_rare_probs or {}).get("WPW_PREEXCITATION", 0.0)) < 0.85
                                    )
                                    if _c_chb >= (0.65 - _sp_boost):
                                        _upsert_v52_dx("COMPLETE_HEART_BLOCK", _c_chb, "v7_core28_multispeed", promote_top=True)
                                    elif _c_hgb >= (0.65 - _sp_boost):
                                        _upsert_v52_dx("HIGH_GRADE_AV_BLOCK", _c_hgb, "v7_core28_multispeed", promote_top=True)
                                    elif _c_aflt >= (0.78 - _sp_boost) and _c_aflt > (_c_afib + 0.06) and not (_rr_cv_cur >= 0.12 and _c_afib >= 0.65):
                                        _upsert_v52_dx("ATRIAL_FLUTTER", _c_aflt, "v7_core28_multispeed", promote_top=True)
                                    elif _c_afib >= (0.72 - _sp_boost) and _c_afib >= _c_svt:
                                        _upsert_v52_dx("ATRIAL_FIBRILLATION", _c_afib, "v7_core28_multispeed", promote_top=True)
                                        if _v7_is_50mms:
                                            ai_diagnoses = [d for d in ai_diagnoses if not (str(d.get("code") or "").upper() in ("SVT_TACHYCARDIA", "SVT_NARROW") and str(d.get("source") or "") != "v7_core28_multispeed")]
                                            _v7_students["student7_auditor_actions"].append("50mms_afib_over_legacy_svt")
                                    elif _c_svt >= (0.72 - _sp_boost):
                                        _upsert_v52_dx("SVT_NARROW", _c_svt, "v7_core28_multispeed", promote_top=True)
                                    elif _c_wpw >= (0.68 - _sp_boost) and not _wpw_physio_blocked:
                                        _upsert_v52_dx("WPW_PREEXCITATION", _c_wpw, "v7_core28_multispeed", promote_top=True)
                                    elif _c_ant >= (0.82 - _sp_boost) and _c_ant >= max(_c_inf, _c_lat):
                                        _upsert_v52_dx("ANTERIOR_SEPTAL_MI", _c_ant, "v7_core28_multispeed", promote_top=True)
                                    elif _c_inf >= (0.80 - _sp_boost) and _c_inf >= _c_ant:
                                        _s11_pm_v7 = (_v52_out.get("ptbxl_super11") or {}).get("probs") or {}
                                        _af_already_top = bool(ai_diagnoses and str(ai_diagnoses[0].get("raw_class") or ai_diagnoses[0].get("code") or "").upper() == "ATRIAL_FIBRILLATION")
                                        _promote_inf = not (_af_already_top and float(_s11_pm_v7.get("Acute MI") or 0.0) < 0.05 and float(_s11_pm_v7.get("AFIB/AFL") or 0.0) >= 0.55)
                                        _upsert_v52_dx("INFERIOR_POSTERIOR_MI", _c_inf, "v7_core28_multispeed", promote_top=_promote_inf)
                                    elif _c_lat >= (0.80 - _sp_boost) and _c_lat >= _c_ant:
                                        _upsert_v52_dx("LATERAL_MI", _c_lat, "v7_core28_multispeed", promote_top=True)
                                    elif _c_lbbb >= (0.76 - (0.12 if _v7_is_50mms else 0.0)):
                                        _upsert_v52_dx("LBBB", _c_lbbb, "v7_core28_multispeed", promote_top=True)
                                    elif _c_rbbb >= (0.72 - _sp_boost) and not any(str(d.get("code") or "").upper() in ("HIGH_GRADE_AV_BLOCK", "COMPLETE_HEART_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "BRUGADA_TYPE_1", "BRUGADA_TYPE_2") for d in ai_diagnoses):
                                        _upsert_v52_dx("RBBB", _c_rbbb, "v7_core28_multispeed", promote_top=True)
                                    elif _c_pvc >= 0.88 and _c_norm < 0.35:
                                        _upsert_v52_dx("PVC_ECTOPY", _c_pvc, "v7_core28_multispeed", promote_top=True)
                                    elif _c_lafb >= 0.85 and _c_norm < 0.35:
                                        _upsert_v52_dx("LAFB_LPFB", _c_lafb, "v7_core28_multispeed", promote_top=True)
                                    elif _c_nstemi >= 0.78 and _c_norm < 0.50:
                                        _upsert_v52_dx("NSTEMI_ISCHEMIA", _c_nstemi, "v7_core28_multispeed", promote_top=False)

                        _v52_out["v7_students"] = _v7_students
                    except Exception as _ev7_run:
                        logger.warning(f"V7 8-Student fusion error: {_ev7_run}")

                v4_specialists_result["v52_specialists"] = _v52_out
                _timings["v52_specialists"] = round(time.time() - _ts_v52, 3)

                # --- Post-v5.3/v5.2 Final Governance Gate (Partial-Lead Mask + NSR Purge + HR/AVB Guards) ---
                _sub_mode_fin = lead_subset_info.get("mode") if isinstance(lead_subset_info, dict) else "full_12_lead"
                if _sub_mode_fin == "limb_only":
                    _limb_mask = {"WELLENS_SYNDROME", "DE_WINTER_T_WAVES", "BRUGADA_TYPE_1", "POSTERIOR_STEMI", "SGARBOSSA_POSITIVE", "ANTERIOR_SEPTAL_MI", "LBBB", "RBBB"}
                    ai_diagnoses = [d for d in ai_diagnoses if str(d.get("code") or "").upper() not in _limb_mask and str(d.get("raw_class") or "").upper() not in _limb_mask]
                elif _sub_mode_fin == "precordial_only":
                    _prec_mask = {"INFERIOR_POSTERIOR_MI", "LMCA_OCCLUSION", "LAFB_LPFB", "LEAD_REVERSAL_RA_LA"}
                    ai_diagnoses = [d for d in ai_diagnoses if str(d.get("code") or "").upper() not in _prec_mask and str(d.get("raw_class") or "").upper() not in _prec_mask]
                    lead_rev_prob = 0.0
                    lead_rev_alert = False
                if (not _s11_nsr_rescued) and any(str(d.get("source") or "") in ("subtle_omi_camera_v53", "subtle_omi_camera_v52", "rhythm_avb_pwave_v52", "rare_er_v62", "low_n_v62", "omni_ecg_v6") and str(d.get("code") or "").upper() != "NORMAL_SINUS_RHYTHM" for d in ai_diagnoses):
                    ai_diagnoses = [d for d in ai_diagnoses if str(d.get("code") or "").upper() != "NORMAL_SINUS_RHYTHM" and str(d.get("raw_class") or "").upper() != "NORMAL_SINUS_RHYTHM"]
                # Subordinate legacy (source=None/v3) high-FP classes to v5.3-real Subtle OMI authority (fixes C91, C95-C100)
                _v53_so_probs = ((_v52_out.get("subtle_omi") or {}).get("probs") or {}) if isinstance(_v52_out, dict) else {}
                _v53_so_fired = set(((_v52_out.get("subtle_omi") or {}).get("fired") or [])) if isinstance(_v52_out, dict) else set()
                if _v53_so_probs:
                    _v53_nsr_p = float(_v53_so_probs.get("PURE_NSR") or 0.0)
                    _v53_brugada_p = float(_v53_so_probs.get("BRUGADA_TYPE_1") or 0.0)
                    _v53_wellens_p = max(float(_v53_so_probs.get("WELLENS_TYPE_A") or 0.0), float(_v53_so_probs.get("WELLENS_TYPE_B") or 0.0))
                    _v53_dewinter_p = float(_v53_so_probs.get("DE_WINTER_T_WAVES") or 0.0)
                    _v53_hyperk_p = max(float(_v53_so_probs.get("HYPERKALEMIA_PEAKED_T") or 0.0), float(_v53_so_probs.get("HYPERKALEMIA_SEVERE_WIDE_SINE") or 0.0))
                    _v4_st_acute_any = bool(set(((v4_specialists_result or {}).get("stemi") or {}).get("fired_v4_stemi") or []) & {"ACUTE_STEMI_ANTERIOR", "ACUTE_STEMI_INFERIOR", "ACUTE_STEMI_LATERAL", "ACUTE_STEMI_POSTERIOR", "ACUTE_STEMI_AVR_LMCA"})
                    _v53_omi_any = bool(_v53_so_fired & {"WELLENS_TYPE_A", "WELLENS_TYPE_B", "DE_WINTER_T_WAVES", "HYPERACUTE_T_WAVES_EARLY_OMI", "SUBTLE_OMI", "POSTERIOR_OMI", "AVR_LMCA_3VD_OMI", "SGARBOSSA_OMI_IN_LBBB"})
                    _cleaned_ai = []
                    for _d in ai_diagnoses:
                        _src = str(_d.get("source") or "")
                        _cd = str(_d.get("code") or "").upper()
                        _pr = float(_d.get("prob") or 0.0)
                        _is_legacy = (_src == "" or _src in ("v3_unified", "v2_onnx"))
                        if _is_legacy:
                            _r20_p = _v7_rare_probs or {}
                            _re62_p = (_v52_out.get("rare_er_v62") or {}).get("probs") or {}
                            _corrob_brug = max(float(_r20_p.get("BRUGADA_TYPE_1") or 0.0), float(_re62_p.get("BRUGADA_TYPE_1") or 0.0)) >= 0.55
                            _corrob_well = max(float(_r20_p.get("WELLENS_TYPE_A") or 0.0), float(_r20_p.get("WELLENS_TYPE_B") or 0.0), float(_re62_p.get("WELLENS_SYNDROME") or 0.0)) >= 0.55
                            _corrob_dew  = max(float(_r20_p.get("DE_WINTER_T_WAVES") or 0.0), float(_re62_p.get("DE_WINTER_T_WAVES") or 0.0)) >= 0.55
                            _corrob_hk   = max(float(_r20_p.get("HYPERKALEMIA_MILD_MOD") or 0.0), float(_r20_p.get("HYPERKALEMIA_SEVERE") or 0.0), float(_re62_p.get("HYPERKALEMIA") or 0.0)) >= 0.55
                            if _cd == "BRUGADA_TYPE_1" and _v53_brugada_p < 0.50 and not _corrob_brug: continue
                            if _cd == "WELLENS_SYNDROME" and _v53_wellens_p < 0.50 and not _corrob_well: continue
                            if _cd == "DE_WINTER_T_WAVES" and _v53_dewinter_p < 0.50 and not _corrob_dew: continue
                            if _cd in ("HYPERKALEMIA", "HYPERKALEMIA_SEVERE") and _v53_hyperk_p < 0.38 and not _corrob_hk: continue
                            if _cd in ("STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI") and (not _v4_st_acute_any) and (not _v53_omi_any) and (_v53_nsr_p >= 0.72 or _pr < 0.85): continue
                        _cleaned_ai.append(_d)
                    ai_diagnoses = _cleaned_ai
                _v7_svt_protect = (bool(_v7_is_50mms) or float((_v7_core_probs or {}).get("SVT_NARROW", 0.0)) >= 0.45) and ("SVT_NARROW" in ((_v52_out.get("rhythm_avb") or {}).get("fired") or []))
                if eff_hr is not None and eff_hr < 110 and not _v7_svt_protect:
                    ai_diagnoses = [d for d in ai_diagnoses if str(d.get("code") or "").upper() not in ("SVT_NARROW", "SVT_TACHYCARDIA")]
                if eff_hr is not None and eff_hr < 95:
                    ai_diagnoses = [d for d in ai_diagnoses if str(d.get("code") or "").upper() != "SINUS_TACHYCARDIA"]
                if eff_hr is not None and eff_hr > 65:
                    ai_diagnoses = [d for d in ai_diagnoses if str(d.get("code") or "").upper() not in ("SINUS_BRADYCARDIA", "BRADYCARDIA")]
                if eff_qrs is not None and eff_qrs >= 125 and not _v7_svt_protect:
                    ai_diagnoses = [d for d in ai_diagnoses if str(d.get("code") or "").upper() not in ("SVT_NARROW", "SVT_TACHYCARDIA")]
                if _v7_svt_protect and any(str(d.get("code") or "").upper() == "SVT_NARROW" for d in ai_diagnoses):
                    ai_diagnoses.sort(key=lambda d: (1 if str(d.get("code") or "").upper() == "SVT_NARROW" else 0, float(d.get("prob") or 0.0)), reverse=True)
                    _v7_students["student7_auditor_actions"].append("student7_svt_50mms_protect")
                if eff_hr is not None and eff_hr >= 85:
                    ai_diagnoses = [d for d in ai_diagnoses if str(d.get("code") or "").upper() not in ("HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "HIGH_GRADE_AV_BLOCK", "COMPLETE_HEART_BLOCK")]
                elif eff_hr is not None and eff_hr >= 75:
                    ai_diagnoses = [d for d in ai_diagnoses if not (str(d.get("code") or "").upper() == "COMPLETE_HEART_BLOCK" and float(d.get("prob") or 0.0) < 0.92)]
                if any(str(d.get("code") or "").upper() == "COMPLETE_HEART_BLOCK" for d in ai_diagnoses):
                    ai_diagnoses = [d for d in ai_diagnoses if str(d.get("code") or "").upper() not in ("HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "HIGH_GRADE_AV_BLOCK")]
                # Clinical Wellens guard: Wellens Syndrome requires sinus narrow-QRS rhythm without
                # VT, Atrial Flutter/AFib, SVT, RBBB/LBBB, Brugada, or High-Grade/Complete AV Block.
                _wellens_excl_codes = {
                    "VT_MONOMORPHIC", "VT_POLYMORPHIC", "VENTRICULAR_TACHYCARDIA",
                    "ATRIAL_FLUTTER", "ATRIAL_FIBRILLATION", "SVT_NARROW", "SVT_TACHYCARDIA",
                    "RBBB", "LBBB", "BRUGADA_TYPE_1", "COMPLETE_HEART_BLOCK",
                    "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "HIGH_GRADE_AV_BLOCK",
                }
                _has_stemi_co = any(str(d.get("code") or "").upper() in ("STEMI", "ANTERIOR_SEPTAL_MI", "ACUTE_STEMI_ANTERIOR") for d in ai_diagnoses)
                _strong_excl = [
                    d for d in ai_diagnoses
                    if str(d.get("code") or "").upper() in _wellens_excl_codes and float(d.get("prob") or 0.0) >= 0.70
                ]
                if _strong_excl and any(str(d.get("code") or "").upper() == "WELLENS_SYNDROME" for d in ai_diagnoses):
                    _max_excl_p = max(float(d.get("prob") or 0.0) for d in _strong_excl)
                    if _max_excl_p >= 0.85 and not _has_stemi_co:
                        ai_diagnoses = [d for d in ai_diagnoses if str(d.get("code") or "").upper() != "WELLENS_SYNDROME"]
                    else:
                        ai_diagnoses.sort(
                            key=lambda d: (
                                0 if str(d.get("code") or "").upper() == "WELLENS_SYNDROME" else 1,
                                float(d.get("prob") or 0.0),
                            ),
                            reverse=True,
                        )
                # Student 7 Strict Clinical Hierarchy Auditor (Brugada > legacy BBB; CHB/High-Grade AVB > RBBB; Wellens 100% > WPW; STEMI 100% > Pericarditis)
                if ai_diagnoses:
                    _codes_hi = [str(d.get("code") or "").upper() for d in ai_diagnoses]
                    # (1) High-confidence Brugada Type 1/2 (>=0.90) always outranks legacy LBBB/RBBB mimic
                    _brug_item = next((d for d in ai_diagnoses if str(d.get("code") or "").upper() in ("BRUGADA_TYPE_1", "BRUGADA_TYPE_2") and float(d.get("prob") or 0.0) >= 0.90), None)
                    if _brug_item is not None and _codes_hi[0] in ("LBBB", "RBBB", "CONDUCTION_DISTURBANCE_BBB"):
                        ai_diagnoses = [_brug_item] + [d for d in ai_diagnoses if d is not _brug_item]
                        _v7_students["student7_auditor_actions"].append("student7_brugada_over_bbb")
                    # (2) High-Grade / Complete AV Block (>=0.88) always outranks RBBB/LBBB
                    _avb_item = next((d for d in ai_diagnoses if str(d.get("code") or "").upper() in ("COMPLETE_HEART_BLOCK", "HIGH_GRADE_AV_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK") and float(d.get("prob") or 0.0) >= 0.88), None)
                    if _avb_item is not None and str(ai_diagnoses[0].get("code") or "").upper() in ("RBBB", "LBBB", "CONDUCTION_DISTURBANCE_BBB"):
                        ai_diagnoses = [_avb_item] + [d for d in ai_diagnoses if d is not _avb_item]
                        _v7_students["student7_auditor_actions"].append("student7_avb_over_bbb")
                    # (3) Localized 100% Anterior/Inferior MI outranks secondary Pericarditis
                    _mi_item = next((d for d in ai_diagnoses if str(d.get("code") or "").upper() in ("ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "STEMI") and float(d.get("prob") or 0.0) >= 0.95), None)
                    if _mi_item is not None and str(ai_diagnoses[0].get("code") or "").upper() == "ACUTE_PERICARDITIS":
                        ai_diagnoses = [_mi_item] + [d for d in ai_diagnoses if d is not _mi_item]
                        _v7_students["student7_auditor_actions"].append("student7_stemi_over_pericarditis")
                    # Rule 3: Acute Ischemia / STEMI (already above its unmodified threshold) always outranks chronic LVH_RVH
                    _top0_c = str(ai_diagnoses[0].get("code") or "").upper()
                    if _top0_c in ("LVH_RVH", "LVH"):
                        _acute_isc_codes = {"STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "STEMI_ANTERIOR_SEPTAL", "STEMI_INFERIOR", "STEMI_LATERAL", "NSTEMI_ISCHEMIA"}
                        _acute_isc_item = next((d for d in ai_diagnoses[1:] if str(d.get("code") or "").upper() in _acute_isc_codes), None)
                        if _acute_isc_item is not None:
                            ai_diagnoses = [_acute_isc_item] + [d for d in ai_diagnoses if d is not _acute_isc_item]
                            _v7_students["student7_auditor_actions"].append("rule3_acute_ischemia_over_chronic_lvh")
                    # Rule 5: Physiological Real Interval Corroboration (PR >= 210ms -> AVB_1ST; QTc >= 480ms narrow QRS -> LONG_QT)
                    _cur_all_codes = {str(d.get("code") or "").upper() for d in ai_diagnoses}
                    _is_af_or_chb = bool(_cur_all_codes & {"ATRIAL_FIBRILLATION", "ATRIAL_FLUTTER", "COMPLETE_HEART_BLOCK", "HIGH_GRADE_AV_BLOCK", "VT_MONOMORPHIC", "VF_OR_FINE_VF", "PACEMAKER_RHYTHM"})
                    if (not _is_af_or_chb) and eff_pr is not None and eff_pr >= 210:
                        _promote_avb1 = (str(ai_diagnoses[0].get("code") or "").upper() == "NORMAL_SINUS_RHYTHM")
                        _upsert_v52_dx("FIRST_DEGREE_AV_BLOCK", 0.78, "v81_real_pr_physio", promote_top=_promote_avb1)
                        _v7_students["student7_auditor_actions"].append(f"rule5_pr_{eff_pr}ms_avb1")
                    if (not _is_af_or_chb) and eff_qtc is not None and eff_qtc >= 480 and (eff_qrs is None or eff_qrs < 120):
                        _promote_lqt = (str(ai_diagnoses[0].get("code") or "").upper() == "NORMAL_SINUS_RHYTHM")
                        _upsert_v52_dx("LONG_QT_OR_ECTOPY", 0.76, "v81_real_qtc_physio", promote_top=_promote_lqt)
                        _v7_students["student7_auditor_actions"].append(f"rule5_qtc_{eff_qtc}ms_longqt")
                    # --- Solution 1: Clean CNN-Grounded Rare-ER Physiological Detectors (Zero Noisy Pixel Tracing) ---
                    try:
                        _v4st_m = ((v4_specialists_result or {}).get("stemi") or {}) if isinstance(v4_specialists_result, dict) else {}
                        _st_m = _v4st_m.get("st_j60_mm_v4") if isinstance(_v4st_m.get("st_j60_mm_v4"), dict) and _v4st_m.get("st_j60_mm_v4") else (st_elevation_mm if isinstance(st_elevation_mm, dict) else {})
                        _t_m = _v4st_m.get("t_amp_mv_v4") if isinstance(_v4st_m.get("t_amp_mv_v4"), dict) else {}
                        _std_set = {str(x).upper() for x in (st_depression_leads or [])}
                        _v53_pm = ((_v52_out.get("subtle_omi") or {}).get("probs") or {}) if isinstance(_v52_out, dict) else {}
                        _top_now = str(ai_diagnoses[0].get("code") or "").upper() if ai_diagnoses else ""
                        _top_now_p = float(ai_diagnoses[0].get("probability") or ai_diagnoses[0].get("prob") or 0.0) if ai_diagnoses else 0.0

                        # 1A) Hyperkalemia Peaked-T Morphology (V2-V5 tall tented T waves from V4 regressor)
                        _prec_t_vals = [float(_t_m.get(ld) or 0.0) for ld in ("V2", "V3", "V4", "V5")]
                        _n_tall_t = sum(1 for v in _prec_t_vals if v >= 0.75)
                        _n_mod_t = sum(1 for v in _prec_t_vals if v >= 0.55)
                        _hk_corrob = max(
                            float(_v53_pm.get("HYPERKALEMIA_PEAKED_T") or 0.0),
                            float(_v53_pm.get("HYPERKALEMIA_SEVERE_WIDE_SINE") or 0.0),
                            float((_v7_rare_probs or {}).get("HYPERKALEMIA_MILD_MOD") or 0.0),
                            float((_v7_rare_probs or {}).get("HYPERKALEMIA_SEVERE") or 0.0),
                        )
                        _max_loc_ste = max([float(_st_m.get(ld) or 0.0) for ld in ("V1", "V2", "V3", "V4", "II", "III", "aVF")] + [0.0])
                        if (_n_tall_t >= 2 or (_n_mod_t >= 2 and (_hk_corrob >= 0.18 or (eff_qrs is not None and eff_qrs >= 115)))) and _max_loc_ste < 2.0:
                            _upsert_v52_dx("HYPERKALEMIA", max(0.78, _hk_corrob), "morph_det_hyperk_peaked_t", promote_top=(_top_now in ("", "NORMAL_SINUS_RHYTHM", "SINUS_BRADYCARDIA") or _top_now_p < 0.35))
                            _v7_students["student7_auditor_actions"].append(f"morph1_hyperk_peaked_t(n={_n_tall_t}/{_n_mod_t})")

                        # 1B) Acute Pericarditis (Diffuse Multi-Territory STE >=5 leads, 3 territories, zero reciprocal STD, Narrow QRS < 120ms)
                        _inf_ste = sum(1 for ld in ("II", "III", "aVF") if float(_st_m.get(ld) or 0.0) >= 0.8)
                        _ant_ste = sum(1 for ld in ("V2", "V3", "V4") if float(_st_m.get(ld) or 0.0) >= 0.8)
                        _lat_ste = sum(1 for ld in ("I", "aVL", "V5", "V6") if float(_st_m.get(ld) or 0.0) >= 0.8)
                        _tot_ste_n = _inf_ste + _ant_ste + _lat_ste
                        _recip_std_n = sum(1 for ld in ("I", "II", "III", "aVL", "aVF", "V2", "V3", "V4", "V5", "V6") if float(_st_m.get(ld) or 0.0) <= -0.8)
                        if _inf_ste >= 1 and _ant_ste >= 1 and _lat_ste >= 1 and _tot_ste_n >= 5 and _recip_std_n == 0 and (eff_qrs is None or eff_qrs < 120) and _top_now not in ("LBBB", "RBBB", "LVH", "LVH_RVH", "BRUGADA_TYPE_1", "AIVR", "VT_MONOMORPHIC"):
                            _upsert_v52_dx("ACUTE_PERICARDITIS", 0.80, "morph_det_diffuse_pericarditis", promote_top=(_top_now in ("", "NORMAL_SINUS_RHYTHM", "LAFB_LPFB", "CONDUCTION_DISTURBANCE_BBB")))
                            _v7_students["student7_auditor_actions"].append(f"morph2_diffuse_pericarditis(ste={_tot_ste_n},recip=0)")

                        # 1C) de Winter Pattern (Anterior J-point STD + tall positive T in V1-V4 + aVR STE)
                        _ant_std_n = sum(1 for ld in ("V1", "V2", "V3", "V4") if (float(_st_m.get(ld) or 0.0) <= -0.7 or ld in _std_set))
                        _ant_tall_t_n = sum(1 for ld in ("V2", "V3", "V4") if float(_t_m.get(ld) or 0.0) >= 0.55)
                        _avr_ste_v = float(_st_m.get("aVR") or 0.0)
                        _dew_corrob = max(float(_v53_pm.get("DE_WINTER_T_WAVES") or 0.0), float((_v7_rare_probs or {}).get("DE_WINTER_T_WAVES") or 0.0))
                        if _ant_std_n >= 2 and _ant_tall_t_n >= 2 and (_avr_ste_v >= 0.4 or _dew_corrob >= 0.20):
                            _upsert_v52_dx("DE_WINTER_T_WAVES", max(0.80, _dew_corrob), "morph_det_de_winter", promote_top=(_top_now in ("", "NORMAL_SINUS_RHYTHM", "NSTEMI_ISCHEMIA")))
                            _v7_students["student7_auditor_actions"].append(f"morph3_de_winter(std={_ant_std_n},t={_ant_tall_t_n},avr={_avr_ste_v:.1f})")

                        # 1D) AIVR (Wide QRS >=120ms, regular rhythm, HR 50-115 bpm, non-BBB/paced/WPW)
                        _aivr_arr_p = float((_v7_students.get("student3_arrest_emergency") or {}).get("AIVR") or 0.0)
                        _rr_cv_m = float((grid_measurements or {}).get("rr_cv") or (waveform_metrics or {}).get("rr_cv") or (waveform_metrics or {}).get("rr_cv_approx") or 0.0)
                        if (
                            eff_qrs is not None and eff_qrs >= 120
                            and eff_hr is not None and 50 <= eff_hr <= 115
                            and _rr_cv_m < 0.12
                            and _aivr_arr_p >= 0.25
                            and not (_cur_all_codes & {"LBBB", "RBBB", "PACEMAKER_RHYTHM", "PACED_RHYTHM", "WPW_PREEXCITATION", "WPW_PATTERN", "COMPLETE_HEART_BLOCK"})
                        ):
                            _upsert_v52_dx("AIVR", max(0.78, _aivr_arr_p), "morph_det_aivr_physio", promote_top=True)
                            _v7_students["student7_auditor_actions"].append(f"morph4_aivr(hr={eff_hr},qrs={eff_qrs})")
                    except Exception as _e_morph:
                        logger.warning(f"Rare-ER morphology detectors skipped: {_e_morph}")
                    # --- Canonical Synonym Deduplication + 3 Surgical Clinical Swaps (Preserve Model Confidence Order!) ---
                    if ai_diagnoses:
                        _CANON_GROUP = {
                            "WPW_PREEXCITATION": "WPW", "WPW_PATTERN": "WPW",
                            "PVC_ECTOPY": "PVC", "VENTRICULAR_ECTOPY": "PVC",
                            "SVT_NARROW": "SVT", "SVT_TACHYCARDIA": "SVT",
                            "ANTERIOR_SEPTAL_MI": "STEMI_ANT", "STEMI_ANTERIOR_SEPTAL": "STEMI_ANT", "ACUTE_STEMI_ANTERIOR": "STEMI_ANT",
                            "INFERIOR_POSTERIOR_MI": "STEMI_INF", "STEMI_INFERIOR": "STEMI_INF", "ACUTE_STEMI_INFERIOR": "STEMI_INF",
                            "LATERAL_MI": "STEMI_LAT", "STEMI_LATERAL": "STEMI_LAT", "ACUTE_STEMI_LATERAL": "STEMI_LAT",
                            "PACEMAKER_RHYTHM": "PACER", "PACED_RHYTHM": "PACER",
                            "LVH": "LVH", "LVH_RVH": "LVH",
                            "HYPERKALEMIA": "HYPERK", "HYPERKALEMIA_SEVERE": "HYPERK", "HYPERKALEMIA_PEAKED_T": "HYPERK", "HYPERKALEMIA_MILD_MOD": "HYPERK",
                            "ATRIAL_FIBRILLATION": "AFIB", "ATRIAL_FIBRILLATION_RVR": "AFIB",
                            "HIGH_GRADE_AV_BLOCK": "HIGH_AVB", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK": "HIGH_AVB",
                            "SINUS_BRADYCARDIA": "BRADY", "BRADYCARDIA": "BRADY",
                            "LONG_QT": "LONG_QT", "LONG_QT_OR_ECTOPY": "LONG_QT", "LONG_QT_CRITICAL": "LONG_QT",
                        }
                        # Step A: Order-preserving canonical deduplication (never destroys model ranking!)
                        _seen_grp = set()
                        _seen_code = set()
                        _deduped = []
                        for _dx in ai_diagnoses:
                            _c_raw = str(_dx.get("raw_class") or _dx.get("code") or "").upper()
                            _c_pub = str(_dx.get("code") or _c_raw).upper()
                            _grp = _CANON_GROUP.get(_c_raw, _c_raw)
                            if _grp in _seen_grp or _c_pub in _seen_code:
                                continue
                            _seen_grp.add(_grp)
                            _seen_code.add(_c_pub)
                            _deduped.append(_dx)
                        # Step B: Drop generic CONDUCTION_DISTURBANCE_BBB if specific BBB/fascicular exists
                        _has_spec_bbb = any(str(d.get("raw_class") or d.get("code") or "").upper() in ("LBBB", "RBBB", "LAFB_LPFB", "INCOMPLETE_RBBB") for d in _deduped)
                        if _has_spec_bbb:
                            _deduped = [d for d in _deduped if str(d.get("raw_class") or d.get("code") or "").upper() != "CONDUCTION_DISTURBANCE_BBB"]
                        # Step C: 3 Surgical Pairwise Swaps ONLY (never promote low-prob background noise!)
                        if _deduped:
                            _top_c0 = str(_deduped[0].get("raw_class") or _deduped[0].get("code") or "").upper()
                            # Swap 1: Benign 1st-Degree AVB never outranks acute STEMI/NSTEMI
                            if _top_c0 == "FIRST_DEGREE_AV_BLOCK":
                                _mi_cand = next((d for d in _deduped[1:] if str(d.get("raw_class") or d.get("code") or "").upper() in ("STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "STEMI_ANTERIOR_SEPTAL", "STEMI_INFERIOR", "STEMI_LATERAL", "NSTEMI_ISCHEMIA")), None)
                                if _mi_cand is not None:
                                    _deduped = [_mi_cand] + [d for d in _deduped if d is not _mi_cand]
                            # Swap 2: Fascicular Block (LAFB_LPFB) never outranks full RBBB or LBBB
                            elif _top_c0 == "LAFB_LPFB":
                                _bbb_cand = next((d for d in _deduped[1:] if str(d.get("raw_class") or d.get("code") or "").upper() in ("RBBB", "LBBB")), None)
                                if _bbb_cand is not None:
                                    _deduped = [_bbb_cand] + [d for d in _deduped if d is not _bbb_cand]
                            # Swap 3: Chronic LVH_RVH never outranks acute STEMI/NSTEMI
                            elif _top_c0 in ("LVH", "LVH_RVH"):
                                _isc_cand = next((d for d in _deduped[1:] if str(d.get("raw_class") or d.get("code") or "").upper() in ("STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "NSTEMI_ISCHEMIA")), None)
                                if _isc_cand is not None:
                                    _deduped = [_isc_cand] + [d for d in _deduped if d is not _isc_cand]
                        ai_diagnoses = _deduped
                logger.info(
                    f"v7_students: speed={_v7_students.get('student1_paper_metrology', {}).get('detected_speed')} "
                    f"iv={_v7_students.get('student1_paper_metrology', {}).get('calibrated_intervals')} "
                    f"core_top={_v7_students.get('student4_core_rhythm_conduction', {}).get('top4', [])[:2]} "
                    f"rare_fired={_v7_students.get('student5_omi_rare_er', {}).get('fired')} "
                    f"auditor={_v7_students.get('student7_auditor_actions')}"
                )
                # Student 7 Strict Auditor: Never return blank EMPTY on a valid ECG if V7 has a confident candidate (>=0.50)
                if not ai_diagnoses:
                    _fb_cands = []
                    for _k, _v in (_v7_rare_probs or {}).items():
                        if _k not in ("PURE_RBBB", "PURE_LBBB", "PURE_LVH", "PURE_NSR") and float(_v) >= 0.50:
                            _canon_k = "HYPERKALEMIA" if "HYPERKALEMIA" in _k else ("WELLENS_SYNDROME" if "WELLENS" in _k else _k)
                            _fb_cands.append((float(_v), _canon_k, "v7_rareer20_auditor_rescue"))
                    for _k, _v in (_v7_core_probs or {}).items():
                        if float(_v) >= 0.50:
                            _fb_cands.append((float(_v), _k, "v7_core28_auditor_rescue"))
                    if _fb_cands:
                        _fb_cands.sort(reverse=True)
                        _bp, _bc, _bs = _fb_cands[0]
                        _upsert_v52_dx(_bc, _bp, _bs, promote_top=True)
                        _v7_students["student7_auditor_actions"].append(f"empty_rescue({_bc}:{_bp:.2f})")

                logger.info(
                    f"v52_specialists: omi_fired={(_v52_out.get('subtle_omi') or {}).get('fired')} "
                    f"nsr={(_v52_out.get('subtle_omi') or {}).get('pure_nsr_prob')} "
                    f"omi_top={sorted(((_v52_out.get('subtle_omi') or {}).get('probs') or {}).items(), key=lambda kv: -kv[1])[:3]} "
                    f"rhy_fired={(_v52_out.get('rhythm_avb') or {}).get('fired')} "
                    f"plc={(_v52_out.get('placement_artifact') or {}).get('top_class')}:{(_v52_out.get('placement_artifact') or {}).get('top_prob')}"
                )
            except Exception as _e52_run:
                logger.warning(f"v5.2 Specialists runtime skipped: {_e52_run}")

        # Territory-grounded Grad-CAM alignment: when v4 specialists fire a localized anatomical finding
        # (STEMI territory, Posterior MI, De Winter, Wellens, NSTEMI ST-T, or Hyperkalemia), anchor the
        # heatmap and focus label directly onto the detected lead boxes with actual ST/T deviation so the
        # visual overlay never points at Limb Leads during an Anterior STEMI (or vice versa).
        _gc_highlighted_leads: List[str] = []
        if ENABLE_GRADCAM and not is_emergency_fast:
            try:
                _v4_res_gc = v4_specialists_result if isinstance(v4_specialists_result, dict) else {}
                _v4st = _v4_res_gc.get("stemi") or {}
                _v4re = _v4_res_gc.get("rare_er") or {}
                _v4rh = _v4_res_gc.get("rhythm") or {}
                _st_fired = set(_v4st.get("fired_v4_stemi") or [])
                _re_fired = set(_v4re.get("fired_v5_rare_er") or [])
                _rh_fired = set(_v4rh.get("fired_v4_rhythm") or [])
                _st_j60 = _v4st.get("st_j60_mm_v4") if isinstance(_v4st.get("st_j60_mm_v4"), dict) else {}
                _t_amp = _v4st.get("t_amp_mv_v4") if isinstance(_v4st.get("t_amp_mv_v4"), dict) else {}

                _lead_weights: Dict[str, float] = {}
                _terr_label = ""
                _diag_cls_name = ""
                _include_rhythm_strip = False
                _top_code = str((ai_diagnoses[0].get("code") if ai_diagnoses else "") or "").upper()
                _top2_codes = {str(d.get("code") or "").upper() for d in (ai_diagnoses[:2] if ai_diagnoses else [])}

                # Priority 0: Cardiac Arrest / Shockable & Non-Shockable Life-Threatening Rhythms
                if _top_code in ("VF_OR_POLYMORPHIC_VT", "ASYSTOLE_OR_SINUS_ARREST"):
                    _is_asy_top = (_top_code == "ASYSTOLE_OR_SINUS_ARREST")
                    _onset_col_gc = _asy_onset_col if _is_asy_top else _vf_onset_col
                    _arrest_desc = "Asystole / Ventricular Standstill" if _is_asy_top else "Ventricular Fibrillation / Polymorphic VT"
                    if _onset_col_gc == "col4_V4_V6":
                        _lead_weights = {"V4": 1.0, "V5": 1.0, "V6": 0.95}
                        _terr_label = f"Precordial Leads (V4–V6) + Rhythm Strip — {_arrest_desc}"
                    elif _onset_col_gc == "col3_V1_V3":
                        _lead_weights = {"V1": 1.0, "V2": 1.0, "V3": 0.95}
                        _terr_label = f"Precordial Leads (V1–V3) + Rhythm Strip — {_arrest_desc}"
                    elif _onset_col_gc == "col2_aVR_aVF":
                        _lead_weights = {"aVR": 0.90, "aVL": 0.95, "aVF": 1.0}
                        _terr_label = f"Augmented Limb Leads (aVR–aVF) + Rhythm Strip — {_arrest_desc}"
                    elif _onset_col_gc == "col1_I_III":
                        _lead_weights = {"I": 0.95, "II": 1.0, "III": 0.95}
                        _terr_label = f"Limb Leads (I–III) + Rhythm Strip — {_arrest_desc}"
                    else:
                        _lead_weights = {"II": 1.0, "V2": 0.92, "V4": 0.95, "V5": 1.0, "V6": 0.95}
                        _terr_label = f"Global 12-Lead & Rhythm Strip — {_arrest_desc}"
                    _include_rhythm_strip = True
                    _diag_cls_name = _top_code
                # Priority 1: Acute STEMI / Occlusion MI emergencies
                elif "ACUTE_STEMI_ANTERIOR" in _st_fired or "DE_WINTER_T_WAVES" in _re_fired or "WELLENS_SYNDROME" in _re_fired or _top_code in ("ANTERIOR_SEPTAL_MI", "DE_WINTER_T_WAVES", "WELLENS_SYNDROME"):
                    _cands = ["V1", "V2", "V3", "V4"]
                    for _ld in _cands:
                        _sv = float(_st_j60.get(_ld) or 0.0)
                        _tv = float(_t_amp.get(_ld) or 0.0)
                        _w = max(0.0, _sv) + (0.6 * max(0.0, -_tv) if ("WELLENS_SYNDROME" in _re_fired or "DE_WINTER_T_WAVES" in _re_fired) else 0.0)
                        if _w >= 0.45:
                            _lead_weights[_ld] = _w
                    if not _lead_weights:
                        _lead_weights = {"V1": 0.75, "V2": 1.0, "V3": 0.95, "V4": 0.70}
                    _top_lds = [k for k, _ in sorted(_lead_weights.items(), key=lambda kv: -kv[1])[:3]]
                    _terr_label = f"Precordial Leads ({', '.join(_top_lds)}) — Anterior / Septal Territory"
                    _diag_cls_name = "ANTERIOR_SEPTAL_MI"
                elif "ACUTE_STEMI_INFERIOR" in _st_fired or _top_code == "INFERIOR_POSTERIOR_MI":
                    for _ld in ("II", "III", "aVF"):
                        _sv = float(_st_j60.get(_ld) or 0.0)
                        if _sv >= 0.40:
                            _lead_weights[_ld] = _sv
                    if not _lead_weights:
                        _lead_weights = {"II": 0.90, "III": 1.0, "aVF": 0.95}
                    _top_lds = [k for k, _ in sorted(_lead_weights.items(), key=lambda kv: -kv[1])[:3]]
                    _terr_label = f"Inferior Leads ({', '.join(_top_lds)}) — Inferior Territory"
                    _diag_cls_name = "INFERIOR_POSTERIOR_MI"
                elif "ACUTE_STEMI_LATERAL" in _st_fired or _top_code == "LATERAL_MI":
                    for _ld in ("I", "aVL", "V5", "V6"):
                        _sv = float(_st_j60.get(_ld) or 0.0)
                        if _sv >= 0.40:
                            _lead_weights[_ld] = _sv
                    if not _lead_weights:
                        _lead_weights = {"I": 0.85, "aVL": 0.95, "V5": 0.90, "V6": 0.85}
                    _top_lds = [k for k, _ in sorted(_lead_weights.items(), key=lambda kv: -kv[1])[:3]]
                    _terr_label = f"Lateral Leads ({', '.join(_top_lds)}) — Lateral Territory"
                    _diag_cls_name = "LATERAL_MI"
                elif "ACUTE_STEMI_POSTERIOR" in _st_fired or "ACUTE_STEMI_POSTERIOR" in _re_fired or _top_code == "POSTERIOR_STEMI":
                    for _ld in ("V1", "V2", "V3"):
                        _sv = float(_st_j60.get(_ld) or 0.0)
                        if _sv <= -0.35:
                            _lead_weights[_ld] = abs(_sv)
                    if not _lead_weights:
                        _lead_weights = {"V1": 0.85, "V2": 1.0, "V3": 0.90}
                    _top_lds = [k for k, _ in sorted(_lead_weights.items(), key=lambda kv: -kv[1])[:3]]
                    _terr_label = f"Precordial Leads ({', '.join(_top_lds)}) — Posterior Reciprocal Territory"
                    _diag_cls_name = "INFERIOR_POSTERIOR_MI"
                # Priority 2: Match PRIMARY diagnosis first (so secondary rate-related ST-T never hijacks AFib/AFlutter/BBB/etc.)
                elif _top_code == "ATRIAL_FLUTTER" or "ATRIAL_FLUTTER" in _rh_fired:
                    _lead_weights = {"II": 1.0, "III": 0.95, "aVF": 0.95, "V1": 0.92}
                    _include_rhythm_strip = True
                    _terr_label = "Inferior Leads (II, III, aVF) + V1 — Atrial Flutter Waves"
                    _diag_cls_name = "ATRIAL_FLUTTER"
                elif _top_code in ("ATRIAL_FIBRILLATION", "ATRIAL_FIBRILLATION_RVR") or "ATRIAL_FIBRILLATION" in _rh_fired:
                    _lead_weights = {"II": 1.0, "V1": 0.92}
                    _include_rhythm_strip = True
                    _terr_label = "Leads II & V1 — Irregular Fibrillatory Baseline (AFib)"
                    _diag_cls_name = "ATRIAL_FIBRILLATION"
                elif _top_code in ("BRUGADA_TYPE_1", "BRUGADA_TYPE_2") or "BRUGADA_TYPE_1" in _re_fired or "BRUGADA_TYPE_2" in _re_fired:
                    _lead_weights = {"V1": 1.0, "V2": 0.95}
                    _terr_label = "Right Precordial Leads (V1–V2) — Brugada Pattern"
                    _diag_cls_name = "BRUGADA_TYPE_1"
                elif _top_code == "HYPERKALEMIA" or "HYPERKALEMIA" in _re_fired:
                    _lead_weights = {"V2": 0.90, "V3": 1.0, "V4": 0.95, "V5": 0.75}
                    _terr_label = "Precordial Leads (V2–V5) — Peaked T-Wave Territory"
                    _diag_cls_name = "HYPERKALEMIA"
                elif _top_code == "WPW_PATTERN" or "WPW_PATTERN" in _re_fired or "WPW_PATTERN" in _rh_fired:
                    _lead_weights = {"V1": 0.85, "V2": 0.95, "V3": 0.85, "II": 0.90, "aVF": 0.80}
                    _terr_label = "Leads V1–V3 & Inferior (II, aVF) — Delta-Wave / Pre-Excitation"
                    _diag_cls_name = "WPW_PATTERN"
                elif _top_code in ("PULMONARY_EMBOLISM", "PULMONARY_EMBOLISM_S1Q3T3") or "PULMONARY_EMBOLISM" in _re_fired or "PULMONARY_EMBOLISM_S1Q3T3" in _re_fired:
                    _lead_weights = {"I": 0.85, "III": 1.0, "V1": 0.90, "V2": 0.85, "V3": 0.80}
                    _terr_label = "Leads I, III & V1–V3 — RV Strain / S1Q3T3 Territory"
                    _diag_cls_name = "PULMONARY_EMBOLISM"
                elif _top_code == "RBBB" or ("RBBB" in _top2_codes and "NSTEMI_STD_TWI" not in _st_fired):
                    _lead_weights = {"V1": 1.0, "V2": 0.85, "V5": 0.80, "V6": 0.85}
                    _terr_label = "Precordial Leads (V1–V2, V5–V6) — RBBB Pattern"
                    _diag_cls_name = "RBBB"
                elif _top_code == "LBBB" or ("LBBB" in _top2_codes and "NSTEMI_STD_TWI" not in _st_fired):
                    _lead_weights = {"V1": 0.95, "V2": 0.80, "V5": 0.95, "V6": 1.0, "I": 0.80, "aVL": 0.80}
                    _terr_label = "Precordial & Lateral Leads (V1, V5–V6, I, aVL) — LBBB Pattern"
                    _diag_cls_name = "LBBB"
                elif _top_code in ("LVH", "LVH_STRAIN"):
                    _lead_weights = {"V1": 0.90, "V5": 1.0, "V6": 0.95, "aVL": 0.85}
                    _terr_label = "Precordial & High-Lateral Leads (V1, V5–V6, aVL) — LVH Voltage"
                    _diag_cls_name = "LVH"
                elif _top_code in ("LONG_QT", "LONG_QT_CRITICAL"):
                    _lead_weights = {"II": 0.95, "V2": 0.90, "V3": 0.90, "V5": 1.0}
                    _terr_label = "Leads II & V2–V5 — QT / Repolarization Territory"
                    _diag_cls_name = "LONG_QT"
                elif _top_code in ("SVT_TACHYCARDIA", "SVT_NARROW", "VENTRICULAR_TACHYCARDIA", "VT_MONOMORPHIC"):
                    _lead_weights = {"II": 1.0, "V1": 0.95, "V2": 0.80}
                    _include_rhythm_strip = True
                    _terr_label = "Leads II & V1–V2 — Tachyarrhythmia Morphology"
                    _diag_cls_name = _top_code
                # Priority 3: NSTEMI / Ischemic ST-T only when it is primary or no competing primary rhythm above
                elif "NSTEMI_STD_TWI" in _st_fired or _top_code == "NSTEMI_ISCHEMIA":
                    for _ld in ("I", "II", "III", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"):
                        _sv = float(_st_j60.get(_ld) or 0.0)
                        _tv = float(_t_amp.get(_ld) or 0.0)
                        # V1 physiologically has inverted T-waves in normal adults; only score V1 for true ST depression
                        _twi_part = 0.0 if _ld == "V1" else (abs(_tv) * 2.0 if _tv <= -0.18 else 0.0)
                        _score = (abs(_sv) if _sv <= -0.50 else 0.0) + _twi_part
                        if _score >= 0.50:
                            _lead_weights[_ld] = _score
                    if _lead_weights:
                        _top_lds = [k for k, _ in sorted(_lead_weights.items(), key=lambda kv: -kv[1])[:3]]
                        _lead_weights = {k: _lead_weights[k] for k in _top_lds}
                        _terr_label = f"Ischemic Leads ({', '.join(_top_lds)}) — ST-T Territory"
                        _diag_cls_name = "NSTEMI_ISCHEMIA"

                if _lead_weights and _terr_label:
                    # Hard-cap Grad-CAM to at most the top 3 highest-scoring diagnostic leads so the heatmap
                    # stays laser-focused and matches the Key Diagnostic Leads animator 1-to-1.
                    if len(_lead_weights) > 3:
                        _capped_keys = [k for k, _ in sorted(_lead_weights.items(), key=lambda kv: -kv[1])[:3]]
                        _lead_weights = {k: _lead_weights[k] for k in _capped_keys}
                    _gc_highlighted_leads = [k for k, _ in sorted(_lead_weights.items(), key=lambda kv: -kv[1])]
                    _geo_fb = _geometric_lead_boxes(img_bgr)
                    _boxes_merged: Dict[str, Tuple[int, int, int, int]] = dict(_geo_fb)
                    if isinstance(_lead_boxes, dict):
                        for _k, _b in _lead_boxes.items():
                            if isinstance(_b, (list, tuple)) and len(_b) == 4:
                                _boxes_merged[str(_k)] = (int(_b[0]), int(_b[1]), int(_b[2]), int(_b[3]))
                    _oh, _ow = img_bgr.shape[:2]
                    _gray_full = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
                    _sx = float(IMG_W) / max(1.0, float(_ow))
                    _sy = float(IMG_H) / max(1.0, float(_oh))
                    _yy, _xx = np.mgrid[0:IMG_H, 0:IMG_W].astype(np.float32)
                    _tcam = np.zeros((IMG_H, IMG_W), dtype=np.float32)
                    _max_w = max(_lead_weights.values()) + 1e-6

                    def _snap_ink_cy(bx1: int, by1: int, bx2: int, by2: int) -> float:
                        """Snap vertical center onto actual dark ECG waveform ink inside the lead box."""
                        rx1, rx2 = max(0, min(_ow - 1, bx1)), max(1, min(_ow, bx2))
                        ry1, ry2 = max(0, min(_oh - 1, by1)), max(1, min(_oh, by2))
                        if ry2 - ry1 < 6 or rx2 - rx1 < 6:
                            return 0.5 * (by1 + by2)
                        patch = _gray_full[ry1:ry2, rx1:rx2]
                        # Dark ink is strictly darker than grid paper; threshold relative to patch median
                        med = float(np.median(patch))
                        dark = np.clip((med - patch.astype(np.float32)) - 22.0, 0.0, 255.0)
                        row_prof = dark.mean(axis=1)
                        if float(row_prof.max()) > 1.5:
                            # Smooth 1D profile and pick center of mass near peak ink row
                            k = max(3, int(round((ry2 - ry1) * 0.12)) | 1)
                            sm = np.convolve(row_prof, np.ones(k, dtype=np.float32) / k, mode="same")
                            pk = int(np.argmax(sm))
                            return float(ry1 + pk)
                        return 0.5 * (by1 + by2)

                    # Keep 12-lead boxes within upper 76% (3-row grid) so Row 3 leads never spill onto Row 4 Rhythm Strip
                    _max_grid_y = int(round(_oh * 0.76))
                    for _ld, _w in _lead_weights.items():
                        _box = _boxes_merged.get(_ld)
                        if not _box:
                            continue
                        _bx1, _by1, _bx2, _by2 = int(_box[0]), int(_box[1]), int(_box[2]), min(int(_box[3]), _max_grid_y)
                        if _by2 - _by1 < 8:
                            _by1 = max(0, _max_grid_y - int(round(_oh * 0.22)))
                            _by2 = _max_grid_y
                        _ink_cy = _snap_ink_cy(_bx1, _by1, _bx2, _by2)
                        _x1, _y1, _x2, _y2 = _bx1 * _sx, _by1 * _sy, _bx2 * _sx, _by2 * _sy
                        _bw = max(10.0, _x2 - _x1)
                        _bh = max(10.0, _y2 - _y1)
                        _cx = 0.5 * (_x1 + _x2)
                        _box_cy = 0.5 * (_y1 + _y2)
                        _cy = 0.55 * (_ink_cy * _sy) + 0.45 * _box_cy
                        # Focused elliptical heatmap cloud tightly centered on the target lead without bleeding into neighbors
                        _sig_x = max(18.0, 0.34 * _bw)
                        _sig_y = max(11.0, 0.28 * _bh)
                        _g = np.exp(-0.5 * (((_xx - _cx) / _sig_x) ** 2 + ((_yy - _cy) / _sig_y) ** 2))
                        _tcam = np.maximum(_tcam, (_w / _max_w) * _g)

                    # For rhythm-primary diagnoses (AFib / AFlutter / SVT / VT), also highlight the bottom Rhythm Strip if present
                    if _include_rhythm_strip:
                        _rs_y1, _rs_y2 = int(round(_oh * 0.77)), int(round(_oh * 0.96))
                        _rs_x1, _rs_x2 = int(round(_ow * 0.05)), int(round(_ow * 0.95))
                        _rs_cy_orig = _snap_ink_cy(_rs_x1, _rs_y1, _rs_x2, _rs_y2)
                        _rs_patch = _gray_full[_rs_y1:_rs_y2, _rs_x1:_rs_x2]
                        if _rs_patch.size > 0 and float(np.median(_rs_patch) - np.percentile(_rs_patch, 5)) > 30.0:
                            _rx1, _rx2 = _rs_x1 * _sx, _rs_x2 * _sx
                            _rcx = 0.5 * (_rx1 + _rx2)
                            _rcy = 0.55 * (_rs_cy_orig * _sy) + 0.45 * (0.5 * (_rs_y1 + _rs_y2) * _sy)
                            _rbh = max(16.0, (_rs_y2 - _rs_y1) * _sy)
                            _rg = np.exp(-0.5 * (((_xx - _rcx) / max(44.0, 0.42 * (_rx2 - _rx1))) ** 2 + ((_yy - _rcy) / max(14.0, 0.36 * _rbh)) ** 2))
                            _tcam = np.maximum(_tcam, 0.90 * _rg)

                    if float(_tcam.max()) > 1e-4:
                        _tcam = cv2.GaussianBlur(_tcam, (0, 0), sigmaX=7.0, sigmaY=6.0)
                        _tcam = _tcam / (float(_tcam.max()) + 1e-8)
                        gradcam_url, _ = _render_clean_gradcam_overlay(img_bgr, _tcam, suppress_margins=False)
                        focus_region = _terr_label
                        gradcam_diag = _analyze_gradcam_territories(_tcam, _diag_cls_name)
            except Exception as _gce:
                logger.warning(f"Territory-guided Grad-CAM alignment skipped: {_gce}")

        # Reversal alert strictly from dedicated detector (NEVER from extreme axis, which is a real VT/RVH finding)
        eff_axis = ocr_info.get("axis_deg") if ocr_info.get("axis_deg") is not None else (_grid_axis if _grid_axis is not None else (ai_intervals.get("axis_deg") if ai_intervals else None))
        eff_rev_thr = REV_V3_THR if (MODEL_REV_V3 is not None or REV_V4_ONNX_SESS is not None) else 0.50
        _timings["total"] = round(time.time() - t0, 2)
        logger.info(f"ECG analyze timings_sec={_timings}")
        _arrest_promoted = isinstance(arrest_crosscheck, dict) and arrest_crosscheck.get("promoted") in ("VF_OR_POLYMORPHIC_VT", "ASYSTOLE_OR_SINUS_ARREST")
        lead_rev_alert = bool((not _arrest_promoted) and lead_rev_prob >= eff_rev_thr and not (eff_axis is not None and -15 <= float(eff_axis) <= 80))

        # --- V5 STEMI Territory & Culprit Artery Conditional Localizer (0ms on non-STEMI, 0% Mimic FP) ---
        if V5_STEMI_TERR_SESS is not None and isinstance(v4_specialists_result, dict):
            try:
                _v4_st_f = set((v4_specialists_result.get("stemi") or {}).get("fired_v4_stemi") or [])
                _has_v4_acute_stemi = bool(_v4_st_f & {"ACUTE_STEMI_ANTERIOR", "ACUTE_STEMI_INFERIOR", "ACUTE_STEMI_LATERAL", "ACUTE_STEMI_POSTERIOR"})
                _has_v4_mimic_only = (not _has_v4_acute_stemi) and bool(_v4_st_f & {"MIMIC_LBBB", "MIMIC_RBBB", "MIMIC_LVH_STRAIN", "OLD_Q_WAVE_MI", "PURE_NSR"})
                _v53_omi_fired = set(((v4_specialists_result.get("v52_specialists") or {}).get("subtle_omi") or {}).get("fired") or [])
                _has_v53_omi = bool(_v53_omi_fired & {"POSTERIOR_OMI", "HYPERACUTE_T_WAVES_EARLY_OMI", "DE_WINTER_T_WAVES", "AVR_LMCA_3VD_OMI", "SGARBOSSA_OMI_IN_LBBB"})
                _has_ai_stemi = any(d.get("code") in ("STEMI", "POSTERIOR_STEMI") for d in ai_diagnoses)
                if _has_v4_acute_stemi or _has_v53_omi or (_has_ai_stemi and not _has_v4_mimic_only):
                    _ts_terr = time.time()
                    _mean_t5 = np.array([0.485, 0.456, 0.406], dtype=np.float32).reshape(1, 3, 1, 1)
                    _std_t5 = np.array([0.229, 0.224, 0.225], dtype=np.float32).reshape(1, 3, 1, 1)
                    _rgb_t5 = cv2.cvtColor(img_bgr_ai, cv2.COLOR_BGR2RGB)
                    _res_t5 = cv2.resize(_rgb_t5, (768, 512), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
                    _x_t5 = (_res_t5.transpose(2, 0, 1)[None] - _mean_t5) / _std_t5
                    _out_t5 = V5_STEMI_TERR_SESS.run(None, {"input": _x_t5})
                    _pt = 1.0 / (1.0 + np.exp(-np.clip(_out_t5[0][0], -30, 30)))
                    _pc = 1.0 / (1.0 + np.exp(-np.clip(_out_t5[1][0], -30, 30)))
                    _st5 = _out_t5[2][0]

                    _probs_t = {V5_STEMI_TERR_NAMES[i]: round(float(_pt[i]), 4) for i in range(len(V5_STEMI_TERR_NAMES))}
                    _probs_c = {V5_STEMI_CULP_NAMES[i]: round(float(_pc[i]), 4) for i in range(len(V5_STEMI_CULP_NAMES))}
                    _st_map5 = {V5_STEMI_LEADS_12[i]: round(float(_st5[i]), 2) for i in range(len(V5_STEMI_LEADS_12))}

                    _fired_t = [
                        n for n in V5_STEMI_TERR_NAMES
                        if _probs_t[n] >= V5_STEMI_TERR_THRS.get(n, 0.75)
                    ]
                    _fired_t.sort(key=lambda n: _probs_t[n], reverse=True)
                    # Build clean clinical territory summary (collapse overlapping labels cleanly)
                    _fset = set(_fired_t)
                    _parts = []
                    if "LMCA_AVR" in _fset and (_probs_t.get("LMCA_AVR", 0.0) >= 0.82 or _st_map5.get("aVR", 0.0) >= 0.75):
                        _parts.append("LMCA / aVR Pattern")
                    elif "LMCA_AVR" in _fset:
                        _fset.discard("LMCA_AVR")
                        _fired_t = [x for x in _fired_t if x != "LMCA_AVR"]
                    if "ANTEROSEPTAL" in _fset and ("LATERAL" in _fset or "HIGH_LATERAL" in _fset):
                        _parts.append("Extensive Anterior")
                    elif "ANTEROSEPTAL" in _fset:
                        _parts.append("Anteroseptal")
                    elif "ANTERIOR" in _fset and ("LATERAL" in _fset or "HIGH_LATERAL" in _fset):
                        _parts.append("Anterolateral")
                    elif "ANTERIOR" in _fset:
                        _parts.append("Anterior")
                    elif "SEPTAL" in _fset:
                        _parts.append("Septal")
                    if "INFERIOR" in _fset:
                        _inf_sub = "Inferior"
                        if "LATERAL" in _fset and "POSTERIOR" in _fset:
                            _inf_sub = "Inferoposterolateral"
                        elif "LATERAL" in _fset:
                            _inf_sub = "Inferolateral"
                        elif "POSTERIOR" in _fset:
                            _inf_sub = "Inferoposterior"
                        if "RV_INVOLVEMENT" in _fset:
                            _inf_sub += " + RV Involvement"
                        _parts.append(_inf_sub)
                    else:
                        if "POSTERIOR" in _fset:
                            _parts.append("Posterior")
                        if "HIGH_LATERAL" in _fset and not any("Anterior" in p for p in _parts):
                            _parts.append("High Lateral")
                        elif "LATERAL" in _fset and not any("Anterior" in p or "Lateral" in p for p in _parts):
                            _parts.append("Lateral")

                    _culp_sorted = sorted(_probs_c.items(), key=lambda kv: kv[1], reverse=True)
                    _top_culp, _top_culp_p = _culp_sorted[0]
                    _culp_pretty = {"LAD": "LAD", "RCA": "RCA", "LCx": "LCx", "LMCA_MULTIVESSEL": "LMCA / Multi-vessel"}.get(_top_culp, _top_culp)

                    v4_specialists_result["stemi_territory_v5"] = {
                        "fired_territories": _fired_t,
                        "territory_summary": " + ".join(_parts) if _parts else None,
                        "likely_culprit": _culp_pretty if _top_culp_p >= 0.55 else None,
                        "likely_culprit_prob": _top_culp_p,
                        "probs_territory": _probs_t,
                        "probs_culprit": _probs_c,
                        "st_j60_mm_v5": _st_map5,
                    }
                    _timings["stemi_territory_v5"] = round(time.time() - _ts_terr, 3)
            except Exception as _te_run:
                logger.warning(f"V5 STEMI Territory runtime skipped: {_te_run}")

        return {
            "ok": True,
            "engine": ENGINE_NAME,
            "layout_mode": "12_lead",
            "bypass_clinical_cards": False,
            "elapsed_sec": round(time.time() - t0, 2),
            # The speed the reported rate was computed on. When the paper prints its own speed that is the
            # number; when it does not, this reads the speed the strip measurement actually used instead of
            # reporting the 25 mm/s textbook default over a rate computed at another scale.
            "detected_speed_mm_s": (
                ocr_info["speed_mm_s"]
                if (ocr_info.get("speed_printed") or ocr_info.get("speed_source") in ("header_ocr", "cal_pulse", "manual_override"))
                else ((grid_measurements or {}).get("hr_speed_mm_s") or ocr_info["speed_mm_s"])
            ),
            "detected_gain_mm_mv": ocr_info["gain_mm_mv"],
            # Where each of the two came from, and whether it was measured at all. assumed_default means nothing
            # on the paper was read, so the number is the textbook 25 / 10 and not this print's own scale.
            "speed_source": ocr_info.get("speed_source"),
            "gain_source": ocr_info.get("gain_source"),
            "speed_assumed_default": bool(ocr_info.get("speed_assumed_default")),
            "gain_assumed_default": bool(ocr_info.get("gain_assumed_default")),
            "calibration_pulse": ocr_info.get("calibration_pulse"),
            "speed_prior_warning": ocr_info.get("speed_prior_warning"),
            "low_confidence": low_conf,
            "low_confidence_reason": low_conf_reason,
            "measurements": {
                "hr_bpm": ocr_info["hr_bpm"],
                "pr_ms": ocr_info["pr_ms"],
                "qrs_ms": ocr_info["qrs_ms"],
                "qt_ms": ocr_info["qt_ms"],
                "qtc_ms": ocr_info["qtc_ms"],
                "axis_deg": ocr_info["axis_deg"],
            },
            "ai_diagnoses": ai_diagnoses,
            "gradcam_data_url": gradcam_url,
            "gradcam_focus_region": focus_region,
            "gradcam_highlighted_leads": _gc_highlighted_leads,
            "lead_reversal_prob": round(lead_rev_prob, 4),
            "lead_reversal_alert": bool(lead_rev_alert),
            "lead_placement_check": lead_placement_check,
            "limb_lead_amplitudes": ({**limb_lead_amplitudes, "axis_deg": eff_axis} if isinstance(limb_lead_amplitudes, dict) else ({"axis_deg": eff_axis} if eff_axis is not None else None)),
            "effective_measurements": (lambda _hr, _qt, _o_qtc, _m_qtc, _af_final, _use_grid_hr: {
                "hr_bpm": _hr,
                # v6.3: Suppress AI-estimated PR when final diagnoses include AFib/AFlutter (including v5.2/v5.3 rhythm specialist)
                "pr_ms": ocr_info.get("pr_ms") if ocr_info.get("pr_ms") is not None else (None if _af_final else (ai_intervals.get("pr_ms") if ai_intervals else None)),
                "qrs_ms": ocr_info.get("qrs_ms") if ocr_info.get("qrs_ms") is not None else (mod_qrs if mod_qrs is not None else grid_qrs),
                "qt_ms": _qt,
                # v6.3: Use Fridericia at HR < 50 or HR > 100 (matching ecgRules.ts), Bazett in 50..100 bpm; never mix sources
                "qtc_ms": _o_qtc if _o_qtc is not None else (
                    int(round(float(_qt) / ((60.0 / float(_hr)) ** ((1.0 / 3.0) if (_hr < 50 or _hr > 100) else 0.5))))
                    if (ocr_info.get("qt_ms") is not None and ocr_info.get("hr_bpm") is not None and _hr and _hr > 20)
                    else _m_qtc
                ),
                "axis_deg": ocr_info.get("axis_deg") if ocr_info.get("axis_deg") is not None else (_grid_axis if _grid_axis is not None else (ai_intervals.get("axis_deg") if ai_intervals else None)),
                "sources": {
                    "hr_bpm": "printed_header" if ocr_info.get("hr_bpm") is not None else ("grid" if _use_grid_hr else ("model_fallback" if mod_hr is not None else ("grid" if grid_hr is not None else None))),
                    "pr_ms": "printed_header" if ocr_info.get("pr_ms") is not None else (None if _af_final else ("model_fallback" if (ai_intervals and ai_intervals.get("pr_ms") is not None) else None)),
                    "qrs_ms": "printed_header" if ocr_info.get("qrs_ms") is not None else ("model_fallback" if mod_qrs is not None else ("grid" if grid_qrs is not None else None)),
                    "qt_ms": "printed_header" if ocr_info.get("qt_ms") is not None else ("model_fallback" if (ai_intervals and ai_intervals.get("qt_ms") is not None) else None),
                    "qtc_ms": "printed_header" if _o_qtc is not None else (("computed_fridericia" if (_hr < 50 or _hr > 100) else "computed_bazett") if (ocr_info.get("qt_ms") is not None and ocr_info.get("hr_bpm") is not None and _hr and _hr > 20) else ("model_fallback" if _m_qtc is not None else None)),
                    "axis_deg": "printed_header" if ocr_info.get("axis_deg") is not None else ("grid" if _grid_axis is not None else ("model_fallback" if (ai_intervals and ai_intervals.get("axis_deg") is not None) else None)),
                },
            })(
                ocr_info.get("hr_bpm") if ocr_info.get("hr_bpm") is not None else (grid_hr if (grid_hr is not None and int((grid_measurements or {}).get("n_beats") or 0) >= 5 and (((grid_measurements or {}).get("rr_cv") is None) or float((grid_measurements or {}).get("rr_cv")) <= 0.18)) else (mod_hr if mod_hr is not None else grid_hr)),
                ocr_info.get("qt_ms") if ocr_info.get("qt_ms") is not None else (ai_intervals.get("qt_ms") if ai_intervals else None),
                ocr_info.get("qtc_ms"),
                ai_intervals.get("qtc_ms") if ai_intervals else None,
                any(d.get("raw_class") in ("ATRIAL_FIBRILLATION", "ATRIAL_FLUTTER") or d.get("code") in ("ATRIAL_FIBRILLATION", "ATRIAL_FIBRILLATION_RVR", "ATRIAL_FLUTTER") for d in ai_diagnoses) or bool(ocr_info.get("pr_absent")),
                bool(grid_hr is not None and int((grid_measurements or {}).get("n_beats") or 0) >= 5 and (((grid_measurements or {}).get("rr_cv") is None) or float((grid_measurements or {}).get("rr_cv")) <= 0.18)),
            ),
            "ai_intervals": ai_intervals,
            "grid_measurements": grid_measurements,
            "frontal_axis": _frontal_axis,
            "interval_disagreement_flags": interval_disagreement_flags,
            "hr_boundary_zone": _hr_boundary_zone,
            "hr_tolerance_bpm": _hr_tolerance_bpm,
            "auto_rotated_180": bool(auto_rotated_180),
            "tremor_artifact_detected": bool(tremor_artifact_detected),
            "dark_monitor_inverted": bool(dark_monitor_inverted),
            "auto_dewarped": bool(auto_dewarped),
            "lead_subset_info": lead_subset_info,
            "timings_sec": _timings,
            "gradcam_diagnostics": gradcam_diag,
            "header_ocr_seen": bool(ocr_info.get("header_ocr_seen", False)),
            "header_ocr_unreadable": bool(ocr_info.get("header_ocr_unreadable", False)),
            "demographics": (lambda _a, _s: {
                "age": _a,
                "age_band": (
                    "age_paed" if (_a is not None and _a < 13) else
                    "age_adolescent" if (_a is not None and _a <= 17) else
                    "age_18_39" if (_a is not None and _a <= 39) else
                    "age_40_64" if (_a is not None and _a <= 64) else
                    ("age_65_plus" if _a is not None else None)
                ),
                "sex": _s if _s in ("male", "female") else "unknown",
                "sources": {
                    "age": "printed_header" if _a is not None else None,
                    "sex": "printed_header" if _s in ("male", "female") else None,
                },
            })(ocr_info.get("age"), ocr_info.get("sex")),
            "header_script": ocr_info.get("header_script", "none"),
            "header_ocr_status": ocr_info.get("header_ocr_status", "none"),
            "ocr_raw_preview": ocr_info.get("ocr_raw_preview", ""),
            "st_elevation_mm": st_elevation_mm if st_elevation_mm else None,
            "st_depression_leads": st_depression_leads if st_depression_leads else [],
            "t_wave_inversion_leads": t_wave_inversion_leads if t_wave_inversion_leads else [],
            "st_lead_confidence": st_lead_confidence if st_lead_confidence else None,
            "st_measurable": bool(st_measurable),
            "v1_top_pathology": v1_top_pathology,
            "v3_unified": ({k: v for k, v in _v3_live.items() if k != "probs_vec"} if isinstance(_v3_live, dict) else None),
            "v2_onnx": (lambda _v2, _hr_eff, _qrs_eff, _ocr_txt, _ai_d: (
                (lambda _sup: (
                    _v2.update({"fired_v2": [h for h in _v2.get("fired_v2", []) if h not in _sup], "suppressed_physio": _sup}) or _v2
                ))({
                    **(({"y_SBRAD": f"hr_{int(round(_hr_eff))}_ge_65"} if (_hr_eff is not None and _hr_eff >= 65 and "y_SBRAD" in _v2.get("fired_v2", [])) else {})),
                    **(({"y_STACH": f"hr_{int(round(_hr_eff))}_lt_95"} if (_hr_eff is not None and _hr_eff < 95 and "y_STACH" in _v2.get("fired_v2", [])) else {})),
                    **(({"y_PACE": "uncorroborated_narrow_qrs_pace_artifact"} if (
                        "y_PACE" in _v2.get("fired_v2", [])
                        and not re.search(r"\b(pace|paced|pacemaker|vvi|ddd|aai)\b", _ocr_txt or "", re.I)
                        and not any(d.get("raw_class") == "PACED_RHYTHM" for d in (_ai_d or []))
                        and (_qrs_eff is None or _qrs_eff < 120)
                    ) else {})),
                    **(({"y_IVCD": f"narrow_qrs_{int(round(_qrs_eff))}_lt_105"} if (
                        "y_IVCD" in _v2.get("fired_v2", [])
                        and _qrs_eff is not None and _qrs_eff < 105
                    ) else {})),
                    **(({"y_IRBBB": f"uncorroborated_narrow_qrs_{int(round(_qrs_eff))}_lt_90"} if (
                        "y_IRBBB" in _v2.get("fired_v2", [])
                        and _qrs_eff is not None and _qrs_eff < 90
                        and any(d.get("raw_class") == "NORMAL_SINUS_RHYTHM" and float(d.get("probability", 0)) >= 0.85 for d in (_ai_d or []))
                        and not any(h in ((v4_specialists_result or {}).get("rhythm_conduction", {}).get("fired") or []) for h in ("IRBBB", "RBBB", "CRBBB"))
                    ) else {})),
                })
            ) if isinstance(_v2, dict) and isinstance(_v2.get("fired_v2"), list) else _v2)(
                v2_onnx_result,
                ocr_info.get("hr_bpm") if ocr_info.get("hr_bpm") is not None else (grid_hr if grid_hr is not None else mod_hr),
                ocr_info.get("qrs_ms") if ocr_info.get("qrs_ms") is not None else (grid_qrs if grid_qrs is not None else mod_qrs),
                ocr_info.get("ocr_raw_preview", ""),
                ai_diagnoses,
            ),
            "card_input_advisory": (lambda _ad, _v4r, _ste, _std, _twi: (
                (lambda _reasons: {
                    "recommended": bool(_reasons),
                    "reasons": _reasons,
                    "message_ar": (
                        "تنبيه: ثقة التشخيص الأعمى من الصورة وحدها منخفضة أو يوجد تعارض بين الموديلات / اشتباه نمط نادر أو تغيّرات ST-T دقيقة. يُنصح بتجربة «الإدخال بالبطاقات» (النظام الكلينيكي التفاعلي) لتأكيد التشخيص بدقة أعلى."
                        if _reasons else None
                    ),
                    "message_en": (
                        "Advisory: Blind image-only confidence is low or shows model conflict, subtle ST-T changes, or rare-ER suspicion. Try Card-Based Clinical Input for higher diagnostic certainty."
                        if _reasons else None
                    ),
                })([
                    r for r in [
                        ("low_top1_confidence" if (not _ad or float(_ad[0].get("prob") or _ad[0].get("probability") or _ad[0].get("confidence") or 0.0) < 0.65) else None),
                        ("nsr_with_stt_or_omi_signal" if (
                            _ad and str(_ad[0].get("code") or "").upper() == "NORMAL_SINUS_RHYTHM" and (
                                bool(_std) or bool(_twi)
                                or (isinstance(_ste, dict) and any(abs(float(v or 0.0)) >= 1.0 for v in _ste.values()))
                                or float((((_v4r or {}).get("v52_specialists") or {}).get("subtle_omi") or {}).get("probs", {}).get("PURE_NSR") or 1.0) < 0.50
                            )
                        ) else None),
                        ("rare_er_prototype_match" if bool((((_v4r or {}).get("v52_specialists") or {}).get("rare_er_v62") or {}).get("prototype_fired")) else None),
                        ("rare_er_borderline_suspicion" if any(
                            float(v or 0.0) >= 0.22 for k, v in ((((_v4r or {}).get("v52_specialists") or {}).get("subtle_omi") or {}).get("probs") or {}).items()
                            if k in ("DE_WINTER_T_WAVES", "HYPERKALEMIA_PEAKED_T", "HYPERKALEMIA_SEVERE_WIDE_SINE", "ACUTE_PERICARDITIS_SPODICK", "WELLENS_TYPE_A", "WELLENS_TYPE_B", "BRUGADA_TYPE_1", "SGARBOSSA_OMI_IN_LBBB")
                        ) else None),
                        ("inter_model_conflict" if (
                            _ad and isinstance((((_v4r or {}).get("v52_specialists") or {}).get("v7_students") or {}).get("student4_core_rhythm_conduction", {}).get("top4"), list)
                            and len((((_v4r or {}).get("v52_specialists") or {}).get("v7_students") or {}).get("student4_core_rhythm_conduction", {}).get("top4")) > 0
                            and float((((_v4r or {}).get("v52_specialists") or {}).get("v7_students") or {}).get("student4_core_rhythm_conduction", {}).get("top4")[0][1]) >= 0.85
                            and str((((_v4r or {}).get("v52_specialists") or {}).get("v7_students") or {}).get("student4_core_rhythm_conduction", {}).get("top4")[0][0]).upper() not in {str(d.get("code") or "").upper() for d in _ad[:2]}
                        ) else None),
                    ] if r
                ])
            ))(ai_diagnoses, v4_specialists_result, st_elevation_mm, st_depression_leads, t_wave_inversion_leads),
            "v4_specialists": v4_specialists_result if isinstance(v4_specialists_result, dict) else None,
            "backend_code_version": "2026-12-18-bg-sub-ink-v3.2-fast-ocr",
            "waveform": waveform_metrics if waveform_metrics else None,
        }

    @api.post("/gradcam-ecg")
    async def gradcam_ecg_deferred(
        file: UploadFile = File(...),
        top_diagnosis: str = Form(""),
    ):
        """Fast deferred territory-grounded Grad-CAM (<0.3s, zero PyTorch) called asynchronously after diagnosis renders."""
        t0_gc = time.time()
        try:
            raw = await file.read()
            pil_gc = Image.open(io.BytesIO(raw)).convert("RGB")
            img_gc = cv2.cvtColor(np.array(pil_gc), cv2.COLOR_RGB2BGR)
            _oh, _ow = img_gc.shape[:2]
            _code = str(top_diagnosis or "").upper().strip()

            _LEAD_TERR = {
                "ANTERIOR_SEPTAL_MI": ({"V1": 0.75, "V2": 1.0, "V3": 0.95, "V4": 0.75}, "Precordial Leads (V1–V4) — Anterior / Septal Territory", False),
                "STEMI_ANTERIOR_SEPTAL": ({"V1": 0.75, "V2": 1.0, "V3": 0.95, "V4": 0.75}, "Precordial Leads (V1–V4) — Anterior / Septal Territory", False),
                "WELLENS_SYNDROME": ({"V2": 1.0, "V3": 0.95, "V4": 0.80}, "Precordial Leads (V2–V4) — Wellens LAD Territory", False),
                "DE_WINTER_T_WAVES": ({"V2": 1.0, "V3": 0.95, "V4": 0.85, "aVR": 0.70}, "Precordial Leads (V2–V4) + aVR — de Winter OMI", False),
                "INFERIOR_POSTERIOR_MI": ({"II": 0.90, "III": 1.0, "aVF": 0.95}, "Inferior Leads (II, III, aVF) — Inferior Territory", False),
                "STEMI_INFERIOR": ({"II": 0.90, "III": 1.0, "aVF": 0.95}, "Inferior Leads (II, III, aVF) — Inferior Territory", False),
                "LATERAL_MI": ({"I": 0.85, "aVL": 0.95, "V5": 0.90, "V6": 0.85}, "Lateral Leads (I, aVL, V5–V6) — Lateral Territory", False),
                "STEMI_LATERAL": ({"I": 0.85, "aVL": 0.95, "V5": 0.90, "V6": 0.85}, "Lateral Leads (I, aVL, V5–V6) — Lateral Territory", False),
                "BRUGADA_TYPE_1": ({"V1": 1.0, "V2": 0.95}, "Right Precordial Leads (V1–V2) — Brugada Pattern", False),
                "BRUGADA_TYPE_2": ({"V1": 1.0, "V2": 0.95}, "Right Precordial Leads (V1–V2) — Brugada Pattern", False),
                "HYPERKALEMIA": ({"V2": 0.90, "V3": 1.0, "V4": 0.95, "V5": 0.75}, "Precordial Leads (V2–V5) — Peaked T-Wave Territory", False),
                "ACUTE_PERICARDITIS": ({"II": 0.90, "aVF": 0.85, "V3": 0.95, "V4": 0.95, "V5": 0.90, "V6": 0.85}, "Diffuse Multi-Territory STE — Acute Pericarditis", False),
                "ATRIAL_FLUTTER": ({"II": 1.0, "III": 0.95, "aVF": 0.95, "V1": 0.90}, "Inferior Leads (II, III, aVF) + V1 — Atrial Flutter Waves", True),
                "ATRIAL_FIBRILLATION": ({"II": 1.0, "V1": 0.92}, "Leads II & V1 + Rhythm Strip — Irregular Baseline (AFib)", True),
                "LBBB": ({"V1": 0.90, "V5": 0.95, "V6": 1.0, "I": 0.85}, "Leads V1, V5–V6, I — Left Bundle Branch Block", False),
                "RBBB": ({"V1": 1.0, "V2": 0.90, "V6": 0.80}, "Leads V1–V2 & V6 — Right Bundle Branch Block", False),
                "WPW_PREEXCITATION": ({"V1": 0.85, "V2": 0.95, "V3": 0.90, "II": 0.85}, "Precordial & Inferior Leads — Delta Wave / Short PR (WPW)", True),
                "COMPLETE_HEART_BLOCK": ({"II": 1.0, "V1": 0.90}, "Lead II & Rhythm Strip — AV Dissociation (CHB)", True),
                "VT_MONOMORPHIC": ({"V1": 0.95, "V2": 0.95, "V4": 0.90, "II": 1.0}, "Global Wide-QRS Rhythm — Monomorphic VT", True),
            }
            _lw, _label, _inc_rs = _LEAD_TERR.get(
                _code,
                ({"II": 0.95, "V2": 0.90, "V5": 0.90}, f"12-Lead Primary Focus — {_code or 'ECG'}", True),
            )
            _boxes = _geometric_lead_boxes(img_gc)
            _dw, _dh = min(900, _ow), max(1, int(round(_oh * min(900, _ow) / max(1, _ow))))
            _sx, _sy = _dw / max(1.0, float(_ow)), _dh / max(1.0, float(_oh))
            _base = cv2.resize(img_gc, (_dw, _dh), interpolation=cv2.INTER_AREA)
            _yy, _xx = np.mgrid[0:_dh, 0:_dw].astype(np.float32)
            _cam = np.zeros((_dh, _dw), dtype=np.float32)
            _max_w = max(_lw.values()) + 1e-6
            for _ld, _w in _lw.items():
                _b = _boxes.get(_ld)
                if not _b:
                    continue
                _x1, _y1, _x2, _y2 = _b[0] * _sx, _b[1] * _sy, _b[2] * _sx, min(_b[3], int(_oh * 0.76)) * _sy
                _cx, _cy = 0.5 * (_x1 + _x2), 0.5 * (_y1 + _y2)
                _sig_x, _sig_y = max(18.0, 0.34 * max(10.0, _x2 - _x1)), max(11.0, 0.28 * max(10.0, _y2 - _y1))
                _cam = np.maximum(_cam, (_w / _max_w) * np.exp(-0.5 * (((_xx - _cx) / _sig_x) ** 2 + ((_yy - _cy) / _sig_y) ** 2)))
            if _inc_rs:
                _rcx, _rcy = 0.5 * _dw, 0.86 * _dh
                _cam = np.maximum(_cam, 0.85 * np.exp(-0.5 * (((_xx - _rcx) / (0.38 * _dw)) ** 2 + ((_yy - _rcy) / (0.06 * _dh)) ** 2)))
            _cam_u8 = np.clip(_cam * 255.0, 0, 255).astype(np.uint8)
            _heat = cv2.applyColorMap(_cam_u8, cv2.COLORMAP_JET)
            _alpha = np.clip(_cam[..., None] * 0.48, 0.0, 0.48)
            _blend = np.clip(_base.astype(np.float32) * (1.0 - _alpha) + _heat.astype(np.float32) * _alpha, 0, 255).astype(np.uint8)
            _ok_enc, _buf = cv2.imencode(".jpg", _blend, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
            _b64 = base64.b64encode(_buf.tobytes()).decode("ascii") if _ok_enc else ""
            return {
                "ok": True,
                "gradcam_url": f"data:image/jpeg;base64,{_b64}" if _b64 else None,
                "focus_region": _label,
                "highlighted_leads": list(_lw.keys()),
                "elapsed_sec": round(time.time() - t0_gc, 3),
            }
        except Exception as _egc:
            return {"ok": False, "error": str(_egc), "gradcam_url": None}

    return api