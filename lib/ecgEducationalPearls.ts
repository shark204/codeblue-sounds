/**
 * Bilingual Educational ECG Pearls displayed directly beneath the Grad-CAM Heatmap.
 * Covers all high-yield 12-lead and single-lead exam & ICU patterns (Rhythms, AV Blocks,
 * Chamber Enlargement, Bundle Branch Blocks, STEMI Wall Localization, Wellens, De Winter,
 * Sgarbossa 5/3/2, Left Main aVR, Posterior MI V1-V2 -> V7-V9, Pericarditis, WPW, Long QT).
 */

export interface EcgEducationalPearl {
  code: string;
  title_ar: string;
  title_en: string;
  explanation_ar: string;
  explanation_en: string;
  key_criteria_ar: string[];
  key_criteria_en: string[];
  pearl_ar: string;
  pearl_en: string;
}

const PEARLS: Record<string, EcgEducationalPearl> = {
  NORMAL_SINUS_RHYTHM: {
    code: "NORMAL_SINUS_RHYTHM",
    title_ar: "نظم جيبي طبيعي (Normal Sinus Rhythm)",
    title_en: "Normal Sinus Rhythm (NSR)",
    explanation_ar: "إيقاع منتظم يبدأ من العقدة الجيبية (SA Node) بمعدل 60–100 ضربة/دقيقة، مع موجة P موجبة قبل كل مركب QRS وبنفس الشكل.",
    explanation_en: "Regular rhythm originating from the SA node at 60–100 bpm, with an upright P wave preceding every QRS complex.",
    key_criteria_ar: [
      "معدل النبض: 60–100 ضربة/دقيقة (3–5 مربعات كبيرة بين R-R)",
      "مسافة PR طبيعية: 120–200 ms (3–5 مربعات صغيرة)",
      "مركب QRS ضيق < 120 ms (< 3 مربعات صغيرة)",
    ],
    key_criteria_en: [
      "Rate: 60–100 bpm (3–5 large boxes between R-R)",
      "Normal PR interval: 120–200 ms (3–5 small squares)",
      "Narrow QRS < 120 ms (< 3 small squares)",
    ],
    pearl_ar: "تذكّر قاعدة الطوارئ: التخطيط الطبيعي لا ينفي الذبحة الصدرية (Normal ECG does NOT exclude ischemia) — أعد التخطيط خلال 15–30 دقيقة مع استمرار ألم الصدر.",
    pearl_en: "ED Golden Rule: A normal ECG does NOT exclude acute coronary ischemia — repeat serial ECGs in 15–30 min if anginal pain persists.",
  },

  STEMI: {
    code: "STEMI",
    title_ar: "احتشاء عضلة القلب بارتفاع ST (STEMI) وتوطين الجدار",
    title_en: "ST-Elevation Myocardial Infarction (STEMI) & Wall Localization",
    explanation_ar: "ارتفاع قطعة ST في اتجاهين متجاورين أو أكثر لنفس الجدار، وغالباً يصحبه انخفاض مقابل (Reciprocal ST depression) في الجدار المقابل.",
    explanation_en: "ST-segment elevation in ≥2 contiguous leads of the same anatomical territory, frequently accompanied by reciprocal ST depression.",
    key_criteria_ar: [
      "العتبة: ارتفاع ST ≥ 1 mm في اتجاهين متجاورين (في V2–V3: ≥ 2 mm للرجال > 40، ≥ 2.5 mm < 40، ≥ 1.5 mm للنساء)",
      "Septal: V1–V2 (LAD) | Anterior: V3–V4 (LAD) | Lateral: I, aVL, V5–V6 (LCx)",
      "Inferior: II, III, aVF (RCA) مع Reciprocal STD في I, aVL",
      "Posterior STEMI: انخفاض ST معزول ≥ 0.5 mm في V1–V2 → اطلب اتجاهات خلفية V7–V9 فوراً",
    ],
    key_criteria_en: [
      "Threshold: STE ≥ 1 mm in ≥2 contiguous leads (V2–V3: ≥ 2 mm men >40, ≥ 2.5 mm men <40, ≥ 1.5 mm women)",
      "Septal: V1–V2 (LAD) | Anterior: V3–V4 (LAD) | Lateral: I, aVL, V5–V6 (LCx)",
      "Inferior: II, III, aVF (RCA) with reciprocal STD in I, aVL",
      "Posterior STEMI: isolated STD ≥ 0.5 mm in V1–V2 → obtain posterior leads V7–V9 immediately",
    ],
    pearl_ar: "في الـ Inferior STEMI افحص دائماً V4R لاستبعاد احتشاء البطين الأيمن (RV MI) قبل إعطاء النترات، ولا تنسَ مكافئات STEMI: De Winter وWellens وaVR STE.",
    pearl_en: "In Inferior STEMI, always check V4R for RV infarction before nitrates, and watch for STEMI equivalents (De Winter, Wellens, Left Main aVR STE).",
  },

  NSTEMI_ISCHEMIA: {
    code: "NSTEMI_ISCHEMIA",
    title_ar: "نقص التروية القلبية (Ischemia / NSTEMI) ومكافئات LAD",
    title_en: "Myocardial Ischemia / NSTEMI & High-Risk LAD Equivalents",
    explanation_ar: "انخفاض قطعة ST أو انقلاب موجة T في اتجاهين متجاورين يدل على نقص تروية تحت الشغاف أو انسداد حرج في الشرايين التاجية.",
    explanation_en: "Horizontal/downsloping ST depression or T-wave inversion in ≥2 contiguous leads indicating subendocardial ischemia or critical stenosis.",
    key_criteria_ar: [
      "Wellens Type A: موجة T ثنائية الطور (Biphasic) في V2–V3 | Type B: موجة T مقلوبة بعمق في V2–V3 → تضيق حرج في LAD الداني",
      "De Winter Syndrome: انخفاض ST صاعد > 1 mm عند نقطة J + موجة T طويلة متماثلة في V1–V6 → انسداد كامل في LAD",
      "Left Main / MVD: ارتفاع ST في aVR مع انخفاض ST منتشر في ≥ 6 اتجاهات",
    ],
    key_criteria_en: [
      "Wellens Type A (biphasic T) & Type B (deeply inverted T) in V2–V3 → critical proximal LAD stenosis",
      "De Winter: upsloping ST depression > 1 mm at J-point + tall symmetrical T waves in precordial leads → total LAD occlusion",
      "Left Main / MVD: ST elevation in aVR + diffuse ST depression in ≥ 6 leads",
    ],
    pearl_ar: "ممنوع منعاً باتاً عمل اختبار مجهود (Stress Test) لمريض Wellens لأنه معرض لاحتشاء أمامي واسع مفاجئ — يحتاج قسطرة قلبية.",
    pearl_en: "Never perform a stress test in Wellens syndrome due to high risk of sudden extensive anterior MI — arrange urgent angiography.",
  },

  ATRIAL_FIBRILLATION: {
    code: "ATRIAL_FIBRILLATION",
    title_ar: "الرجفان الأذيني (Atrial Fibrillation)",
    title_en: "Atrial Fibrillation (AFib)",
    explanation_ar: "إيقاع غير منتظم على الإطلاق (Irregularly Irregular) مع غياب موجات P الواضحة واستبدالها بخط أساسي مرتجف (Fibrillatory f-waves).",
    explanation_en: "Irregularly irregular rhythm with absent discrete P waves, replaced by chaotic baseline fibrillatory (f) waves.",
    key_criteria_ar: [
      "مسافات R-R غير منتظمة بشكل عشوائي تماماً",
      "غياب تام لموجات P المنتظمة",
      "مركب QRS ضيق عادةً (إلا في وجود BBB أو Pre-excitation مثل WPW)",
    ],
    key_criteria_en: [
      "Irregularly irregular R-R intervals",
      "No discrete P waves; chaotic fibrillatory baseline",
      "Usually narrow QRS unless aberrant conduction (BBB) or WPW pre-excitation",
    ],
    pearl_ar: "تحذير حرج: لو رأيت AFib سريع جداً مع QRS عريض متفاوت العرض (AF with Pre-excitation / WPW)، تجنّب حاصرات العقدة AV (Adenosine/Verapamil/Digoxin) لأنها قد تتحول إلى VF.",
    pearl_en: "Critical pitfall: Rapid irregular wide-complex tachycardia suggests pre-excited AF (WPW) — avoid AV nodal blockers (adenosine, verapamil, digoxin).",
  },

  ATRIAL_FLUTTER: {
    code: "ATRIAL_FLUTTER",
    title_ar: "الرفرفة الأذينية — أسنان المنشار (Atrial Flutter)",
    title_en: "Atrial Flutter (Sawtooth Pattern)",
    explanation_ar: "موجات رفرفة أذينية منتظمة تشبه أسنان المنشار (Sawtooth F-waves) بمعدل أذيني ~300/دقيقة، غالباً بتوصيل 2:1 (نبض بطيني ~150) أو 3:1 (~100).",
    explanation_en: "Regular sawtooth atrial flutter (F) waves at ~300 bpm, typically conducted with 2:1 (~150 bpm) or 3:1 (~100 bpm) AV block.",
    key_criteria_ar: [
      "موجات أسنان المنشار (Sawtooth) واضحة خاصة في II, III, aVF و V1",
      "لا يوجد خط أفقي مستوٍ (Isoelectric baseline) بين موجات F",
      "قاعدة سريعة: أي تسرع قلبي منتظم بـ QRS ضيق ومعدل ≈ 150 bpm فكّر في Flutter 2:1",
    ],
    key_criteria_en: [
      "Classic sawtooth F-waves best seen in II, III, aVF, and V1",
      "Absent flat isoelectric baseline between flutter waves",
      "Quick rule: Regular narrow-complex tachycardia at ~150 bpm → suspect 2:1 Atrial Flutter",
    ],
    pearl_ar: "مناورة Vagal أو Adenosine تكشف أسنان المنشار بوضوح مؤقتاً عبر إبطاء التوصيل في العقدة AV بدون إنهاء الرفرفة نفسها.",
    pearl_en: "Vagal maneuvers or adenosine transiently increase AV block to unmask underlying sawtooth flutter waves.",
  },

  SVT_NARROW: {
    code: "SVT_NARROW",
    title_ar: "تسرع القلب فوق البطيني (SVT)",
    title_en: "Supraventricular Tachycardia (SVT)",
    explanation_ar: "تسرع قلبي منتظم وسريع جداً (عادة 150–250 ضربة/دقيقة) بمركب QRS ضيق وموجات P غير مرئية أو مدفونة داخل QRS/T.",
    explanation_en: "Rapid, regular narrow-complex tachycardia (typically 150–250 bpm) with hidden or retrograde P waves.",
    key_criteria_ar: [
      "معدل نبض سريع جداً (> 150 bpm) ومنتظم تماماً",
      "مركب QRS ضيق (< 120 ms)",
      "موجات P غالباً مخفية داخل الـ QRS أو تظهر كـ Pseudo-R' في V1",
    ],
    key_criteria_en: [
      "Very fast (> 150 bpm), strictly regular rhythm",
      "Narrow QRS complex (< 120 ms)",
      "P waves buried in QRS or retrograde (pseudo-R' in V1)",
    ],
    pearl_ar: "الخط الأول للمريض المستقر: Modified Valsalva ثم Adenosine 6 mg سريعاً، وللمريض غير المستقر (هبوط ضغط/ألم صدر/تغير وعي): صدمة كهربائية متزامنة (Synchronized Cardioversion).",
    pearl_en: "Stable patient: Modified Valsalva → rapid IV Adenosine; unstable patient → immediate synchronized cardioversion.",
  },

  VT_MONOMORPHIC: {
    code: "VT_MONOMORPHIC",
    title_ar: "تسرع القلب البطيني أحادي الشكل (Monomorphic VT)",
    title_en: "Monomorphic Ventricular Tachycardia (VT)",
    explanation_ar: "تسرع قلبي منتظم بمركبات QRS عريضة (> 120 ms) متشابهة الشكل ناتجة عن بؤرة بطينية.",
    explanation_en: "Regular wide-complex tachycardia (QRS > 120 ms) with uniform beat-to-beat morphology originating in the ventricles.",
    key_criteria_ar: [
      "مركب QRS عريض جداً (> 120–140 ms) وبشكل موحد متكرر",
      "معدل سريع (> 120–200 bpm) ومنتظم",
      "وجود AV dissociation أو Capture/Fusion beats يؤكد VT بنسبة 100%",
    ],
    key_criteria_en: [
      "Wide QRS (> 120–140 ms) with uniform morphology",
      "Fast regular rate (120–250 bpm)",
      "AV dissociation, capture beats, or fusion beats confirm VT",
    ],
    pearl_ar: "قاعدة الأمان الذهبية: أي تسرع قلبي بمركب QRS عريض يُعامل كـ VT حتى يثبت العكس. بدون نبض = إنعاش وصدمة غير متزامنة (Defibrillation) فوراً.",
    pearl_en: "Safety rule: Treat every regular wide-complex tachycardia as VT until proven otherwise. Pulseless VT = immediate defibrillation + CPR.",
  },

  VF_OR_POLYMORPHIC_VT: {
    code: "VF_OR_POLYMORPHIC_VT",
    title_ar: "الرجفان البطيني / تورساد دي بوانت (VF / Torsades de Pointes)",
    title_en: "Ventricular Fibrillation (Coarse/Fine VF) & Torsades de Pointes",
    explanation_ar: "نشاط كهربائي بطيني فوضوي قاتل بدون مركبات QRS منتظمة (VF)، أو تسرع بطيني متغير المحور يلتف حول الخط الأساسي (Torsades).",
    explanation_en: "Chaotic lethal ventricular activity without organized QRS complexes (VF), or twisting-axis polymorphic VT around the baseline (Torsades).",
    key_criteria_ar: [
      "Coarse VF: موجات فوضوية عالية السعة | Fine VF: موجات فوضوية منخفضة السعة",
      "Torsades de Pointes: موجات QRS عريضة تتغير سعتها ومحورها بشكل مغزلي مع تطاول QT",
      "حالة توقف قلب (Cardiac Arrest) تستوجب صدمة فورية",
    ],
    key_criteria_en: [
      "Coarse vs Fine VF: disorganized undulating waves with zero effective cardiac output",
      "Torsades de Pointes: spindle-shaped polymorphic VT twisting around the isoelectric line (long QT)",
      "Immediate cardiac arrest rhythm",
    ],
    pearl_ar: "في Torsades de Pointes العلاج النوعي هو Magnesium Sulfate 2g IV حتى لو كان المغنيسيوم بالدم طبيعياً، مع الصدمة الفورية عند عدم الاستقرار.",
    pearl_en: "In Torsades de Pointes, give IV Magnesium Sulfate 2 g immediately (even if serum Mg is normal) and defibrillate if unstable/pulseless.",
  },

  BRADYCARDIA: {
    code: "BRADYCARDIA",
    title_ar: "بطء القلب الجيبي / النظم الوصلي (Sinus Bradycardia / Nodal)",
    title_en: "Sinus Bradycardia & Junctional (Nodal) Rhythm",
    explanation_ar: "معدل نبض أقل من 60 ضربة/دقيقة؛ يكون جيبياً إذا سبقت كل QRS موجة P طبيعية، أو وصلياً (Nodal) عند غياب P أو انقلابها مع QRS ضيق بمعدل 40–60.",
    explanation_en: "Heart rate < 60 bpm; Sinus Bradycardia has upright P waves with normal PR, while Junctional/Nodal rhythm lacks upright P waves at 40–60 bpm.",
    key_criteria_ar: [
      "Sinus Bradycardia: منتظم، HR < 60 bpm، ومسافة PR طبيعية (120–200 ms)",
      "Nodal / Junctional Rhythm: QRS ضيق منتظم (40–60 bpm) مع غياب P أو P مقلوبة",
      "تأكّد دائماً من استبعاد AV Block وفرط البوتاسيوم وتأثير حاصرات بيتا",
    ],
    key_criteria_en: [
      "Sinus Bradycardia: regular HR < 60 bpm with normal upright P and PR 120–200 ms",
      "Junctional/Nodal rhythm: regular narrow QRS (40–60 bpm) with absent or inverted P waves",
      "Always rule out AV block, hyperkalemia, inferior MI, and beta-blocker toxicity",
    ],
    pearl_ar: "في الرياضيين الأصحاء قد يكون HR 45–55 طبيعياً تماماً بدون أعراض — العلاج (Atropine / Pacing) فقط عند وجود أعراض نقص تروية أو هبوط ضغط.",
    pearl_en: "Asymptomatic bradycardia (45–55 bpm) is benign in athletes; treat with atropine/pacing only when symptomatic or hypotensive.",
  },

  FIRST_DEGREE_AV_BLOCK: {
    code: "FIRST_DEGREE_AV_BLOCK",
    title_ar: "إحصار أذيني بطيني من الدرجة الأولى (1st-Degree AV Block)",
    title_en: "First-Degree AV Block",
    explanation_ar: "تأخر ثابت في التوصيل عبر العقدة الأذينية البطينية مع وصول كل ضربة أذينية إلى البطين (لا توجد ضربات ساقطة).",
    explanation_en: "Constant conduction delay through the AV node where every atrial impulse still conducts to the ventricles (no dropped beats).",
    key_criteria_ar: [
      "مسافة PR أطول من 200 ms (> مربع كبير واحد / 5 مربعات صغيرة)",
      "مسافة PR ثابتة في كل الضربات",
      "كل موجة P يتبعها مركب QRS (نسبة 1:1)",
    ],
    key_criteria_en: [
      "PR interval > 200 ms (> 1 large box / 5 small squares)",
      "PR interval remains constant from beat to beat",
      "Every P wave is followed by a QRS (1:1 conduction)",
    ],
    pearl_ar: "عادةً حميد ولا يحتاج منظم ضربات، لكن راقب تطوره لدرجة أعلى خاصة في الاحتشاء السفلي (Inferior MI) أو مع أدوية تبطئ العقدة AV.",
    pearl_en: "Usually benign and requires no pacing, but monitor for progression in inferior MI or AV-nodal blocking therapy.",
  },

  HIGH_GRADE_OR_2_TO_1_AV_BLOCK: {
    code: "HIGH_GRADE_OR_2_TO_1_AV_BLOCK",
    title_ar: "إحصار أذيني بطيني من الدرجة الثانية والثالثة (2nd & 3rd-Degree AV Block)",
    title_en: "Second-Degree (Mobitz I/II) & Third-Degree (Complete) AV Block",
    explanation_ar: "فشل جزئي (Mobitz I/II) أو كامل (3rd Degree) في وصول الإشارات الأذينية إلى البطينين مما يسبب بطء قلب خطير.",
    explanation_en: "Intermittent (Mobitz I/II) or complete (3rd-degree) failure of atrial impulses to reach the ventricles.",
    key_criteria_ar: [
      "Mobitz I (Wenckebach): تطاول تدريجي في PR ثم سقوط ضربة (Dropped QRS)",
      "Mobitz II: مسافة PR ثابتة تماماً ثم سقوط مفاجئ لمركب QRS (خطير!)",
      "3rd-Degree (Complete HB): انفصال تام (AV Dissociation) — الأذين (P-P) والبطين (R-R) يعمل كل منهما بشكل مستقل تماماً",
    ],
    key_criteria_en: [
      "Mobitz I (Wenckebach): progressive PR prolongation until a dropped QRS",
      "Mobitz II: constant PR interval followed by sudden unexpected dropped QRS (high risk!)",
      "3rd-Degree (Complete HB): complete AV dissociation — regular P-P and regular R-R marching independently",
    ],
    pearl_ar: "Mobitz II والدرجة الثالثة (Complete Heart Block) حالتان حرجتان معرضتان للتوقف المفاجئ (Asystole) وتحتاجان تحضير Transcutaneous Pacing فوراً.",
    pearl_en: "Mobitz II and 3rd-degree AV block carry high risk of sudden asystole — place transcutaneous pacing pads immediately.",
  },

  RBBB: {
    code: "RBBB",
    title_ar: "إحصار الغصن الأيمن — قاعدة MaRRoW (RBBB)",
    title_en: "Right Bundle Branch Block (RBBB — MaRRoW)",
    explanation_ar: "الجزء الأول من مركب QRS يكون طبيعياً، بينما يتأخر تنبيه البطين الأيمن في النصف الثاني من QRS ليظهر بشكل حرف M في V1 و W في V6.",
    explanation_en: "Initial QRS depolarization is normal, followed by delayed right ventricular activation creating an M-pattern in V1 and slurred S in V6.",
    key_criteria_ar: [
      "مركب QRS عريض ≥ 120 ms (أو 100–119 ms في Incomplete RBBB)",
      "في V1: شكل rSR' أو حرف 'M' (أذنا الأرنب)",
      "في V6 و I: موجة S عريضة ومجرورة (Slurred S) تشبه 'W'",
    ],
    key_criteria_en: [
      "Wide QRS ≥ 120 ms (100–119 ms = incomplete RBBB)",
      "V1: rSR' or M-shaped complex ('rabbit ears')",
      "V6 & Lead I: broad slurred S wave ('W' pattern)",
    ],
    pearl_ar: "تذكّر كلمة MaRRoW: حرف M في V1 وحرف W في V6 = RBBB. ولا يمنع RBBB تشخيص الـ STEMI لأن ارتفاع ST يظل واضحاً.",
    pearl_en: "Mnemonic MaRRoW: M in V1, W in V6 = RBBB. Unlike LBBB, RBBB does NOT mask classic STEMI criteria.",
  },

  LBBB: {
    code: "LBBB",
    title_ar: "إحصار الغصن الأيسر — قاعدة WiLLiaM ومعايير Sgarbossa (LBBB)",
    title_en: "Left Bundle Branch Block (LBBB — WiLLiaM & Sgarbossa)",
    explanation_ar: "مركب QRS يكون غير طبيعي وعريضاً من البداية (≥ 120 ms) مع شكل W عميق في V1 وموجة R عريضة مشقوقة (M) بدون موجة q في V6.",
    explanation_en: "QRS is abnormal from onset (≥ 120 ms) with deep QS/rS ('W') in V1 and broad notched R ('M') with absent q wave in V6.",
    key_criteria_ar: [
      "في V1: موجة QS أو rS عميقة (شكل W) | في V6: موجة R عريضة بدون q (شكل M)",
      "معايير Sgarbossa لتشخيص MI داخل LBBB (مجموع ≥ 3 نقاط = إيجابي):",
      "1) Concordant ST elevation ≥ 1 mm في أي اتجاه بـ QRS موجب (5 نقاط)",
      "2) Concordant ST depression ≥ 1 mm في V1–V3 (3 نقاط) | 3) Discordant STE ≥ 5 mm (نقطتان)",
    ],
    key_criteria_en: [
      "V1: deep QS/rS ('W') | V6: broad notched R wave with no q wave ('M')",
      "Sgarbossa Criteria for MI in LBBB (score ≥ 3 = positive):",
      "1) Concordant STE ≥ 1 mm in any lead with positive QRS (5 pts)",
      "2) Concordant STD ≥ 1 mm in V1–V3 (3 pts) | 3) Excessively discordant STE ≥ 5 mm (2 pts)",
    ],
    pearl_ar: "قارن دائماً بتخطيط قديم للمريض عند ظهور LBBB جديد مع ألم صدر، وطبّق معايير Sgarbossa (5 / 3 / 2) لعدم تفويت الجلطة.",
    pearl_en: "Always compare with a prior ECG and apply Sgarbossa (5 / 3 / 2 points) or Smith-modified ST/S ratio ≤ -0.25 in suspected ACS.",
  },

  LVH: {
    code: "LVH",
    title_ar: "تضخم البطين الأيسر والأيمن (LVH / RVH)",
    title_en: "Ventricular Hypertrophy (LVH & RVH)",
    explanation_ar: "زيادة سمك جدار البطين الأيسر تعطي فولتية QRS عالية جداً (مبالغة في التدرج الطبيعي من V1 إلى V6)، بينما تضخم البطين الأيمن يعكس التدرج بـ R طويلة في V1.",
    explanation_en: "LVH exaggerates normal R-wave progression with high precordial voltage, while RVH reverses progression with a dominant tall R wave in V1.",
    key_criteria_ar: [
      "معيار Sokolow-Lyon للـ LVH: عمق S في V1/V2 + طول R في V5/V6 ≥ 35 mm (7 مربعات كبيرة)",
      "غالباً يصاحب LVH نمط إجهاد (LV Strain): انخفاض ST وانقلاب T غير متماثل في I, aVL, V5–V6",
      "RVH: موجة R طويلة مسيطرة في V1 (R/S > 1) مع انحراف المحور لليمين (RAD)",
    ],
    key_criteria_en: [
      "Sokolow-Lyon LVH: S in V1 (or V2) + R in V5 (or V6) ≥ 35 mm (7 large boxes)",
      "LV Strain pattern: asymmetric ST depression + T-wave inversion in I, aVL, V5–V6",
      "RVH: dominant tall R in V1 (R/S > 1) + right axis deviation",
    ],
    pearl_ar: "تضخم الأذينين غالباً يرافق تضخم البطينين: P pulmonale (> 2.5 مربع صغير طولاً = RAE) و P mitrale (شكل M > 2.5 مربع صغير عرضاً = LAE).",
    pearl_en: "Watch for coexisting atrial enlargement: P pulmonale (> 2.5 mm tall = RAE) and P mitrale (M-shaped > 2.5 small squares wide = LAE).",
  },

  ACUTE_PERICARDITIS: {
    code: "ACUTE_PERICARDITIS",
    title_ar: "التهاب التامور الحاد (Acute Pericarditis)",
    title_en: "Acute Pericarditis",
    explanation_ar: "ارتفاع مقعّر منتشر في قطعة ST (Diffuse Concave STE) يشمل معظم الاتجاهات بدون التقيد بجدار شريان واحد، مع انخفاض قطعة PR.",
    explanation_en: "Diffuse concave-upward ST elevation across multiple territories (not confined to one coronary artery) with PR-segment depression.",
    key_criteria_ar: [
      "ارتفاع ST مقعّر (شبه الوجه المبتسم) منتشر في معظم الاتجاهات (ما عدا aVR و V1)",
      "انخفاض قطعة PR (PR Depression) — علامة نوعية جداً مع ارتفاع PR في aVR",
      "غياب التغيرات المقابلة (No reciprocal ST depression) بعكس الـ STEMI",
    ],
    key_criteria_en: [
      "Diffuse concave ('saddle-shaped') ST elevation in most leads (except aVR/V1)",
      "PR-segment depression (with PR elevation in aVR)",
      "No reciprocal ST depression (key differentiator from STEMI)",
    ],
    pearl_ar: "إذا وجدت انخفاض ST مقابل في أي اتجاه غير aVR و V1، فالغالب أنه STEMI وليس التهاب تامور!",
    pearl_en: "If true reciprocal ST depression is present outside aVR/V1, assume STEMI rather than pericarditis.",
  },

  WPW_PATTERN: {
    code: "WPW_PATTERN",
    title_ar: "متلازمة وولف باركنسون وايت (WPW Pre-excitation)",
    title_en: "Wolff-Parkinson-White (WPW) Pattern",
    explanation_ar: "وجود مسار توصيل إضافي (Bundle of Kent) ينقل الإشارة مبكراً للبطين فيُقصّر مسافة PR ويصنع موجة دلتا (Delta Wave) المائلة.",
    explanation_en: "Accessory pathway (Bundle of Kent) causes premature ventricular activation, producing a short PR and slurred QRS upstroke (delta wave).",
    key_criteria_ar: [
      "مسافة PR قصيرة < 120 ms (< 3 مربعات صغيرة)",
      "موجة Delta: صعود مائل بطيء في بداية QRS",
      "مركب QRS عريض نسبياً (> 110–120 ms) مع تغيرات ST/T ثانوية قد تحاكي MI",
    ],
    key_criteria_en: [
      "Short PR interval < 120 ms (< 3 small squares)",
      "Slurred QRS upstroke (Delta wave)",
      "Widened QRS (> 110–120 ms) with secondary ST-T changes that can mimic MI",
    ],
    pearl_ar: "في حالة عدم وجود تسارع نبض يكون WPW Pattern تنبيهاً عاجلاً (وليس STEMI)، أما مع AFib سريع فيصبح حالة طوارئ حرجة.",
    pearl_en: "Isolated WPW in sinus rhythm is not an acute MI, but pre-excited AFib is a life-threatening emergency.",
  },

  LONG_QT: {
    code: "LONG_QT",
    title_ar: "تطاول فترة QT (Prolonged QT / QTc)",
    title_en: "Prolonged QT / QTc Interval",
    explanation_ar: "تأخر إعادة استقطاب البطينين (QTc > 450 ms للرجال أو > 460 ms للنساء، وحرج فوق 500 ms) مما يرفع خطر Torsades de Pointes.",
    explanation_en: "Delayed ventricular repolarization (QTc > 450 ms men, > 460 ms women; critical > 500 ms) predisposing to Torsades de Pointes.",
    key_criteria_ar: [
      "قاعدة سريعة بالعين: إذا تجاوزت نهاية موجة T منتصف المسافة بين R-R فغالباً QT متطاول",
      "العتبة الحرجة: QTc ≥ 500 ms تستدعي تصحيح البوتاسيوم والمغنيسيوم وإيقاف الأدوية المسببة",
    ],
    key_criteria_en: [
      "Visual screen: QT > half the R-R interval suggests prolongation",
      "Critical threshold: QTc ≥ 500 ms — correct K+/Mg2+ and stop QT-prolonging drugs",
    ],
    pearl_ar: "تذكّر تصحيح QTc بمعادلة Fridericia عند تسرع أو بطء النبض، وتصحيح Bogossian عند اتساع QRS لتجنب القراءات الكاذبة.",
    pearl_en: "Use Fridericia correction at extreme heart rates and Bogossian adjustment in wide QRS to avoid false QT alarms.",
  },
};

const ALIAS_MAP: Record<string, string> = {
  ANTERIOR_SEPTAL_MI: "STEMI",
  INFERIOR_POSTERIOR_MI: "STEMI",
  LATERAL_MI: "STEMI",
  STEMI_ANTERIOR: "STEMI",
  STEMI_INFERIOR: "STEMI",
  POSTERIOR_STEMI: "STEMI",
  SINUS_TACHYCARDIA: "SVT_NARROW",
  TACHYCARDIA_UNSPECIFIED: "SVT_NARROW",
  SVT_TACHYCARDIA: "SVT_NARROW",
  SINUS_BRADYCARDIA: "BRADYCARDIA",
  JUNCTIONAL_RHYTHM: "BRADYCARDIA",
  HIGH_GRADE_AV_BLOCK: "HIGH_GRADE_OR_2_TO_1_AV_BLOCK",
  COMPLETE_HEART_BLOCK: "HIGH_GRADE_OR_2_TO_1_AV_BLOCK",
  MOBITZ_II_AV_BLOCK: "HIGH_GRADE_OR_2_TO_1_AV_BLOCK",
  MOBITZ_I_WENCKEBACH: "HIGH_GRADE_OR_2_TO_1_AV_BLOCK",
  LVH_RVH: "LVH",
  LAFB_LPFB: "RBBB",
  WPW_PREEXCITATION: "WPW_PATTERN",
  LONG_QT_CRITICAL: "LONG_QT",
  LONG_QT_OR_ECTOPY: "LONG_QT",
  TORSADES_DE_POINTES: "VF_OR_POLYMORPHIC_VT",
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
  if (low.includes("1st") || low.includes("first")) return PEARLS.FIRST_DEGREE_AV_BLOCK;
  if (low.includes("av block") || low.includes("mobitz") || low.includes("complete heart")) return PEARLS.HIGH_GRADE_OR_2_TO_1_AV_BLOCK;
  if (low.includes("rbbb")) return PEARLS.RBBB;
  if (low.includes("lbbb")) return PEARLS.LBBB;
  if (low.includes("lvh") || low.includes("rvh") || low.includes("hypertrophy")) return PEARLS.LVH;
  if (low.includes("pericarditis")) return PEARLS.ACUTE_PERICARDITIS;
  if (low.includes("wpw")) return PEARLS.WPW_PATTERN;
  if (low.includes("qt")) return PEARLS.LONG_QT;
  if (low.includes("brady") || low.includes("nodal") || low.includes("junctional")) return PEARLS.BRADYCARDIA;
  if (low.includes("normal sinus")) return PEARLS.NORMAL_SINUS_RHYTHM;
  return null;
}
