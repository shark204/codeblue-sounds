/**
 * Bilingual Textbook ECG Explanation & Clinical Synthesis Engine
 * Standard clinical electrocardiography reference explanations.
 *
 * Explains EVERY signal extracted from the ECG image (intervals + axis + visual/rule findings),
 * then synthesizes how those findings link to the diagnosis — using natural medical Arabic
 * (non-literal) and a simpler student-friendly style when in Single-Lead Educational Mode.
 */

export interface EcgEducationalPearl {
  code: string;
  title_ar: string;
  title_en: string;
  explanation_ar: string;
  explanation_en: string;
  simple_ar: string;
  simple_en: string;
  key_criteria_ar: string[];
  key_criteria_en: string[];
}

export interface ExtractedMeasurementsInput {
  hr_bpm?: number | null;
  pr_ms?: number | null;
  qrs_ms?: number | null;
  qt_ms?: number | null;
  qtc_ms?: number | null;
  qtc_critical?: boolean;
  axis_deg?: number | null;
}

export interface IntervalNote {
  label: string;
  value: string;
  note_ar: string;
  note_en: string;
}

const PEARLS: Record<string, EcgEducationalPearl> = {
  NORMAL_SINUS_RHYTHM: {
    code: "NORMAL_SINUS_RHYTHM",
    title_ar: "نظم جيبي طبيعي (Normal Sinus Rhythm)",
    title_en: "Normal Sinus Rhythm",
    explanation_ar: "الإشارة الكهربائية تنطلق بانتظام من العقدة الجيبية (SA Node) بمعدل طبيعي (60–100/دقيقة)، وتنتقل بسلاسة عبر العقدة الأذينية البطينية والبطينين دون تأخر أو خلل في إعادة الاستقطاب.",
    explanation_en: "Regular sinus impulse origination (60–100 bpm) with smooth AV nodal and intraventricular conduction and normal repolarization.",
    simple_ar: "نظم قلب طبيعي ومنتظم؛ كل ضربة تبدأ بموجة P واضحة يتبعها مركب QRS ضيق بمسافات متساوية.",
    simple_en: "Regular normal heartbeat: every narrow QRS is preceded by a normal upright P wave at equal intervals.",
    key_criteria_ar: [
      "معدل النبض 60–100 ضربة/دقيقة، ومسافات R-R منتظمة",
      "فترة PR طبيعية (120–200 ms) وعرض QRS ضيق (< 120 ms)",
      "تدرّج طبيعي لموجة R من V1 إلى V6 بدون تغيّرات إقفارية في ST-T",
    ],
    key_criteria_en: [
      "Rate 60–100 bpm with regular R-R intervals",
      "Normal PR (120–200 ms) and narrow QRS (< 120 ms)",
      "Normal precordial R-wave progression (V1→V6) with isoelectric ST segments",
    ],
  },

  STEMI: {
    code: "STEMI",
    title_ar: "احتشاء حاد في عضلة القلب بارتفاع ST (Acute STEMI)",
    title_en: "Acute ST-Elevation Myocardial Infarction (STEMI)",
    explanation_ar: "ارتفاع قطعة ST في اتجاهين متجاورين أو أكثر يعكس إصابة عابرة لجدار العضلة (Transmural Injury) بسبب انسداد شريان تاجي، وغالباً يصحبه انخفاض مقابل (Reciprocal ST Depression) في الاتجاهات المقابلة.",
    explanation_en: "Territorial ST-segment elevation in ≥2 contiguous leads reflecting acute transmural myocardial injury, typically paired with reciprocal ST depression.",
    simple_ar: "ارتفاع واضح في قطعة ST فوق الخط الأساسي بعد مركب QRS — علامة إقفار حاد تحتاج تقييم تخطيط 12-Lead كامل لتحديد الجدار المصاب.",
    simple_en: "Clear ST-segment elevation above baseline after the QRS — requires a full 12-lead ECG to confirm contiguous wall territory.",
    key_criteria_ar: [
      "الجدار الأمامي/الحاجزي (LAD): V1–V4 | الجانبي (LCx): I, aVL, V5–V6",
      "الجدار السفلي (RCA): II, III, aVF مع انخفاض ST مقابل في I وaVL",
      "الجدار الخلفي: انخفاض ST معزول في V1–V3 مع R طويلة ← يُؤكَّد بـ V7–V9",
    ],
    key_criteria_en: [
      "Anterior/Septal (LAD): V1–V4 | Lateral (LCx): I, aVL, V5–V6",
      "Inferior (RCA): II, III, aVF with reciprocal STD in I & aVL",
      "Posterior: isolated STD in V1–V3 with tall R → confirm on V7–V9",
    ],
  },

  NSTEMI_ISCHEMIA: {
    code: "NSTEMI_ISCHEMIA",
    title_ar: "نقص تروية قلبي / متلازمة Wellens و De Winter",
    title_en: "Myocardial Ischemia / NSTEMI, Wellens & De Winter",
    explanation_ar: "انخفاض أفقي أو هابط في قطعة ST (نقص تروية تحت الشغاف) أو انعكاس عميق متماثل/ثنائي الطور لموجة T في V2–V3 (نمط Wellens) يشير لتضيّق حرج في الشريان التاجي.",
    explanation_en: "Horizontal/downsloping ST depression (subendocardial ischemia) or deep symmetric/biphasic precordial T-wave inversions (Wellens) pointing to critical coronary stenosis.",
    simple_ar: "انخفاض قطعة ST تحت الخط الأساسي أو انقلاب واضح لموجة T — يدل على Ischemia أو تغيّر في إعادة الاستقطاب.",
    simple_en: "ST-segment depression below baseline or deep T-wave inversion suggesting myocardial ischemia or repolarization strain.",
    key_criteria_ar: [
      "نقص تروية تحت الشغاف: انخفاض ST أفقي/هابط ≥ 0.5 mm في اتجاهين متجاورين",
      "نمط Wellens: موجة T ثنائية الطور أو مقلوبة بعمق في V2–V3 (تضيّق LAD داني)",
      "ارتفاع ST في aVR مع انخفاض ST منتشر (≥ 6 اتجاهات) = اشتباه Left Main / MVD",
    ],
    key_criteria_en: [
      "Subendocardial ischemia: horizontal/downsloping STD ≥ 0.5 mm in ≥2 contiguous leads",
      "Wellens: biphasic or deeply inverted T waves in V2–V3 (proximal LAD)",
      "aVR STE with diffuse STD (≥6 leads) raises concern for Left Main / multivessel disease",
    ],
  },

  OLD_MI_WIDE: {
    code: "OLD_MI_WIDE",
    title_ar: "احتشاء قديم في عضلة القلب (Old Q-Wave MI / Prior MI)",
    title_en: "Old Q-Wave Myocardial Infarction (Prior MI)",
    explanation_ar: "موجات Q مرضية عميقة أو عريضة (≥ 40 ms أو ≥ 25% من ارتفاع R) في اتجاهين متجاورين بدون ارتفاع حاد في قطعة ST تعكس ندبة احتشاء سابق (Prior/Healed MI)، وليست بالضرورة انسداداً حاداً (Acute STEMI) إلا إذا وُجدت أعراض حادة أو تغيّر جديد مقارنةً بتخطيط سابق.",
    explanation_en: "Pathological Q waves (≥ 40 ms wide or ≥ 25% of R-wave amplitude) in ≥2 contiguous leads without acute ST-segment elevation, indicating a prior/healed myocardial infarction scar rather than acute STEMI unless paired with acute ischemic symptoms or dynamic ST-T changes.",
    simple_ar: "موجات Q عميقة وعريضة بدون ارتفاع حاد في قطعة ST — علامة جلطة قلبية قديمة وليست STEMI حادة، وتُقارن دائماً بتخطيط ECG سابق.",
    simple_en: "Deep, wide Q waves without acute ST elevation — reflects a prior healed heart attack rather than acute STEMI; always compare with a prior ECG.",
    key_criteria_ar: [
      "موجة Q مرضية: عرض ≥ 40 ms (مربع صغير) أو عمق ≥ 25% من موجة R في اتجاهين متجاورين",
      "غياب ارتفاع ST الحاد يفرّقها عن الـ Acute STEMI (ما لم يوجد تمدد جداري LV Aneurysm)",
      "المقارنة بتخطيط سابق وتقييم التروبونين والأعراض يحددان إن كان التغيّر قديماً أم حديثاً",
    ],
    key_criteria_en: [
      "Pathological Q wave: duration ≥ 40 ms (1 small box) or depth ≥ 25% of R wave in ≥2 contiguous leads",
      "Absence of acute ST elevation distinguishes prior MI from acute STEMI (unless persistent LV aneurysm)",
      "Prior ECG comparison, symptoms, and serial troponins confirm chronicity vs acute re-infarction",
    ],
  },

  ATRIAL_FIBRILLATION: {
    code: "ATRIAL_FIBRILLATION",
    title_ar: "Atrial Fibrillation (AF)",
    title_en: "Atrial Fibrillation (AFib)",
    explanation_ar: "نشاط كهربائي أذيني فوضوي يلغي الانقباض الأذيني المنتظم فتغيب موجات P وتظهر تموّجات عشوائية (f-waves) مع استجابة بطينية غير منتظمة إطلاقاً (Irregularly Irregular).",
    explanation_en: "Chaotic atrial electrical activity eliminating discrete P waves in favor of fibrillatory (f) waves with an irregularly irregular ventricular response.",
    simple_ar: "المسافات بين ضربات القلب (R-R) غير متساوية تماماً، ولا توجد موجة P واضحة قبل الضربات بل خط أساسي مهتز.",
    simple_en: "Completely irregular spacing between heartbeats with no clear P waves and a wavy baseline.",
    key_criteria_ar: [
      "مسافات R-R غير منتظمة بشكل عشوائي تماماً",
      "غياب تام لموجات P واستبدالها بخط أساسي مرتجف (تظهر بوضوح في V1)",
      "مع معدل بطيني > 100/دقيقة يُصنَّف كـ AF with RVR",
    ],
    key_criteria_en: [
      "Irregularly irregular R-R intervals",
      "No discrete P waves; chaotic fibrillatory baseline (best seen in V1)",
      "Ventricular rate > 100 bpm = AF with Rapid Ventricular Response (RVR)",
    ],
  },

  ATRIAL_FLUTTER: {
    code: "ATRIAL_FLUTTER",
    title_ar: "Atrial Flutter (AFL)",
    title_en: "Atrial Flutter (Sawtooth Pattern)",
    explanation_ar: "دائرة إعادة دخول كبيرة في الأذين الأيمن تولّد موجات منتظمة تشبه أسنان المنشار (Sawtooth F-waves) بمعدل ~300/دقيقة وتوصيل بطيني بنسبة 2:1 أو 3:1 أو متغير.",
    explanation_en: "Macro-reentrant atrial circuit generating regular sawtooth F-waves (~300 bpm) conducted with fixed (2:1, 3:1) or variable AV block.",
    simple_ar: "الخط الأساسي بين الضربات يشبه «أسنان المنشار» المتكررة بانتظام، وعندما يكون النبض قريباً من 150 غالباً التوصيل 2:1.",
    simple_en: "Regular 'sawtooth' baseline waves between beats; a steady rate near 150 bpm strongly suggests 2:1 flutter.",
    key_criteria_ar: [
      "موجات أسنان المنشار (Sawtooth) دون خط أفقي مستوٍ في II وIII وaVF",
      "المعدل الأذيني ~300/دقيقة؛ والتوصيل 2:1 يعطي نبضاً منتظماً ~150/دقيقة",
    ],
    key_criteria_en: [
      "Continuous sawtooth F-waves in II, III, aVF without flat isoelectric baseline",
      "Atrial rate ~300 bpm; 2:1 block yields a regular ventricular rate near ~150 bpm",
    ],
  },

  SVT_NARROW: {
    code: "SVT_NARROW",
    title_ar: "تسرّع فوق بطيني (SVT — AVNRT / AVRT)",
    title_en: "Supraventricular Tachycardia (SVT)",
    explanation_ar: "تسرع قلبي منتظم وسريع بمركب QRS ضيق (< 120 ms) ينشأ فوق البطينين عبر دائرة إعادة دخول (AVNRT/AVRT) أو بؤرة أذينية نشطة.",
    explanation_en: "Rapid, regular narrow-complex tachycardia (QRS < 120 ms) originating above the ventricles via reentry (AVNRT/AVRT) or focal atrial automaticity.",
    simple_ar: "نبض سريع جداً ومنتظم بضربات رفيعة (QRS ضيق)، وموجات P غالباً مخفية أو غير واضحة بسبب السرعة.",
    simple_en: "Very fast, strictly regular rhythm with narrow QRS spikes and hidden P waves.",
    key_criteria_ar: [
      "معدل سريع ومنتظم (غالباً 150–250/دقيقة) مع QRS ضيق (< 120 ms)",
      "اختفاء موجة P داخل QRS أو ظهور موجة P راجعة (pseudo-r' في V1)",
    ],
    key_criteria_en: [
      "Fast, regular rate (typically 150–250 bpm) with narrow QRS (< 120 ms)",
      "P waves buried in QRS or retrograde pseudo-r' in V1",
    ],
  },

  SINUS_TACHYCARDIA: {
    code: "SINUS_TACHYCARDIA",
    title_ar: "تسرّع جيبي (Sinus Tachycardia)",
    title_en: "Sinus Tachycardia",
    explanation_ar: "تسارع منتظم في إطلاق العقدة الجيبية فوق 100 ضربة/دقيقة مع بقاء موجة P طبيعية تسبق كل مركب QRS، وغالباً يكون استجابة فسيولوجية أو ثانوية (حمى، ألم، نقص سوائل، فقر دم، انصمام رئوي).",
    explanation_en: "Regular SA-node acceleration > 100 bpm with preserved 1:1 upright sinus P waves, typically secondary to physiologic or systemic stress.",
    simple_ar: "نظم جيبي طبيعي الشكل لكنه سريع (> 100 ضربة/دقيقة) — كل ضربة تسبقها موجة P واضحة.",
    simple_en: "Normal sinus rhythm running faster than 100 bpm, with a clear P wave before every narrow QRS.",
    key_criteria_ar: [
      "معدل النبض > 100/دقيقة ومنتظم مع QRS ضيق",
      "وجود موجة P جيبية واضحة قبل كل QRS بنسبة 1:1",
    ],
    key_criteria_en: [
      "Regular rate > 100 bpm with narrow QRS",
      "Visible upright sinus P wave preceding every QRS (1:1)",
    ],
  },

  VT_MONOMORPHIC: {
    code: "VT_MONOMORPHIC",
    title_ar: "تسرّع بطيني أحادي الشكل (Monomorphic VT)",
    title_en: "Monomorphic Ventricular Tachycardia (VT)",
    explanation_ar: "تسرع قلبي منتظم بمركبات QRS عريضة (≥ 120 ms) ومتشابهة الشكل ينشأ من بؤرة بطينية، ويتأكد بوجود انفصال أذيني بطيني (AV Dissociation) أو ضربات التقاط/دمج (Capture/Fusion).",
    explanation_en: "Regular wide-complex tachycardia (QRS ≥ 120 ms) of uniform ventricular morphology, confirmed by AV dissociation, capture/fusion beats, or precordial concordance.",
    simple_ar: "ضربات سريعة جداً ومنتظمة لكنها عريضة وسميكة ومتشابهة الشكل (Wide QRS) — علامة تسرّع بطيني خطير.",
    simple_en: "Very fast, regular, broad identical-looking QRS waves — classic hallmark of ventricular tachycardia.",
    key_criteria_ar: [
      "مركبات QRS عريضة (> 120–140 ms) ومنتظمة الشكل",
      "علامات مؤكدة: AV Dissociation أو Capture/Fusion beats أو التوافق الصدري",
    ],
    key_criteria_en: [
      "Broad uniform QRS complexes (> 120–140 ms)",
      "Diagnostic hallmarks: AV dissociation, capture/fusion beats, precordial concordance",
    ],
  },

  VF_OR_POLYMORPHIC_VT: {
    code: "VF_OR_POLYMORPHIC_VT",
    title_ar: "رجفان بطيني / تورساد دي بوانت (VF / Torsades de Pointes)",
    title_en: "Ventricular Fibrillation / Torsades de Pointes",
    explanation_ar: "اضطراب بطيني فوضوي قاتل بدون مركبات QRS منتظمة (VF)، أو تسرع بطيني متعدد الأشكال يلتف محوره حول الخط الأساسي (Torsades) على خلفية Prolonged QTc (Long QT).",
    explanation_en: "Chaotic lethal ventricular activity without organized QRS (VF) or twisting-axis polymorphic VT (Torsades) associated with prolonged QT.",
    simple_ar: "موجات فوضوية غير منتظمة تماماً بدون ضربات واضحة (رجفان بطيني) أو موجات تتسع وتضيق بالتبادل حول الخط الأساسي (تورساد).",
    simple_en: "Completely chaotic undulating waves without clear beats (VF) or twisting spindle-shaped waves (Torsades).",
    key_criteria_ar: [
      "Torsades de Pointes: تغير مغزلي في سعة ومحور الموجات مع Prolonged QTc (Long QT)",
      "Fine / Coarse VF: تموّجات بطينية فوضوية بدون مركبات QRS",
    ],
    key_criteria_en: [
      "Torsades de Pointes: twisting spindle-shaped QRS amplitude on prolonged QT",
      "Fine/Coarse VF: disorganized ventricular undulations with no QRS",
    ],
  },

  BRADYCARDIA: {
    code: "BRADYCARDIA",
    title_ar: "بطء القلب الجيبي / النظم الوصلي (Sinus Bradycardia / Junctional)",
    title_en: "Sinus Bradycardia / Junctional Escape Rhythm",
    explanation_ar: "تباطؤ النبض تحت 60 ضربة/دقيقة؛ يكون جيبياً عند وجود موجة P طبيعية وPR طبيعي، أو نظماً وصلياً (Junctional) بمعدل 40–60/دقيقة عند غياب موجة P أو انقلابها مع QRS ضيق.",
    explanation_en: "Ventricular rate < 60 bpm; sinus when preceded by upright P waves with normal PR, or junctional escape (40–60 bpm) when P waves are absent or inverted.",
    simple_ar: "نبض قلب بطيء ومنتظم (< 60/دقيقة، أي أكثر من 5 مربعات كبيرة بين الضربات).",
    simple_en: "Slow, regular heartbeat (< 60 bpm, more than 5 large boxes between R waves).",
    key_criteria_ar: [
      "بطء جيبي: نظم منتظم، معدل النبض أقل من 60/دقيقة، موجة P جيبية وفترة PR طبيعية",
      "نظم وصلي: معدل 40–60/دقيقة مع مركب QRS ضيق وغياب موجة P أو انقلابها",
    ],
    key_criteria_en: [
      "Sinus Bradycardia: regular HR < 60 bpm with normal P and PR (120–200 ms)",
      "Junctional Rhythm: regular narrow QRS (40–60 bpm) with absent or inverted P",
    ],
  },

  FIRST_DEGREE_AV_BLOCK: {
    code: "FIRST_DEGREE_AV_BLOCK",
    title_ar: "إحصار أذيني بطيني من الدرجة الأولى (1st-Degree AV Block)",
    title_en: "First-Degree AV Block",
    explanation_ar: "تأخر ثابت في التوصيل عبر العقدة الأذينية البطينية (PR > 200 ms) مع استمرار وصول كل ضربة أذينية إلى البطين دون أي ضربات ساقطة.",
    explanation_en: "Fixed AV nodal conduction delay (PR > 200 ms) with preserved 1:1 conduction and no dropped beats.",
    simple_ar: "المسافة بين موجة P وبداية مركب QRS أطول من مربع كبير واحد (> 200 ms) وثابتة، وكل موجة P يتبعها QRS.",
    simple_en: "The gap from P wave to QRS (PR interval) is wider than 1 large box (> 200 ms) and constant, with no dropped beats.",
    key_criteria_ar: [
      "فترة PR أطول من 200 ms (> 5 مربعات صغيرة) وثابتة",
      "نسبة توصيل 1:1 (لا توجد ضربات ساقطة)",
    ],
    key_criteria_en: [
      "Constant PR interval > 200 ms (> 5 small squares)",
      "Preserved 1:1 P-to-QRS conduction (no dropped beats)",
    ],
  },

  HIGH_GRADE_OR_2_TO_1_AV_BLOCK: {
    code: "HIGH_GRADE_OR_2_TO_1_AV_BLOCK",
    title_ar: "Atrioventricular Block (AV Block) — الدرجة الثانية والثالثة (Mobitz I/II & Complete HB)",
    title_en: "2nd-Degree (Mobitz I/II, 2:1) & 3rd-Degree Complete AV Block",
    explanation_ar: "فشل متقطع في وصول بعض الإشارات الأذينية للبطين (Mobitz I بتطاول تدريجي في PR، أو Mobitz II بـ PR ثابت)، أو انقطاع توصيل كامل (الدرجة الثالثة) مع انفصال تام بين الأذين والبطين.",
    explanation_en: "Intermittent AV conduction block (Mobitz I progressive PR prolongation; Mobitz II fixed PR) or complete AV dissociation (3rd-degree) with an independent escape rhythm.",
    simple_ar: "بعض موجات P لا يتبعها مركب QRS (ضربة ساقطة — الدرجة الثانية)، أو يعمل الأذين والبطين كلٌّ على حدة دون أي ارتباط بينهما (الدرجة الثالثة).",
    simple_en: "Some P waves are not followed by a QRS (dropped beat = 2nd-degree), or P waves and QRS march completely independently (3rd-degree).",
    key_criteria_ar: [
      "Mobitz I (Wenckebach): تطاول تدريجي في PR ثم سقوط ضربة",
      "Mobitz II: مسافة PR ثابتة تماماً ثم سقوط مفاجئ لمركب QRS",
      "3rd-Degree Complete HB: انفصال أذيني بطيني تام (AV Dissociation)",
    ],
    key_criteria_en: [
      "Mobitz I (Wenckebach): progressive PR lengthening until a dropped QRS",
      "Mobitz II: fixed PR interval with sudden dropped QRS",
      "3rd-Degree Complete HB: complete AV dissociation with independent escape rhythm",
    ],
  },

  FASCICULAR_BLOCK: {
    code: "FASCICULAR_BLOCK",
    title_ar: "إحصار حُزيمي أيسر (LAFB / LPFB)",
    title_en: "Left Anterior / Posterior Fascicular Block (LAFB / LPFB)",
    explanation_ar: "تأخر التوصيل في الحزمة الأمامية اليسرى (LAFB: انحراف محور أيسر شديد −45° إلى −90° مع qR في I/aVL وrS في II/III/aVF) أو الخلفية اليسرى (LPFB: انحراف محور أيمن >+90° بعد استبعاد تضخم البطين الأيمن والجلطة الرئوية).",
    explanation_en: "Conduction delay in the left anterior fascicle (LAFB: marked left axis deviation −45° to −90°, qR in I/aVL, rS in II/III/aVF) or left posterior fascicle (LPFB: right axis deviation >+90° after excluding RVH/PE).",
    simple_ar: "تأخر في أحد فروع الحزمة اليسرى يؤدي لانحراف واضح في المحور الكهربائي بدون اتساع كبير في QRS.",
    simple_en: "Delay in one left-bundle fascicle causing marked axis deviation without marked QRS widening.",
    key_criteria_ar: [
      "LAFB: محور −45° إلى −90°، qR في I وaVL، rS في II وIII وaVF",
      "LPFB: محور >+90° بعد استبعاد RVH والجلطة الرئوية",
      "مع RBBB يشكّل إحصاراً ثنائي الحزم (Bifascicular Block)",
    ],
    key_criteria_en: [
      "LAFB: axis −45° to −90°, qR in I & aVL, rS in II/III/aVF",
      "LPFB: axis >+90° after ruling out RVH/PE",
      "Combined with RBBB forms Bifascicular Block",
    ],
  },

  RBBB: {
    code: "RBBB",
    title_ar: "إحصار الغصن الأيمن وإحصار الحزم (RBBB / LAFB)",
    title_en: "Right Bundle Branch Block (RBBB) & Fascicular Block",
    explanation_ar: "تأخر تنبيه البطين الأيمن يؤدي لاتساع الجزء النهائي من QRS (≥ 120 ms) مع شكل rSR' في V1 وموجة S عريضة مجرورة في I وV6.",
    explanation_en: "Delayed right ventricular depolarization widening the terminal QRS (≥ 120 ms), producing rSR' in V1 and broad slurred S waves in I and V6.",
    simple_ar: "مركب QRS عريض يظهر بشكل حرف M في V1 (أو rSR') وموجة S عريضة في V6.",
    simple_en: "Widened QRS showing an rSR' ('M') pattern in V1 and a broad slurred S wave in V6.",
    key_criteria_ar: [
      "QRS ≥ 120 ms (و 100–119 ms في Incomplete RBBB)",
      "V1: شكل rSR' مع انقلاب T ثانوي | I و V6: موجة S عريضة مجرورة",
      "اجتماع RBBB مع انحراف المحور لليسار (LAFB) = Bifascicular Block",
    ],
    key_criteria_en: [
      "QRS ≥ 120 ms (100–119 ms = incomplete RBBB)",
      "V1: rSR' with secondary T inversion | Leads I & V6: broad slurred S wave",
      "RBBB + Left Axis Deviation (LAFB) = Bifascicular Block",
    ],
  },

  LBBB: {
    code: "LBBB",
    title_ar: "إحصار الغصن الأيسر (Complete LBBB)",
    title_en: "Left Bundle Branch Block (LBBB)",
    explanation_ar: "اتساع مركب QRS ≥ 120 ms من بدايته نتيجة انعكاس تنبيه الحاجز البطيني، فتغيب موجة q وتظهر R عريضة مشقوقة في I وV5–V6 وQS عميقة في V1، مع تغيرات ST-T ثانوية معاكسة لاتجاه QRS.",
    explanation_en: "QRS ≥ 120 ms from onset due to reversed septal depolarization: broad notched R without q waves in I, aVL, V5–V6, deep QS in V1, and discordant ST-T segments.",
    simple_ar: "مركب QRS عريض جداً بـ S عميقة في V1 و R عريضة مشقوقة في V6؛ وتغيّرات ST-T فيه غالباً ثانوية معاكسة لاتجاه QRS.",
    simple_en: "Broad QRS with deep QS in V1 and wide notched R in V6; ST-T changes are usually discordant (opposite to QRS).",
    key_criteria_ar: [
      "QRS ≥ 120 ms | V1–V3: مركب QS أو rS عميق | I, aVL, V5–V6: موجة R عريضة بدون q",
      "معايير Sgarbossa للاحتشاء داخل LBBB (≥ 3 نقاط): Concordant STE ≥ 1 mm (5 نقاط)، Concordant STD في V1–V3 ≥ 1 mm (3 نقاط)، Discordant STE ≥ 5 mm (نقطتان)",
    ],
    key_criteria_en: [
      "QRS ≥ 120 ms | V1–V3: deep QS/rS | I, aVL, V5–V6: broad notched R, absent q waves",
      "Sgarbossa MI criteria (≥3 pts): concordant STE ≥1 mm (5), concordant STD V1–V3 ≥1 mm (3), discordant STE ≥5 mm (2)",
    ],
  },

  LVH: {
    code: "LVH",
    title_ar: "تضخم البطين الأيسر / الأيمن (LVH with Strain / RVH)",
    title_en: "Ventricular Hypertrophy (LVH / RVH)",
    explanation_ar: "زيادة الكتلة العضلية للبطين الأيسر ترفع فولتية QRS بوضوح في الاتجاهات الصدرية والجانبية، وغالباً يصاحبها نمط إجهاد (LV Strain) بانخفاض ST هابط وانقلاب T غير متماثل.",
    explanation_en: "Increased left ventricular mass produces high precordial/limb QRS voltage, often accompanied by lateral ST-T strain (asymmetric downsloping STD + T inversion).",
    simple_ar: "موجات QRS طويلة جداً (فولتية عالية)، وقد يصحبها انخفاض خفيف في ST وانقلاب T نتيجة إجهاد العضلة.",
    simple_en: "Very tall QRS complexes (high voltage), often accompanied by asymmetric ST depression and T-wave inversion.",
    key_criteria_ar: [
      "معيار Sokolow-Lyon: S(V1) + R(V5 أو V6) ≥ 35 mm، أو R(aVL) ≥ 11 mm",
      "نمط إجهاد البطين الأيسر (LV Strain): انخفاض ST وانقلاب T غير متماثل في I, aVL, V5–V6",
      "تضخم البطين الأيمن (RVH): موجة R طويلة مسيطرة في V1 مع انحراف المحور لليمين",
    ],
    key_criteria_en: [
      "Sokolow-Lyon: S(V1) + R(V5 or V6) ≥ 35 mm, or R(aVL) ≥ 11 mm",
      "LV Strain: asymmetric ST depression + T inversion in I, aVL, V5–V6",
      "RVH: dominant R in V1 (R/S > 1) with right axis deviation",
    ],
  },

  WPW_PATTERN: {
    code: "WPW_PATTERN",
    title_ar: "متلازمة وولف-باركنسون-وايت (WPW Pre-excitation)",
    title_en: "Wolff-Parkinson-White (WPW) Pattern",
    explanation_ar: "توصيل مبكر للبطين عبر مسار إضافي (Accessory Pathway) يقصّر فترة PR (< 120 ms) ويصنع موجة دلتا مائلة في بداية QRS مع اتساع نسبي في المركب.",
    explanation_en: "Premature ventricular activation via an accessory pathway causing short PR (< 120 ms), slurred delta wave, and widened QRS.",
    simple_ar: "فترة PR قصيرة جداً مع صعود مائل في بداية مركب QRS يُعرف بموجة دلتا (Delta wave).",
    simple_en: "Very short PR interval with a slurred initial upstroke (delta wave) at the start of the QRS.",
    key_criteria_ar: [
      "فترة PR قصيرة < 120 ms وموجة دلتا مائلة تزيد عرض QRS (> 110–120 ms)",
      "عند اجتماعها مع رجفان أذيني سريع تظهر كـ Pre-excited AF",
    ],
    key_criteria_en: [
      "Short PR (< 120 ms) + slurred delta wave widening QRS (> 110–120 ms)",
      "Combined with rapid AF = Pre-excited AF",
    ],
  },

  SHORT_QT: {
    code: "SHORT_QT",
    title_ar: "قِصَر فترة QT (Short QT / QTc)",
    title_en: "Short QT / QTc Interval",
    explanation_ar: "قِصَر فترة إعادة استقطاب البطينين (QTc ≤ 340 ms) قد يرتبط بارتفاع الكالسيوم أو تأثير الديجوكسين أو متلازمة قِصَر QT الخلقية.",
    explanation_en: "Shortened ventricular repolarization (QTc ≤ 340 ms) associated with hypercalcemia, digoxin effect, hyperkalemia, or congenital Short QT Syndrome.",
    simple_ar: "المسافة من بداية QRS إلى نهاية موجة T قصيرة بشكل ملحوظ عن الطبيعي.",
    simple_en: "The span from QRS onset to the end of the T wave is unusually short.",
    key_criteria_ar: [
      "QTc ≤ 340 ms مع تحقق يدوي من نهاية موجة T في II وV5",
      "افحص الكالسيوم والديجوكسين والتاريخ العائلي للإغماء أو الموت المفاجئ",
    ],
    key_criteria_en: [
      "QTc ≤ 340 ms — verify T-wave end manually in leads II and V5",
      "Check serum Ca2+, digoxin level, and history of syncope or family SCD",
    ],
  },

  LONG_QT: {
    code: "LONG_QT",
    title_ar: "تطاول فترة QT (Prolonged QT / QTc)",
    title_en: "Prolonged QT / QTc Interval",
    explanation_ar: "تأخر إعادة استقطاب عضلة البطينين (QTc > 450 ms للرجال أو > 460 ms للنساء، وحرج ≥ 500 ms) مما يرفع قابلية حدوث Torsades de Pointes.",
    explanation_en: "Delayed ventricular repolarization (QTc > 450 ms men, > 460 ms women; critical ≥ 500 ms) predisposing to Torsades de Pointes.",
    simple_ar: "المسافة من بداية QRS إلى نهاية موجة T طويلة وتكاد تتجاوز منتصف المسافة بين ضربتين متتاليتين.",
    simple_en: "The span from QRS onset to the end of the T wave is prolonged (> half the R-R interval).",
    key_criteria_ar: [
      "فترة QT تتجاوز نصف المسافة بين R-R عند المعدلات الطبيعية",
      "QTc ≥ 500 ms يمثل عتبة خطورة عالية لعدم انتظام النظم البطيني",
    ],
    key_criteria_en: [
      "QT interval > half the preceding R-R interval at normal heart rates",
      "QTc ≥ 500 ms marks high risk for Torsades de Pointes",
    ],
  },

  BRUGADA_TYPE_1: {
    code: "BRUGADA_TYPE_1",
    title_ar: "Brugada Pattern من النوع الأول (Brugada Type 1)",
    title_en: "Brugada Type 1 Pattern",
    explanation_ar: "ارتفاع مقوّس محدب (Coved-type STE ≥ 2 mm) في V1–V2 ينحدر مباشرةً إلى موجة T سالبة، يرتبط باضطراب قنوات الصوديوم.",
    explanation_en: "Coved-type ST-segment elevation ≥ 2 mm in right precordial leads V1–V2 descending into an inverted T wave.",
    simple_ar: "ارتفاع مقوّس مميز في ST داخل V1–V2 ينحدر لموجة T مقلوبة.",
    simple_en: "Characteristic coved ST elevation in V1–V2 sloping down into a negative T wave.",
    key_criteria_ar: [
      "النوع الأول التشخيصي: ارتفاع Coved ST ≥ 2 mm في V1–V2 مع T سالبة",
      "النوع الثاني: شكل سرج الحصان (Saddle-back) مع T موجبة أو ثنائية الطور",
    ],
    key_criteria_en: [
      "Diagnostic Type 1: coved STE ≥ 2 mm in V1–V2 with negative T wave",
      "Type 2: saddle-back STE with positive or biphasic T wave",
    ],
  },

  HYPERKALEMIA: {
    code: "HYPERKALEMIA",
    title_ar: "فرط البوتاسيوم (Hyperkalemia)",
    title_en: "Hyperkalemia ECG Progression",
    explanation_ar: "يتدرج تأثير Hyperkalemia من موجات T عالية مدببة ضيقة القاعدة، ثم تسطح/اختفاء موجة P وتطاول PR، ثم اتساع QRS حتى نمط Sine-Wave.",
    explanation_en: "Progressive ECG changes: tall narrow peaked T waves → flattened/absent P waves & PR lengthening → QRS widening → sine-wave.",
    simple_ar: "موجات T عالية ومدببة كالخيمة، ومع الشدة تتسطح موجة P ويتسع مركب QRS.",
    simple_en: "Tall, narrow, tented T waves; severe cases flatten P waves and widen the QRS.",
    key_criteria_ar: [
      "مبكر: موجات T طويلة حادة متماثلة ضيقة القاعدة",
      "متوسط/شديد: غياب P، اتساع QRS، ثم اندماج QRS-T بنمط Sine-Wave",
    ],
    key_criteria_en: [
      "Early: tall, narrow-based, symmetrically peaked T waves",
      "Moderate/Severe: absent P waves, wide QRS, terminal sine-wave",
    ],
  },

  ACUTE_PERICARDITIS: {
    code: "ACUTE_PERICARDITIS",
    title_ar: "Acute Pericarditis",
    title_en: "Acute Pericarditis",
    explanation_ar: "ارتفاع مقعّر منتشر في قطعة ST عبر عدة أقاليم تشريحية مع انخفاض قطعة PR (وارتفاع PR في aVR)، دون تغيرات مقابلة (No reciprocal STD).",
    explanation_en: "Diffuse concave ST elevation across multiple territories with PR depression (PR elevation in aVR) and no reciprocal ST depression.",
    simple_ar: "ارتفاع مقعّر (شبه مبتسم) في قطعة ST منتشر في أغلب الاتجاهات مع انخفاض بسيط في قطعة PR.",
    simple_en: "Diffuse concave ('smiling') ST elevation across most leads with subtle PR-segment depression.",
    key_criteria_ar: [
      "ارتفاع ST مقعّر منتشر في معظم الاتجاهات الطرفية والصدرية (عدا aVR و V1)",
      "انخفاض قطعة PR وغياب التغيرات المقابلة يفرّقه عن الـ STEMI",
    ],
    key_criteria_en: [
      "Diffuse concave STE across most leads (except aVR & V1)",
      "PR-segment depression and absent reciprocal STD distinguish it from STEMI",
    ],
  },

  PULMONARY_EMBOLISM_S1Q3T3: {
    code: "PULMONARY_EMBOLISM_S1Q3T3",
    title_ar: "إجهاد البطين الأيمن / الانصمام الرئوي (PE — S1Q3T3)",
    title_en: "Pulmonary Embolism / Acute RV Strain",
    explanation_ar: "ارتفاع الضغط المفاجئ في البطين الأيمن يظهر بتسرع جيبي وانقلاب متزامن لموجات T في V1–V4 والاتجاهات السفلية (III/aVF) مع نمط S1Q3T3 أو RBBB.",
    explanation_en: "Acute right ventricular pressure overload causing sinus tachycardia, simultaneous T inversions in V1–V4 and Lead III, S1Q3T3, or new RBBB.",
    simple_ar: "تسرّع نبض مع علامات إجهاد البطين الأيمن (انقلاب T في V1–V4 و S1Q3T3).",
    simple_en: "Tachycardia paired with right ventricular strain (T inversions in V1–V4 and S1Q3T3).",
    key_criteria_ar: [
      "نمط S1Q3T3: S عميقة في I، و Q مع انقلاب T في III",
      "انقلاب متزامن لموجات T في V1–V4 والاتجاهات السفلية",
    ],
    key_criteria_en: [
      "S1Q3T3: deep S in I, Q wave and inverted T in III",
      "Simultaneous anterior (V1–V4) and inferior (III/aVF) T-wave inversions",
    ],
  },

  PACEMAKER_RHYTHM: {
    code: "PACEMAKER_RHYTHM",
    title_ar: "نظم منظم ضربات القلب (Pacemaker Rhythm)",
    title_en: "Ventricular / Dual-Chamber Pacemaker",
    explanation_ar: "شوكات تحفيز كهربائية دقيقة (Pacing Spikes) تسبق موجة P أو مركب QRS العريض الذي يأخذ غالباً نمطاً مشابهاً لـ LBBB عند التحفيز من البطين الأيمن.",
    explanation_en: "Vertical pacing spikes preceding P waves and/or broad LBBB-like paced QRS complexes.",
    simple_ar: "خطوط عمودية رفيعة (شوكات المنظم) قبل الضربات العريضة المنتظمة.",
    simple_en: "Sharp vertical pacing spikes immediately before regular wide QRS beats.",
    key_criteria_ar: [
      "شوكات تحفيز حادة قبل P و/أو قبل QRS",
      "مركب QRS عريض بنمط LBBB في V1 مع تغيرات ST-T ثانوية معاكسة",
    ],
    key_criteria_en: [
      "Sharp pacing spikes before P waves and/or QRS",
      "Wide LBBB-like QRS in V1 with appropriate discordant ST-T segments",
    ],
  },

  TCA_SODIUM_BLOCKADE: {
    code: "TCA_SODIUM_BLOCKADE",
    title_ar: "تسمم حاصرات قنوات الصوديوم (TCA / Sodium-Channel Blockade)",
    title_en: "Sodium-Channel Blockade (TCA Toxicity)",
    explanation_ar: "إبطاء إزالة الاستقطاب البطيني يسبب تسرعاً جيبياً مع اتساع QRS (> 100 ms) وموجة R نهائية بارزة في aVR (≥ 3 mm) وانحراف المحور النهائي لليمين.",
    explanation_en: "Slowed ventricular depolarization causing sinus tachycardia, QRS widening (> 100 ms), terminal R wave in aVR ≥ 3 mm, and terminal right-axis shift.",
    simple_ar: "اتساع ملحوظ في مركب QRS مع تسرع نبض وموجة R نهائية بارزة في aVR.",
    simple_en: "Widened QRS with sinus tachycardia and prominent terminal R wave in aVR.",
    key_criteria_ar: [
      "اتساع QRS > 100 ms مع تسرع جيبي وـ Prolonged QTc (Long QT)",
      "موجة R نهائية في aVR ≥ 3 mm أو نسبة R/S في aVR > 0.7",
    ],
    key_criteria_en: [
      "QRS > 100 ms with sinus tachycardia and QTc prolongation",
      "Terminal R wave in aVR ≥ 3 mm or R/S ratio > 0.7 in aVR",
    ],
  },
  MOBITZ_TYPE_1_WENCKEBACH: {
    code: "MOBITZ_TYPE_1_WENCKEBACH",
    title_ar: "Atrioventricular Block (AV Block) من الدرجة الثانية — Mobitz I (Wenckebach)",
    title_en: "Second-Degree AV Block — Mobitz Type I (Wenckebach)",
    explanation_ar: "تطول مسافة PR تدريجياً من نبضة لأخرى حتى تسقط موجة QRS (موجة P بلا QRS)، ثم تعود المسافة قصيرة وتبدأ الدورة مجدداً (Grouped Beating).",
    explanation_en: "Progressive PR interval prolongation beat-to-beat until a non-conducted P wave drops its QRS, followed by a reset to a shorter PR (grouped beating).",
    simple_ar: "مسافة PR بتطول تدريجياً نبضة ورا نبضة لحد ما تسقط نبضة QRS وتبقى موجة P لوحدها.",
    simple_en: "PR gets progressively longer beat by beat until one QRS drops, leaving a lone P wave.",
    key_criteria_ar: ["إطالة تدريجية في مسافة PR ثم سقوط QRS", "قِصر تدريجي في مسافة R-R قبل النبضة الساقطة", "غالباً يكون الإحصار في العقدة AV (QRS ضيق)"],
    key_criteria_en: ["Progressive PR lengthening before a dropped QRS", "Grouped beating with shortening R-R intervals", "Usually AV nodal level (narrow QRS)"],
  },
  MOBITZ_TYPE_2_AV_BLOCK: {
    code: "MOBITZ_TYPE_2_AV_BLOCK",
    title_ar: "Atrioventricular Block (AV Block) من الدرجة الثانية — Mobitz Type II",
    title_en: "Second-Degree AV Block — Mobitz Type II",
    explanation_ar: "ثبات مسافة PR في كل النبضات الموصّلة مع سقوط مفاجئ لموجة QRS (2:1 أو 3:2 أو 4:3)؛ يشير لإحصار تحت العقدة AV وخطورة التطور لإحصار كامل.",
    explanation_en: "Constant PR interval in all conducted beats with sudden intermittent dropped QRS complexes (e.g., 3:2, 4:3, 2:1); infranodal disease with high risk of progression to complete heart block.",
    simple_ar: "مسافة PR ثابتة تماماً، وفجأة تسقط نبضة QRS وتظهر موجة P لوحدها بدون تمهيد.",
    simple_en: "PR interval stays completely fixed, then a QRS suddenly drops leaving a standalone P wave.",
    key_criteria_ar: ["مسافة PR ثابتة قبل وبعد النبضة الساقطة", "سقوط مفاجئ لـ QRS مع انتظام موجات P", "غالباً يتطلب منظم ضربات قلب (Pacemaker)"],
    key_criteria_en: ["Constant PR interval before and after dropped beat", "Regular P-P intervals with sudden non-conducted P", "High-risk infranodal block — pacing evaluation"],
  },
  THIRD_DEGREE_COMPLETE_AV_BLOCK: {
    code: "THIRD_DEGREE_COMPLETE_AV_BLOCK",
    title_ar: "إحصار أذيني بطيني كامل من الدرجة الثالثة (Complete Heart Block)",
    title_en: "Third-Degree (Complete) AV Block",
    explanation_ar: "انفصال كامل بين الأذينين والبطينين (AV Dissociation): موجات P تنتظم بمعدلها الخاص، وموجات QRS تنتظم بمعدل هروب بطيء مستقل بلا أي علاقة PR ثابتة.",
    explanation_en: "Complete AV dissociation: regular P waves march through independently of a slower, regular junctional (narrow) or ventricular (wide) escape rhythm with constantly varying PR.",
    simple_ar: "انفصال تام بين P وQRS: كل واحد شغال بإيقاع منتظم مستقل عن التاني (موجات P ماشية لوحدها).",
    simple_en: "Complete AV dissociation: P waves and QRS complexes march independently at their own regular rates.",
    key_criteria_ar: ["انفصال كامل بين P وQRS (مسافة PR متغيرة عشوائياً)", "انتظام P-P وانتظام R-R بشكل مستقل", "معدل الأذين أسرع من معدل الهروب البطيني (30–50/د)"],
    key_criteria_en: ["Complete AV dissociation with randomly varying PR", "Regular P-P and regular R-R independently", "Atrial rate > slow escape rate (30–50 bpm)"],
  },
  PVC_VENTRICULAR_ECTOPY: {
    code: "PVC_VENTRICULAR_ECTOPY",
    title_ar: "نبضات بطينية مبكرة (PVCs / Ventricular Ectopy)",
    title_en: "Premature Ventricular Contractions (PVCs)",
    explanation_ar: "نبضة مبكرة عريضة وشاذة الشكل (QRS ≥ 120ms) بلا موجة P سابقة لها، مع موجة T معاكسة للاتجاه وفترة توقف تعويضية كاملة غالباً (وقد تأتي كـ Bigeminy أو Trigeminy).",
    explanation_en: "Early wide, bizarre QRS (≥ 120 ms) without a preceding P wave, discordant T wave, and typically a full compensatory pause (isolated, bigeminy, trigeminy, or couplets).",
    simple_ar: "نبضة سابقة لأوانها عريضة ومختلفة الشكل عن باقي النبضات بدون موجة P قبلها، وبعدها وقفة قصيرة.",
    simple_en: "Early wide, bizarre QRS with no preceding P wave, discordant T wave, and a compensatory pause.",
    key_criteria_ar: ["QRS عريض وشاذ (≥ 120ms) يأتي مبكراً", "غياب موجة P قبل النبضة المبكرة + T معاكسة", "وقفة تعويضية كاملة (Full compensatory pause)"],
    key_criteria_en: ["Early wide bizarre QRS ≥ 120 ms", "No preceding P wave + discordant ST-T", "Full compensatory pause (may form bigeminy/trigeminy)"],
  },
  PAC_ATRIAL_ECTOPY: {
    code: "PAC_ATRIAL_ECTOPY",
    title_ar: "نبضات أذينية مبكرة (PACs / Atrial Ectopy)",
    title_en: "Premature Atrial Contractions (PACs)",
    explanation_ar: "موجة P مبكرة ومختلفة الشكل عن موجة P الجيبية الطبيعية، يتبعها غالباً QRS ضيق مماثل للنبضات الطبيعية مع وقفة غير تعويضية.",
    explanation_en: "Premature P wave with altered morphology compared to sinus P waves, usually followed by a normal narrow QRS and an incomplete (non-compensatory) pause.",
    simple_ar: "نبضة ضيقة طبيعية لكنها جاءت بدري شوية ومعها موجة P مختلفة الشكل قبلها.",
    simple_en: "Early narrow QRS preceded by a premature P wave with a slightly different shape.",
    key_criteria_ar: ["موجة P مبكرة ومختلفة الشكل (Ectopic P')", "QRS ضيق طبيعي مشابه للإيقاع الأساسي", "وقفة غير تعويضية (Incomplete pause)"],
    key_criteria_en: ["Premature P wave with distinct morphology", "Normal narrow QRS complex", "Non-compensatory (incomplete) pause"],
  },
  JUNCTIONAL_RHYTHM: {
    code: "JUNCTIONAL_RHYTHM",
    title_ar: "إيقاع وصلِيّ (Junctional Escape Rhythm)",
    title_en: "Junctional Escape Rhythm",
    explanation_ar: "إيقاع هروب منتظم بمعدل 40–60 نبضة/د مع QRS ضيق، وموجات P إما غائبة (مختفية داخل QRS) أو مقلوبة مباشرة قبل أو بعد QRS.",
    explanation_en: "Regular narrow-QRS escape rhythm at 40–60 bpm arising from the AV junction, with absent, inverted (PR < 120 ms), or retrograde P waves after the QRS.",
    simple_ar: "إيقاع بطيء ومنتظم (40–60) بـ QRS ضيق، وموجات P غائبة أو مقلوبة ملاصقة للـ QRS.",
    simple_en: "Regular narrow-QRS rhythm (40–60 bpm) with absent or inverted/retrograde P waves.",
    key_criteria_ar: ["معدل منتظم 40–60 نبضة/د مع QRS ضيق", "موجة P غائبة أو مقلوبة في Lead II", "عند وجود P قبل QRS تكون مسافة PR قصيرة (< 120ms)"],
    key_criteria_en: ["Regular narrow QRS at 40–60 bpm", "Absent or inverted P waves in Lead II", "If preceding QRS, PR interval < 120 ms"],
  },
  ASYSTOLE_OR_SINUS_ARREST: {
    code: "ASYSTOLE_OR_SINUS_ARREST",
    title_ar: "توقف جيبي / خط مستقيم (Sinus Arrest / Asystole)",
    title_en: "Sinus Arrest / Pause or Asystole",
    explanation_ar: "توقف مؤقت (> 2–3 ثوانٍ) في نشاط العقدة الجيبية بدون موجات P أو QRS (Sinus Arrest)، أو غياب كامل للنشاط الكهربائي (Asystole — خط مستقيم يتطلب التحقق من الليدات والنبض فوراً).",
    explanation_en: "Prolonged pause (> 2–3 seconds) without P or QRS activity (sinus arrest) or flatline absence of ventricular electrical activity (asystole — verify lead connections and pulse immediately).",
    simple_ar: "فجوة طويلة فارغة بدون نبضات (توقف جيبي) أو خط مستقيم بالكامل بدون أي نشاط كهربائي.",
    simple_en: "Prolonged flat pause without P/QRS complexes (sinus arrest) or complete flatline (asystole).",
    key_criteria_ar: ["فجوة خط أساس طويلة (> 2–3 ثوانٍ) بلا P أو QRS", "في Asystole: خط مستقيم كامل (تحقق من الليدات في ليدين)", "إيقاع غير قابل للصدمة الكهربائية في بروتوكول ACLS"],
    key_criteria_en: ["Prolonged flat baseline (> 2–3 s) without P or QRS", "Asystole: confirm in >= 2 leads & check pulse", "Non-shockable rhythm in ACLS (CPR + Epinephrine)"],
  },
};

const ALIAS_MAP: Record<string, string> = {
  ANTERIOR_SEPTAL_MI: "STEMI",
  INFERIOR_POSTERIOR_MI: "STEMI",
  LATERAL_MI: "STEMI",
  STEMI_ST_ELEVATION: "STEMI",
  STEMI_ANTERIOR: "STEMI",
  STEMI_INFERIOR: "STEMI",
  POSTERIOR_STEMI: "STEMI",
  ISCHEMIA_ST_T_CHANGES: "NSTEMI_ISCHEMIA",
  TACHYCARDIA_UNSPECIFIED: "SINUS_TACHYCARDIA",
  SVT_TACHYCARDIA: "SVT_NARROW",
  VT_OR_WIDE_TACHY: "VT_MONOMORPHIC",
  SINUS_BRADYCARDIA: "BRADYCARDIA",
  MARKED_BRADYCARDIA: "BRADYCARDIA",
  HIGH_GRADE_AV_BLOCK: "HIGH_GRADE_OR_2_TO_1_AV_BLOCK",
  COMPLETE_HEART_BLOCK: "THIRD_DEGREE_COMPLETE_AV_BLOCK",
  MOBITZ_II_AV_BLOCK: "MOBITZ_TYPE_2_AV_BLOCK",
  MOBITZ_I_WENCKEBACH: "MOBITZ_TYPE_1_WENCKEBACH",
  LVH_RVH: "LVH",
  LAFB_LPFB: "FASCICULAR_BLOCK", LAFB: "FASCICULAR_BLOCK", LPFB: "FASCICULAR_BLOCK",
  WPW_PREEXCITATION: "WPW_PATTERN",
  WPW_OR_PVC_ECTOPY: "WPW_PATTERN",
  LONG_QT_CRITICAL: "LONG_QT",
  LONG_QT_OR_ECTOPY: "LONG_QT",
  TORSADES_DE_POINTES: "VF_OR_POLYMORPHIC_VT",
  TORSADES_OR_VF: "VF_OR_POLYMORPHIC_VT",
  PACED_RHYTHM: "PACEMAKER_RHYTHM",
  LONG_QT_SYNDROME: "LONG_QT",
  OLD_Q_WAVE_MI: "OLD_MI_WIDE",
  PRIOR_MI: "OLD_MI_WIDE",
  OLD_MI: "OLD_MI_WIDE",
  ACUTE_STEMI: "STEMI",
  ACUTE_STEMI_ANTERIOR: "STEMI",
  ACUTE_STEMI_INFERIOR: "STEMI",
  ACUTE_STEMI_LATERAL: "STEMI",
  ACUTE_STEMI_POSTERIOR: "STEMI",
  RV_STEMI: "STEMI",
  NSTEMI: "NSTEMI_ISCHEMIA",
  NSTEMI_STD_TWI: "NSTEMI_ISCHEMIA",
  WELLENS_SYNDROME: "NSTEMI_ISCHEMIA",
  DE_WINTER_T_WAVES: "NSTEMI_ISCHEMIA",
  PVC_ECTOPY: "PVC_VENTRICULAR_ECTOPY",
  PVC_BIGEMINY: "PVC_VENTRICULAR_ECTOPY",
  PVCS: "PVC_VENTRICULAR_ECTOPY",
  VENTRICULAR_ECTOPY: "PVC_VENTRICULAR_ECTOPY",
  PAC_ECTOPY: "PAC_ATRIAL_ECTOPY",
  PACS: "PAC_ATRIAL_ECTOPY",
  ATRIAL_ECTOPY: "PAC_ATRIAL_ECTOPY",
};

export function getEducationalPearl(
  code?: string | null,
  label?: string | null
): EcgEducationalPearl | null {
  const norm = (code || "").trim().toUpperCase();
  if (norm && PEARLS[norm]) return PEARLS[norm];
  if (norm && ALIAS_MAP[norm] && PEARLS[ALIAS_MAP[norm]]) return PEARLS[ALIAS_MAP[norm]];

  const low = (label || "").toLowerCase();
  if (/\b(old|prior|previous|chronic|healed)\b.*\b(mi|infarct|infarction|q[-\s]?wave)\b/.test(low) || low.includes("old q-wave")) {
    return PEARLS.OLD_MI_WIDE;
  }
  if (low.includes("nstemi") || low.includes("wellens") || low.includes("winter") || low.includes("ischemia")) return PEARLS.NSTEMI_ISCHEMIA;
  if (/\bstemi\b/.test(low) || /\bacute\b.*\b(mi|infarct|infarction)\b/.test(low)) return PEARLS.STEMI;
  if (low.includes("flutter")) return PEARLS.ATRIAL_FLUTTER;
  if (low.includes("fibrillation") || low.includes("afib")) return PEARLS.ATRIAL_FIBRILLATION;
  if (low.includes("torsades") || low.includes("vf") || low.includes("polymorphic")) return PEARLS.VF_OR_POLYMORPHIC_VT;
  if (low.includes("ventricular tachycardia") || low.includes("vt")) return PEARLS.VT_MONOMORPHIC;
  if (low.includes("svt") || low.includes("supraventricular")) return PEARLS.SVT_NARROW;
  if (low.includes("sinus tachycardia") || low.includes("tachycardia")) return PEARLS.SINUS_TACHYCARDIA;
  if (low.includes("1st") || low.includes("first")) return PEARLS.FIRST_DEGREE_AV_BLOCK;
  if (low.includes("av block") || low.includes("mobitz") || low.includes("complete heart")) return PEARLS.HIGH_GRADE_OR_2_TO_1_AV_BLOCK;
  if (low.includes("rbbb") || low.includes("fascicular")) return PEARLS.RBBB;
  if (low.includes("lbbb")) return PEARLS.LBBB;
  if (low.includes("lvh") || low.includes("rvh") || low.includes("hypertrophy")) return PEARLS.LVH;
  if (low.includes("wpw") || low.includes("pre-excitation")) return PEARLS.WPW_PATTERN;
  if (low.includes("short qt") || low.includes("short_qt")) return PEARLS.SHORT_QT;
  if (low.includes("qt") && !low.includes("short")) return PEARLS.LONG_QT;
  if (low.includes("brugada")) return PEARLS.BRUGADA_TYPE_1;
  if (low.includes("hyperkalemia")) return PEARLS.HYPERKALEMIA;
  if (low.includes("pericarditis")) return PEARLS.ACUTE_PERICARDITIS;
  if (low.includes("embolism") || low.includes("s1q3t3")) return PEARLS.PULMONARY_EMBOLISM_S1Q3T3;
  if (low.includes("pacemaker") || low.includes("paced")) return PEARLS.PACEMAKER_RHYTHM;
  if (low.includes("tca") || low.includes("sodium")) return PEARLS.TCA_SODIUM_BLOCKADE;
  if (low.includes("brady") || low.includes("nodal") || low.includes("junctional")) return PEARLS.BRADYCARDIA;
  if (/\bpvcs?\b/.test(low) || low.includes("premature ventricular") || low.includes("ventricular ectopy")) return PEARLS.PVC_VENTRICULAR_ECTOPY;
  if (/\bpacs?\b/.test(low) || low.includes("premature atrial") || low.includes("atrial ectopy")) return PEARLS.PAC_ATRIAL_ECTOPY;
  if (low.includes("normal sinus")) return PEARLS.NORMAL_SINUS_RHYTHM;
  return null;
}

/**
 * Explains EVERY numeric interval/axis extracted from the ECG image using standard clinical ECG thresholds.
 */
export function explainExtractedIntervals(m?: ExtractedMeasurementsInput | null): IntervalNote[] {
  if (!m) return [];
  const notes: IntervalNote[] = [];
  if (typeof m.hr_bpm === "number" && Number.isFinite(m.hr_bpm)) {
    const hr = Math.round(m.hr_bpm);
    notes.push({
      label: "HR",
      value: `${hr} bpm`,
      note_ar:
        hr > 100
          ? "تسرّع في معدل النبض (> 100/دقيقة) — يُقيَّم مع انتظام R-R وعرض QRS للتفريق بين تسرّع جيبي وSVT وAFib وVT."
          : hr < 60
            ? "بطء في معدل النبض (< 60/دقيقة) — يستدعي فحص موجة P وعلاقتها بـ QRS لاستبعاد إحصار AV أو النظم الوصلي."
            : "معدل نبض ضمن النطاق الفسيولوجي الطبيعي (60–100/دقيقة).",
      note_en:
        hr > 100
          ? "Tachycardia (> 100 bpm) — assess R-R regularity and QRS width to distinguish sinus tachycardia, SVT, AFib, and VT."
          : hr < 60
            ? "Bradycardia (< 60 bpm) — inspect P-wave relationship to QRS to exclude AV block or junctional escape."
            : "Ventricular rate within normal physiological range (60–100 bpm).",
    });
  }
  if (typeof m.pr_ms === "number" && Number.isFinite(m.pr_ms)) {
    const pr = Math.round(m.pr_ms);
    notes.push({
      label: "PR",
      value: `${pr} ms`,
      note_ar:
        pr > 200
          ? "تطاول فترة PR (> 200 ms) — يعكس تأخراً في التوصيل عبر العقدة الأذينية البطينية (إحصار AV من الدرجة الأولى أو أعلى)."
          : pr < 120
            ? "قِصَر فترة PR (< 120 ms) — يشير لاحتمال توصيل مبكر عبر مسار إضافي (WPW) أو نظم أذيني سفلي."
            : "فترة توصيل أذيني بطيني طبيعية (120–200 ms).",
      note_en:
        pr > 200
          ? "Prolonged PR (> 200 ms) — indicates slowed AV nodal conduction (1st-degree or higher AV block)."
          : pr < 120
            ? "Short PR (< 120 ms) — raises suspicion for ventricular pre-excitation (WPW) or low atrial rhythm."
            : "Normal AV conduction interval (120–200 ms).",
    });
  }
  if (typeof m.qrs_ms === "number" && Number.isFinite(m.qrs_ms)) {
    const qrs = Math.round(m.qrs_ms);
    notes.push({
      label: "QRS",
      value: `${qrs} ms`,
      note_ar:
        qrs >= 120
          ? "اتساع مركب QRS (≥ 120 ms) — يدل على بطء إزالة استقطاب البطينين بسبب إحصار غصن (RBBB/LBBB) أو منشأ بطيني أو فرط بوتاسيوم/تسمم دوائي."
          : "مركب QRS ضيق طبيعي (< 120 ms) — يؤكد سلامة التوصيل السريع عبر حزمة هيس والغصنين.",
      note_en:
        qrs >= 120
          ? "Wide QRS (≥ 120 ms) — reflects delayed intraventricular conduction (RBBB/LBBB), ventricular origin, hyperkalemia, or Na-channel blockade."
          : "Normal narrow QRS (< 120 ms) — confirms intact His-Purkinje conduction.",
    });
  }
  if (typeof m.qt_ms === "number" && Number.isFinite(m.qt_ms)) {
    const qt = Math.round(m.qt_ms);
    notes.push({
      label: "QT",
      value: `${qt} ms`,
      note_ar:
        qt < 340
          ? "فترة QT الخام قصيرة (< 340 ms) — تُراجع مع QTc والمعدل والشوارد والأدوية، وقصر QT الحقيقي نادر ويحتاج تأكيداً."
          : "فترة QT الخام تقيس إعادة الاستقطاب البطيني من بداية QRS حتى نهاية موجة T، وتتغيّر مع معدل النبض (تطول مع البطء وتقصر مع التسارع)، لذلك تُقرأ دائماً مع QTc المصحّح وليس وحدها.",
      note_en:
        qt < 340
          ? "Short raw QT (< 340 ms) — correlate with QTc, rate, electrolytes and drugs; true short QT is rare and needs confirmation."
          : "Raw QT measures ventricular repolarization from QRS onset to the end of the T wave and varies with heart rate (longer when slow, shorter when fast), so it is always read together with the corrected QTc, never on its own.",
    });
  }
  if (typeof m.qtc_ms === "number" && Number.isFinite(m.qtc_ms)) {
    const qtc = Math.round(m.qtc_ms);
    const isCriticalQtc = m.qtc_critical === true || (m.qtc_critical === undefined && qtc >= 500);
    notes.push({
      label: "QTc",
      value: `${qtc} ms`,
      note_ar:
        isCriticalQtc
          ? "تطاول حرج في QTc (≥ 500 ms) — تأخر ملحوظ في إعادة الاستقطاب البطيني يرفع خطر Torsades de Pointes."
          : qtc >= 500
            ? "تطاول ملحوظ في QTc المُقدّر (≥ 500 ms) — يتطلب التحقق اليدوي من التخطيط ومراجعة الشوارد (K+, Mg2+, Ca2+) والأدوية."
            : qtc >= 460
              ? "تطاول متوسط في QTc — يُراجع مع الشوارد (K+, Mg2+, Ca2+) والأدوية المسببة لـ Prolonged QTc (Long QT)."
              : "فترة إعادة الاستقطاب المصححة (QTc) ضمن الحدود الطبيعية.",
      note_en:
        isCriticalQtc
          ? "Critically prolonged QTc (≥ 500 ms) — marked repolarization delay with high Torsades de Pointes risk."
          : qtc >= 500
            ? "Markedly prolonged estimated QTc (≥ 500 ms) — verify manually on the ECG and correlate with electrolytes (K+, Mg2+, Ca2+) and QT-prolonging drugs."
            : qtc >= 460
              ? "Borderline/prolonged QTc — correlate with electrolytes (K+, Mg2+, Ca2+) and QT-prolonging drugs."
              : "Corrected repolarization interval (QTc) within normal limits.",
    });
  }
  if (typeof m.axis_deg === "number" && Number.isFinite(m.axis_deg)) {
    const ax = Math.round(m.axis_deg);
    notes.push({
      label: "Axis",
      value: `${ax}°`,
      note_ar:
        ax < -30
          ? "انحراف المحور لليسار (LAD) — يُرى في إحصار الحزمة الأمامية اليسرى (LAFB) أو Left Ventricular Hypertrophy (LVH) أو الاحتشاء السفلي."
          : ax > 90
            ? "انحراف المحور لليمين (RAD) — يُرى في تضخم/إجهاد البطين الأيمن أو الانصمام الرئوي أو إحصار الحزمة الخلفية اليسرى."
            : "محور كهربائي طبيعي في المستوى الجبهي (−30° إلى +90°).",
      note_en:
        ax < -30
          ? "Left Axis Deviation (< −30°) — seen in LAFB, LVH, or inferior MI."
          : ax > 90
            ? "Right Axis Deviation (> +90°) — seen in RVH/RV strain, PE, or LPFB."
            : "Normal frontal QRS axis (−30° to +90°).",
    });
  }
  return notes;
}

export function getEducationalPearlsForFindings(
  findings: Array<{ code?: string | null; label?: string | null }>
): EcgEducationalPearl[] {
  const seen = new Set<string>();
  const out: EcgEducationalPearl[] = [];
  for (const f of findings) {
    const p = getEducationalPearl(f.code, f.label);
    if (p && !seen.has(p.code)) {
      seen.add(p.code);
      out.push(p);
    }
  }
  return out;
}

/**
 * Generates a concise clinical synthesis linking all extracted signals/intervals to the diagnosis.
 */
export function buildClinicalSynthesis(
  pearls: EcgEducationalPearl[],
  intervals: IntervalNote[],
  isSingleLead: boolean,
  isAr: boolean
): string | null {
  if (pearls.length === 0 && intervals.length === 0) return null;
  const primary = pearls[0];
  const ivList = intervals.map((n) => `${n.label}: ${n.value}`).join("، ");
  const ivListEn = intervals.map((n) => `${n.label}: ${n.value}`).join(", ");

  if (isSingleLead) {
    if (isAr) {
      const dxPart = primary ? `النمط الأقرب المستخرج من الشريط هو «${primary.title_ar}»` : "تم تحليل شكل الموجة المستخرج من الشريط";
      return `${dxPart}${ivList ? ` مع القياسات المقدّرة (${ivList})` : ""}. ولأن الصورة تحتوي ليداً واحداً فقط، يقتصر التقييم هنا على الإيقاع وشكل الموجة الموضعي للتدريب والتعليم؛ بينما يتطلب التأكيد التشخيصي (مثل توطين الجلطة أو المحور الكهربائي) تخطيط 12-Lead كاملاً.`;
    }
    const dxPart = primary ? `The closest pattern extracted from this strip is ${primary.title_en}` : "Waveform features were extracted from this strip";
    return `${dxPart}${ivListEn ? ` (${ivListEn})` : ""}. Because only a single lead is visible, this summary is strictly educational for rhythm/morphology study — full 12-lead confirmation is required for clinical diagnosis.`;
  }

  if (isAr) {
    const names = pearls.map((p) => p.title_ar).join(" + ");
    return `الربط التشخيصي: تجتمع المستخرجات الموجية من الصورة${ivList ? ` (${ivList})` : ""} مع الأنماط المرصودة${names ? ` (${names})` : ""} لتوجيه التشخيص الأساسي أعلاه — ويُراعى دائماً ربط قراءة التخطيط بالسياق السريري ومقارنته بتخطيط سابق للمريض عند توفره.`;
  }
  const namesEn = pearls.map((p) => p.title_en).join(" + ");
  return `Diagnostic Link: The extracted waveform measurements${ivListEn ? ` (${ivListEn})` : ""} and visual patterns${namesEn ? ` (${namesEn})` : ""} converge on the primary diagnosis above — always correlate with the clinical presentation and any prior ECG.`;
}
