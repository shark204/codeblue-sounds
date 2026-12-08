import os, json, hashlib
import numpy as np
import cv2
import onnxruntime as ort

LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]
RHYTHM_CHECK_HEADS = ["y_AFIB", "y_AFLT", "y_SVT", "y_PVC", "y_PAC", "y_BIGU", "y_AVB1", "v1_HIGH_GRADE_AV_BLOCK"]

def _ort_session(path: str, threads: int = 4) -> ort.InferenceSession:
    so = ort.SessionOptions()
    so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    so.intra_op_num_threads = threads
    return ort.InferenceSession(path, sess_options=so, providers=["CPUExecutionProvider"])

def _prep_image(img_bgr: np.ndarray, h: int, w: int) -> np.ndarray:
    rgb = cv2.cvtColor(cv2.resize(img_bgr, (w, h), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB)
    x = rgb.astype(np.float32) / 255.0
    mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    std  = np.array([0.229, 0.224, 0.225], dtype=np.float32)
    return np.transpose((x - mean) / std, (2, 0, 1))[None, :, :, :]

def _sigmoid(x: np.ndarray) -> np.ndarray:
    return 1.0 / (1.0 + np.exp(-np.clip(x, -20.0, 20.0)))

class CodeBlueOnnxV2Engine:
    def __init__(self, models_dir: str = "/vol/models_v2", threads: int = 4):
        self.models_dir = models_dir
        # A build identity the response can carry. The model files are baked into the image, so their sizes
        # plus the container's build id are enough to tell one deployed build from another; without it a
        # difference between two runs cannot be attributed to the build or to the input.
        h = hashlib.sha256()
        for _name in ("codeblue_ecg_v2_main_fp32.onnx", "codeblue_ecg_v2_rhythm_fp32.onnx", "pwave_fp32.onnx"):
            try:
                _st = os.stat(os.path.join(models_dir, _name))
                h.update(f"{_name}:{_st.st_size}".encode())
            except OSError:
                h.update(f"{_name}:missing".encode())
        h.update(os.environ.get("MODAL_BUILD_ID", "local").encode())
        self.build_sha = h.hexdigest()[:12]
        with open(os.path.join(models_dir, "codeblue_ecg_v2_fold10_report.json")) as f:
            self.main_meta = json.load(f)
        with open(os.path.join(models_dir, "rhythm_val_test_report.json")) as f:
            self.rhy_meta = json.load(f)
        self.main_sess = _ort_session(os.path.join(models_dir, "codeblue_ecg_v2_main_fp32.onnx"), threads)
        self.rhy_sess  = _ort_session(os.path.join(models_dir, "codeblue_ecg_v2_rhythm_fp32.onnx"), threads)
        self.pw_sess   = _ort_session(os.path.join(models_dir, "pwave_fp32.onnx"), threads)
        self.main_heads = self.main_meta["heads"]
        self.main_thr   = self.main_meta["thresholds"]
        self.rhy_heads  = list(self.rhy_meta["thresholds"].keys())

    def predict_image(self, img_bgr: np.ndarray, rhythm_crop_bgr=None, rhythm_mode: str = "auto") -> dict:
        x_main = _prep_image(img_bgr, self.main_meta["img_h"], self.main_meta["img_w"])
        lg, st_mm, t_mv = self.main_sess.run(None, {"image": x_main})
        p_main = _sigmoid(lg[0])
        probs = {h: round(float(p_main[i]), 4) for i, h in enumerate(self.main_heads)}

        rhythm_ran = False
        # auto  : the shipped gate, any rhythm head inside 0.15-0.85
        # always: run the branch on every image, to measure what the gate is costing
        # off   : never run it, the baseline the other two are compared against
        if rhythm_mode == "off" or rhythm_crop_bgr is None:
            _run_rhythm = False
        elif rhythm_mode == "always":
            _run_rhythm = True
        else:
            _run_rhythm = any(0.15 <= probs.get(h, 0.0) <= 0.85 for h in RHYTHM_CHECK_HEADS)
        if _run_rhythm:
            x_r = _prep_image(rhythm_crop_bgr, 192, 1536)
            p_r = _sigmoid(self.rhy_sess.run(None, {"image": x_r})[0][0])
            for i, h in enumerate(self.rhy_heads):
                probs[h] = round(float(0.65 * p_r[i] + 0.35 * probs.get(h, float(p_r[i]))), 4)
            rhythm_ran = True

        fired = [h for h, p in probs.items() if p >= self.main_thr.get(h, 0.5)]
        return {
            "probs_v2": probs,
            "fired_v2": fired,
            "st_j60_mm": {ld: round(float(st_mm[0][i]), 3) for i, ld in enumerate(LEADS)},
            "t_amp_mv": {ld: round(float(t_mv[0][i]), 3) for i, ld in enumerate(LEADS)},
            "rhythm_branch_ran": rhythm_ran,
            "rhythm_mode": rhythm_mode,
            "build_sha": self.build_sha,
        }

    def analyze_pwave(self, trace_12x2500: np.ndarray, fs: int = 250) -> dict:
        x = np.asarray(trace_12x2500, dtype=np.float32)[None, :, :]
        probs = _sigmoid(self.pw_sess.run(None, {"ecg_250hz": x})[0][0])
        def _spans(m, min_len=8, gap=6):
            idx = np.where(m)[0]
            if len(idx) == 0: return []
            return [(int(s[0]), int(s[-1]), int((s[0] + s[-1]) // 2))
                    for s in np.split(idx, np.where(np.diff(idx) > gap)[0] + 1) if len(s) >= min_len]
        p_sp, q_sp = _spans(probs[0] >= 0.5, 8, 6), _spans(probs[1] >= 0.5, 8, 10)
        n_p, n_q = len(p_sp), len(q_sp)
        p_rate = None
        if n_p >= 2:
            pp = np.diff([c for _, _, c in p_sp]) / fs
            pp = pp[(pp >= 0.25) & (pp <= 2.5)]
            if len(pp): p_rate = round(float(60.0 / np.median(pp)), 1)
        prs, conducted = [], 0
        q_on = [qo for qo, _, _ in q_sp]
        for po, _, _ in p_sp:
            nxt = [qo for qo in q_on if po + int(0.08 * fs) <= qo <= po + int(0.42 * fs)]
            if nxt: prs.append((nxt[0] - po) * 1000.0 / fs); conducted += 1
        noncond = max(0, n_p - conducted)
        pr_med = round(float(np.median(prs)), 1) if prs else None
        pr_sd  = round(float(np.std(prs)), 1) if len(prs) >= 3 else None
        ratio  = round(float(n_p / n_q), 3) if n_q > 0 else None
        dissoc = bool((pr_sd is not None and pr_sd >= 40.0 and noncond >= 1)
                      or (ratio is not None and ratio >= 1.35 and (pr_sd is None or pr_sd >= 35.0)))
        return {
            "p_present": n_p >= 2, "p_rate": p_rate, "pr_median": pr_med, "pr_sd": pr_sd,
            "p_qrs_ratio": ratio, "av_dissociation": dissoc, "nonconducted_p_waves": int(noncond),
        }
