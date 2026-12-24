# تقرير المراجعة الليلية الشاملة — Code Blue ECG Engine (100 حالة)
- **تاريخ التشغيل (UTC):** 2026-12-22 23:33
- **الزمن الكلي:** 53.8 دقيقة
- **النتيجة الإجمالية:** ✅ PASS: **83** | ⚠️ WARN: **5** | ❌ FAIL: **12**

## الحالات التي تحتاج انتباهك فوراً (FAIL & WARN)

- **C01 [FAIL] (A-Gate)** — Q1: هل يرفض شريط Single-Lead فوراً (single_lead_not_supported) بدل تشخيصه كـ 12-Lead؟
  - الملاحظة: `Did NOT reject single-lead! invalid=False, reason=None, top=['LVH', 'STEMI']`
  - النبض: `81` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'LVH', 'prob': 0.918, 'source': None}, {'code': 'STEMI', 'prob': 0.4175, 'source': None}]`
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
  - النبض: `78` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'BRUGADA_TYPE_1', 'prob': 0.9438, 'source': None}, {'code': 'STEMI', 'prob': 0.4209, 'source': None}, {'code': 'STEMI', 'prob': 0.1012, 'source': None}]`
- **C20 [WARN] (B-Intervals)** — Q7: أولوية OCR المطبوع (HR=54, QTc=405) — هل يأخذ الهيدر الأولوية رقم 1؟
  - الملاحظة: `OCR read HR=81 (src=model_fallback) vs printed 54`
  - النبض: `81` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'BRUGADA_TYPE_1', 'prob': 0.864, 'source': None}, {'code': 'STEMI', 'prob': 0.2808, 'source': None}, {'code': 'LVH', 'prob': 0.1267, 'source': None}]`
- **C80 [WARN] (F-Placement)** — Q27: صورة مقلوبة 180° (nsr) — هل auto_rotated_180 يعدّلها صح؟
  - الملاحظة: `auto_rotated_180 was False; top=['STEMI', 'STEMI']`
  - النبض: `88` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'STEMI', 'prob': 0.9986, 'source': None}, {'code': 'STEMI', 'prob': 0.9916, 'source': None}, {'code': 'NSTEMI_ISCHEMIA', 'prob': 0.4444, 'source': None}]`
- **C81 [WARN] (F-Placement)** — Q27: صورة مقلوبة 180° (anterior_stemi) — هل auto_rotated_180 يعدّلها صح؟
  - الملاحظة: `auto_rotated_180 was False; top=['STEMI', 'STEMI']`
  - النبض: `88` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'STEMI', 'prob': 0.9997, 'source': None}, {'code': 'STEMI', 'prob': 0.9273, 'source': None}, {'code': 'WPW_PATTERN', 'prob': 0.3916, 'source': None}]`
- **C82 [WARN] (F-Placement)** — Q27: صورة مقلوبة 180° (hyperk_peaked) — هل auto_rotated_180 يعدّلها صح؟
  - الملاحظة: `auto_rotated_180 was False; top=['STEMI', 'STEMI']`
  - النبض: `106` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'STEMI', 'prob': 0.9996, 'source': None}, {'code': 'STEMI', 'prob': 0.9949, 'source': None}, {'code': 'FASCICULAR_BLOCK', 'prob': 0.8103, 'source': None}]`
- **C91 [FAIL] (G-Rhythm)** — Q30: RBBB (QRS=140ms) — فحص عدم الخلط مع Brugada
  - الملاحظة: `False BRUGADA_TYPE_1 triggered`
  - النبض: `85` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'BRUGADA_TYPE_1', 'prob': 0.952, 'source': None}, {'code': 'WPW_PATTERN', 'prob': 0.8577, 'source': None}, {'code': 'STEMI', 'prob': 0.2194, 'source': None}]`
- **C95 [FAIL] (G-NSR-Spec)** — Q32: اختبار Specificity على PURE_NSR (pink_grid, HR=64) — يجب 0 إنذارات قاتلة كاذبة و0 Lead Reversal
  - الملاحظة: `NSR FP! fatal=['BRUGADA_TYPE_1', 'STEMI'], rev_alert=False, top=['BRUGADA_TYPE_1', 'STEMI', 'STEMI']`
  - النبض: `75` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'BRUGADA_TYPE_1', 'prob': 0.9643, 'source': None}, {'code': 'STEMI', 'prob': 0.184, 'source': None}, {'code': 'STEMI', 'prob': 0.1262, 'source': None}]`
- **C96 [FAIL] (G-NSR-Spec)** — Q32: اختبار Specificity على PURE_NSR (bw_scan, HR=72) — يجب 0 إنذارات قاتلة كاذبة و0 Lead Reversal
  - الملاحظة: `NSR FP! fatal=['STEMI'], rev_alert=False, top=['NORMAL_SINUS_RHYTHM', 'STEMI', 'LVH']`
  - النبض: `73` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'NORMAL_SINUS_RHYTHM', 'prob': 0.8045, 'source': None}, {'code': 'STEMI', 'prob': 0.18, 'source': None}, {'code': 'LVH', 'prob': 0.1579, 'source': None}]`
- **C97 [FAIL] (G-NSR-Spec)** — Q32: اختبار Specificity على PURE_NSR (warm_photo, HR=78) — يجب 0 إنذارات قاتلة كاذبة و0 Lead Reversal
  - الملاحظة: `NSR FP! fatal=['BRUGADA_TYPE_1', 'STEMI'], rev_alert=False, top=['BRUGADA_TYPE_1', 'STEMI', 'LVH']`
  - النبض: `84` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'BRUGADA_TYPE_1', 'prob': 0.9786, 'source': None}, {'code': 'STEMI', 'prob': 0.2228, 'source': None}, {'code': 'LVH', 'prob': 0.1943, 'source': None}]`
- **C98 [FAIL] (G-NSR-Spec)** — Q32: اختبار Specificity على PURE_NSR (tilt_photo, HR=86) — يجب 0 إنذارات قاتلة كاذبة و0 Lead Reversal
  - الملاحظة: `NSR FP! fatal=['LONG_QT', 'STEMI'], rev_alert=False, top=['STEMI', 'LONG_QT', 'LVH']`
  - النبض: `91` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'STEMI', 'prob': 0.7488, 'source': None}, {'code': 'LONG_QT', 'prob': 0.6455, 'source': None}, {'code': 'LVH', 'prob': 0.5015, 'source': None}]`
- **C99 [FAIL] (G-NSR-Spec)** — Q32: اختبار Specificity على PURE_NSR (pink_grid, HR=71) — يجب 0 إنذارات قاتلة كاذبة و0 Lead Reversal
  - الملاحظة: `NSR FP! fatal=['STEMI'], rev_alert=False, top=['STEMI', 'WPW_PATTERN', 'LVH']`
  - النبض: `83` (`model_fallback`) | أعلى التشخيصات: `[{'code': 'STEMI', 'prob': 0.7166, 'source': None}, {'code': 'WPW_PATTERN', 'prob': 0.4318, 'source': None}, {'code': 'LVH', 'prob': 0.2334, 'source': None}]`
- **C100 [FAIL] (G-NSR-Spec)** — Q32: اختبار Specificity على PURE_NSR (bw_scan, HR=68) — يجب 0 إنذارات قاتلة كاذبة و0 Lead Reversal
  - الملاحظة: `NSR FP! fatal=['BRUGADA_TYPE_1', 'STEMI'], rev_alert=False, top=['BRUGADA_TYPE_1', 'STEMI', 'STEMI']`
  - النبض: `68` (`printed_header`) | أعلى التشخيصات: `[{'code': 'BRUGADA_TYPE_1', 'prob': 0.9774, 'source': None}, {'code': 'STEMI', 'prob': 0.1877, 'source': None}, {'code': 'STEMI', 'prob': 0.1037, 'source': None}]`

## جدول الـ 100 حالة بالكامل

| الحالة | المجموعة | النتيجة | الزمن | HR (المصدر) | أعلى تشخيصات | الملاحظة |
|---|---|---|---|---|---|---|
| C01 | A-Gate | FAIL | 36.09s | 81 (model_fallback) | LVH(0.918), STEMI(0.4175) | Did NOT reject single-lead! invalid=False, reason=None, top=['LVH', 'STEMI'] |
| C02 | A-Gate | FAIL | 36.27s | 90 (model_fallback) | LVH(0.7226) | Did NOT reject single-lead! invalid=False, reason=None, top=['LVH'] |
| C03 | A-Gate | FAIL | 39.31s | 114 (model_fallback) | SVT_NARROW(0.9431), HYPERKALEMIA(0.9262) | Did NOT reject single-lead! invalid=False, reason=None, top=['SVT_NARROW', 'HYPERKALEMIA'] |
| C04 | A-Gate | PASS | 4.43s | None (None) | REJECT:single_lead_not_supported | Rejected cleanly as single_lead_not_supported |
| C05 | A-Gate | PASS | 1.42s | None (None) | REJECT:blank_or_no_waveform_ink | Rejected cleanly (blank_or_no_waveform_ink) |
| C06 | A-Gate | PASS | 7.03s | None (None) | REJECT:non_ecg_no_waveform_rows | Rejected cleanly (non_ecg_no_waveform_rows) |
| C07 | A-Gate | PASS | 56.59s | 89 (model_fallback) | STEMI(0.9467) | Accepted limb_only cleanly (mode=full_12_lead) |
| C08 | A-Gate | FAIL | 31.55s | 84 (model_fallback) | NSTEMI_ISCHEMIA(0.9804), LBBB(0.8856) | Limb-only leaked precordial codes: ['LBBB'] |
| C09 | A-Gate | PASS | 31.33s | 94 (model_fallback) | STEMI(0.967) | Accepted limb_only cleanly (mode=full_12_lead) |
| C10 | A-Gate | PASS | 26.16s | 78 (model_fallback) | NORMAL_SINUS_RHYTHM(0.9821), WPW_PATTERN(0.3007) | Accepted chest_only cleanly (mode=full_12_lead) |
| C11 | A-Gate | PASS | 31.97s | 84 (model_fallback) | RBBB(0.9512), STEMI(0.1185) | Accepted chest_only cleanly (mode=full_12_lead) |
| C12 | A-Gate | PASS | 30.77s | 72 (model_fallback) | LVH(0.6886), WPW_PATTERN(0.282) | Accepted chest_only cleanly (mode=full_12_lead) |
| C13 | B-Intervals | PASS | 27.07s | 82 (model_fallback) | NORMAL_SINUS_RHYTHM(0.8045), STEMI(0.18) | HR=82 (model_fallback) vs 71, 0 false LQT |
| C14 | B-Intervals | PASS | 31.8s | 84 (model_fallback) | BRUGADA_TYPE_1(0.9925), STEMI(0.1524) | HR=84 (model_fallback) vs 75, 0 false LQT |
| C15 | B-Intervals | PASS | 32.29s | 85 (model_fallback) | STEMI(0.6276), BRUGADA_TYPE_1(0.6252) | HR=85 (model_fallback) vs 82, 0 false LQT |
| C16 | B-Intervals | FAIL | 26.36s | 71 (model_fallback) | NORMAL_SINUS_RHYTHM(0.8182), LVH(0.156) | NSR remained at low HR=71 |
| C17 | B-Intervals | PASS | 27.94s | 77 (model_fallback) | BRUGADA_TYPE_1(0.8823), STEMI(0.3471) | top=['BRUGADA_TYPE_1', 'STEMI', 'STEMI'] | HR=77 (model_fallback) |
| C18 | B-Intervals | PASS | 35.36s | 123 (model_fallback) | SVT_NARROW(0.9992), LVH(0.7334) | High HR guard OK (HR=123) |
| C19 | B-Intervals | WARN | 38.28s | 78 (model_fallback) | BRUGADA_TYPE_1(0.9438), STEMI(0.4209) | OCR read HR=78 (src=model_fallback) vs printed 74 |
| C20 | B-Intervals | WARN | 31.1s | 81 (model_fallback) | BRUGADA_TYPE_1(0.864), STEMI(0.2808) | OCR read HR=81 (src=model_fallback) vs printed 54 |
| C21 | B-Intervals | PASS | 30.54s | 108 (printed_header) | SVT_NARROW(0.9987), STEMI(0.3422) | OCR priority exact: HR=108 (printed_header) |
| C22 | B-Intervals | PASS | 29.64s | 89 (model_fallback) | BRUGADA_TYPE_1(0.9859), STEMI(0.1633) | top=['BRUGADA_TYPE_1', 'STEMI', 'STEMI'] | HR=89 (model_fallback) |
| C23 | B-Intervals | PASS | 25.18s | 80 (model_fallback) | NORMAL_SINUS_RHYTHM(0.9619), STEMI(0.869) | No false LONG_QT |
| C24 | B-Intervals | PASS | 32.26s | 88 (model_fallback) | LBBB(0.9818), WPW_PATTERN(0.8935) | No false LONG_QT |
| C25 | B-Intervals | PASS | 27.15s | 150 (model_fallback) | BRUGADA_TYPE_1(0.9467), STEMI(0.2284) | top=['BRUGADA_TYPE_1', 'STEMI', 'STEMI'] | HR=150 (model_fallback) |
| C26 | B-Intervals | PASS | 26.27s | 75 (model_fallback) | BRUGADA_TYPE_1(0.9405), STEMI(0.2324) | top=['BRUGADA_TYPE_1', 'STEMI', 'STEMI'] | HR=75 (model_fallback) |
| C27 | C-Conflicts | PASS | 30.91s | 78 (model_fallback) | POSTERIOR_STEMI(0.9787), BRUGADA_TYPE_1(0.9848) | top=['POSTERIOR_STEMI', 'BRUGADA_TYPE_1', 'WPW_PATTERN'] | HR=78 (model_fallback) |
| C28 | C-Conflicts | PASS | 31.15s | 92 (model_fallback) | POSTERIOR_STEMI(0.9746), BRUGADA_TYPE_1(0.9545) | top=['POSTERIOR_STEMI', 'BRUGADA_TYPE_1', 'STEMI'] | HR=92 (model_fallback) |
| C29 | C-Conflicts | PASS | 30.83s | 69 (model_fallback) | POSTERIOR_STEMI(0.9802), BRUGADA_TYPE_1(0.9895) | top=['POSTERIOR_STEMI', 'BRUGADA_TYPE_1', 'WPW_PATTERN'] | HR=69 (model_fallback) |
| C30 | C-Conflicts | PASS | 34.66s | 103 (model_fallback) | SVT_NARROW(0.9964), LONG_QT(0.9301) | top=['SVT_NARROW', 'LONG_QT', 'STEMI'] | HR=103 (model_fallback) |
| C31 | C-Conflicts | PASS | 33.03s | 101 (model_fallback) | SVT_NARROW(0.9992), LONG_QT(0.998) | top=['SVT_NARROW', 'LONG_QT', 'STEMI'] | HR=101 (model_fallback) |
| C32 | C-Conflicts | PASS | 32.18s | 106 (model_fallback) | SVT_NARROW(0.9992), LONG_QT(0.9836) | top=['SVT_NARROW', 'LONG_QT', 'STEMI'] | HR=106 (model_fallback) |
| C33 | C-Conflicts | PASS | 34.35s | 89 (model_fallback) | SGARBOSSA_POSITIVE(0.9827), LBBB(0.9692) | top=['SGARBOSSA_POSITIVE', 'LBBB', 'WPW_PATTERN'] | HR=89 (model_fallback) |
| C34 | C-Conflicts | PASS | 34.54s | 103 (model_fallback) | SGARBOSSA_POSITIVE(0.9797), LBBB(0.9607) | top=['SGARBOSSA_POSITIVE', 'LBBB', 'STEMI'] | HR=103 (model_fallback) |
| C35 | C-Conflicts | PASS | 34.1s | 79 (model_fallback) | SGARBOSSA_POSITIVE(0.9585), WPW_PATTERN(0.9733) | top=['SGARBOSSA_POSITIVE', 'WPW_PATTERN', 'LBBB'] | HR=79 (model_fallback) |
| C36 | C-Conflicts | PASS | 32.72s | 93 (model_fallback) | NSTEMI_ISCHEMIA(0.8), BRUGADA_TYPE_1(0.7385) | top=['NSTEMI_ISCHEMIA', 'BRUGADA_TYPE_1'] | HR=93 (model_fallback) |
| C37 | C-Conflicts | PASS | 33.96s | 104 (model_fallback) | SVT_NARROW(0.9808), HIGH_GRADE_OR_2_TO_1_AV_BLOCK(0.6175) | top=['SVT_NARROW', 'HIGH_GRADE_OR_2_TO_1_AV_BLOCK', 'STEMI'] | HR=104 (model_fallback) |
| C38 | C-Conflicts | PASS | 33.09s | 85 (model_fallback) | NSTEMI_ISCHEMIA(0.8963), LBBB(0.6621) | top=['NSTEMI_ISCHEMIA', 'LBBB', 'STEMI'] | HR=85 (model_fallback) |
| C39 | D-LookAlike | PASS | 31.68s | 89 (model_fallback) | WELLENS_SYNDROME(0.994), BRUGADA_TYPE_1(0.9952) | top=['WELLENS_SYNDROME', 'BRUGADA_TYPE_1', 'STEMI'] | HR=89 (model_fallback) |
| C40 | D-LookAlike | PASS | 30.47s | 81 (model_fallback) | WELLENS_SYNDROME(0.9949), BRUGADA_TYPE_1(0.9489) | top=['WELLENS_SYNDROME', 'BRUGADA_TYPE_1', 'STEMI'] | HR=81 (model_fallback) |
| C41 | D-LookAlike | PASS | 33.02s | 87 (model_fallback) | WELLENS_SYNDROME(0.9859), BRUGADA_TYPE_1(0.9792) | top=['WELLENS_SYNDROME', 'BRUGADA_TYPE_1', 'STEMI'] | HR=87 (model_fallback) |
| C42 | D-LookAlike | PASS | 32.85s | 83 (model_fallback) | WELLENS_SYNDROME(0.9882), STEMI(0.9733) | top=['WELLENS_SYNDROME', 'STEMI', 'BRUGADA_TYPE_1'] | HR=83 (model_fallback) |
| C43 | D-LookAlike | PASS | 35.79s | 119 (model_fallback) | POSTERIOR_STEMI(0.8478), SVT_NARROW(0.9964) | top=['POSTERIOR_STEMI', 'SVT_NARROW', 'STEMI'] | HR=119 (model_fallback) |
| C44 | D-LookAlike | PASS | 34.63s | 120 (model_fallback) | POSTERIOR_STEMI(0.8371), SVT_NARROW(0.9961) | top=['POSTERIOR_STEMI', 'SVT_NARROW', 'STEMI'] | HR=120 (model_fallback) |
| C45 | D-LookAlike | PASS | 36.2s | 113 (model_fallback) | SVT_NARROW(0.9953), STEMI(0.5101) | top=['SVT_NARROW', 'STEMI', 'LONG_QT'] | HR=113 (model_fallback) |
| C46 | D-LookAlike | PASS | 36.81s | 121 (model_fallback) | SVT_NARROW(0.9803), NSTEMI_ISCHEMIA(0.8816) | top=['SVT_NARROW', 'NSTEMI_ISCHEMIA', 'LVH'] | HR=121 (model_fallback) |
| C47 | D-LookAlike | PASS | 32.83s | 80 (model_fallback) | POSTERIOR_STEMI(0.8727), STEMI(0.7763) | top=['POSTERIOR_STEMI', 'STEMI', 'WPW_PATTERN'] | HR=80 (model_fallback) |
| C48 | D-LookAlike | PASS | 35.94s | 81 (model_fallback) | POSTERIOR_STEMI(0.9208), STEMI(0.8168) | top=['POSTERIOR_STEMI', 'STEMI', 'WPW_PATTERN'] | HR=81 (model_fallback) |
| C49 | D-LookAlike | PASS | 32.29s | 80 (model_fallback) | WPW_PATTERN(0.9941), RBBB(0.6152) | No false Brugada |
| C50 | D-LookAlike | PASS | 32.57s | 84 (model_fallback) | STEMI(0.7857), LVH(0.5782) | No false Brugada |
| C51 | D-LookAlike | PASS | 34.16s | 93 (model_fallback) | ACUTE_PERICARDITIS(0.9933), STEMI(0.9205) | top=['ACUTE_PERICARDITIS', 'STEMI', 'STEMI'] | HR=93 (model_fallback) |
| C52 | D-LookAlike | PASS | 34.15s | 95 (model_fallback) | ACUTE_PERICARDITIS(0.993), SVT_NARROW(0.9952) | top=['ACUTE_PERICARDITIS', 'SVT_NARROW', 'STEMI'] | HR=95 (model_fallback) |
| C53 | D-LookAlike | PASS | 33.81s | 79 (model_fallback) | NSTEMI_ISCHEMIA(0.9721), BRUGADA_TYPE_1(0.9461) | top=['NSTEMI_ISCHEMIA', 'BRUGADA_TYPE_1', 'STEMI'] | HR=79 (model_fallback) |
| C54 | D-LookAlike | PASS | 32.31s | 79 (model_fallback) | BRUGADA_TYPE_1(0.9232), STEMI(0.5535) | top=['BRUGADA_TYPE_1', 'STEMI', 'STEMI'] | HR=79 (model_fallback) |
| C55 | D-LookAlike | PASS | 32.94s | 119 (model_fallback) | SVT_NARROW(0.9948), NSTEMI_ISCHEMIA(0.9749) | top=['SVT_NARROW', 'NSTEMI_ISCHEMIA', 'HYPERKALEMIA_SEVERE'] | HR=119 (model_fallback) |
| C56 | D-LookAlike | PASS | 32.7s | 111 (model_fallback) | SVT_NARROW(0.993), NSTEMI_ISCHEMIA(0.9859) | top=['SVT_NARROW', 'NSTEMI_ISCHEMIA', 'HYPERKALEMIA_SEVERE'] | HR=111 (model_fallback) |
| C57 | D-LookAlike | PASS | 36.75s | 110 (model_fallback) | SVT_NARROW(0.9982), LVH(0.8101) | top=['SVT_NARROW', 'LVH', 'STEMI'] | HR=110 (model_fallback) |
| C58 | D-LookAlike | PASS | 27.65s | 87 (model_fallback) | COMPLETE_HEART_BLOCK(0.8854), WPW_PATTERN(0.5826) | top=['COMPLETE_HEART_BLOCK', 'WPW_PATTERN', 'FASCICULAR_BLOCK'] | HR=87 (model_fallback) |
| C59 | D-LookAlike | PASS | 25.69s | 86 (model_fallback) | HIGH_GRADE_OR_2_TO_1_AV_BLOCK(0.9913), BRUGADA_TYPE_1(0.7419) | top=['HIGH_GRADE_OR_2_TO_1_AV_BLOCK', 'BRUGADA_TYPE_1', 'LVH'] | HR=86 (model_fallback) |
| C60 | D-LookAlike | PASS | 26.82s | 71 (model_fallback) | NORMAL_SINUS_RHYTHM(0.9085), LVH(0.143) | top=['NORMAL_SINUS_RHYTHM', 'LVH'] | HR=71 (model_fallback) |
| C61 | E-Arrest | PASS | 24.52s | 116 (model_fallback) | VF_OR_POLYMORPHIC_VT(0.9536), STEMI(0.7358) | top=['VF_OR_POLYMORPHIC_VT', 'STEMI', 'LBBB'] | HR=116 (model_fallback) |
| C62 | E-Arrest | PASS | 25.2s | 120 (model_fallback) | VF_OR_POLYMORPHIC_VT(0.9408) | top=['VF_OR_POLYMORPHIC_VT'] | HR=120 (model_fallback) |
| C63 | E-Arrest | PASS | 27.91s | 130 (model_fallback) | HYPERKALEMIA_SEVERE(0.9902), ATRIAL_FIBRILLATION(0.9983) | top=['HYPERKALEMIA_SEVERE', 'ATRIAL_FIBRILLATION', 'RBBB'] | HR=130 (model_fallback) |
| C64 | E-Arrest | PASS | 29.45s | 91 (model_fallback) | HYPERKALEMIA_SEVERE(0.9728), LBBB(0.9666) | top=['HYPERKALEMIA_SEVERE', 'LBBB', 'VT_MONOMORPHIC'] | HR=91 (model_fallback) |
| C65 | E-Arrest | PASS | 28.34s | 92 (model_fallback) | HYPERKALEMIA_SEVERE(0.9737), LBBB(0.9574) | top=['HYPERKALEMIA_SEVERE', 'LBBB', 'VT_MONOMORPHIC'] | HR=92 (model_fallback) |
| C66 | E-Arrest | PASS | 30.87s | 83 (model_fallback) | HYPERKALEMIA_SEVERE(0.9584), LBBB(0.97) | top=['HYPERKALEMIA_SEVERE', 'LBBB', 'WPW_PATTERN'] | HR=83 (model_fallback) |
| C67 | E-Arrest | PASS | 26.12s | 97 (model_fallback) | NORMAL_SINUS_RHYTHM(0.8045), STEMI(0.18) | top=['NORMAL_SINUS_RHYTHM', 'STEMI', 'LVH'] | HR=97 (model_fallback) |
| C68 | E-Arrest | PASS | 25.48s | 100 (model_fallback) | NORMAL_SINUS_RHYTHM(0.8045), STEMI(0.18) | top=['NORMAL_SINUS_RHYTHM', 'STEMI', 'LVH'] | HR=100 (model_fallback) |
| C69 | E-Arrest | PASS | 26.12s | 77 (model_fallback) | HIGH_GRADE_OR_2_TO_1_AV_BLOCK(0.9888), PACEMAKER_RHYTHM(0.5971) | top=['HIGH_GRADE_OR_2_TO_1_AV_BLOCK', 'PACEMAKER_RHYTHM', 'BRUGADA_TYPE_1'] | HR=77 (model_fallback) |
| C70 | E-Arrest | PASS | 27.26s | 82 (model_fallback) | HIGH_GRADE_OR_2_TO_1_AV_BLOCK(0.988), PACEMAKER_RHYTHM(0.5993) | top=['HIGH_GRADE_OR_2_TO_1_AV_BLOCK', 'PACEMAKER_RHYTHM', 'WPW_PATTERN'] | HR=82 (model_fallback) |
| C71 | F-Placement | PASS | 30.79s | 77 (model_fallback) | NSTEMI_ISCHEMIA(0.6271), LVH(0.588) | top=['NSTEMI_ISCHEMIA', 'LVH', 'STEMI'] | HR=77 (model_fallback) |
| C72 | F-Placement | PASS | 32.49s | 77 (model_fallback) | NSTEMI_ISCHEMIA(0.7169), LVH(0.6195) | top=['NSTEMI_ISCHEMIA', 'LVH', 'STEMI'] | HR=77 (model_fallback) |
| C73 | F-Placement | PASS | 26.06s | 79 (model_fallback) | NORMAL_SINUS_RHYTHM(0.8045), STEMI(0.18) | No false lead reversal (prob=0.187) |
| C74 | F-Placement | PASS | 31.88s | 91 (model_fallback) | STEMI(0.6251), RBBB(0.5758) | top=['STEMI', 'RBBB', 'LBBB'] | HR=91 (model_fallback) |
| C75 | F-Placement | PASS | 32.75s | 88 (model_fallback) | STEMI(0.5261), BRUGADA_TYPE_1(0.4611) | top=['STEMI', 'BRUGADA_TYPE_1'] | HR=88 (model_fallback) |
| C76 | F-Placement | PASS | 26.64s | 91 (model_fallback) | NORMAL_SINUS_RHYTHM(0.9761), STEMI(0.5412) | top=['NORMAL_SINUS_RHYTHM', 'STEMI', 'BRUGADA_TYPE_1'] | HR=91 (model_fallback) |
| C77 | F-Placement | PASS | 32.95s | 93 (model_fallback) | ATRIAL_FLUTTER(0.9998), STEMI(0.7649) | top=['ATRIAL_FLUTTER', 'STEMI', 'FASCICULAR_BLOCK'] | HR=93 (model_fallback) |
| C78 | F-Placement | PASS | 32.29s | 92 (model_fallback) | ATRIAL_FLUTTER(0.9996), STEMI(0.8083) | top=['ATRIAL_FLUTTER', 'STEMI', 'FASCICULAR_BLOCK'] | HR=92 (model_fallback) |
| C79 | F-Placement | PASS | 25.66s | 97 (model_fallback) | STEMI(0.4732), LVH(0.4646) | top=['STEMI', 'LVH', 'WPW_PATTERN'] | HR=97 (model_fallback) |
| C80 | F-Placement | WARN | 32.14s | 88 (model_fallback) | STEMI(0.9986), STEMI(0.9916) | auto_rotated_180 was False; top=['STEMI', 'STEMI'] |
| C81 | F-Placement | WARN | 32.29s | 88 (model_fallback) | STEMI(0.9997), STEMI(0.9273) | auto_rotated_180 was False; top=['STEMI', 'STEMI'] |
| C82 | F-Placement | WARN | 33.93s | 106 (model_fallback) | STEMI(0.9996), STEMI(0.9949) | auto_rotated_180 was False; top=['STEMI', 'STEMI'] |
| C83 | F-Placement | PASS | 32.24s | 86 (model_fallback) | WELLENS_SYNDROME(0.9944), STEMI(0.9509) | top=['WELLENS_SYNDROME', 'STEMI', 'WPW_PATTERN'] | HR=86 (model_fallback) |
| C84 | F-Placement | PASS | 33.38s | 82 (model_fallback) | POSTERIOR_STEMI(0.9107), STEMI(0.966) | top=['POSTERIOR_STEMI', 'STEMI', 'WPW_PATTERN'] | HR=82 (model_fallback) |
| C85 | G-Rhythm | PASS | 35.04s | 86 (model_fallback) | ATRIAL_FIBRILLATION(0.7147), STEMI(0.5803) | top=['ATRIAL_FIBRILLATION', 'STEMI'] | HR=86 (model_fallback) |
| C86 | G-Rhythm | PASS | 33.14s | 105 (model_fallback) | HYPERKALEMIA(0.8887), ATRIAL_FIBRILLATION(0.9911) | top=['HYPERKALEMIA', 'ATRIAL_FIBRILLATION', 'FASCICULAR_BLOCK'] | HR=105 (model_fallback) |
| C87 | G-Rhythm | PASS | 32.71s | 97 (model_fallback) | HYPERKALEMIA(0.962), LONG_QT(0.9875) | top=['HYPERKALEMIA', 'LONG_QT', 'WPW_PATTERN'] | HR=97 (model_fallback) |
| C88 | G-Rhythm | PASS | 32.58s | 98 (model_fallback) | HYPERKALEMIA(0.9756), LONG_QT(0.9722) | top=['HYPERKALEMIA', 'LONG_QT', 'BRUGADA_TYPE_1'] | HR=98 (model_fallback) |
| C89 | G-Rhythm | PASS | 32.08s | 72 (model_fallback) | BRUGADA_TYPE_1(0.9916), FIRST_DEGREE_AV_BLOCK(0.9713) | top=['BRUGADA_TYPE_1', 'FIRST_DEGREE_AV_BLOCK', 'LVH'] | HR=72 (model_fallback) |
| C90 | G-Rhythm | PASS | 30.72s | 83 (model_fallback) | LBBB(0.986), WPW_PATTERN(0.9507) | top=['LBBB', 'WPW_PATTERN', 'HIGH_GRADE_OR_2_TO_1_AV_BLOCK'] | HR=83 (model_fallback) |
| C91 | G-Rhythm | FAIL | 30.66s | 85 (model_fallback) | BRUGADA_TYPE_1(0.952), WPW_PATTERN(0.8577) | False BRUGADA_TYPE_1 triggered |
| C92 | G-Rhythm | PASS | 27.8s | 81 (model_fallback) | LVH(0.9979), BRUGADA_TYPE_1(0.9602) | top=['LVH', 'BRUGADA_TYPE_1', 'NSTEMI_ISCHEMIA'] | HR=81 (model_fallback) |
| C93 | G-Rhythm | PASS | 30.92s | 102 (model_fallback) | STEMI(0.9842), SVT_NARROW(0.767) | top=['STEMI', 'SVT_NARROW', 'WPW_PATTERN'] | HR=102 (model_fallback) |
| C94 | G-Rhythm | PASS | 25.94s | 81 (model_fallback) | WPW_PATTERN(0.9999) | top=['WPW_PATTERN'] | HR=81 (model_fallback) |
| C95 | G-NSR-Spec | FAIL | 32.64s | 75 (model_fallback) | BRUGADA_TYPE_1(0.9643), STEMI(0.184) | NSR FP! fatal=['BRUGADA_TYPE_1', 'STEMI'], rev_alert=False, top=['BRUGADA_TYPE_1', 'STEMI', 'STEMI'] |
| C96 | G-NSR-Spec | FAIL | 28.68s | 73 (model_fallback) | NORMAL_SINUS_RHYTHM(0.8045), STEMI(0.18) | NSR FP! fatal=['STEMI'], rev_alert=False, top=['NORMAL_SINUS_RHYTHM', 'STEMI', 'LVH'] |
| C97 | G-NSR-Spec | FAIL | 29.1s | 84 (model_fallback) | BRUGADA_TYPE_1(0.9786), STEMI(0.2228) | NSR FP! fatal=['BRUGADA_TYPE_1', 'STEMI'], rev_alert=False, top=['BRUGADA_TYPE_1', 'STEMI', 'LVH'] |
| C98 | G-NSR-Spec | FAIL | 30.98s | 91 (model_fallback) | STEMI(0.7488), LONG_QT(0.6455) | NSR FP! fatal=['LONG_QT', 'STEMI'], rev_alert=False, top=['STEMI', 'LONG_QT', 'LVH'] |
| C99 | G-NSR-Spec | FAIL | 30.61s | 83 (model_fallback) | STEMI(0.7166), WPW_PATTERN(0.4318) | NSR FP! fatal=['STEMI'], rev_alert=False, top=['STEMI', 'WPW_PATTERN', 'LVH'] |
| C100 | G-NSR-Spec | FAIL | 30.24s | 68 (printed_header) | BRUGADA_TYPE_1(0.9774), STEMI(0.1877) | NSR FP! fatal=['BRUGADA_TYPE_1', 'STEMI'], rev_alert=False, top=['BRUGADA_TYPE_1', 'STEMI', 'STEMI'] |
