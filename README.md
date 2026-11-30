# Code Blue — ECG & Sounds (`codeblue-sounds`)

Hybrid 12-Lead ECG Diagnostic Engine, Single-Lead Educational Strip Mode, Interactive 3D Heart Auscultation, and Breath Sounds Lab.
Live deployment: `https://codeblue-sounds.vercel.app`

> **Medical Disclaimer:** For medical education and clinical decision support only. Not a cleared medical device; all outputs require review and sign-off by a qualified treating physician.

---

## Architecture (`v21` Production)

- **Visual AI Backend (Modal CPU — `hf_ecg_space/modal_app.py` `v21-realphoto-singlelead`):**
  - 3-Model Diverse Super-Ensemble (`512×768`): **`ConvNeXt-Small v21 Real-Photo (0.50)`** + `EfficientNetV2-S v18 (0.35)` + `DenseNet121 v6_real (0.15)` across 19 classes.
  - `ConvNeXt-Small v21` trained with exact train/serve preprocessing parity (`normalize_ecg_to_clean_ink`) on PTB-XL thin-line Folds 1–8 + **3,666 real hospital phone-camera ECG photos (`PM-ECG-ID` Folds 1–8)**, improving standalone ConvNeXt real-photo Fold-10 AUROC from `0.5246 → 0.8793` and dropping standalone phone-photo False Critical from `42.1% (220/522) → 1.7% (9/522)`.
  - Per-class Fold-9 Platt calibration + Fold-9 Isotonic calibration for `NORMAL_SINUS_RHYTHM` (zero artificial probability inflation).
  - 4-pass MC Dropout uncertainty (`A_ai = clamp(1 - u, 0.1, 1.0)`), Grad-CAM overlay + Bilingual Educational Pearls, Einthoven Lead-Reversal Detector v3, Multi-Domain Interval Regressor v2, RapidOCR header extraction, and PyMuPDF PDF support.
  - **Isolated Educational Single-Lead Strip Mode (`layout_mode: "single_lead"`):** Strictly isolated from 12-lead ECGs (`>= 3` horizontal trace rows always route to `12_lead`). Uses a 1D algorithmic waveform analyzer (not a benchmarked DL classifier) and automatically bypasses Clinical Cards.
- **Hybrid Fusion & Clinical Rules (`lib/ecgFusionEngine.ts`, `lib/ecgRules.ts`, `lib/ecgVitalsRules.ts`, `lib/ecgCompositeRules.ts`):**
  - Noisy-OR fusion (`eff = S_s × A_s`) with hierarchical Parent/Child specificity mapping and 3-Tier safety floor.
  - Provenance-aware rule availability (`A_rules = 1.0` for printed OCR/manual vs `0.50` for `auto_waveform` / `pixel_estimate`).
  - Operating gate **D2 (`0.30`)**: `CERTAINTY_MIN_AI_EFF = 0.30`, `AI_CRITICAL_TIER1_THRESHOLD = 0.30`, `CERTAINTY_MIN_AI_AVAIL = 0.65`.
  - Fridericia QTc (`HR > 100` or `< 50`) + Bogossian wide-QRS correction + 9-rule Syncope Context Override (enabled by default; toggleable via `SYNCOPE_OVERRIDE_ENABLED=false`).

---

## Real End-to-End Performance (`v21`, D2 = `0.30`, Zero LLM in Loop)

Evaluated via `hf_ecg_space/eval_ecg_e2e.ts` on **N=200 strictly held-out PTB-XL `strat_fold == 10` unique patients** (100 CRITICAL + 100 NORMAL, including **10 real PM-ECG-ID hospital phone-camera photos** + **190 thin-line 12-lead thermal sheets**).
**Zero leakage:** None of these 200 images were used in training (Folds 1–8), Platt/Isotonic calibration (Fold-9), or threshold tuning. Every image is SHA-256 fingerprinted in the raw JSON logs.

| Metric | Value (`v21`, D2 = `0.30`) | Wilson 95% CI | Notes |
| :--- | :--- | :--- | :--- |
| **Top-1 Accuracy (N=200)** | **75.5%** (`151/200`) | `[69.1%, 80.9%]` | Curated 50/50 emergency cohort (not natural hospital prevalence) |
| **Top-3 Accuracy (N=200)** | **80.0%** (`160/200`) | `[73.9%, 85.0%]` | Narrow `+4.5%` gap over Top-1 (see Known Limitations) |
| **OOD Reject Rate on CRITICAL** | **0.0%** (`0/100`) | `[0.0%, 3.7%]` | 0/100 critical ECGs rejected or misrouted by `validate_ecg_image` |
| **False Critical Rate on NORMAL (N=100)** | **1.0%** (`1/100`) | `[0.2%, 5.4%]` | **`0.0%` (`0/10`)** on real phone photos (down from `3/10`); **`1.1%` (`1/90`)** on thin sheets |
| **STEMI / MI Tier-1 Sensitivity (N=89)** | **75.3%** (`67/89`) | `[65.4%, 83.1%]` | Ant `78.4%` (`29/37`), Inf `75.7%` (`28/37`), **Lat `66.7%` (`10/15`, up from `46.7%`)** |
| **Critical Sensitivity excl. isolated WPW (N=92)** | **72.8%** (`67/92`) | `[63.0%, 80.9%]` | Overall Tier-1 including 8 isolated WPW = `67.0%` (`67/100`, CI `[57.3%, 75.4%]`) |
| **Isolated WPW Top-1 (Tier-2, N=8)** | **75.0%** (`6/8`) | `[40.9%, 92.9%]` | Clinically `ABNORMAL/URGENT` in asymptomatic sinus rhythm (0 fake STEMI) |
| **High-Grade AV Block (N=3)** | **Insufficient N (`0/3`)** | — | All 3 unique Fold-10 `2AVB/3AVB` patients exported; underpowered (`N < 5`) |
| **Raw AI Top-1 ECE (15-bin weighted)** | **`0.2120`** | — | Increased from `0.0902` (`v20.5`) due to `3×` normal-heavy Fold-9 Platt fit (see Limitations) |
| **Fusion Top-1 ECE (15-bin weighted)** | **`0.2928`** | — | Higher than Raw AI (`+38%`); balanced Fold-9 Platt refit + per-rule calibration planned for `v22` |

### Version & Gate Progression (`N=200` Identical Held-Out Cohort)

| Configuration | Top-1 | Top-3 | STEMI (`N=89`) | Lateral MI (`N=15`) | False Critical (`N=100`) | Real Phone FP (`N=10`) | Raw / Fusion ECE |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`v21` Production (`D2 = 0.30`, Syncope=ON)** | **75.5%** | **80.0%** | **75.3%** (`67/89`) | **66.7%** (`10/15`) | **1.0%** (`1/100`) | **0.0%** (`0/10`) | `0.2120` / `0.2928` |
| `v20.5` (`D2 = 0.30`, Syncope=ON) | `75.5%` | `79.0%` | `73.0%` (`65/89`) | `46.7%` (`7/15`) | `4.0%` (`4/100`) | `30.0%` (`3/10`) | `0.0902` / `0.1590` |
| `v20.5` (`D2 = 0.30`, Syncope=OFF) | `75.5%` | `79.0%` | `73.0%` (`65/89`) | `46.7%` (`7/15`) | `4.0%` (`4/100`) | `30.0%` (`3/10`) | `0.0902` / `0.1590` |
| `v20.4` (`D1 = 0.40`, Syncope=ON) | `72.0%` | `74.5%` | `62.9%` (`56/89`) | `33.3%` (`5/15`) | `3.0%` (`3/100`) | `20.0%` (`2/10`) | `0.0922` / `0.1460` |

### Reproducible Raw Audit Logs
- `hf_ecg_space/raw_results_v21_n200.json` — Production **`v21`** (`D2 = 0.30`, Syncope=ON, `N=200`, per-case SHA-256 + raw Modal JSON + Stage A/B outcomes).
- `hf_ecg_space/raw_results_v20_5_d2_syncope_on_n200.json` & `raw_results_v20_5_d2_syncope_off_n200.json` — `v20.5` baseline & verified `0.0%` Syncope regression ablation.
- `hf_ecg_space/raw_results_v20_4_d1_n200.json` — `D1 = 0.40` gate ablation.

### Known Limitations & `v22` Roadmap
1. **Calibration Shift in `v21` (`Raw AI ECE = 0.2120`, `Fusion ECE = 0.2928`):** While `v21` eliminated real-phone False Criticals (`3/10 → 0/10`) and lifted Lateral MI (`46.7% → 66.7%`) and STEMI (`73.0% → 75.3%`), repeating normal-heavy Fold-9 `PM-ECG-ID` photos `3×` during Platt fitting shifted probability calibration upward in ECE compared to `v20.5` (`0.0902 / 0.1590`). Refitting balanced Fold-9 Platt scaling (CPU-only, no retraining needed) + per-rule calibration is the top `v22` priority.
2. **Real Phone-Camera Critical Sensitivity:** The 10 real `PM-ECG-ID` Fold-10 photos in `N=200` (and 576 total in Fold-10) contain `NORM` and non-critical abnormalities (`AFib/RBBB/LVH/Ischemia`) with `0` real-phone `STEMI/AVB` cases. Sensitivity on real hospital phone photos of acute `STEMI` remains to be formally measured on an external hospital cohort.
3. **Narrow Top-1 to Top-3 Gap (`75.5%` → `80.0%`, `+4.5%`):** The certainty gate typically outputs 1–2 confirmed diagnoses per case rather than a broad ranked differential.
4. **Rare Syndromes & Cohort Selection (`High-Grade AV Block N=3`):** `Brugada Type 1`, `Wellens`, and `De Winter` are absent from PTB-XL Fold-10, and PTB-XL Fold-10 contains only **3** unique held-out `2AVB/3AVB` patients (all 3 were exported). Formal sensitivity claims require an external clinician-verified cohort (`N >= 10` per class).
5. **Single-Lead Strip Mode (Educational Only):** Uses an algorithmic 1D waveform extractor (not a benchmarked deep-learning model) and is excluded from the `N=200` statistical claims above.
6. **Stage B Clinical Cards Delta:** Evaluated on image-only (`clinical_cards: {}`) to avoid synthetic symptom fabrication; prospective chart-verified Stage B evaluation is planned.

---

## Reproducing the Benchmark Locally
```powershell
npx tsx hf_ecg_space/eval_ecg_e2e.ts --check-only
npx tsx hf_ecg_space/eval_ecg_e2e.ts --allow-any-version --manifest hf_ecg_space/eval_manifest.json --out hf_ecg_space/raw_results_v21_n200.json
```
