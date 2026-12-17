/**
 * Bilingual (English + Medical Arabic) Textbook-Grade ECG Clinical Knowledge Library
 * Covers all 18 DenseNet121 v2 classes + Bifascicular / "Trifascicular" composite syndromes,
 * with dedicated Investigations (Inv) and Treatment (TTT) for floating bedside panels.
 */

export interface EcgClinicalEntry {
  title_en: string;
  title_ar: string;
  explanation_en: string;
  explanation_ar: string;
  inv_en: string;
  inv_ar: string;
  ttt_en: string;
  ttt_ar: string;
  /** Legacy alias kept equal to ttt for backward compatibility */
  action_en: string;
  action_ar: string;
}

type RawEntry = Omit<EcgClinicalEntry, "action_en" | "action_ar">;

function mk(e: RawEntry): EcgClinicalEntry {
  return { ...e, action_en: e.ttt_en, action_ar: e.ttt_ar };
}

export const ECG_CLINICAL_LIBRARY: Record<string, EcgClinicalEntry> = {
  NORMAL_SINUS_RHYTHM: mk({
    title_en: "No Confirmed Abnormality Detected (Apparent Sinus Pattern)",
    title_ar: "لا توجد نتيجة غير طبيعية مؤكدة (نمط جيبي ظاهري)",
    explanation_en: "Regular SA-node rhythm (60–100 bpm) with upright P waves in I, II, aVF (inverted in aVR), constant PR (120–200 ms), and narrow QRS (<120 ms) without acute ischemic ST-T shifts.",
    explanation_ar: "نظم جيبي منتظم (60–100 نبضة/دقيقة) مع موجات P موجبة في I وII وaVF (ومقلوبة في aVR)، وفترة PR ثابتة (120–200 مللي ثانية)، وQRS ضيق (<120 مللي ثانية) دون تغيرات إقفارية حادة.",
    inv_en: "If chest pain persists, do NOT rely on one normal ECG: repeat serial ECGs every 15–30 min, order high-sensitivity Troponin (0h/1h or 0h/3h), CBC, BMP, and Chest X-ray as clinically indicated.",
    inv_ar: "إذا استمر ألم الصدر لا تعتمد على تخطيط واحد طبيعي: أعد الـ ECG كل 15–30 دقيقة، واطلب تروبونين عالي الحساسية متسلسل، وصورة دم، وشوارد، وأشعة صدر حسب الحالة.",
    ttt_en: "No acute arrhythmia intervention required. Reassure if asymptomatic; if ischemic symptoms exist, monitor on telemetry and evaluate non-ECG causes of chest pain or dyspnea.",
    ttt_ar: "لا حاجة لتدخل طارئ لاضطراب نظم. طمئن المريض إذا كان بدون أعراض؛ أما مع وجود أعراض إقفارية فضعه على المراقبة وقيّم الأسباب الأخرى.",
  }),

  ANTERIOR_SEPTAL_MI: mk({
    title_en: "Anterior / Septal STEMI (LAD Territory)",
    title_ar: "احتشاء أمامي / حاجزي حاد (Anterior / Septal STEMI)",
    explanation_en: "Convex ST-segment elevation in V1–V4 (or STEMI equivalents such as De Winter upsloping ST depression + tall symmetric T waves in V2–V4) indicating acute LAD coronary occlusion, frequently with reciprocal ST depression in II, III, aVF.",
    explanation_ar: "ارتفاع محدّب في قطعة ST بـ V1–V4 (أو معادلات الجلطة مثل نمط De Winter: انخفاض ST صاعد مع موجات T ضخمة متماثلة في V2–V4) يدل على انسداد حاد في الشريان الأمامي النازل (LAD) مع انخفاض عكسي في II وIII وaVF.",
    inv_en: "Do NOT delay reperfusion for labs. Draw stat hs-Troponin, CBC, BMP (K+/Mg2+), coagulation profile, lipid panel, and bedside Echo (if mechanical complication or dissection suspected).",
    inv_ar: "لا تؤخر القسطرة بانتظار التحاليل. اسحب تروبونين عاجل، صورة دم، شوارد (K+/Mg2+)، سيولة، دهون، وإيكو بجانب السرير عند الاشتباه بمضاعفات ميكانيكية.",
    ttt_en: "Activate Cath Lab immediately (Primary PCI <90 min; fibrinolysis if PCI >120 min and no contraindications). Give Aspirin 300 mg chewed, P2Y12 inhibitor, IV Heparin, O2 only if SpO2 <90%, and defibrillator pads.",
    ttt_ar: "تفعيل معمل القسطرة فوراً (قسطرة أولية <90 دقيقة؛ أو مذيب جلطة إذا تعذرت خلال 120 دقيقة دون موانع). أعطِ أسبرين 300 مجم مضغاً، مثبط P2Y12، هيبارين وريدي، وأكسجين فقط إذا SpO2 <90%.",
  }),

  INFERIOR_POSTERIOR_MI: mk({
    title_en: "Inferior / Posterior STEMI (RCA / LCx Territory)",
    title_ar: "احتشاء سفلي / خلفي حاد (Inferior / Posterior STEMI)",
    explanation_en: "ST elevation in II, III, aVF with reciprocal ST depression in I and aVL (RCA likely if ST III > II). Horizontal ST depression with tall R waves in V1–V3 indicates true posterior wall extension.",
    explanation_ar: "ارتفاع ST في II وIII وaVF مع انخفاض عكسي في I وaVL (غالباً RCA إذا كان ارتفاع III > II). انخفاض ST الأفقي مع موجة R طويلة في V1–V3 يدل على امتداد خلفي حقيقي.",
    inv_en: "Obtain Right-Sided ECG (V4R) immediately to rule out RV infarction BEFORE nitrates, plus Posterior leads (V7–V9) if V1–V3 ST depression is present. Draw stat Troponin, CBC, BMP, coagulation.",
    inv_ar: "اعمل أقطاباً يمنى (V4R) فوراً لاستبعاد Right Ventricular Myocardial Infarction (RV MI) قبل النيترات، وأقطاباً خلفية (V7–V9) إذا وُجد انخفاض ST في V1–V3، مع تروبونين وشوارد وسيولة.",
    ttt_en: "Activate Cath Lab immediately (Primary PCI). Give Aspirin + P2Y12 + Heparin. AVOID nitrates/morphine if RV MI or BP is low — give cautious IV crystalloid boluses instead. Keep Atropine/pacing pads ready.",
    ttt_ar: "تفعيل القسطرة فوراً مع أسبرين + P2Y12 + هيبارين. تجنّب النيترات والمورفين تماماً مع Right Ventricular Myocardial Infarction (RV MI) أو هبوط الضغط وأعطِ محاليل وريدية بحذر، وجهّز الأتروبين والمنظم الخارجي.",
  }),

  LATERAL_MI: mk({
    title_en: "Lateral / High-Lateral STEMI (LCx / Diagonal)",
    title_ar: "احتشاء جانبي حاد (Lateral / High-Lateral STEMI)",
    explanation_en:
      "ST elevation in high-lateral leads (I, aVL) and/or V5–V6 with prominent reciprocal ST depression in III and aVF, reflecting LCx or first diagonal LAD occlusion.",
    explanation_ar:
      "ارتفاع ST في I وaVL و/أو V5–V6 مع انخفاض عكسي واضح في III وaVF، يشير لانسداد الشريان المنعطف الأيسر (LCx) أو الفرع القطري الأول.",
    inv_en:
      "Confirm subtle ST elevation in I & aVL alongside reciprocal III/aVF depression. Obtain posterior leads (V7–V9) if V1–V3 ST depression exists; draw stat Troponin, CBC, BMP, coagulation.",
    inv_ar:
      "تحقق بدقة من ارتفاع ST في I وaVL مقابل الانخفاض العكسي في III/aVF، واعمل V7–V9 عند اللزوم، مع تروبونين وشوارد وسيولة.",
    ttt_en:
      "Activate Primary PCI immediately, dual antiplatelet therapy (Aspirin + P2Y12), anticoagulation, and continuous telemetry monitoring.",
    ttt_ar:
      "تفعيل القسطرة الأولية فوراً مع مضاد صفائح مزدوج (أسبرين + P2Y12) ومضاد تخثر ومراقبة قلبية مستمرة.",
  }),

  NSTEMI_ISCHEMIA: mk({
    title_en: "Subendocardial Ischemia / NSTEMI Pattern",
    title_ar: "إقفار تحت الشغاف / اشتباه NSTEMI",
    explanation_en:
      "Horizontal/downsloping ST depression (≥0.5–1 mm) and/or deep symmetric T-wave inversions in contiguous leads. Diffuse ST depression (≥6 leads) + ST elevation in aVR warns of left main or severe 3-vessel disease.",
    explanation_ar:
      "انخفاض أفقي/منحدر في ST (≥0.5–1 مم) و/أو انقلاب T عميق متماثل في أقطاب متجاورة. انخفاض ST المنتشر مع ارتفاع ST في aVR يحذر من تضيق الشريان التاجي الرئيسي الأيسر.",
    inv_en:
      "Serial hs-Troponin (0h & 1–3h), repeat ECGs every 15–30 min, CBC (exclude anemia), BMP (K+/Mg2+/Cr), Chest X-ray, and risk scoring (HEART / GRACE).",
    inv_ar:
      "تروبونين متسلسل (عند الساعة 0 ثم 1–3 ساعات)، إعادة ECG كل 15–30 دقيقة، صورة دم (استبعاد الأنيميا)، شوارد ووظائف كلى، أشعة صدر، وتقييم HEART/GRACE.",
    ttt_en:
      "Aspirin 300 mg + anticoagulation (Heparin/Enoxaparin) + sublingual/IV nitroglycerin (if BP allows & no PDE5 inhibitor) + beta-blocker if no heart failure/shock. Urgent cardiology consult for early invasive angiography.",
    ttt_ar:
      "أسبرين 300 مجم + مضاد تخثر (هيبارين/إنوكسابارين) + نيتروجلسرين إذا سمح الضغط + حاصر بيتا في غياب هبوط القلب/الصدمة، مع استشارة قلب لقسطرة مبكرة.",
  }),

  ATRIAL_FIBRILLATION: mk({
    title_en: "Atrial Fibrillation (AFib)",
    title_ar: "Atrial Fibrillation (AF)",
    explanation_en:
      "Irregularly irregular rhythm with absent discrete P waves and fibrillatory baseline waves. Always distinguish primary AFib from secondary AFib (sepsis, PE, bleed, hypovolemia, ACS), where treating the trigger comes first.",
    explanation_ar:
      "نظم غير منتظم بشكل تام مع غياب موجات P وظهور موجات رجفان دقيقة. ميّز دائماً بين الرجفان الأولي والثانوي (إنتان، جلطة رئوية، نزيف، جفاف، إقفار) حيث يُعالج السبب أولاً.",
    inv_en:
      "Screen secondary causes first: CBC, BMP (K+/Mg2+), TSH, hs-Troponin, lactate/CRP if febrile, Chest X-ray, and D-dimer/CTPA if hypoxic. Echocardiogram for structural/valvular assessment.",
    inv_ar:
      "ابحث عن السبب الثانوي أولاً: صورة دم، شوارد (K+/Mg2+)، وظائف غدة درقية (TSH)، تروبونين، لاكتات/CRP عند الحمى، أشعة صدر، وإيكو قلب.",
    ttt_en:
      "Unstable or pre-excited (WPW): immediate synchronized cardioversion. Secondary AFib: treat underlying cause (fluids, antibiotics, blood) before rate control. Primary stable: rate control (Metoprolol/Diltiazem) or rhythm control + DOAC if CHADS-65 positive.",
    ttt_ar:
      "غير مستقر أو WPW: صدمة كهربائية متزامنة فوراً. رجفان ثانوي: عالج السبب أولاً قبل تبطيء النبض. أولي ومستقر: تحكم بالنبض (ميتوبرولول/ديلتيازيم) أو النظم + مضاد تجلط (DOAC) حسب CHADS-65.",
  }),

  ATRIAL_FLUTTER: mk({
    title_en: "Atrial Flutter",
    title_ar: "Atrial Flutter (AFL)",
    explanation_en:
      "Macro-reentrant atrial circuit (~300 bpm) producing regular 'sawtooth' flutter waves (best in II, III, aVF, V1) with fixed (often 2:1 at ~150 bpm) or variable AV conduction.",
    explanation_ar:
      "دائرة إعادة دخول أذينية (~300/دقيقة) تُنتج موجات رفرفة تشبه أسنان المنشار في II وIII وaVF وV1 مع توصيل ثابت (غالباً 2:1 بمعدل ~150/دقيقة) أو متغير.",
    inv_en:
      "Check electrolytes (K+/Mg2+), TSH, CBC, Chest X-ray, and Echo; if 2:1 narrow tachycardia at 150 bpm is uncertain, vagal maneuvers or Adenosine can transiently unmask flutter waves.",
    inv_ar:
      "شوارد (K+/Mg2+)، وظائف غدة درقية، صورة دم، أشعة صدر وإيكو؛ ويمكن لمناورة فالسالفا أو الأدينوزين كشف موجات الرفرفة مؤقتاً.",
    ttt_en:
      "Synchronized cardioversion (often responds to low energy 50–100 J) if unstable; otherwise rate control (beta-blocker/CCB), treat secondary triggers, and apply AFib anticoagulation criteria.",
    ttt_ar:
      "صدمة كهربائية متزامنة (غالباً تستجيب لطاقة منخفضة 50–100 جول) إذا كان غير مستقر؛ وإلا تحكم بالنبض ومضاد تجلط بنفس قواعد الرجفان الأذيني.",
  }),

  SVT_TACHYCARDIA: mk({
    title_en: "Supraventricular Tachycardia (SVT)",
    title_ar: "تسارع فوق بطيني (Supraventricular Tachycardia)",
    explanation_en:
      "Regular narrow-complex tachycardia (150–250 bpm, QRS <120 ms) from AVNRT or orthodromic AVRT, with absent or retrograde P waves.",
    explanation_ar:
      "تسارع منتظم وسريع بمركبات QRS ضيقة (150–250/دقيقة) ناتج عن دائرة إعادة دخول في العقدة الأذينية البطينية (AVNRT) أو مسار إضافي (AVRT).",
    inv_en:
      "Run a continuous rhythm strip during conversion, then obtain a post-conversion 12-lead ECG specifically to check for WPW delta waves. Check K+, Mg2+, TSH, and hemoglobin.",
    inv_ar:
      "سجّل شريط تخطيط مستمراً أثناء الإرجاع، ثم 12-lead ECG بعد الإرجاع لفحص موجات دلتا (WPW)، مع شوارد (K+/Mg2+) وTSH وهيموجلوبين.",
    ttt_en:
      "Unstable: immediate synchronized cardioversion (50–100 J). Stable: Modified Valsalva maneuver first → rapid IV Adenosine 6 mg (then 12 mg) via large proximal vein with saline flush.",
    ttt_ar:
      "غير مستقر: صدمة كهربائية متزامنة فوراً (50–100 جول). مستقر: مناورة فالسالفا المعدّلة أولاً ← أدينوزين وريدي سريع 6 مجم (ثم 12 مجم) مع دفع محلول ملحي فوري.",
  }),

  SINUS_BRADYCARDIA: mk({
    title_en: "Sinus Bradycardia",
    title_ar: "بطء القلب الجيبي (Sinus Bradycardia)",
    explanation_en:
      "Regular sinus rhythm (P before every QRS, constant PR) at <60 bpm. Benign in athletes/sleep, or secondary to beta-blockers/CCBs, inferior MI, hyperkalemia, hypothyroidism, hypothermia, or raised ICP.",
    explanation_ar:
      "نظم جيبي منتظم بمعدل أقل من 60/دقيقة. طبيعي في الرياضيين والنوم، أو ثانوي لحاصرات بيتا/الكالسيوم، الاحتشاء السفلي، ارتفاع البوتاسيوم، قصور الدرقية، انخفاض الحرارة، أو ارتفاع ضغط الجمجمة.",
    inv_en:
      "Medication review (beta-blockers, CCBs, digoxin), BMP (K+/Ca2+), TSH, Troponin (if ischemic symptoms), core temperature, and neuro exam if hypertensive (Cushing's reflex).",
    inv_ar:
      "مراجعة الأدوية (حاصرات بيتا/كالسيوم/ديجوكسين)، شوارد (K+/Ca2+)، TSH، تروبونين عند أعراض إقفار، حرارة الجسم، وفحص عصبي مع ارتفاع الضغط.",
    ttt_en:
      "Asymptomatic: observe and hold offending drugs. Symptomatic (hypotension, syncope, altered mental status, ischemia): IV Atropine 1 mg (repeat q3–5 min up to 3 mg), transcutaneous pacing, or Dopamine/Epinephrine infusion.",
    ttt_ar:
      "بدون أعراض: متابعة وإيقاف الدواء المسبب. بأعراض عدم استقرار: أتروبين 1 مجم وريدياً (يتكرر حتى 3 مجم)، أو منظم جلدي خارجي، أو دوبامين/أدرينالين بالتنقيط.",
  }),

  FIRST_DEGREE_AV_BLOCK: mk({
    title_en: "First-Degree AV Block (PR > 200 ms)",
    title_ar: "إحصار أذيني بطيني من الدرجة الأولى (First-Degree AV Block)",
    explanation_en:
      "Constant PR prolongation >200 ms with 1:1 AV conduction. When combined with RBBB + LAFB, clinicians often call it 'trifascicular block', though per the 2009 AHA/ACCF/HRS statement this usually reflects bifascicular block plus AV-node/His delay rather than true anatomical trifascicular block.",
    explanation_ar:
      "استطالة ثابتة في PR >200 مللي ثانية مع توصيل 1:1. عند اجتماعه مع RBBB وLAFB يُشتبه بـ «Trifascicular Block (TFB)»، لكن توصيات AHA/ACCF/HRS (2009) توضح أنه غالباً Bifascicular Block (BFB) مع تأخر في العقدة الأذينية البطينية أو حزمة هيس ولا يُثبت الإحصار الثلاثي الحقيقي إلا بتسجيل حزمة هيس.",
    inv_en:
      "Compare with prior ECGs, check QRS width/axis for co-existing RBBB + LAFB, review AV-nodal blockers, and check BMP (K+/Mg2+), Lyme/endocarditis workup if febrile.",
    inv_ar:
      "قارن بتخطيطات سابقة، افحص وجود RBBB + LAFB مصاحب، راجع الأدوية المثبطة للعقدة الأذينية البطينية، وافحص الشوارد (K+/Mg2+).",
    ttt_en:
      "Isolated 1st-degree AVB is benign and needs no pacing; adjust offending AV-nodal blockers if PR >300 ms. If paired with bifascicular block or syncope, monitor on telemetry and refer to Cardiology/EP.",
    ttt_ar:
      "الإحصار المعزول حميد ولا يحتاج منظماً؛ راجع/خفّض الأدوية المثبطة إذا تجاوز PR 300 مللي ثانية. مع Bifascicular Block (BFB) أو إغماء: مراقبة وتحويل لقسم كهرباء القلب.",
  }),

  HIGH_GRADE_AV_BLOCK: mk({
    title_en: "High-Grade / Complete AV Block",
    title_ar: "إحصار أذيني بطيني متقدم / تام (High-Grade / Complete AV Block)",
    explanation_en:
      "Intermittent failure of AV conduction (Mobitz II / 2:1 high-grade block) or complete AV dissociation (3rd-degree CHB with slow escape rhythm), typically infranodal His-Purkinje disease with high asystole risk.",
    explanation_ar:
      "فشل متقطع في التوصيل (موبيتز 2 / إحصار 2:1 متقدم) أو انفصال أذيني بطيني تام (درجة ثالثة مع نظم هروب بطيء)، ويعكس إصابة تحت العقدة مع خطر عالٍ لتوقف القلب.",
    inv_en:
      "Stat BMP (K+/Mg2+/Ca2+), hs-Troponin (exclude inferior/anterior MI), digoxin level if applicable, blood cultures + Echo if febrile (aortic root abscess), and continuous telemetry.",
    inv_ar:
      "شوارد عاجلة (K+/Mg2+/Ca2+)، تروبونين لاستبعاد الجلطة، مستوى ديجوكسين إن وُجد، ومزارع دم + إيكو مع الحمى (خراج جذر الأورطي).",
    ttt_en:
      "Apply transcutaneous pacing pads immediately. Treat reversible causes (Hyperkalemia → IV Calcium; MI → PCI). Note: Atropine is often ineffective in infranodal Mobitz II/CHB — proceed promptly to pacing and urgent Cardiology consult.",
    ttt_ar:
      "ثبّت أقطاب المنظم الجلدي فوراً وعالج الأسباب القابلة للعكس (بوتاسيوم/جلطة). الأتروبين غالباً غير فعال في الإحصار تحت العقدي — جهّز المنظم الخارجي واستدعِ القلب عاجلاً.",
  }),

  RBBB: mk({
    title_en: "Right Bundle Branch Block (RBBB)",
    title_ar: "إحصار الحزمة اليمنى (Right Bundle Branch Block)",
    explanation_en:
      "QRS ≥120 ms with rsR' ('M-shaped') in V1–V2 and wide slurred S wave in I, aVL, V5–V6 (secondary T inversion in V1–V3). Unlike LBBB, RBBB does NOT mask STEMI — new RBBB + LAFB with chest pain strongly suggests proximal LAD occlusion.",
    explanation_ar:
      "QRS ≥120 مللي ثانية مع نمط rsR' في V1–V2 وموجة S عريضة ومبطّأة في I وaVL وV5–V6. بعكس LBBB، الـ RBBB لا يُخفي الجلطة الحادة، وظهور RBBB جديد مع LAFB وألم صدري يحذر من انسداد LAD القريب.",
    inv_en:
      "Compare with prior ECGs (new vs chronic), check frontal axis for LAFB/LPFB (bifascicular block) and PR interval, order Troponin/CXR/D-dimer if chest pain or dyspnea (PE / acute LAD).",
    inv_ar:
      "قارن بتخطيط سابق (جديد أم مزمن)، افحص المحور للبحث عن LAFB/LPFB وطول PR، واطلب تروبونين/أشعة صدر/D-dimer مع ألم الصدر أو ضيق النفس.",
    ttt_en:
      "Chronic isolated RBBB needs no acute treatment. New RBBB with ischemic chest pain or shock → treat as high-risk STEMI equivalent (urgent Cath Lab evaluation); if acute dyspnea/hypoxia → evaluate/treat PE.",
    ttt_ar:
      "RBBB المزمن المعزول لا يحتاج علاجاً طارئاً. أما RBBB الجديد مع ألم صدري/صدمة فيُقيّم فوراً كمعادل لجلطة LAD عالية الخطورة، ومع نقص الأكسجين استبعد الجلطة الرئوية.",
  }),

  LBBB: mk({
    title_en: "Left Bundle Branch Block (LBBB)",
    title_ar: "إحصار الحزمة اليسرى (Left Bundle Branch Block)",
    explanation_en:
      "QRS ≥120 ms, broad monophasic/notched R in I, aVL, V5–V6 (absent septal Q), and deep broad S in V1–V3. Apply Modified Sgarbossa criteria (concordant ST ≥1 mm or discordant ST/S ratio ≤ −0.25) to detect acute MI.",
    explanation_ar:
      "QRS ≥120 مللي ثانية، موجة R عريضة مشقوقة في I وaVL وV5–V6، وموجة S عميقة عريضة في V1–V3. طبّق معايير سجارْبوسا المعدّلة لاكتشاف الجلطة الحادة داخل LBBB.",
    inv_en:
      "Compare with prior ECG, calculate Modified Sgarbossa criteria, draw serial hs-Troponin, BMP, BNP, and arrange Transthoracic Echocardiography to assess LVEF and structural heart disease.",
    inv_ar:
      "قارن بتخطيط سابق، طبّق معايير سجارْبوسا المعدّلة، اسحب تروبونين متسلسل وشوارد وBNP، واطلب إيكو قلب لتقييم كفاءة البطين الأيسر.",
    ttt_en:
      "If Modified Sgarbossa positive or hemodynamic instability with chest pain → immediate Cath Lab activation. Otherwise manage underlying heart failure/hypertension and arrange Cardiology follow-up.",
    ttt_ar:
      "إذا تحققت معايير سجارْبوسا المعدّلة أو عدم استقرار مع ألم صدري ← تفعيل القسطرة فوراً. غير ذلك عالج الضغط/قصور القلب وتابع مع طبيب القلب.",
  }),

  FASCICULAR_BLOCK: mk({
    title_en: "Fascicular Block (LAFB / LPFB)",
    title_ar: "إحصار حُزيمي (LAFB / LPFB)",
    explanation_en:
      "LAFB: marked left axis deviation (−45° to −90°), qR in I/aVL, rS in II/III/aVF. LPFB: right axis deviation (>+90°) after excluding RVH/PE. Combined with RBBB it forms Bifascicular Block.",
    explanation_ar:
      "LAFB: انحراف محور أيسر شديد (−45° إلى −90°) مع qR في I/aVL وrS في II/III/aVF. LPFB: انحراف محور أيمن (>+90°) بعد استبعاد Right Ventricular Hypertrophy (RVH)/الجلطة الرئوية. مع RBBB يشكّل إحصاراً ثنائي الحزم.",
    inv_en:
      "Screen specifically for co-existing RBBB and PR prolongation (bifascicular / 'trifascicular' pattern), compare with prior ECG, and check Echo if structural heart disease suspected.",
    inv_ar:
      "افحص بدقة وجود RBBB مصاحب واستطالة PR، وقارن بتخطيط سابق، واطلب إيكو عند الاشتباه بمرض عضوي بالقلب.",
    ttt_en:
      "Isolated chronic LAFB needs no treatment. If combined with RBBB + syncope/presyncope, admit for telemetry and Cardiology/EP pacing evaluation.",
    ttt_ar:
      "LAFB المزمن المعزول لا يحتاج علاجاً. أما مع RBBB وإغماء فيلزم حجز بالمراقبة وتقييم قلب لتركيب Pacemaker.",
  }),

  LVH_STRAIN: mk({
    title_en: "Left Ventricular Hypertrophy (LVH) with Strain",
    title_ar: "تضخم البطين الأيسر مع إجهاد (Left Ventricular Hypertrophy with Strain, LVH)",
    explanation_en:
      "High QRS voltage (Sokolow-Lyon/Cornell) with asymmetric downsloping ST depression and T-wave inversion in lateral leads (I, aVL, V5–V6). In competitive athletes, raises strong suspicion for HCM.",
    explanation_ar:
      "جهد مرتفع لموجات QRS مع انخفاض غير متماثل في ST وانقلاب T في I وaVL وV5–V6. ينتج عن الضغط المزمن أو ضيق الأورطي، وفي الرياضيين يرفع الاشتباه بـ HCM.",
    inv_en:
      "Compare with prior ECGs, check Troponin if acute chest pain (to distinguish chronic strain from NSTEMI), BP profile, renal function/urinalysis, and Transthoracic Echocardiogram.",
    inv_ar:
      "قارن بتخطيط سابق، اطلب تروبونين مع ألم الصدر الحاد للتمييز عن NSTEMI، وظائف كلى، وإيكو قلب لقياس سمك الجدار والصمام الأورطي.",
    ttt_en:
      "Optimize long-term antihypertensive therapy (ACEi/ARB/CCB) and treat underlying valvular disease. If competitive athlete with suspected HCM, restrict competitive sports pending Echo/Cardiac MRI.",
    ttt_ar:
      "اضبط ضغط الدم المزمن وعالج أي مرض صمامي مصاحب. وفي الرياضي المشتبه بـ HCM أوقف التمرين التنافسي مؤقتاً لحين عمل الإيكو.",
  }),

  PACEMAKER_RHYTHM: mk({
    title_en: "Paced Rhythm (Cardiac Pacemaker)",
    title_ar: "نظم منظم ضربات القلب (Pacemaker Rhythm)",
    explanation_en:
      "Pacing spikes preceding atrial P waves (AAI), wide LBBB-like ventricular complexes (VVI/RV apical), or both (DDD). Use Modified Sgarbossa criteria to screen for acute MI in RV-paced beats.",
    explanation_ar:
      "إشارات كهربائية (Spikes) تسبق P أو QRS عريضة بنمط يشبه LBBB. تُستخدم معايير سجارْبوسا المعدّلة لاكتشاف الجلطة الحادة في النظم المحفّز بطينياً.",
    inv_en:
      "Check capture & sensing on rhythm strip, draw BMP (K+/Mg2+ — hyperkalemia causes failure to capture), Chest X-ray (lead integrity/position), and formal pacemaker interrogation.",
    inv_ar:
      "تأكد من الالتقاط والاستشعار، اسحب شوارد (ارتفاع البوتاسيوم يسبب فشل الالتقاط)، أشعة صدر لفحص الأسلاك، وفحص جهاز المنظم.",
    ttt_en:
      "Normal capture/sensing needs no acute change. Failure to capture/sense or symptomatic bradycardia → apply transcutaneous pacing pads, correct K+, and call EP/Cardiology urgently.",
    ttt_ar:
      "إذا كان الالتقاط والاستشعار سليمين لا حاجة لتدخل طارئ. مع فشل الالتقاط أو بطء نبض بأعراض: منظم خارجي، تصحيح البوتاسيوم، واستدعاء كهرباء القلب.",
  }),

  RIGHT_ATRIAL_ENLARGEMENT: mk({
    title_en: "Right Atrial Enlargement (P Pulmonale)",
    title_ar: "تضخم الأذين الأيمن (Right Atrial Enlargement / P Pulmonale)",
    explanation_en:
      "Tall, peaked P waves (>2.5 mm in leads II, III, or aVF, or initial positive P component >1.5 mm in V1) reflecting right atrial pressure or volume overload (COPD, pulmonary hypertension, tricuspid disease, or congenital heart disease).",
    explanation_ar:
      "موجات P عالية ومدببة (>2.5 مم في II أو III أو aVF أو الجزء الموجب الأول >1.5 مم في V1) تعكس زيادة الحمل على الأذين الأيمن (COPD، ارتفاع ضغط الشريان الرئوي، أو أمراض الصمام الثلاثي).",
    inv_en:
      "Transthoracic Echocardiogram (RA/RV size & estimated RVSP), SpO2/ABG if dyspneic, Chest X-ray, and pulmonary function tests if COPD suspected.",
    inv_ar:
      "إيكو على القلب لتقييم حجم الأذين والبطين الأيمن وضغط الشريان الرئوي، قياس الأكسجين، وأشعة صدر حسب الأعراض.",
    ttt_en:
      "Treat the underlying cardiopulmonary cause (COPD optimization, oxygen therapy if hypoxic, pulmonary hypertension or valvular management).",
    ttt_ar:
      "علاج السبب القلبي أو الرئوي الأساسي (ضبط COPD، الأكسجين عند نقص الأكسجة، أو علاج ارتفاع ضغط الشريان الرئوي).",
  }),

  LOW_QRS_VOLTAGE: mk({
    title_en: "Low QRS Voltage",
    title_ar: "انخفاض جهد QRS (Low QRS Voltage)",
    explanation_en:
      "Diminished QRS amplitude (<5 mm in all limb leads and/or <10 mm in all precordial leads at standard 10 mm/mV gain), caused by pericardial effusion/tamponade, infiltrative cardiomyopathy (amyloidosis), COPD/emphysema, obesity, hypothyroidism, or extensive myocardial loss.",
    explanation_ar:
      "انخفاض سعة مركبات QRS (<5 مم في جميع الأطراف أو <10 مم في جميع الصدرية عند معايرة 10 مم/مللي فولت)، وقد ينتج عن انصباب تأموري، اعتلال عضلة قلب ارتشاحي (Amyloidosis)، COPD، سمنة، أو قصور الغدة الدرقية.",
    inv_en:
      "Verify standard 10 mm/mV calibration first. If dyspneic, hypotensive, or electrical alternans present, perform urgent bedside Echo (POCUS) to exclude pericardial effusion/tamponade; otherwise consider Echo, TSH, and CXR.",
    inv_ar:
      "تأكد أولاً من معايرة 10 مم/مللي فولت. إذا وُجد ضيق نفس أو هبوط ضغط اعمل إيكو عاجل لاستبعاد الانصباب التأموري (Tamponade)، وإلا اطلب إيكو وTSH وأشعة صدر.",
    ttt_en:
      "Manage according to etiology: urgent pericardiocentesis if tamponade physiology is present; otherwise treat underlying cardiopulmonary, endocrine, or infiltrative disease.",
    ttt_ar:
      "العلاج حسب السبب: بزل تأموري عاجل عند وجود انضغاط قلبي (Tamponade)، أو علاج السبب الرئوي أو الغدي أو الارتشاحي.",
  }),

  VENTRICULAR_TRIGEMINY: mk({
    title_en: "Ventricular Trigeminy (PVC Every Third Beat)",
    title_ar: "نبضات بطينية ثلاثية (Ventricular Trigeminy)",
    explanation_en:
      "Repeating pattern of two normal sinus beats followed by one premature ventricular contraction (wide bizarre QRS without preceding P wave), indicating increased ventricular ectopy burden.",
    explanation_ar:
      "نمط متكرر من نبضتين جيبيتين طبيعيتين تليهما نبضة بطينية مبكرة (PVC عريضة بدون موجة P سابقة)، مما يعكس زيادة في البؤر البطينية المبكرة.",
    inv_en:
      "Check BMP (K+, Mg2+, Ca2+), hs-Troponin if ischemic symptoms, TSH, QTc interval, and consider 24–48h Holter monitoring + Echocardiogram to quantify PVC burden.",
    inv_ar:
      "افحص الشوارد (K+, Mg2+, Ca2+)، تروبونين عند وجود أعراض إقفار، TSH، فترة QTc، وفكّر في هولتر وإيكو لتقييم عبء الـ PVCs.",
    ttt_en:
      "Replete K+ (>4.0 mEq/L) and Mg2+ (>2.0 mg/dL), address ischemia or stimulants, and consider beta-blocker if symptomatic or high PVC burden.",
    ttt_ar:
      "عوّض البوتاسيوم والمغنيسيوم، عالج الإقفار أو المنبهات، ويمكن استخدام حاصر بيتا إذا كانت الأعراض مزعجة أو العبء مرتفعاً.",
  }),

  PVC_BIGEMINY: mk({
    title_en: "Ventricular Bigeminy (Premature Ventricular Complexes in Bigeminy)",
    title_ar: "نبضات بطينية مبكرة متبادلة (Ventricular Bigeminy, PVC Bigeminy)",
    explanation_en:
      "Premature wide (>120 ms) bizarre QRS without preceding P waves and discordant ST-T, followed by a compensatory pause. Alternating normal beats and PVCs defines bigeminy.",
    explanation_ar:
      "مركبات QRS مبكرة وعريضة (>120 مللي ثانية) بدون موجة P سابقة مع وقفة تعويضية. تبادل نبضة طبيعية مع PVC يشكّل Bigeminy.",
    inv_en:
      "Check BMP (K+, Mg2+, Ca2+), hs-Troponin (rule out ischemia), TSH, digoxin level if applicable, and measure QTc to rule out R-on-T Torsades risk.",
    inv_ar:
      "افحص الشوارد (K+, Mg2+, Ca2+)، تروبونين لاستبعاد الإقفار، TSH، مستوى ديجوكسين، وطول QTc لاستبعاد خطر R-on-T.",
    ttt_en:
      "Replete K+ (>4.0 mEq/L) and Mg2+ (>2.0 mg/dL), treat ischemia/hypoxia, and stop sympathomimetics. Beta-blocker if symptomatic frequent PVCs; avoid Class IC antiarrhythmics in structural heart disease.",
    ttt_ar:
      "عوّض البوتاسيوم (>4.0) والمغنيسيوم (>2.0)، عالج الإقفار أو نقص الأكسجين، ويمكن استخدام حاصر بيتا إذا كانت الأعراض مزعجة.",
  }),

  IRBBB: mk({
    title_en: "Incomplete Right Bundle Branch Block (IRBBB)",
    title_ar: "إحصار الغصن الأيمن غير الكامل (IRBBB)",
    explanation_en:
      "rSR' pattern in leads V1–V2 with QRS duration < 120 ms (typically 95–119 ms). Frequently a benign normal variant in healthy young adults or athletes, but can also reflect right ventricular volume overload (atrial septal defect) or high V1–V2 electrode placement.",
    explanation_ar:
      "نمط rSR' في القطبين V1–V2 مع عرض QRS أقل من 120 مللي ثانية (عادة 95–119 ms). غالباً يكون طبيعياً في الشباب والرياضيين، وقد يرتبط أحياناً بزيادة حجم البطين الأيمن (مثل ثقب الحاجز الأذيني ASD) أو ارتفاع موضع أقطاب V1–V2.",
    inv_en:
      "Verify V1–V2 electrode placement (4th intercostal space). No workup needed if asymptomatic with normal exam; order Echocardiography if fixed-split S2, murmur, or dyspnea is present.",
    inv_ar:
      "تأكّد من وضع أقطاب V1–V2 في الفراغ الوربي الرابع. لا حاجة لفحوصات إضافية إذا كان بدون أعراض وفحص القلب طبيعي؛ اطلب إيكو قلب عند وجود نفخة أو انقسام ثابت في S2.",
    ttt_en:
      "Benign isolated IRBBB requires reassurance only and no specific therapy. Treat any underlying right-heart or structural cause if identified.",
    ttt_ar:
      "لا يحتاج IRBBB المعزول الحميد إلى علاج — طمأنة فقط. يتم علاج السبب القلبي الكامن إن وُجد.",
  }),

  ILBBB: mk({
    title_en: "Incomplete Left Bundle Branch Block (ILBBB)",
    title_ar: "إحصار الغصن الأيسر غير الكامل (ILBBB)",
    explanation_en:
      "Delayed left ventricular activation with notched/slurred R waves in I, aVL, V5–V6 and absent septal Q waves, but QRS duration remains 100–119 ms (< 120 ms). Commonly associated with LVH, hypertension, or early structural/conduction disease.",
    explanation_ar:
      "تأخر تنشيط البطين الأيسر مع موجة R مشقوقة في I وaVL وV5–V6 وغياب موجات Q الحاجزية، مع بقاء عرض QRS بين 100 و119 مللي ثانية. يرتبط غالباً بتضخم البطين الأيسر (LVH) أو الضغط المرتفع.",
    inv_en:
      "Compare with prior ECGs to assess progression toward complete LBBB; arrange outpatient Echocardiography to evaluate LVH and systolic function.",
    inv_ar:
      "قارن بتخطيطات سابقة لمتابعة أي تطور نحو LBBB كامل، ورتّب لإيكو قلب لتقييم تضخم البطين الأيسر وكفاءته.",
    ttt_en:
      "Manage underlying hypertension, LVH, or structural heart disease; no acute pacing or specific antiarrhythmic therapy is indicated for isolated ILBBB.",
    ttt_ar:
      "عالج السبب الكامن مثل ارتفاع ضغط الدم أو تضخم البطين الأيسر، ولا يوجد علاج دوائي خاص لـ ILBBB المعزول.",
  }),

  LEFT_ATRIAL_ENLARGEMENT: mk({
    title_en: "Left Atrial Enlargement (LAE / P Mitrale)",
    title_ar: "تضخم الأذين الأيسر (Left Atrial Enlargement / LAE)",
    explanation_en:
      "Bifid, prolonged P wave (>= 120 ms, 'P mitrale') in lead II and/or a deep, wide terminal negative P-wave component in V1 (> 1 mm deep, > 40 ms wide). Indicates left atrial dilation/pressure overload (hypertension, mitral stenosis/regurgitation, LVH).",
    explanation_ar:
      "موجة P عريضة ومثلومة (>= 120 ms) في القطب II أو جزء سالب عميق وعريض في نهاية موجة P في V1. يشير إلى توسّع أو زيادة ضغط الأذين الأيسر بسبب ارتفاع الضغط أو أمراض الصمام الميترالي أو تضخم البطين الأيسر.",
    inv_en:
      "Transthoracic Echocardiography to assess left atrial size, mitral valve pathology, and LV diastolic function; screen for paroxysmal AFib if palpitations occur.",
    inv_ar:
      "إيكو قلب لتقييم حجم الأذين الأيسر والصمام الميترالي ووظيفة البطين الأيسر، ومتابعة أي أعراض خفقان لاستبعاد الرجفان الأذيني.",
    ttt_en:
      "Treat the underlying cause (blood pressure control, mitral valve management, heart failure optimization) — no direct drug therapy for LAE itself.",
    ttt_ar:
      "علاج السبب الأساسي (ضبط ضغط الدم أو الصمام الميترالي أو قصور القلب) دون علاج مباشر لـ LAE نفسه.",
  }),

  DIGITALIS_EFFECT: mk({
    title_en: "Digitalis Effect (Digoxin Repolarization Pattern)",
    title_ar: "تأثير الديجوكسين (Digitalis Effect)",
    explanation_en:
      "Characteristic downsloping 'scooped' (Salvador Dali mustache) ST-segment depression with flattened/inverted T waves and a shortened QTc interval. Reflects therapeutic digoxin effect rather than acute NSTEMI; does not by itself prove toxicity unless accompanied by arrhythmias or GI/visual symptoms.",
    explanation_ar:
      "انخفاض مقعّر مميّز في شريحة ST (بشكل ملعقة) مع تسطّح أو انقلاب موجة T وقِصَر فترة QTc. يعكس التأثير الدوائي للديجوكسين وليس NSTEMI حاداً، ولا يعني التسمّم وحده ما لم تصاحبه اضطرابات نظم أو أعراض سمّية.",
    inv_en:
      "Confirm digoxin use, check BMP (K+, Mg2+, Ca2+, creatinine/eGFR — hypokalemia precipitates toxicity), and draw serum digoxin level (>=6 h post-dose) if toxicity is suspected.",
    inv_ar:
      "تأكّد من تناول الديجوكسين، واسحب شوارد (البوتاسيوم والمغنيسيوم والكالسيوم) ووظائف الكلى، ومستوى الديجوكسين بالدم (بعد >= 6 ساعات من الجرعة) عند الاشتباه بالتسمّم.",
    ttt_en:
      "Isolated digitalis effect without toxicity needs no specific therapy — avoid mislabeling as NSTEMI. If toxicity is present (bidirectional VT, atrial tachycardia with block, high-grade AVB, K+ > 5.0, or hemodynamic instability), stop digoxin, correct K+/Mg2+, and administer Digoxin Immune Fab (DigiFab).",
    ttt_ar:
      "تأثير الديجوكسين المعزول دون أعراض سمّية لا يحتاج علاجاً — فقط تجنّب تشخيصه خطأً كـ NSTEMI. أما عند وجود سمّية (اضطراب نظم خطير أو ارتفاع البوتاسيوم > 5)، أوقف الدواء وصحّح الشوارد وأعطِ ترياق Digoxin Immune Fab.",
  }),

  SHORT_QT: mk({
    title_en: "Short QTc Interval (< 350 ms)",
    title_ar: "قِصَر فترة QTc (< 350 مللي ثانية)",
    explanation_en:
      "Shortened ventricular repolarization (QTc <350 ms; congenital SQTS typically ≤330–340 ms) caused by hypercalcemia, digoxin effect, hyperkalemia, acidosis, hyperthermia, or congenital Short QT Syndrome (risk of paroxysmal AFib or VF).",
    explanation_ar:
      "قِصَر في فترة إعادة استقطاب البطينين (QTc <350 مللي ثانية) ينتج عن ارتفاع الكالسيوم بالدم، تأثير الديجوكسين، ارتفاع البوتاسيوم، الحموضة، أو متلازمة قِصَر QT الخلقية (التي تحمل خطر الرجفان الأذيني أو البطيني).",
    inv_en:
      "Measure serum ionized/total Ca2+, BMP (K+/Mg2+), digoxin level (if applicable), VBG/pH, and verify QT manually on leads II and V5 (auto-estimators frequently underestimate T-wave end).",
    inv_ar:
      "قياس الكالسيوم المتأين/الكلي بالدم، شوارد (K+/Mg2+)، مستوى الديجوكسين إن وُجد، غازات الدم، والتحقق يدوياً من نهاية موجة T في II وV5 (التقدير الآلي غالباً يقصر QT).",
    ttt_en:
      "Treat the reversible cause first (IV fluids/bisphosphonates for hypercalcemia; hold digoxin if toxic). If QTc ≤340 ms without a reversible cause or with syncope/family SCD, refer urgently to Electrophysiology (EP).",
    ttt_ar:
      "عالج السبب القابل للعكس أولاً (محاليل وعلاج ارتفاع الكالسيوم؛ إيقاف الديجوكسين عند السمية). إذا كان QTc ≤340 مللي ثانية بدون سبب واضح أو مع إغماء/موت مفاجئ عائلي: تحويل عاجل لكهرباء القلب.",
  }),

  LONG_QT: mk({
    title_en: "Prolonged QT / QTc Interval",
    title_ar: "استطالة فترة QT / QTc",
    explanation_en:
      "Delayed ventricular repolarization (QTc >450 ms men, >460 ms women; critical >500 ms) risking Torsades de Pointes. Use Fridericia formula when HR >100 or <50 bpm.",
    explanation_ar:
      "تأخر إعادة استقطاب البطينين (QTc >450 للرجال أو >460 للنساء، وحرج >500 مللي ثانية) مما يرفع خطر Torsades de Pointes. معادلة Fridericia أدق عند HR >100 أو <50.",
    inv_en:
      "Stat BMP (K+, Mg2+, ionized Ca2+), full medication reconciliation (macrolides, fluoroquinolones, haloperidol, ondansetron, amiodarone, methadone), and continuous telemetry.",
    inv_ar:
      "شوارد عاجلة (K+, Mg2+, Ca2+)، مراجعة شاملة لكل الأدوية المُطيلة لـ QT، ومراقبة قلبية مستمرة.",
    ttt_en:
      "Stop all QT-prolonging drugs immediately. Aggressively replete K+ (>4.0) and Mg2+ (>2.0). If QTc >500 ms or Torsades occurs: IV Magnesium Sulfate 2 g over 2–5 min; defibrillate if pulseless/unstable.",
    ttt_ar:
      "أوقف فوراً كل الأدوية المطيلة لـ QT، وعوّض البوتاسيوم والمغنيسيوم. إذا تجاوز QTc 500 مللي ثانية أو حدث Torsades: سلفات مغنيسيوم 2 جم وريدياً، وصدمة فورية إذا كان غير مستقر.",
  }),

  TRIFASCICULAR_BLOCK_PATTERN: mk({
    title_en: "Bifascicular Block + 1st-Degree AVB (Suspected Trifascicular)",
    title_ar: "إحصار ثنائي الحزم + إحصار درجة أولى (يُشتبه trifascicular)",
    explanation_en:
      "RBBB + LAFB/LPFB + 1st-Degree AV Block (PR >200 ms). Often called 'trifascicular block', though per the 2009 AHA/ACCF/HRS statement this usually reflects bifascicular block plus AV-node or common His-bundle delay rather than true anatomical trifascicular block (which requires His-bundle recording).",
    explanation_ar:
      "اجتماع RBBB مع LAFB/LPFB وإحصار أذيني بطيني درجة أولى (PR >200 مللي ثانية). يُسمى أحياناً «Trifascicular Block (TFB)»، لكن وفق بيان AHA/ACCF/HRS (2009) هو غالباً Bifascicular Block (BFB) مع تأخر في العقدة الأذينية البطينية أو حزمة هيس ولا يُثبت الإحصار الثلاثي الحقيقي إلا بدراسة حزمة هيس.",
    inv_en:
      "Compare with prior ECGs, check BMP (K+/Mg2+), hs-Troponin if ischemic symptoms, Echo for structural disease, and Holter/EP study if syncope or presyncope is present.",
    inv_ar:
      "قارن بتخطيطات سابقة، شوارد (K+/Mg2+)، تروبونين مع أعراض إقفار، إيكو قلب، وهولتر/دراسة كهرباء قلب في حال وجود إغماء أو دوخة.",
    ttt_en:
      "Asymptomatic: avoid AV-nodal blockers when possible and arrange outpatient Cardiology follow-up. With syncope, presyncope, or alternating BBB: admit on telemetry with transcutaneous pads ready for urgent pacemaker evaluation.",
    ttt_ar:
      "بدون أعراض: تجنّب مثبطات العقدة الأذينية البطينية قدر الإمكان ومتابعة قلب. مع إغماء أو دوخة شديدة: حجز بالمراقبة وتقييم عاجل لتركيب Pacemaker.",
  }),

  WELLENS_SYNDROME: mk({
    title_en: "Wellens Syndrome (Critical Proximal LAD Stenosis)",
    title_ar: "متلازمة ويلينز (تضيق حرج في الشريان التاجي الأمامي النازل LAD)",
    explanation_en:
      "Deeply inverted (Type B) or biphasic (Type A) T-waves in V2–V3 during a pain-free interval with minimal ST elevation and preserved R-waves — high-specificity marker of critical proximal LAD stenosis (LITFL Top 150, CC BY-NC-SA 4.0).",
    explanation_ar:
      "انقلاب عميق (النوع B) أو موجات T ثنائية الطور (النوع A) في V2–V3 بعد زوال ألم الصدر — علامة نوعية عالية لتضيق حرج في الشريان التاجي الأمامي النازل (LAD).",
    inv_en: "Serial hs-Troponin, serial 12-lead ECGs, urgent Cardiology consult for early coronary angiography. NEVER perform an exercise stress test.",
    inv_ar: "تروبونين متسلسل، تخطيطات متكررة، واستشارة قلب عاجلة للقسطرة التشخيصية المبكرة. يُمنع منعاً باتاً إجراء اختبار المجهود.",
    ttt_en: "Treat as high-risk ACS (Aspirin 300 mg, anticoagulation, telemetry) and arrange urgent coronary angiography/PCI; avoid stress testing (risk of massive anterior MI/VF).",
    ttt_ar: "علاج كمتلازمة شريان تاجي حادة عالية الخطورة (أسبرين، مضاد تخثر، مراقبة) مع قسطرة عاجلة؛ تجنب اختبار المجهود لخطر الجلطة الأمامية والرجفان البطيني.",
  }),
  DE_WINTER_T_WAVES: mk({
    title_en: "De Winter T-Waves (LAD Occlusion STEMI Equivalent)",
    title_ar: "موجات دي وينتر (مكافئ STEMI لانسداد الشريان LAD)",
    explanation_en:
      "Upsloping ST depression >1 mm at the J-point in V1–V6 continuing into tall, prominent symmetrical T-waves, often with 0.5–1 mm ST elevation in aVR — acute proximal LAD occlusion equivalent (LITFL Top 150, CC BY-NC-SA 4.0).",
    explanation_ar:
      "انخفاض ST صاعد >1 مم عند نقطة J في V1–V6 يتبعها موجات T طويلة متناظرة مع ارتفاع طفيف في aVR — مكافئ STEMI لانسداد حاد في الشريان LAD.",
    inv_en: "Immediate Cath Lab activation (do NOT delay for Troponin), serial ECGs every 10 min, BMP, and coagulation profile.",
    inv_ar: "تفعيل فوري لقسطرة القلب (لا تنتظر التروبونين)، تخطيط متكرر كل 10 دقائق، شوارد، وسيولة.",
    ttt_en: "Emergency reperfusion (Primary PCI) identical to anterior STEMI + Aspirin 300 mg + P2Y12 inhibitor + Heparin + defibrillator pads.",
    ttt_ar: "إعادة تروية فورية (قسطرة أولية) تماماً مثل الجلطة الأمامية الحادة + أسبرين 300 ملغ + مضاد صفائح + هيبارين.",
  }),
  BRUGADA_TYPE_1: mk({
    title_en: "Suspected Brugada Pattern (Type 1 / Type 2 — Verify V1–V2)",
    title_ar: "اشتباه نمط بروغادا (النوع 1 أو 2 — تحقق يدوياً من V1–V2)",
    explanation_en:
      "Coved ST-segment elevation >=2 mm in V1–V2 followed by a negative symmetrical T-wave — sodium channelopathy carrying high risk of polymorphic VT/VF and sudden cardiac death, often unmasked by fever or Na-channel blockers (LITFL Top 150, CC BY-NC-SA 4.0).",
    explanation_ar:
      "ارتفاع ST مقبب >=2 مم في V1–V2 متبوعاً بموجة T سلبية — اعتلال قنوات صوديوم يرفع خطر الرجفان البطيني والموت المفاجئ، وغالباً تكشفه الحمى أو حاصرات الصوديوم.",
    inv_en: "High-precordial ECG (V1–V2 in 2nd–3rd ICS), core temperature, BMP (K+/Ca2+), full drug review (BrugadaDrugs.org), and urgent EP consult.",
    inv_ar: "تخطيط بأقطاب صدرية عالية (V1–V2 في الفراغ الثاني/الثالث)، قياس الحرارة، شوارد، مراجعة الأدوية، واستشارة كهرباء قلب.",
    ttt_en: "Aggressively treat fever with paracetamol, stop all Na-channel blockers/TCAs, place on telemetry; if syncope/VT/VF or electrical storm, give Isoproterenol infusion and refer for ICD.",
    ttt_ar: "خافض حرارة فوري ومكثف للحمى، إيقاف حاصرات الصوديوم فوراً، مراقبة قلبية؛ ومع الإغماء أو العاصفة الكهربائية: إيزوبروتيرينول وزراعة صاعق داخلي (ICD).",
  }),
  WPW_PATTERN: mk({
    title_en: "Wolff-Parkinson-White (WPW) Pre-Excitation",
    title_ar: "متلازمة وولف-باركنسون-وايت (التنبيه المبكر WPW)",
    explanation_en:
      "Short PR interval (<120 ms), slurred QRS upstroke (Delta wave), and widened QRS (>110 ms) due to an accessory AV pathway (Bundle of Kent) (LITFL Top 150, CC BY-NC-SA 4.0).",
    explanation_ar:
      "قصر فترة PR (<120 مللي ثانية) مع موجة دلتا (Delta wave) واتساع QRS بسبب مسار توصيل إضافي (حزمة كنت).",
    inv_en: "12-lead ECG during sinus rhythm and palpitations, Electrolytes, TSH, Echocardiography (exclude Ebstein anomaly), and EP referral.",
    inv_ar: "تخطيط في النظم الجيبي وأثناء الخفقان، شوارد، غدة درقية، إيكو، وتحويل لكهرباء القلب.",
    ttt_en: "Asymptomatic isolated WPW: EP risk stratification. If orthodromic AVRT: vagal maneuvers/Adenosine. If pre-excited AFib: NEVER give AV-nodal blockers (Adenosine/Verapamil/Digoxin/Beta-blockers) — use Procainamide or synchronized cardioversion.",
    ttt_ar: "مع التسارع الأذيني البطيني الضيق: مناورات العصب الحائر/أدينوزين. مع الرجفان الأذيني المصاحب: يُمنع تماماً حاصرات العقدة الأذينية البطينية (أدينوزين/فيراباميل/ديجوكسين) — استخدم بروكايناميد أو صدمة متزامنة.",
  }),
  PRE_EXCITED_AFIB: mk({
    title_en: "Pre-Excited Atrial Fibrillation (WPW + AFib — CRITICAL)",
    title_ar: "رجفان أذيني مع تنبيه مبكر (WPW + AFib — حالة حرجة)",
    explanation_en:
      "Irregularly irregular, very rapid (>200 bpm) wide-complex tachycardia with beat-to-beat QRS morphology variation ('FBI' — Fast, Broad, Irregular) from rapid anterograde accessory pathway conduction (LITFL Top 150, CC BY-NC-SA 4.0).",
    explanation_ar:
      "تسارع بطيني عريض غير منتظم تماماً وسريع جداً (>200 نبضة/د) بتغير شكل QRS من نبضة لأخرى — خطر تحول فوري لـ Ventricular Fibrillation (VF).",
    inv_en: "Do NOT delay cardioversion if unstable. Stat BMP (K+/Mg2+), post-conversion 12-lead ECG (confirm delta waves), and urgent EP consult.",
    inv_ar: "لا تؤخر الصدمة إذا كان المريض غير مستقر. شوارد عاجلة، تخطيط بعد الاستقرار لإثبات موجة دلتا، واستشارة كهرباء قلب عاجلة.",
    ttt_en: "Unstable: immediate synchronized DC cardioversion. Stable: IV Procainamide or Ibutilide. STRICTLY AVOID Adenosine, Verapamil, Diltiazem, Digoxin, and Amiodarone (risk of VF).",
    ttt_ar: "غير مستقر: صدمة كهربائية متزامنة فوراً. مستقر: بروكايناميد وريدي. ممنوع منعاً باتاً: أدينوزين، فيراباميل، ديلتيازيم، ديجوكسين، وأميودارون لخطر الرجفان البطيني.",
  }),
  HYPERKALEMIA: mk({
    title_en: "Hyperkalemia (Peaked T-Waves / QRS Widening / Sine Wave)",
    title_ar: "فرط بوتاسيوم الدم (موجات T مدببة / اتساع QRS)",
    explanation_en:
      "Progressive ECG toxicity: tall narrow tented T-waves -> PR prolongation / flat P-waves -> bizarre QRS widening -> sine-wave pattern and VF/asystole (LITFL Top 150, CC BY-NC-SA 4.0).",
    explanation_ar:
      "تسمم قلبي متدرج: موجات T مدببة طويلة ← استطالة PR واختفاء P ← اتساع QRS ← موجة جيبية وتوقف قلب.",
    inv_en: "Stat VBG/ABG potassium, formal BMP/creatinine, glucose, CK, and serial ECGs every 10–15 min.",
    inv_ar: "بوتاسيوم فوري بغازات الدم (VBG)، وظائف كلى، سكر، إنزيم عضلات، وتخطيط كل 10–15 دقيقة.",
    ttt_en: "1) IV Calcium Gluconate 10% 10 mL (membrane stabilization), 2) IV Regular Insulin 10 U + Dextrose + nebulized Salbutamol (shift K+ intracellularly), 3) Sodium Bicarbonate if acidotic, 4) Loop diuretic / K-binder / urgent hemodialysis.",
    ttt_ar: "1) كالسيوم جلوكونات 10% وريدي فوراً لحماية القلب، 2) أنسولين نظامي + جلوكوز + جلسة سالبوتامول لإدخال البوتاسيوم للخلايا، 3) إزالة البوتاسيوم (مدرات/غسيل كلوي عاجل).",
  }),
  TCA_SODIUM_BLOCKADE: mk({
    title_en: "Sodium-Channel Blockade / TCA Toxicity Pattern",
    title_ar: "تسمم Sodium-Channel Blockers / مضادات الاكتئاب ثلاثية الحلقات (TCA)",
    explanation_en:
      "Sinus tachycardia + QRS widening >100 ms (seizure risk) / >160 ms (VT risk) + terminal R-wave >3 mm or R/S >0.7 in aVR + right axis deviation (LITFL Top 150, CC BY-NC-SA 4.0).",
    explanation_ar:
      "تسارع جيبي + اتساع QRS (>100–160 مللي ثانية) + موجة R نهائية >3 مم في aVR وانحراف محور أيمن — علامة مميزة لتسمم TCA أو حاصرات الصوديوم.",
    inv_en: "Stat VBG/ABG (pH target 7.50–7.55), BMP, lactate, toxicology screen, and serial ECGs every 10–15 min.",
    inv_ar: "غازات دم فورية (الهدف pH بين 7.50–7.55)، شوارد، لاكتات، فحص سموم، وتخطيط متكرر.",
    ttt_en: "Immediate IV Sodium Bicarbonate boluses (1–2 mEq/kg) titrated to narrow QRS and maintain pH 7.50–7.55; benzodiazepines for seizures; avoid Class IA/IC antiarrhythmics and Physostigmine.",
    ttt_ar: "جرعات فورية من بيكربونات الصوديوم الوريدية (1–2 ملي مكافئ/كجم) لتضييق QRS والحفاظ على pH 7.50–7.55؛ بنزوديازيبين للتشنجات.",
  }),
  ACUTE_PERICARDITIS: mk({
    title_en: "Acute Pericarditis (Diffuse Concave STE + PR Depression)",
    title_ar: "التهاب التامور الحاد (ارتفاع ST مقعر منتشر + انخفاض PR)",
    explanation_en:
      "Widespread concave ('saddle-shaped') ST elevation across multiple territories with PR depression (and reciprocal ST depression + PR elevation in aVR) and Spodick sign (LITFL Top 150, CC BY-NC-SA 4.0).",
    explanation_ar:
      "ارتفاع ST مقعر منتشر في معظم المساري مع انخفاض PR (وارتفاع PR مع انخفاض ST في aVR).",
    inv_en: "CRP/ESR, hs-Troponin (exclude myopericarditis), CBC, Chest X-ray, and bedside Echocardiography (check for effusion/tamponade).",
    inv_ar: "CRP/ESR، تروبونين عالي الحساسية (لاستبعاد التهاب عضلة القلب)، صورة دم، أشعة صدر، وإيكو لاستبعاد الانصباب التأموري.",
    ttt_en: "High-dose NSAID (Ibuprofen/Aspirin) + Colchicine (3 months) + PPI; restrict strenuous exercise; urgent pericardiocentesis if tamponade develops.",
    ttt_ar: "مضادات التهاب بجرعة عالية (أيبوبروفين/أسبرين) + كولشيسين 3 شهور + مثبط مضخة بروتون؛ بزل تأموري عاجل لو وجد Cardiac Tamponade.",
  }),
  PULMONARY_EMBOLISM_S1Q3T3: mk({
    title_en: "Suspected PE — Evaluate Wells / D-dimer / CTPA",
    title_ar: "اشتباه PE: قيّم Wells / D-dimer / CTPA",
    explanation_en:
      "Sinus tachycardia with T-wave inversions simultaneously in right precordial (V1–V4) and inferior (II, III, aVF) leads, new RBBB, RAD, or S1Q3T3 pattern (LITFL Top 150, CC BY-NC-SA 4.0).",
    explanation_ar:
      "تسارع جيبي مع انقلاب موجات T في المساري الأمامية اليمنى (V1–V4) والسفلية (II, III, aVF) معاً أو نمط S1Q3T3 — علامة قوية لإجهاد البطين الأيمن والجلطة الرئوية.",
    inv_en: "Wells/PERC score, D-dimer or urgent CT Pulmonary Angiography (CTPA), bedside Echo (McConnell sign / RV dilation), ABG, Troponin, and BNP.",
    inv_ar: "تقييم Wells، تحليل D-dimer أو أشعة مقطعية بالصبغة لشرايين الرئة (CTPA)، إيكو بجانب السرير، غازات دم، وتروبونين.",
    ttt_en: "O2 for SpO2 <92%, immediate anticoagulation (LMWH/UFH) if no contraindication; systemic thrombolysis or catheter thrombectomy if massive PE with hemodynamic shock.",
    ttt_ar: "أكسجين عند نقص التشبع، مضاد تخثر فوري (هيبارين/إينوكسابارين)؛ ومذيب جلطة وريدي إذا كانت الجلطة الرئوية مصحوبة بصدمة.",
  }),
  VENTRICULAR_TACHYCARDIA: mk({
    title_en: "Monomorphic Ventricular Tachycardia (VT — CRITICAL)",
    title_ar: "تسارع بطيني أحادي الشكل (VT — حالة حرجة)",
    explanation_en:
      "Regular wide-complex tachycardia (QRS >120 ms) with AV dissociation, capture/fusion beats, extreme northwest axis, or Brugada/Vereckei criteria — treat any WCT in structural heart disease as VT until proven otherwise (LITFL Top 150, CC BY-NC-SA 4.0).",
    explanation_ar:
      "تسارع منتظم عريض المركب (QRS >120 مللي ثانية) مع تفكك أذيني بطيني أو نبضات Capture/Fusion — يُعامل أي تسارع عريض كـ VT حتى يثبت العكس.",
    inv_en: "Check pulse/BP immediately. Stat BMP (K+/Mg2+), hs-Troponin, post-conversion 12-lead ECG, and urgent Cardiology/EP consult.",
    inv_ar: "افحص النبض والضغط فوراً. شوارد (K+/Mg2+)، تروبونين، تخطيط بعد الاستقرار، واستشارة قلب عاجلة.",
    ttt_en: "Pulseless: immediate unsynchronized defibrillation + CPR (ACLS). Unstable with pulse: immediate synchronized DC cardioversion. Stable: IV Amiodarone 150 mg over 10 min or Procainamide; correct K+/Mg2+.",
    ttt_ar: "بدون نبض: صدمة غير متزامنة + إنعاش قلبي رئوي فوراً. غير مستقر مع نبض: صدمة متزامنة. مستقر: أميودارون 150 ملغ وريدي ببطء أو بروكايناميد مع تصحيح الشوارد.",
  }),
  TORSADES_DE_POINTES: mk({
    title_en: "Torsades de Pointes (Polymorphic VT + Prolonged QT)",
    title_ar: "تورساد دي بوانت (تسارع بطيني متعدد الأشكال مع استطالة QT)",
    explanation_en:
      "Polymorphic VT with QRS complexes 'twisting around the isoelectric baseline' in the setting of baseline QTc prolongation (>500 ms) or hypomagnesemia/hypokalemia (LITFL Top 150, CC BY-NC-SA 4.0).",
    explanation_ar:
      "تسارع بطيني متعدد الأشكال تلتف فيه مركبات QRS حول الخط القاعدي على خلفية استطالة QTc (>500 مللي ثانية).",
    inv_en: "Stat BMP (K+, Mg2+, ionized Ca2+), medication review (QT-prolonging drugs), and baseline ECG post-termination.",
    inv_ar: "شوارد عاجلة (بوتاسيوم، ماغنيسيوم، كالسيوم)، مراجعة الأدوية المطيلة للـ QT، وتخطيط بعد توقف النوبة.",
    ttt_en: "Unstable/pulseless: immediate defibrillation. First-line drug (even if Mg2+ normal): IV Magnesium Sulfate 2 g over 2–5 min; stop offending drugs; repleting K+ >4.0; overdrive pacing/Isoproterenol if pause-dependent.",
    ttt_ar: "غير مستقر: صدمة كهربائية فورية. العلاج الأول: سلفات ماغنيسيوم 2 جم وريدي خلال 2–5 دقائق حتى لو الماغنيسيوم طبيعي + إيقاف الأدوية المسببة ورفع البوتاسيوم >4.0.",
  }),
  DEXTROCARDIA_LEAD_REVERSAL: mk({
    title_en: "Limb Lead Reversal vs. Dextrocardia",
    title_ar: "عكس أقطاب الأطراف مقابل انقلاب القلب لليمين (Dextrocardia)",
    explanation_en:
      "Global negativity in lead I (inverted P, QRS, T) and positive R-wave in aVR. Normal precordial R-wave progression favors LA/RA limb lead reversal; absent precordial R-wave progression (decreasing V1->V6) indicates true Dextrocardia (LITFL Top 150, CC BY-NC-SA 4.0).",
    explanation_ar:
      "سلبية كاملة في المسرى I مع إيجابية aVR: إذا كان تدرج موجة R الصدرية طبيعياً فهو عكس أقطاب الأطراف؛ وإذا تناقصت موجة R من V1 إلى V6 فهو انقلاب قلب حقيقي (Dextrocardia).",
    inv_en: "Check electrode placement and repeat 12-lead ECG. If true dextrocardia suspected, perform right-sided precordial ECG (V3R–V6R) and Chest X-ray.",
    inv_ar: "تأكد من وضع الأقطاب وأعد التخطيط. إذا اشتبهت في انقلاب القلب الحقيقي، اطلب مساري صدرية يمنى (V3R–V6R) وأشعة صدر.",
    ttt_en: "Correct misplaced electrodes immediately so ischemic/axis misdiagnosis is avoided. Isolated dextrocardia requires no emergency treatment unless congenital heart disease is present.",
    ttt_ar: "تصحيح وضع الأقطاب فوراً لتفادي تشخيص خاطئ. انقلاب القلب المعزول لا يحتاج علاجاً طارئاً.",
  }),
  BIFASCICULAR_BLOCK: mk({
    title_en: "Bifascicular Block (RBBB + Fascicular Block)",
    title_ar: "إحصار ثنائي الحزم (RBBB + LAFB/LPFB)",
    explanation_en:
      "Combined Right Bundle Branch Block (QRS ≥120 ms, rsR' in V1–V2) plus Left Anterior or Left Posterior Fascicular Block, leaving conduction dependent on one remaining fascicle.",
    explanation_ar:
      "اجتماع إحصار الحزمة اليمنى (RBBB) مع إحصار الحُزيمة الأمامية أو الخلفية اليسرى، مما يجعل التوصيل البطيني معتمداً على حُزيمة واحدة متبقية.",
    inv_en:
      "Check PR interval for concomitant 1st-degree AVB, compare with prior ECG, check Troponin if chest pain (new RBBB + LAFB = high-risk proximal LAD), and Echo for structural disease.",
    inv_ar:
      "افحص PR لاحتمال وجود إحصار درجة أولى، قارن بتخطيط سابق، اطلب تروبونين مع ألم الصدر (RBBB + LAFB جديد = خطورة LAD قريب)، وإيكو قلب.",
    ttt_en:
      "Chronic asymptomatic bifascicular block needs routine follow-up only. If syncope or acute ischemic chest pain is present, admit for telemetry and urgent Cardiology evaluation.",
    ttt_ar:
      "الحالة المزمنة بدون أعراض تكتفي بالمتابعة الدورية. مع إغماء أو ألم صدري حاد: حجز بالمراقبة وتقييم قلب عاجل.",
  }),
  BRUGADA_TYPE_2: mk({
    title_en: "Brugada Pattern (Type 2 — Saddleback)",
    title_ar: "نمط بروجادا (النوع الثاني — Saddleback)",
    explanation_en: "Saddleback-shaped ST elevation >=2 mm in V1–V2 with a positive or biphasic T wave. Non-diagnostic alone, but may unmask into Type 1 during fever or sodium-channel blocker exposure.",
    explanation_ar: "ارتفاع سرجي الشكل في قطعة ST بـ V1–V2 (>= 2 مم) مع موجة T موجبة أو ثنائية الطور. غير تشخيصي بمفرده لكنه قد يتحول للنوع الأول مع الحمى أو حاصرات الصوديوم.",
    inv_en: "Repeat ECG with high precordial leads (V1–V2 in 2nd/3rd ICS), check temperature, electrolytes, and family history of sudden cardiac death; Cardiology/EP referral.",
    inv_ar: "أعد التخطيط بأقطاب صدرية مرتفعة (المسافة الثانية/الثالثة)، افحص الحرارة والشوارد وتاريخ الموت المفاجئ بالعائلة، وحوّل للقلب.",
    ttt_en: "Treat fever aggressively with antipyretics, avoid Brugada-triggering drugs (brugadadrugs.org), and escalate urgently if syncope occurs.",
    ttt_ar: "عالج الحمى فوراً بخوافض الحرارة، تجنب الأدوية المحفزة لبروجادا، وصعّد الحالة عاجلاً مع الإغماء.",
  }),
  CARDIAC_TAMPONADE_SUSPECTED: mk({
    title_en: "Suspected Cardiac Tamponade (Low Voltage + Alternans / Tachycardia)",
    title_ar: "اشتباه اندحاس قلبي (فولتية منخفضة + تناوب كهربائي)",
    explanation_en: "Low limb-lead QRS voltage paired with electrical alternans (beat-to-beat QRS amplitude swing) or sinus tachycardia strongly raises suspicion for large pericardial effusion with tamponade physiology.",
    explanation_ar: "انخفاض فولتية QRS في أقطاب الأطراف مع التناوب الكهربائي أو التسارع الجيبي يرجّح بشدة وجود انصباب تاموري كبير مع Cardiac Tamponade.",
    inv_en: "Immediate bedside POCUS / Echocardiogram to assess pericardial effusion, RA/RV diastolic collapse, and IVC plethora; check BP and pulsus paradoxus.",
    inv_ar: "إيكو طارئ بجانب السرير فوراً لتقييم الانصباب التاموري وانخماص الأذين/البطين الأيمن، مع قياس الضغط والنبض المتناقض.",
    ttt_en: "Urgent pericardiocentesis if hemodynamically unstable; give cautious IV fluid bolus as a bridge and avoid positive-pressure intubation until effusion is drained if possible.",
    ttt_ar: "بزل تاموري عاجل عند عدم الاستقرار، مع سوائل وريدية حذرة كجسر مؤقت وتجنب التنبيب بالضغط الإيجابي قبل التفريغ قدر الإمكان.",
  }),
  COMPLETE_HEART_BLOCK: mk({
    title_en: "Complete Heart Block (3rd-Degree AV Block)",
    title_ar: "إحصار قلبي كامل (إحصار أذيني بطيني من الدرجة الثالثة)",
    explanation_en: "Complete AV dissociation where P waves march regularly at a faster atrial rate totally independent of a slower junctional or ventricular escape rhythm.",
    explanation_ar: "تفكك أذيني بطيني كامل حيث تسير موجات P بانتظام أسرع ومستقلة تماماً عن نظم هروب بطيني أو وصلي أبطأ.",
    inv_en: "Stat 12-lead ECG (rule out inferior/anterior STEMI), BMP (K+/Mg2+), Troponin, TSH, and medication review (beta-blockers, CCBs, digoxin).",
    inv_ar: "تخطيط 12 قطب لاستبعاد جلطة حادة، شوارد (K+/Mg2+)، تروبونين، وظائف غدة درقية، ومراجعة أدوية خفض النبض.",
    ttt_en: "Apply transcutaneous pacing pads immediately. Give Atropine 1 mg IV only for narrow-QRS junctional escape while preparing transcutaneous/transvenous pacing and Cardiology consult.",
    ttt_ar: "ضع أقطاب التنظيم الخارجي فوراً. أتروبين 1 مجم وريدياً فقط مع QRS ضيق أثناء تجهيز المنظم الخارجي/الوريدي واستشارة القلب.",
  }),
  HYPERKALEMIA_SEVERE: mk({
    title_en: "Severe Hyperkalemia (Wide QRS / Absent P / Sine-Wave)",
    title_ar: "ارتفاع بوتاسيوم شديد حرج (QRS عريض / موجة جيبية)",
    explanation_en: "Life-threatening hyperkalemic cardiotoxicity manifesting as peaked T waves progressing to P-wave flattening/loss, wide QRS, or sine-wave pattern with imminent VF/asystole risk.",
    explanation_ar: "تسمم قلبي مهدد للحياة بسبب ارتفاع البوتاسيوم الشديد يظهر بموجات T مدببة مع تسطح/غياب P واتساع QRS أو نمط موجة جيبية مع خطر توقف قلبي وشيك.",
    inv_en: "Do NOT wait for lab confirmation to stabilize membrane. Draw stat VBG/ABG K+, BMP, creatinine, glucose, and continuous cardiac telemetry.",
    inv_ar: "لا تنتظر نتيجة المعمل لحماية القلب. اسحب غازات دم للبوتاسيوم فوراً، وظائف كلى، سكر، ومراقبة قلبية مستمرة.",
    ttt_en: "Immediate IV Calcium Gluconate (1–2 g over 2–3 min) for membrane stabilization, followed by IV Insulin + Dextrose, nebulized Albuterol, and urgent nephrology/dialysis.",
    ttt_ar: "جلوكونات كالسيوم وريدي فوراً (1–2 جم خلال 2–3 دقائق) لحماية عضلة القلب، يليه أنسولين + دكستروز، نيبولايزر سالبيوتامول، وغسيل كلوي عاجل.",
  }),
  HYPOKALEMIA: mk({
    title_en: "Hypokalemia Pattern (Prominent U Waves / ST-T Flattening)",
    title_ar: "نقص البوتاسيوم (موجات U بارزة وتسطح T)",
    explanation_en: "Flattened/inverted T waves, ST depression, and prominent U waves (>=1.5 mm) creating apparent QT/QU prolongation that predisposes to Torsades de Pointes.",
    explanation_ar: "تسطح أو انقلاب موجات T مع انخفاض ST وبروز موجات U (>= 1.5 مم) مما يطيل فترة QU ويهيئ لاضطراب Torsades de Pointes.",
    inv_en: "Stat serum K+, Mg2+, Ca2+, BMP, and review diuretics, vomiting/diarrhea, or insulin therapy.",
    inv_ar: "قياس فوري للبوتاسيوم والماغنيسيوم والكالسيوم بالدم، ومراجعة مدرات البول أو القيء/الإسهال.",
    ttt_en: "Replete Potassium (oral or monitored IV KCl) AND correct Magnesium concurrently; place on telemetry if K+ <3.0 mEq/L or ectopy is present.",
    ttt_ar: "تعويض البوتاسيوم (فموي أو وريدي بمراقبة) مع تعويض الماغنيسيوم بالتوازي، ومراقبة قلبية إذا كان البوتاسيوم < 3.0.",
  }),
  HYPOTHERMIA_OSBORN: mk({
    title_en: "Hypothermia — Osborn (J) Waves",
    title_ar: "انخفاض حرارة الجسم الشديد — موجات أوزبورن (J Waves)",
    explanation_en: "Positive deflection at the J-point (Osborn wave) typically accompanied by sinus bradycardia, prolonged PR/QRS/QT intervals, and shivering baseline artifact.",
    explanation_ar: "نتوء موجب عند نقطة J (موجة أوزبورن) يصاحبه عادة بطء نبض وإطالة فترات PR/QRS/QT وارتعاش في الخط الأساسي.",
    inv_en: "Measure core temperature (esophageal/rectal probe), BMP, glucose, lactate, coagulation, and continuous telemetry.",
    inv_ar: "قياس الحرارة المركزية، شوارد، سكر، لاكتات، سيولة، ومراقبة قلبية مستمرة.",
    ttt_en: "Gentle handling (avoid triggering VF), active core rewarming, warm IV fluids; note that antiarrhythmics and defibrillation are less effective below 30°C.",
    ttt_ar: "التعامل بلطف شديد لتجنب الرجفان البطيني، تدفئة مركزية نشطة وسوائل دافئة، مع العلم أن الصدمات والأدوية أقل فعالية تحت 30 درجة.",
  }),
  LEAD_REVERSAL_RA_LA: mk({
    title_en: "Limb Lead Reversal (RA–LA Swap)",
    title_ar: "عكس أقطاب الأطراف (تبديل اليد اليمنى واليسرى RA–LA)",
    explanation_en: "Global inversion of P, QRS, and T waves in Lead I with upright complexes in aVR, while precordial R-wave progression (V1–V6) remains normal (ruling out true dextrocardia).",
    explanation_ar: "انقلاب شامل لموجات P وQRS وT في القطب الأول (Lead I) مع انعكاس إيجابي في aVR، بينما يبقى تدرج موجة R طبيعياً في V1–V6 (ما يستبعد انقلاب القلب الحقيقي).",
    inv_en: "Inspect limb electrode placement immediately and repeat a verified 12-lead ECG before acting on any axis or lateral MI impression.",
    inv_ar: "راجع تركيب أقطاب اليدين فوراً وأعد عمل تخطيط 12 قطب قبل الاعتماد على أي تشخيص.",
    ttt_en: "No clinical intervention for artifact; re-acquire ECG with proper RA/LA/LL/RL placement.",
    ttt_ar: "لا يوجد تدخل علاجي؛ فقط أعد التخطيط بعد تصحيح أماكن الأقطاب.",
  }),
  LMCA_OCCLUSION: mk({
    title_en: "Suspected Left Main / Multivessel Occlusion (aVR STE + Diffuse STD)",
    title_ar: "اشتباه انسداد الشريان التاجي الرئيسي الأيسر (LMCA / متعدد الشرايين)",
    explanation_en: "ST elevation in aVR (>=1 mm) paired with widespread horizontal ST depression in >=6 leads indicates severe global subendocardial ischemia from Left Main or proximal LAD/triple-vessel disease.",
    explanation_ar: "ارتفاع ST في aVR (>= 1 مم) مع انخفاض ST منتشر في >= 6 اتجاهات يشير لإقفار شديد شامل بسبب انسداد الشريان الرئيسي الأيسر أو مرض ثلاثي الشرايين.",
    inv_en: "Immediate Cardiology consult, stat hs-Troponin, CBC, BMP, coagulation, and bedside Echo; rule out severe anemia, shock, or aortic dissection.",
    inv_ar: "استشارة قلب عاجلة فوراً، تروبونين، صورة دم، شوارد، سيولة، وإيكو بجانب السرير مع استبعاد الأنيميا الحادة وتسلخ الأبهر.",
    ttt_en: "Urgent invasive angiography/revascularization pathway; give Aspirin + Heparin and hold P2Y12 loading until Cardiology decides on PCI vs CABG.",
    ttt_ar: "تجهيز عاجل للقسطرة التشخيصية؛ أعطِ أسبرين وهيبارين وناقش طبيب القلب قبل تحميل مثبط P2Y12 لاحتمال الحاجة لجراحة قلب مفتوح.",
  }),
  LONG_QT_CRITICAL: mk({
    title_en: "Critical QT Prolongation (QTc >=500 ms — Torsades Risk)",
    title_ar: "إطالة حرجة في فترة QT (QTc >= 500 ms — خطر Torsades)",
    explanation_en: "Markedly prolonged corrected QT interval (>=500 ms) carries a high immediate risk of R-on-T premature ventricular beats triggering Torsades de Pointes.",
    explanation_ar: "إطالة شديدة في فترة QTc (>= 500 مللي ثانية) تحمل خطراً عالياً لحدوث ضربات مبكرة تطلق اضطراب Torsades de Pointes المهدد للحياة.",
    inv_en: "Stat K+, Mg2+, Ca2+, full medication audit (macrolides, fluoroquinolones, antipsychotics, antiarrhythmics, ondansetron), and continuous telemetry.",
    inv_ar: "قياس فوري للبوتاسيوم والماغنيسيوم والكالسيوم، مراجعة كل الأدوية المطيلة لـ QT، ومراقبة قلبية مستمرة.",
    ttt_en: "Stop all QT-prolonging drugs immediately, give IV Magnesium Sulfate 2 g even if Mg2+ is normal, replete K+ to >4.0 mEq/L, and keep defibrillator pads ready.",
    ttt_ar: "أوقف كل الأدوية المطيلة لـ QT فوراً، أعطِ سلفات ماغنيسيوم 2 جم وريدياً، ارفع البوتاسيوم فوق 4.0، وجهّز جهاز الصدمات.",
  }),
  MAT: mk({
    title_en: "Multifocal Atrial Tachycardia (MAT)",
    title_ar: "Multifocal Atrial Tachycardia (MAT)",
    explanation_en: "Irregular tachycardia (>100 bpm) with >=3 distinct P-wave morphologies and varying PR intervals, classically associated with severe COPD/hypoxia or hypomagnesemia.",
    explanation_ar: "تسارع غير منتظم (> 100 نبضة/د) مع وجود 3 أشكال مختلفة أو أكثر لموجة P واختلاف فترات PR، يرتبط غالباً بمرض السدة الرئوية ونقص الأكسجة.",
    inv_en: "Check SpO2/ABG, Chest X-ray, serum K+/Mg2+, and assess for COPD exacerbation, pneumonia, or heart failure.",
    inv_ar: "افحص الأكسجين وغازات الدم، أشعة صدر، بوتاسيوم وماغنيسيوم، وقيّم تفاقم السدة الرئوية أو الالتهاب الرئوي.",
    ttt_en: "Treat the underlying pulmonary/metabolic trigger first (O2, bronchodilators, IV Magnesium); avoid cardioversion (ineffective) and use beta-blockers cautiously in bronchospasm.",
    ttt_ar: "عالج السبب الرئوي والشوارد أولاً (أكسجين، موسعات شعب، ماغنيسيوم وريدي)؛ الصدمة الكهربائية غير فعالة في MAT.",
  }),
  MOBITZ_I_AV_BLOCK: mk({
    title_en: "2nd-Degree AV Block — Mobitz Type I (Wenckebach)",
    title_ar: "إحصار أذيني بطيني درجة ثانية — موبيتز النوع الأول (Wenckebach)",
    explanation_en: "Progressive PR interval prolongation beat-by-beat until a P wave fails to conduct (dropped QRS), typically localized to the AV node and often benign or vagally mediated.",
    explanation_ar: "إطالة تدريجية في فترة PR نبضة بعد أخرى حتى تسقط موجة QRS واحدة، ويكون الخلل عادة في العقدة الأذينية البطينية وغالباً حميد أو مرتبط بالتهاب/عصب حائر.",
    inv_en: "Check medications (beta-blockers, CCBs, digoxin), electrolytes, and rule out inferior ischemia if symptomatic.",
    inv_ar: "راجع أدوية خفض النبض والشوارد واستبعد إقفار الجدار السفلي إذا وُجدت أعراض.",
    ttt_en: "Observe without pacing if asymptomatic; give Atropine if symptomatic bradycardia occurs and hold offending AV-nodal blockers.",
    ttt_ar: "المتابعة بدون منظم إذا كان بدون أعراض؛ أعطِ أتروبين مع البطء المصحوب بأعراض وأوقف الأدوية المسببة.",
  }),
  MOBITZ_II_AV_BLOCK: mk({
    title_en: "2nd-Degree AV Block — Mobitz Type II (High-Risk Infranodal)",
    title_ar: "إحصار أذيني بطيني درجة ثانية — موبيتز النوع الثاني (عالي الخطورة)",
    explanation_en: "Constant PR intervals with sudden, unpredictable dropped QRS complexes reflecting infranodal (His-Purkinje) disease with high risk of sudden progression to Complete Heart Block.",
    explanation_ar: "ثبات فترة PR مع سقوط مفاجئ وغير متوقع لمركب QRS مما يعكس إصابة تحت العقدة الأذينية البطينية مع خطر عالٍ للتحول المفاجئ لإحصار قلبي كامل.",
    inv_en: "Continuous telemetry, Troponin, BMP (K+), medication review, and urgent Cardiology/EP evaluation.",
    inv_ar: "مراقبة قلبية مستمرة، تروبونين، شوارد، مراجعة الأدوية، واستشارة قلب عاجلة.",
    ttt_en: "Place transcutaneous pacing pads immediately (Atropine is usually ineffective and may worsen infranodal block); prepare for permanent pacemaker.",
    ttt_ar: "ضع أقطاب التنظيم الخارجي فوراً (الأتروبين غالباً غير فعال وقد يزيد الإحصار) وحضّر لتركيب منظم ضربات دائم.",
  }),
  POSTERIOR_STEMI: mk({
    title_en: "Posterior Wall STEMI (LCx / RCA Territory)",
    title_ar: "احتشاء الجدار الخلفي الحاد للقلب (Posterior STEMI)",
    explanation_en: "Horizontal ST depression with tall broad R waves and upright T waves in V1–V3 (mirror image of posterior STE), confirmed by >=0.5 mm ST elevation in posterior leads V7–V9.",
    explanation_ar: "انخفاض أفقي في ST مع موجات R طويلة وT موجبة في V1–V3 (صورة معكوسة لارتفاع ST الخلفي)، ويُؤكد بارتفاع ST >= 0.5 مم في الأقطاب الخلفية V7–V9.",
    inv_en: "Obtain immediate posterior leads (V7–V9) and right-sided leads (V4R if inferior STE coexists); draw stat Troponin and labs without delaying PCI.",
    inv_ar: "اعمل أقطاباً خلفية (V7–V9) فوراً وأقطاباً يمنى عند وجود جلطة سفلية، واسحب تروبونين دون تأخير القسطرة.",
    ttt_en: "Treat as acute STEMI: activate Cath Lab for immediate Primary PCI, give Aspirin + P2Y12 + IV Heparin.",
    ttt_ar: "يُعامل كـ STEMI حاد: تفعيل معمل القسطرة فوراً مع أسبرين + مثبط P2Y12 + هيبارين وريدي.",
  }),
  PREEXCITED_AF: mk({
    title_en: "Pre-Excited Atrial Fibrillation (WPW + AFib — Lethal Trap)",
    title_ar: "رجفان أذيني مع تنبيه مبكر (WPW + AFib — فخ قاتل)",
    explanation_en: "Fast, irregularly irregular wide-complex tachycardia with beat-to-beat QRS morphology variation caused by rapid conduction down an accessory pathway (WPW).",
    explanation_ar: "تسارع سريع غير منتظم بمركب QRS عريض ومتغير الشكل بسبب التوصيل السريع عبر مسار إضافي (WPW).",
    inv_en: "Immediate continuous defibrillator monitoring and 12-lead documentation if stable; check electrolytes.",
    inv_ar: "مراقبة فورية على جهاز الصدمات وتوثيق تخطيط 12 قطب إذا كان مستقراً مع فحص الشوارد.",
    ttt_en: "AVOID ALL AV-nodal blockers (Adenosine, Verapamil, Diltiazem, Digoxin, Amiodarone, Beta-blockers) — they can trigger VF! Perform immediate Synchronized Cardioversion if unstable, or IV Procainamide if stable.",
    ttt_ar: "تجنب تماماً كل مثبطات العقدة الأذينية (أدينوزين، فيراباميل، ديلتيازيم، ديجوكسين، أميودارون، بيتا بلوكر) لأنها تطلق الرجفان البطيني! صدمة متزامنة فوراً مع عدم الاستقرار أو بروكاييناميد وريدي للمستقر.",
  }),
  PULMONARY_EMBOLISM: mk({
    title_en: "Suspected Pulmonary Embolism / Acute RV Strain",
    title_ar: "اشتباه Acute Pulmonary Embolism (PE) / إجهاد البطين الأيمن",
    explanation_en: "Sinus tachycardia paired with S1Q3T3 pattern or simultaneous T-wave inversions in V1–V4 and inferior leads reflects acute right ventricular pressure overload.",
    explanation_ar: "تسارع جيبي مع نمط S1Q3T3 أو انقلاب متزامن لموجات T في V1–V4 والأقطاب السفلية يعكس إجهاداً حاداً على البطين الأيمن.",
    inv_en: "Calculate Wells/PERC score, check SpO2, D-dimer (low/mod risk) or urgent CTPA (high risk), Troponin/BNP, and bedside Echo for RV dilation.",
    inv_ar: "احسب Wells Score، افحص الأكسجين، D-dimer أو أشعة مقطعية بالصبغة على الشريان الرئوي (CTPA)، تروبونين، وإيكو بجانب السرير.",
    ttt_en: "Support oxygenation, start anticoagulation (UFH/LMWH) if no contraindication, and consider systemic thrombolysis for massive PE with shock.",
    ttt_ar: "دعم الأكسجين، بدء مضادات التجلط (هيبارين/كليكسان) ما لم يوجد مانع، وتقييم مذيب الجلطة في الجلطة الجسيمة المصحوبة بصدمة.",
  }),
  RVH: mk({
    title_en: "Right Ventricular Hypertrophy (RVH)",
    title_ar: "تضخم البطين الأيمن (Right Ventricular Hypertrophy, RVH)",
    explanation_en: "Dominant R wave in V1 (R/S >1 or R >=7 mm) combined with right axis deviation (>+90°), often with right precordial ST-T strain.",
    explanation_ar: "موجة R مسيطرة في V1 مع انحراف المحور لليمين (> +90°)، وغالباً يصاحبها تغيرات إجهاد في الأقطاب الصدرية اليمنى.",
    inv_en: "Transthoracic Echocardiogram to evaluate RV wall thickness, pulmonary artery pressure, and congenital/valvular disease; rule out posterior MI or RBBB.",
    inv_ar: "إيكو على القلب لتقييم سمك البطين الأيمن وضغط الشريان الرئوي والصمامات مع استبعاد الجلطة الخلفية أو RBBB.",
    ttt_en: "Treat underlying cause (pulmonary hypertension, COPD, congenital heart disease, mitral stenosis).",
    ttt_ar: "علاج السبب الأساسي (ارتفاع ضغط الشريان الرئوي، السدة الرئوية، أمراض الصمامات).",
  }),
  RV_STEMI: mk({
    title_en: "Right Ventricular Infarction (RV STEMI — Preload Dependent)",
    title_ar: "احتشاء البطين الأيمن الحاد (RV STEMI)",
    explanation_en: "ST elevation in right-sided precordial leads (especially V4R >=0.5–1 mm), typically accompanying proximal RCA inferior STEMI.",
    explanation_ar: "ارتفاع ST في الأقطاب الصدرية اليمنى (خاصة V4R)، ويصاحب عادة احتشاء الجدار السفلي بسبب انسداد قريب في الشريان التاجي الأيمن (RCA).",
    inv_en: "Confirm V4R–V6R leads, continuous BP/telemetry, stat labs without delaying PCI.",
    inv_ar: "تأكيد أقطاب V4R–V6R ومراقبة مستمرة للضغط والنبض وتجهيز القسطرة دون تأخير.",
    ttt_en: "Activate Cath Lab immediately. STRICTLY AVOID nitrates, morphine, and diuretics (causes severe shock); give cautious IV crystalloid boluses to maintain RV preload.",
    ttt_ar: "تفعيل القسطرة فوراً. ممنوع تماماً النيترات والمورفين والمدرات لأنها تسبب هبوط ضغط حاد؛ أعطِ سوائل وريدية حذرة للحفاظ على امتلاء البطين الأيمن.",
  }),
  SGARBOSSA_POSITIVE: mk({
    title_en: "Sgarbossa / Modified Smith Positive (Acute MI in LBBB / Paced)",
    title_ar: "معايير Sgarbossa إيجابية (احتشاء حاد مع LBBB أو منظم)",
    explanation_en: "Concordant ST elevation >=1 mm, concordant ST depression >=1 mm in V1–V3, or excessively discordant ST elevation (|ST/S| >=0.25) indicates acute coronary occlusion despite LBBB or ventricular pacing.",
    explanation_ar: "ارتفاع ST متوافق >= 1 مم أو انخفاض متوافق في V1–V3 أو ارتفاع غير متوافق مفرط (|ST/S| >= 0.25) يؤكد احتشاءً حاداً رغم وجود LBBB أو Pacemaker.",
    inv_en: "Compare with prior ECG if immediately available without delaying reperfusion; stat Troponin and labs.",
    inv_ar: "قارن بتخطيط قديم إن توفر فوراً دون تأخير القسطرة مع سحب تروبونين.",
    ttt_en: "Activate Cath Lab immediately as a STEMI equivalent (Aspirin + P2Y12 + IV Heparin).",
    ttt_ar: "تفعيل معمل القسطرة فوراً كمعادل STEMI مع أسبرين + مثبط P2Y12 + هيبارين وريدي.",
  }),
  TCA_TOXICITY: mk({
    title_en: "Tricyclic Antidepressant / Sodium-Channel Blocker Toxicity",
    title_ar: "تسمم Tricyclic Antidepressants (TCA) / Sodium-Channel Blockers",
    explanation_en: "QRS widening (>=100 ms) with a tall terminal R wave in aVR (>=3 mm or R/S >0.7) and sinus tachycardia signals severe sodium-channel blockade with high seizure/VT risk.",
    explanation_ar: "اتساع QRS (>= 100 مللي ثانية) مع موجة R نهائية طويلة في aVR (>= 3 مم) وتسارع جيبي يدل على تسمم خطير بقنوات الصوديوم مع خطر تشنجات واضطرابات بطينية.",
    inv_en: "Serial ECGs every 10–15 min, VBG/ABG (pH), BMP, toxicology history, and continuous telemetry.",
    inv_ar: "تخطيطات متسلسلة كل 10–15 دقيقة، غازات دم (pH)، شوارد، ومراقبة قلبية مستمرة.",
    ttt_en: "Give immediate IV Sodium Bicarbonate boluses (1–2 mEq/kg) targeting QRS narrowing and serum pH 7.50–7.55; treat seizures with benzodiazepines and contact Poison Control.",
    ttt_ar: "بيكربونات صوديوم وريدي فوراً (1–2 ملي مكافئ/كجم) لتضييق QRS ورفع pH إلى 7.50–7.55، وبنزوديازيبين للتشنجات مع مركز السموم.",
  }),
  VF_OR_ASYSTOLE: mk({
    title_en: "Cardiac Arrest Rhythm (Ventricular Fibrillation / Asystole)",
    title_ar: "نظم توقف قلبي (رجفان بطيني / توقف انقباض)",
    explanation_en: "Lethal pulseless arrest rhythm requiring immediate ACLS resuscitation.",
    explanation_ar: "نظم توقف قلبي قاتل يتطلب بدء الإنعاش القلبي الرئوي المتقدم (ACLS) فوراً.",
    inv_en: "Confirm pulselessness in <10 seconds and check reversible H's & T's (hypoxia, hypovolemia, H+, hyper/hypokalemia, hypothermia, tension PTX, tamponade, toxins, thrombosis).",
    inv_ar: "تأكد من غياب النبض في أقل من 10 ثوانٍ وابحث عن الأسباب القابلة للعكس (H's & T's).",
    ttt_en: "Start high-quality CPR immediately. Defibrillate immediately for VF/pVT (every 2 min) + Epinephrine 1 mg IV q3–5 min + Amiodarone for refractory VF; for Asystole, CPR + Epinephrine (no shock).",
    ttt_ar: "ابدأ الإنعاش القلبي الرئوي فوراً. صدمة كهربائية فورية للرجفان البطيني + أدرينالين 1 مجم كل 3–5 دقائق + أميودارون؛ وفي التوقف الكامل إنعاش وأدرينالين بدون صدمة.",
  }),
  SECOND_DEGREE_AV_BLOCK: mk({
    title_en: "Second-Degree AV Block (Non-Conducted P Waves)",
    title_ar: "إحصار أذيني بطيني من الدرجة الثانية (Second-Degree Atrioventricular Block, 2AVB)",
    explanation_en:
      "At least one P wave is not followed by a QRS: some atrial impulses never reach the ventricles. The dropped beat is what separates this from first-degree block, where every P wave conducts. A PR that lengthens before the drop (Mobitz I) is usually nodal and benign; a constant PR with an abrupt drop (Mobitz II) or a fixed 2:1 pattern is infranodal and can progress to complete block.",
    explanation_ar:
      "موجة P واحدة على الأقل لا يتبعها QRS، أي أن بعض النبضات الأذينية لا تصل إلى البطينين. النبضة المحجوبة هي ما يفرّق هذا عن إحصار الدرجة الأولى (First-Degree AV Block) حيث تُوصَّل كل موجة P. استطالة PR قبل الحجب (Mobitz I) غالباً في العقدة الأذينية البطينية وحميدة، أما ثبات PR مع حجب مفاجئ (Mobitz II) أو نمط 2:1 ثابت فهو تحت العقدة وقد يتطور إلى إحصار تام.",
    inv_en:
      "Continuous telemetry and a rhythm strip documenting the P:QRS relationship; BMP (K+/Mg2+), digoxin level if applicable, hs-Troponin if ischemic, and a medication review for AV-nodal blockers.",
    inv_ar:
      "مراقبة تخطيط مستمرة وشريط إيقاع يوثّق علاقة P بـ QRS، مع شوارد (K+/Mg2+)، ومستوى ديجوكسين إن وُجد، وتروبونين عند الاشتباه بالإقفار، ومراجعة أدوية العقدة الأذينية البطينية.",
    ttt_en:
      "Treat reversible causes and stop offending AV-nodal drugs. Mobitz I without symptoms is observed; Mobitz II or 2:1 block needs transcutaneous pacing pads, atropine only while awaiting pacing, and an urgent cardiology consult for a permanent pacemaker.",
    ttt_ar:
      "عالج الأسباب القابلة للعكس وأوقف أدوية العقدة الأذينية البطينية. إحصار Mobitz I بدون أعراض يُراقب، أما Mobitz II أو إحصار 2:1 فيحتاج تجهيز منظم جلدي، والأتروبين مؤقتاً فقط لحين المنظم، واستشارة قلب عاجلة لتركيب منظم دائم.",
  }),
  PSVT: mk({
    title_en: "Paroxysmal Supraventricular Tachycardia (PSVT)",
    title_ar: "تسرع قلبي فوق بطيني انتيابي (Paroxysmal Supraventricular Tachycardia, PSVT)",
    explanation_en:
      "A re-entrant circuit that uses the AV node (AVNRT) or an accessory pathway (AVRT) starts and stops abruptly and drives the ventricles fast and strictly regular, usually 140-220 bpm with a narrow QRS. The P wave is buried in or just behind the QRS, so it is often invisible. Sinus tachycardia is the main look-alike: it is slower, varies with respiration and has a visible P before every QRS.",
    explanation_ar:
      "دائرة إعادة دخول تستخدم العقدة الأذينية البطينية (AVNRT) أو مساراً إضافياً (AVRT) تبدأ وتنتهي فجأة، فتدفع البطينين بسرعة منتظمة تماماً، عادة بين 140 و220 نبضة/دقيقة مع QRS ضيق. موجة P تكون مدفونة داخل QRS أو خلفه مباشرة فلا تُرى غالباً. تسرع القلب الجيبي هو أهم ما يشبهه: أبطأ، ويتغير مع التنفس، وله موجة P ظاهرة قبل كل QRS.",
    inv_en:
      "12-lead ECG during the episode (and a resting ECG after conversion for pre-excitation), TSH, electrolytes, hemoglobin; ambulatory monitoring if episodes are short and infrequent.",
    inv_ar:
      "تخطيط 12 قطباً أثناء النوبة (وتخطيط في الراحة بعد التحويل للبحث عن تنشيط مسبق)، وTSH والشوارد والهيموجلوبين، مع مراقبة متنقلة إذا كانت النوبات قصيرة ومتباعدة.",
    ttt_en:
      "Vagal maneuvers first; adenosine under supervision for a stable patient; synchronised cardioversion if unstable. Recurrent or disabling episodes: cardiology review for beta-blocker, calcium-channel blocker or ablation.",
    ttt_ar:
      "ابدأ بالمناورات المبهمية، ثم الأدينوزين تحت المراقبة للمريض المستقر، والتقويم الكهربائي المتزامن عند عدم الاستقرار. النوبات المتكررة أو المعيقة: إحالة قلبية لبحث حاصر بيتا أو حاصر قنوات الكالسيوم أو القسطرة العلاجية.",
  }),
  IVCD: mk({
    title_en: "Non-Specific Intraventricular Conduction Delay (IVCD)",
    title_ar: "تأخر توصيل داخل البطينين غير نوعي (IVCD)",
    explanation_en:
      "QRS duration >=110–120 ms without classic LBBB or RBBB morphology, reflecting diffuse intraventricular conduction slowing from myocardial scar, hypertrophy, cardiomyopathy, or drug/electrolyte effects.",
    explanation_ar:
      "اتساع مركب QRS (>=110–120 مللي ثانية) دون نمط LBBB أو RBBB كلاسيكي، مما يعكس بطء توصيل منتشر داخل البطينين بسبب تليّف عضلي أو تضخّم أو اعتلال عضلة القلب أو أدوية/شوارد.",
    action_en:
      "Compare with prior ECGs, check electrolytes (K+) and sodium-channel blocking drugs, and consider echocardiography if newly discovered or symptomatic.",
    action_ar:
      "قارن بتخطيط سابق، وافحص الشوارد (البوتاسيوم) والأدوية المثبطة لقنوات الصوديوم، وفكّر في عمل Echo إذا كان الاكتشاف حديثاً أو مصحوباً بأعراض.",
  }),
  ATRIAL_ECTOPY: mk({
    title_en: "Premature Atrial Complexes (PAC)",
    title_ar: "نبضات أذينية مبكرة (Premature Atrial Complexes, PAC)",
    explanation_en:
      "An ectopic atrial focus fires early, giving a premature P wave with a narrow QRS that matches the conducted beats, usually followed by a non-compensatory pause. Isolated PACs are common and benign; frequent or multifocal PACs can trigger atrial fibrillation, especially with structural heart disease.",
    explanation_ar:
      "بؤرة أذينية هاجرة تنطلق مبكراً فتعطي موجة P مبكرة مع QRS ضيق مماثل للمركبات الموصّلة، ويعقبها عادة وقفة غير تعويضية. النبضات الأذينية المبكرة (Premature Atrial Complexes, PAC) المعزولة شائعة وحميدة، لكن تكررها أو تعدد بؤرها قد يطلق الرجفان الأذيني خاصة مع مرض قلبي عضوي.",
    inv_en:
      "Review triggers (caffeine, alcohol, infection, hypoxia, hypokalemia, hyperthyroidism, stimulants, bronchodilators); check TSH, electrolytes and hemoglobin; ambulatory monitoring if palpitations are frequent.",
    inv_ar:
      "راجع المحفزات (كافيين، كحول، عدوى، نقص أكسجين، نقص بوتاسيوم، فرط نشاط الغدة الدرقية، منبهات، موسعات شعب)، واطلب TSH والشوارد والهيموجلوبين، مع مراقبة متنقلة إذا تكرر الخفقان.",
    ttt_en:
      "Reassure when asymptomatic. Correct triggers and electrolytes; beta-blockers may reduce symptoms in frequent PACs. Anticoagulation is not indicated for PACs alone.",
    ttt_ar:
      "طمأنة المريض عند غياب الأعراض، وتصحيح المحفزات والشوارد، وقد تقلل حاصرات بيتا الأعراض مع التكرار. لا حاجة لمضادات التخثر لمجرد وجود نبضات أذينية مبكرة.",
  }),
  VENTRICULAR_ECTOPY: mk({
    title_en: "Premature Ventricular Complexes (PVC)",
    title_ar: "نبضات بطينية مبكرة (Premature Ventricular Complexes, PVC)",
    explanation_en:
      "An ectopic ventricular focus fires before the next sinus beat, producing a wide, bizarre QRS with discordant ST-T and a compensatory pause. Isolated PVCs are common; frequent, multifocal, exercise-induced or R-on-T PVCs carry more risk and need a longer rhythm strip.",
    explanation_ar:
      "بؤرة هاجرة في البطين تنطلق قبل النبضة الجيبية التالية فتعطي QRS عريضاً غريب الشكل مع تغيرات ST-T معاكسة ووقفة تعويضية. النبضات البطينية المبكرة (Premature Ventricular Complexes, PVC) المعزولة شائعة، أما تكررها أو تعدد بؤرها أو ظهورها مع المجهود أو قرب قمة موجة T فيرفع الخطورة ويحتاج شريط إيقاع أطول.",
    inv_en:
      "BMP (K+/Mg2+/Ca2+), hs-Troponin to exclude ischemia, TSH, digoxin level if applicable, and QTc measurement for R-on-T risk; Echo if PVCs are frequent or structural disease is suspected.",
    inv_ar:
      "شوارد (K+/Mg2+/Ca2+)، وتروبونين لاستبعاد الإقفار، وTSH، ومستوى ديجوكسين إن وُجد، وقياس QTc لتقييم خطر R-on-T، مع إيكو إذا تكررت النبضات أو اشتبه مرض عضوي.",
    ttt_en:
      "Replete K+ (>4.0 mEq/L) and Mg2+ (>2.0 mg/dL), stop stimulants, treat ischemia and hypoxia. Beta-blockers for symptomatic or frequent PVCs; avoid Class IC antiarrhythmics in structural heart disease.",
    ttt_ar:
      "عوّض البوتاسيوم (>4.0) والمغنيسيوم (>2.0)، وأوقف المنبهات، وعالج الإقفار ونقص الأكسجين. حاصرات بيتا عند الأعراض أو التكرار، وتجنّب مضادات النظم Class IC في مرض القلب العضوي.",
  }),
  INFERIOR_POSTEROLATERAL_MI: mk({
    title_en: "Inferoposterolateral STEMI (Inferior, Posterior and Lateral Walls)",
    title_ar: "احتشاء عضلة القلب الحاد السفلي الخلفي الجانبي (Inferoposterolateral Myocardial Infarction, IPLMI)",
    explanation_en:
      "ST elevation in II, III and aVF together with lateral leads, plus mirror ST depression in V1-V3, means a large occlusion covering the inferior, posterior and lateral walls, usually a dominant right coronary or circumflex artery. The posterior extension is read from the V1-V3 depression because no standard lead faces the posterior wall.",
    explanation_ar:
      "ارتفاع ST في II وIII وaVF مع الأقطاب الجانبية، وانخفاض عكسي في V1-V3، يعني انسداداً كبيراً يشمل الجدار السفلي والخلفي والجانبي، وغالباً شريان تاجي أيمن مسيطر أو شريان محيطي (LCx). يُقرأ الامتداد الخلفي من انخفاض ST في V1-V3 لأن الجدار الخلفي لا يقابله قطب مباشر في تخطيط 12-lead.",
    inv_en:
      "Do not delay reperfusion for labs. Record V4R before nitrates, draw stat hs-Troponin, CBC, BMP and coagulation, and arrange bedside Echo if a mechanical complication is suspected.",
    inv_ar:
      "لا تؤخر إعادة التروية بانتظار التحاليل. سجّل V4R قبل النيترات، واسحب تروبونين عاجل وصورة دم وشوارد وسيولة، ورتّب إيكو بجانب السرير عند الاشتباه بمضاعفة ميكانيكية.",
    ttt_en:
      "Activate the cath lab immediately (primary PCI). Aspirin + P2Y12 inhibitor + heparin, pacing pads on, and avoid nitrates when the right ventricle is involved or blood pressure is low.",
    ttt_ar:
      "فعّل معمل القسطرة فوراً (قسطرة أولية). أسبرين + مثبط P2Y12 + هيبارين، مع تجهيز أقطاب المنظم، وتجنّب النيترات عند امتداد البطين الأيمن أو هبوط الضغط.",
  }),
STEMI: mk({
    title_en: "Acute ST-Elevation Myocardial Infarction (STEMI)",
    title_ar: "احتشاء عضلة القلب الحاد بارتفاع قطعة ST (STEMI)",
    explanation_en: "New J-point ST elevation in ≥2 contiguous leads (≥1 mm in most leads; ≥2 mm in V2–V3 in men ≥40y, ≥2.5 mm in men <40y, ≥1.5 mm in women) with reciprocal ST depression, indicating acute transmural coronary occlusion (Fourth Universal Definition of MI; Marriott's 13th Ed.).",
    explanation_ar: "ارتفاع حاد في نقطة J بقطعة ST في قطبين متجاورين أو أكثر (≥1 مم في معظم الأقطاب؛ وفي V2–V3 ≥2 مم للرجال ≥40 سنة و≥2.5 مم <40 سنة و≥1.5 مم للنساء) مع انخفاض عكسي في الأقطاب المقابلة، يدل على انسداد شرياني تاجي حاد كامل.",
    inv_en: "Do NOT delay reperfusion for lab turnaround. Obtain right-sided (V4R) if inferior and posterior (V7–V9) if V1–V3 ST depression exists; draw stat hs-Troponin, CBC, BMP (K+/Mg2+), coagulation profile, and bedside Echo only if mechanical complication or aortic dissection is suspected.",
    inv_ar: "لا تؤخّر القسطرة بانتظار التحاليل. اعمل V4R مع الجلطة السفلية وV7–V9 مع انخفاض V1–V3، واسحب تروبونين عاجل وصورة دم وشوارد وسيولة، وإيكو بجانب السرير فقط عند الاشتباه بتسلّخ الأبهر أو مضاعفات ميكانيكية.",
    ttt_en: "Activate Cath Lab immediately (Primary PCI <90 min; fibrinolysis if PCI >120 min with no contraindications). Give Aspirin 300 mg chewed, P2Y12 inhibitor, IV Heparin, O2 only if SpO2 <90%, and keep defibrillator pads attached.",
    ttt_ar: "تفعيل معمل القسطرة فوراً (قسطرة أولية <90 دقيقة، أو مذيب جلطة إذا تعذرت خلال 120 دقيقة دون موانع). أعطِ أسبرين 300 مجم مضغاً + مثبط P2Y12 + هيبارين وريدي + أكسجين فقط إذا SpO2 <90% مع تجهيز الصدمات.",
  }),

  LVH: mk({
    title_en: "Left Ventricular Hypertrophy (LVH)",
    title_ar: "تضخم البطين الأيسر (LVH)",
    explanation_en: "Increased precordial/limb QRS voltage meeting Sokolow-Lyon (SV1 + RV5/V6 ≥35 mm), Cornell (RaVL + SV3 >28 mm men / >20 mm women), or RaVL >11 mm criteria, often accompanied by left axis deviation and secondary discordant ST-T changes (Marriott's 13th Ed.; Pocket Cardiology).",
    explanation_ar: "زيادة سعة مركب QRS وفق معايير Sokolow-Lyon (SV1 + RV5/V6 ≥35 مم) أو Cornell (RaVL + SV3 >28 مم للرجال / >20 مم للنساء) أو RaVL >11 مم، وقد يصحبها انحراف محور أيسر وتغيرات ST-T ثانوية.",
    inv_en: "Order Transthoracic Echocardiogram (TTE) to quantify LV wall thickness, systolic/diastolic function, and exclude aortic stenosis or HCM. Assess BP control, renal function, and compare with prior ECGs to separate chronic strain from acute ischemia.",
    inv_ar: "اطلب إيكو على القلب (TTE) لتقييم سُمك الجدار واستبعاد ضيق الصمام الأورطي أو اعتلال العضلة الضخامي (HCM)، مع تقييم ضغط الدم ووظائف الكلى ومقارنة التخطيط بتخطيط سابق للتمييز عن الإقفار الحاد.",
    ttt_en: "Treat the underlying pressure/volume overload: optimize antihypertensive therapy (ACEi/ARB, CCB, thiazide), manage aortic stenosis if present, and avoid misdiagnosing chronic LVH discordance as STEMI without ischemic symptoms or serial ECG evolution.",
    ttt_ar: "عالج السبب الأساسي (ضبط ضغط الدم بـ ACEi/ARB أو CCB أو مدرات، وتقييم الصمام الأورطي إن وُجد)، ولا تخلط بين تغيرات التضخم المزمنة والجلطة الحادة دون أعراض أو تغير متسلسل في الـ ECG.",
  }),

  LAFB: mk({
    title_en: "Left Anterior Fascicular Block (LAFB)",
    title_ar: "إحصار الحزمة الأمامية اليسرى (LAFB)",
    explanation_en: "Marked left axis deviation (-45° to -90°) with small qR complexes in I & aVL, deep rS complexes in II, III, aVF (SIII > SII), and QRS duration <120 ms after excluding inferior MI or WPW (Pocket Cardiology; Goldberger's 9th Ed.).",
    explanation_ar: "انحراف شديد للمحور الكهربائي لليسار (-45° إلى -90°) مع مركب qR في I وaVL ومركب rS عميق في II وIII وaVF (SIII > SII) وعرض QRS أقل من 120 مللي ثانية بعد استبعاد الجلطة السفلية أو WPW.",
    inv_en: "Isolated LAFB is often benign, but check for coexisting RBBB (bifascicular block) or 1st-degree AV block, review ischemic/hypertensive history, and compare with prior ECGs if chest pain is present.",
    inv_ar: "الإحصار المنفرد غالباً حميد، لكن افحص وجود RBBB مصاحب (إحصار ثنائي الحزمة) أو إحصار أذيني بطيني درجة أولى، وراجع التاريخ الإقفاري أو الضغط وقارن بتخطيط سابق عند وجود ألم صدر.",
    ttt_en: "No specific pacing or acute therapy for isolated asymptomatic LAFB. Manage underlying hypertension or coronary disease; if paired with RBBB and syncope, admit for telemetry and electrophysiology evaluation.",
    ttt_ar: "لا يحتاج علاجاً طارئاً أو منظم ضربات إذا كان منفرداً بدون أعراض. عالج الضغط أو قصور الشرايين إن وُجد، أما إذا اجتمع مع RBBB وإغماء فيلزم حجز ومراقبة وتقييم كهرباء قلب.",
  }),

  EARLY_REPOLARIZATION: mk({
    title_en: "Benign Early Repolarization (BER)",
    title_ar: "إعادة الاستقطاب المبكر الحميد (Early Repolarization)",
    explanation_en: "Concave upward J-point/ST elevation (typically V2–V5) with J-point notching or slurring ('fish-hook' in V4), tall concordant asymmetric T waves, and absence of reciprocal ST depression (except aVR) or dynamic serial evolution (Marriott's 13th Ed.; Goldberger's 9th Ed.).",
    explanation_ar: "ارتفاع مقعّر لأعلى في نقطة J وقطعة ST (غالباً V2–V5) مع ثلمة أو تباطؤ عند نقطة J وموجات T عالية غير متماثلة، دون انخفاض عكسي في الأقطاب المقابلة ودون تغيّر ديناميكي متسلسل.",
    inv_en: "NEVER diagnose BER without ruling out acute anterior STEMI and pericarditis: compare with prior ECGs, repeat serial ECGs every 15–30 min if any chest pain exists, and check hs-Troponin if symptoms are present.",
    inv_ar: "لا تُشخّص إعادة الاستقطاب المبكر دون استبعاد الجلطة الأمامية والتهاب التأمور: قارن بتخطيط سابق وأعد الـ ECG كل 15–30 دقيقة واطلب تروبونين إذا وُجد أي ألم بالصدر.",
    ttt_en: "Reassurance only when truly asymptomatic and unchanged. If inferolateral J-waves occur with unexplained syncope or family history of sudden cardiac death, refer to Cardiology/EP to exclude malignant early repolarization syndrome.",
    ttt_ar: "طمأنة المريض فقط إذا كان بدون أعراض والتخطيط ثابت. أما وجود موجات J سفلية جانبية مع إغماء غير مفسّر أو تاريخ عائلي لموت مفاجئ فيستدعي تحويلاً لطبيب كهرباء القلب.",
  }),

  HCM_PATTERN: mk({
    title_en: "Hypertrophic Cardiomyopathy (HCM) ECG Pattern",
    title_ar: "نمط اعتلال عضلة القلب الضخامي (HCM Pattern)",
    explanation_en: "Extreme LVH voltages with deep, narrow 'dagger-like' Q waves in lateral/inferior leads (I, aVL, V5–V6, II, III, aVF) and/or giant symmetric precordial T-wave inversions (apical HCM — Yamaguchi pattern) (Goldberger's 9th Ed.; ECG Masters' Collection).",
    explanation_ar: "سعات ضخمة لتضخم البطين الأيسر مع موجات Q عميقة وضيقة كالخنجر في الأقطاب الجانبية أو السفلية و/أو انقلاب عميق متماثل لموجات T الصدرية (النوع القمّي Yamaguchi).",
    inv_en: "Order Transthoracic Echocardiogram (assess septal thickness, SAM, LVOT gradient), Cardiac MRI, 24–48h Holter monitor for occult NSVT, and family screening / genetic counseling.",
    inv_ar: "اطلب إيكو قلب (لتقييم سُمك الحاجز وانسداد مخرج البطين الأيسر LVOT) ورنين مغناطيسي للقلب وهولتر 24–48 ساعة لرصد تسارع بطيني خفي وفحص عائلي.",
    ttt_en: "Avoid dehydration, vasodilators, and high-intensity competitive sports until Cardiology clearance. Treat symptomatic LVOT obstruction with beta-blockers or non-DHP CCBs and stratify sudden cardiac death risk for ICD.",
    ttt_ar: "تجنّب الجفاف وموسّعات الأوعية والرياضة التنافسية العنيفة لحين تقييم القلب. عالج انسداد المخرج بـ Beta-blockers أو Verapamil وقيّم خطورة الموت المفاجئ لتركيب ICD.",
  }),

  HIGH_GRADE_OR_2_TO_1_AV_BLOCK: mk({
    title_en: "High-Grade / 2:1 Atrioventricular Block",
    title_ar: "إحصار أذيني بطيني عالي الدرجة / 2:1 (High-Grade AV Block)",
    explanation_en: "Intermittent failure of ≥2 consecutive P waves to conduct (high-grade AVB) or fixed 2:1 P-to-QRS conduction. Wide QRS strongly suggests infranodal (His-Purkinje) block with high risk of progression to complete heart block and asystole (Marriott's 13th Ed.; ACC/AHA/HRS 2018).",
    explanation_ar: "فشل توصيل موجتي P متتاليتين أو أكثر (إحصار عالي الدرجة) أو توصيل ثابت بنسبة 2:1. وجود QRS عريض يرجّح إحصاراً تحت العقدة (His-Purkinje) مع خطر عالٍ للتحول إلى إحصار كامل وتوقف قلب.",
    inv_en: "Place immediately on continuous telemetry with pacing pads. Check electrolytes (especially K+), Digoxin/beta-blocker/CCB toxicity, hs-Troponin (inferior/anterior MI), and Lyme/endocarditis if febrile.",
    inv_ar: "ضع المريض فوراً على المونيتور مع ألواح التنظيم الخارجي، وافحص الشوارد (خاصة البوتاسيوم)، وسمية أدوية النبض، والتروبونين لاستبعاد جلطة مصاحبة.",
    ttt_en: "Apply transcutaneous pacing pads immediately. If unstable, start transcutaneous pacing (Atropine 1 mg IV may help nodal 2:1 block but is often ineffective in wide-QRS infranodal block — prepare Dopamine/Epinephrine infusion and urgent Cardiology consult for permanent pacemaker).",
    ttt_ar: "ركّب ألواح المنظم الخارجي فوراً. عند عدم الاستقرار ابدأ التنظيم الخارجي (الأتروبين 1 مجم وريدياً قد يفيد الإحصار العقدي لكنه غالباً لا يفيد الإحصار تحت العقدة ذي الـ QRS العريض — جهّز دوبامين أو أدرينالين واستدعِ القلب لتركيب منظم دائم).",
  }),

  BRADYCARDIA: mk({
    title_en: "Bradycardia (Heart Rate < 60 bpm)",
    title_ar: "بطء ضربات القلب (Bradycardia < 60/دقيقة)",
    explanation_en: "Ventricular rate <60 bpm, which may reflect physiological vagal tone (athletes, sleep), sinus node dysfunction, medication effect (beta-blockers, CCBs, digoxin), hypothyroidism, hyperkalemia, or AV block (Goldberger's 9th Ed.).",
    explanation_ar: "انخفاض معدل النبض عن 60 نبضة/دقيقة؛ قد يكون فسيولوجياً (رياضيين أو أثناء النوم) أو بسبب أدوية مبطئة للنبض أو خمول الغدة الدرقية أو ارتفاع البوتاسيوم أو إحصار توصيل.",
    inv_en: "Confirm P-wave relationship to exclude hidden 2:1 AV block or non-conducted PACs. Check vitals/perfusion, medications, BMP (K+), TSH, and Troponin if ischemic symptoms exist.",
    inv_ar: "تأكد من علاقة موجات P بالـ QRS لاستبعاد إحصار 2:1 خفي، وافحص الضغط والتروية والأدوية والبوتاسيوم ووظائف الغدة الدرقية والتروبونين عند وجود أعراض.",
    ttt_en: "If asymptomatic and hemodynamically stable, observe and review rate-slowing drugs. If symptomatic/unstable (hypotension, altered mental status, ischemic chest pain, shock), give Atropine 1 mg IV q3–5 min (max 3 mg) and prepare transcutaneous pacing or Dopamine/Epinephrine infusion.",
    ttt_ar: "إذا كان المريض مستقراً بدون أعراض يُكتفى بالملاحظة ومراجعة الأدوية. أما عند عدم الاستقرار أو الدوار/الإغماء فأعطِ أتروبين 1 مجم وريدياً (حتى 3 مجم) وجهّز المنظم الخارجي أو تسريب دوبامين/أدرينالين.",
  }),

  MARKED_BRADYCARDIA: mk({
    title_en: "Marked Bradycardia (Heart Rate < 45 bpm)",
    title_ar: "بطء شديد في ضربات القلب (Marked Bradycardia < 45/دقيقة)",
    explanation_en: "Severe bradycardia (<45 bpm) carrying high risk of cerebral hypoperfusion, syncope, or escape-rhythm failure; always inspect closely for complete heart block, high-grade AV block, junctional escape, or severe hyperkalemia (ACC/AHA/HRS 2018).",
    explanation_ar: "بطء شديد في النبض (<45/دقيقة) يحمل خطراً عالياً لنقص تروية المخ أو الإغماء؛ يجب فحص التخطيط بدقة لاستبعاد الإحصار القلبي الكامل أو عالي الدرجة أو ارتفاع البوتاسيوم الشديد.",
    inv_en: "Immediate continuous cardiac monitoring, 12-lead ECG rhythm strip for AV dissociation, stat BMP (K+), TSH, Digoxin level if applicable, and hs-Troponin.",
    inv_ar: "مراقبة قلبية مستمرة فوراً، وشريط إيقاع طويل لاستبعاد انفصال P عن QRS، وبوتاسيوم عاجل ووظائف غدة درقية وتروبونين.",
    ttt_en: "Attach transcutaneous pacing pads immediately. Treat unstable patients with Atropine 1 mg IV and early transcutaneous pacing / Epinephrine or Dopamine infusion; reverse hyperkalemia (IV Calcium) or beta-blocker/CCB toxicity if present, and consult Cardiology.",
    ttt_ar: "ركّب ألواح المنظم الخارجي فوراً. للحالات غير المستقرة أعطِ أتروبين 1 مجم وريدياً وابدأ التنظيم الخارجي أو تسريب أدرينالين/دوبامين، وعالج ارتفاع البوتاسيوم (كالسيوم وريدي) أو تسمم الأدوية مع استدعاء القلب.",
  }),

  PAUSES_POSSIBLE_AV_BLOCK: mk({
    title_en: "Significant Sinus Pauses / Possible AV Block",
    title_ar: "توقفات ملحوظة في النبض / اشتباه إحصار أذيني بطيني",
    explanation_en: "Prolonged R–R pauses (>2–3 seconds) resulting from sinus arrest, SA exit block, blocked PACs, or intermittent high-grade AV block — associated with presyncope or Adams-Stokes syncope if prolonged (Marriott's 13th Ed.; ACC/AHA/HRS 2018).",
    explanation_ar: "توقفات ممتدة بين الضربات (>2–3 ثوانٍ) نتيجة توقف العقدة الجيبية أو ضربات أذينية مبكرة محصورة أو إحصار أذيني بطيني متقطع، وقد تسبب دواراً أو إغماءً مفاجئاً.",
    inv_en: "Inspect the preceding T wave carefully for hidden non-conducted PACs, obtain a long rhythm strip / telemetry, check K+ and AV-nodal blocking medications, and arrange Holter/event monitoring if outpatient.",
    inv_ar: "افحص موجة T السابقة للتوقف للبحث عن PAC محصورة، وسجّل شريط إيقاع طويل على المونيتور، وافحص البوتاسيوم والأدوية المبطئة للنبض، مع هولتر عند الخروج.",
    ttt_en: "Hold offending rate-slowing drugs (beta-blockers, CCBs, digoxin). If pauses >3 s while awake or accompanied by syncope/presyncope, admit on telemetry with pacing pads ready and refer for permanent pacemaker evaluation.",
    ttt_ar: "أوقف الأدوية المبطئة للنبض مؤقتاً. إذا تجاوزت التوقفات 3 ثوانٍ أثناء اليقظة أو صاحبها إغماء/دوار، احجز المريض على المونيتور وجهّز المنظم الخارجي وقيّم الحاجة لمنظم دائم.",
  }),

  IRREGULAR_RHYTHM_UNSPECIFIED: mk({
    title_en: "Irregular Rhythm — Unspecified (Verify P-Wave Morphology)",
    title_ar: "اضطراب نظم غير منتظم — يحتاج تأكيد شكل موجات P",
    explanation_en: "Irregularly irregular or grouped R–R intervals requiring dedicated rhythm-strip inspection to differentiate Atrial Fibrillation, Atrial Flutter with variable block, Multifocal Atrial Tachycardia (MAT), or frequent PACs/PVCs (Goldberger's 9th Ed.).",
    explanation_ar: "مسافات R-R غير منتظمة تتطلب فحص شريط إيقاع طويل للتفريق بين الرجفان الأذيني والرفرفة الأذينية بتوصيل متغير وتسارع الأذين متعدد البؤر (MAT) أو الضربات المبكرة المتكررة.",
    inv_en: "Record a 10-second Lead II & V1 rhythm strip at 25 mm/s to inspect atrial activity, check vital signs, electrolytes (K+/Mg2+), TSH, and CBC.",
    inv_ar: "سجّل شريط إيقاع 10 ثوانٍ على Lead II وV1 لفحص النشاط الأذيني بدقة، مع قياس العلامات الحيوية والشوارد (K+/Mg2+) ووظائف الغدة الدرقية.",
    ttt_en: "Manage based on hemodynamic stability first (synchronized cardioversion if unstable tachyarrhythmia). Once rhythm is clarified, treat underlying triggers (sepsis, hypoxia, electrolytes) and apply AFib/MAT-specific rate and anticoagulation rules.",
    ttt_ar: "قيّم الاستقرار الهيموديناميكي أولاً (تقويم كهربائي متزامن لو تسرّع غير مستقر)، ثم عالج السبب الثانوي (عدوى، نقص أكسجين، شوارد) وطبّق خطة النظم المؤكّد.",
  }),

  TACHYCARDIA_UNSPECIFIED: mk({
    title_en: "Tachycardia — Unspecified (Heart Rate > 100 bpm)",
    title_ar: "تسارع ضربات القلب (Tachycardia > 100/دقيقة)",
    explanation_en: "Sustained heart rate >100 bpm requiring systematic classification by QRS width (narrow <120 ms vs wide ≥120 ms) and regularity to distinguish Sinus Tachycardia, SVT, AFib/Flutter, or VT (Pocket Cardiology; ESC 2019 SVT).",
    explanation_ar: "تسارع النبض فوق 100 نبضة/دقيقة يتطلب التصنيف حسب عرض QRS (ضيق <120 مللي ثانية أم عريض ≥120 مللي ثانية) والانتظام للتفريق بين التسارع الجيبي وSVT والرجفان/الرفرفة الأذينية وVT.",
    inv_en: "Obtain a clean 12-lead ECG + Lead II/V1 rhythm strip to identify P waves and QRS width. Check temperature, SpO2, BP, hemoglobin, electrolytes, glucose, and TSH for secondary drivers.",
    inv_ar: "سجّل تخطيط 12-Lead واضح مع شريط إيقاع لتحديد موجات P وعرض QRS، وافحص الحرارة والأكسجين والضغط والهيموجلوبين والشوارد والسكر والغدة الدرقية لاستبعاد الأسباب الثانوية.",
    ttt_en: "If hemodynamically unstable (shock, ischemic chest pain, acute heart failure, altered mental status), perform immediate synchronized cardioversion. If stable, treat underlying cause if sinus tachycardia, or follow narrow- vs wide-complex tachycardia ACLS algorithms.",
    ttt_ar: "عند عدم الاستقرار الهيموديناميكي أجرِ تقويماً كهربائياً متزامناً فوراً. أما مع الاستقرار فعالج السبب الأساسي إذا كان تسارعاً جيبياً، أو اتبع بروتوكول ACLS حسب عرض مركب QRS.",
  }),
};

export function lookupClinicalEntry(code: string, labelHint?: string): EcgClinicalEntry | null {
  const key = String(code || "").toUpperCase();
  if (ECG_CLINICAL_LIBRARY[key]) return ECG_CLINICAL_LIBRARY[key];
  const hint = `${key} ${String(labelHint || "").toUpperCase()}`;
  // A fascicular name such as "Left anterior fascicular block" carries the words ANTERIOR and
  // POSTERIOR, so it must be tested before the territory matches, never through them.
  const fascicularName = hint.includes("FASCICULAR") || hint.includes("LAFB") || hint.includes("LPFB");
  if (hint.includes("POSTEROLATERAL")) return ECG_CLINICAL_LIBRARY.INFERIOR_POSTEROLATERAL_MI;
  if (!fascicularName && (hint.includes("INFERIOR") || hint.includes("POSTERIOR"))) return ECG_CLINICAL_LIBRARY.INFERIOR_POSTERIOR_MI;
  if (hint.includes("LATERAL")) return ECG_CLINICAL_LIBRARY.LATERAL_MI;
  if (!fascicularName && (hint.includes("STEMI") || hint.includes("ANTERIOR") || hint.includes("DE_WINTER"))) return ECG_CLINICAL_LIBRARY.ANTERIOR_SEPTAL_MI;
  if (hint.includes("NSTEMI") || hint.includes("ISCHEMIA")) return ECG_CLINICAL_LIBRARY.NSTEMI_ISCHEMIA;
  if (hint.includes("ATRIAL_FIBRILLATION") || hint.includes("AFIB")) return ECG_CLINICAL_LIBRARY.ATRIAL_FIBRILLATION;
  if (hint.includes("FLUTTER")) return ECG_CLINICAL_LIBRARY.ATRIAL_FLUTTER;
  if (hint.includes("SVT")) return ECG_CLINICAL_LIBRARY.SVT_TACHYCARDIA;
  if (hint.includes("BRADY")) return ECG_CLINICAL_LIBRARY.SINUS_BRADYCARDIA;
  if (hint.includes("SECOND_DEGREE") || /(^|[^A-Z0-9])2AVB([^A-Z0-9]|$)/.test(hint)) return ECG_CLINICAL_LIBRARY.SECOND_DEGREE_AV_BLOCK;
  if (hint.includes("FIRST_DEGREE") || hint.includes("1ST")) return ECG_CLINICAL_LIBRARY.FIRST_DEGREE_AV_BLOCK;
  if (hint.includes("HIGH_GRADE") || hint.includes("COMPLETE_HEART") || hint.includes("MOBITZ")) return ECG_CLINICAL_LIBRARY.HIGH_GRADE_AV_BLOCK;
  if (hint.includes("RBBB")) return ECG_CLINICAL_LIBRARY.RBBB;
  if (hint.includes("LBBB")) return ECG_CLINICAL_LIBRARY.LBBB;
  if (hint.includes("FASCICULAR") || hint.includes("LAFB") || hint.includes("LPFB")) return ECG_CLINICAL_LIBRARY.FASCICULAR_BLOCK;
  if (hint.includes("LVH") || hint.includes("HYPERTROPHY")) return ECG_CLINICAL_LIBRARY.LVH_STRAIN;
  if (hint.includes("PACEMAKER") || hint.includes("PACED")) return ECG_CLINICAL_LIBRARY.PACEMAKER_RHYTHM;
  if (hint.includes("PVC") || hint.includes("BIGEMINY") || hint.includes("VENTRICULAR_ECTOPY")) return ECG_CLINICAL_LIBRARY.PVC_BIGEMINY;
  // "PAC" must not match PACEMAKER or PACED, which are handled above.
  if (hint.includes("PSVT") || hint.includes("PAROXYSMAL_SUPRAVENTRICULAR")) return ECG_CLINICAL_LIBRARY.PSVT;
  if (/(^|[^A-Z])PAC([^A-Z]|$)/.test(hint)) return ECG_CLINICAL_LIBRARY.ATRIAL_ECTOPY;
  if (hint.includes("SHORT_QT") || hint.includes("SHORT QT")) return ECG_CLINICAL_LIBRARY.SHORT_QT;
  if (hint.includes("LONG_QT") || hint.includes("PROLONGED_QT") || hint.includes("QT")) return ECG_CLINICAL_LIBRARY.LONG_QT;
  if (hint.includes("WELLENS")) return ECG_CLINICAL_LIBRARY.WELLENS_SYNDROME;
  if (hint.includes("DE_WINTER") || hint.includes("DE WINTER")) return ECG_CLINICAL_LIBRARY.DE_WINTER_T_WAVES;
  if (hint.includes("BRUGADA")) return ECG_CLINICAL_LIBRARY.BRUGADA_TYPE_1;
  if (hint.includes("PRE_EXCITED") || hint.includes("PREEXCITED")) return ECG_CLINICAL_LIBRARY.PRE_EXCITED_AFIB;
  if (hint.includes("WPW") || hint.includes("WOLFF")) return ECG_CLINICAL_LIBRARY.WPW_PATTERN;
  if (hint.includes("HYPERKALEMIA")) return ECG_CLINICAL_LIBRARY.HYPERKALEMIA;
  if (hint.includes("TCA") || hint.includes("SODIUM_BLOCK")) return ECG_CLINICAL_LIBRARY.TCA_SODIUM_BLOCKADE;
  if (hint.includes("PERICARDITIS")) return ECG_CLINICAL_LIBRARY.ACUTE_PERICARDITIS;
  if (hint.includes("PULMONARY_EMBOLISM") || hint.includes("S1Q3T3")) return ECG_CLINICAL_LIBRARY.PULMONARY_EMBOLISM_S1Q3T3;
  if (hint.includes("TORSADES")) return ECG_CLINICAL_LIBRARY.TORSADES_DE_POINTES;
  if (hint.includes("VENTRICULAR_TACHYCARDIA") || hint.includes("MONOMORPHIC_VT")) return ECG_CLINICAL_LIBRARY.VENTRICULAR_TACHYCARDIA;
  if (hint.includes("DEXTROCARDIA") || hint.includes("LEAD_REVERSAL")) return ECG_CLINICAL_LIBRARY.DEXTROCARDIA_LEAD_REVERSAL;
  if (hint.includes("NORMAL_SINUS")) return ECG_CLINICAL_LIBRARY.NORMAL_SINUS_RHYTHM;
  return null;
}

/**
 * Returns dedicated Investigations (Inv) and Treatment (TTT) for any finding code
 * (works for AI classes, ecgRules codes, Vitals emergencies, and KB cases).
 */
export function getClinicalInvTtt(
  code: string,
  fallbackActionEn: string,
  fallbackActionAr: string,
  labelHint?: string
): { inv_en: string; inv_ar: string; ttt_en: string; ttt_ar: string } {
  const entry = lookupClinicalEntry(code, labelHint);
  if (entry) {
    return { inv_en: entry.inv_en, inv_ar: entry.inv_ar, ttt_en: entry.ttt_en, ttt_ar: entry.ttt_ar };
  }
  const c = String(code || "").toUpperCase();
  if (c.includes("HYPERKALEMIA") || c.includes("DKA")) {
    return {
      inv_en: "Stat VBG/ABG, serum K+, BMP, glucose, serum ketones, anion gap, and serial ECGs every 10–15 min.",
      inv_ar: "غازات دم وريدية عاجلة (VBG)، بوتاسيوم، وظائف كلى، سكر، كيتونات، فجوة أنيونية، وتخطيط متكرر كل 10–15 دقيقة.",
      ttt_en: fallbackActionEn,
      ttt_ar: fallbackActionAr,
    };
  }
  if (c.includes("PE") || c.includes("HYPOX") || c.includes("PULMONARY")) {
    return {
      inv_en: "ABG, D-dimer / CT Pulmonary Angiography (CTPA), bedside Echo (RV strain), Chest X-ray, Troponin, and BNP.",
      inv_ar: "غازات دم شريانية (ABG)، D-dimer أو أشعة مقطعية بالصبغة لشرايين الرئة (CTPA)، إيكو بجانب السرير، أشعة صدر، وتروبونين.",
      ttt_en: fallbackActionEn,
      ttt_ar: fallbackActionAr,
    };
  }
  if (c.includes("SEPSIS") || c.includes("SEPTIC") || c.includes("FEVER")) {
    return {
      inv_en: "CBC, CRP/Procalcitonin, serum lactate, 2 sets blood cultures, BMP, LFTs, urinalysis, and Chest X-ray.",
      inv_ar: "صورة دم، CRP/Procalcitonin، لاكتات، مزرعتا دم، وظائف كلى وكبد، تحليل بول، وأشعة صدر.",
      ttt_en: fallbackActionEn,
      ttt_ar: fallbackActionAr,
    };
  }
  if (c.includes("BRUGADA")) {
    return {
      inv_en: "High precordial ECG (V1–V2 placed in 2nd–3rd ICS), core temperature, BMP (K+/Ca2+), toxicology/drug review, and EP consult.",
      inv_ar: "تخطيط بأقطاب صدرية عالية (V1–V2 في الفراغ الثاني/الثالث)، قياس الحرارة، شوارد، مراجعة الأدوية، واستشارة كهرباء قلب.",
      ttt_en: fallbackActionEn,
      ttt_ar: fallbackActionAr,
    };
  }
  if (c.includes("TAMPONADE")) {
    return {
      inv_en: "Immediate bedside POCUS / Echocardiography (pericardial effusion + RV diastolic collapse), Chest X-ray, Troponin, CRP.",
      inv_ar: "إيكو فوري بجانب السرير (انصباب تأموري + انخماص البطين الأيمن)، أشعة صدر، تروبونين، وCRP.",
      ttt_en: fallbackActionEn,
      ttt_ar: fallbackActionAr,
    };
  }
  return {
    inv_en: "Repeat 12-lead ECG (compare with prior), BMP (K+/Mg2+/Ca2+), hs-Troponin, CBC, and bedside Echo / Chest X-ray as clinically indicated.",
    inv_ar: "إعادة تخطيط 12-lead ومقارنته بسابق، شوارد (K+/Mg2+/Ca2+)، تروبونين عالي الحساسية، صورة دم، وإيكو/أشعة صدر حسب الحالة.",
    ttt_en: fallbackActionEn,
    ttt_ar: fallbackActionAr,
  };
}

export function detectCompositeConductionSyndrome(opts: {
  hasRbbb: boolean;
  hasFascicular: boolean;
  hasFirstDegAvb: boolean;
  syncopeOrUnstable: boolean;
  chestPainOrShock: boolean;
}): { code: string; urgency: "CRITICAL" | "URGENT" | "ABNORMAL"; entry: EcgClinicalEntry } | null {
  if (opts.hasRbbb && opts.hasFascicular && opts.hasFirstDegAvb) {
    return {
      code: "TRIFASCICULAR_BLOCK_PATTERN",
      urgency: opts.syncopeOrUnstable ? "CRITICAL" : "URGENT",
      entry: ECG_CLINICAL_LIBRARY.TRIFASCICULAR_BLOCK_PATTERN,
    };
  }
  if (opts.hasRbbb && opts.hasFascicular) {
    return {
      code: "BIFASCICULAR_BLOCK",
      urgency: opts.syncopeOrUnstable || opts.chestPainOrShock ? "URGENT" : "ABNORMAL",
      entry: ECG_CLINICAL_LIBRARY.BIFASCICULAR_BLOCK,
    };
  }
  return null;
}
