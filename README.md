# Code Blue — ECG & Sounds (`codeblue-sounds`)

Hybrid 12-Lead ECG Diagnostic Engine, Interactive 3D Heart Auscultation, and Breath Sounds Lab.
Live deployment: `https://codeblue-sounds.vercel.app`

> **Medical Disclaimer:** For medical education and clinical decision support only. Not a cleared medical device; all outputs require review and sign-off by a qualified treating physician.

---

## Architecture (`v20.4` Production)

- **Visual AI Backend (Modal CPU — `hf_ecg_space/modal_app.py` `v20.1-platt-uninflated`):**
  - 3-Model Diverse Super-Ensemble (`512×768`): `ConvNeXt-Small v20 (0.50)` + `EfficientNetV2-S v18 (0.35)` + `DenseNet121 v6_real (0.15)` across 19 classes.
  - Per-class Fold-9 Platt calibration + Fold-9 Isotonic calibration for `NORMAL_SINUS_RHYTHM` (no artificial `[thr, 1] → [0.55, 0.95]` inflation).
  - 4-pass MC Dropout uncertainty (`A_ai = clamp(1 - u, 0.1, 1.0)`), Grad-CAM overlay, Einthoven Lead-Reversal Detector v3, Multi-Domain Interval Regressor v2, RapidOCR header extraction, and PyMuPDF PDF support.
- **Hybrid Fusion & Clinical Rules (`lib/ecgFusionEngine.ts`, `lib/ecgRules.ts`, `lib/ecgVitalsRules.ts`, `lib/ecgCompositeRules.ts`):**
  - Noisy-OR fusion (`eff = S_s × A_s`) with hierarchical Parent/Child specificity mapping and 3-Tier safety floor.
  - Provenance-aware rule availability (`A_rules = 1.0` for printed OCR/manual vs `0.50` for `auto_waveform` / `pixel_estimate`).
  - Operating gate **D1**: `CERTAINTY_MIN_AI_EFF = 0.40`, `AI_CRITICAL_TIER1_THRESHOLD = 0.40`, `CERTAINTY_MIN_AI_AVAIL = 0.65`.
  - Fridericia QTc (`HR > 100` or `< 50`) + Bogossian wide-QRS correction + 9-rule Syncope Context Override (with `NSR >= 0.75` and athlete benign-AVB guards).

---

## Real End-to-End Performance (`v20.4`, Image-Only, Zero LLM in Loop)

Evaluated via `hf_ecg_space/eval_ecg_e2e.ts` on **N=200 strictly held-out PTB-XL `strat_fold == 10` unique patients** (100 CRITICAL + 100 NORMAL, including **10 real PM-ECG-ID hospital phone-camera photos** + **190 thin-line 12-lead thermal sheets**).
**Zero leakage:** None of these 200 images were used in training (Folds 1–8), Platt/Isotonic calibration (Fold-9), or threshold tuning. Every image is SHA-256 fingerprinted in the raw JSON log.

| Metric | Value (`v20.4`, D1 = `0.40`) | Wilson 95% CI | Notes |
| :--- | :--- | :--- | :--- |
| **Top-1 Accuracy (N=200)** | **72.0%** (`144/200`) | `[65.4%, 77.8%]` | Curated 50/50 emergency cohort (not natural hospital prevalence) |
| **Top-3 Accuracy (N=200)** | **74.5%** (`149/200`) | `[68.0%, 80.0%]` | — |
| **OOD Reject Rate on CRITICAL** | **0.0%** (`0/100`) | `[0.0%, 3.7%]` | 0/100 critical ECGs rejected by `validate_ecg_image` |
| **False Critical Rate on NORMAL (N=100)** | **3.0%** (`3/100`) | `[1.0%, 8.5%]` | **`1.1%` (`1/90`)** on thin-line sheets; **`20.0%` (`2/10`)** on real phone photos |
| **STEMI / MI Tier-1 Sensitivity (N=89)** | **62.9%** (`56/89`) | `[52.5%, 72.2%]` | Ant `70.3%` (`26/37`), Inf `67.6%` (`25/37`), Lat `33.3%` (`5/15`) |
| **Critical Sensitivity excl. isolated WPW (N=92)** | **60.9%** (`56/92`) | `[50.7%, 70.2%]` | Overall Tier-1 including 8 isolated WPW = `56.0%` (`56/100`) |
| **Isolated WPW Top-1 (Tier-2, N=8)** | **75.0%** (`6/8`) | `[40.9%, 92.9%]` | Clinically `ABNORMAL/URGENT` when asymptomatic sinus rhythm |
| **High-Grade AV Block (N=3)** | **Insufficient N (`0/3`)** | — | Statistically underpowered (`N < 5`); excluded from sensitivity claims |
| **Raw AI Top-1 ECE (15-bin weighted)** | **`0.0922`** | — | Top-1 predicted probability vs top-1 correctness (OOD-accepted) |
| **Fusion Top-1 ECE (15-bin weighted)** | **`0.1460`** | — | Down from `0.4062` pre-`A_rules` fix (`v20.1`) |

### Reproducible Raw Audit Logs
- `hf_ecg_space/raw_results_v20_4_d1_n200.json` — Production `v20.4` (`D1 = 0.40`, `A_rules = 0.50`, `N=200`, per-case SHA-256 + raw Modal JSON + Stage A/B outcomes).
- `hf_ecg_space/raw_results_v20_4_syncope_n200.json` — Verified zero regression with `SYNCOPE_OVERRIDE_ENABLED=true`.
- `hf_ecg_space/raw_results_v20_3_n200.json` — Comparison run at `D2 = 0.30` (`Top-1 = 75.5%`, `STEMI = 73.0%`, `False Critical = 4.0%`, `Fusion ECE = 0.1590`).

### Known Limitations & `v21` Roadmap
1. **Real Phone-Camera Domain Shift:** False Critical rate was `1.1%` (`1/90`) on clean thin-line sheets but `2/10` on real `PM-ECG-ID` phone photos (`NORM_004`, `NORM_010`). `v21` will add hard-negative phone-photo fine-tuning.
2. **Rare Syndromes Not in PTB-XL Fold-10:** `Brugada Type 1`, `Wellens`, and `De Winter` are absent from PTB-XL Fold-10 and require an external clinician-verified cohort (`N >= 10` per class) for formal sensitivity reporting.
3. **High-Grade AV Block (`N=3`):** Underpowered in Fold-10; requires larger external cohort.
4. **Stage B Clinical Cards Delta:** Evaluated on image-only (`clinical_cards: {}`) to avoid synthetic symptom fabrication; prospective chart-verified Stage B evaluation is planned.

---

## Reproducing the Benchmark Locally
```powershell
npx tsx hf_ecg_space/eval_ecg_e2e.ts --check-only
npx tsx hf_ecg_space/eval_ecg_e2e.ts --manifest hf_ecg_space/eval_manifest.json --out hf_ecg_space/raw_results_v20_4_d1_n200.json
```
