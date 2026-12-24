# Code Blue ECG Engine — 100-Case Real Clinical ECG Audit Report

- **Generated**: 2026-12-24 12:44 UTC
- **Dataset**: Real 12-Lead Hospital ECGs (PTB-XL Official Held-Out Fold 10, zero synthetic waveforms)
- **Completed**: 92 / 92 (40.2 min)
- **Summary**: **61 PASS** | **4 WARN** | **27 FAIL** | **0 ERROR**

## Category Breakdown

| Category | Total | PASS | WARN | FAIL |
|---|---:|---:|---:|---:|
| 01_PURE_NSR (Pure Normal Sinus Rhythm (Specificity)) | 10 | 10 | 0 | 0 |
| 02_ANT_STEMI_MI (Anterior / Septal / Anterolateral MI) | 6 | 5 | 0 | 1 |
| 03_INF_STEMI_MI (Inferior / Inferolateral / Posterior MI) | 6 | 2 | 0 | 4 |
| 04_LAT_MI (Lateral MI) | 4 | 2 | 0 | 2 |
| 05_NSTEMI_ISCHEMIA (Subendocardial Ischemia / NSTEMI) | 6 | 5 | 0 | 1 |
| 06_AFIB (Atrial Fibrillation) | 6 | 6 | 0 | 0 |
| 07_AFLT (Atrial Flutter) | 5 | 5 | 0 | 0 |
| 08_CLBBB (Complete LBBB) | 6 | 6 | 0 | 0 |
| 09_CRBBB (Complete RBBB) | 6 | 3 | 0 | 3 |
| 10_LVH (Left Ventricular Hypertrophy) | 5 | 4 | 0 | 1 |
| 11_PACEMAKER (Pacemaker Rhythm) | 5 | 5 | 0 | 0 |
| 12_1AVB (First-Degree AV Block) | 5 | 3 | 0 | 2 |
| 13_HIGH_AVB (2nd / 3rd Degree AV Block) | 4 | 3 | 0 | 1 |
| 14_WPW (WPW Pre-excitation) | 4 | 1 | 0 | 3 |
| 17_PVC_ECTOPY (Ventricular Ectopy / PVCs) | 4 | 0 | 0 | 4 |
| 18_LONG_QT (Long QT Syndrome) | 2 | 1 | 0 | 1 |
| 19_SIX_LEAD_SUBSET (Real 6-Lead Subsets (Limb & Precordial)) | 4 | 0 | 4 | 0 |
| 20_SINGLE_LEAD_REJECT (Real Single-Lead Strips (Must Reject)) | 4 | 0 | 0 | 4 |

## Detailed Results (Failures & Warnings First)

- **R013 [FAIL]** `ecg_id=3629` (F10) | `02_ANT_STEMI_MI` | `hospital_pink_scan` | `12_lead` | 26.6s  
  SCP=['ALMI', 'IRBBB'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.99), RBBB(0.83)  
  Notes: Missed expected ['ANTERIOR_SEPTAL_MI', 'LATERAL_MI', 'NSTEMI_ISCHEMIA', 'OLD_MI_PATHOLOGIC_Q'] | got [('NORMAL_SINUS_RHYTHM', 0.9889), ('RBBB', 0.8262)]
- **R017 [FAIL]** `ecg_id=15924` (F10) | `03_INF_STEMI_MI` | `low_contrast_faint_ink` | `12_lead` | 25.4s  
  SCP=['ILMI'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.80)  
  Notes: Missed expected ['INFERIOR_POSTERIOR_MI', 'NSTEMI_ISCHEMIA', 'OLD_MI_PATHOLOGIC_Q', 'POSTERIOR_STEMI'] | got [('NORMAL_SINUS_RHYTHM', 0.8045)]
- **R019 [FAIL]** `ecg_id=11010` (F10) | `03_INF_STEMI_MI` | `hospital_pink_scan` | `12_lead` | 25.3s  
  SCP=['ILMI'] | HR=None (None) | QRS=None | QTc=None | top=OLD_MI_WIDE(0.94)  
  Notes: Missed expected ['INFERIOR_POSTERIOR_MI', 'NSTEMI_ISCHEMIA', 'OLD_MI_PATHOLOGIC_Q', 'POSTERIOR_STEMI'] | got [('OLD_MI_WIDE', 0.9401)]
- **R020 [FAIL]** `ecg_id=6903` (F10) | `03_INF_STEMI_MI` | `phone_camera_moire` | `12_lead` | 25.2s  
  SCP=['IMI'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(1.00)  
  Notes: Missed expected ['INFERIOR_POSTERIOR_MI', 'NSTEMI_ISCHEMIA', 'OLD_MI_PATHOLOGIC_Q', 'POSTERIOR_STEMI'] | got [('NORMAL_SINUS_RHYTHM', 1.0)]
- **R021 [FAIL]** `ecg_id=5386` (F10) | `03_INF_STEMI_MI` | `clean_digital` | `12_lead` | 25.8s  
  SCP=['IMI'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(1.00)  
  Notes: Missed expected ['INFERIOR_POSTERIOR_MI', 'NSTEMI_ISCHEMIA', 'OLD_MI_PATHOLOGIC_Q', 'POSTERIOR_STEMI'] | got [('NORMAL_SINUS_RHYTHM', 1.0)]
- **R024 [FAIL]** `ecg_id=18740` (F10) | `04_LAT_MI` | `bedside_monitor_dark` | `12_lead` | 25.4s  
  SCP=['ALMI', 'ASMI'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.91)  
  Notes: Missed expected ['ANTERIOR_SEPTAL_MI', 'LATERAL_MI', 'NSTEMI_ISCHEMIA', 'OLD_MI_PATHOLOGIC_Q'] | got [('NORMAL_SINUS_RHYTHM', 0.9085)]
- **R026 [FAIL]** `ecg_id=15810` (F10) | `04_LAT_MI` | `phone_camera_moire` | `12_lead` | 28.6s  
  SCP=['LAFB', 'LMI'] | HR=None (None) | QRS=None | QTc=None | top=FASCICULAR_BLOCK(0.99), LVH(0.16)  
  Notes: Missed expected ['ANTERIOR_SEPTAL_MI', 'LATERAL_MI', 'NSTEMI_ISCHEMIA', 'OLD_MI_PATHOLOGIC_Q'] | got [('FASCICULAR_BLOCK', 0.9894), ('LVH', 0.1632)]
- **R030 [FAIL]** `ecg_id=10200` (F10) | `05_NSTEMI_ISCHEMIA` | `bedside_monitor_dark` | `12_lead` | 23.6s  
  SCP=['ISCIN'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.82)  
  Notes: Missed expected ['AVR_LMCA_3VD_OMI', 'NSTEMI_ISCHEMIA', 'POSTERIOR_STEMI', 'STEMI'] | got [('NORMAL_SINUS_RHYTHM', 0.8182)]
- **R051 [FAIL]** `ecg_id=15573` (F10) | `09_CRBBB` | `clean_digital` | `12_lead` | 24.2s  
  SCP=['CRBBB', 'IMI'] | HR=None (None) | QRS=None | QTc=None | top=STEMI(0.99), FASCICULAR_BLOCK(0.25)  
  Notes: Missed expected ['BIFASCICULAR_BLOCK', 'RBBB'] | got [('STEMI', 0.9866), ('FASCICULAR_BLOCK', 0.2521)]
- **R052 [FAIL]** `ecg_id=20252` (F10) | `09_CRBBB` | `wide_3row_no_rhythm` | `12_lead` | 24.6s  
  SCP=['CRBBB'] | HR=None (None) | QRS=None | QTc=None | top=[]  
  Notes: Missed expected ['BIFASCICULAR_BLOCK', 'RBBB'] | got []
- **R055 [FAIL]** `ecg_id=12552` (F10) | `09_CRBBB` | `hospital_pink_scan` | `12_lead` | 22.5s  
  SCP=['CRBBB', 'LAFB'] | HR=None (None) | QRS=None | QTc=None | top=FASCICULAR_BLOCK(0.84), LVH(0.62), NSTEMI_ISCHEMIA(0.24)  
  Notes: Missed expected ['BIFASCICULAR_BLOCK', 'RBBB'] | got [('FASCICULAR_BLOCK', 0.8421), ('LVH', 0.6191), ('NSTEMI_ISCHEMIA', 0.2429)]
- **R060 [FAIL]** `ecg_id=13835` (F10) | `10_LVH` | `bedside_monitor_dark` | `12_lead` | 24.0s  
  SCP=['IMI', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=STEMI(1.00), NSTEMI_ISCHEMIA(0.54), VENTRICULAR_ECTOPY(1.00)  
  Notes: Missed expected ['LVH'] | got [('STEMI', 0.9976), ('NSTEMI_ISCHEMIA', 0.5421), ('VENTRICULAR_ECTOPY', 0.9955)]
- **R068 [FAIL]** `ecg_id=7003` (F10) | `12_1AVB` | `phone_camera_moire` | `12_lead` | 22.3s  
  SCP=['1AVB', 'ASMI', 'ISCLA'] | HR=None (None) | QRS=None | QTc=None | top=STEMI(1.00), NSTEMI_ISCHEMIA(0.85), LVH(0.71)  
  Notes: Missed expected ['AV_BLOCK_1', 'FIRST_DEGREE_AV_BLOCK'] | got [('STEMI', 0.999), ('NSTEMI_ISCHEMIA', 0.8491), ('LVH', 0.7144)]
- **R070 [FAIL]** `ecg_id=15059` (F10) | `12_1AVB` | `wide_3row_no_rhythm` | `12_lead` | 25.4s  
  SCP=['1AVB', 'IMI', 'PMI'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(1.00), ATRIAL_FIBRILLATION(0.89), STEMI(0.66)  
  Notes: Missed expected ['AV_BLOCK_1', 'FIRST_DEGREE_AV_BLOCK'] | got [('NSTEMI_ISCHEMIA', 0.9989), ('ATRIAL_FIBRILLATION', 0.8915), ('STEMI', 0.6586)]
- **R071 [FAIL]** `ecg_id=11500` (F10) | `13_HIGH_AVB` | `low_contrast_faint_ink` | `12_lead` | 21.7s  
  SCP=['3AVB', 'CRBBB', 'LAFB'] | HR=None (None) | QRS=None | QTc=None | top=RBBB(0.86), FASCICULAR_BLOCK(0.83), NSTEMI_ISCHEMIA(0.42), LVH(0.35)  
  Notes: Missed expected ['AV_BLOCK_2_MOBITZ_I', 'AV_BLOCK_2_MOBITZ_II', 'COMPLETE_HEART_BLOCK', 'FIRST_DEGREE_AV_BLOCK'] | got [('RBBB', 0.8558), ('FASCICULAR_BLOCK', 0.826), ('NSTEMI_ISCHEMIA', 0.4162), ('LVH', 0.3507)]
- **R075 [FAIL]** `ecg_id=19147` (F10) | `14_WPW` | `clean_digital` | `12_lead` | 23.3s  
  SCP=['WPW'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(1.00)  
  Notes: Missed expected ['WPW_PATTERN'] | got [('NORMAL_SINUS_RHYTHM', 1.0)]
- **R076 [FAIL]** `ecg_id=19330` (F10) | `14_WPW` | `wide_3row_no_rhythm` | `12_lead` | 22.7s  
  SCP=['WPW'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.91)  
  Notes: Missed expected ['WPW_PATTERN'] | got [('NORMAL_SINUS_RHYTHM', 0.9085)]
- **R078 [FAIL]** `ecg_id=17885` (F10) | `14_WPW` | `bedside_monitor_dark` | `12_lead` | 22.4s  
  SCP=['WPW'] | HR=None (None) | QRS=None | QTc=None | top=LVH(0.18), VENTRICULAR_ECTOPY(0.86)  
  Notes: Missed expected ['WPW_PATTERN'] | got [('LVH', 0.18), ('VENTRICULAR_ECTOPY', 0.8642)]
- **R079 [FAIL]** `ecg_id=5501` (F10) | `17_PVC_ECTOPY` | `hospital_pink_scan` | `12_lead` | 23.9s  
  SCP=['ASMI', 'ISCAL', 'PVC'] | HR=None (None) | QRS=None | QTc=None | top=STEMI(1.00), NSTEMI_ISCHEMIA(0.99), FASCICULAR_BLOCK(0.97)  
  Notes: Missed expected ['LONG_QT_OR_ECTOPY', 'PREMATURE_VENTRICULAR_COMPLEX', 'PVC_ECTOPY', 'VENTRICULAR_BIGEMINY'] | got [('STEMI', 0.9977), ('NSTEMI_ISCHEMIA', 0.9893), ('FASCICULAR_BLOCK', 0.9664)]
- **R080 [FAIL]** `ecg_id=10240` (F10) | `17_PVC_ECTOPY` | `phone_camera_moire` | `12_lead` | 23.6s  
  SCP=['PVC'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(0.20), VENTRICULAR_ECTOPY(1.00)  
  Notes: Missed expected ['LONG_QT_OR_ECTOPY', 'PREMATURE_VENTRICULAR_COMPLEX', 'PVC_ECTOPY', 'VENTRICULAR_BIGEMINY'] | got [('NSTEMI_ISCHEMIA', 0.2036), ('VENTRICULAR_ECTOPY', 0.9981)]
- **R081 [FAIL]** `ecg_id=1864` (F10) | `17_PVC_ECTOPY` | `clean_digital` | `12_lead` | 22.8s  
  SCP=['ISC_', 'LAO/LAE', 'LVH', 'PVC'] | HR=None (None) | QRS=None | QTc=None | top=LVH(0.99), NSTEMI_ISCHEMIA(0.98), FIRST_DEGREE_AV_BLOCK(0.93), VENTRICULAR_ECTOPY(1.00)  
  Notes: Missed expected ['LONG_QT_OR_ECTOPY', 'PREMATURE_VENTRICULAR_COMPLEX', 'PVC_ECTOPY', 'VENTRICULAR_BIGEMINY'] | got [('LVH', 0.9922), ('NSTEMI_ISCHEMIA', 0.9833), ('FIRST_DEGREE_AV_BLOCK', 0.9274), ('VENTRICULAR_ECTOPY', 0.9984)]
- **R082 [FAIL]** `ecg_id=6189` (F10) | `17_PVC_ECTOPY` | `wide_3row_no_rhythm` | `12_lead` | 23.8s  
  SCP=['PVC'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(0.37), PAC_ATRIAL_ECTOPY(0.00), VENTRICULAR_ECTOPY(0.86)  
  Notes: Missed expected ['LONG_QT_OR_ECTOPY', 'PREMATURE_VENTRICULAR_COMPLEX', 'PVC_ECTOPY', 'VENTRICULAR_BIGEMINY'] | got [('NSTEMI_ISCHEMIA', 0.3692), ('PAC_ATRIAL_ECTOPY', 0.0), ('VENTRICULAR_ECTOPY', 0.8571)]
- **R083 [FAIL]** `ecg_id=17298` (F10) | `18_LONG_QT` | `low_contrast_faint_ink` | `12_lead` | 21.8s  
  SCP=['LNGQT', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(0.89), LVH(0.81), FIRST_DEGREE_AV_BLOCK(0.34)  
  Notes: Missed expected ['LONG_QT', 'LONG_QT_OR_ECTOPY'] | got [('NSTEMI_ISCHEMIA', 0.8921), ('LVH', 0.8055), ('FIRST_DEGREE_AV_BLOCK', 0.3358)]
- **R089 [FAIL]** `ecg_id=40` (F10) | `20_SINGLE_LEAD_REJECT` | `low_contrast_faint_ink` | `single_lead` | 5.2s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=[]  
  Notes: Did NOT reject real single-lead strip! invalid=False reason=single_lead_not_supported top=[]
- **R090 [FAIL]** `ecg_id=14746` (F10) | `20_SINGLE_LEAD_REJECT` | `bedside_monitor_dark` | `single_lead` | 3.2s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=[]  
  Notes: Did NOT reject real single-lead strip! invalid=False reason=single_lead_not_supported top=[]
- **R091 [FAIL]** `ecg_id=5452` (F10) | `20_SINGLE_LEAD_REJECT` | `hospital_pink_scan` | `single_lead` | 3.3s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=[]  
  Notes: Did NOT reject real single-lead strip! invalid=False reason=single_lead_not_supported top=[]
- **R092 [FAIL]** `ecg_id=4960` (F10) | `20_SINGLE_LEAD_REJECT` | `phone_camera_moire` | `single_lead` | 3.2s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=[]  
  Notes: Did NOT reject real single-lead strip! invalid=False reason=single_lead_not_supported top=[]
- **R085 [WARN]** `ecg_id=2560` (F10) | `19_SIX_LEAD_SUBSET` | `hospital_pink_scan` | `limb_only` | 22.9s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.99)  
  Notes: Accepted valid 6-lead limb_only (detected subset=None); Accepted without rejection, but subset tag=None (expected limb_only)
- **R086 [WARN]** `ecg_id=15865` (F10) | `19_SIX_LEAD_SUBSET` | `phone_camera_moire` | `precordial_only` | 22.6s  
  SCP=['AMI'] | HR=None (None) | QRS=None | QTc=None | top=LVH(0.87)  
  Notes: Accepted valid 6-lead precordial_only (detected subset=None); Accepted without rejection, but subset tag=None (expected precordial_only)
- **R087 [WARN]** `ecg_id=6131` (F10) | `19_SIX_LEAD_SUBSET` | `clean_digital` | `limb_only` | 24.4s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(1.00)  
  Notes: Accepted valid 6-lead limb_only (detected subset=None); Accepted without rejection, but subset tag=None (expected limb_only)
- **R088 [WARN]** `ecg_id=18266` (F10) | `19_SIX_LEAD_SUBSET` | `wide_3row_no_rhythm` | `precordial_only` | 22.2s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.82), NSTEMI_ISCHEMIA(0.18), LVH(0.16)  
  Notes: Accepted valid 6-lead precordial_only (detected subset=None); Accepted without rejection, but subset tag=None (expected precordial_only)
- **R001 [PASS]** `ecg_id=5973` (F10) | `01_PURE_NSR` | `hospital_pink_scan` | `12_lead` | 25.4s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.80), FIRST_DEGREE_AV_BLOCK(0.09)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM', 'FIRST_DEGREE_AV_BLOCK'])
- **R002 [PASS]** `ecg_id=9174` (F10) | `01_PURE_NSR` | `phone_camera_moire` | `12_lead` | 27.7s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(1.00)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM'])
- **R003 [PASS]** `ecg_id=1353` (F10) | `01_PURE_NSR` | `clean_digital` | `12_lead` | 23.2s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.80)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM'])
- **R004 [PASS]** `ecg_id=14597` (F10) | `01_PURE_NSR` | `wide_3row_no_rhythm` | `12_lead` | 26.5s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.80)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM'])
- **R005 [PASS]** `ecg_id=8538` (F10) | `01_PURE_NSR` | `low_contrast_faint_ink` | `12_lead` | 30.0s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.80)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM'])
- **R006 [PASS]** `ecg_id=14071` (F10) | `01_PURE_NSR` | `bedside_monitor_dark` | `12_lead` | 24.7s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.97)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM'])
- **R007 [PASS]** `ecg_id=17192` (F10) | `01_PURE_NSR` | `hospital_pink_scan` | `12_lead` | 25.3s  
  SCP=['LAFB', 'NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.80)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM'])
- **R008 [PASS]** `ecg_id=4542` (F10) | `01_PURE_NSR` | `phone_camera_moire` | `12_lead` | 27.2s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.99)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM'])
- **R009 [PASS]** `ecg_id=20127` (F10) | `01_PURE_NSR` | `clean_digital` | `12_lead` | 26.0s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.99)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM'])
- **R010 [PASS]** `ecg_id=20603` (F10) | `01_PURE_NSR` | `wide_3row_no_rhythm` | `12_lead` | 24.4s  
  SCP=['NORM'] | HR=None (None) | QRS=None | QTc=None | top=NORMAL_SINUS_RHYTHM(0.80)  
  Notes: Clean NSR specificity (HR=None [None], top=['NORMAL_SINUS_RHYTHM'])
- **R011 [PASS]** `ecg_id=14004` (F10) | `02_ANT_STEMI_MI` | `low_contrast_faint_ink` | `12_lead` | 23.0s  
  SCP=['ASMI', 'ISC_', 'LAFB', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=STEMI(0.99), NSTEMI_ISCHEMIA(0.98), FASCICULAR_BLOCK(0.92), ATRIAL_FIBRILLATION(0.91)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA', 'STEMI'] (SCP=['ASMI', 'ISC_', 'LAFB', 'LVH'])
- **R012 [PASS]** `ecg_id=4576` (F10) | `02_ANT_STEMI_MI` | `bedside_monitor_dark` | `12_lead` | 26.6s  
  SCP=['ASMI'] | HR=None (None) | QRS=None | QTc=None | top=STEMI(1.00), LVH(0.65), FASCICULAR_BLOCK(0.30), NSTEMI_ISCHEMIA(0.21)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA', 'STEMI'] (SCP=['ASMI'])
- **R014 [PASS]** `ecg_id=14400` (F10) | `02_ANT_STEMI_MI` | `phone_camera_moire` | `12_lead` | 28.9s  
  SCP=['1AVB', 'ASMI', 'IMI'] | HR=None (None) | QRS=None | QTc=None | top=OLD_MI_WIDE(0.97), NSTEMI_ISCHEMIA(0.75)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA'] (SCP=['1AVB', 'ASMI', 'IMI'])
- **R015 [PASS]** `ecg_id=20958` (F10) | `02_ANT_STEMI_MI` | `clean_digital` | `12_lead` | 29.0s  
  SCP=['ASMI', 'IMI'] | HR=None (None) | QRS=None | QTc=None | top=STEMI(0.99), FASCICULAR_BLOCK(0.97), OLD_MI_WIDE(0.96), STEMI(0.94)  
  Notes: Matched expected ['STEMI'] (SCP=['ASMI', 'IMI'])
- **R016 [PASS]** `ecg_id=16807` (F10) | `02_ANT_STEMI_MI` | `wide_3row_no_rhythm` | `12_lead` | 31.0s  
  SCP=['ASMI', 'ISCAL'] | HR=None (None) | QRS=None | QTc=None | top=STEMI(0.99), NSTEMI_ISCHEMIA(0.96), LVH(0.44)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA', 'STEMI'] (SCP=['ASMI', 'ISCAL'])
- **R018 [PASS]** `ecg_id=17083` (F10) | `03_INF_STEMI_MI` | `bedside_monitor_dark` | `12_lead` | 26.8s  
  SCP=['IMI'] | HR=None (None) | QRS=None | QTc=None | top=LVH(0.74), NSTEMI_ISCHEMIA(0.52)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA'] (SCP=['IMI'])
- **R022 [PASS]** `ecg_id=3122` (F10) | `03_INF_STEMI_MI` | `wide_3row_no_rhythm` | `12_lead` | 30.8s  
  SCP=['IMI'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(0.29)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA'] (SCP=['IMI'])
- **R023 [PASS]** `ecg_id=17658` (F10) | `04_LAT_MI` | `low_contrast_faint_ink` | `12_lead` | 26.0s  
  SCP=['ASMI', 'ISCIN', 'LMI'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FIBRILLATION(1.00), NSTEMI_ISCHEMIA(0.94)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA'] (SCP=['ASMI', 'ISCIN', 'LMI'])
- **R025 [PASS]** `ecg_id=12618` (F10) | `04_LAT_MI` | `hospital_pink_scan` | `12_lead` | 28.0s  
  SCP=['ALMI', 'ASMI', 'PVC'] | HR=None (None) | QRS=None | QTc=None | top=STEMI(1.00), STEMI(0.59), NSTEMI_ISCHEMIA(0.44), VENTRICULAR_ECTOPY(0.99)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA', 'STEMI'] (SCP=['ALMI', 'ASMI', 'PVC'])
- **R027 [PASS]** `ecg_id=5087` (F10) | `05_NSTEMI_ISCHEMIA` | `clean_digital` | `12_lead` | 25.4s  
  SCP=['ISC_', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=LVH(1.00), NSTEMI_ISCHEMIA(0.44), FIRST_DEGREE_AV_BLOCK(0.13)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA'] (SCP=['ISC_', 'LVH'])
- **R028 [PASS]** `ecg_id=19408` (F10) | `05_NSTEMI_ISCHEMIA` | `wide_3row_no_rhythm` | `12_lead` | 26.2s  
  SCP=['ISCAS', 'LAFB'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(0.97), STEMI(0.57), FASCICULAR_BLOCK(0.39)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA', 'STEMI'] (SCP=['ISCAS', 'LAFB'])
- **R029 [PASS]** `ecg_id=9613` (F10) | `05_NSTEMI_ISCHEMIA` | `low_contrast_faint_ink` | `12_lead` | 25.0s  
  SCP=['INJAS', 'ISC_', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=LVH(1.00), NSTEMI_ISCHEMIA(1.00), STEMI(0.50), FIRST_DEGREE_AV_BLOCK(0.32)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA', 'STEMI'] (SCP=['INJAS', 'ISC_', 'LVH'])
- **R031 [PASS]** `ecg_id=13122` (F10) | `05_NSTEMI_ISCHEMIA` | `hospital_pink_scan` | `12_lead` | 22.9s  
  SCP=['ISCAL', 'LAFB', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(1.00), LVH(0.99)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA'] (SCP=['ISCAL', 'LAFB', 'LVH'])
- **R032 [PASS]** `ecg_id=4769` (F10) | `05_NSTEMI_ISCHEMIA` | `phone_camera_moire` | `12_lead` | 22.1s  
  SCP=['ISCIN'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(0.98), ATRIAL_FIBRILLATION(0.96), LVH(0.69)  
  Notes: Matched expected ['NSTEMI_ISCHEMIA'] (SCP=['ISCIN'])
- **R033 [PASS]** `ecg_id=20406` (F10) | `06_AFIB` | `clean_digital` | `12_lead` | 23.3s  
  SCP=['AFIB'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FIBRILLATION(0.96)  
  Notes: Matched expected ['ATRIAL_FIBRILLATION'] (SCP=['AFIB'])
- **R034 [PASS]** `ecg_id=16834` (F10) | `06_AFIB` | `wide_3row_no_rhythm` | `12_lead` | 25.1s  
  SCP=['AFIB'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FIBRILLATION(0.99), NSTEMI_ISCHEMIA(0.65)  
  Notes: Matched expected ['ATRIAL_FIBRILLATION'] (SCP=['AFIB'])
- **R035 [PASS]** `ecg_id=17386` (F10) | `06_AFIB` | `low_contrast_faint_ink` | `12_lead` | 22.8s  
  SCP=['AFIB'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FIBRILLATION(0.91)  
  Notes: Matched expected ['ATRIAL_FIBRILLATION'] (SCP=['AFIB'])
- **R036 [PASS]** `ecg_id=15834` (F10) | `06_AFIB` | `bedside_monitor_dark` | `12_lead` | 28.3s  
  SCP=['AFIB'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FIBRILLATION(0.72), NSTEMI_ISCHEMIA(0.71), FASCICULAR_BLOCK(0.17), FIRST_DEGREE_AV_BLOCK(0.10)  
  Notes: Matched expected ['ATRIAL_FIBRILLATION'] (SCP=['AFIB'])
- **R037 [PASS]** `ecg_id=14792` (F10) | `06_AFIB` | `hospital_pink_scan` | `12_lead` | 23.8s  
  SCP=['AFIB'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FIBRILLATION(0.99), NSTEMI_ISCHEMIA(0.53)  
  Notes: Matched expected ['ATRIAL_FIBRILLATION'] (SCP=['AFIB'])
- **R038 [PASS]** `ecg_id=19956` (F10) | `06_AFIB` | `phone_camera_moire` | `12_lead` | 23.3s  
  SCP=['AFIB', 'IMI'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FIBRILLATION(1.00), NSTEMI_ISCHEMIA(0.60)  
  Notes: Matched expected ['ATRIAL_FIBRILLATION'] (SCP=['AFIB', 'IMI'])
- **R039 [PASS]** `ecg_id=20085` (F10) | `07_AFLT` | `clean_digital` | `12_lead` | 24.8s  
  SCP=['AFLT'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FLUTTER(1.00), OLD_MI_WIDE(0.91), ATRIAL_FIBRILLATION(0.72), FASCICULAR_BLOCK(0.22)  
  Notes: Matched expected ['ATRIAL_FIBRILLATION', 'ATRIAL_FLUTTER'] (SCP=['AFLT'])
- **R040 [PASS]** `ecg_id=5252` (F10) | `07_AFLT` | `wide_3row_no_rhythm` | `12_lead` | 24.8s  
  SCP=['AFLT'] | HR=None (None) | QRS=None | QTc=None | top=SVT_NARROW(0.90), NSTEMI_ISCHEMIA(0.92), ATRIAL_FLUTTER(0.91), STEMI(0.51)  
  Notes: Matched expected ['ATRIAL_FLUTTER', 'SVT_NARROW'] (SCP=['AFLT'])
- **R041 [PASS]** `ecg_id=449` (F10) | `07_AFLT` | `low_contrast_faint_ink` | `12_lead` | 29.5s  
  SCP=['AFLT'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FLUTTER(0.99), NSTEMI_ISCHEMIA(0.96), SVT_NARROW(0.89)  
  Notes: Matched expected ['ATRIAL_FLUTTER', 'SVT_NARROW'] (SCP=['AFLT'])
- **R042 [PASS]** `ecg_id=10160` (F10) | `07_AFLT` | `bedside_monitor_dark` | `12_lead` | 24.7s  
  SCP=['AFLT'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FLUTTER(0.99), SVT_NARROW(0.78), FIRST_DEGREE_AV_BLOCK(0.16)  
  Notes: Matched expected ['ATRIAL_FLUTTER', 'SVT_NARROW'] (SCP=['AFLT'])
- **R043 [PASS]** `ecg_id=17` (F9) | `07_AFLT` | `hospital_pink_scan` | `12_lead` | 26.0s  
  SCP=['AFLT'] | HR=None (None) | QRS=None | QTc=None | top=ATRIAL_FLUTTER(1.00), FASCICULAR_BLOCK(0.27)  
  Notes: Matched expected ['ATRIAL_FLUTTER'] (SCP=['AFLT'])
- **R044 [PASS]** `ecg_id=16100` (F10) | `08_CLBBB` | `phone_camera_moire` | `12_lead` | 29.1s  
  SCP=['CLBBB'] | HR=None (None) | QRS=None | QTc=None | top=LBBB(0.99)  
  Notes: Matched expected ['LBBB'] (SCP=['CLBBB'])
- **R045 [PASS]** `ecg_id=16883` (F10) | `08_CLBBB` | `clean_digital` | `12_lead` | 24.0s  
  SCP=['CLBBB'] | HR=None (None) | QRS=None | QTc=None | top=LBBB(0.99), FIRST_DEGREE_AV_BLOCK(0.63), LVH(0.43)  
  Notes: Matched expected ['LBBB'] (SCP=['CLBBB'])
- **R046 [PASS]** `ecg_id=17690` (F10) | `08_CLBBB` | `wide_3row_no_rhythm` | `12_lead` | 25.6s  
  SCP=['CLBBB', 'ISC_', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=STEMI(1.00), NSTEMI_ISCHEMIA(0.90), LVH(0.56), STEMI(0.41)  
  Notes: Matched expected ['LBBB'] (SCP=['CLBBB', 'ISC_', 'LVH'])
- **R047 [PASS]** `ecg_id=17906` (F10) | `08_CLBBB` | `low_contrast_faint_ink` | `12_lead` | 25.0s  
  SCP=['CLBBB'] | HR=None (None) | QRS=None | QTc=None | top=FASCICULAR_BLOCK(0.98), LBBB(0.97), STEMI(0.96), FIRST_DEGREE_AV_BLOCK(0.29)  
  Notes: Matched expected ['LBBB'] (SCP=['CLBBB'])
- **R048 [PASS]** `ecg_id=20120` (F10) | `08_CLBBB` | `bedside_monitor_dark` | `12_lead` | 28.2s  
  SCP=['CLBBB'] | HR=None (None) | QRS=None | QTc=None | top=STEMI(0.98), FIRST_DEGREE_AV_BLOCK(0.75), STEMI(0.68), FASCICULAR_BLOCK(0.42)  
  Notes: Matched expected ['LBBB'] (SCP=['CLBBB'])
- **R049 [PASS]** `ecg_id=15101` (F10) | `08_CLBBB` | `hospital_pink_scan` | `12_lead` | 24.7s  
  SCP=['1AVB', 'CLBBB'] | HR=None (None) | QRS=None | QTc=None | top=STEMI(0.97), LBBB(0.95), STEMI(0.41)  
  Notes: Matched expected ['LBBB'] (SCP=['1AVB', 'CLBBB'])
- **R050 [PASS]** `ecg_id=12936` (F10) | `09_CRBBB` | `phone_camera_moire` | `12_lead` | 23.0s  
  SCP=['1AVB', 'ASMI', 'CRBBB', 'LAFB'] | HR=None (None) | QRS=None | QTc=None | top=FASCICULAR_BLOCK(1.00), RBBB(0.98), LVH(0.74)  
  Notes: Matched expected ['RBBB'] (SCP=['1AVB', 'ASMI', 'CRBBB', 'LAFB'])
- **R053 [PASS]** `ecg_id=2433` (F10) | `09_CRBBB` | `low_contrast_faint_ink` | `12_lead` | 23.4s  
  SCP=['CRBBB'] | HR=None (None) | QRS=None | QTc=None | top=RBBB(1.00), STEMI(0.87), ATRIAL_FIBRILLATION(0.53), HIGH_GRADE_OR_2_TO_1_AV_BLOCK(0.34)  
  Notes: Matched expected ['RBBB'] (SCP=['CRBBB'])
- **R054 [PASS]** `ecg_id=8278` (F10) | `09_CRBBB` | `bedside_monitor_dark` | `12_lead` | 23.0s  
  SCP=['1AVB', 'CRBBB', 'IMI', 'LAFB'] | HR=None (None) | QRS=None | QTc=None | top=RBBB(1.00), STEMI(1.00), FASCICULAR_BLOCK(0.33)  
  Notes: Matched expected ['RBBB'] (SCP=['1AVB', 'CRBBB', 'IMI', 'LAFB'])
- **R056 [PASS]** `ecg_id=21675` (F10) | `10_LVH` | `phone_camera_moire` | `12_lead` | 23.4s  
  SCP=['ISC_', 'IVCD', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=SVT_NARROW(0.99), NSTEMI_ISCHEMIA(1.00), LVH(1.00)  
  Notes: Matched expected ['LVH'] (SCP=['ISC_', 'IVCD', 'LVH'])
- **R057 [PASS]** `ecg_id=15797` (F10) | `10_LVH` | `clean_digital` | `12_lead` | 23.9s  
  SCP=['ISC_', 'LVH', 'PVC'] | HR=None (None) | QRS=None | QTc=None | top=LVH(1.00), NSTEMI_ISCHEMIA(1.00), VENTRICULAR_ECTOPY(1.00)  
  Notes: Matched expected ['LVH'] (SCP=['ISC_', 'LVH', 'PVC'])
- **R058 [PASS]** `ecg_id=162` (F10) | `10_LVH` | `wide_3row_no_rhythm` | `12_lead` | 23.7s  
  SCP=['ASMI', 'ISC_', 'LAFB', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(1.00), LVH(0.99), OLD_MI_WIDE(0.96)  
  Notes: Matched expected ['LVH'] (SCP=['ASMI', 'ISC_', 'LAFB', 'LVH'])
- **R059 [PASS]** `ecg_id=3895` (F10) | `10_LVH` | `low_contrast_faint_ink` | `12_lead` | 22.5s  
  SCP=['ISC_', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=LVH(1.00), NSTEMI_ISCHEMIA(1.00), LONG_QT(0.70), FIRST_DEGREE_AV_BLOCK(0.64)  
  Notes: Matched expected ['LVH'] (SCP=['ISC_', 'LVH'])
- **R061 [PASS]** `ecg_id=11371` (F10) | `11_PACEMAKER` | `hospital_pink_scan` | `12_lead` | 27.7s  
  SCP=['PACE'] | HR=None (None) | QRS=None | QTc=None | top=FIRST_DEGREE_AV_BLOCK(0.90), PACEMAKER_RHYTHM(0.68)  
  Notes: Matched expected ['PACEMAKER_RHYTHM'] (SCP=['PACE'])
- **R062 [PASS]** `ecg_id=5544` (F10) | `11_PACEMAKER` | `phone_camera_moire` | `12_lead` | 24.2s  
  SCP=['PACE'] | HR=None (None) | QRS=None | QTc=None | top=PACEMAKER_RHYTHM(1.00), STEMI(0.14)  
  Notes: Matched expected ['PACEMAKER_RHYTHM'] (SCP=['PACE'])
- **R063 [PASS]** `ecg_id=11468` (F10) | `11_PACEMAKER` | `clean_digital` | `12_lead` | 22.8s  
  SCP=['PACE'] | HR=None (None) | QRS=None | QTc=None | top=PACEMAKER_RHYTHM(0.99), STEMI(0.89), VENTRICULAR_ECTOPY(0.89)  
  Notes: Matched expected ['PACEMAKER_RHYTHM'] (SCP=['PACE'])
- **R064 [PASS]** `ecg_id=3990` (F10) | `11_PACEMAKER` | `wide_3row_no_rhythm` | `12_lead` | 23.6s  
  SCP=['PACE'] | HR=None (None) | QRS=None | QTc=None | top=PACEMAKER_RHYTHM(0.98), RBBB(0.80)  
  Notes: Matched expected ['PACEMAKER_RHYTHM'] (SCP=['PACE'])
- **R065 [PASS]** `ecg_id=3723` (F10) | `11_PACEMAKER` | `low_contrast_faint_ink` | `12_lead` | 24.5s  
  SCP=['PACE'] | HR=None (None) | QRS=None | QTc=None | top=PACEMAKER_RHYTHM(1.00), LBBB(0.93)  
  Notes: Matched expected ['PACEMAKER_RHYTHM'] (SCP=['PACE'])
- **R066 [PASS]** `ecg_id=3486` (F10) | `12_1AVB` | `bedside_monitor_dark` | `12_lead` | 25.9s  
  SCP=['1AVB', 'IVCD', 'LAO/LAE', 'NORM'] | HR=None (None) | QRS=None | QTc=None | top=FIRST_DEGREE_AV_BLOCK(0.94)  
  Notes: Matched expected ['FIRST_DEGREE_AV_BLOCK'] (SCP=['1AVB', 'IVCD', 'LAO/LAE', 'NORM'])
- **R067 [PASS]** `ecg_id=14534` (F10) | `12_1AVB` | `hospital_pink_scan` | `12_lead` | 23.0s  
  SCP=['1AVB', 'ASMI', 'CRBBB', 'LAFB', 'PVC'] | HR=None (None) | QRS=None | QTc=None | top=FASCICULAR_BLOCK(1.00), STEMI(0.94), RBBB(0.76), FIRST_DEGREE_AV_BLOCK(0.66)  
  Notes: Matched expected ['FIRST_DEGREE_AV_BLOCK'] (SCP=['1AVB', 'ASMI', 'CRBBB', 'LAFB', 'PVC'])
- **R069 [PASS]** `ecg_id=7619` (F10) | `12_1AVB` | `clean_digital` | `12_lead` | 23.5s  
  SCP=['1AVB', 'IRBBB', 'ISC_', 'LVH'] | HR=None (None) | QRS=None | QTc=None | top=NSTEMI_ISCHEMIA(1.00), LVH(0.89), RBBB(0.96), LONG_QT(0.65)  
  Notes: Matched expected ['FIRST_DEGREE_AV_BLOCK'] (SCP=['1AVB', 'IRBBB', 'ISC_', 'LVH'])
- **R072 [PASS]** `ecg_id=19164` (F10) | `13_HIGH_AVB` | `bedside_monitor_dark` | `12_lead` | 23.8s  
  SCP=['2AVB', 'ISCIL'] | HR=None (None) | QRS=None | QTc=None | top=HIGH_GRADE_OR_2_TO_1_AV_BLOCK(0.79), ATRIAL_FIBRILLATION(0.96), FIRST_DEGREE_AV_BLOCK(0.33)  
  Notes: Matched expected ['FIRST_DEGREE_AV_BLOCK'] (SCP=['2AVB', 'ISCIL'])
- **R073 [PASS]** `ecg_id=959` (F10) | `13_HIGH_AVB` | `hospital_pink_scan` | `12_lead` | 22.4s  
  SCP=['3AVB', 'IRBBB'] | HR=None (None) | QRS=None | QTc=None | top=COMPLETE_HEART_BLOCK(0.97), FIRST_DEGREE_AV_BLOCK(0.86), FASCICULAR_BLOCK(0.65)  
  Notes: Matched expected ['COMPLETE_HEART_BLOCK', 'FIRST_DEGREE_AV_BLOCK'] (SCP=['3AVB', 'IRBBB'])
- **R074 [PASS]** `ecg_id=8620` (F9) | `13_HIGH_AVB` | `phone_camera_moire` | `12_lead` | 26.4s  
  SCP=['3AVB', 'CLBBB'] | HR=None (None) | QRS=None | QTc=None | top=COMPLETE_HEART_BLOCK(0.92), LBBB(0.96), LVH(0.86), NSTEMI_ISCHEMIA(0.69)  
  Notes: Matched expected ['COMPLETE_HEART_BLOCK'] (SCP=['3AVB', 'CLBBB'])
- **R077 [PASS]** `ecg_id=14653` (F10) | `14_WPW` | `low_contrast_faint_ink` | `12_lead` | 22.4s  
  SCP=['WPW'] | HR=None (None) | QRS=None | QTc=None | top=WPW_PATTERN(0.87), LVH(0.66)  
  Notes: Matched expected ['WPW_PATTERN'] (SCP=['WPW'])
- **R084 [PASS]** `ecg_id=7598` (F10) | `18_LONG_QT` | `bedside_monitor_dark` | `12_lead` | 22.4s  
  SCP=['1AVB', 'IRBBB', 'LAO/LAE', 'LNGQT'] | HR=None (None) | QRS=None | QTc=None | top=LONG_QT(1.00), RBBB(0.95), FIRST_DEGREE_AV_BLOCK(0.64)  
  Notes: Matched expected ['LONG_QT'] (SCP=['1AVB', 'IRBBB', 'LAO/LAE', 'LNGQT'])
