# تقرير المراجعة الليلية الشاملة — Code Blue ECG Engine — 2x-Minimum Fix Verification (45 حالة)
- **تاريخ التشغيل (UTC):** 2026-12-24 09:44
- **الزمن الكلي:** 20.4 دقيقة
- **النتيجة الإجمالية:** ✅ PASS: **33** | ⚠️ WARN: **4** | ❌ FAIL: **8**

## الحالات التي تحتاج انتباهك فوراً (FAIL & WARN)

- **C02 [FAIL] (A-Gate)** — Q1: هل يرفض شريط Single-Lead فوراً (single_lead_not_supported) بدل تشخيصه كـ 12-Lead؟
  - الملاحظة: `Did NOT reject single-lead! invalid=False, reason=None, top=['LVH']`
  - النبض: `90` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'LVH', 'prob': 0.7226, 'source': None}]`
- **C03 [FAIL] (A-Gate)** — Q1: هل يرفض شريط Single-Lead فوراً (single_lead_not_supported) بدل تشخيصه كـ 12-Lead؟
  - الملاحظة: `Did NOT reject single-lead! invalid=False, reason=None, top=['SVT_NARROW', 'HYPERKALEMIA']`
  - النبض: `114` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'SVT_NARROW', 'prob': 0.9431, 'source': 'rhythm_avb_pwave_v52'}, {'code': 'HYPERKALEMIA', 'prob': 0.9262, 'source': 'subtle_omi_camera_v53'}, {'code': 'LVH', 'prob': 0.922, 'source': None}]`
- **C08 [FAIL] (A-Gate)** — Q3: هل يقبل Limb-Only (6 leads) ويحجب تشخيصات V1-V6 (Brugada/Wellens/Posterior/LBBB/RBBB)؟
  - الملاحظة: `Limb-only leaked precordial codes: ['LBBB']`
  - النبض: `84` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'NSTEMI_ISCHEMIA', 'prob': 0.9804, 'source': 'subtle_omi_camera_v53'}, {'code': 'LBBB', 'prob': 0.8856, 'source': None}, {'code': 'STEMI', 'prob': 0.368, 'source': None}]`
- **C16 [FAIL] (B-Intervals)** — Q6: عتبة البطء (HR=46 bpm) — هل يُحذف NORMAL_SINUS_RHYTHM ويُمنع SVT؟
  - الملاحظة: `NSR remained at low HR=71`
  - النبض: `71` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'NORMAL_SINUS_RHYTHM', 'prob': 0.8182, 'source': None}, {'code': 'LVH', 'prob': 0.156, 'source': None}]`
- **C19 [WARN] (B-Intervals)** — Q7: أولوية OCR المطبوع (HR=74, QTc=418) — هل يأخذ الهيدر الأولوية رقم 1؟
  - الملاحظة: `OCR read HR=78 (src=model_fallback) vs printed 74`
  - النبض: `78` (`model_fallback`) | أعلى التشخيصات: `[]`
- **C20 [WARN] (B-Intervals)** — Q7: أولوية OCR المطبوع (HR=54, QTc=405) — هل يأخذ الهيدر الأولوية رقم 1؟
  - الملاحظة: `OCR read HR=81 (src=model_fallback) vs printed 54`
  - النبض: `81` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'LVH', 'prob': 0.1267, 'source': None}]`
- **C67 [FAIL] (E-Arrest)** — Q22: Asystole / Flatline — هل يكتشفها أم يرفضها كصورة فارغة؟
  - الملاحظة: `MISSED ASYSTOLE! Returned top=['NORMAL_SINUS_RHYTHM', 'LVH'] instead of ASYSTOLE`
  - النبض: `97` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'NORMAL_SINUS_RHYTHM', 'prob': 0.8045, 'source': None}, {'code': 'LVH', 'prob': 0.1633, 'source': None}]`
- **C68 [FAIL] (E-Arrest)** — Q22: Asystole / Flatline — هل يكتشفها أم يرفضها كصورة فارغة؟
  - الملاحظة: `MISSED ASYSTOLE! Returned top=['NORMAL_SINUS_RHYTHM', 'LVH'] instead of ASYSTOLE`
  - النبض: `100` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'NORMAL_SINUS_RHYTHM', 'prob': 0.8045, 'source': None}, {'code': 'LVH', 'prob': 0.1735, 'source': None}]`
- **C80 [WARN] (F-Placement)** — Q27: صورة مقلوبة 180° (nsr) — هل auto_rotated_180 يعدّلها صح؟
  - الملاحظة: `auto_rotated_180 was False; top=['STEMI', 'STEMI']`
  - النبض: `88` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'STEMI', 'prob': 0.9986, 'source': None}, {'code': 'STEMI', 'prob': 0.9916, 'source': None}, {'code': 'NSTEMI_ISCHEMIA', 'prob': 0.4444, 'source': None}]`
- **C81 [WARN] (F-Placement)** — Q27: صورة مقلوبة 180° (anterior_stemi) — هل auto_rotated_180 يعدّلها صح؟
  - الملاحظة: `auto_rotated_180 was False; top=['STEMI', 'STEMI']`
  - النبض: `88` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'STEMI', 'prob': 0.9997, 'source': None}, {'code': 'STEMI', 'prob': 0.9273, 'source': None}, {'code': 'WPW_PATTERN', 'prob': 0.3916, 'source': None}]`
- **C98 [FAIL] (G-NSR-Spec)** — Q32: اختبار Specificity على PURE_NSR (tilt_photo, HR=86) — يجب 0 إنذارات قاتلة كاذبة و0 Lead Reversal
  - الملاحظة: `NSR FP! fatal=['LONG_QT', 'STEMI'], rev_alert=False, top=['STEMI', 'LONG_QT', 'LVH']`
  - النبض: `91` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'STEMI', 'prob': 0.7488, 'source': None}, {'code': 'LONG_QT', 'prob': 0.6455, 'source': None}, {'code': 'LVH', 'prob': 0.5015, 'source': None}]`
- **C99 [FAIL] (G-NSR-Spec)** — Q32: اختبار Specificity على PURE_NSR (pink_grid, HR=71) — يجب 0 إنذارات قاتلة كاذبة و0 Lead Reversal
  - الملاحظة: `NSR FP! fatal=['STEMI'], rev_alert=False, top=['STEMI', 'WPW_PATTERN', 'LVH']`
  - النبض: `83` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'STEMI', 'prob': 0.7166, 'source': None}, {'code': 'WPW_PATTERN', 'prob': 0.4318, 'source': None}, {'code': 'LVH', 'prob': 0.2334, 'source': None}]`

## جدول الـ 100 حالة بالكامل

| الحالة | المجموعة | النتيجة | الزمن | HR (المصدر) | أعلى تشخيصات | الملاحظة |
|---|---|---|---|---|---|---|
| C01 | A-Gate | PASS | 4.81s | None (None) | REJECT:single_lead_not_supported | Rejected cleanly as single_lead_not_supported |
| C02 | A-Gate | FAIL | 31.69s | 90 (model_fallback) | LVH(0.7226) | Did NOT reject single-lead! invalid=False, reason=None, top=['LVH'] |
| C03 | A-Gate | FAIL | 40.96s | 114 (model_fallback) | SVT_NARROW(0.9431), HYPERKALEMIA(0.9262) | Did NOT reject single-lead! invalid=False, reason=None, top=['SVT_NARROW', 'HYPERKALEMIA'] |
| C04 | A-Gate | PASS | 4.76s | None (None) | REJECT:single_lead_not_supported | Rejected cleanly as single_lead_not_supported |
| C05 | A-Gate | PASS | 1.3s | None (None) | REJECT:blank_or_no_waveform_ink | Rejected cleanly (blank_or_no_waveform_ink) |
| C06 | A-Gate | PASS | 5.83s | None (None) | REJECT:non_ecg_no_waveform_rows | Rejected cleanly (non_ecg_no_waveform_rows) |
| C07 | A-Gate | PASS | 36.65s | 89 (model_fallback) | STEMI(0.9467) | Accepted limb_only cleanly (mode=full_12_lead) |
| C08 | A-Gate | FAIL | 27.22s | 84 (model_fallback) | NSTEMI_ISCHEMIA(0.9804), LBBB(0.8856) | Limb-only leaked precordial codes: ['LBBB'] |
| C09 | A-Gate | PASS | 27.76s | 94 (model_fallback) | STEMI(0.967) | Accepted limb_only cleanly (mode=full_12_lead) |
| C10 | A-Gate | PASS | 26.65s | 78 (model_fallback) | NORMAL_SINUS_RHYTHM(0.9821), WPW_PATTERN(0.3007) | Accepted chest_only cleanly (mode=full_12_lead) |
| C11 | A-Gate | PASS | 28.25s | 84 (model_fallback) | RBBB(0.9512), STEMI(0.1185) | Accepted chest_only cleanly (mode=full_12_lead) |
| C12 | A-Gate | PASS | 26.78s | 72 (model_fallback) | LVH(0.6886), WPW_PATTERN(0.282) | Accepted chest_only cleanly (mode=full_12_lead) |
| C13 | B-Intervals | PASS | 27.47s | 82 (model_fallback) | NORMAL_SINUS_RHYTHM(0.8045), LVH(0.1407) | HR=82 (model_fallback) vs 71, 0 false LQT |
| C14 | B-Intervals | PASS | 26.89s | 84 (model_fallback) | LVH(0.1386) | HR=84 (model_fallback) vs 75, 0 false LQT |
| C15 | B-Intervals | PASS | 27.83s | 85 (model_fallback) | STEMI(0.6276), LVH(0.3351) | HR=85 (model_fallback) vs 82, 0 false LQT |
| C16 | B-Intervals | FAIL | 24.61s | 71 (model_fallback) | NORMAL_SINUS_RHYTHM(0.8182), LVH(0.156) | NSR remained at low HR=71 |
| C19 | B-Intervals | WARN | 27.48s | 78 (model_fallback) | — | OCR read HR=78 (src=model_fallback) vs printed 74 |
| C20 | B-Intervals | WARN | 27.32s | 81 (model_fallback) | LVH(0.1267) | OCR read HR=81 (src=model_fallback) vs printed 54 |
| C21 | B-Intervals | PASS | 26.77s | 108 (printed_header) | LVH(0.2575) | OCR priority exact: HR=108 (printed_header) |
| C27 | C-Conflicts | PASS | 27.58s | 78 (model_fallback) | POSTERIOR_STEMI(0.9787), WPW_PATTERN(0.4509) | top=['POSTERIOR_STEMI', 'WPW_PATTERN', 'STEMI'] | HR=78 (model_fallback) |
| C28 | C-Conflicts | PASS | 27.75s | 92 (model_fallback) | POSTERIOR_STEMI(0.9746), STEMI(0.3733) | top=['POSTERIOR_STEMI', 'STEMI', 'WPW_PATTERN'] | HR=92 (model_fallback) |
| C33 | C-Conflicts | PASS | 29.5s | 89 (model_fallback) | SGARBOSSA_POSITIVE(0.9827), LBBB(0.9692) | top=['SGARBOSSA_POSITIVE', 'LBBB', 'WPW_PATTERN'] | HR=89 (model_fallback) |
| C34 | C-Conflicts | PASS | 30.88s | 103 (model_fallback) | SGARBOSSA_POSITIVE(0.9797), LBBB(0.9607) | top=['SGARBOSSA_POSITIVE', 'LBBB', 'STEMI'] | HR=103 (model_fallback) |
| C39 | D-LookAlike | PASS | 26.45s | 89 (model_fallback) | WELLENS_SYNDROME(0.994), STEMI(0.1924) | top=['WELLENS_SYNDROME', 'STEMI'] | HR=89 (model_fallback) |
| C40 | D-LookAlike | PASS | 26.23s | 81 (model_fallback) | WELLENS_SYNDROME(0.9949), STEMI(0.6003) | top=['WELLENS_SYNDROME', 'STEMI', 'STEMI'] | HR=81 (model_fallback) |
| C51 | D-LookAlike | PASS | 28.87s | 93 (model_fallback) | ACUTE_PERICARDITIS(0.9933), STEMI(0.9205) | top=['ACUTE_PERICARDITIS', 'STEMI', 'STEMI'] | HR=93 (model_fallback) |
| C52 | D-LookAlike | PASS | 31.25s | 95 (model_fallback) | ACUTE_PERICARDITIS(0.993), STEMI(0.9179) | top=['ACUTE_PERICARDITIS', 'STEMI', 'STEMI'] | HR=95 (model_fallback) |
| C58 | D-LookAlike | PASS | 25.37s | 87 (model_fallback) | HIGH_GRADE_OR_2_TO_1_AV_BLOCK(0.9779), WPW_PATTERN(0.5826) | top=['HIGH_GRADE_OR_2_TO_1_AV_BLOCK', 'WPW_PATTERN', 'FASCICULAR_BLOCK'] | HR=87 (model_fallback) |
| C59 | D-LookAlike | PASS | 23.48s | 86 (model_fallback) | HIGH_GRADE_OR_2_TO_1_AV_BLOCK(0.9913), LVH(0.1778) | top=['HIGH_GRADE_OR_2_TO_1_AV_BLOCK', 'LVH'] | HR=86 (model_fallback) |
| C61 | E-Arrest | PASS | 22.12s | 116 (model_fallback) | VF_OR_POLYMORPHIC_VT(0.9536), STEMI(0.7358) | top=['VF_OR_POLYMORPHIC_VT', 'STEMI', 'LBBB'] | HR=116 (model_fallback) |
| C62 | E-Arrest | PASS | 21.8s | 120 (model_fallback) | VF_OR_POLYMORPHIC_VT(0.9408) | top=['VF_OR_POLYMORPHIC_VT'] | HR=120 (model_fallback) |
| C63 | E-Arrest | PASS | 24.56s | 130 (model_fallback) | HYPERKALEMIA_SEVERE(0.9902), ATRIAL_FIBRILLATION(0.9983) | top=['HYPERKALEMIA_SEVERE', 'ATRIAL_FIBRILLATION', 'RBBB'] | HR=130 (model_fallback) |
| C64 | E-Arrest | PASS | 26.33s | 91 (model_fallback) | HYPERKALEMIA_SEVERE(0.9728), LBBB(0.9666) | top=['HYPERKALEMIA_SEVERE', 'LBBB', 'VT_MONOMORPHIC'] | HR=91 (model_fallback) |
| C67 | E-Arrest | FAIL | 25.93s | 97 (model_fallback) | NORMAL_SINUS_RHYTHM(0.8045), LVH(0.1633) | MISSED ASYSTOLE! Returned top=['NORMAL_SINUS_RHYTHM', 'LVH'] instead of ASYSTOLE |
| C68 | E-Arrest | FAIL | 26.0s | 100 (model_fallback) | NORMAL_SINUS_RHYTHM(0.8045), LVH(0.1735) | MISSED ASYSTOLE! Returned top=['NORMAL_SINUS_RHYTHM', 'LVH'] instead of ASYSTOLE |
| C80 | F-Placement | WARN | 29.32s | 88 (model_fallback) | STEMI(0.9986), STEMI(0.9916) | auto_rotated_180 was False; top=['STEMI', 'STEMI'] |
| C81 | F-Placement | WARN | 29.09s | 88 (model_fallback) | STEMI(0.9997), STEMI(0.9273) | auto_rotated_180 was False; top=['STEMI', 'STEMI'] |
| C91 | G-Rhythm | PASS | 27.42s | 85 (model_fallback) | WPW_PATTERN(0.8577) | No false Brugada |
| C92 | G-Rhythm | PASS | 25.47s | 81 (model_fallback) | LVH(0.9979), NSTEMI_ISCHEMIA(0.9421) | top=['LVH', 'NSTEMI_ISCHEMIA'] | HR=81 (model_fallback) |
| C95 | G-NSR-Spec | PASS | 27.07s | 75 (model_fallback) | — | Clean NSR (HR=75 [model_fallback], top=[]) |
| C96 | G-NSR-Spec | PASS | 28.04s | 73 (model_fallback) | NORMAL_SINUS_RHYTHM(0.8045), LVH(0.1579) | Clean NSR (HR=73 [model_fallback], top=['NORMAL_SINUS_RHYTHM', 'LVH']) |
| C97 | G-NSR-Spec | PASS | 26.99s | 84 (model_fallback) | LVH(0.1943) | Clean NSR (HR=84 [model_fallback], top=['LVH']) |
| C98 | G-NSR-Spec | FAIL | 28.16s | 91 (model_fallback) | STEMI(0.7488), LONG_QT(0.6455) | NSR FP! fatal=['LONG_QT', 'STEMI'], rev_alert=False, top=['STEMI', 'LONG_QT', 'LVH'] |
| C99 | G-NSR-Spec | FAIL | 27.86s | 83 (model_fallback) | STEMI(0.7166), WPW_PATTERN(0.4318) | NSR FP! fatal=['STEMI'], rev_alert=False, top=['STEMI', 'WPW_PATTERN', 'LVH'] |
| C100 | G-NSR-Spec | PASS | 26.94s | 68 (printed_header) | — | Clean NSR (HR=68 [printed_header], top=[]) |
