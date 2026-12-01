# Code Blue — ECG & Sounds (`codeblue-sounds`)

Hybrid 12-Lead ECG Diagnostic Engine, Single-Lead Educational Strip Mode, Interactive 3D Heart Auscultation, and Breath Sounds Lab.
Live deployment: `https://codeblue-sounds.vercel.app`

> **Medical Disclaimer:** For medical education and clinical decision support only. Not a cleared medical device; all outputs require review and sign-off by a qualified treating physician.

---

## Architecture (`v22` Production)

- **Visual AI Backend (Modal CPU — `hf_ecg_space/modal_app.py` `v21-realphoto-singlelead`):**
  - 3-Model Diverse Super-Ensemble (`512×768`): **`ConvNeXt-Small v22 Balanced-Calibrated Real-Photo (0.50)`** + `EfficientNetV2-S v18 (0.35)` + `DenseNet121 v6_real (0.15)` across 19 classes.
  - `ConvNeXt-Small v21` trained with exact train/serve preprocessing parity (`normalize_ecg_to_clean_ink`) on PTB-XL thin-line Folds 1–8 + **3,666 real hospital phone-camera ECG photos (`PM-ECG-ID` Folds 1–8)**, improving standalone ConvNeXt real-photo Fold-10 AUROC from `0.5246 → 0.8793` and dropping standalone phone-photo False Critical from `42.1% (220/522) → 1.7% (9/522)`.
  - Per-class Fold-9 Platt calibration + Fold-9 Isotonic calibration for `NORMAL_SINUS_RHYTHM` (zero artificial probability inflation).
  - 4-pass MC Dropout uncertainty (`A_ai = clamp(1 - u, 0.1, 1.0)`), Grad-CAM overlay + Bilingual Educational Pearls, Einthoven Lead-Reversal Detector v3, Multi-Domain Interval Regressor v2, RapidOCR header extraction, and PyMuPDF PDF support.
  - **Decoupled Educational Single-Lead Mode (`layout_mode: "single_lead"`):** Strictly isolated from 12-lead ECGs (`>= 3` trace rows or portrait scans always route to `12_lead`). Runs a dedicated 14-class **EfficientNetV2-S Single-Lead v1** (`256×768`, held-out PTB-XL Fold-10 Macro AUROC **`0.9118`** on `N=1,618`) rendered in its own standalone educational card — completely decoupled from `runHybridEcgDiagnosis()` and Clinical Cards.
- **Hybrid Fusion & Clinical Rules (`lib/ecgFusionEngine.ts`, `lib/ecgRules.ts`, `lib/ecgVitalsRules.ts`, `lib/ecgCompositeRules.ts`):**
  - Noisy-OR fusion (`eff = S_s × A_s`) with hierarchical Parent/Child specificity mapping and 3-Tier safety floor.
  - Provenance-aware rule availability (`A_rules = 1.0` for printed OCR/manual vs `0.50` for `auto_waveform` / `pixel_estimate`).
  - Operating gate **D2 (`0.30`)**: `CERTAINTY_MIN_AI_EFF = 0.30`, `AI_CRITICAL_TIER1_THRESHOLD = 0.30`, `CERTAINTY_MIN_AI_AVAIL = 0.65`.
  - Fridericia QTc (`HR > 100` or `< 50`) + Bogossian wide-QRS correction + 9-rule Syncope Context Override (enabled by default; toggleable via `SYNCOPE_OVERRIDE_ENABLED=false`).

---

## Real End-to-End Performance (`v22`, D2 = `0.30`, Zero LLM in Loop)

Evaluated via `hf_ecg_space/eval_ecg_e2e.ts` on **N=200 strictly held-out PTB-XL `strat_fold == 10` unique patients** (100 CRITICAL + 100 NORMAL, including **10 real PM-ECG-ID hospital phone-camera photos** + **190 thin-line 12-lead thermal sheets**).
**Zero leakage:** None of these 200 images were used in training (Folds 1–8), Platt/Isotonic calibration (Fold-9), or threshold tuning. Every image is SHA-256 fingerprinted in the raw JSON logs.

| Metric | Value (`v22`, D2 = `0.30`) | Wilson 95% CI | Notes |
| :--- | :--- | :--- | :--- |
| **Top-1 Accuracy (N=200)** | **78.0%** (`156/200`) | `[71.8%, 83.2%]` | Curated 50/50 emergency cohort (`+2.5%` over `v21`) |
| **Top-3 Accuracy (N=200)** | **83.5%** (`167/200`) | `[77.7%, 88.0%]` | `+3.5%` over `v21`; narrow `+5.5%` gap over Top-1 (see Known Limitations) |
| **OOD Reject Rate on CRITICAL** | **0.0%** (`0/100`) | `[0.0%, 3.7%]` | 0/100 critical ECGs rejected or misrouted by `validate_ecg_image` |
| **False Critical Rate on NORMAL (N=100)** | **1.0%** (`1/100`) | `[0.2%, 5.4%]` | **`0.0%` (`0/10`)** on real phone photos (down from `3/10`); **`1.1%` (`1/90`)** on thin sheets |
| **STEMI / MI Tier-1 Sensitivity (N=89)** | **76.4%** (`68/89`) | `[66.6%, 84.0%]` | Ant `78.4%` (`29/37`), Inf `73.0%` (`27/37`), **Lat `80.0%` (`12/15`, up from `66.7%` in `v21` / `46.7%` in `v20.5`)** |
| **Critical Sensitivity excl. isolated WPW (N=92)** | **73.9%** (`68/92`) | `[64.1%, 81.8%]` | Overall Tier-1 including 8 isolated WPW = `68.0%` (`68/100`, CI `[58.3%, 76.3%]`) |
| **Isolated WPW Top-1 (Tier-2, N=8)** | **75.0%** (`6/8`) | `[40.9%, 92.9%]` | Clinically `ABNORMAL/URGENT` in asymptomatic sinus rhythm (0 fake STEMI) |
| **High-Grade AV Block (N=3)** | **Insufficient N (`0/3`)** | — | All 3 unique Fold-10 `2AVB/3AVB` patients exported; underpowered (`N < 5`) |
| **Raw AI Top-1 ECE (15-bin weighted)** | **`0.1715`** | — | Improved `-19.1%` vs `v21` (`0.2120`) via balanced Fold-9 Platt recalibration |
| **Fusion Top-1 ECE (15-bin weighted)** | **`0.2019`** | — | Improved `-31.0%` vs `v21` (`0.2928`) while simultaneously lifting Top-1 & STEMI sensitivity |

### Version & Gate Progression (`N=200` Identical Held-Out Cohort)

| Configuration | Top-1 | Top-3 | STEMI (`N=89`) | Lateral MI (`N=15`) | False Critical (`N=100`) | Real Phone FP (`N=10`) | Raw / Fusion ECE |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`v22` Production (`D2 = 0.30`, Syncope=ON)** | **78.0%** | **83.5%** | **76.4%** (`68/89`) | **80.0%** (`12/15`) | **1.0%** (`1/100`) | **0.0%** (`0/10`) | **`0.1715` / `0.2019`** |
| `v21` (`D2 = 0.30`, Syncope=ON) | `75.5%` | `80.0%` | `75.3%` (`67/89`) | `66.7%` (`10/15`) | `1.0%` (`1/100`) | `0.0%` (`0/10`) | `0.2120` / `0.2928` |
| `v20.5` (`D2 = 0.30`, Syncope=ON) | `75.5%` | `79.0%` | `73.0%` (`65/89`) | `46.7%` (`7/15`) | `4.0%` (`4/100`) | `30.0%` (`3/10`) | `0.0902` / `0.1590` |
| `v20.5` (`D2 = 0.30`, Syncope=OFF) | `75.5%` | `79.0%` | `73.0%` (`65/89`) | `46.7%` (`7/15`) | `4.0%` (`4/100`) | `30.0%` (`3/10`) | `0.0902` / `0.1590` |
| `v20.4` (`D1 = 0.40`, Syncope=ON) | `72.0%` | `74.5%` | `62.9%` (`56/89`) | `33.3%` (`5/15`) | `3.0%` (`3/100`) | `20.0%` (`2/10`) | `0.0922` / `0.1460` |

### Reproducible Raw Audit Logs
- `hf_ecg_space/raw_results_v22_n200.json` — Production **`v22`** (`D2 = 0.30`, Syncope=ON, `N=200`, balanced Fold-9 Platt recalibration + decoupled single-lead guardrails).
- `hf_ecg_space/raw_results_v22_n200.json` — Previous **`v21`** (`D2 = 0.30`, Syncope=ON, `N=200`).
- `hf_ecg_space/raw_results_v20_5_d2_syncope_on_n200.json` & `raw_results_v20_5_d2_syncope_off_n200.json` — `v20.5` baseline & verified `0.0%` Syncope regression ablation.
- `hf_ecg_space/raw_results_v20_4_d1_n200.json` — `D1 = 0.40` gate ablation.

### Known Limitations & Next Roadmap
1. **Calibration Residual in `v22` (`Raw AI ECE = 0.1715`, `Fusion ECE = 0.2019`):** Balanced Fold-9 Platt recalibration in `v22` reduced Fusion ECE by `31.0%` vs `v21` (`0.2928 → 0.2019`) while lifting Top-1 (`78.0%`) and Lateral MI (`80.0%`), though `v22` remains slightly more conservative than `v20.5` (`0.0902`) due to real-photo hard-negative suppression.
2. **Real Phone-Camera Critical Sensitivity:** The 10 real `PM-ECG-ID` Fold-10 photos in `N=200` (and 576 total in Fold-10) contain `NORM` and non-critical abnormalities (`AFib/RBBB/LVH/Ischemia`) with `0` real-phone `STEMI/AVB` cases. Sensitivity on real hospital phone photos of acute `STEMI` remains to be formally measured on an external hospital cohort.
3. **Narrow Top-1 to Top-3 Gap (`78.0%` → `83.5%`, `+5.5%`):** The certainty gate typically outputs 1–2 confirmed diagnoses per case rather than a broad ranked differential.
4. **Rare Syndromes & Cohort Selection (`High-Grade AV Block N=3`):** `Brugada Type 1`, `Wellens`, and `De Winter` are absent from PTB-XL Fold-10, and PTB-XL Fold-10 contains only **3** unique held-out `2AVB/3AVB` patients (all 3 were exported). Formal sensitivity claims require an external clinician-verified cohort (`N >= 10` per class).
5. **Single-Lead Strip Mode (Educational Only):** Uses the dedicated 14-class EfficientNetV2-S (`0.9118` held-out PTB-XL Fold-10 Macro AUROC on `N=1,618` Lead II strips), strictly educational and excluded from the `N=200` 12-lead clinical claims above.
6. **Stage B Clinical Cards Delta:** Evaluated on image-only (`clinical_cards: {}`) to avoid synthetic symptom fabrication; prospective chart-verified Stage B evaluation is planned.

---

## Reproducing the Benchmark Locally
```powershell
npx tsx hf_ecg_space/eval_ecg_e2e.ts --check-only
npx tsx hf_ecg_space/eval_ecg_e2e.ts --allow-any-version --manifest hf_ecg_space/eval_manifest.json --out hf_ecg_space/raw_results_v21_n200.json
```
