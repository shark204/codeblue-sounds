"""One-time export + Dynamic INT8 quantization for auxiliary PyTorch ECG models.

Reads /vol/outputs/{ecg_lead_reversal_v4.pt, ecg_morph_v2.pt, ecg_interval_regressor.pt},
exports each to ONNX, applies Dynamic INT8 quantization, writes aux_int8_meta.json,
and leaves all original .pt files untouched as fallback backups.
"""
import json
import os
import tempfile
import torch
import torch.nn as nn
import timm
from onnxruntime.quantization import quantize_dynamic, QuantType

OUT_DIR = "/vol/outputs"
meta = {}


def export_and_quantize(model: nn.Module, dummy_shape: tuple, out_int8_path: str):
    model.eval()
    x = torch.randn(*dummy_shape, dtype=torch.float32)
    with tempfile.NamedTemporaryFile(suffix=".onnx", delete=False) as tf:
        fp32_path = tf.name
    try:
        torch.onnx.export(
            model,
            x,
            fp32_path,
            input_names=["input"],
            output_names=["output"],
            opset_version=17,
            do_constant_folding=True,
        )
        quantize_dynamic(fp32_path, out_int8_path, weight_type=QuantType.QUInt8)
        print(f"OK {os.path.basename(out_int8_path)}: {os.path.getsize(out_int8_path) / 1e6:.1f} MB")
    finally:
        if os.path.exists(fp32_path):
            os.remove(fp32_path)
        if os.path.exists(fp32_path + ".data"):
            os.remove(fp32_path + ".data")


# 1) Lead-Reversal v4 (384x512)
rev_pt = os.path.join(OUT_DIR, "ecg_lead_reversal_v4.pt")
if os.path.exists(rev_pt):
    ck = torch.load(rev_pt, map_location="cpu", weights_only=False)

    class _RevV4Export(nn.Module):
        def __init__(self, arch_name):
            super().__init__()
            self.backbone = timm.create_model(arch_name, pretrained=False, num_classes=0)
            dim = self.backbone.num_features
            self.cls_head = nn.Linear(dim, 4)
            self.pol_head = nn.Sequential(nn.Linear(dim, 64), nn.GELU(), nn.Linear(64, 4), nn.Tanh())

        def forward(self, x):
            return self.cls_head(self.backbone(x))

    m_rev = _RevV4Export(ck.get("arch", "convnext_tiny.fb_in22k_ft_in1k_384"))
    m_rev.load_state_dict(ck["state_dict"])
    meta["rev_v4_threshold"] = float(ck.get("threshold", 0.50))
    export_and_quantize(m_rev, (1, 3, 384, 512), os.path.join(OUT_DIR, "ecg_lead_reversal_v4_int8.onnx"))
    del m_rev, ck

# 2) Per-Lead Morphology v2 (384x512)
morph_pt = os.path.join(OUT_DIR, "ecg_morph_v2.pt")
if os.path.exists(morph_pt):
    ck = torch.load(morph_pt, map_location="cpu", weights_only=False)
    m_morph = timm.create_model(ck.get("arch", "convnext_tiny.fb_in22k_ft_in1k_384"), pretrained=False, num_classes=48)
    m_morph.load_state_dict(ck["state_dict"])
    meta["morph_leads"] = list(ck.get("leads", ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]))
    meta["morph_thresholds"] = dict(ck.get("thresholds", {"ste": 0.60, "std": 0.60, "twi": 0.65}))
    export_and_quantize(m_morph, (1, 3, 384, 512), os.path.join(OUT_DIR, "ecg_morph_v2_int8.onnx"))
    del m_morph, ck

# 3) Deep ECG Interval Regressor (512x768)
int_pt = os.path.join(OUT_DIR, "ecg_interval_regressor.pt")
if os.path.exists(int_pt):
    ck = torch.load(int_pt, map_location="cpu", weights_only=False)
    m_int = timm.create_model(ck.get("arch", "tf_efficientnetv2_s.in21k_ft_in1k"), pretrained=False, num_classes=7)
    m_int.load_state_dict(ck["state_dict"])
    meta["int_scales"] = list(ck.get("scales", [100.0, 200.0, 120.0, 400.0, 420.0]))
    export_and_quantize(m_int, (1, 3, 512, 768), os.path.join(OUT_DIR, "ecg_interval_regressor_int8.onnx"))
    del m_int, ck

meta_path = os.path.join(OUT_DIR, "aux_int8_meta.json")
with open(meta_path, "w", encoding="utf-8") as f:
    json.dump(meta, f, indent=2)
print("Saved metadata:", meta_path, meta)
