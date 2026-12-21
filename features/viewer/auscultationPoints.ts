export type ChestView = "anterior" | "posterior" | "lateral";

export interface AuscPoint {
  id: string;
  order: string;
  x: number;
  y: number;
  labelSide: "left" | "right";
  labelY: number;
  color: string;
  glow: string;
  nameEn: string;
  nameAr: string;
  shortEn: string;
  shortAr: string;
  landmarkEn: string;
  landmarkAr: string;
  bestHeardEn: string;
  bestHeardAr: string;
  positionEn: string;
  positionAr: string;
  inSequence?: boolean;
}

export const HEART_POINTS: AuscPoint[] = [
  {
    id: "aortic",
    order: "1",
    x: 45,
    y: 34,
    labelSide: "left",
    labelY: 25,
    color: "#ef4444",
    glow: "rgba(239,68,68,0.5)",
    nameEn: "Aortic Area",
    nameAr: "البؤرة الأورطية (Aortic)",
    shortEn: "1 · Aortic",
    shortAr: "1 · أورطي",
    landmarkEn: "2nd ICS · Right Sternal Border",
    landmarkAr: "المسافة الضلعية الثانية · يمين القص",
    bestHeardEn: "Aortic Stenosis · S2 (A2)",
    bestHeardAr: "تضيق الصمام الأورطي · الصوت الثاني A2",
    positionEn: "Sitting upright, leaning forward, full expiration.",
    positionAr: "المريض جالس ومائل للأمام مع الزفير الكامل.",
    inSequence: true,
  },
  {
    id: "pulmonic",
    order: "2",
    x: 55,
    y: 34,
    labelSide: "right",
    labelY: 22,
    color: "#38bdf8",
    glow: "rgba(56,189,248,0.5)",
    nameEn: "Pulmonic Area",
    nameAr: "البؤرة الرئوية (Pulmonic)",
    shortEn: "2 · Pulmonic",
    shortAr: "2 · رئوي",
    landmarkEn: "2nd ICS · Left Sternal Border",
    landmarkAr: "المسافة الضلعية الثانية · يسار القص",
    bestHeardEn: "Pulmonic Stenosis · Split S2 (P2)",
    bestHeardAr: "تضيق الصمام الرئوي · انقسام الصوت الثاني P2",
    positionEn: "Supine at 45°; listen during slow inspiration for S2 split.",
    positionAr: "استلقاء بزاوية 45°؛ استمع أثناء الشهيق البطيء لانقسام S2.",
    inSequence: true,
  },
  {
    id: "erbs",
    order: "3",
    x: 56,
    y: 40,
    labelSide: "right",
    labelY: 36,
    color: "#a855f7",
    glow: "rgba(168,85,247,0.5)",
    nameEn: "Erb's Point",
    nameAr: "نقطة إيرب (Erb's Point)",
    shortEn: "3 · Erb's",
    shortAr: "3 · إيرب",
    landmarkEn: "3rd ICS · Left Sternal Border",
    landmarkAr: "المسافة الضلعية الثالثة · يسار القص",
    bestHeardEn: "Aortic Regurgitation · S1 & S2",
    bestHeardAr: "ارتجاع الصمام الأورطي · S1 و S2",
    positionEn: "Sitting forward, held end-expiration with diaphragm.",
    positionAr: "جالس للأمام مع حبس الزفير باستخدام غشاء السماعة.",
    inSequence: true,
  },
  {
    id: "tricuspid",
    order: "4",
    x: 52,
    y: 46,
    labelSide: "left",
    labelY: 46,
    color: "#f97316",
    glow: "rgba(249,115,22,0.5)",
    nameEn: "Tricuspid Area",
    nameAr: "بؤرة ثلاثي الشرفات (Tricuspid)",
    shortEn: "4 · Tricuspid",
    shortAr: "4 · ثلاثي الشرفات",
    landmarkEn: "4th ICS · Left Lower Sternal Border",
    landmarkAr: "المسافة الضلعية الرابعة · أسفل يسار القص",
    bestHeardEn: "Tricuspid Regurgitation · Right S3/S4",
    bestHeardAr: "ارتجاع ثلاثي الشرفات · S3/S4 الأيمن",
    positionEn: "Supine at 45°; louder on inspiration (Carvallo sign).",
    positionAr: "استلقاء بزاوية 45°؛ يزداد مع الشهيق (علامة كارفالو).",
    inSequence: true,
  },
  {
    id: "mitral",
    order: "5",
    x: 59,
    y: 50,
    labelSide: "right",
    labelY: 50,
    color: "#10b981",
    glow: "rgba(16,185,129,0.5)",
    nameEn: "Mitral Area (Apex)",
    nameAr: "البؤرة الميترالية (قمة القلب)",
    shortEn: "5 · Mitral",
    shortAr: "5 · ميترالي",
    landmarkEn: "5th ICS · Left Midclavicular Line",
    landmarkAr: "المسافة الضلعية الخامسة · خط منتصف الترقوة الأيسر",
    bestHeardEn: "Mitral Regurgitation · Mitral Stenosis (bell) · S3 · S4",
    bestHeardAr: "ارتجاع وتضيق الميترالي (بالجرس) · S3 · S4",
    positionEn: "Left lateral decubitus; use bell for MS/S3/S4.",
    positionAr: "النوم على الجانب الأيسر؛ استخدم الجرس للتضيق و S3/S4.",
    inSequence: true,
  },
  {
    id: "axilla",
    order: "6",
    x: 71,
    y: 47,
    labelSide: "right",
    labelY: 65,
    color: "#ec4899",
    glow: "rgba(236,72,153,0.5)",
    nameEn: "Left Axilla (MR Radiation)",
    nameAr: "الإبط الأيسر (إشعاع الميترالي)",
    shortEn: "6 · Axilla",
    shortAr: "6 · الإبط الأيسر",
    landmarkEn: "5th ICS · Left Anterior/Mid-Axillary Line",
    landmarkAr: "المسافة الخامسة · خط الإبط الأمامي/الأوسط الأيسر",
    bestHeardEn: "Radiation of Mitral Regurgitation Pansystolic Murmur",
    bestHeardAr: "إشعاع نفخة ارتجاع الصمام الميترالي (MR Radiation)",
    positionEn: "Roll patient to left lateral decubitus and auscultate into the left axilla.",
    positionAr: "أمل المريض للجانب الأيسر وتابع سماع النفخة باتجاه الإبط الأيسر.",
  },
  {
    id: "carotid",
    order: "7",
    x: 44,
    y: 21,
    labelSide: "left",
    labelY: 11,
    color: "#f59e0b",
    glow: "rgba(245,158,11,0.5)",
    nameEn: "Carotid / Suprasternal (AS Radiation)",
    nameAr: "السباتي وفوق القص (إشعاع الأورطي)",
    shortEn: "7 · Carotid",
    shortAr: "7 · السباتي",
    landmarkEn: "Right Carotid Artery · Suprasternal Notch",
    landmarkAr: "الشريان السباتي الأيمن · الثلمة فوق القص",
    bestHeardEn: "Radiation of Aortic Stenosis Ejection Systolic Murmur · Bruits",
    bestHeardAr: "إشعاع نفخة تضيق الأورطي (AS Radiation) · اللغط السباتي",
    positionEn: "Light diaphragm over right carotid while patient holds breath briefly.",
    positionAr: "ضع غشاء السماعة برفق فوق السباتي الأيمن مع حبس النفس لثوانٍ.",
  },
  {
    id: "epigastric",
    order: "8",
    x: 50,
    y: 56,
    labelSide: "left",
    labelY: 69,
    color: "#eab308",
    glow: "rgba(234,179,8,0.5)",
    nameEn: "Epigastric / Subxiphoid Area",
    nameAr: "منطقة فم المعدة (تحت القص)",
    shortEn: "8 · Epigastric",
    shortAr: "8 · تحت القص",
    landmarkEn: "Subxiphoid Angle · Epigastrium",
    landmarkAr: "الزاوية تحت الرهابة · أعلى البطن",
    bestHeardEn: "RV Heave · Tricuspid Murmurs · Heart Sounds in COPD/Emphysema",
    bestHeardAr: "نبض البطين الأيمن · ثلاثي الشرفات · أصوات القلب في مرضى COPD",
    positionEn: "Angle stethoscope slightly upward under xiphoid process.",
    positionAr: "وجّه السماعة للأعلى قليلاً أسفل الناتئ الرهابي للقص.",
  },
];

export const LUNG_POINTS_BY_VIEW: Record<ChestView, AuscPoint[]> = {
  anterior: [
    {
      id: "kronig",
      order: "K",
      x: 42,
      y: 25,
      labelSide: "left",
      labelY: 11,
      color: "#eab308",
      glow: "rgba(234,179,8,0.5)",
      nameEn: "Krönig's Isthmus (Supraclavicular Apex)",
      nameAr: "برزخ كرونيج (القمة فوق الترقوة)",
      shortEn: "K · Krönig",
      shortAr: "K · كرونيج",
      landmarkEn: "Supraclavicular Fossa · Apical Band",
      landmarkAr: "الحفرة فوق الترقوة · شريط قمة الرئة",
      bestHeardEn: "Apical TB · Pancoast Tumor Dullness · Apical Bronchial Breath",
      bestHeardAr: "السل القمي · أصمية ورم بانكوست · أصوات قمة الرئة",
      positionEn: "Use bell in supraclavicular fossa; percuss resonance band.",
      positionAr: "استخدم الجرس في الحفرة فوق الترقوة مع القرع لتقييم الرنين.",
    },
    {
      id: "trachea",
      order: "T",
      x: 50,
      y: 21,
      labelSide: "right",
      labelY: 13,
      color: "#f43f5e",
      glow: "rgba(244,63,94,0.5)",
      nameEn: "Trachea / Larynx",
      nameAr: "القصبة الهوائية والحنجرة",
      shortEn: "T · Trachea",
      shortAr: "T · القصبة",
      landmarkEn: "Suprasternal Notch · Midline Neck",
      landmarkAr: "الثلمة فوق القص · منتصف الرقبة",
      bestHeardEn: "Stridor · Harsh Tracheal / Bronchial Sounds",
      bestHeardAr: "الصرير التنفسي (Stridor) · الأصوات القصبية",
      positionEn: "Diaphragm lightly over suprasternal notch.",
      positionAr: "ضع غشاء السماعة برفق فوق الثلمة فوق القص.",
    },
    {
      id: "r_apex",
      order: "1",
      x: 40,
      y: 31,
      labelSide: "left",
      labelY: 28,
      color: "#22d3ee",
      glow: "rgba(34,211,238,0.5)",
      nameEn: "Right Upper Zone (Apex)",
      nameAr: "قمة الرئة اليمنى",
      shortEn: "1 · R Apex",
      shortAr: "1 · قمة يمنى",
      landmarkEn: "Right 2nd ICS · Midclavicular",
      landmarkAr: "المسافة الثانية يمين · خط الترقوة",
      bestHeardEn: "Bronchovesicular · Bronchial (Consolidation)",
      bestHeardAr: "أصوات شعبية حويصلية · تصلب الفص العلوي",
      positionEn: "Compare side-to-side (1 ↔ 2) with deep mouth breaths.",
      positionAr: "قارن بين الجانبين (1 ↔ 2) مع شهيق عميق من الفم.",
      inSequence: true,
    },
    {
      id: "l_apex",
      order: "2",
      x: 60,
      y: 31,
      labelSide: "right",
      labelY: 28,
      color: "#22d3ee",
      glow: "rgba(34,211,238,0.5)",
      nameEn: "Left Upper Zone (Apex)",
      nameAr: "قمة الرئة اليسرى",
      shortEn: "2 · L Apex",
      shortAr: "2 · قمة يسرى",
      landmarkEn: "Left 2nd ICS · Midclavicular",
      landmarkAr: "المسافة الثانية يسار · خط الترقوة",
      bestHeardEn: "Bronchovesicular · Upper-Lobe Wheeze",
      bestHeardAr: "أصوات شعبية حويصلية · أزيز الفص العلوي",
      positionEn: "Listen through full inspiration and expiration.",
      positionAr: "استمع لدورة شهيق وزفير كاملة للمقارنة.",
      inSequence: true,
    },
    {
      id: "r_mid",
      order: "3",
      x: 37,
      y: 40,
      labelSide: "left",
      labelY: 45,
      color: "#38bdf8",
      glow: "rgba(56,189,248,0.5)",
      nameEn: "Right Mid Zone",
      nameAr: "المنطقة الوسطى اليمنى",
      shortEn: "3 · R Mid",
      shortAr: "3 · وسطى يمنى",
      landmarkEn: "Right 4th ICS · Anterior Chest",
      landmarkAr: "المسافة الرابعة يمين · الصدر الأمامي",
      bestHeardEn: "Wheezes · Rhonchi · Normal Vesicular",
      bestHeardAr: "الأزيز (Wheeze) · الخرخرة (Rhonchi) · الحويصلي",
      positionEn: "Proceed in Z-ladder pattern (3 ↔ 4).",
      positionAr: "استمر بنمط سلم Z المتناظر (3 ↔ 4).",
      inSequence: true,
    },
    {
      id: "l_mid",
      order: "4",
      x: 63,
      y: 40,
      labelSide: "right",
      labelY: 45,
      color: "#38bdf8",
      glow: "rgba(56,189,248,0.5)",
      nameEn: "Left Mid Zone",
      nameAr: "المنطقة الوسطى اليسرى",
      shortEn: "4 · L Mid",
      shortAr: "4 · وسطى يسرى",
      landmarkEn: "Left 4th ICS · Lateral to Heart",
      landmarkAr: "المسافة الرابعة يسار · وحشي القلب",
      bestHeardEn: "Expiratory Wheeze · Diffuse Rhonchi",
      bestHeardAr: "أزيز الزفير · خرخرة الشعب المتوسطة",
      positionEn: "Stay lateral to cardiac dullness.",
      positionAr: "ابتعد قليلًا عن حدود القلب لتوضيح صوت التنفس.",
      inSequence: true,
    },
    {
      id: "r_base",
      order: "5",
      x: 36,
      y: 49,
      labelSide: "left",
      labelY: 62,
      color: "#10b981",
      glow: "rgba(16,185,129,0.5)",
      nameEn: "Right Lower Base",
      nameAr: "قاعدة الرئة اليمنى",
      shortEn: "5 · R Base",
      shortAr: "5 · قاعدة يمنى",
      landmarkEn: "Right 6th ICS · Anterior Axillary Line",
      landmarkAr: "المسافة السادسة يمين · خط الإبط الأمامي",
      bestHeardEn: "Fine / Coarse Crackles · Pleural Rub",
      bestHeardAr: "الفرقعة الدقيقة والخشنة · الاحتكاك الجنبي",
      positionEn: "Best for dependent crackles & pleural friction rub.",
      positionAr: "الأفضل لسماع الفرقعة القاعدية والاحتكاك الجنبي.",
      inSequence: true,
    },
    {
      id: "l_base",
      order: "6",
      x: 64,
      y: 49,
      labelSide: "right",
      labelY: 61,
      color: "#10b981",
      glow: "rgba(16,185,129,0.5)",
      nameEn: "Left Lower Base",
      nameAr: "قاعدة الرئة اليسرى",
      shortEn: "6 · L Base",
      shortAr: "6 · قاعدة يسرى",
      landmarkEn: "Left 6th ICS · Anterior Axillary Line",
      landmarkAr: "المسافة السادسة يسار · خط الإبط الأمامي",
      bestHeardEn: "Bibasilar Fine Crackles · Pleural Rub",
      bestHeardAr: "فرقعة قاعدية ثنائية · احتكاك جنبي",
      positionEn: "Ask patient to take a slow deep breath to unmask crackles.",
      positionAr: "اطلب شهيقًا عميقًا بطيئًا لإظهار الفرقعة الدقيقة.",
      inSequence: true,
    },
    {
      id: "traube",
      order: "7",
      x: 62,
      y: 58,
      labelSide: "right",
      labelY: 76,
      color: "#f59e0b",
      glow: "rgba(245,158,11,0.5)",
      nameEn: "Traube's Space",
      nameAr: "منطقة تروب (Traube's Space)",
      shortEn: "7 · Traube's",
      shortAr: "7 · منطقة تروب",
      landmarkEn: "Left 6th–8th ICS · Anterior Axillary to Costal Margin",
      landmarkAr: "المسافة 6–8 يسار · خط الإبط الأمامي حتى الحافة الضلعية",
      bestHeardEn: "Normally Tympanic (Gastric Bubble) · Dull in Splenomegaly / Left Pleural Effusion",
      bestHeardAr: "طبلي طبيعيًا (فقاعة المعدة) · أصم في تضخم الطحال أو الانصباب الجنبي الأيسر",
      positionEn: "Percuss gently in left lower anterior chest; compare with right liver dullness.",
      positionAr: "اقرع برفق أسفل يسار الصدر الأمامي؛ فقدان الطبولية يشير لانصباب جنبي أيسر أو تضخم طحال.",
    },
  ],
  posterior: [
    {
      id: "p1",
      order: "1",
      x: 41,
      y: 28,
      labelSide: "left",
      labelY: 19,
      color: "#22d3ee",
      glow: "rgba(34,211,238,0.5)",
      nameEn: "Left Suprascapular (Upper Posterior)",
      nameAr: "فوق لوح الكتف الأيسر (القمة الخلفية)",
      shortEn: "1 · L Upper",
      shortAr: "1 · علوي أيسر",
      landmarkEn: "Above Left Scapular Spine · T1–T2",
      landmarkAr: "أعلى شوكة لوح الكتف الأيسر",
      bestHeardEn: "Apical Vesicular · Bronchial Breathing in Consolidation",
      bestHeardAr: "أصوات القمة الخلفية · التنفس القصبي في التصلب",
      positionEn: "Have patient cross arms forward to abduct scapulae.",
      positionAr: "اطلب من المريض شبك ذراعيه للأمام لإبعاد لوحي الكتف.",
      inSequence: true,
    },
    {
      id: "p2",
      order: "2",
      x: 59,
      y: 28,
      labelSide: "right",
      labelY: 18,
      color: "#22d3ee",
      glow: "rgba(34,211,238,0.5)",
      nameEn: "Right Suprascapular (Upper Posterior)",
      nameAr: "فوق لوح الكتف الأيمن (القمة الخلفية)",
      shortEn: "2 · R Upper",
      shortAr: "2 · علوي أيمن",
      landmarkEn: "Above Right Scapular Spine · T1–T2",
      landmarkAr: "أعلى شوكة لوح الكتف الأيمن",
      bestHeardEn: "Bronchovesicular · Upper Lobe Consolidation",
      bestHeardAr: "أصوات شعبية حويصلية · تصلب الفص العلوي",
      positionEn: "Compare symmetrically with left apex (1 ↔ 2).",
      positionAr: "قارن بتناظر مباشر مع الجانب الأيسر (1 ↔ 2).",
      inSequence: true,
    },
    {
      id: "p3",
      order: "3",
      x: 42,
      y: 36,
      labelSide: "left",
      labelY: 37,
      color: "#38bdf8",
      glow: "rgba(56,189,248,0.5)",
      nameEn: "Left Interscapular Zone",
      nameAr: "بين لوحي الكتف (يسار)",
      shortEn: "3 · L Interscap",
      shortAr: "3 · بين اللوحين يسار",
      landmarkEn: "Medial to Left Scapula · T3–T5",
      landmarkAr: "إنسي لوح الكتف الأيسر · T3–T5",
      bestHeardEn: "Bronchovesicular · Wheezes · Rhonchi",
      bestHeardAr: "أصوات شعبية حويصلية · أزيز · خرخرة",
      positionEn: "Avoid listening directly over scapular bone.",
      positionAr: "تجنب وضع السماعة فوق عظم لوح الكتف مباشرة.",
      inSequence: true,
    },
    {
      id: "p4",
      order: "4",
      x: 58,
      y: 36,
      labelSide: "right",
      labelY: 34,
      color: "#38bdf8",
      glow: "rgba(56,189,248,0.5)",
      nameEn: "Right Interscapular Zone",
      nameAr: "بين لوحي الكتف (يمين)",
      shortEn: "4 · R Interscap",
      shortAr: "4 · بين اللوحين يمين",
      landmarkEn: "Medial to Right Scapula · T3–T5",
      landmarkAr: "إنسي لوح الكتف الأيمن · T3–T5",
      bestHeardEn: "Major Bronchi · Bronchial Breathing · Wheeze",
      bestHeardAr: "الشعب الرئيسية · تنفس قصبي · أزيز",
      positionEn: "Compare side-to-side (3 ↔ 4).",
      positionAr: "قارن بين الجانبين (3 ↔ 4).",
      inSequence: true,
    },
    {
      id: "p_tri",
      order: "T",
      x: 34,
      y: 41,
      labelSide: "right",
      labelY: 50,
      color: "#f59e0b",
      glow: "rgba(245,158,11,0.5)",
      nameEn: "Triangle of Auscultation",
      nameAr: "مثلث التسمع (Triangle of Auscultation)",
      shortEn: "T · Ausc. Triangle",
      shortAr: "T · مثلث التسمع",
      landmarkEn: "6th–7th ICS · Medial to Inferior Scapular Angle",
      landmarkAr: "المسافة 6–7 · إنسي الزاوية السفلية للوح الكتف",
      bestHeardEn: "Clearest Breath Sounds (Thinnest Muscle Layer) · Lower Lobe Pathology",
      bestHeardAr: "أوضح نقطة لسماع الرئة (أرق طبقة عضلية) · أمراض الفص السفلي",
      positionEn: "Patient leans forward with arms crossed — triangle widens maximally.",
      positionAr: "يميل المريض للأمام مع شبك الذراعين فيتسع مثلث التسمع بأقصى درجة.",
    },
    {
      id: "p5",
      order: "5",
      x: 42,
      y: 45,
      labelSide: "left",
      labelY: 56,
      color: "#10b981",
      glow: "rgba(16,185,129,0.5)",
      nameEn: "Left Infrascapular Zone",
      nameAr: "أسفل لوح الكتف الأيسر",
      shortEn: "5 · L Lower",
      shortAr: "5 · سفلي أيسر",
      landmarkEn: "Below Left Scapular Tip · 7th–8th ICS",
      landmarkAr: "أسفل طرف لوح الكتف الأيسر · المسافة 7–8",
      bestHeardEn: "Lower Lobe Crackles · Pleural Rub · Egophony",
      bestHeardAr: "فرقعة الفص السفلي · احتكاك جنبي · رنين صوتي",
      positionEn: "Most of the lower lobes are best examined posteriorly.",
      positionAr: "معظم الفص السفلي للرئة يُسمع بوضوح أكبر من الخلف.",
      inSequence: true,
    },
    {
      id: "p6",
      order: "6",
      x: 60,
      y: 45,
      labelSide: "right",
      labelY: 65,
      color: "#10b981",
      glow: "rgba(16,185,129,0.5)",
      nameEn: "Right Infrascapular Zone",
      nameAr: "أسفل لوح الكتف الأيمن",
      shortEn: "6 · R Lower",
      shortAr: "6 · سفلي أيمن",
      landmarkEn: "Below Right Scapular Tip · 7th–8th ICS",
      landmarkAr: "أسفل طرف لوح الكتف الأيمن · المسافة 7–8",
      bestHeardEn: "Lower Lobe Pneumonia Crackles · Pleural Rub",
      bestHeardAr: "فرقعة التهاب الفص السفلي الأيمن · احتكاك جنبي",
      positionEn: "Compare 5 ↔ 6 with slow deep breaths.",
      positionAr: "قارن بين 5 ↔ 6 مع شهيق عميق بطيء.",
      inSequence: true,
    },
    {
      id: "p7",
      order: "7",
      x: 35,
      y: 51,
      labelSide: "left",
      labelY: 74,
      color: "#ec4899",
      glow: "rgba(236,72,153,0.5)",
      nameEn: "Left Posterior Base (Costophrenic)",
      nameAr: "القاعدة الخلفية اليسرى (الزاوية الحجابية)",
      shortEn: "7 · L Base",
      shortAr: "7 · قاعدة يسرى",
      landmarkEn: "T9–T10 · Left Posterior Costophrenic Angle",
      landmarkAr: "الفقرة T9–T10 · الزاوية الضلعية الحجابية اليسرى",
      bestHeardEn: "Bibasilar Fine Crackles (HF/ILD) · Stony Dullness in Effusion",
      bestHeardAr: "فرقعة قاعدية دقيقة (فشل القلب/التليف) · أصمية الانصباب الجنبي",
      positionEn: "Check diaphragmatic excursion & stony dullness at lung base.",
      positionAr: "افحص حركة الحجاب الحاجز والأصمية الحجرية عند قاعدة الرئة.",
      inSequence: true,
    },
    {
      id: "p8",
      order: "8",
      x: 65,
      y: 51,
      labelSide: "right",
      labelY: 80,
      color: "#ec4899",
      glow: "rgba(236,72,153,0.5)",
      nameEn: "Right Posterior Base (Costophrenic)",
      nameAr: "القاعدة الخلفية اليمنى (الزاوية الحجابية)",
      shortEn: "8 · R Base",
      shortAr: "8 · قاعدة يمنى",
      landmarkEn: "T9–T10 · Right Posterior Costophrenic Angle",
      landmarkAr: "الفقرة T9–T10 · الزاوية الضلعية الحجابية اليمنى",
      bestHeardEn: "Dependent Crackles · Diminished Breath in Pleural Effusion",
      bestHeardAr: "الفرقعة القاعدية · ضعف صوت التنفس في الانصباب الجنبي",
      positionEn: "Compare 7 ↔ 8; always percuss both bases for effusion.",
      positionAr: "قارن 7 ↔ 8 مع القرع على القاعدتين لاستبعاد الانصباب.",
      inSequence: true,
    },
  ],
  lateral: [
    {
      id: "lat_high",
      order: "1",
      x: 48,
      y: 39,
      labelSide: "right",
      labelY: 22,
      color: "#22d3ee",
      glow: "rgba(34,211,238,0.5)",
      nameEn: "High Axilla (Upper Lobe Lateral)",
      nameAr: "أعلى الإبط (الفص العلوي الجانبي)",
      shortEn: "1 · High Axilla",
      shortAr: "1 · أعلى الإبط",
      landmarkEn: "High Mid-Axillary Line · 2nd–3rd ICS",
      landmarkAr: "أعلى خط الإبط الأوسط · المسافة 2–3",
      bestHeardEn: "Upper Lobe Wheeze · Lateral Apical Breath Sounds",
      bestHeardAr: "أزيز الفص العلوي · أصوات التنفس الجانبية العليا",
      positionEn: "Raise patient's arm overhead to expose the axilla cleanly.",
      positionAr: "اطلب من المريض رفع ذراعه فوق رأسه لكشف الإبط بوضوح.",
      inSequence: true,
    },
    {
      id: "lat_mid",
      order: "2",
      x: 55,
      y: 51,
      labelSide: "left",
      labelY: 36,
      color: "#38bdf8",
      glow: "rgba(56,189,248,0.5)",
      nameEn: "Mid-Axilla (RML / Lingula & Oblique Fissure)",
      nameAr: "منتصف الإبط (الفص الأوسط / اللسينة)",
      shortEn: "2 · Mid-Axilla",
      shortAr: "2 · منتصف الإبط",
      landmarkEn: "4th–5th ICS · Mid-Axillary Line",
      landmarkAr: "المسافة 4–5 · خط منتصف الإبط",
      bestHeardEn: "Right Middle Lobe / Lingula Pneumonia · Wheeze & Rhonchi",
      bestHeardAr: "التهاب الفص الأوسط الأيمن أو اللسينة اليسرى · أزيز وخرخرة",
      positionEn: "Crucial spot for Right Middle Lobe & Left Lingula consolidation.",
      positionAr: "أهم نقطة لفحص الفص الأوسط الأيمن واللسينة اليسرى.",
      inSequence: true,
    },
    {
      id: "lat_base",
      order: "3",
      x: 44,
      y: 59,
      labelSide: "right",
      labelY: 54,
      color: "#10b981",
      glow: "rgba(16,185,129,0.5)",
      nameEn: "Lower Axilla (Lateral Base)",
      nameAr: "أسفل الإبط (القاعدة الجانبية)",
      shortEn: "3 · Lower Axilla",
      shortAr: "3 · أسفل الإبط",
      landmarkEn: "6th–7th ICS · Mid-Axillary Line",
      landmarkAr: "المسافة 6–7 · خط منتصف الإبط",
      bestHeardEn: "Pleural Friction Rub (Loudest Here!) · Lateral Crackles",
      bestHeardAr: "الاحتكاك الجنبي (الأعلى صوتًا هنا!) · فرقعة جانبية",
      positionEn: "Pleural rub sounds like creaking leather on both inspiration & expiration.",
      positionAr: "الاحتكاك الجنبي يشبه صرير الجلد ويُسمع في الشهيق والزفير هنا.",
      inSequence: true,
    },
    {
      id: "lat_traube",
      order: "4",
      x: 61,
      y: 66,
      labelSide: "left",
      labelY: 66,
      color: "#f59e0b",
      glow: "rgba(245,158,11,0.5)",
      nameEn: "Traube's Space (Anterior-Lateral)",
      nameAr: "منطقة تروب (أمامي-جانبي يسار)",
      shortEn: "4 · Traube's",
      shortAr: "4 · منطقة تروب",
      landmarkEn: "Left 6th–8th ICS · Anterior Axillary to Costal Margin",
      landmarkAr: "المسافة 6–8 يسار · بين خط الإبط الأمامي والحافة الضلعية",
      bestHeardEn: "Gastric Tympany · Obliterated in Splenomegaly / Left Effusion",
      bestHeardAr: "رنين طبلي طبيعي · يختفي في تضخم الطحال أو الانصباب الأيسر",
      positionEn: "Percuss anteriorly along left lower costal margin.",
      positionAr: "اقرع على الحافة الضلعية السفلية اليسرى للمقارنة.",
    },
    {
      id: "lat_cp",
      order: "5",
      x: 41,
      y: 67,
      labelSide: "right",
      labelY: 75,
      color: "#ec4899",
      glow: "rgba(236,72,153,0.5)",
      nameEn: "Costophrenic Recess (Lateral)",
      nameAr: "الجيب الضلعي الحجابي الجانبي",
      shortEn: "5 · Costophrenic",
      shortAr: "5 · الجيب الحجابي",
      landmarkEn: "8th ICS · Mid-to-Posterior Axillary Line",
      landmarkAr: "المسافة الثامنة · خط الإبط الأوسط والخلفي",
      bestHeardEn: "Earliest Pleural Effusion Dullness · Decreased Breath Sounds",
      bestHeardAr: "أول مكان يظهر فيه الانصباب الجنبي وضعف صوت التنفس",
      positionEn: "Lowest lateral pleural reflection; fluid accumulates here early.",
      positionAr: "أخفض امتداد جنبي جانبي حيث يتجمع السائل مبكرًا.",
    },
  ],
};

// On-rib anatomical rib numbers (Ribs 1–7) centered directly on top of each ivory rib (Anterior / Heart)
export const RIB_NUMBERS_BILATERAL: ReadonlyArray<{ rib: number; y: number; leftX: number; rightX: number }> = [
  { rib: 1, y: 31.8, leftX: 40.2, rightX: 59.8 },
  { rib: 2, y: 35.0, leftX: 38.0, rightX: 62.0 },
  { rib: 3, y: 39.5, leftX: 37.2, rightX: 62.8 },
  { rib: 4, y: 44.0, leftX: 36.8, rightX: 63.2 },
  { rib: 5, y: 48.8, leftX: 36.8, rightX: 63.2 },
  { rib: 6, y: 53.5, leftX: 37.5, rightX: 62.5 },
  { rib: 7, y: 58.2, leftX: 38.8, rightX: 61.2 },
];

// On-rib anatomical rib numbers (Ribs 1–7) centered directly on top of each posterior rib
export const RIB_NUMBERS_POSTERIOR: ReadonlyArray<{ rib: number; y: number; leftX: number; rightX: number }> = [
  { rib: 1, y: 28.0, leftX: 40.5, rightX: 59.5 },
  { rib: 2, y: 32.5, leftX: 38.5, rightX: 61.5 },
  { rib: 3, y: 37.0, leftX: 37.5, rightX: 62.5 },
  { rib: 4, y: 41.8, leftX: 37.2, rightX: 62.8 },
  { rib: 5, y: 46.8, leftX: 37.5, rightX: 62.5 },
  { rib: 6, y: 51.8, leftX: 38.2, rightX: 61.8 },
  { rib: 7, y: 56.8, leftX: 39.5, rightX: 60.5 },
];

// On-rib anatomical rib numbers (Ribs 2–8) centered directly on top of each lateral rib
export const RIB_NUMBERS_LATERAL: ReadonlyArray<{ rib: number; y: number; leftX: number; rightX: number }> = [
  { rib: 2, y: 38.0, leftX: 44.0, rightX: 58.0 },
  { rib: 3, y: 43.0, leftX: 43.0, rightX: 59.5 },
  { rib: 4, y: 48.2, leftX: 42.5, rightX: 60.5 },
  { rib: 5, y: 53.5, leftX: 42.5, rightX: 61.0 },
  { rib: 6, y: 59.0, leftX: 43.0, rightX: 60.8 },
  { rib: 7, y: 64.5, leftX: 44.0, rightX: 60.0 },
  { rib: 8, y: 70.0, leftX: 45.2, rightX: 58.8 },
];

/** Returns 1 or 2 clinical points that pulse synchronously for the active heart rhythm/murmur */
export function activeHeartPulseIds(rhythmId: string): string[] {
  if (rhythmId === "asystole") return [];
  if (rhythmId === "normal") return ["mitral", "aortic"];
  if (rhythmId === "aortic_stenosis") return ["aortic", "carotid"];
  if (rhythmId === "mitral_regurgitation") return ["mitral", "axilla"];
  if (rhythmId === "aortic_regurgitation") return ["erbs", "aortic"];
  if (rhythmId === "mitral_stenosis") return ["mitral"];
  if (rhythmId === "third_heart_sound" || rhythmId === "fourth_heart_sound") {
    return ["mitral", "tricuspid"];
  }
  return ["mitral", "erbs"];
}

/** Returns 1 or 2 clinical points that pulse synchronously for the active breath sound in the active view */
export function activeLungPulseIds(patternId: string, view: ChestView): string[] {
  if (view === "anterior") {
    if (patternId === "stridor") return ["trachea"];
    if (patternId === "bronchial") return ["r_apex", "trachea"];
    if (patternId === "asthma_wheeze" || patternId === "copd_rhonchi") return ["r_mid", "l_mid"];
    if (patternId === "fine_crackles" || patternId === "coarse_crackles") {
      return ["r_base", "l_base"];
    }
    return ["r_mid", "l_mid"];
  }
  if (view === "posterior") {
    if (patternId === "stridor") return ["p1", "p2"];
    if (patternId === "bronchial") return ["p_tri", "p4"];
    if (patternId === "asthma_wheeze" || patternId === "copd_rhonchi") return ["p3", "p4"];
    if (patternId === "fine_crackles" || patternId === "coarse_crackles") return ["p7", "p8"];
    return ["p5", "p6"];
  }
  // lateral
  if (patternId === "stridor") return ["lat_high"];
  if (patternId === "bronchial") return ["lat_mid"];
  if (patternId === "asthma_wheeze" || patternId === "copd_rhonchi") return ["lat_high", "lat_mid"];
  if (patternId === "fine_crackles" || patternId === "coarse_crackles") {
    return ["lat_base", "lat_cp"];
  }
  return ["lat_mid"];
}

export function pulseDurationSec(mode: "heart" | "breath", rhythmId: string): string {
  if (mode === "breath") return "2.4s";
  if (rhythmId === "sinus_tachycardia" || rhythmId === "ventricular_tachycardia" || rhythmId === "atrial_flutter") {
    return "0.62s";
  }
  if (rhythmId === "sinus_bradycardia" || rhythmId === "av_block_3") {
    return "1.45s";
  }
  if (rhythmId === "ventricular_fibrillation") return "0.42s";
  return "0.95s";
}



export interface ConditionAuscultationGuide {
  bedsideEn: string;
  bedsideAr: string;
  stethoscopeEn?: string;
  stethoscopeAr?: string;
  maneuverEn?: string;
  maneuverAr?: string;
  propagationEn?: string;
  propagationAr?: string;
}

export const HEART_AUSCULTATION_GUIDES: Record<string, ConditionAuscultationGuide> = {
  normal: {
    bedsideEn: "Start with the Diaphragm (firm pressure) at 45° across Aortic → Pulmonic → Erb's → Tricuspid → Mitral, then flip to the Bell (light touch) at the Apex to rule out S3, S4, or MS. Ask for slow deep inspiration at 2nd LICS to hear normal physiological S2 splitting.",
    bedsideAr: "ابدأ بالـ Diaphragm (بضغط ثابت) والمريض 45° على الـ 5 مناطق بالترتيب (Aortic ← Pulmonic ← Erb's ← Tricuspid ← Mitral)، وبعدها اقلب للـ Bell بلمسة خفيفة عند الـ Apex عشان تستبعد S3 أو S4 أو MS. اطلب نفس بطيء عند 2nd LICS عشان تسمع الـ physiological S2 splitting.",
  },
  mitral_regurgitation: {
    bedsideEn: "Firm Diaphragm at the Apex (5th ICS, MCL) in Left Lateral Decubitus + full expiration; trace laterally into the Left Axilla. Louder with isometric Handgrip; flip to the Bell at the Apex to check for an associated S3 (severity clue).",
    bedsideAr: "اضغط بالـ Diaphragm عند الـ Apex (5th ICS, MCL) والمريض Left Lateral Decubitus مع expiration، وامشي بالسماعة ناحية الـ Left Axilla. الصوت بيعلى مع الـ Handgrip، واقلب للـ Bell عند الـ Apex تشوف لو فيه S3 مصاحب (علامة Severe MR).",
  },
  aortic_stenosis: {
    bedsideEn: "Firm Diaphragm at the Aortic area (2nd RICS), patient sitting and leaning forward in full expiration, then trace up to the Carotids. Soft/absent A2 and a late peak mean severe AS; louder on squatting, softer on Valsalva or standing.",
    bedsideAr: "اضغط بالـ Diaphragm عند الـ Aortic area (2nd RICS) والمريض قاعد ومايل لقدام في نهاية الـ expiration، وامشي لفوق ناحية الـ Carotids. لو الـ A2 ضعيف أو الـ peak متأخر ده Severe AS؛ بيعلى مع الـ Squatting ويقل مع الـ Valsalva أو الوقوف.",
  },
  aortic_regurgitation: {
    bedsideEn: "Press the Diaphragm firmly at Erb's Point (3rd LICS) with the patient sitting upright, leaning fully forward, holding end-expiration — it's soft and easy to miss. Louder with Handgrip; check the Apex with the Bell for an Austin Flint rumble.",
    bedsideAr: "اضغط بالـ Diaphragm كويس عند Erb's Point (3rd LICS) والمريض قاعد ومايل لقدام وحابس النفس في آخر الـ expiration لأن الصوت ناعم وممكن يفوتك. بيعلى مع الـ Handgrip، وبص بالـ Bell عند الـ Apex لو فيه Austin Flint rumble.",
  },
  mitral_stenosis: {
    bedsideEn: "Use the Bell with very light skin contact right on the Apex impulse — pressing hard erases the low-pitched rumble. Roll into Left Lateral Decubitus in full expiration; strictly localized to a coin-sized spot with no radiation.",
    bedsideAr: "لازم تستخدم الـ Bell بلمسة خفيفة جداً على الـ Apex بالظبط — الضغط الجامد بيخفي الصوت الـ low-pitched تماماً. نيم المريض Left Lateral Decubitus في نهاية الـ expiration؛ الصوت localized في نقطة صغيرة عند الـ Apex ومبينتشرش.",
  },
  third_heart_sound: {
    bedsideEn: "Feather-light Bell right on the Apex in Left Lateral Decubitus + end-expiration (or lower left sternal border on inspiration for RV S3). Low-pitched 'Ken-tuc-ky' thud right after S2 — vanishes immediately if you press firmly.",
    bedsideAr: "استخدم الـ Bell بلمسة خفيفة جداً عند الـ Apex والمريض Left Lateral Decubitus مع expiration (أو 4th LICS مع inspiration لـ RV S3). صوته زي 'Ken-tuc-ky' بعد S2 مباشرة وبيختفي فوراً لو ضغطت بالسماعة.",
  },
  fourth_heart_sound: {
    bedsideEn: "Light Bell at the Apex in Left Lateral Decubitus + end-expiration for a low-pitched 'Ten-nes-see' thud just before S1. Pressing firmly makes S4 disappear (unlike split S1); never present in AFib because it requires atrial kick.",
    bedsideAr: "استخدم الـ Bell بلمسة خفيفة عند الـ Apex والمريض Left Lateral Decubitus مع expiration؛ صوته زي 'Ten-nes-see' قبل S1 مباشرة. بيختفي لو ضغطت جامد (عكس split S1)، ومستحيل تسمعه في AFib لأنه محتاج atrial kick.",
  },
  atrial_fibrillation: {
    bedsideEn: "Diaphragm at the Apex for a full 60 seconds while palpating the radial pulse to catch any Apical–Radial Pulse Deficit. Listen for irregularly irregular beats, varying S1 loudness, and check the Apex with the Bell to rule out underlying MS.",
    bedsideAr: "حط الـ Diaphragm عند الـ Apex دقيقة كاملة وإيدك التانية على الـ radial pulse عشان تحسب الـ Pulse Deficit. هتسمع irregularly irregular rhythm وتفاوت في صوت S1، ودايماً افحص الـ Apex بالـ Bell عشان تستبعد Mitral Stenosis.",
  },
  atrial_flutter: {
    bedsideEn: "Diaphragm at the Apex and Erb's Point to time the regular rapid ventricular rate — classic 2:1 conduction sits right around ~150 bpm. Always confirm with a 12-lead ECG for sawtooth flutter waves.",
    bedsideAr: "اسمع بالـ Diaphragm عند الـ Apex وErb's Point؛ النبض بيكون منتظم وسريع وغالباً حوالى 150 bpm في حالة 2:1 conduction. التأكيد الحاسم بـ 12-lead ECG عشان تشوف الـ sawtooth flutter waves.",
  },
  sinus_tachycardia: {
    bedsideEn: "Diaphragm at the Apex (HR >100 bpm) — short diastole makes S1 and S2 sound almost equidistant ('tic-tac'). Rate slows smoothly with rest or fluids, unlike sudden-onset SVT; always hunt for fever, hypovolemia, anemia, pain, or PE.",
    bedsideAr: "اسمع بالـ Diaphragm عند الـ Apex (HR > 100 bpm) — قِصَر الـ diastole بيخلي S1 وS2 شبه متساويين ('tic-tac'). النبض بيهدى تدريجياً مع الراحة أو السوائل عكس SVT، فدايماً دور على السبب (fever، hypovolemia، anemia، pain، PE).",
  },
  sinus_bradycardia: {
    bedsideEn: "Diaphragm at the Apex to count the slow regular rate (<60 bpm) with long quiet diastolic pauses. Check BP, perfusion, and JVP to confirm normal conduction rather than AV block.",
    bedsideAr: "اسمع بالـ Diaphragm عند الـ Apex وعد النبض البطيء المنتظم (< 60 bpm) مع diastole طويل وهادي. شوف الضغط والـ perfusion والـ JVP عشان تتأكد إنه Sinus عادي مش AV block.",
  },
  av_block_1: {
    bedsideEn: "Diaphragm at the Apex — the prolonged PR (>200 ms) lets the mitral leaflets drift partly closed before systole, giving a noticeably soft S1 with a completely regular rhythm.",
    bedsideAr: "اسمع بالـ Diaphragm عند الـ Apex — الـ PR الطويل (> 200 ms) بيخلي الـ mitral leaflets تقرب قبل الـ systole فبتسمع S1 ضعيف شوية مع rhythm منتظم تماماً من غير أي dropped beats.",
  },
  mobitz_1: {
    bedsideEn: "Diaphragm at the Apex — listen for grouped beating with S1 getting progressively softer over 2–4 beats, followed by a silent dropped beat whose pause is shorter than twice the normal R-R.",
    bedsideAr: "اسمع بالـ Diaphragm عند الـ Apex — هتلاحظ grouped beating مع S1 بيضعف تدريجياً على 2–4 ضربات وبعدها dropped beat بـ pause أقصر من ضعف المسافة العادية.",
  },
  mobitz_2: {
    bedsideEn: "Diaphragm at the Apex while feeling the radial pulse — constant S1 loudness with sudden, unannounced dropped beats. Keep on continuous monitor; high risk of abrupt progression to Complete Heart Block.",
    bedsideAr: "اسمع بالـ Diaphragm عند الـ Apex وإيدك على الـ radial pulse — صوت S1 ثابت وفجأة ضربة تقع من غير مقدمات. المريض لازم يفضل على الـ monitor لأنه معرض يدخل فجأة في Complete Heart Block.",
  },
  av_block_3: {
    bedsideEn: "Diaphragm at the Apex — very slow regular escape rhythm (30–45 bpm) with dramatic beat-to-beat S1 variation (booming 'bruit de canon'). Look at the neck veins for irregular Cannon A waves and prepare pacing immediately if symptomatic.",
    bedsideAr: "اسمع بالـ Diaphragm عند الـ Apex — هتسمع escape rhythm بطيء جداً (30–45 bpm) مع تفاوت واضح في صوت S1 (bruit de canon). بص على الرقبة هتلاقي Cannon A waves غير منتظمة وجهّز الـ pacing فوراً لو فيه أعراض.",
  },
  premature_ventricular: {
    bedsideEn: "Diaphragm at the Apex while palpating the radial pulse — an early beat followed by a full compensatory pause and a louder post-ectopic S1. The early beat often feels weak or 'skipped' at the wrist.",
    bedsideAr: "اسمع بالـ Diaphragm عند الـ Apex وإيدك على الـ radial pulse — ضربة بدري بعدها compensatory pause كاملة ثم S1 أعلى في الضربة اللي بعدها. غالباً الضربة البدري بتوصل ضعيفة عند الـ radial فالمريض يحس إنها 'ضربة ساقطة'.",
  },
  ventricular_tachycardia: {
    bedsideEn: "Diaphragm at the Apex — rapid pounding rate (150–220 bpm) with subtle S1 intensity variation from AV dissociation. Do not linger on auscultation: check pulse and BP immediately and act per ACLS.",
    bedsideAr: "اسمع بالـ Diaphragm عند الـ Apex — نبض سريع جداً (150–220 bpm) مع تفاوت بسيط في S1 بسبب الـ AV dissociation. متضيعش وقت في السماعة: قيّم النبض والضغط فوراً واشتغل ACLS.",
  },
  ventricular_fibrillation: {
    bedsideEn: "No organized S1/S2 and no central pulse — cardiac arrest. Start high-quality CPR and unsynchronized defibrillation immediately.",
    bedsideAr: "مفيش أي S1/S2 ولا central pulse — ده Cardiac Arrest. ابدأ CPR وunsynchronized defibrillation فوراً.",
  },
  asystole: {
    bedsideEn: "Complete cardiac silence — confirm no carotid pulse (<10s) and verify flatline in ≥2 leads. Start CPR + IV Epinephrine and treat reversible H's & T's.",
    bedsideAr: "صمت تام — اتأكد من غياب الـ carotid pulse (< 10 ثواني) وأكّد الـ flatline في 2 leads. ابدأ CPR + IV Epinephrine وعالج الـ H's & T's.",
  },
};

export const BREATH_AUSCULTATION_GUIDES: Record<string, ConditionAuscultationGuide> = {
  quiet: {
    bedsideEn: "Firm Diaphragm directly on bare skin, comparing left vs right in a ladder pattern from apices to bases. Have the patient breathe through an open mouth — soft vesicular sound with I > E and no pause.",
    bedsideAr: "حط الـ Diaphragm مباشرة على الجلد وقارن اليمين بالشمال بنظام السُلّم من فوق لتحت والمريض بيتنفس من بقه — صوت vesicular ناعم (I > E) ومن غير أي pause.",
  },
  deep: {
    bedsideEn: "Firm Diaphragm symmetrically across both lungs with deep open-mouth breaths; verify equal bilateral air entry with no focal diminution, wheeze, or basilar crackles.",
    bedsideAr: "اسمع بالـ Diaphragm على الناحيتين بنفس عميق من الفم واتأكد إن الـ air entry متساوي ومفيش أي wheeze أو crackles في الـ bases.",
  },
  bronchial: {
    bedsideEn: "Firm Diaphragm over the suspected consolidation zone — loud, hollow tubular sound with E ≥ I and a distinct silent pause. Confirm bedside with positive Egophony ('E'→'A') and Bronchophony.",
    bedsideAr: "حط الـ Diaphragm فوق مكان الـ consolidation — صوت عالي ومجوف (tubular) مع pause واضحة بين الشهيق والزفير (E ≥ I). أكّدها بـ Egophony وBronchophony في نفس المكان.",
  },
  asthma_wheeze: {
    bedsideEn: "Firm Diaphragm across mid and lower fields for high-pitched musical expiratory whistles; ask for a forced exhalation if quiet at rest. Beware a 'Silent Chest' in severe asthma — critical obstruction.",
    bedsideAr: "اسمع بالـ Diaphragm على منتصف وأسفل الصدر للـ high-pitched expiratory wheezes؛ لو هادية اطلب forced expiration. وخلي بالك من الـ Silent Chest في الـ severe asthma لأنه علامة خطر.",
  },
  copd_rhonchi: {
    bedsideEn: "Diaphragm over central and mid airways for low-pitched continuous snoring sounds. Ask the patient to cough firmly and re-listen — true Rhonchi clear or shift after coughing, unlike fixed wheezes.",
    bedsideAr: "اسمع بالـ Diaphragm فوق الـ central airways هتسمع صوت low-pitched شبه الشخير. اطلب من المريض يكح كحة قوية واسمع تاني — الـ Rhonchi بتتحرك أو تختفي بعد الكحة عكس الـ wheezes.",
  },
  stridor: {
    bedsideEn: "Diaphragm over the anterior neck / trachea (often audible without a stethoscope) — harsh monophonic inspiratory sound. Upper airway emergency: keep the patient upright and calm.",
    bedsideAr: "حط الـ Diaphragm على مقدمة الرقبة والـ trachea (وغالباً بيتسمع من غير سماعة) — صوت inspiratory حاد وموحّد. دي حالة Upper airway emergency: سيب المريض قاعد وهادي.",
  },
  fine_crackles: {
    bedsideEn: "Firm Diaphragm at the posterior and lateral lung bases (patient sitting, leaning slightly forward, slow deep breaths). High-pitched late-inspiratory 'Velcro' crackles that do NOT clear with coughing.",
    bedsideAr: "اضغط بالـ Diaphragm عند الـ posterior & lateral bases والمريض قاعد ومايل لقدام بنفس عميق بطيء. صوتها زي الـ Velcro في آخر الشهيق ومبتختفيش بالكحة.",
  },
  coarse_crackles: {
    bedsideEn: "Diaphragm over lower and mid zones for loud, wet, bubbling pops in early inspiration and expiration. Test with a cough — secretions/bronchiectasis may shift, while pulmonary edema persists.",
    bedsideAr: "اسمع بالـ Diaphragm على الـ lower & mid zones لـ wet bubbling crackles في أول الشهيق والزفير. جرّب الكحة — لو secretions بتتغير شوية، أما الـ pulmonary edema بتفضل ثابتة.",
  },
  cheyne_stokes: {
    bedsideEn: "Listen continuously for 60–90 seconds while watching chest rise to catch the full crescendo–decrescendo breathing cycle followed by central apnea pauses (severe HF or CNS injury).",
    bedsideAr: "اسمع 60–90 ثانية متواصلة وعينك على حركة الصدر عشان تلقط دورة الـ crescendo–decrescendo وبعدها فترات apnea (شائعة في Severe HF أو CNS injury).",
  },
  kussmaul: {
    bedsideEn: "Diaphragm over mid-lung fields — deep, rapid, unobstructed air entry. Bedside red flag: check glucose, ketones, and VBG/ABG immediately for severe metabolic acidosis (DKA, uremia, toxins).",
    bedsideAr: "اسمع بالـ Diaphragm على منتصف الصدر — دخول هواء عميق وسريع من غير أي انسداد. Red flag فوري: قِس السكر والـ ketones واعمل VBG/ABG عشان تستبعد DKA أو severe metabolic acidosis.",
  },
};

export function getConditionAuscultationGuide(
  mode: "heart" | "breath",
  conditionId: string
): ConditionAuscultationGuide | null {
  if (mode === "heart") {
    return HEART_AUSCULTATION_GUIDES[conditionId] ?? HEART_AUSCULTATION_GUIDES.normal;
  }
  return BREATH_AUSCULTATION_GUIDES[conditionId] ?? BREATH_AUSCULTATION_GUIDES.quiet;
}
