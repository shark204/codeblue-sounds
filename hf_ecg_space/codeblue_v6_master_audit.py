#!/usr/bin/env python3
"""
CODE BLUE BANK — MASTER AUDIT SUITE (3 Pipeline Edits + Stage-2 Subtle ER/OMI + Camera Robustness)
Run inside OVH Docker container:
  docker exec codeblue-ecg-ai python3 /tmp/codeblue_v6_master_audit.py
"""
import os, sys, json, time, math, urllib.request
import numpy as np
import cv2

AI_URL = os.environ.get("AI_URL", "http://127.0.0.1:8080/analyze")
STAGE2_ONNX = os.environ.get("STAGE2_ONNX", "/vol/models_v4/codeblue_omni_v6_stage2_fp32.onnx")

def render_synthetic_12lead(mode="normal", h=768, w=1152):
    """Render deterministic 12-lead ECG test images for each audit scenario."""
    img = np.full((h, w, 3), (255, 242, 244), dtype=np.uint8)
    for x in range(0, w, 24): cv2.line(img, (x, 0), (x, h), (240, 190, 200), 1)
    for y in range(0, h, 24): cv2.line(img, (0, y), (w, y), (240, 190, 200), 1)

    # Lead polarity map: +1 upright, -1 inverted
    pol = {
        "I": 1.0, "II": 1.0, "III": 0.6, "aVR": -1.0, "aVL": 0.7, "aVF": 0.9,
        "V1": -0.8, "V2": -0.4, "V3": 0.2, "V4": 0.8, "V5": 1.0, "V6": 1.0,
    }
    if mode == "la_ra_swap":
        pol["I"] = -1.0; pol["aVR"] = +1.0  # Normal V5-V6 (+1.0) -> LA-RA swap!
    elif mode == "dextrocardia":
        pol["I"] = -1.0; pol["aVR"] = +1.0; pol["V1"] = +0.5; pol["V5"] = -0.8; pol["V6"] = -0.9
    elif mode == "precordial_swap":
        pol["V1"] = +0.85; pol["V2"] = -0.85; pol["V3"] = +0.85

    layout = [["I", "aVR", "V1", "V4"], ["II", "aVL", "V2", "V5"], ["III", "aVF", "V3", "V6"]]
    row_h, col_w = (h - 60) // 4, (w - 40) // 4

    def draw_trace(x0, x1, yc, p_sign, tremor=False):
        xs = np.arange(x0 + 20, x1 - 10)
        ys = np.full(len(xs), float(yc), dtype=np.float32)
        if tremor:
            # High-frequency Parkinsonian baseline fuzz (>35 reversals / 100px) + preserved QRS spikes
            ys += 2.2 * np.sin(np.arange(len(xs)) * 1.45)
        for bx in range(45, len(xs) - 25, 110):
            ys[bx - 3 : bx + 4] -= p_sign * np.array([6, 18, 36, 48, 32, 12, -8])
            ys[bx + 18 : bx + 32] -= p_sign * 8.0 * np.sin(np.linspace(0, np.pi, 14))
        pts = np.stack([xs.astype(np.int32), np.clip(ys, 6, h - 6).astype(np.int32)], axis=1).reshape(-1, 1, 2)
        cv2.polylines(img, [pts], False, (18, 18, 22), 2, lineType=cv2.LINE_AA)

    for r_i in range(3):
        yc = 40 + int((r_i + 0.5) * row_h)
        for c_i in range(4):
            ld = layout[r_i][c_i]
            draw_trace(20 + c_i * col_w, 20 + (c_i + 1) * col_w, yc, pol[ld], tremor=(mode == "tremor"))
    draw_trace(20, w - 20, 40 + int(3.5 * row_h), pol["II"], tremor=(mode == "tremor"))

    if mode == "moire_bent":
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        mo = np.sin((xx * 0.6 + yy * 0.4) * 0.7) * 18.0
        img = np.clip(img.astype(np.float32) + mo[:, :, None], 0, 255).astype(np.uint8)
    return img

def post_ecg(img_bgr):
    ok, buf = cv2.imencode(".png", img_bgr)
    assert ok
    boundary = "----CodeBlueAuditBoundary"
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="audit.png"\r\n'
        f"Content-Type: image/png\r\n\r\n"
    ).encode() + buf.tobytes() + f"\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(AI_URL, data=body, headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))

def main():
    print("=" * 76)
    print("  CODE BLUE BANK — MASTER AUDIT (EDITS 1-3 + STAGE-2 OMNI V6 CHECK)")
    print("=" * 76)
    passed = failed = 0

    def chk(name, cond, detail):
        nonlocal passed, failed
        tag = "PASS" if cond else "FAIL"
        if cond: passed += 1
        else: failed += 1
        print(f"  [{tag}] {name:34s} | {detail}")

    # SUITE A: Edit #1 (Muscle Tremor Guard & Zero VF Hijack)
    print("\n[SUITE A] Edit #1 — Muscle Tremor Guard & Anti-VF Hijack")
    res_tr = post_ecg(render_synthetic_12lead("tremor"))
    top_codes = [d.get("code") for d in (res_tr.get("ai_diagnoses") or [])[:2]]
    chk("tremor_detected_flag", bool(res_tr.get("tremor_artifact_detected")), f"tremor={res_tr.get('tremor_artifact_detected')} top={top_codes}")
    chk("tremor_zero_vf_hijack", "VF_OR_POLYMORPHIC_VT" not in top_codes, f"top={top_codes}")

    # SUITE B: Edit #3 (Lead Placement: LA-RA Swap vs Dextrocardia vs Precordial Swap)
    print("\n[SUITE B] Edit #3 — Lead Placement Physics (LA-RA vs Dextrocardia vs V1-V6 Swap)")
    res_lara = post_ecg(render_synthetic_12lead("la_ra_swap"))
    lp_lara = res_lara.get("lead_placement_check") or {}
    chk("la_ra_arm_swap_classified", lp_lara.get("placement_subtype") == "LIMB_LA_RA_REVERSAL", f"subtype={lp_lara.get('placement_subtype')}")

    res_dex = post_ecg(render_synthetic_12lead("dextrocardia"))
    lp_dex = res_dex.get("lead_placement_check") or {}
    chk("true_dextrocardia_classified", lp_dex.get("placement_subtype") == "DEXTROCARDIA_SUSPECT", f"subtype={lp_dex.get('placement_subtype')} dex={lp_dex.get('dextrocardia_suspect')}")

    res_prec = post_ecg(render_synthetic_12lead("precordial_swap"))
    lp_prec = res_prec.get("lead_placement_check") or {}
    chk("precordial_swap_detected", bool(lp_prec.get("precordial_swap_alert")), f"subtype={lp_prec.get('placement_subtype')}")

    # SUITE C: Camera / Moiré Robustness Check
    print("\n[SUITE C] Camera / Moire Robustness (Zero False VF/Brugada Hijack)")
    res_mo = post_ecg(render_synthetic_12lead("moire_bent"))
    mo_top = [d.get("code") for d in (res_mo.get("ai_diagnoses") or [])[:2]]
    chk("moire_zero_vf_brugada_hijack", not any(c in ("VF_OR_POLYMORPHIC_VT", "BRUGADA_TYPE_1") for c in mo_top), f"top={mo_top}")

    # SUITE D: Stage-2 OmniECG v6 ONNX Check (if deployed to /vol/models_v4/)
    print("\n[SUITE D] Stage-2 OmniECG v6 ONNX Verification")
    if os.path.exists(STAGE2_ONNX):
        import onnxruntime as ort
        sess = ort.InferenceSession(STAGE2_ONNX, providers=["CPUExecutionProvider"])
        t0 = time.perf_counter()
        outs = sess.run(None, {"input": np.zeros((1, 3, 512, 768), dtype=np.float32)})
        ms = (time.perf_counter() - t0) * 1000.0
        chk("stage2_onnx_6_heads_loaded", len(outs) == 6 and outs[5].shape[-1] == 8, f"heads={len(outs)} subtle_dim={outs[5].shape[-1]} cpu={ms:.1f}ms")
    else:
        print(f"  [SKIP] {STAGE2_ONNX} not deployed yet (run Kaggle Stage-2 notebook first, then copy ONNX here)")

    print("\n" + "=" * 76)
    print(f"  SUMMARY: {passed} PASSED | {failed} FAILED")
    print("=" * 76)
    sys.exit(1 if failed > 0 else 0)

if __name__ == "__main__":
    main()
