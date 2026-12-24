# Code Blue ECG Engine — 100-Case Real Clinical ECG Audit Report

- **Generated**: 2026-12-24 11:14 UTC
- **Dataset**: Real 12-Lead Hospital ECGs (PTB-XL Official Held-Out Fold 10, zero synthetic waveforms)
- **Completed**: 92 / 92 (42.1 min)
- **Summary**: **68 PASS** | **4 WARN** | **20 FAIL** | **0 ERROR**

## Category Breakdown

| Category | Total | PASS | WARN | FAIL |
|---|---:|---:|---:|---:|
| 01_PURE_NSR (Pure Normal Sinus Rhythm (Specificity)) | 10 | 10 | 0 | 0 |
| 02_ANT_STEMI_MI (Anterior / Septal / Anterolateral MI) | 6 | 4 | 0 | 2 |
| 03_INF_STEMI_MI (Inferior / Inferolateral / Posterior MI) | 6 | 5 | 0 | 1 |
| 04_LAT_MI (Lateral MI) | 4 | 2 | 0 | 2 |
| 05_NSTEMI_ISCHEMIA (Subendocardial Ischemia / NSTEMI) | 6 | 6 | 0 | 0 |
| 06_AFIB (Atrial Fibrillation) | 6 | 5 | 0 | 1 |
| 07_AFLT (Atrial Flutter) | 5 | 5 | 0 | 0 |
| 08_CLBBB (Complete LBBB) | 6 | 6 | 0 | 0 |
| 09_CRBBB (Complete RBBB) | 6 | 5 | 0 | 1 |
| 10_LVH (Left Ventricular Hypertrophy) | 5 | 4 | 0 | 1 |
| 11_PACEMAKER (Pacemaker Rhythm) | 5 | 5 | 0 | 0 |
| 12_1AVB (First-Degree AV Block) | 5 | 5 | 0 | 0 |
| 13_HIGH_AVB (2nd / 3rd Degree AV Block) | 4 | 3 | 0 | 1 |
| 14_WPW (WPW Pre-excitation) | 4 | 3 | 0 | 1 |
| 17_PVC_ECTOPY (Ventricular Ectopy / PVCs) | 4 | 0 | 0 | 4 |
| 18_LONG_QT (Long QT Syndrome) | 2 | 0 | 0 | 2 |
| 19_SIX_LEAD_SUBSET (Real 6-Lead Subsets (Limb & Precordial)) | 4 | 0 | 4 | 0 |
| 20_SINGLE_LEAD_REJECT (Real Single-Lead Strips (Must Reject)) | 4 | 0 | 0 | 4 |

## Detailed Results (Failures & Warnings First)

- **R013 [FAIL]** `ecg_id=17419` (F10) | `02_ANT_STEMI_MI` | `hospital_pink_scan` | `12_lead` | 23.8s  
  SCP=['AMI'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.91)  
  Notes: Missed expected ['ANTERIOR_SEPTAL_MI', 'LATERAL_MI', 'NSTEMI_ISCHEMIA', 'OLD_MI_PATHOLOGIC_Q'] | got [('NORMAL_SINUS_RHYTHM', 0.9085)]
- **R016 [FAIL]** `ecg_id=12545` (F10) | `02_ANT_STEMI_MI` | `wide_3row_no_rhythm` | `12_lead` | 27.0s  
  SCP=['ASMI', 'DIG'] | HR=None (None) | QRS=None | QTc=None | top=LVH(0.78), FIRST_DEGREE_AV_BLOCK(0.12)  
  Notes: Missed expected ['ANTERIOR_SEPTAL_MI', 'LATERAL_MI', 'NSTEMI_ISCHEMIA', 'OLD_MI_PATHOLOGIC_Q'] | got [('LVH', 0.7754), ('FIRST_DEGREE_AV_BLOCK', 0.1173)]
- **R020 [FAIL]** `ecg_id=1737` (F10) | `03_INF_STEMI_MI` | `phone_camera_moire` | `12_lead` | 26.7s  
  SCP=['IMI'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.80)  
  Notes: Missed expected ['INFERIOR_POSTERIOR_MI', 'NSTEMI_ISCHEMIA', 'OLD_MI_PATHOLOGIC_Q', 'POSTERIOR_STEMI'] | got [('NORMAL_SINUS_RHYTHM', 0.8045)]
- **R023 [FAIL]** `ecg_id=5826` (F10) | `04_LAT_MI` | `low_contrast_faint_ink` | `12_lead` | 22.8s  
  SCP=['ALMI', 'LAFB'] | HR=None (None) | QRS=None | QTc=None | top=FIRST_DEGREE_AV_BLOCK(0.92), FASCICULAR_BLOCK(0.85), LVH(0.12)  
  Notes: Missed expected ['ANTERIOR_SEPTAL_MI', 'LATERAL_MI', 'NSTEMI_ISCHEMIA', 'OLD_MI_PATHOLOGIC_Q'] | got [('FIRST_DEGREE_AV_BLOCK', 0.9238), ('FASCICULAR_BLOCK', 0.8471), ('LVH', 0.1235)]
- **R026 [FAIL]** `ecg_id=15810` (F10) | `04_LAT_MI` | `phone_camera_moire` | `12_lead` | 26.6s  
  SCP=['LAFB', 'LMI'] | HR=None (None) | QRS=None | QTc=None | top=FASCICULAR_BLOCK(0.99), LVH(0.15)  
  Notes: Missed expected ['ANTERIOR_SEPTAL_MI', 'LATERAL_MI', 'NSTEMI_ISCHEMIA', 'OLD_MI_PATHOLOGIC_Q'] | got [('FASCICULAR_BLOCK', 0.9863), ('LVH', 0.1478)]
- **R034 [FAIL]** `ecg_id=15834` (F10) | `06_AFIB` | `wide_3row_no_rhythm` | `12_lead` | 25.9s  
  SCP=['AFIB'] | HR=None (None) | QRS=None | QTc=None | top=LVH(0.94), NSTEMI_ISCHEMIA(0.85), FASCICULAR_BLOCK(0.29)  
  Notes: Missed expected ['ATRIAL_FIBRILLATION', 'ATRIAL_FIBRILLATION_RVR'] | got [('LVH', 0.9408), ('NSTEMI_ISCHEMIA', 0.8456), ('FASCICULAR_BLOCK', 0.2878)]
- **R052 [FAIL]** `ecg_id=18671` (F10) | `09_CRBBB` | `wide_3row_no_rhythm` | `12_lead` | 27.4s  
  SCP=['CRBBB', 'LPFB'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FIBRILLATION(0.94), FASCICULAR_BLOCK(0.81), NSTEMI_ISCHEMIA(0.65)  
  Notes: Missed expected ['BIFASCICULAR_BLOCK', 'RBBB'] | got [('ATRIAL_FIBRILLATION', 0.9413), ('FASCICULAR_BLOCK', 0.8135), ('NSTEMI_ISCHEMIA', 0.6524)]
- **R059 [FAIL]** `ecg_id=16045` (F10) | `10_LVH` | `low_contrast_faint_ink` | `12_lead` | 23.0s  
  SCP=['LVH'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.82)  
  Notes: Missed expected ['LVH'] | got [('NORMAL_SINUS_RHYTHM', 0.8182)]
- **R073 [FAIL]** `ecg_id=11500` (F10) | `13_HIGH_AVB` | `hospital_pink_scan` | `12_lead` | 24.9s  
  SCP=['3AVB', 'CRBBB', 'LAFB'] | HR=None (None) | QRS=None | QTc=None | top=FASCICULAR_BLOCK(1.00), LVH(0.76), NSTEMI_ISCHEMIA(0.69), ATRIAL_FIBRILLATION(0.61)  
  Notes: Missed expected ['AV_BLOCK_2_MOBITZ_I', 'AV_BLOCK_2_MOBITZ_II', 'COMPLETE_HEART_BLOCK', 'FIRST_DEGREE_AV_BLOCK'] | got [('FASCICULAR_BLOCK', 0.9957), ('LVH', 0.7624), ('NSTEMI_ISCHEMIA', 0.6882), ('ATRIAL_FIBRILLATION', 0.6076)]
- **R076 [FAIL]** `ecg_id=17885` (F10) | `14_WPW` | `wide_3row_no_rhythm` | `12_lead` | 26.1s  
  SCP=['WPW'] | HR=None (None) | QRS=None | QTc=None | top=LVH(0.98), NSTEMI_ISCHEMIA(0.23), VENTRICULAR_ECTOPY(0.95)  
  Notes: Missed expected ['WPW_PATTERN'] | got [('LVH', 0.9849), ('NSTEMI_ISCHEMIA', 0.2333), ('VENTRICULAR_ECTOPY', 0.9479)]
- **R079 [FAIL]** `ecg_id=8153` (F10) | `17_PVC_ECTOPY` | `hospital_pink_scan` | `12_lead` | 22.9s  
  SCP=['PVC'] | HR=None (None) | QRS=None | QTc=None | top=PAC_ATRIAL_ECTOPY(0.00), VENTRICULAR_ECTOPY(0.99)  
  Notes: Missed expected ['LONG_QT_OR_ECTOPY', 'PREMATURE_VENTRICULAR_COMPLEX', 'PVC_ECTOPY', 'VENTRICULAR_BIGEMINY'] | got [('PAC_ATRIAL_ECTOPY', 0.0), ('VENTRICULAR_ECTOPY', 0.9878)]
- **R080 [FAIL]** `ecg_id=10755` (F10) | `17_PVC_ECTOPY` | `phone_camera_moire` | `12_lead` | 25.4s  
  SCP=['ISCIN', 'PVC'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(0.95), LVH(0.21), VENTRICULAR_ECTOPY(0.99)  
  Notes: Missed expected ['LONG_QT_OR_ECTOPY', 'PREMATURE_VENTRICULAR_COMPLEX', 'PVC_ECTOPY', 'VENTRICULAR_BIGEMINY'] | got [('NSTEMI_ISCHEMIA', 0.9505), ('LVH', 0.208), ('VENTRICULAR_ECTOPY', 0.9879)]
- **R081 [FAIL]** `ecg_id=6224` (F10) | `17_PVC_ECTOPY` | `clean_digital` | `12_lead` | 23.4s  
  SCP=['ASMI', 'PVC'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(0.99), FASCICULAR_BLOCK(0.96), LVH(0.89), VENTRICULAR_ECTOPY(1.00)  
  Notes: Missed expected ['LONG_QT_OR_ECTOPY', 'PREMATURE_VENTRICULAR_COMPLEX', 'PVC_ECTOPY', 'VENTRICULAR_BIGEMINY'] | got [('NSTEMI_ISCHEMIA', 0.9924), ('FASCICULAR_BLOCK', 0.9587), ('LVH', 0.8916), ('VENTRICULAR_ECTOPY', 0.9959)]
- **R082 [FAIL]** `ecg_id=9306` (F10) | `17_PVC_ECTOPY` | `wide_3row_no_rhythm` | `12_lead` | 26.1s  
  SCP=['1AVB', 'ASMI', 'IRBBB', 'LAO/LAE', 'PVC'] | HR=None (None) | QRS=None | QTc=None | top=RBBB(0.99), NSTEMI_ISCHEMIA(0.66), LVH(0.30), VENTRICULAR_ECTOPY(0.89)  
  Notes: Missed expected ['LONG_QT_OR_ECTOPY', 'PREMATURE_VENTRICULAR_COMPLEX', 'PVC_ECTOPY', 'VENTRICULAR_BIGEMINY'] | got [('RBBB', 0.9886), ('NSTEMI_ISCHEMIA', 0.6616), ('LVH', 0.2961), ('VENTRICULAR_ECTOPY', 0.889)]
- **R083 [FAIL]** `ecg_id=8032` (F10) | `18_LONG_QT` | `low_contrast_faint_ink` | `12_lead` | 22.5s  
  SCP=['LNGQT'] | HR=None (None) | QRS=None | QTc=None | top=FIRST_DEGREE_AV_BLOCK(0.29)  
  Notes: Missed expected ['LONG_QT', 'LONG_QT_OR_ECTOPY'] | got [('FIRST_DEGREE_AV_BLOCK', 0.2855)]
- **R084 [FAIL]** `ecg_id=18363` (F10) | `18_LONG_QT` | `bedside_monitor_dark` | `12_lead` | 25.8s  
  SCP=['IMI', 'LNGQT'] | HR=None (None) | QRS=None | QTc=None | top=FIRST_DEGREE_AV_BLOCK(0.85), FASCICULAR_BLOCK(0.27)  
  Notes: Missed expected ['LONG_QT', 'LONG_QT_OR_ECTOPY'] | got [('FIRST_DEGREE_AV_BLOCK', 0.851), ('FASCICULAR_BLOCK', 0.2711)]
- **R089 [FAIL]** `ecg_id=7443` (F10) | `20_SINGLE_LEAD_REJECT` | `low_contrast_faint_ink` | `single_lead` | 5.4s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=[]  
  Notes: Did NOT reject real single-lead strip! invalid=False reason=single_lead_not_supported top=[]
- **R090 [FAIL]** `ecg_id=8133` (F10) | `20_SINGLE_LEAD_REJECT` | `bedside_monitor_dark` | `single_lead` | 32.9s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.80)  
  Notes: Did NOT reject real single-lead strip! invalid=False reason=None top=['NORMAL_SINUS_RHYTHM']
- **R091 [FAIL]** `ecg_id=10824` (F10) | `20_SINGLE_LEAD_REJECT` | `hospital_pink_scan` | `single_lead` | 3.7s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=[]  
  Notes: Did NOT reject real single-lead strip! invalid=False reason=single_lead_not_supported top=[]
- **R092 [FAIL]** `ecg_id=6151` (F10) | `20_SINGLE_LEAD_REJECT` | `phone_camera_moire` | `single_lead` | 3.7s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=[]  
  Notes: Did NOT reject real single-lead strip! invalid=False reason=single_lead_not_supported top=[]
- **R085 [WARN]** `ecg_id=417` (F10) | `19_SIX_LEAD_SUBSET` | `hospital_pink_scan` | `limb_only` | 25.7s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.80), LVH(0.12)  
  Notes: Accepted valid 6-lead limb_only (detected subset=None); Accepted without rejection, but subset tag=None (expected limb_only)
- **R086 [WARN]** `ecg_id=18639` (F10) | `19_SIX_LEAD_SUBSET` | `phone_camera_moire` | `precordial_only` | 28.1s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.91)  
  Notes: Accepted valid 6-lead precordial_only (detected subset=None); Accepted without rejection, but subset tag=None (expected precordial_only)
- **R087 [WARN]** `ecg_id=10666` (F10) | `19_SIX_LEAD_SUBSET` | `clean_digital` | `limb_only` | 25.4s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.91)  
  Notes: Accepted valid 6-lead limb_only (detected subset=None); Accepted without rejection, but subset tag=None (expected limb_only)
- **R088 [WARN]** `ecg_id=10687` (F10) | `19_SIX_LEAD_SUBSET` | `wide_3row_no_rhythm` | `precordial_only` | 25.6s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(1.00)  
  Notes: Accepted valid 6-lead precordial_only (detected subset=None); Accepted without rejection, but subset tag=None (expected precordial_only)
- **R001 [PASS]** `ecg_id=7069` (F10) | `01_PURE_NSR` | `hospital_pink_scan` | `12_lead` | 24.6s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.99)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM'])
- **R002 [PASS]** `ecg_id=4945` (F10) | `01_PURE_NSR` | `phone_camera_moire` | `12_lead` | 28.0s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(1.00)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM'])
- **R003 [PASS]** `ecg_id=15001` (F10) | `01_PURE_NSR` | `clean_digital` | `12_lead` | 24.2s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(1.00)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM'])
- **R004 [PASS]** `ecg_id=6047` (F10) | `01_PURE_NSR` | `wide_3row_no_rhythm` | `12_lead` | 26.1s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.91), LVH(0.17)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM', 'LVH'])
- **R005 [PASS]** `ecg_id=9850` (F10) | `01_PURE_NSR` | `low_contrast_faint_ink` | `12_lead` | 24.2s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.80), FIRST_DEGREE_AV_BLOCK(0.13)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM', 'FIRST_DEGREE_AV_BLOCK'])
- **R006 [PASS]** `ecg_id=19867` (F10) | `01_PURE_NSR` | `bedside_monitor_dark` | `12_lead` | 23.4s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(1.00)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM'])
- **R007 [PASS]** `ecg_id=7376` (F10) | `01_PURE_NSR` | `hospital_pink_scan` | `12_lead` | 24.7s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(1.00)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM'])
- **R008 [PASS]** `ecg_id=8902` (F10) | `01_PURE_NSR` | `phone_camera_moire` | `12_lead` | 27.1s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(1.00)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM'])
- **R009 [PASS]** `ecg_id=17888` (F10) | `01_PURE_NSR` | `clean_digital` | `12_lead` | 24.7s  
  SCP=['IVCD', 'NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.92)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM'])
- **R010 [PASS]** `ecg_id=892` (F10) | `01_PURE_NSR` | `wide_3row_no_rhythm` | `12_lead` | 24.6s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(0.61), VENTRICULAR_ECTOPY(0.99)  
  Notes: Clean NSR specificity (HR=None [None], top=['NSTEMI_ISCHEMIA', 'VENTRICULAR_ECTOPY'])
- **R011 [PASS]** `ecg_id=3827` (F10) | `02_ANT_STEMI_MI` | `low_contrast_faint_ink` | `12_lead` | 23.9s  
  SCP=['ASMI', 'IMI', 'ISC_', 'LAFB', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=FASCICULAR_BLOCK(1.00), STEMI(0.99), NSTEMI_ISCHEMIA(0.99), VENTRICULAR_ECTOPY(0.97)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA', 'STEMI'] (SCP=['ASMI', 'IMI', 'ISC_', 'LAFB', 'LVH'])
- **R012 [PASS]** `ecg_id=271` (F10) | `02_ANT_STEMI_MI` | `bedside_monitor_dark` | `12_lead` | 25.7s  
  SCP=['ASMI', 'ISC_', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(1.00), STEMI(1.00), LVH(0.78)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA', 'STEMI'] (SCP=['ASMI', 'ISC_', 'LVH'])
- **R014 [PASS]** `ecg_id=16807` (F10) | `02_ANT_STEMI_MI` | `phone_camera_moire` | `12_lead` | 28.1s  
  SCP=['ASMI', 'ISCAL'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(0.99), STEMI(0.93), LVH(0.80)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA', 'STEMI'] (SCP=['ASMI', 'ISCAL'])
- **R015 [PASS]** `ecg_id=11616` (F10) | `02_ANT_STEMI_MI` | `clean_digital` | `12_lead` | 23.2s  
  SCP=['ASMI', 'NST_'] | HR=None (None) | QRS=None | QTc=None | top=LVH(0.95), NSTEMI_ISCHEMIA(0.56), WPW_PATTERN(0.29)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA'] (SCP=['ASMI', 'NST_'])
- **R017 [PASS]** `ecg_id=14400` (F10) | `03_INF_STEMI_MI` | `low_contrast_faint_ink` | `12_lead` | 24.1s  
  SCP=['1AVB', 'ASMI', 'IMI'] | HR=None (None) | QRS=None | QTc=None | top=FIRST_DEGREE_AV_BLOCK(0.90), NSTEMI_ISCHEMIA(0.52), LVH(0.15)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA'] (SCP=['1AVB', 'ASMI', 'IMI'])
- **R018 [PASS]** `ecg_id=1998` (F10) | `03_INF_STEMI_MI` | `bedside_monitor_dark` | `12_lead` | 23.9s  
  SCP=['IMI', 'IRBBB', 'NDT'] | HR=None (None) | QRS=None | QTc=None | top=STEMI(0.97), NSTEMI_ISCHEMIA(0.69), RBBB(0.92)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA', 'STEMI'] (SCP=['IMI', 'IRBBB', 'NDT'])
- **R019 [PASS]** `ecg_id=21173` (F10) | `03_INF_STEMI_MI` | `hospital_pink_scan` | `12_lead` | 24.2s  
  SCP=['IMI', 'ISC_', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(1.00), LVH(1.00), STEMI(0.94)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA', 'STEMI'] (SCP=['IMI', 'ISC_', 'LVH'])
- **R021 [PASS]** `ecg_id=21104` (F10) | `03_INF_STEMI_MI` | `clean_digital` | `12_lead` | 23.1s  
  SCP=['IMI', 'ISC_', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=STEMI(1.00), NSTEMI_ISCHEMIA(0.99), FIRST_DEGREE_AV_BLOCK(0.61), LVH(0.57)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA', 'STEMI'] (SCP=['IMI', 'ISC_', 'LVH'])
- **R022 [PASS]** `ecg_id=15279` (F10) | `03_INF_STEMI_MI` | `wide_3row_no_rhythm` | `12_lead` | 26.3s  
  SCP=['IMI', 'ISCAL', 'IVCD'] | HR=None (None) | QRS=None | QTc=None | top=LVH(1.00), NSTEMI_ISCHEMIA(1.00), ATRIAL_FIBRILLATION(0.98)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA'] (SCP=['IMI', 'ISCAL', 'IVCD'])
- **R024 [PASS]** `ecg_id=12618` (F10) | `04_LAT_MI` | `bedside_monitor_dark` | `12_lead` | 24.6s  
  SCP=['ALMI', 'ASMI', 'PVC'] | HR=None (None) | QRS=None | QTc=None | top=STEMI(1.00), LONG_QT(1.00), STEMI(0.65), NSTEMI_ISCHEMIA(0.38)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA', 'STEMI'] (SCP=['ALMI', 'ASMI', 'PVC'])
- **R025 [PASS]** `ecg_id=20317` (F10) | `04_LAT_MI` | `hospital_pink_scan` | `12_lead` | 24.7s  
  SCP=['ALMI', 'IMI'] | HR=None (None) | QRS=None | QTc=None | top=WELLENS_SYNDROME(0.81), STEMI(1.00), STEMI(0.97), NSTEMI_ISCHEMIA(0.80)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA', 'STEMI'] (SCP=['ALMI', 'IMI'])
- **R027 [PASS]** `ecg_id=3867` (F10) | `05_NSTEMI_ISCHEMIA` | `clean_digital` | `12_lead` | 23.8s  
  SCP=['ISC_', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=LVH(1.00), NSTEMI_ISCHEMIA(1.00)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA'] (SCP=['ISC_', 'LVH'])
- **R028 [PASS]** `ecg_id=13301` (F10) | `05_NSTEMI_ISCHEMIA` | `wide_3row_no_rhythm` | `12_lead` | 25.0s  
  SCP=['ISCAL', 'ISCIL', 'LAO/LAE'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(0.88), LVH(0.46)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA'] (SCP=['ISCAL', 'ISCIL', 'LAO/LAE'])
- **R029 [PASS]** `ecg_id=6852` (F10) | `05_NSTEMI_ISCHEMIA` | `low_contrast_faint_ink` | `12_lead` | 22.6s  
  SCP=['INJAL', 'ISCIN', 'LAFB'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(0.81), FASCICULAR_BLOCK(0.53), LVH(0.27)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA'] (SCP=['INJAL', 'ISCIN', 'LAFB'])
- **R030 [PASS]** `ecg_id=7961` (F10) | `05_NSTEMI_ISCHEMIA` | `bedside_monitor_dark` | `12_lead` | 23.6s  
  SCP=['ISC_', 'LAFB', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(1.00), FASCICULAR_BLOCK(0.99), LVH(0.88)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA'] (SCP=['ISC_', 'LAFB', 'LVH'])
- **R031 [PASS]** `ecg_id=10837` (F10) | `05_NSTEMI_ISCHEMIA` | `hospital_pink_scan` | `12_lead` | 24.0s  
  SCP=['ILMI', 'ISC_', 'IVCD', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=LVH(0.97), NSTEMI_ISCHEMIA(0.78), FIRST_DEGREE_AV_BLOCK(0.09)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA'] (SCP=['ILMI', 'ISC_', 'IVCD', 'LVH'])
- **R032 [PASS]** `ecg_id=8209` (F10) | `05_NSTEMI_ISCHEMIA` | `phone_camera_moire` | `12_lead` | 23.1s  
  SCP=['ISC_', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(1.00), LVH(0.90)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA'] (SCP=['ISC_', 'LVH'])
- **R033 [PASS]** `ecg_id=8215` (F10) | `06_AFIB` | `clean_digital` | `12_lead` | 22.6s  
  SCP=['AFIB'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FIBRILLATION(0.99), NSTEMI_ISCHEMIA(0.40), FASCICULAR_BLOCK(0.20)  
  Notes: Matched expected ['ATRIAL_FIBRILLATION'] (SCP=['AFIB'])
- **R035 [PASS]** `ecg_id=19956` (F10) | `06_AFIB` | `low_contrast_faint_ink` | `12_lead` | 23.7s  
  SCP=['AFIB', 'IMI'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FIBRILLATION(1.00), STEMI(0.89)  
  Notes: Matched expected ['ATRIAL_FIBRILLATION'] (SCP=['AFIB', 'IMI'])
- **R036 [PASS]** `ecg_id=7221` (F10) | `06_AFIB` | `bedside_monitor_dark` | `12_lead` | 24.5s  
  SCP=['AFIB'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FIBRILLATION(1.00), NSTEMI_ISCHEMIA(0.92), LVH(0.53)  
  Notes: Matched expected ['ATRIAL_FIBRILLATION'] (SCP=['AFIB'])
- **R037 [PASS]** `ecg_id=16834` (F10) | `06_AFIB` | `hospital_pink_scan` | `12_lead` | 24.1s  
  SCP=['AFIB'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FIBRILLATION(1.00), NSTEMI_ISCHEMIA(0.88), FASCICULAR_BLOCK(0.54), LVH(0.19)  
  Notes: Matched expected ['ATRIAL_FIBRILLATION'] (SCP=['AFIB'])
- **R038 [PASS]** `ecg_id=20406` (F10) | `06_AFIB` | `phone_camera_moire` | `12_lead` | 23.4s  
  SCP=['AFIB'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FIBRILLATION(0.96)  
  Notes: Matched expected ['ATRIAL_FIBRILLATION'] (SCP=['AFIB'])
- **R039 [PASS]** `ecg_id=5252` (F10) | `07_AFLT` | `clean_digital` | `12_lead` | 26.1s  
  SCP=['AFLT'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(0.97), ATRIAL_FLUTTER(0.80), STEMI(0.30)  
  Notes: Matched expected ['ATRIAL_FLUTTER'] (SCP=['AFLT'])
- **R040 [PASS]** `ecg_id=10160` (F10) | `07_AFLT` | `wide_3row_no_rhythm` | `12_lead` | 25.7s  
  SCP=['AFLT'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FLUTTER(0.97), SVT_NARROW(0.66), NSTEMI_ISCHEMIA(0.23)  
  Notes: Matched expected ['ATRIAL_FLUTTER', 'SVT_NARROW'] (SCP=['AFLT'])
- **R041 [PASS]** `ecg_id=20085` (F10) | `07_AFLT` | `low_contrast_faint_ink` | `12_lead` | 27.9s  
  SCP=['AFLT'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FLUTTER(1.00), ATRIAL_FIBRILLATION(0.81), HIGH_GRADE_OR_2_TO_1_AV_BLOCK(0.46)  
  Notes: Matched expected ['ATRIAL_FIBRILLATION', 'ATRIAL_FLUTTER'] (SCP=['AFLT'])
- **R042 [PASS]** `ecg_id=449` (F10) | `07_AFLT` | `bedside_monitor_dark` | `12_lead` | 27.0s  
  SCP=['AFLT'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FLUTTER(0.99), SVT_NARROW(0.97), NSTEMI_ISCHEMIA(0.91), FASCICULAR_BLOCK(0.19)  
  Notes: Matched expected ['ATRIAL_FLUTTER', 'SVT_NARROW'] (SCP=['AFLT'])
- **R043 [PASS]** `ecg_id=20` (F9) | `07_AFLT` | `hospital_pink_scan` | `12_lead` | 26.0s  
  SCP=['AFLT'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FLUTTER(1.00), SVT_NARROW(0.60)  
  Notes: Matched expected ['ATRIAL_FLUTTER', 'SVT_NARROW'] (SCP=['AFLT'])
- **R044 [PASS]** `ecg_id=21085` (F10) | `08_CLBBB` | `phone_camera_moire` | `12_lead` | 28.4s  
  SCP=['CLBBB', 'PVC'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FIBRILLATION(1.00), LBBB(0.97), STEMI(0.85)  
  Notes: Matched expected ['LBBB'] (SCP=['CLBBB', 'PVC'])
- **R045 [PASS]** `ecg_id=12703` (F10) | `08_CLBBB` | `clean_digital` | `12_lead` | 24.7s  
  SCP=['1AVB', 'CLBBB'] | HR=None (None) | QRS=None | QTc=None | top=LBBB(0.42), FASCICULAR_BLOCK(0.40)  
  Notes: Matched expected ['LBBB'] (SCP=['1AVB', 'CLBBB'])
- **R046 [PASS]** `ecg_id=11474` (F10) | `08_CLBBB` | `wide_3row_no_rhythm` | `12_lead` | 27.9s  
  SCP=['CLBBB'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(0.87), STEMI(0.72), LBBB(0.96), STEMI(0.31)  
  Notes: Matched expected ['LBBB'] (SCP=['CLBBB'])
- **R047 [PASS]** `ecg_id=4016` (F10) | `08_CLBBB` | `low_contrast_faint_ink` | `12_lead` | 24.3s  
  SCP=['CLBBB'] | HR=None (None) | QRS=None | QTc=None | top=STEMI(0.92), LBBB(0.92), STEMI(0.64), FIRST_DEGREE_AV_BLOCK(0.23)  
  Notes: Matched expected ['LBBB'] (SCP=['CLBBB'])
- **R048 [PASS]** `ecg_id=11441` (F10) | `08_CLBBB` | `bedside_monitor_dark` | `12_lead` | 24.7s  
  SCP=['CLBBB', 'LAO/LAE'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(0.98), LVH(0.98), FIRST_DEGREE_AV_BLOCK(0.39), LBBB(0.98)  
  Notes: Matched expected ['LBBB'] (SCP=['CLBBB', 'LAO/LAE'])
- **R049 [PASS]** `ecg_id=618` (F10) | `08_CLBBB` | `hospital_pink_scan` | `12_lead` | 24.8s  
  SCP=['CLBBB'] | HR=None (None) | QRS=None | QTc=None | top=LBBB(0.94), LVH(0.47), NSTEMI_ISCHEMIA(0.38)  
  Notes: Matched expected ['LBBB'] (SCP=['CLBBB'])
- **R050 [PASS]** `ecg_id=14534` (F10) | `09_CRBBB` | `phone_camera_moire` | `12_lead` | 26.9s  
  SCP=['1AVB', 'ASMI', 'CRBBB', 'LAFB', 'PVC'] | HR=None (None) | QRS=None | QTc=None | top=FASCICULAR_BLOCK(1.00), STEMI(0.94), RBBB(0.86), VENTRICULAR_ECTOPY(0.82)  
  Notes: Matched expected ['RBBB'] (SCP=['1AVB', 'ASMI', 'CRBBB', 'LAFB', 'PVC'])
- **R051 [PASS]** `ecg_id=9929` (F10) | `09_CRBBB` | `clean_digital` | `12_lead` | 25.9s  
  SCP=['ASMI', 'CRBBB'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FIBRILLATION(1.00), RBBB(0.99), STEMI(0.83), NSTEMI_ISCHEMIA(0.62)  
  Notes: Matched expected ['RBBB'] (SCP=['ASMI', 'CRBBB'])
- **R053 [PASS]** `ecg_id=16700` (F10) | `09_CRBBB` | `low_contrast_faint_ink` | `12_lead` | 26.9s  
  SCP=['1AVB', 'CRBBB', 'LAFB'] | HR=None (None) | QRS=None | QTc=None | top=RBBB(1.00), FASCICULAR_BLOCK(0.95), FIRST_DEGREE_AV_BLOCK(0.74), STEMI(0.74)  
  Notes: Matched expected ['RBBB'] (SCP=['1AVB', 'CRBBB', 'LAFB'])
- **R054 [PASS]** `ecg_id=12552` (F10) | `09_CRBBB` | `bedside_monitor_dark` | `12_lead` | 25.9s  
  SCP=['CRBBB', 'LAFB'] | HR=None (None) | QRS=None | QTc=None | top=RBBB(1.00), FASCICULAR_BLOCK(0.81), LVH(0.38)  
  Notes: Matched expected ['RBBB'] (SCP=['CRBBB', 'LAFB'])
- **R055 [PASS]** `ecg_id=7882` (F10) | `09_CRBBB` | `hospital_pink_scan` | `12_lead` | 24.7s  
  SCP=['CRBBB', 'LAFB', 'RVH'] | HR=None (None) | QRS=None | QTc=None | top=RBBB(1.00), LVH(0.98), FASCICULAR_BLOCK(0.74)  
  Notes: Matched expected ['RBBB'] (SCP=['CRBBB', 'LAFB', 'RVH'])
- **R056 [PASS]** `ecg_id=2317` (F10) | `10_LVH` | `phone_camera_moire` | `12_lead` | 23.8s  
  SCP=['DIG', 'ISC_', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=LVH(0.93), NSTEMI_ISCHEMIA(0.48)  
  Notes: Matched expected ['LVH'] (SCP=['DIG', 'ISC_', 'LVH'])
- **R057 [PASS]** `ecg_id=21021` (F10) | `10_LVH` | `clean_digital` | `12_lead` | 24.9s  
  SCP=['ISC_', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=WELLENS_SYNDROME(0.91), NSTEMI_ISCHEMIA(1.00), LVH(1.00), STEMI(0.71)  
  Notes: Matched expected ['LVH'] (SCP=['ISC_', 'LVH'])
- **R058 [PASS]** `ecg_id=17309` (F10) | `10_LVH` | `wide_3row_no_rhythm` | `12_lead` | 27.5s  
  SCP=['ISC_', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(1.00), LVH(0.99), ATRIAL_FIBRILLATION(0.99), FASCICULAR_BLOCK(0.20)  
  Notes: Matched expected ['LVH'] (SCP=['ISC_', 'LVH'])
- **R060 [PASS]** `ecg_id=6337` (F10) | `10_LVH` | `bedside_monitor_dark` | `12_lead` | 26.2s  
  SCP=['ANEUR', 'ASMI', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=LVH(0.99), STEMI(0.97), NSTEMI_ISCHEMIA(0.72), FIRST_DEGREE_AV_BLOCK(0.12)  
  Notes: Matched expected ['LVH'] (SCP=['ANEUR', 'ASMI', 'LVH'])
- **R061 [PASS]** `ecg_id=3793` (F10) | `11_PACEMAKER` | `hospital_pink_scan` | `12_lead` | 24.3s  
  SCP=['PACE'] | HR=None (None) | QRS=None | QTc=None | top=PACEMAKER_RHYTHM(1.00), LONG_QT(0.76), VENTRICULAR_ECTOPY(0.89)  
  Notes: Matched expected ['PACEMAKER_RHYTHM'] (SCP=['PACE'])
- **R062 [PASS]** `ecg_id=3723` (F10) | `11_PACEMAKER` | `phone_camera_moire` | `12_lead` | 29.3s  
  SCP=['PACE'] | HR=None (None) | QRS=None | QTc=None | top=PACEMAKER_RHYTHM(1.00), STEMI(0.35), LBBB(0.92)  
  Notes: Matched expected ['PACEMAKER_RHYTHM'] (SCP=['PACE'])
- **R063 [PASS]** `ecg_id=12516` (F10) | `11_PACEMAKER` | `clean_digital` | `12_lead` | 25.4s  
  SCP=['PACE'] | HR=None (None) | QRS=None | QTc=None | top=PACEMAKER_RHYTHM(1.00)  
  Notes: Matched expected ['PACEMAKER_RHYTHM'] (SCP=['PACE'])
- **R064 [PASS]** `ecg_id=15444` (F10) | `11_PACEMAKER` | `wide_3row_no_rhythm` | `12_lead` | 26.4s  
  SCP=['PACE'] | HR=None (None) | QRS=None | QTc=None | top=PACEMAKER_RHYTHM(1.00)  
  Notes: Matched expected ['PACEMAKER_RHYTHM'] (SCP=['PACE'])
- **R065 [PASS]** `ecg_id=11982` (F10) | `11_PACEMAKER` | `low_contrast_faint_ink` | `12_lead` | 26.4s  
  SCP=['PACE'] | HR=None (None) | QRS=None | QTc=None | top=PACEMAKER_RHYTHM(0.96), FASCICULAR_BLOCK(0.35), STEMI(0.15), RBBB(0.86)  
  Notes: Matched expected ['PACEMAKER_RHYTHM'] (SCP=['PACE'])
- **R066 [PASS]** `ecg_id=16077` (F10) | `12_1AVB` | `bedside_monitor_dark` | `12_lead` | 25.9s  
  SCP=['1AVB', 'ASMI', 'LAFB', 'LMI', 'PVC'] | HR=None (None) | QRS=None | QTc=None | top=LONG_QT(1.00), FASCICULAR_BLOCK(0.99), FIRST_DEGREE_AV_BLOCK(0.93), STEMI(0.92)  
  Notes: Matched expected ['FIRST_DEGREE_AV_BLOCK'] (SCP=['1AVB', 'ASMI', 'LAFB', 'LMI', 'PVC'])
- **R067 [PASS]** `ecg_id=20902` (F10) | `12_1AVB` | `hospital_pink_scan` | `12_lead` | 24.8s  
  SCP=['1AVB', 'CRBBB', 'IMI', 'LAFB', 'PVC'] | HR=None (None) | QRS=None | QTc=None | top=LONG_QT(1.00), FASCICULAR_BLOCK(1.00), STEMI(0.99), FIRST_DEGREE_AV_BLOCK(0.96)  
  Notes: Matched expected ['FIRST_DEGREE_AV_BLOCK'] (SCP=['1AVB', 'CRBBB', 'IMI', 'LAFB', 'PVC'])
- **R068 [PASS]** `ecg_id=3486` (F10) | `12_1AVB` | `phone_camera_moire` | `12_lead` | 26.3s  
  SCP=['1AVB', 'IVCD', 'LAO/LAE', 'NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.80), FIRST_DEGREE_AV_BLOCK(0.92)  
  Notes: Matched expected ['FIRST_DEGREE_AV_BLOCK'] (SCP=['1AVB', 'IVCD', 'LAO/LAE', 'NORM'])
- **R069 [PASS]** `ecg_id=15064` (F10) | `12_1AVB` | `clean_digital` | `12_lead` | 24.5s  
  SCP=['1AVB', 'ISCAL', 'IVCD', 'PVC'] | HR=None (None) | QRS=None | QTc=None | top=LONG_QT(1.00), FIRST_DEGREE_AV_BLOCK(0.92), NSTEMI_ISCHEMIA(0.90), VENTRICULAR_ECTOPY(1.00)  
  Notes: Matched expected ['FIRST_DEGREE_AV_BLOCK'] (SCP=['1AVB', 'ISCAL', 'IVCD', 'PVC'])
- **R070 [PASS]** `ecg_id=7769` (F10) | `12_1AVB` | `wide_3row_no_rhythm` | `12_lead` | 25.7s  
  SCP=['1AVB', 'CRBBB', 'LPFB', 'RVH'] | HR=None (None) | QRS=None | QTc=None | top=RBBB(1.00), FASCICULAR_BLOCK(0.95), FIRST_DEGREE_AV_BLOCK(0.64)  
  Notes: Matched expected ['FIRST_DEGREE_AV_BLOCK'] (SCP=['1AVB', 'CRBBB', 'LPFB', 'RVH'])
- **R071 [PASS]** `ecg_id=959` (F10) | `13_HIGH_AVB` | `low_contrast_faint_ink` | `12_lead` | 24.4s  
  SCP=['3AVB', 'IRBBB'] | HR=None (None) | QRS=None | QTc=None | top=COMPLETE_HEART_BLOCK(0.97), STEMI(0.87), FIRST_DEGREE_AV_BLOCK(0.81), RBBB(0.66)  
  Notes: Matched expected ['COMPLETE_HEART_BLOCK', 'FIRST_DEGREE_AV_BLOCK'] (SCP=['3AVB', 'IRBBB'])
- **R072 [PASS]** `ecg_id=19164` (F10) | `13_HIGH_AVB` | `bedside_monitor_dark` | `12_lead` | 24.9s  
  SCP=['2AVB', 'ISCIL'] | HR=None (None) | QRS=None | QTc=None | top=HIGH_GRADE_OR_2_TO_1_AV_BLOCK(0.79), ATRIAL_FIBRILLATION(0.96), FIRST_DEGREE_AV_BLOCK(0.33)  
  Notes: Matched expected ['FIRST_DEGREE_AV_BLOCK'] (SCP=['2AVB', 'ISCIL'])
- **R074 [PASS]** `ecg_id=8620` (F9) | `13_HIGH_AVB` | `phone_camera_moire` | `12_lead` | 27.9s  
  SCP=['3AVB', 'CLBBB'] | HR=None (None) | QRS=None | QTc=None | top=COMPLETE_HEART_BLOCK(0.92), LBBB(0.95), LVH(0.90), NSTEMI_ISCHEMIA(0.79)  
  Notes: Matched expected ['COMPLETE_HEART_BLOCK', 'FIRST_DEGREE_AV_BLOCK'] (SCP=['3AVB', 'CLBBB'])
- **R075 [PASS]** `ecg_id=9823` (F10) | `14_WPW` | `clean_digital` | `12_lead` | 23.6s  
  SCP=['WPW'] | HR=None (None) | QRS=None | QTc=None | top=WPW_PATTERN(1.00), NSTEMI_ISCHEMIA(0.52), LVH(0.19)  
  Notes: Matched expected ['WPW_PATTERN'] (SCP=['WPW'])
- **R077 [PASS]** `ecg_id=10822` (F10) | `14_WPW` | `low_contrast_faint_ink` | `12_lead` | 24.3s  
  SCP=['WPW'] | HR=None (None) | QRS=None | QTc=None | top=WPW_PATTERN(0.99), LBBB(0.88)  
  Notes: Matched expected ['WPW_PATTERN'] (SCP=['WPW'])
- **R078 [PASS]** `ecg_id=4825` (F10) | `14_WPW` | `bedside_monitor_dark` | `12_lead` | 24.1s  
  SCP=['WPW'] | HR=None (None) | QRS=None | QTc=None | top=LVH(0.87), WPW_PATTERN(0.82), NSTEMI_ISCHEMIA(0.23)  
  Notes: Matched expected ['WPW_PATTERN'] (SCP=['WPW'])
