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
ATRIAL_ECTOPY: {
    code: "ATRIAL_ECTOPY",
    title_ar: "ضربات أذينية مبكرة (PACs / Atrial Ectopy)",
    title_en: "Premature Atrial Contractions (PACs)",
    explanation_ar: "ضربات مبكرة تنشأ من بؤرة أذينية خارج العقدة الجيبية، فتظهر موجة P مبكرة بشكل مختلف عن الجيبي يتبعها عادة مركب QRS ضيق وفترة تعويض غير كاملة (Non-compensatory pause) وفق Marriott's 13th Ed.",
    explanation_en: "Early beats originating from an ectopic atrial focus showing a premature, differently shaped P wave followed typically by a narrow QRS and a non-compensatory pause (Marriott's 13th Ed.).",
    simple_ar: "ضربة سابقة لأوانها تبدأ من الأذين بشكل موجة P مختلفة، وعادة تكون حميدة لكن كثرتها قد تسبق الرجفان الأذيني.",
    simple_en: "An early beat from the upper chambers with a distinct P-wave shape; usually benign, though frequent PACs can trigger AFib.",
    key_criteria_ar: [
      "موجة P مبكرة بشكل مختلف عن موجة P الجيبية (وقد تختفي داخل موجة T السابقة)",
      "مركب QRS ضيق مماثل للضربات الأساسية (إلا عند حدوث توصيل شاذ Aberrancy)",
      "توقف تعويضي غير كامل (أقل من ضعف مسافة R-R الأساسية)",
    ],
    key_criteria_en: [
      "Premature P wave with altered morphology (sometimes hidden in preceding T wave)",
      "Narrow QRS identical to baseline beats (unless aberrantly conducted)",
      "Non-compensatory pause (< 2× baseline R–R interval)",
    ],
  },
  BIFASCICULAR_BLOCK: {
    code: "BIFASCICULAR_BLOCK",
    title_ar: "إحصار ثنائي الحزمة (Bifascicular Block)",
    title_en: "Bifascicular Block (RBBB + LAFB/LPFB)",
    explanation_ar: "تأخر التوصيل في حزمتين من فروع التوصيل البطيني الثلاث (الأكثر شيوعاً: RBBB + LAFB)، مما يعني اعتماد البطينين على حزمة وحيدة متبقية مع خطر التطور إلى إحصار كامل عند وجود إغماء (Pocket Cardiology).",
    explanation_en: "Conduction delay in two of the three ventricular fascicles (most commonly RBBB + LAFB), leaving ventricular activation dependent on a single remaining fascicle (Pocket Cardiology).",
    simple_ar: "إحصار في مسارين من أصل ثلاثة مسارات كهربائية داخل البطين (غالباً RBBB مع انحراف محور أيسر شديد).",
    simple_en: "Block in two of the heart's three lower electrical pathways (most often RBBB plus left anterior fascicular block).",
    key_criteria_ar: [
      "معايير RBBB (QRS ≥120 ms مع rSR' في V1 وموجة S عريضة في I وV6)",
      "انحراف محور أيسر شديد (-45° إلى -90° مع LAFB) أو أيمن (>+90° مع LPFB)",
      "يستوجب تقييم الإغماء أو إحصار الدرجة الأولى المصاحب (Trifascicular pattern)",
    ],
    key_criteria_en: [
      "RBBB criteria (QRS ≥120 ms, rSR' in V1, wide S in I/V6)",
      "Marked LAD (-45° to -90° for LAFB) or RAD (>+90° for LPFB)",
      "Evaluate carefully for syncope or concomitant 1st-degree AV block",
    ],
  },
  BRUGADA_TYPE_2: {
    code: "BRUGADA_TYPE_2",
    title_ar: "نمط بروجادا النوع الثاني (Brugada Type 2 — Saddleback)",
    title_en: "Brugada Type 2 Pattern (Saddleback)",
    explanation_ar: "ارتفاع نقطة J ≥2 مم في V1–V2 يتبعه قطعة ST على شكل سرج الحصان (Saddleback) تبقى مرتفعة ≥1 مم مع موجة T موجبة أو ثنائية الطور. غير تشخيصي وحده لكنه قد يتحول للنوع الأول مع الحمى أو حاصرات الصوديوم (Marriott's 13th Ed.).",
    explanation_en: "J-point elevation ≥2 mm in V1–V2 with a saddleback ST segment remaining ≥1 mm above baseline and a positive/biphasic T wave. Non-diagnostic alone, but can convert to Type 1 with fever or sodium-channel blockers.",
    simple_ar: "ارتفاع بشكل «سرج الحصان» في V1–V2؛ يحتاج مراجعة وضع الأقطاب العلوية واستبعاد تحوّله للنوع الأول الخطير.",
    simple_en: "Saddleback ST elevation in V1–V2; verify lead placement and evaluate for conversion to high-risk Type 1.",
    key_criteria_ar: [
      "ارتفاع نقطة J ≥2 مم في V1–V2 مع شكل سرج (Saddleback) وموجة T موجبة أو ثنائية الطور",
      "زاوية قاعدة مثلث r' (β-angle ≥58° أو عرض القاعدة ≥4 مم) تفرّقه عن RBBB غير الكامل",
      "يُعاد التخطيط بأقطاب V1–V2 في الفراغ الضلعي الثاني والثالث (High precordial leads)",
    ],
    key_criteria_en: [
      "J-point elevation ≥2 mm in V1–V2 with saddleback ST (≥1 mm) and positive/biphasic T",
      "Wide r'-wave base (≥4 mm / β-angle ≥58°) helps distinguish from benign rSr'",
      "Repeat with high precordial leads (2nd/3rd intercostal space) to unmask Type 1",
    ],
  },
  CARDIAC_TAMPONADE_SUSPECTED: {
    code: "CARDIAC_TAMPONADE_SUSPECTED",
    title_ar: "اشتباه اندحاس قلبي (Cardiac Tamponade)",
    title_en: "Suspected Cardiac Tamponade",
    explanation_ar: "تجمع سائل ضاغط داخل كيس التأمور يعيق امتلاء القلب، ويظهر على التخطيط بثلاثي: تسارع جيبي، وانخفاض سعة QRS (Low voltage)، وتبادل كهربائي (Electrical alternans) نتيجة تأرجح القلب داخل السائل (Goldberger's 9th Ed.).",
    explanation_en: "Pressurized pericardial effusion impairing diastolic filling, classically producing the triad of sinus tachycardia, low QRS voltage, and electrical alternans from swinging of the heart in fluid (Goldberger's 9th Ed.).",
    simple_ar: "سائل ضاغط حول القلب يظهر بتسارع النبض وصغر حجم الموجات وتغير ارتفاعها من ضربة لأخرى.",
    simple_en: "Fluid compressing the heart, showing fast rate, small QRS complexes, and beat-to-beat height alternation.",
    key_criteria_ar: [
      "انخفاض سعة QRS (<5 مم في الأقطاب الطرفية أو <10 مم في الصدرية)",
      "تسارع النبض الجيبي (Sinus tachycardia) كاستجابة تعويضية",
      "التبادل الكهربائي (Electrical alternans): تغيّر سعة QRS بالتبادل بين الضربات",
    ],
    key_criteria_en: [
      "Low QRS voltage (<5 mm limb leads or <10 mm precordial leads)",
      "Compensatory sinus tachycardia",
      "Electrical alternans (beat-to-beat variation in QRS amplitude)",
    ],
  },
  DEXTROCARDIA_LEAD_REVERSAL: {
    code: "DEXTROCARDIA_LEAD_REVERSAL",
    title_ar: "انعكاس أقطاب أو قلب أيمن (Lead Reversal vs Dextrocardia)",
    title_en: "RA/LA Lead Reversal vs Dextrocardia",
    explanation_ar: "انقلاب شامل لموجات P وQRS وT في Lead I مع موجات موجبة في aVR؛ إذا كان تدرّج موجة R في V1–V6 طبيعياً فهو انعكاس أقطاب الذراعين (RA/LA)، أما إذا تناقصت موجة R من V1 إلى V6 فهو قلب أيمن حقيقي (Dextrocardia) (Goldberger's 9th Ed.).",
    explanation_en: "Global inversion of P-QRS-T in Lead I with upright complexes in aVR. Normal R-wave progression across V1–V6 confirms RA/LA arm-lead reversal, whereas reverse progression (shrinking R from V1 to V6) indicates true dextrocardia.",
    simple_ar: "موجات مقلوبة تماماً في Lead I وموجبة في aVR؛ افحص V1–V6 للتفريق بين خطأ توصيل الأسلاك والقلب الأيمن.",
    simple_en: "Upside-down Lead I and upright aVR; check V1–V6 to separate swapped arm cables from true dextrocardia.",
    key_criteria_ar: [
      "موجة P وQRS وT سالبة بالكامل في Lead I وموجبة في aVR",
      "تدرّج R طبيعي في V1–V6 = خطأ توصيل أقطاب الذراعين (RA/LA reversal)",
      "تناقص موجة R من V1 إلى V6 = قلب أيمن حقيقي (Dextrocardia)",
    ],
    key_criteria_en: [
      "Globally inverted P, QRS, and T in Lead I with positive complexes in aVR",
      "Normal precordial R progression = RA/LA arm-lead reversal",
      "Decreasing R-wave amplitude V1→V6 = true dextrocardia",
    ],
  },
  DE_WINTER_T_WAVES: {
    code: "DE_WINTER_T_WAVES",
    title_ar: "نمط دي وينتر — معادل جلطة LAD أمامية (de Winter Pattern)",
    title_en: "de Winter T-Wave Pattern (Proximal LAD STEMI Equivalent)",
    explanation_ar: "معادل خطير لانسداد الشريان الأمامي النازل القريب (Proximal LAD) بدون ارتفاع ST تقليدي: انخفاض ST صاعد في V1–V6 يتلوه موجات T طويلة ضخمة متماثلة، مع ارتفاع ST خفيف في aVR (Marriott's 13th Ed.; ESC 2023 ACS).",
    explanation_en: "High-risk proximal LAD occlusion equivalent without classic ST elevation: upsloping ST depression (1–3 mm) at the J-point in V1–V6 leading into tall, prominent, symmetric T waves, often with mild aVR ST elevation.",
    simple_ar: "انخفاض ST صاعد مع موجات T ضخمة متماثلة في الصدر (V2–V4) — يُعامل كجلطة أمامية حادة تستوجب قسطرة فورية.",
    simple_en: "Upsloping ST depression into giant symmetric T waves in V2–V4 — treat immediately as an acute anterior STEMI equivalent.",
    key_criteria_ar: [
      "انخفاض ST صاعد (1–3 مم) عند نقطة J في الأقطاب الصدرية V1–V6",
      "موجات T عالية ضخمة ومتماثلة تلي الانخفاض مباشرة",
      "ارتفاع ST خفيف (0.5–1 مم) في aVR دون ارتفاع ST كلاسيكي في الصدر",
    ],
    key_criteria_en: [
      "Upsloping ST depression (1–3 mm) at the J-point in precordial leads V1–V6",
      "Tall, prominent, symmetric T waves immediately following",
      "Often accompanied by 0.5–1 mm ST elevation in aVR",
    ],
  },
  EARLY_REPOLARIZATION: {
    code: "EARLY_REPOLARIZATION",
    title_ar: "إعادة الاستقطاب المبكر الحميد (Early Repolarization)",
    title_en: "Benign Early Repolarization (BER)",
    explanation_ar: "ارتفاع مقعّر لأعلى في نقطة J وقطعة ST خاصة في V2–V5 مع ثلمة (Notching) أو تباطؤ (Slurring) عند نقطة J وموجات T متماثلة نسبياً عالية دون انخفاض عكسي في الأقطاب المقابلة (Goldberger's 9th Ed.).",
    explanation_en: "Concave-upward J-point/ST elevation (typically V2–V5) with J-point notching ('fish-hook') or slurring, tall concordant T waves, and no reciprocal ST depression or dynamic serial change.",
    simple_ar: "ارتفاع خفيف مقعّر في ST مع ثلمة عند نقطة J؛ شائع في الشباب لكن يجب دائماً استبعاد الجلطة الحادة أولاً.",
    simple_en: "Concave ST elevation with J-point notching common in young adults, but always rule out acute MI first.",
    key_criteria_ar: [
      "ارتفاع ST مقعّر لأعلى (Concave) غالباً <2 مم في V2–V5",
      "ثلمة أو تباطؤ مميز عند نقطة J (Fish-hook sign في V4)",
      "غياب الانخفاض العكسي (Reciprocal ST depression) وثبات التخطيط عند الإعادة",
    ],
    key_criteria_en: [
      "Concave-upward ST elevation (typically <2 mm) maximal in V2–V5",
      "Distinct J-point notching or slurring ('fish-hook' in V4)",
      "No reciprocal ST depression and unchanged on serial ECGs",
    ],
  },
  HCM_PATTERN: {
    code: "HCM_PATTERN",
    title_ar: "نمط اعتلال عضلة القلب الضخامي (HCM Pattern)",
    title_en: "Hypertrophic Cardiomyopathy (HCM) Pattern",
    explanation_ar: "تضخم عضلي غير متماثل ينعكس بسعات LVH عالية جداً مع موجات Q عميقة وضيقة (<40 ms) تشبه الخنجر في الأقطاب الجانبية/السفلية أو انقلاب عميق متماثل لـ T في V2–V5 في النوع القمّي (ECG Masters' Collection).",
    explanation_en: "Asymmetric myocardial hypertrophy producing extreme LVH voltage, deep narrow ('dagger-like', <40 ms) Q waves in lateral/inferior leads, and/or giant symmetric precordial T-wave inversions in apical HCM.",
    simple_ar: "سعات ضخمة مع موجات Q ضيقة عميقة كالخنجر أو انقلاب حاد في T الصدرية؛ يحتاج إيكو قلب لاستبعاد تضخم الحاجز.",
    simple_en: "Extreme LVH voltage with narrow 'dagger' Q waves or deep precordial T inversions; confirm with echocardiography.",
    key_criteria_ar: [
      "موجات Q عميقة وضيقة (<40 ms) كالخنجر في I وaVL وV5–V6 أو II وIII وaVF",
      "انقلاب عميق متماثل لـ T (>10 مم) في V2–V5 في النوع القمّي (Apical HCM)",
      "سعات LVH شديدة مع انحراف محور أيسر وتضخم أذين أيسر",
    ],
    key_criteria_en: [
      "Deep, narrow (<40 ms) 'dagger-like' Q waves in lateral/inferior leads",
      "Giant symmetric precordial T-wave inversions (>10 mm) in apical HCM",
      "Prominent LVH voltage often with left atrial abnormality",
    ],
  },
  HYPERKALEMIA_SEVERE: {
    code: "HYPERKALEMIA_SEVERE",
    title_ar: "ارتفاع البوتاسيوم الشديد المهدد للحياة (Severe Hyperkalemia)",
    title_en: "Severe / Life-Threatening Hyperkalemia",
    explanation_ar: "تسمم كهربائي شديد للغشاء الخلوي القلبي يسبب تسطّح/اختفاء موجات P، واتساع QRS تدريجياً نحو نمط الموجة الجيبية (Sine-wave)، مما ينذر بتوقف قلب وشيك أو VF (Goldberger's 9th Ed.).",
    explanation_en: "Critical myocardial membrane toxicity causing P-wave flattening/loss, progressive QRS widening toward a sine-wave pattern, and imminent risk of VF or asystole (Goldberger's 9th Ed.).",
    simple_ar: "طوارئ قصوى: QRS واسع وموجات P مختفية وT مدببة — يحتاج كالسيوم وريدي فوراً قبل انتظار التحليل.",
    simple_en: "Immediate emergency: wide QRS, flattened P waves, and peaked T waves — give IV Calcium immediately.",
    key_criteria_ar: [
      "اتساع واضح في QRS (>120–160 ms) قد يتطور إلى موجة جيبية (Sine-wave)",
      "تسطّح أو اختفاء موجات P مع إطالة PR أو بطء نبض",
      "موجات T طويلة مدببة وضيقة القاعدة في الأقطاب الصدرية",
    ],
    key_criteria_en: [
      "Marked QRS widening (>120–160 ms) progressing toward sine-wave morphology",
      "Flattened or absent P waves with PR prolongation or bradycardia",
      "Tall, narrow-based peaked T waves across precordial leads",
    ],
  },
  HYPOKALEMIA: {
    code: "HYPOKALEMIA",
    title_ar: "نقص البوتاسيوم بالدم (Hypokalemia)",
    title_en: "Hypokalemia ECG Pattern",
    explanation_ar: "تأخر إعادة الاستقطاب البطيني يظهر بتسطّح أو انقلاب موجات T، وانخفاض قطعة ST، وظهور موجات U بارزة بعد T (خاصة V2–V4) مما يعطي إطالة ظاهرية في فترة QU ويزيد خطر Torsades de Pointes (Marriott's 13th Ed.).",
    explanation_en: "Delayed ventricular repolarization causing T-wave flattening/inversion, ST depression, prominent U waves (best in V2–V4), and apparent QT/QU prolongation with Torsades de Pointes risk.",
    simple_ar: "موجات T مسطّحة مع موجة U واضحة بعدها وانخفاض ST — يزيد خطر اضطرابات النظم البطينية.",
    simple_en: "Flattened T waves, ST depression, and prominent U waves creating a long QU interval and Torsades risk.",
    key_criteria_ar: [
      "تسطّح أو انقلاب موجات T مع انخفاض واسع في قطعة ST",
      "موجات U بارزة (>1 مم أو أكبر من موجة T) في V2–V4",
      "إطالة ظاهرية في QT (في الحقيقة QU) مع زيادة الضربات المبكرة وخطر Torsades",
    ],
    key_criteria_en: [
      "Flattened or inverted T waves with diffuse ST depression",
      "Prominent U waves (>1 mm or exceeding T-wave height) in V2–V4",
      "Apparent QT (true QU) prolongation and heightened Torsades risk",
    ],
  },
  HYPOTHERMIA_OSBORN: {
    code: "HYPOTHERMIA_OSBORN",
    title_ar: "انخفاض حرارة الجسم — موجات أوزبورن (Hypothermia / Osborn J-Waves)",
    title_en: "Hypothermia (Osborn J-Waves)",
    explanation_ar: "انخفاض الحرارة الجوهري (<32°C) يسبب بطء نبض شديداً، وإطالة كل الفترات (PR, QRS, QT)، وظهور تحدّب إيجابي مميز عند نقطة J يُعرف بموجة Osborn يزداد حجمها مع انخفاض الحرارة (Marriott's 13th Ed.).",
    explanation_en: "Core hypothermia (<32°C) producing marked bradycardia, prolongation of PR/QRS/QT intervals, baseline shivering artifact, and prominent positive J-point deflections (Osborn waves) proportional to severity.",
    simple_ar: "نتوء واضح عند نهاية الـ QRS (موجة Osborn) مع بطء نبض ورعشة في الخط القاعدي نتيجة انخفاض الحرارة.",
    simple_en: "Distinct positive J-point humps (Osborn waves) with bradycardia and shivering baseline artifact.",
    key_criteria_ar: [
      "موجات Osborn (تحّدب إيجابي عند نقطة J) أوضح في الأقطاب السفلية والجانبية",
      "بطء نبض جيبي أو رجفان أذيني بطيء مع إطالة PR وQRS وQT",
      "ارتعاش في الخط القاعدي (Shivering artifact) قد يحاكي رجفاناً أذينياً",
    ],
    key_criteria_en: [
      "Prominent positive J-point deflections (Osborn waves), best in inferior/lateral leads",
      "Bradycardia or slow AFib with prolonged PR, QRS, and QT intervals",
      "Fine baseline shivering artifact mimicking atrial fibrillation",
    ],
  },
  INFERIOR_POSTEROLATERAL_MI: {
    code: "INFERIOR_POSTEROLATERAL_MI",
    title_ar: "احتشاء سفلي خلفي جانبي واسع (Inferior-Posterolateral STEMI)",
    title_en: "Inferior-Posterolateral STEMI",
    explanation_ar: "انسداد شريان تاجي كبير (غالباً RCA مسيطر أو LCx كبير) يصيب الجدار السفلي (II, III, aVF) والجانبي (V5–V6) والخلفي (انخفاض ST وR طويلة في V1–V3)، مما يرفع خطورة الصدمة القلبية وإحصار القلب.",
    explanation_en: "Large-territory occlusion (dominant RCA or large LCx) involving inferior (II, III, aVF), lateral (V5–V6), and posterior walls (V1–V3 ST depression with tall R waves), carrying elevated shock and AV-block risk.",
    simple_ar: "جلطة واسعة تشمل الجدار السفلي والخلفي والجانبي معاً — تتطلب تفعيل القسطرة الفوري ومراقبة الضغط.",
    simple_en: "Extensive inferior, posterior, and lateral STEMI requiring immediate Cath Lab activation and hemodynamic vigilance.",
    key_criteria_ar: [
      "ارتفاع ST في II وIII وaVF مع امتداد جانبي في V5–V6",
      "انخفاض ST أفقي مع موجة R طويلة في V1–V3 يدل على امتداد خلفي",
      "تقييم فوري لـ V4R لاستبعاد إصابة البطين الأيمن قبل إعطاء النيترات",
    ],
    key_criteria_en: [
      "ST elevation in II, III, aVF extending laterally to V5–V6",
      "Horizontal ST depression with tall R waves in V1–V3 (posterior extension)",
      "Obtain V4R before nitrates to exclude RV involvement",
    ],
  },
  IRREGULAR_RHYTHM_UNSPECIFIED: {
    code: "IRREGULAR_RHYTHM_UNSPECIFIED",
    title_ar: "نظم غير منتظم يحتاج تحديداً (Irregular Rhythm)",
    title_en: "Irregular Rhythm (Unspecified)",
    explanation_ar: "تباين واضح في مسافات R-R يستدعي فحص شريط إيقاع طويل في Lead II وV1 للتفريق بين الرجفان الأذيني والرفرفة بتوصيل متغير وMAT أو ضربات مبكرة متكررة.",
    explanation_en: "Marked R–R interval irregularity requiring a long Lead II/V1 rhythm strip to differentiate AFib, variable-block Flutter, MAT, or frequent ectopy.",
    simple_ar: "المسافات بين النبضات غير متساوية؛ نحتاج فحص موجات P على شريط طويل لتحديد السبب بدقة.",
    simple_en: "Uneven spacing between beats; inspect P waves on a long rhythm strip to identify the exact arrhythmia.",
    key_criteria_ar: [
      "مسافات R-R غير متساوية على طول شريط الإيقاع",
      "غياب P = رجفان أذيني؛ ≥3 أشكال P = MAT؛ موجات منشارية = رفرفة أذينية",
      "فحص الاستقرار الهيموديناميكي قبل أي تدخل دوائي",
    ],
    key_criteria_en: [
      "Variable R–R intervals across the rhythm strip",
      "Absent P waves = AFib; ≥3 P morphologies = MAT; sawtooth = Flutter",
      "Assess hemodynamic stability first",
    ],
  },
  IVCD: {
    code: "IVCD",
    title_ar: "تأخر التوصيل داخل البطين غير النوعي (Non-Specific IVCD)",
    title_en: "Non-Specific Intraventricular Conduction Delay (IVCD)",
    explanation_ar: "اتساع مركب QRS (≥110–120 ms) دون استيفاء المعايير الكلاسيكية لإحصار الحزمة اليسرى (LBBB) أو اليمنى (RBBB)؛ يعكس تليفاً عضلياً أو تضخماً أو إقفاراً أو سمية دوائية/بوتاسيوم (Marriott's 13th Ed.).",
    explanation_en: "QRS prolongation (≥110–120 ms) that does not meet classic LBBB or RBBB criteria; reflects myocardial scar, hypertrophy, ischemia, hyperkalemia, or sodium-channel blocker effect.",
    simple_ar: "مركب QRS عريض لكنه لا يطابق شكل LBBB أو RBBB الكلاسيكي؛ استبعد ارتفاع البوتاسيوم وتسمم الأدوية.",
    simple_en: "Wide QRS not fitting classic LBBB or RBBB; check for structural heart disease, hyperkalemia, or drug toxicity.",
    key_criteria_ar: [
      "عرض QRS ≥110–120 ms دون نمط LBBB أو RBBB مكتمل",
      "تغيرات ST-T ثانوية غير متسقة مع اتجاه QRS",
      "استبعاد ارتفاع البوتاسيوم وحاصرات قنوات الصوديوم (مثل TCA)",
    ],
    key_criteria_en: [
      "QRS duration ≥110–120 ms without classic LBBB or RBBB morphology",
      "Secondary discordant ST-T changes",
      "Rule out hyperkalemia and sodium-channel blocker toxicity",
    ],
  },
  LAFB: {
    code: "LAFB",
    title_ar: "إحصار الحزمة الأمامية اليسرى (LAFB)",
    title_en: "Left Anterior Fascicular Block (LAFB)",
    explanation_ar: "تأخر التوصيل في الحزمة الأمامية اليسرى يحوّل اتجاه التنبيه البطيني لأعلى ويساراً، مسبباً انحراف محور أيسر شديد (-45° إلى -90°) مع qR في I وaVL وrS عميق في II وIII وaVF وعرض QRS <120 ms (Pocket Cardiology).",
    explanation_en: "Delayed activation of the left anterior fascicle shifts ventricular depolarization superiorly and leftward: LAD (-45° to -90°), qR in I/aVL, deep rS in II/III/aVF, and QRS <120 ms (Pocket Cardiology).",
    simple_ar: "انحراف حاد للمحور نحو اليسار مع QRS ضيق — غالباً حميد منفرداً لكن مهم رصد اجتماعه مع RBBB.",
    simple_en: "Marked leftward axis shift with narrow QRS; usually benign alone, important when combined with RBBB.",
    key_criteria_ar: [
      "انحراف محور أيسر شديد (-45° إلى -90°)",
      "مركب qR في I وaVL ومركب rS عميق في II وIII وaVF (SIII > SII)",
      "عرض QRS <120 ms بعد استبعاد الجلطة السفلية",
    ],
    key_criteria_en: [
      "Marked left axis deviation (-45° to -90°)",
      "Small qR in I/aVL and deep rS in II/III/aVF (SIII > SII)",
      "QRS <120 ms after excluding inferior MI",
    ],
  },
  LEAD_REVERSAL_RA_LA: {
    code: "LEAD_REVERSAL_RA_LA",
    title_ar: "انعكاس أقطاب الذراعين (RA/LA Lead Reversal)",
    title_en: "Right Arm / Left Arm (RA/LA) Lead Reversal",
    explanation_ar: "أكثر أخطاء التوصيل شيوعاً: ينقلب Lead I بالكامل (P وQRS وT سالبة) وتصبح aVR موجبة، بينما تبقى الأقطاب الصدرية V1–V6 بتدرّج R طبيعي — مما يفرّقها فوراً عن القلب الأيمن (Goldberger's 9th Ed.).",
    explanation_en: "Most common technical ECG error: Lead I becomes globally negative (inverted P, QRS, T) and aVR becomes positive, while precordial V1–V6 show normal R-wave progression.",
    simple_ar: "خطأ شائع في تبديل سلك الذراع الأيمن بالأيسر؛ أعد التخطيط بعد تصحيح الأسلاك قبل أي تشخيص.",
    simple_en: "Swapped right and left arm electrodes; correct the leads and repeat the ECG before diagnosing.",
    key_criteria_ar: [
      "موجة P وQRS وT مقلوبة بالكامل في Lead I وموجبة في aVR",
      "تبدّل شكلي Lead II مع Lead III وتبدّل aVL مع aVR",
      "تدرّج موجة R طبيعي في V1–V6 (بعكس Dextrocardia)",
    ],
    key_criteria_en: [
      "Globally inverted P, QRS, and T in Lead I with positive aVR",
      "Lead II and III swap places; aVR and aVL swap places",
      "Normal precordial R-wave progression in V1–V6",
    ],
  },
  LMCA_OCCLUSION: {
    code: "LMCA_OCCLUSION",
    title_ar: "اشتباه انسداد الجذع الأيسر أو 3 شرايين (LMCA / 3-Vessel Pattern)",
    title_en: "Suspected Left Main (LMCA) / Severe 3-Vessel Ischemia",
    explanation_ar: "انخفاض ST واسع النطاق (≥1 مم في 6–8 أقطاب أو أكثر) مع ارتفاع ST في aVR (وغالباً V1، حيث ارتفاع aVR ≥ V1)، يشير لنقص تروية تحت الشغاف شديد وواسع النطاق (ESC 2023 ACS; Marriott's 13th Ed.).",
    explanation_en: "Diffuse ST depression (≥1 mm in ≥6–8 leads) coupled with ST elevation in aVR (and often V1, with STE aVR ≥ V1), indicating severe global subendocardial ischemia from LMCA, proximal LAD, or 3-vessel disease.",
    simple_ar: "انخفاض ST واسع في معظم الأقطاب مع ارتفاع في aVR — إنذار خطير لقصور تاجي حرج يحتاج تقييماً عاجلاً.",
    simple_en: "Widespread ST depression with ST elevation in aVR — critical high-risk ischemia requiring urgent cardiology evaluation.",
    key_criteria_ar: [
      "انخفاض ST ≥1 مم في 6 أقطاب أو أكثر (الأمامية والسفلية والجانبية)",
      "ارتفاع ST ≥1 مم في aVR (غالباً أكبر من أو يساوي ارتفاع V1)",
      "استبعاد الأسباب الثانوية الحادة (نزيف شديد، فقر دم حاد، صدمة، تسرّع شديد)",
    ],
    key_criteria_en: [
      "Diffuse ST depression ≥1 mm in ≥6 leads (inferolateral & precordial)",
      "ST elevation ≥1 mm in aVR (typically STE aVR ≥ V1)",
      "Exclude acute supply-demand mismatch (severe anemia, shock, tachyarrhythmia)",
    ],
  },
  LOW_QRS_VOLTAGE: {
    code: "LOW_QRS_VOLTAGE",
    title_ar: "انخفاض سعة مركب QRS (Low QRS Voltage)",
    title_en: "Low QRS Voltage",
    explanation_ar: "انخفاض سعة QRS عن 5 مم في جميع الأقطاب الطرفية أو عن 10 مم في جميع الصدرية؛ ينجم عن عازل حول القلب (انصباب تأموري، انتفاخ رئوي COPD، سمنة) أو مرض ارتشاحي بالعضلة مثل الداء النشواني (Amyloidosis) (Goldberger's 9th Ed.).",
    explanation_en: "QRS amplitude <5 mm in all limb leads or <10 mm in all precordial leads; caused by insulating barriers (pericardial effusion/tamponade, COPD, obesity) or infiltrative disease (cardiac amyloidosis, myocarditis).",
    simple_ar: "موجات QRS صغيرة جداً في كل الأقطاب — ابحث عن انصباب حول القلب أو COPD أو ارتشاح عضلي.",
    simple_en: "Very small QRS amplitudes across leads; check for pericardial effusion, COPD, obesity, or infiltrative cardiomyopathy.",
    key_criteria_ar: [
      "مجموع سعة QRS <5 مم في كل الأقطاب الطرفية أو <10 مم في كل الصدرية",
      "مع تسارع نبض وهبوط ضغط = اشتباه اندحاس قلبي (Tamponade)",
      "تأكد أولاً من أن معايرة الورقة قياسية (10 mm/mV وليست 5 mm/mV)",
    ],
    key_criteria_en: [
      "Total QRS amplitude <5 mm in all limb leads or <10 mm in all precordial leads",
      "Paired with tachycardia/hypotension → suspect cardiac tamponade",
      "Always verify paper gain is 10 mm/mV (not half-standard 5 mm/mV)",
    ],
  },
  LVH_STRAIN: {
    code: "LVH_STRAIN",
    title_ar: "تضخم البطين الأيسر مع إجهاد إعادة الاستقطاب (LVH with Strain)",
    title_en: "LVH with Secondary Repolarization Abnormality ('Strain')",
    explanation_ar: "سعات LVH عالية مصحوبة بانخفاض ST مائل لأسفل وانقلاب T غير متماثل (ذراع هابط بطيء وصاعد حاد) في الأقطاب الجانبية اليسرى (I, aVL, V5–V6)؛ يرتبط بزيادة خطر الفشل القلبي والقصور التاجي (Marriott's 13th Ed.).",
    explanation_en: "High LVH voltages accompanied by downsloping ST depression and asymmetric T-wave inversion (gradual downslope, steep return) in lateral leads I, aVL, V5–V6.",
    simple_ar: "تضخم بطين أيسر مع انخفاض ST وانقلاب T جانبي غير متماثل — قارن بتخطيط سابق للتفريق عن الإقفار الحاد.",
    simple_en: "LVH with lateral downsloping ST depression and asymmetric T inversion; compare with prior ECG to exclude ACS.",
    key_criteria_ar: [
      "استيفاء معايير LVH (Sokolow-Lyon ≥35 مم أو Cornell)",
      "انخفاض ST مائل لأسفل + انقلاب T غير متماثل في I وaVL وV5–V6",
      "موجة T متماثلة وعميقة مع ألم صدر ترجّح إقفاراً حاداً فوق التضخم",
    ],
    key_criteria_en: [
      "LVH voltage criteria (Sokolow-Lyon ≥35 mm or Cornell)",
      "Downsloping ST depression + asymmetric T-wave inversion in I, aVL, V5–V6",
      "Deep symmetric T inversions with chest pain suggest superimposed ACS",
    ],
  },
  MAT: {
    code: "MAT",
    title_ar: "تسارع الأذين متعدد البؤر (Multifocal Atrial Tachycardia — MAT)",
    title_en: "Multifocal Atrial Tachycardia (MAT)",
    explanation_ar: "نظم غير منتظم تماماً بمعدل >100/دقيقة مع وجود ≥3 أشكال مختلفة لموجات P في نفس القطب وفترات PR متغيرة؛ يرتبط بقوة بـ COPD ونقص الأكسجين ونقص المغنيسيوم (Marriott's 13th Ed.; Pocket Cardiology).",
    explanation_en: "Irregularly irregular tachycardia (>100 bpm) with ≥3 distinct P-wave morphologies in a single lead and variable PR intervals; strongly linked to COPD, hypoxia, and hypomagnesemia.",
    simple_ar: "تسارع غير منتظم يشبه الرجفان الأذيني لكن مع وجود 3 أشكال مختلفة لموجات P — علاجه الأساسي علاج الصدر والأكسجين والمغنيسيوم.",
    simple_en: "Irregular fast rhythm mimicking AFib but showing ≥3 distinct P-wave shapes; treat underlying lung disease, hypoxia, and Mg2+.",
    key_criteria_ar: [
      "معدل نبض >100/دقيقة مع مسافات R-R غير منتظمة تماماً",
      "وجود 3 أشكال مختلفة على الأقل لموجات P في نفس القطب مع خط قاعدي واضح بينها",
      "فترات PR وP-P متغيرة؛ الصدمة الكهربائية غير فعالة فيه",
    ],
    key_criteria_en: [
      "Heart rate >100 bpm with irregularly irregular R–R intervals",
      "≥3 distinct P-wave morphologies in the same lead with isoelectric baseline",
      "Variable PR and P–P intervals; cardioversion is ineffective",
    ],
  },
  MOBITZ_I_AV_BLOCK: {
    code: "MOBITZ_I_AV_BLOCK",
    title_ar: "إحصار موبيتز النوع الأول (Mobitz I / Wenckebach)",
    title_en: "Second-Degree AV Block — Mobitz Type I (Wenckebach)",
    explanation_ar: "إطالة تدريجية في فترة PR من ضربة لأخرى حتى تسقط ضربة (موجة P غير موصّلة)، مع تقارب تدريجي في مسافات R-R وتجمّع الضربات (Grouped beating)؛ يكون عادة في العقدة الأذينية البطينية وذو مسار حميد نسبياً (Marriott's 13th Ed.).",
    explanation_en: "Progressive PR prolongation until a P wave fails to conduct, with progressive R–R shortening and grouped beating; typically AV nodal and relatively benign compared with Mobitz II.",
    simple_ar: "فترة PR تطول تدريجياً حتى تسقط ضربة ثم تعود قصيرة — غالباً في العقدة الأذينية البطينية ومستقرة.",
    simple_en: "PR interval gradually lengthens until a beat drops, then resets — usually AV nodal and lower risk than Mobitz II.",
    key_criteria_ar: [
      "إطالة تدريجية في PR تسبق موجة P غير موصّلة (Dropped beat)",
      "أكبر زيادة في PR تكون بين أول ضربتين، ومسافة R-R تقصر تدريجياً",
      "مركب QRS ضيق في أغلب الحالات (موقع الإحصار عقدي)",
    ],
    key_criteria_en: [
      "Progressive PR lengthening culminating in a non-conducted P wave",
      "Largest PR increment occurs on beat 2; R–R intervals progressively shorten",
      "Typically narrow QRS (AV nodal level)",
    ],
  },
  PAUSES_POSSIBLE_AV_BLOCK: {
    code: "PAUSES_POSSIBLE_AV_BLOCK",
    title_ar: "توقفات النبض / اشتباه إحصار توصيل (Pauses / Possible AVB)",
    title_en: "Significant Pauses / Possible AV Block",
    explanation_ar: "فجوات ممتدة بين مركبات QRS (>2–3 ثوانٍ) قد تنتج عن توقف جيبي أو إحصار خروج جيبي أو PAC محصورة أو إحصار أذيني بطيني متقطع.",
    explanation_en: "Prolonged R–R pauses (>2–3 s) caused by sinus arrest, SA exit block, blocked PACs, or intermittent high-grade AV block.",
    simple_ar: "توقف ملحوظ في ضربات القلب لثوانٍ؛ يحتاج فحص موجات P السابقة للتوقف ومراجعة الأدوية وأعراض الدوار.",
    simple_en: "Noticeable gap between heartbeats; inspect for hidden blocked P waves, review rate-slowing drugs, and assess for syncope.",
    key_criteria_ar: [
      "فجوة R-R طويلة (>2–3 ثوانٍ) على شريط الإيقاع",
      "فحص موجة T السابقة لاستبعاد PAC غير موصّلة",
      "التوقف >3 ثوانٍ أثناء اليقظة أو مع إغماء يستلزم تقييم منظم دائم",
    ],
    key_criteria_en: [
      "Prolonged R–R gap (>2–3 seconds) on rhythm strip",
      "Inspect preceding T wave to exclude non-conducted PAC",
      "Awake pauses >3 s or syncope warrant pacemaker evaluation",
    ],
  },
  PRE_EXCITED_AFIB: {
    code: "PRE_EXCITED_AFIB",
    title_ar: "رجفان أذيني مع توصيل إضافي (Pre-excited AFib — WPW)",
    title_en: "Pre-excited Atrial Fibrillation (AFib with WPW)",
    explanation_ar: "تسرّع عريض غير منتظم تماماً وسريع جداً (قد يتجاوز 200–250/دقيقة) بتغيّر في شكل وعرض QRS من ضربة لأخرى (FBI: Fast, Broad, Irregular) نتيجة التوصيل عبر مسار إضافي؛ حاصرات العقدة الأذينية البطينية ممنوعة تماماً لأنها قد تحفّز VF (Marriott's 13th Ed.).",
    explanation_en: "Fast, broad, irregularly irregular tachycardia (often >200 bpm) with beat-to-beat QRS width/morphology variation via an accessory pathway. AV nodal blockers (adenosine, verapamil, diltiazem, beta-blockers, digoxin, amiodarone) are strictly contraindicated due to VF risk.",
    simple_ar: "طوارئ خطيرة (سريع + عريض + غير منتظم): ممنوع تماماً الأدينوزين أو الفيرباميل أو البيتا بلوكر — الصدمة المتزامنة أو البروكاييناميد.",
    simple_en: "Critical FBI rhythm (Fast, Broad, Irregular): NEVER give AV nodal blockers — use synchronized cardioversion or procainamide.",
    key_criteria_ar: [
      "ثلاثي FBI: سريع جداً (>180–250/دقيقة)، عريض QRS، وغير منتظم تماماً",
      "تغيّر في عرض وشكل QRS من ضربة لأخرى مع وجود موجات دلتا",
      "ممنوع منعاً باتاً: Adenosine وVerapamil وDiltiazem وBeta-blockers وDigoxin",
    ],
    key_criteria_en: [
      "FBI triad: Fast (>180–250 bpm), Broad QRS, Irregularly irregular",
      "Beat-to-beat variation in QRS width and morphology with delta waves",
      "Strictly AVOID AV nodal blockers (risk of precipitating VF)",
    ],
  },
  PSVT: {
    code: "PSVT",
    title_ar: "تسارع فوق بطيني انتيابي (PSVT / AVNRT / AVRT)",
    title_en: "Paroxysmal Supraventricular Tachycardia (PSVT)",
    explanation_ar: "تسرّع منتظم جداً بمركب QRS ضيق (عادة 150–220/دقيقة) يبدأ وينتهي فجأة نتيجة دائرة إعادة دخول في العقدة الأذينية البطينية (AVNRT) أو عبر مسار إضافي (AVRT) (ESC 2019 SVT; Marriott's 13th Ed.).",
    explanation_en: "Regular narrow-complex tachycardia (typically 150–220 bpm) with abrupt onset/offset caused by AVNRT or orthodromic AVRT (ESC 2019 SVT).",
    simple_ar: "ضربات سريعة ومنتظمة جداً بـ QRS ضيق؛ يُعالج بمناورات العصب الحائر (Modified Valsalva) ثم الأدينوزين إذا كان مستقراً.",
    simple_en: "Very fast, regular narrow-QRS rhythm; treat with Modified Valsalva then IV Adenosine if stable.",
    key_criteria_ar: [
      "معدل نبض منتظم جداً 150–220/دقيقة مع QRS ضيق (<120 ms)",
      "موجات P مخفية داخل QRS أو تظهر كـ pseudo-r' في V1 وpseudo-S في II/III/aVF",
      "يستجيب عادة لـ Modified Valsalva أو Adenosine 6–12 مجم وريدياً سريعاً",
    ],
    key_criteria_en: [
      "Regular rate 150–220 bpm with narrow QRS (<120 ms)",
      "P waves buried in QRS or retrograde pseudo-r' in V1 / pseudo-S in inferior leads",
      "Responds to Modified Valsalva or rapid IV Adenosine (6–12 mg)",
    ],
  },
  PULMONARY_EMBOLISM: {
    code: "PULMONARY_EMBOLISM",
    title_ar: "اشتباه جلطة رئوية / إجهاد البطين الأيمن (PE / RV Strain)",
    title_en: "Suspected Pulmonary Embolism (RV Strain Pattern)",
    explanation_ar: "ارتفاع ضغط الشريان الرئوي الحاد يظهر الأكثر شيوعاً بتسارع جيبي، وانقلاب متزامن لموجات T في الأقطاب السفلية والصدرية اليمنى (III وV1–V4)، وأحياناً نمط S1Q3T3 أو RBBB جديد (Pocket Cardiology; Goldberger's 9th Ed.).",
    explanation_en: "Acute RV pressure overload most commonly manifesting as sinus tachycardia, simultaneous T-wave inversions in inferior (III) and right precordial leads (V1–V4), and occasionally S1Q3T3 or new RBBB.",
    simple_ar: "تسارع نبض مع إجهاد بطين أيمن (انقلاب T في V1–V4 وIII أو نمط S1Q3T3) — اربطه بالأكسجين وضيق التنفس.",
    simple_en: "Sinus tachycardia with RV strain (T inversions in V1–V4 + III or S1Q3T3) — correlate with hypoxia and dyspnea.",
    key_criteria_ar: [
      "تسارع النبض الجيبي (أكثر علامة شيوعاً في الجلطة الرئوية)",
      "انقلاب موجات T في V1–V4 بالتزامن مع Lead III (إجهاد البطين الأيمن)",
      "نمط S1Q3T3 أو RBBB جديد أو انحراف محور أيمن (نوعية عالية لكن حساسيتها محدودة)",
    ],
    key_criteria_en: [
      "Sinus tachycardia (most common ECG finding in PE)",
      "Simultaneous T-wave inversions in V1–V4 and Lead III (RV strain)",
      "S1Q3T3 pattern, new RBBB, or right axis deviation",
    ],
  },
  PVC_BIGEMINY: {
    code: "PVC_BIGEMINY",
    title_ar: "التوائم البطينية الثنائية (Ventricular Bigeminy)",
    title_en: "Ventricular Bigeminy (Alternating 1:1 PVCs)",
    explanation_ar: "تعاقب منتظم لضربة جيبية طبيعية تتبعها ضربة بطينية مبكرة عريضة (PVC) بنسبة 1:1؛ قد يسبب نقصاً كاذباً في قياس النبض الطرفي ويستوجب فحص البوتاسيوم والمغنيسيوم والإقفار (Marriott's 13th Ed.).",
    explanation_en: "Regular 1:1 alternation of a normal sinus beat followed by a premature wide ventricular complex (PVC); can cause pulse deficit and warrants checking K+/Mg2+, ischemia, and structural heart disease.",
    simple_ar: "كل ضربة طبيعية يتبعها ضربة بطينية مبكرة عريضة (واحدة بواحدة) — افحص البوتاسيوم والمغنيسيوم.",
    simple_en: "Every normal beat alternates 1:1 with a premature wide PVC — check electrolytes (K+/Mg2+) and ischemia.",
    key_criteria_ar: [
      "تناوب 1:1 بين ضربة جيبية ضيقة وضربة بطينية مبكرة عريضة (QRS ≥120 ms)",
      "انقلاب T معاكس لاتجاه QRS في الضربة المبكرة مع توقف تعويضي كامل",
      "التحقق من الشوارد (K+/Mg2+) والنبض القمي مقابل الطرفي (Pulse deficit)",
    ],
    key_criteria_en: [
      "1:1 alternation of sinus beats and wide premature PVCs (≥120 ms)",
      "Discordant T wave and full compensatory pause following each PVC",
      "Assess K+/Mg2+, ischemia, and apical-radial pulse deficit",
    ],
  },
  RIGHT_ATRIAL_ENLARGEMENT: {
    code: "RIGHT_ATRIAL_ENLARGEMENT",
    title_ar: "تضخم الأذين الأيمن (Right Atrial Enlargement — P Pulmonale)",
    title_en: "Right Atrial Enlargement (P Pulmonale)",
    explanation_ar: "موجات P عالية ومدببة (≥2.5 مم) في الأقطاب السفلية (II, III, aVF) أو جزء أولي موجب مرتفع (>1.5 مم) في V1، ترتبط بأمراض الرئة المزمنة (COPD) وارتفاع ضغط الشريان الرئوي (Goldberger's 9th Ed.).",
    explanation_en: "Tall, peaked P waves (≥2.5 mm) in inferior leads (II, III, aVF) or initial positive P component >1.5 mm in V1, linked to COPD, pulmonary hypertension, and congenital right-heart lesions.",
    simple_ar: "موجة P طويلة ومدببة في Lead II (P Pulmonale) — غالباً مع أمراض الصدر المزمنة أو ارتفاع ضغط الشريان الرئوي.",
    simple_en: "Tall peaked P waves in Lead II (P pulmonale), commonly seen in COPD and pulmonary hypertension.",
    key_criteria_ar: [
      "ارتفاع موجة P ≥2.5 مم في الأقطاب السفلية (أوضح في Lead II)",
      "عرض موجة P طبيعي (<120 ms) بعكس تضخم الأذين الأيسر",
      "الجزء الموجب من P في V1 >1.5 مم، وغالباً يصحبه انحراف محور أيمن أو RVH",
    ],
    key_criteria_en: [
      "P-wave amplitude ≥2.5 mm in inferior leads (maximal in Lead II)",
      "Normal P-wave duration (<120 ms)",
      "Positive P deflection in V1 >1.5 mm, often alongside RAD or RVH",
    ],
  },
  RVH: {
    code: "RVH",
    title_ar: "تضخم البطين الأيمن (Right Ventricular Hypertrophy — RVH)",
    title_en: "Right Ventricular Hypertrophy (RVH)",
    explanation_ar: "سيطرة كهربائية للبطين الأيمن تظهر بموجة R سائدة في V1 (R/S >1 أو R ≥7 مم) مع انحراف محور أيمن (>+90°) وموجات S عميقة في V5–V6 وغالباً إجهاد ST-T في V1–V3 (Pocket Cardiology).",
    explanation_en: "Right ventricular dominance producing a dominant R wave in V1 (R/S >1 or R ≥7 mm), right axis deviation (>+90°), deep S waves in V5–V6, and often right precordial ST-T strain.",
    simple_ar: "موجة R كبيرة في V1 مع انحراف محور لليمين — استبعد الجلطة الخلفية وRBBB وWPW عند تقييم R الطويلة في V1.",
    simple_en: "Tall R wave in V1 with right axis deviation; always exclude posterior MI, RBBB, and WPW.",
    key_criteria_ar: [
      "انحراف محور أيمن (>+90° إلى +110°)",
      "موجة R سائدة في V1 (R/S >1 أو R ≥7 مم) مع موجة S عميقة في V5–V6",
      "قد يصحبه انقلاب T في V1–V3 وتضخم أذين أيمن (P pulmonale)",
    ],
    key_criteria_en: [
      "Right axis deviation (>+90°)",
      "Dominant R wave in V1 (R/S >1 or R ≥7 mm) and deep S in V5–V6",
      "Often accompanied by V1–V3 strain T inversions and P pulmonale",
    ],
  },
  RV_STEMI: {
    code: "RV_STEMI",
    title_ar: "احتشاء البطين الأيمن الحاد (Right Ventricular STEMI)",
    title_en: "Right Ventricular STEMI (RV MI)",
    explanation_ar: "يصاحب 30–50% من الجلطات السفلية (انسداد RCA قريب): ارتفاع ST في III > II، وارتفاع ST في V1 (وخاصة V4R ≥1 مم)؛ المريض يعتمد بشدة على الامتلاء الوريدي (Preload-dependent) والنيترات قد تسبب هبوط ضغط حاداً (Marriott's 13th Ed.).",
    explanation_en: "Complicates 30–50% of inferior STEMIs (proximal RCA occlusion): STE III > II, STE in V1, and STE ≥1 mm in right-sided V4R. Preload-dependent — nitrates/morphine can precipitate severe hypotension.",
    simple_ar: "جلطة في البطين الأيمن مصاحبة للجلطة السفلية — ممنوع النيترات وتُعطى سوائل وريدية بحذر مع تفعيل القسطرة.",
    simple_en: "RV infarction accompanying inferior STEMI — avoid nitrates, give cautious IV fluids, and activate Cath Lab.",
    key_criteria_ar: [
      "جلطة سفلية مع ارتفاع ST في III أكبر من II",
      "ارتفاع ST في V1 مع انخفاض ST في V2، أو ارتفاع ≥1 مم في القطب الأيمن V4R",
      "تجنّب النيترات والمورفين والمدرّات بسبب الاعتماد الشديد على Preload",
    ],
    key_criteria_en: [
      "Inferior STEMI with ST elevation in Lead III > Lead II",
      "ST elevation in V1 (with V2 depression) and ≥1 mm STE in right-sided V4R",
      "Strictly avoid nitrates/diuretics due to preload dependence",
    ],
  },
  SECOND_DEGREE_AV_BLOCK: {
    code: "SECOND_DEGREE_AV_BLOCK",
    title_ar: "إحصار أذيني بطيني من الدرجة الثانية (2nd-Degree AV Block)",
    title_en: "Second-Degree AV Block",
    explanation_ar: "بعض موجات P توصل للبطينين وبعضها يفشل في التوصيل؛ يجب التمييز بدقة بين Mobitz I (تطاول تدريجي في PR — غالباً عقدي) وMobitz II (PR ثابت ثم سقوط مفاجئ — تحت العقدة وخطير) (Marriott's 13th Ed.).",
    explanation_en: "Intermittent failure of atrial impulses to conduct to the ventricles; critically distinguish Mobitz I (progressive PR lengthening, AV nodal) from Mobitz II (fixed PR before dropped beat, infranodal).",
    simple_ar: "بعض موجات P تسقط بدون QRS بعدها — المهم التمييز بين النوع الأول (الأكثر أماناً) والثاني (الأخطر).",
    simple_en: "Some P waves fail to produce a QRS; distinguish benign Mobitz I from high-risk Mobitz II.",
    key_criteria_ar: [
      "موجات P منتظمة وبعضها غير متبوع بمركب QRS",
      "تطاول تدريجي في PR = Mobitz I؛ ثبات PR قبل السقوط = Mobitz II",
      "في إحصار 2:1 لا يمكن التمييز من PR وحده؛ عرض QRS يعطي مؤشراً قوياً لموقع الإحصار",
    ],
    key_criteria_en: [
      "Regular P waves with intermittent dropped QRS complexes",
      "Progressive PR lengthening = Mobitz I; constant PR = Mobitz II",
      "In 2:1 block, wide QRS favors infranodal (Mobitz II-like) physiology",
    ],
  },
  SGARBOSSA_POSITIVE: {
    code: "SGARBOSSA_POSITIVE",
    title_ar: "معايير سغاربوسا الإيجابية — جلطة حادة فوق LBBB (Sgarbossa Positive)",
    title_en: "Sgarbossa / Modified Sgarbossa Positive (Acute MI in LBBB)",
    explanation_ar: "وجود ارتفاع ST متوافق ≥1 مم مع QRS الموجب، أو انخفاض ST متوافق ≥1 مم في V1–V3، أو ارتفاع ST غير متوافق مفرط (نسبة ST/S ≤ -0.25 حسب Smith-Modified Sgarbossa) يؤكد جلطة حادة فوق LBBB أو منظم بطيني (Pocket Cardiology).",
    explanation_en: "Concordant ST elevation ≥1 mm, concordant ST depression ≥1 mm in V1–V3, or excessive discordant STE (ST/S ratio ≤ -0.25 per Smith-modified criteria) confirms acute coronary occlusion despite LBBB or RV pacing.",
    simple_ar: "رغم وجود LBBB، تغيّرات ST تجاوزت الحد المسموح وأكدت وجود جلطة قلبية حادة تستلزم القسطرة الفورية.",
    simple_en: "Despite LBBB, ST shifts meet Sgarbossa criteria confirming acute myocardial infarction requiring immediate Cath Lab.",
    key_criteria_ar: [
      "ارتفاع ST متوافق ≥1 مم في قطب به QRS موجب (5 نقاط)",
      "انخفاض ST متوافق ≥1 مم في V1 أو V2 أو V3 (3 نقاط)",
      "ارتفاع ST غير متوافق مفرط بنسبة ST/S ≥ 25% (Smith-Modified Sgarbossa)",
    ],
    key_criteria_en: [
      "Concordant ST elevation ≥1 mm in a lead with positive QRS (5 pts)",
      "Concordant ST depression ≥1 mm in V1, V2, or V3 (3 pts)",
      "Excessive discordant ST elevation with |ST/S| ratio ≥0.25 (Smith-modified)",
    ],
  },
  TCA_TOXICITY: {
    code: "TCA_TOXICITY",
    title_ar: "تسمم حاصرات قنوات الصوديوم / مضادات الاكتئاب (TCA Toxicity)",
    title_en: "Sodium-Channel Blocker / TCA Toxicity",
    explanation_ar: "إحصار قنوات الصوديوم السريعة يسبب اتساع QRS (>100 ms خطر تشنجات، >160 ms خطر اضطرابات نظم بطينية)، وموجة R طرفية بارزة في aVR (>3 مم أو R/S >0.7)، وانحراف محور أيمن وتسارع جيبي (Goldberger's 9th Ed.; Marriott's 13th Ed.).",
    explanation_en: "Fast sodium-channel blockade causing QRS widening (>100 ms seizure risk, >160 ms arrhythmia risk), tall terminal R wave in aVR (>3 mm or R/S >0.7), right axis shift, and sinus tachycardia.",
    simple_ar: "طوارئ تسمم: QRS واسع وموجة R عالية في aVR — العلاج الإسعافي الأساسي هو بيكربونات الصوديوم الوريدية.",
    simple_en: "Toxicology emergency: wide QRS and tall terminal R wave in aVR — treat immediately with IV Sodium Bicarbonate.",
    key_criteria_ar: [
      "اتساع QRS >100 ms (أو >160 ms مع خطورة عالية لـ VT)",
      "موجة R طرفية عالية في aVR (>3 مم) أو نسبة R/S >0.7 في aVR",
      "تسارع جيبي وانحراف محور طرفي لليمين + إطالة QTc",
    ],
    key_criteria_en: [
      "QRS duration >100 ms (>160 ms predicts ventricular arrhythmias)",
      "Terminal R wave in aVR >3 mm or R/S ratio >0.7 in aVR",
      "Sinus tachycardia, terminal right axis deviation, and QTc prolongation",
    ],
  },
  TRIFASCICULAR_BLOCK_PATTERN: {
    code: "TRIFASCICULAR_BLOCK_PATTERN",
    title_ar: "نمط الإحصار ثلاثي الحزم (Trifascicular Block Pattern)",
    title_en: "Trifascicular Block Pattern (Bifascicular + 1st° AVB)",
    explanation_ar: "اجتماع إحصار ثنائي الحزمة (RBBB + LAFB/LPFB) مع إطالة PR (إحصار درجة أولى)؛ ورغم أن التسمية شائعة فإن إطالة PR قد تكون في العقدة AV أو الحزمة الثالثة المتبقية، ويصبح عالي الخطورة إذا صاحبه إغماء (Pocket Cardiology).",
    explanation_en: "Bifascicular block (RBBB + LAFB or LPFB) plus 1st-degree AV block; reflects potential disease in the remaining fascicle and carries significant risk of complete heart block when syncope is present.",
    simple_ar: "إحصار ثنائي الحزمة مع إطالة PR — يستلزم حذراً شديداً وتقييم منظم دائم خصوصاً لو المريض أُغمي عليه.",
    simple_en: "Bifascicular block plus prolonged PR — high-priority evaluation for pacing if accompanied by syncope.",
    key_criteria_ar: [
      "معايير RBBB + انحراف محور أيسر شديد (LAFB) أو أيمن (LPFB)",
      "إطالة فترة PR >200 ms (إحصار أذيني بطيني درجة أولى)",
      "تجنّب الأدوية المبطئة للتوصيل وتقييم منظم دائم عند وجود إغماء",
    ],
    key_criteria_en: [
      "RBBB + LAFB (marked LAD) or LPFB (marked RAD)",
      "Prolonged PR interval >200 ms (1st-degree AV block)",
      "Avoid AV-blocking agents and evaluate for pacemaker if symptomatic/syncopal",
    ],
  },
  VENTRICULAR_ECTOPY: {
    code: "VENTRICULAR_ECTOPY",
    title_ar: "ضربات بطينية مبكرة (PVCs / Ventricular Ectopy)",
    title_en: "Premature Ventricular Contractions (PVCs)",
    explanation_ar: "ضربات مبكرة عريضة (QRS ≥120 ms) تنشأ من بؤرة بطينية دون موجة P سابقة، مع موجة T معاكسة لاتجاه QRS وتوقف تعويضي كامل؛ تُقيَّم حسب الأعراض والشوارد ووجود مرض قلبي بنيوي (Marriott's 13th Ed.).",
    explanation_en: "Premature wide QRS complexes (≥120 ms) arising from a ventricular focus without preceding P waves, with discordant T waves and a full compensatory pause.",
    simple_ar: "ضربات مبكرة عريضة من البطين؛ شائعة وحميدة في القلب السليم، لكن كثرتها أو تعدد أشكالها يستدعي فحص الشوارد والإقفار.",
    simple_en: "Early wide beats from the lower chambers; often benign in healthy hearts, evaluate electrolytes and ischemia if frequent.",
    key_criteria_ar: [
      "ضربة مبكرة بمركب QRS عريض (≥120 ms) دون موجة P سابقة",
      "موجة T معاكسة للاتجاه الرئيسي للـ QRS مع توقف تعويضي كامل",
      "تعدد الأشكال (Multifocal) أو ظاهرة R-on-T تزيد خطورة التسارع البطيني",
    ],
    key_criteria_en: [
      "Premature wide QRS (≥120 ms) with no preceding P wave",
      "Discordant T wave and full compensatory pause",
      "Multifocal PVCs, couplets, or R-on-T carry higher arrhythmic risk",
    ],
  },
  VENTRICULAR_TACHYCARDIA: {
    code: "VENTRICULAR_TACHYCARDIA",
    title_ar: "تسارع بطيني (Ventricular Tachycardia — VT)",
    title_en: "Ventricular Tachycardia (VT)",
    explanation_ar: "3 ضربات بطينية عريضة متتالية أو أكثر بمعدل >100/دقيقة؛ القاعدة الذهبية أن أي تسرّع عريض منتظم يُعامل كـ VT حتى يثبت العكس، ومن أقوى أدلته انفصال P عن QRS وضربات الالتقاط والاندماج (Brugada & Vereckei; Marriott's 13th Ed.).",
    explanation_en: "≥3 consecutive wide ventricular beats at >100 bpm. Any regular wide-complex tachycardia is VT until proven otherwise; AV dissociation, capture/fusion beats, and precordial concordance confirm VT.",
    simple_ar: "تسارع خطير بـ QRS عريض — لو غير مستقر أو بدون نبض: صدمة كهربائية فوراً؛ ولو مستقر: أميودارون أو تقويم متزامن.",
    simple_en: "Dangerous wide-QRS tachycardia — immediate shock if pulseless/unstable; antiarrhythmics or cardioversion if stable.",
    key_criteria_ar: [
      "تسارع منتظم عريض (QRS ≥120–140 ms) بمعدل عادة 140–220/دقيقة",
      "انفصال أذيني بطيني (AV dissociation) أو ضربات التقاط/اندماج (Capture/Fusion beats)",
      "تطابق اتجاه QRS في V1–V6 (Concordance) أو محور شمالي غربي (-90° إلى -180°)",
    ],
    key_criteria_en: [
      "Regular wide-complex tachycardia (QRS ≥120–140 ms, typically 140–220 bpm)",
      "AV dissociation, capture beats, or fusion beats (diagnostic of VT)",
      "Precordial concordance (all positive or all negative V1–V6) or extreme NW axis",
    ],
  },
  VENTRICULAR_TRIGEMINY: {
    code: "VENTRICULAR_TRIGEMINY",
    title_ar: "التوائم البطينية الثلاثية (Ventricular Trigeminy)",
    title_en: "Ventricular Trigeminy (PVC Every 3rd Beat)",
    explanation_ar: "ضربة بطينية مبكرة عريضة (PVC) تتكرر بانتظام بعد كل ضربتين جيبيتين طبيعيتين (2:1)؛ تشير لنشاط بؤري بطيني متكرر يستدعي فحص البوتاسيوم والمغنيسيوم والمنبهات وأمراض العضلة القلبية.",
    explanation_en: "A premature wide ventricular beat (PVC) occurring regularly after every two normal sinus beats; warrants evaluating electrolytes (K+/Mg2+), ischemia, stimulants, and PVC burden.",
    simple_ar: "ضربة بطينية مبكرة عريضة تظهر بانتظام بعد كل ضربتين طبيعيتين — راجع البوتاسيوم والمغنيسيوم وهولتر لو مستمرة.",
    simple_en: "Wide PVC appearing regularly after every two normal beats — check electrolytes and consider Holter burden assessment.",
    key_criteria_ar: [
      "نمط متكرر: ضربتان جيبيتان ضيقتان تليهما ضربة PVC عريضة (≥120 ms)",
      "توقف تعويضي كامل بعد كل PVC مع انقلاب T معاكس",
      "فحص الشوارد (K+/Mg2+) وتقييم عبء الـ PVCs بهولتر 24 ساعة",
    ],
    key_criteria_en: [
      "Repeating cycle of two sinus beats followed by one wide PVC (≥120 ms)",
      "Discordant T wave and full compensatory pause after each PVC",
      "Check K+/Mg2+ and evaluate 24h PVC burden if persistent",
    ],
  },
  VF_OR_ASYSTOLE: {
    code: "VF_OR_ASYSTOLE",
    title_ar: "رجفان بطيني أو توقف قلب (VF / Asystole — Code Blue)",
    title_en: "Ventricular Fibrillation (VF) or Asystole — Cardiac Arrest",
    explanation_ar: "نظم توقف قلب فوري: إما موجات عشوائية تماماً بلا QRS محدد (VF — قابل للصدمة) أو خط مستوٍ تماماً (Asystole — غير قابل للصدمة، مع التأكد من توصيل الأسلاك في قطبين) (AHA 2020 CPR/ECC).",
    explanation_en: "Immediate cardiac arrest rhythm: chaotic disorganized undulating baseline without QRS complexes (VF — shockable) or flatline (Asystole — non-shockable, verify lead attachment in ≥2 leads).",
    simple_ar: "توقف قلب (Code Blue): افحص المريض والنبض فوراً، ابدأ CPR، وصدمة فورية في VF أو أدرينالين في Asystole.",
    simple_en: "Cardiac arrest (Code Blue): check pulse immediately, start high-quality CPR, defibrillate VF, give Epinephrine.",
    key_criteria_ar: [
      "VF: نشاط كهربائي فوضوي تماماً بدون مركبات QRS مميزة — قابل للصدمة الفورية",
      "Asystole: خط كهربائي مستوٍ — تأكد من الأسلاك والمعايرة في قطبين ولا تصدم",
      "تفعيل Code Blue والبدء الفوري بإنعاش قلبي رئوي عالي الجودة (CPR)",
    ],
    key_criteria_en: [
      "VF: completely chaotic undulating waveform with no identifiable QRS (shockable)",
      "Asystole: flat isoelectric line — verify leads in 2 views, non-shockable",
      "Activate Code Blue and initiate immediate high-quality CPR",
    ],
  },
  WELLENS_SYNDROME: {
    code: "WELLENS_SYNDROME",
    title_ar: "متلازمة ويلنز — ضيق حرج في LAD القريب (Wellens Syndrome)",
    title_en: "Wellens Syndrome (Critical Proximal LAD Stenosis)",
    explanation_ar: "موجات T ثنائية الطور (النوع A) أو مقلوبة بعمق وتماثل (النوع B) في V2–V3 (وقد تمتد لـ V1–V4) تظهر غالباً أثناء هدوء ألم الصدر؛ تنذر بجلطة أمامية ضخمة وشيكة ويُمنع تماماً عمل اختبار مجهود (Marriott's 13th Ed.; Pocket Cardiology).",
    explanation_en: "Biphasic (Type A) or deeply, symmetrically inverted (Type B) T waves in V2–V3 (often V1–V4) typically recorded in a pain-free interval, predicting critical proximal LAD stenosis. Stress testing is strictly contraindicated.",
    simple_ar: "إنذار مبكر لانسداد شبه كامل في الشريان الأمامي النازل — ممنوع اختبار المجهود ويحتاج قسطرة قلبية عاجلة.",
    simple_en: "Warning sign of critical proximal LAD stenosis even when pain-free — NEVER stress test; arrange urgent angiography.",
    key_criteria_ar: [
      "النوع A: موجات T ثنائية الطور (+/-) في V2–V3؛ النوع B: انقلاب T عميق ومتماثل في V2–V3",
      "عدم وجود موجات Q مرضية أمامية مع حفاظ على تدرّج R وارتفاع ST <1 مم",
      "تاريخ حديث لألم صدر ذبحي (غالباً المريض بلا ألم لحظة التخطيط) — ممنوع Stress Test",
    ],
    key_criteria_en: [
      "Type A: biphasic (+/-) T waves in V2–V3; Type B: deep symmetric T inversions in V2–V3",
      "No pathologic precordial Q waves, preserved R progression, ST elevation <1 mm",
      "Recent anginal chest pain (often pain-free during ECG) — NEVER perform stress test",
    ],
  },
};

const ALIAS_MAP: Record<string, string> = {
  PREEXCITED_AF: "PRE_EXCITED_AFIB",
  ATRIAL_ECTOPY: "PAC_ATRIAL_ECTOPY",
  STEMI_LATERAL: "STEMI",
  STEMI_POSTERIOR: "STEMI",
  INFERIOR_POSTEROLATERAL_MI: "STEMI",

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
};

export function getEducationalPearl(
  code?: string | null,
  label?: string | null
): EcgEducationalPearl | null {
  const norm = (code || "").trim().toUpperCase();
  if (norm && PEARLS[norm]) return PEARLS[norm];
  if (norm && ALIAS_MAP[norm] && PEARLS[ALIAS_MAP[norm]]) return PEARLS[ALIAS_MAP[norm]];

  const low = (label || "").toLowerCase();
  if (low.includes("stemi") || low.includes("infarction") || low.includes("mi")) return PEARLS.STEMI;
  if (low.includes("wellens") || low.includes("winter") || low.includes("ischemia") || low.includes("nstemi")) return PEARLS.NSTEMI_ISCHEMIA;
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
