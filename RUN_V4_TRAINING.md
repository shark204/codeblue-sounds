# Code Blue ECG — v4 Radical Training Kit (STEMI/NSTEMI + QT Specialist)

## 1. Extract into `F:\codeblue-sounds` (PowerShell)
```powershell
cd F:\codeblue-sounds; $z = Get-ChildItem "$env:USERPROFILE\Downloads\codeblue_v4_st_qt_training_kit*.zip" | Sort-Object LastWriteTime -Descending | Select-Object -First 1; Expand-Archive -Path $z.FullName -DestinationPath "F:\codeblue-sounds" -Force
```

## 2. Launch Both A100 Trainings on Modal (Can Run in Parallel in 2 Terminals!)

### Model 1 — Acute STEMI / NSTEMI & 12-Lead ST/T Specialist (`640x960`)
```powershell
cd F:\codeblue-sounds; modal run hf_ecg_space/modal_train_v4_stemi_nstemi.py --epochs 18
```
- **GPU:** Modal A100 (~35–45 min)
- **Outputs on `codeblue-ecg-vol`:**
  - `/vol/models_v4/codeblue_v4_stemi_nstemi_fp32.onnx`
  - `/vol/models_v4/v4_stemi_nstemi_report.json`
- **Promotion Gate (Fold-10 Locked):**
  - `fold10_false_critical_rate <= 1.0%` on Pure NSR + LVH/LBBB/RBBB mimics
  - Acute STEMI territory AUC `>= 0.94`

### Model 2 — QT / QTc & Long-QT Specialist with Uncertainty (`512x1024`)
```powershell
cd F:\codeblue-sounds; modal run hf_ecg_space/modal_train_v4_qt_specialist.py --epochs 18
```
- **GPU:** Modal A100 (~30–40 min)
- **Outputs on `codeblue-ecg-vol`:**
  - `/vol/models_v4/codeblue_v4_qt_specialist_fp32.onnx`
  - `/vol/models_v4/v4_qt_specialist_report.json`
- **Promotion Gate (Fold-10 Locked):**
  - `fold10_lqt480_fpr <= 1.0%` (eliminates false Long QT hijacks on NSR/STEMI/LAFB/IVCD)
  - `fold10_qtcf_mae_ms <= 14.0 ms`

## 3. Wire into Cloud Run (`hf_ecg_space/modal_app.py`)
After both `.onnx` + `.json` reports pass Fold-10 gates:
1. Copy `/vol/models_v4/*.onnx` and `/vol/models_v4/*.json` into your Cloud Run model bucket / image.
2. Import `CodeBlueV4SpecialistEngine` from `hf_ecg_space/onnx_v4_specialist_adapter.py` inside `modal_app.py` and attach `v4_stemi` and `v4_qt` to the `/analyze` JSON response.
3. Share the two Fold-10 JSON reports with Gemini to wire the exact calibrated thresholds into `app/api/ecg-analyze/route.ts` and `lib/ecgRules.ts` in one clean deploy!
