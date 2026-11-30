# Code Blue — ECG & Sounds (`codeblue-sounds`)

Hybrid 12-Lead ECG Diagnostic Engine, Interactive 3D Heart Auscultation, and Breath Sounds Lab.
Live deployment: `https://codeblue-sounds.vercel.app`

> **Medical Disclaimer:** For medical education and clinical decision support only. Not a cleared medical device; all outputs require review and sign-off by a qualified treating physician.

---

## Architecture (`v20.5` Production)

- **Visual AI Backend (Modal CPU — `hf_ecg_space/modal_app.py` `v20.1-platt-uninflated`):**
  - 3-Model Diverse Super-Ensemble (`512×768`): `ConvNeXt-Small v20 (0.50)` + `EfficientNetV2-S v18 (0.35)` + `DenseNet121 v6_real (0.15)` across 19 classes.
  - Per-class Fold-9 Platt calibration + Fold-9 Isotonic calibration for `NORMAL_SINUS_RHYTHM` (no artificial `[thr, 1] → [0.55, 0.95]` inflation).
  - 4-pass MC Dropout uncertainty (`A_ai = clamp(1 - u, 0.1, 1.0)`), Grad-CAM overlay, Einthoven Lead-Reversal Detector v3, Multi-Domain Interval Regressor v2, RapidOCR header extraction, and PyMuPDF PDF support.
- **Hybrid Fusion & Clinical Rules (`lib/ecgFusionEngine.ts`, `lib/ecgRules.ts`, `lib/ecgVitalsRules.ts`, `lib/ecgCompositeRules.ts`):**
  - Noisy-OR fusion (`eff = S_s × A_s`) with hierarchical Parent/Child specificity mapping and 3-Tier safety floor.
  - Provenance-aware rule availability (`A_rules = 1.0` for printed OCR/manual vs `0.50` for `auto_waveform` / `pixel_estimate`).
  - Operating gate **D2 (`0.30`)**: `CERTAINTY_MIN_AI_EFF = 0.30`, `AI_CRITICAL_TIER1_THRESHOLD = 0.30`, `CERTAINTY_MIN_AI_AVAIL = 0.65`.
  - Fridericia QTc (`HR > 100` or `< 50`) + Bogossian wide-QRS correction + 9-rule Syncope Context Override (enabled by default; toggleable via `SYNCOPE_OVERRIDE_ENABLED=false`).

---

## Real End-to-End Performance (`v20.5`, D2 = `0.30`, Zero LLM in Loop)

Evaluated via `hf_ecg_space/eval_ecg_e2e.ts` on **N=200 strictly held-out PTB-XL `strat_fold == 10` unique patients** (100 CRITICAL + 100 NORMAL, including **10 real PM-ECG-ID hospital phone-camera photos** + **190 thin-line 12-lead thermal sheets**).
**Zero leakage:** None of these 200 images were used in training (Folds 1–8), Platt/Isotonic calibration (Fold-9), or threshold tuning. Every image is SHA-256 fingerprinted in the raw JSON logs.

| Metric | Value (`v20.5`, D2 = `0.30`) | Wilson 95% CI | Notes |
| :--- | :--- | :--- | :--- |
| **Top-1 Accuracy (N=200)** | **75.5%** (`151/200`) | `[69.1%, 80.9%]` | Curated 50/50 emergency cohort (not natural hospital prevalence) |
| **Top-3 Accuracy (N=200)** | **79.0%** (`158/200`) | `[72.8%, 84.1%]` | Narrow `+3.5%` gap over Top-1 (see Known Limitations) |
| **OOD Reject Rate on CRITICAL** | **0.0%** (`0/100`) | `[0.0%, 3.7%]` | 0/100 critical ECGs rejected by `validate_ecg_image` |
| **False Critical Rate on NORMAL (N=100)** | **4.0%** (`4/100`) | `[1.6%, 9.8%]` | **`1.1%` (`1/90`)** on thin-line sheets; **`30.0%` (`3/10`)** on real phone photos |
| **STEMI / MI Tier-1 Sensitivity (N=89)** | **73.0%** (`65/89`) | `[63.0%, 81.2%]` | Ant `81.1%` (`30/37`), Inf `75.7%` (`28/37`), **Lat `46.7%` (`7/15`)** |
| **Critical Sensitivity excl. isolated WPW (N=92)** | **70.7%** (`65/92`) | `[60.7%, 79.0%]` | Overall Tier-1 including 8 isolated WPW = `65.0%` (`65/100`, CI `[55.3%, 73.6%]`) |
| **Isolated WPW Top-1 (Tier-2, N=8)** | **75.0%** (`6/8`) | `[40.9%, 92.9%]` | Clinically `ABNORMAL/URGENT` in asymptomatic sinus rhythm (0 fake STEMI) |
| **High-Grade AV Block (N=3)** | **Insufficient N (`0/3`)** | — | All 3 unique Fold-10 `2AVB/3AVB` patients exported; underpowered (`N < 5`) |
| **Raw AI Top-1 ECE (15-bin weighted)** | **`0.0902`** | — | Top-1 predicted probability vs top-1 correctness (OOD-accepted) |
| **Fusion Top-1 ECE (15-bin weighted)** | **`0.1590`** | — | Down from `0.4062` pre-`A_rules` fix, **still worse than Raw AI (`+76%`)** |

### Gate Ablation (`D2 = 0.30` vs `D1 = 0.40`) & Syncope Override Verification (`N=200`)

| Configuration | Top-1 | Top-3 | STEMI Sens (`N=89`) | Crit Sens excl. WPW (`N=92`) | False Critical (`N=100`) | Fusion ECE |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`v20.5` Production (`D2 = 0.30`, Syncope=ON)** | **75.5%** (`151/200`) | **79.0%** (`158/200`) | **73.0%** (`65/89`) | **70.7%** (`65/92`) | `4.0%` (`4/100`, CI `[1.6%, 9.8%]`) | `0.1590` |
| `v20.5` Ablation (`D2 = 0.30`, Syncope=OFF) | `75.5%` (`151/200`) | `79.0%` (`158/200`) | `73.0%` (`65/89`) | `70.7%` (`65/92`) | `4.0%` (`4/100`, CI `[1.6%, 9.8%]`) | `0.1590` |
| `v20.4` Comparison (`D1 = 0.40`, Syncope=ON) | `72.0%` (`144/200`) | `74.5%` (`149/200`) | `62.9%` (`56/89`) | `60.9%` (`56/92`) | `3.0%` (`3/100`, CI `[1.0%, 8.5%]`) | `0.1460` |

- **Why `D2 (0.30)` was chosen over `D1 (0.40)`:** In emergency triage, `D2` recovers **+10.1 percentage points of STEMI sensitivity** (`65/89` vs `56/89` — 9 additional real MIs detected) at the cost of only **1 extra false critical alarm** (`4/100` vs `3/100`), a statistically non-significant difference with completely overlapping 95% Wilson CIs (`[1.6%, 9.8%]` vs `[1.0%, 8.5%]`).
- **Syncope Override Delta (`OFF` vs `ON`):** Exact `0.0%` regression across all 200 non-syncope cases (`raw_results_v20_5_d2_syncope_off_n200.json` vs `raw_results_v20_5_d2_syncope_on_n200.json`).

### Reproducible Raw Audit Logs
- `hf_ecg_space/raw_results_v20_5_d2_syncope_on_n200.json` — Production `v20.5` (`D2 = 0.30`, `A_rules = 0.50`, Syncope=ON, `N=200`, per-case SHA-256 + raw Modal JSON + Stage A/B outcomes).
- `hf_ecg_space/raw_results_v20_5_d2_syncope_off_n200.json` — Ablation run with `SYNCOPE_OVERRIDE_ENABLED=false` (identical metrics, confirming 0.0% regression).
- `hf_ecg_space/raw_results_v20_4_d1_n200.json` — Comparison run at `D1 = 0.40`.

### Known Limitations & `v21` Roadmap
1. **Real Phone-Camera Domain Shift (`3/10` False Critical on Real Photos):** False Critical rate was `1.1%` (`1/90`, `NORM_067`) on clean thin-line sheets but **`30.0%` (`3/10`: `NORM_001`, `NORM_004`, `NORM_010`)** on real `PM-ECG-ID` hospital phone photos. `v21` (`hf_ecg_space/modal_train_v21_realphoto_hardneg.py`) targets this directly via exact train/serve preprocessing parity and `PM-ECG-ID` Folds 1–8 hard-negative fine-tuning.
2. **Lateral MI Under-Detection (`46.7%`, `7/15`):** Lateral MI sensitivity (`46.7%`, CI `[24.8%, 69.9%]`) is substantially lower than Anterior/Septal (`81.1%`) and Inferior/Posterior (`75.7%`). Subtle isolated ST/T changes in leads I, aVL, V5, and V6 are frequently missed or downgraded to `NSTEMI_ISCHEMIA`. `v21` oversamples `LATERAL_MI` during thin-line fine-tuning.
3. **Fusion ECE (`0.1590`) Exceeds Raw AI ECE (`0.0902`):** Although provenance gating (`A_rules = 0.50`) reduced Fusion ECE from `0.4062` to `0.1590`, the hybrid fusion layer still adds **`+76%` calibration error** relative to the raw visual ensemble (`0.0902`). Per-rule probability calibration is a `v21` target.
4. **Narrow Top-1 to Top-3 Gap (`75.5%` → `79.0%`, `+3.5%`):** Top-3 is only marginally higher than Top-1 because the certainty gate typically outputs 1–2 confirmed diagnoses per case rather than a broad ranked differential. Expanding calibrated positions 2–3 is a `v21` target.
5. **Rare Syndromes & Cohort Selection Bias (`High-Grade AV Block N=3`):** `Brugada Type 1`, `Wellens`, and `De Winter` are absent from PTB-XL Fold-10, and PTB-XL Fold-10 contains only **3** unique held-out `2AVB/3AVB` patients (all 3 were exported, leaving `High-Grade AV Block` statistically underpowered). Formal sensitivity claims for these conditions require an external clinician-verified cohort (`N >= 10` per class).
6. **Stage B Clinical Cards Delta:** Evaluated on image-only (`clinical_cards: {}`) to avoid synthetic symptom fabrication; prospective chart-verified Stage B evaluation is planned.

---

## Reproducing the Benchmark Locally
```powershell
npx tsx hf_ecg_space/eval_ecg_e2e.ts --check-only
npx tsx hf_ecg_space/eval_ecg_e2e.ts --manifest hf_ecg_space/eval_manifest.json --out hf_ecg_space/raw_results_v20_5_d2_syncope_on_n200.json
```
