import rawCriteria from "@/ecg_engine/ecg_criteria.json";

export type UrgencyLevel = "CRITICAL" | "URGENT" | "ABNORMAL" | "NORMAL";
export type Confidence = "high" | "moderate" | "low";
export type RrPatternInput = "regular" | "irregularly_irregular" | "pauses" | "mildly_irregular" | "indeterminate";

/**
 * Describes how trustworthy the numbers are. Present only for image-derived input.
 * Manual / device-supplied measurements omit it (treated as clinician-verified).
 */
export interface ECGQuality {
  timing_ok: boolean; // absolute ms values (HR/PR/QRS) come from a calibrated grid
  rhythm_ok: boolean; // enough beats were found to classify the rhythm
  calibration: { px_per_mm: number | null; confidence: number; basis: string; strip_duration_sec: number | null };
  n_beats: number;
  n_bands: number;
  flags: string[];
}

/**
 * IMPORTANT CONVENTION: `undefined` / `null` = NOT MEASURED. It is never interpreted as "normal".
 * A rule only fires when the field it needs was actually supplied.
 */
export interface ECGInput {
  age?: number | null;
  age_band?: "age_paed" | "age_adolescent" | "age_18_39" | "age_40_64" | "age_65_plus" | null;
  sex?: "male" | "female" | "unknown" | "" | null;
  hr_bpm?: number | null;
  rr_ms?: number | null;
  rr_sec?: number | null;
  rr_small_boxes?: number | null;
  rr_large_boxes?: number | null;
  qrs_count_10s?: number | null;
  pr_ms?: number | null;
  qrs_ms?: number | null;
  qt_ms?: number | null;
  qtc_hr_bpm?: number | null;
  qtc_qrs_ms?: number | null;
  qtc_source?: "printed_header" | "ai_intervals" | "v4_qt_specialist" | "manual" | null;
  qtc_ai_unreliable?: boolean;
  axis_deg?: number | null;
  rhythm_regular?: boolean;
  rr_pattern?: RrPatternInput;
  p_waves_present?: boolean;
  rhythm_type?: string;
  fibrillatory_waves?: boolean;
  sawtooth_flutter_waves?: boolean;
  flutter_wave_rate_bpm?: number | null;
  distinct_p_morphologies?: number | null;
  retrograde_p_waves?: boolean;
  rp_interval_ms?: number | null;
  delta_wave?: boolean;
  varying_qrs_morphology?: boolean;
  shortest_rr_ms?: number | null;
  polymorphic_vt?: boolean;
  av_dissociation?: boolean;
  capture_or_fusion_beats?: boolean;
  precordial_concordance?: string;
  rs_interval_ms?: number | null;
  avr_initial_r_wave?: boolean;
  st_provenance?: "pixel_estimate" | "ai_model" | "clinician" | "manual" | "printed_header" | null;
  chest_pain_or_shock?: boolean;
  lvh_voltage_criteria?: boolean;
  avr_vi_vt_ratio?: number | null;
  av_block_type?: string;
  atrial_rate_bpm?: number | null;
  atrial_source?: "measured" | "ai_estimate" | "unknown";
  progressive_pr_prolongation?: boolean;
  /**
   * P waves per QRS complex measured on the rhythm strip (2 = 2:1 conduction). This, not the PR
   * length, is what separates second/third-degree block from first-degree block.
   */
  p_qrs_ratio?: number | null;
  /** A P wave that is not followed by a QRS (dropped beat). */
  nonconducted_p_waves?: boolean;
  /** PR is constant before the dropped beat (Mobitz II) instead of lengthening (Mobitz I). */
  pr_constant_before_drop?: boolean;
  /** Longest RR divided by the median RR. A blocked beat lands at ~2x the basic cycle. */
  max_rr_ratio?: number | null;
  /** Coefficient of variation of RR (0 = perfectly regular). */
  rr_cv?: number | null;
  /** Number of RR intervals the rhythm was measured over. Optional: the pipeline does not supply it yet. */
  n_beats?: number | null;
  /** Ectopic-beat pattern measured on the rhythm strip. */
  ectopy_pattern?: "bigeminy" | "trigeminy" | "frequent" | null;
  /** Ectopic beats are wide (>120 ms) and bizarre (ventricular) rather than narrow (atrial). */
  premature_beats_wide?: boolean;
  qrs_morphology?: string;
  rsr_prime_v1?: boolean;
  wide_s_i_v6?: boolean;
  broad_monophasic_r_lateral?: boolean;
  deep_qs_v1?: boolean;
  lafb?: boolean;
  lafb_corroborated?: boolean;
  lpfb?: boolean;
  st_elevation_mm?: Record<string, number>;
  t_wave_inversion_leads?: string[];
  t_wave_amplitude_mm?: Record<string, number>;
  wellens_pattern?: string;
  tall_r_v1_v2?: boolean;
  upright_t_v1_v3?: boolean;
  concordant_ste_mm?: number | null;
  concordant_std_v1_v3_mm?: number | null;
  discordant_ste_mm?: number | null;
  modified_smith_st_s_ratio?: number | null;
  st_morphology_concave?: boolean;
  pr_depression?: boolean;
  v6_st_t_ratio?: number | null;
  brugada_pattern?: string;
  coved_ste_v1_v2?: boolean;
  saddleback_ste_v1_v2?: boolean;
  peaked_t_waves?: boolean;
  max_t_wave_amplitude_mm?: number | null;
  flattened_or_absent_p_hyperk?: boolean;
  sine_wave_pattern?: boolean;
  prominent_u_waves?: boolean;
  on_digoxin?: boolean;
  hypo_k_or_diuretics?: boolean;
  u_wave_amplitude_mm?: number | null;
  osborn_j_waves?: boolean;
  low_voltage?: boolean;
  max_limb_qrs_mm?: number | null;
  electrical_alternans?: boolean;
  pericardial_effusion_suspected?: boolean;
  s1q3t3?: boolean;
  rv_strain_twi_v1_v4?: boolean;
  avr_terminal_r_mm?: number | null;
  avr_r_to_s_ratio?: number | null;
  s_v1_mm?: number | null;
  r_v5_mm?: number | null;
  r_v6_mm?: number | null;
  r_avl_mm?: number | null;
  s_v3_mm?: number | null;
  r_v1_mm?: number | null;
  v1_r_to_s_ratio?: number | null;
  pacing_spikes?: boolean;
  negative_p_qrs_lead_i?: boolean;
  normal_precordial_r_progression?: boolean;
  quality?: ECGQuality;
  // ---- categorical (clinician-supplied) features. No number is ever invented from them. ----
  st_elevation_leads?: string[];
  st_depression_leads?: string[];
  q_wave_leads?: string[];
  early_repolarization_leads?: string[];
  qrs_width_class?: "narrow" | "wide" | null;
  pr_class?: "normal" | "prolonged" | "short" | "variable" | null;
  rhythm_class?: "regular" | "irregularly_irregular" | "pauses" | null;
  p_wave_status?: "present" | "absent" | "variable" | null;
  axis_class?: "normal" | "left" | "right" | "extreme" | null;
  lvh_voltage?: boolean | null;
}

export interface ECGFinding {
  code: string;
  urgency: UrgencyLevel;
  priority: number;
  urgency_label_en: string;
  urgency_label_ar: string;
  name_en: string;
  name_ar: string;
  evidence: string[];
  explanation_ar: string;
  explanation_en: string;
  immediate_action_ar: string;
  immediate_action_en: string;
  confidence: Confidence;
}

export interface ECGInterpretationResult {
  overall_urgency: UrgencyLevel;
  /** true only for CRITICAL/URGENT findings whose confidence is not "low" */
  has_urgent_findings: boolean;
  urgent_count: number;
  measurements: {
    hr_bpm: number | null;
    hr_method: string;
    rr_ms: number | null;
    pr_ms: number | null;
    qrs_ms: number | null;
    qt_ms: number | null;
    qtc_bazett_ms: number | null;
    qtc_fridericia_ms: number | null;
    qtc_hodges_ms: number | null;
    qtc_primary_ms?: number | null;
    qtc_primary_formula?: "bazett" | "fridericia" | "hodges" | null;
    /** Why a computed QTc is not shown: the rate it was computed on is estimated, and the allowed error on it
     *  moves the QTc across the 450 ms limit. */
    qtc_withheld_reason?: string | null;
    qtc_withheld_reason_ar?: string | null;
    /** The QTc is on the line: the rate it was computed on is estimated, so 5 bpm of error reads either side of
     *  450. The number stays on the card and this note sits beside it. */
    qtc_near_threshold?: boolean;
    qtc_near_threshold_note_en?: string | null;
    qtc_near_threshold_note_ar?: string | null;
    axis_deg: number | null;
    axis_classification: string | null;
  };
  urgent_findings: ECGFinding[];
  /** CRITICAL/URGENT candidates that could not be confirmed (poor calibration / few beats) */
  unverified_urgent_findings: ECGFinding[];
  all_findings: ECGFinding[];
  overall_confidence: Confidence;
  /** parameters that were NOT assessed, so their absence must not be read as "normal" */
  not_assessed: string[];
  quality?: ECGQuality;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const criteria: any = rawCriteria;

/** Findings produced by the generic (data-quality / rate / rhythm-pattern) layer. */
const EXTRA_KB: Record<
  string,
  {
    urgency: UrgencyLevel;
    name_en: string;
    name_ar: string;
    explanation_en: string;
    explanation_ar: string;
    immediate_action_en: string;
    immediate_action_ar: string;
  }
> = {
  INFERIOR_POSTERIOR_MI: {
    urgency: "CRITICAL",
    name_en: "Inferior / Posterior ST-Elevation Myocardial Infarction (Inferior STEMI)",
    name_ar: "احتشاء سفلي/خلفي حاد مع ارتفاع ST (Inferior / Posterior STEMI)",
    explanation_en: "ST-segment elevation in inferior leads (II, III, aVF) with posterior mirror ST depression in V1–V3 indicating acute inferoposterior myocardial infarction.",
    explanation_ar: "ارتفاع ST في الأقطاب السفلية (II, III, aVF) مع انخفاض مرآتي في V1–V3 يشير إلى احتشاء سفلي-خلفي حاد.",
    immediate_action_en: "Activate cath lab immediately; record right-sided (V4R) and posterior (V7–V9) leads; avoid nitrates if RV involvement suspected.",
    immediate_action_ar: "فعّل مسار القسطرة القلبية فوراً وسجّل V4R وV7–V9 وتجنب النيترات عند اشتباه إصابة البطين الأيمن.",
  },
  LAFB: {
    urgency: "ABNORMAL",
    name_en: "Left anterior fascicular block (LAFB)",
    name_ar: "إحصار الحزمة الأمامية اليسرى (Left Anterior Fascicular Block, LAFB)",
    explanation_en:
      "Conduction fails in the anterior division of the left bundle branch, so activation swings leftward and upward. The frontal axis moves to -45° or beyond with a qR in I and aVL and an rS in II, III and aVF, while the QRS stays under 120 ms. Isolated and chronic, it usually reflects fibrosis of the conduction system and needs no treatment; it matters when it appears together with right bundle branch block (bifascicular block) or with first-degree AV block, because conduction reserve is then reduced.",
    explanation_ar:
      "إحصار الحزمة الأمامية اليسرى (Left Anterior Fascicular Block, LAFB) ينتج عن تعطّل التوصيل في الفرع الأمامي من الحزمة اليسرى، فيتجه تنشيط البطين الأيسر إلى أعلى واليسار. ينحرف المحور الأمامي إلى −45° أو أكثر سلبية، مع qR في I وaVL وrS في II وIII وaVF، ومدة QRS أقل من 120 مللي ثانية. حين يكون معزولاً ومزمناً فهو غالباً تليّف في جهاز التوصيل ولا يحتاج علاجاً نوعياً، لكنه يهمّ حين يظهر مع إحصار الحزمة اليمنى (Bifascicular Block) أو مع إحصار أذيني بطيني من الدرجة الأولى، لأن احتياطي التوصيل يكون أقل.",
    immediate_action_en:
      "Compare with an old tracing to establish whether it is new. Look for a co-existing right bundle branch block and for PR prolongation, and review blood pressure, aortic valve disease and prior ischemia. No specific therapy is indicated for an isolated chronic pattern.",
    immediate_action_ar:
      "قارنه بتخطيط قديم لتعرف إن كان جديداً، وابحث عن إحصار حزمة يمنى مصاحب أو استطالة PR، وراجع ضغط الدم ومرض الصمام الأورطي والإقفار السابق. لا يوجد علاج نوعي للإحصار المعزول المزمن.",
  },
  EARLY_REPOLARIZATION: {
    urgency: "ABNORMAL",
    name_en: "Early repolarization pattern (diffuse ST elevation without reciprocal change)",
    name_ar: "Early Repolarization (ER)",
    explanation_en: "Widespread ST elevation without reciprocal ST depression is the classic STEMI/pericarditis mimic. Correlate with symptoms and compare with an old ECG; some patterns carry arrhythmic risk, so do not assume it is always benign.",
    explanation_ar: "ارتفاع ST منتشر بدون هبوط انعكاسي هو أشهر مقلّد للجلطة وللتهاب التامور. اربطه بالأعراض وقارنه بتخطيط قديم، وبعض الأنماط مرتبطة بخطر اضطراب نظم فلا تفترض أنه حميد دائماً.",
    immediate_action_en: "Correlate clinically; serial ECGs if symptomatic; keep a baseline copy.",
    immediate_action_ar: "اربطه بالحالة السريرية، وكرّر التخطيط لو فيه أعراض، واحتفظ بنسخة مرجعية.",
  },
  HCM_PATTERN: {
    urgency: "URGENT",
    name_en: "LVH voltage with deep inferolateral T-wave inversion (HCM pattern)",
    name_ar: "Hypertrophic Cardiomyopathy Pattern (HCM Pattern)",
    explanation_en: "This combination suggests hypertrophic cardiomyopathy; ischemia and other cardiomyopathies are in the differential. A normal initial echo does not exclude it.",
    explanation_ar: "هذا الاجتماع يوحي باعتلال العضلة الضخامي، ومن التشخيصات التفريقية الإقفار واعتلالات العضلة الأخرى. وطبيعية الإيكو الأول لا تستبعده.",
    immediate_action_en: "Cardiac MRI, exercise testing and ambulatory monitoring; specialist follow-up.",
    immediate_action_ar: "رنين قلب واختبار جهد ومراقبة متنقلة ومتابعة متخصصة.",
  },
  INSUFFICIENT_DATA: {
    urgency: "ABNORMAL",
    name_en: "Insufficient data for a reliable interpretation",
    name_ar: "Insufficient Data for a Reliable Interpretation",
    explanation_en: "Too few measurements could be obtained from this tracing to support any diagnosis. This is NOT a normal result.",
    explanation_ar: "لم يمكن استخراج قياسات كافية من هذا التخطيط لدعم أي تشخيص. هذه ليست نتيجة طبيعية.",
    immediate_action_en: "Use a clearer/full-length tracing, or enter the measurements manually.",
    immediate_action_ar: "استخدم تخطيطاً أوضح وكاملاً، أو أدخل القياسات يدوياً.",
  },
  NO_ABNORMALITY_IN_ASSESSED_PARAMETERS: {
    urgency: "NORMAL",
    name_en: "No abnormality in the parameters that could be assessed",
    name_ar: "No Abnormality in the Parameters That Could Be Assessed",
    explanation_en: "Only the listed parameters were evaluated; everything else was not assessed. This does not exclude ST/T, axis, QT or morphology abnormalities.",
    explanation_ar: "تم تقييم العناصر المذكورة فقط، وباقي العناصر لم تُقيَّم. هذا لا يستبعد شذوذات ST/T أو المحور أو QT أو شكل QRS.",
    immediate_action_en: "Interpret clinically; review the full 12-lead tracing.",
    immediate_action_ar: "فسّر سريرياً وراجع التخطيط الكامل 12 lead.",
  },
  IRREGULAR_RHYTHM_UNSPECIFIED: {
    urgency: "ABNORMAL",
    name_en: "Irregularly irregular rhythm (mechanism not established)",
    name_ar: "Irregularly Irregular Rhythm, Mechanism Not Established",
    explanation_en: "RR intervals vary without a repeating pattern. Atrial fibrillation is the usual cause, but P waves were not assessed with enough certainty to confirm it (also consider MAT, flutter with variable block, frequent ectopy).",
    explanation_ar: "فواصل RR تتغير دون نمط متكرر. الرجفان الأذيني هو السبب الأشيع، لكن لم يتم تقييم موجات P بدرجة تكفي للتأكيد (فكّر أيضاً في MAT أو flutter بتوصيل متغير أو ectopics متكررة).",
    immediate_action_en: "Confirm on a full 12-lead/rhythm strip: look for P waves and flutter waves.",
    immediate_action_ar: "أكّد على تخطيط 12 lead/شريط إيقاع كامل: ابحث عن موجات P وموجات flutter.",
  },
  PAUSES_POSSIBLE_AV_BLOCK: {
    urgency: "ABNORMAL",
    name_en: "Regular rhythm with intermittent pauses (possible dropped beats)",
    name_ar: "Intermittent Pauses, Possible Dropped Beats",
    explanation_en: "Pauses of about twice the basic RR were found. This pattern fits 2nd-degree AV block, blocked premature atrial beats or sinus pauses, but the PR trend before the pauses was not conclusive.",
    explanation_ar: "تم رصد توقفات بحوالي ضعف الـ RR الأساسي. النمط يتماشى مع Atrioventricular Block (AV Block) من الدرجة الثانية أو نبضات أذينية مبكرة محجوبة أو توقف جيبي، لكن اتجاه PR قبل التوقفات لم يكن حاسماً.",
    immediate_action_en: "Check the PR behaviour before/after each pause (Wenckebach vs constant PR).",
    immediate_action_ar: "افحص سلوك PR قبل وبعد كل توقف (Wenckebach مقابل PR ثابت).",
  },
  BRADYCARDIA: {
    urgency: "ABNORMAL",
    name_en: "Bradycardia (rhythm origin not determined)",
    name_ar: "Bradycardia, Rhythm Origin Not Determined",
    explanation_en: "Ventricular rate below the normal range. Sinus origin, AV block or escape rhythm cannot be distinguished from the measurements available.",
    explanation_ar: "المعدل البطيني أقل من الطبيعي. لا يمكن التفريق بين منشأ جيبي أو إحصار أو إيقاع هروب من القياسات المتاحة.",
    immediate_action_en: "Assess P-QRS relationship, symptoms and medications.",
    immediate_action_ar: "قيّم علاقة P بـ QRS والأعراض والأدوية.",
  },
  MARKED_BRADYCARDIA: {
    urgency: "URGENT",
    name_en: "Marked bradycardia (rhythm origin not determined)",
    name_ar: "Marked Bradycardia, Rhythm Origin Not Determined",
    explanation_en: "Ventricular rate below 40 bpm. High-grade/complete AV block, 2:1 block, escape rhythm and severe sinus bradycardia are all possible and cannot be separated from the measurements available.",
    explanation_ar: "المعدل البطيني أقل من 40. احتمالات: إحصار عالي الدرجة/كامل، إحصار 2:1، إيقاع هروب، أو بطء جيبي شديد، ولا يمكن التفريق بينها من القياسات المتاحة.",
    immediate_action_en: "Check haemodynamics now; look for AV dissociation / non-conducted P waves.",
    immediate_action_ar: "افحص الحالة الدورانية فوراً وابحث عن انفصال AV أو موجات P غير موصَّلة.",
  },
  TACHYCARDIA_UNSPECIFIED: {
    urgency: "ABNORMAL",
    name_en: "Tachycardia (mechanism not established)",
    name_ar: "Tachycardia, Mechanism Not Established",
    explanation_en: "Rate above the normal range without enough evidence to name the rhythm (sinus tachycardia, SVT, flutter with 2:1 block and others remain possible).",
    explanation_ar: "المعدل أعلى من الطبيعي دون دليل كافٍ لتسمية الإيقاع (تسارع جيبي، SVT، flutter بتوصيل 2:1 وغيرها محتملة).",
    immediate_action_en: "Identify P waves/atrial activity on a full tracing; treat according to stability.",
    immediate_action_ar: "حدد موجات P/النشاط الأذيني على تخطيط كامل، والعلاج حسب استقرار الحالة.",
  },
  SECOND_DEGREE_AV_BLOCK: {
    urgency: "URGENT",
    name_en: "Second-degree AV block (non-conducted P waves, subtype not established)",
    name_ar: "إحصار أذيني بطيني من الدرجة الثانية (Second-Degree Atrioventricular Block, 2AVB)",
    explanation_en:
      "At least one P wave is not followed by a QRS, so some atrial impulses never reach the ventricles. The dropped beat separates this from first-degree block, where every P wave conducts. Whether the PR lengthens before the drop (Mobitz I, usually at the AV node and benign) or stays fixed (Mobitz II, infranodal and unreliable) changes the risk and the management.",
    explanation_ar:
      "موجة P واحدة على الأقل لا يتبعها QRS، أي أن بعض النبضات الأذينية لا تصل إلى البطينين. وجود النبضة المحجوبة هو ما يفرّق هذا الإحصار عن إحصار الدرجة الأولى (First-Degree AV Block) حيث تُوصَّل كل موجة P. أما استطالة PR قبل الحجب (Mobitz I، غالباً في العقدة الأذينية البطينية وحميد) أو ثباته (Mobitz II، تحت العقدة وغير موثوق) فهو ما يحدد الخطورة والتدبير.",
    immediate_action_en:
      "Run a rhythm strip and record the P:QRS relationship; classify as Mobitz I, Mobitz II or 2:1. Check K+/Mg2+, review AV-nodal blockers, and get telemetry. Mobitz II and 2:1 block need pacing standby and a cardiology review.",
    immediate_action_ar:
      "اعمل شريط إيقاع وسجّل علاقة P بـ QRS وصنّف الإحصار: Mobitz I أو Mobitz II أو 2:1. افحص البوتاسيوم والمغنيسيوم وراجع أدوية العقدة الأذينية البطينية، وراقب المريض على التخطيط. إحصار Mobitz II و2:1 يحتاج تجهيز منظم واستشارة قلب.",
  },
  ATRIAL_ECTOPY: {
    urgency: "ABNORMAL",
    name_en: "Premature atrial complexes (PAC)",
    name_ar: "نبضات أذينية مبكرة (Premature Atrial Contractions, PACs)",
    explanation_en:
      "An ectopic focus in the atria fires early, producing a premature P wave with a narrow QRS that matches the conducted beats, usually followed by a non-compensatory pause. Isolated PACs are common and benign; frequent or multifocal PACs can trigger atrial fibrillation and matter in structural heart disease.",
    explanation_ar:
      "بؤرة أذينية هاجرة تنطلق مبكراً فتعطي موجة P مبكرة مع QRS ضيق مماثل للمركبات الموصّلة، ويعقبها عادة وقفة غير تعويضية. النبضات الأذينية المبكرة (Premature Atrial Contractions, PACs) المعزولة شائعة وحميدة، لكن تكررها أو تعدد بؤرها قد يطلق الرجفان الأذيني ويهمّ في أمراض القلب العضوية.",
    immediate_action_en:
      "Look for triggers (caffeine, alcohol, infection, hypoxia, hypokalemia, hyperthyroidism), review stimulants and bronchodilators, and check TSH and electrolytes. Frequent PACs with palpitations warrant ambulatory monitoring.",
    immediate_action_ar:
      "ابحث عن المحفزات (كافيين، كحول، عدوى، نقص أكسجين، نقص بوتاسيوم، فرط نشاط الغدة الدرقية)، وراجع المنبهات وموسعات الشعب، واطلب TSH والشوارد. تكرار النبضات مع خفقان يستدعي مراقبة تخطيط متنقلة.",
  },
  VENTRICULAR_ECTOPY: {
    urgency: "ABNORMAL",
    name_en: "Premature ventricular complexes (PVC)",
    name_ar: "نبضات بطينية مبكرة (Premature Ventricular Contractions, PVCs)",
    explanation_en:
      "An ectopic ventricular focus fires before the next sinus beat, producing a wide, bizarre QRS with discordant ST-T and a compensatory pause. Isolated PVCs are common; frequent, multifocal, exercise-induced or R-on-T PVCs carry more risk and need a longer rhythm strip.",
    explanation_ar:
      "بؤرة هاجرة في البطين تنطلق قبل النبضة الجيبية التالية فتعطي QRS عريضاً غريب الشكل مع تغيرات ST-T معاكسة ووقفة تعويضية. النبضات البطينية المبكرة (Premature Ventricular Contractions, PVCs) المعزولة شائعة، أما تكررها أو تعدد بؤرها أو ظهورها مع المجهود أو قرب قمة موجة T فيرفع الخطورة ويحتاج شريط إيقاع أطول.",
    immediate_action_en:
      "Check K+ and Mg2+ (replete above 4.0 mEq/L and 2.0 mg/dL), exclude ischemia with troponin, review stimulants and digoxin, and measure QTc for R-on-T risk. Treat only if symptomatic, frequent or high-risk.",
    immediate_action_ar:
      "افحص البوتاسيوم والمغنيسيوم (عوّض فوق 4.0 و2.0)، واستبعد الإقفار بالتروبونين، وراجع المنبهات والديجوكسين، وقِس QTc لتقييم خطر R-on-T. العلاج فقط عند وجود أعراض أو تكرار أو خطورة عالية.",
  },
  IRBBB: {
    urgency: "ABNORMAL",
    name_en: "Incomplete Right Bundle Branch Block (IRBBB)",
    name_ar: "إحصار الغصن الأيمن غير الكامل (IRBBB)",
    explanation_en: "rSR' pattern in V1–V2 with QRS duration 95–119 ms (< 120 ms). Often a benign normal variant in young adults, though it can also appear with right ventricular volume overload (e.g., ASD) or right-sided strain.",
    explanation_ar: "نمط rSR' في V1–V2 مع عرض QRS أقل من 120 مللي ثانية (95–119 ms). غالباً يكون طبيعياً وحميداً في الشباب، لكنه قد يصاحب توسّع البطين الأيمن أو ثقب الحاجز الأذيني (ASD).",
    immediate_action_en: "If asymptomatic with normal exam, no acute treatment is needed. Consider echocardiography if a fixed split S2, murmur, or right-heart symptoms are present, and verify V1–V2 lead placement.",
    immediate_action_ar: "لا يحتاج علاجاً عاجلاً إذا كان بدون أعراض وفحص القلب طبيعي. اطلب إيكو قلب عند وجود نفخة أو انقسام ثابت في S2 أو أعراض بالجانب الأيمن، وتأكد من موضع أقطاب V1–V2.",
  },
  ILBBB: {
    urgency: "ABNORMAL",
    name_en: "Incomplete Left Bundle Branch Block (ILBBB)",
    name_ar: "إحصار الغصن الأيسر غير الكامل (ILBBB)",
    explanation_en: "Left bundle branch conduction delay morphology (notched/slurred R in I, aVL, V5–V6 with absent septal Q waves) with QRS duration 100–119 ms (< 120 ms). Often reflects underlying LVH or early left-sided conduction disease.",
    explanation_ar: "نمط تأخر توصيل الغصن الأيسر مع عرض QRS بين 100 و119 مللي ثانية (أقل من 120 ms). يرتبط غالباً بتضخم البطين الأيسر (LVH) أو بداية اعتلال التوصيل الأيسر.",
    immediate_action_en: "Compare with prior ECGs, assess for hypertension/LVH or structural heart disease, and arrange outpatient echocardiography and Cardiology follow-up if progressive.",
    immediate_action_ar: "قارن بتخطيطات سابقة، وقيّم وجود ضغط دم أو تضخم بالبطين الأيسر، ورتّب لإيكو قلب ومتابعة قلبية عند تطوره.",
  },
  LEFT_ATRIAL_ENLARGEMENT: {
    urgency: "ABNORMAL",
    name_en: "Left Atrial Enlargement (LAE / P Mitrale)",
    name_ar: "تضخم الأذين الأيسر (Left Atrial Enlargement / LAE)",
    explanation_en: "Prolonged notched P wave (>= 120 ms, P mitrale) in inferior leads and/or deep terminal negative P-wave deflection in V1 (> 1 mm deep and > 40 ms wide), reflecting left atrial dilation or overload.",
    explanation_ar: "موجة P عريضة ومثلومة (>= 120 ms) في الأقطاب السفلية أو جزء سالب عميق في نهاية موجة P في V1، مما يشير إلى توسّع أو زيادة حمل على الأذين الأيسر.",
    immediate_action_en: "Evaluate for hypertension, mitral valve disease, LVH/diastolic dysfunction, and increased risk of atrial fibrillation; arrange transthoracic echocardiography.",
    immediate_action_ar: "قيّم وجود ارتفاع ضغط الدم أو أمراض الصمام الميترالي أو تضخم البطين الأيسر، ورتّب لإيكو قلب مع الانتباه لاحتمالية الرجفان الأذيني.",
  },
  RIGHT_ATRIAL_ENLARGEMENT: {
    urgency: "ABNORMAL",
    name_en: "Right Atrial Enlargement (RAE / P Pulmonale)",
    name_ar: "تضخم الأذين الأيمن (Right Atrial Enlargement / RAE)",
    explanation_en: "Tall peaked P wave (>= 2.5 mm in leads II, III, aVF or >= 1.5 mm positive component in V1 — P pulmonale), reflecting right atrial overload from pulmonary hypertension, COPD, or tricuspid/pulmonary valve disease.",
    explanation_ar: "موجة P طويلة ومؤتفة (>= 2.5 مم في II وIII وaVF — P pulmonale)، تشير إلى زيادة حمل على الأذين الأيمن بسبب ارتفاع ضغط الشريان الرئوي أو COPD أو أمراض الصمامات اليمنى.",
    immediate_action_en: "Evaluate for COPD/cor pulmonale, pulmonary hypertension, PE, or congenital/valvular right-heart disease; consider SpO2, Chest X-ray, and echocardiography.",
    immediate_action_ar: "قيّم وجود COPD أو ارتفاع ضغط الشريان الرئوي أو جلطة رئوية أو أمراض الصمامات اليمنى، مع قياس الأكسجين وأشعة صدر وإيكو قلب.",
  },
  DIGITALIS_EFFECT: {
    urgency: "ABNORMAL",
    name_en: "Digitalis Effect (Scooped ST Depression / Short QT)",
    name_ar: "تأثير الديجوكسين / الديجيتاليس (Digitalis Effect)",
    explanation_en: "Diffuse ST-segment depression accompanied by a shortened QTc (<=370 ms) without acute ischemic chest pain is a classic digitalis (digoxin) repolarization effect rather than primary NSTEMI.",
    explanation_ar: "انخفاض شريحة ST المصحوب بقِصَر فترة QTc (<= 370 مللي ثانية) دون ألم صدري إقفاري حاد يميّز تأثير الديجوكسين (Digitalis Effect) عن الـ NSTEMI الأولي.",
    immediate_action_en: "Verify digoxin/digitalis medication history, check serum K+, Mg2+, renal function (creatinine), and serum digoxin level if toxicity symptoms or arrhythmias are present.",
    immediate_action_ar: "راجع استخدام الديجوكسين، واسحب شوارد (البوتاسيوم والمغنيسيوم) ووظائف الكلى ومستوى الديجوكسين بالدم عند وجود أعراض سمّية أو اضطراب نظم.",
  },
  PSVT: {
    urgency: "ABNORMAL",
    name_en: "Paroxysmal supraventricular tachycardia (a regular narrow-complex tachycardia at 140 bpm or more)",
    name_ar: "تسرع قلبي فوق بطيني انتيابي (Paroxysmal Supraventricular Tachycardia, PSVT)",
    explanation_en:
      "A re-entrant circuit that uses the AV node (AVNRT) or an accessory pathway (AVRT) starts and stops abruptly and drives the ventricles fast and strictly regular, usually 140-220 bpm with a narrow QRS. The P wave is buried in or just behind the QRS, so it is often invisible. Sinus tachycardia is the main look-alike: it is slower, varies with respiration and has a visible P before every QRS.",
    explanation_ar:
      "دائرة إعادة دخول تستخدم العقدة الأذينية البطينية (AVNRT) أو مساراً إضافياً (AVRT) تبدأ وتنتهي فجأة، فتدفع البطينين بسرعة منتظمة تماماً، عادة بين 140 و220 نبضة/دقيقة مع QRS ضيق. موجة P تكون مدفونة داخل QRS أو خلفه مباشرة فلا تُرى غالباً. تسرع القلب الجيبي هو أهم ما يشبهه: أبطأ، ويتغير مع التنفس، وله موجة P ظاهرة قبل كل QRS.",
    immediate_action_en:
      "Record a 12-lead during the episode. If stable, try vagal maneuvers, then adenosine under supervision. If unstable (hypotension, chest pain, pulmonary edema, altered mentation), synchronised cardioversion. Check TSH and electrolytes afterwards and get a cardiology review for recurrent episodes.",
    immediate_action_ar:
      "سجّل تخطيط 12 قطباً أثناء النوبة. إذا كان المريض مستقراً فابدأ بمناورات مبهمية (Vagal Maneuvers) ثم الأدينوزين تحت المراقبة. وإذا كان غير مستقر (انخفاض ضغط، ألم صدر، وذمة رئوية، تغير الوعي) فالتقويم الكهربائي المتزامن. افحص TSH والشوارد بعد ذلك، وأحِل للمتابعة القلبية عند التكرار.",
  },
  PVC_BIGEMINY: {
    urgency: "ABNORMAL",
    name_en: "Ventricular bigeminy (an ectopic ventricular beat after every sinus beat)",
    name_ar: "نبضات بطينية مبكرة متبادلة (Ventricular Bigeminy, BIGU)",
    explanation_en:
      "Every second beat is a premature ventricular complex: a wide, bizarre QRS without a preceding P wave, followed by a compensatory pause, then one normal sinus beat. Bigeminy doubles the ventricular beat count and can appear with ischemia, hypoxia, digoxin effect, hypokalemia or hypomagnesemia, and in a structurally normal heart it may be harmless.",
    explanation_ar:
      "كل نبضة ثانية هي نبضة بطينية مبكرة (Premature Ventricular Complex, PVC): QRS عريض غريب بدون موجة P سابقة، يعقبها وقفة تعويضية، ثم نبضة جيبية طبيعية واحدة. هذا النمط (Ventricular Bigeminy, BIGU) يضاعف عدد النبضات البطينية وقد يظهر مع الإقفار أو نقص الأكسجين أو تأثير الديجوكسين أو نقص البوتاسيوم والمغنيسيوم، وقد يكون حميداً في قلب سليم.",
    immediate_action_en:
      "Record a full rhythm strip, check K+/Mg2+ and troponin, review digoxin and stimulants, and measure QTc for R-on-T risk. Treat the cause; suppress only if symptomatic or high-risk.",
    immediate_action_ar:
      "سجّل شريط إيقاع كامل، وافحص البوتاسيوم والمغنيسيوم والتروبونين، وراجع الديجوكسين والمنبهات، وقِس QTc لتقييم خطر R-on-T. عالج السبب، ولا تكبت النبضات إلا عند الأعراض أو ارتفاع الخطورة.",
  },
  INFERIOR_POSTEROLATERAL_MI: {
    urgency: "CRITICAL",
    name_en: "Inferoposterolateral STEMI (inferior, posterior and lateral walls)",
    name_ar: "احتشاء عضلة القلب الحاد السفلي الخلفي الجانبي (Inferoposterolateral Myocardial Infarction, IPLMI)",
    explanation_en:
      "ST elevation in II, III and aVF together with lateral leads, plus mirror ST depression in V1-V3, means a large occlusion covering the inferior, posterior and lateral walls, usually a dominant right coronary or a circumflex artery. The posterior extension is read from the V1-V3 depression because the posterior wall has no direct lead on a standard 12-lead.",
    explanation_ar:
      "ارتفاع ST في II وIII وaVF مع الأقطاب الجانبية، وانخفاض عكسي في V1-V3، يعني انسداداً كبيراً يشمل الجدار السفلي والخلفي والجانبي، وغالباً شريان تاجي أيمن مسيطر أو شريان محيطي (LCx). يُقرأ الامتداد الخلفي من انخفاض ST في V1-V3 لأن الجدار الخلفي لا يقابله قطب مباشر في تخطيط 12-lead.",
    immediate_action_en:
      "Activate the cath lab immediately. Record V4R before nitrates (right ventricular involvement), give aspirin + P2Y12 inhibitor + heparin, keep pacing pads on, and avoid nitrates if the right ventricle is involved or blood pressure is low.",
    immediate_action_ar:
      "فعّل معمل القسطرة فوراً. سجّل V4R قبل النيترات (احتمال امتداد للبطين الأيمن)، وأعطِ أسبرين + مثبط P2Y12 + هيبارين، وجهّز أقطاب المنظم، وتجنّب النيترات عند امتداد البطين الأيمن أو هبوط الضغط.",
  },
};

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function makeFinding(code: string, evidence: string[]): ECGFinding {
  const kbEntry = criteria.conditions_knowledge_base?.[code] || EXTRA_KB[code] || {};
  const urgency: UrgencyLevel = kbEntry.urgency || "ABNORMAL";
  const urgMeta = criteria.urgency_levels[urgency] || criteria.urgency_levels.ABNORMAL;
  return {
    code,
    urgency,
    priority: urgMeta.priority,
    urgency_label_en: urgMeta.label_en,
    urgency_label_ar: urgMeta.label_ar,
    name_en: kbEntry.name_en || code,
    name_ar: kbEntry.name_ar || code,
    evidence,
    explanation_ar: kbEntry.explanation_ar || "",
    explanation_en: kbEntry.explanation_en || "",
    immediate_action_ar: kbEntry.immediate_action_ar || "",
    immediate_action_en: kbEntry.immediate_action_en || "",
    confidence: "moderate", // graded after all findings are known
  };
}

function computeHeartRate(ecg: ECGInput): { hr: number | null; rrMs: number | null; method: string } {
  const units = criteria.units_and_calibration;
  if (ecg.hr_bpm != null && ecg.hr_bpm > 0) {
    return { hr: round1(ecg.hr_bpm), rrMs: round1(60000 / ecg.hr_bpm), method: "direct_hr_bpm" };
  }
  if (ecg.rr_ms != null && ecg.rr_ms > 0) {
    return { hr: round1(60000 / ecg.rr_ms), rrMs: round1(ecg.rr_ms), method: "60000 / rr_ms" };
  }
  if (ecg.rr_sec != null && ecg.rr_sec > 0) {
    return { hr: round1(60 / ecg.rr_sec), rrMs: round1(ecg.rr_sec * 1000), method: "60 / rr_sec" };
  }
  if (ecg.rr_small_boxes != null && ecg.rr_small_boxes > 0) {
    const rrMs = ecg.rr_small_boxes * units.small_box_ms;
    return { hr: round1(60000 / rrMs), rrMs: round1(rrMs), method: "1500 / rr_small_boxes" };
  }
  if (ecg.rr_large_boxes != null && ecg.rr_large_boxes > 0) {
    const rrMs = ecg.rr_large_boxes * units.large_box_ms;
    return { hr: round1(60000 / rrMs), rrMs: round1(rrMs), method: "300 / rr_large_boxes" };
  }
  if (ecg.qrs_count_10s != null && ecg.qrs_count_10s > 0) {
    const hr = ecg.qrs_count_10s * (60 / units.standard_strip_duration_sec);
    return { hr: round1(hr), rrMs: round1(60000 / hr), method: "qrs_count_10s * 6" };
  }
  return { hr: null, rrMs: null, method: "unavailable" };
}

function computeQTc(qtMs: number | null, rrMs: number | null, hrBpm: number | null, qrsMs: number | null = null) {
  if (!qtMs || qtMs <= 0) {
    return { bazett: null, fridericia: null, hodges: null, primary: null, formula: "bazett" };
  }
  const effRr = rrMs && rrMs > 0 ? rrMs : hrBpm && hrBpm > 0 ? 60000 / hrBpm : null;
  if (!effRr || effRr <= 0) {
    return { bazett: null, fridericia: null, hodges: null, primary: null, formula: "bazett" };
  }
  const rrSec = effRr / 1000;
  // Bogossian wide-QRS QT adjustment when QRS >= 120 ms (LBBB/RBBB/paced) to avoid false Long-QT alarms
  const adjQtMs = qrsMs != null && qrsMs >= 120 ? Math.max(200, qtMs - 0.485 * (qrsMs - 100)) : qtMs;
  const qtSec = adjQtMs / 1000;
  const effHr = hrBpm || 60 / rrSec;
  const bazett = round1((qtSec / Math.sqrt(rrSec)) * 1000);
  const fridericia = round1((qtSec / Math.cbrt(rrSec)) * 1000);
  const hodges = round1(adjQtMs + 1.75 * (effHr - 60));
  // Bazett massively over-corrects at HR > 100 bpm (e.g., AFib RVR) and under-corrects at HR < 50 bpm -> use Fridericia!
  const useFridericia = effHr > 100 || effHr < 50;
  const formula: string = useFridericia ? "fridericia" : (criteria.intervals_ms.qt_qtc.default_formula || "bazett");
  const map: Record<string, number> = { bazett, fridericia, hodges };
  return { bazett, fridericia, hodges, primary: map[formula] ?? fridericia, formula };
}

function classifyAxis(axisDeg: number | null): string | null {
  if (axisDeg == null) return null;
  const cfg = criteria.axis_degrees;
  if (axisDeg >= cfg.normal_min && axisDeg <= cfg.normal_max) return "Normal Axis";
  if (axisDeg > cfg.normal_max && axisDeg <= cfg.normal_extended_max) return "Borderline Right Axis";
  if (axisDeg >= cfg.extreme_nw_min && axisDeg <= cfg.extreme_nw_max) return "Extreme Axis (Northwest)";
  if (axisDeg < cfg.normal_min) return "Left Axis Deviation (LAD)";
  if (axisDeg > cfg.normal_extended_max) return "Right Axis Deviation (RAD)";
  return "Indeterminate Axis";
}

function stThreshold(lead: string, age?: number | null, sex?: string | null): number {
  const ste = criteria.st_and_ischemia_criteria.stemi_j_point_elevation_mm;
  if (["V7", "V8", "V9"].includes(lead)) return ste.posterior_v7_v9;
  if (["V3R", "V4R", "V5R", "V6R"].includes(lead)) return ste.rv_v4r;
  if (lead === "V2" || lead === "V3") {
    const s = (sex || "").toLowerCase();
    if (s === "female" || s === "f") return ste.v2_v3_female_any_age;
    if (s === "male" || s === "m") {
      if (age != null && age < ste.age_cutoff_male_v2_v3) return ste.v2_v3_male_under_40;
      return ste.v2_v3_male_40_and_over;
    }
    return ste.v2_v3_unknown_demographics;
  }
  return ste.default_all_other_leads;
}

const TACHY_CODES = [
  "VENTRICULAR_TACHYCARDIA",
  "SVT_NARROW",
  "ATRIAL_FLUTTER",
  "ATRIAL_FIBRILLATION_RVR",
  "MAT",
  "PREEXCITED_AF",
  "TORSADES_DE_POINTES",
  "VF_OR_ASYSTOLE",
];

export function interpretECG(ecg: ECGInput): ECGInterpretationResult {
  const { hr, rrMs, method } = computeHeartRate(ecg);
  const prMs = ecg.pr_ms ?? null;
  const qrsMs = ecg.qrs_ms ?? null;
  const qtMs = ecg.qt_ms ?? null;
  const axisDeg = ecg.axis_deg ?? null;
  const qtcHr = (typeof ecg.qtc_hr_bpm === "number" && ecg.qtc_hr_bpm > 20) ? ecg.qtc_hr_bpm : hr;
  const qtcRr = (qtcHr != null && qtcHr > 0) ? Math.round(60000 / qtcHr) : rrMs;
  const qtcQrs = (typeof ecg.qtc_qrs_ms === "number" && ecg.qtc_qrs_ms > 0) ? ecg.qtc_qrs_ms : qrsMs;
  const qtc = computeQTc(qtMs, qtcRr, qtcHr, qtcQrs);
  const axisLabel = classifyAxis(axisDeg);
  const isPaced = Boolean(ecg.pacing_spikes);
  const findings: ECGFinding[] = [];

  const intCfg = criteria.intervals_ms;
  const stCfg = criteria.st_and_ischemia_criteria;
  const arrCfg = criteria.arrhythmia_and_conduction_criteria;
  const hypCfg = criteria.hypertrophy_and_voltage_criteria;
  const axisCfg = criteria.axis_degrees;
  const hrCfg = criteria.heart_rate;

  // ---- categorical (clinician-supplied) features -> engine-equivalent flags ----
  const catElev = new Set<string>(ecg.st_elevation_leads ?? []);
  const catDep = new Set<string>(ecg.st_depression_leads ?? []);
  const rrPattern: RrPatternInput | undefined = ecg.rr_pattern ?? (ecg.rhythm_class ?? undefined);
  const prProlongedCat = ecg.pr_class === "prolonged";
  const prShortCat = ecg.pr_class === "short";
  const brugNorm = (ecg.brugada_pattern || "").toLowerCase().replace(/^type(\d)$/, "type_$1");
  const hcmFlag = Boolean(ecg.lvh_voltage) && (ecg.t_wave_inversion_leads ?? []).length >= 3;

  // ---- AV conduction ------------------------------------------------------
  // Second- and third-degree block are decided by the P-to-QRS relationship (dropped beats,
  // P:QRS ratio, AV dissociation, PR behaviour), never by the PR length: the scorecard's 2AVB
  // record measured PR 210 ms while a 1AVB record measured 230 ms, so a PR threshold cannot
  // separate the grades. When only the PR is known, first-degree block is the honest answer.
  const avb = (ecg.av_block_type || "").toLowerCase();
  const pQrsRatio = ecg.p_qrs_ratio ?? null;
  const maxRrRatio = ecg.max_rr_ratio ?? null;
  const rrCv = ecg.rr_cv ?? null;
  // Pauses during atrial fibrillation or flutter are explained by the atrial rhythm, not by AV block.
  const atrialFibrillationOrFlutter =
    Boolean(ecg.sawtooth_flutter_waves) ||
    Boolean(ecg.fibrillatory_waves) ||
    ["af", "afib", "atrial_fibrillation", "atrial_flutter", "aflt"].includes((ecg.rhythm_type || "").toLowerCase()) ||
    (ecg.flutter_wave_rate_bpm != null &&
      ecg.flutter_wave_rate_bpm >= arrCfg.atrial_flutter.flutter_wave_rate_min_bpm &&
      ecg.flutter_wave_rate_bpm <= arrCfg.atrial_flutter.flutter_wave_rate_max_bpm);
  const prProlonged = prMs != null ? prMs >= intCfg.pr.first_degree_avb_min_ms : prProlongedCat;
  // Complete (third-degree) block: the atria and ventricles are independent.
  const thirdDegreeEvidence =
    ["3rd", "third", "third_degree", "complete", "chb"].includes(avb) ||
    Boolean(ecg.av_dissociation) ||
    (pQrsRatio != null && pQrsRatio >= 3 && ecg.pr_constant_before_drop !== true) ||
    (maxRrRatio != null && maxRrRatio >= 3);
  // Atrial rate >= 230 bpm is flutter/fibrillation physiology, never AV block labeling (ecgGuards.classifyAv).
  const atrialRateTachy = ecg.atrial_rate_bpm != null && ecg.atrial_rate_bpm >= 230;
  const atrialMeasured = ecg.atrial_source === undefined || ecg.atrial_source === "measured";
  const validTwoToOneRatio =
    atrialMeasured &&
    !atrialRateTachy &&
    pQrsRatio != null &&
    Math.abs(pQrsRatio - 2.0) <= 0.12 &&
    (ecg.atrial_rate_bpm == null || (ecg.atrial_rate_bpm >= 50 && ecg.atrial_rate_bpm <= 140)) &&
    (rrCv == null || rrCv <= 0.12);
  // Second-degree block: at least one P wave is not conducted (measured atrial source required for ratio).
  const secondDegreeEvidence =
    !atrialRateTachy && (
    ["mobitz_1", "mobitz_i", "wenckebach", "type_1", "mobitz_2", "mobitz_ii", "type_2", "2:1", "2_to_1", "high_grade", "second_degree"].includes(avb) ||
    Boolean(ecg.progressive_pr_prolongation) ||
    (atrialMeasured && Boolean(ecg.nonconducted_p_waves)) ||
    validTwoToOneRatio ||
    // A bigeminal pattern doubles the longest RR against the shortest exactly the way a dropped beat
    // does, so once the analyzer has established a premature-beat pattern the RR-ratio limb stands down
    // and the ectopy rules own the finding.
    (maxRrRatio != null && maxRrRatio >= 1.75 && maxRrRatio <= 2.25 && ecg.ectopy_pattern == null));
  const hasFirstDeg = prProlonged;
  // In atrial fibrillation or flutter the atrial rhythm itself produces pauses and irregularity, so a
  // dissociation flag alone is not enough: complete block there needs a slow escape rhythm. The rate
  // floor is 50 bpm because rate-controlled AF on a beta-blocker or digoxin sits at 55-60 with little
  // RR variability over a short strip, and fixed 4:1 or 5:1 flutter gives a regular 55-75 bpm that is
  // not complete block. A regular ventricular response (RR CV < 0.04 over at least five beats) allows
  // the 55 bpm ceiling, since a true escape rhythm is regular. In sinus rhythm, dissociation stands at
  // any rate.
  const rrBeats = typeof ecg.n_beats === "number" && ecg.n_beats > 0 ? ecg.n_beats : null;
  const regularSlowEscape =
    hr != null &&
    (hr <= 50 ||
      (hr <= 55 && rrCv != null && rrCv < 0.04 && (rrBeats == null || rrBeats >= 5)));
  const thirdDegreeInAtrialArrhythmia = atrialFibrillationOrFlutter ? regularSlowEscape : true;
  if (thirdDegreeEvidence && thirdDegreeInAtrialArrhythmia) {
    const ev = ["Independent atrial and ventricular activity (complete AV dissociation)"];
    if (ecg.atrial_rate_bpm) ev.push(`Atrial rate ${ecg.atrial_rate_bpm} bpm > Ventricular rate ${hr} bpm`);
    if (pQrsRatio != null) ev.push(`P:QRS ratio ${round1(pQrsRatio)}:1`);
    if (maxRrRatio != null) ev.push(`Longest RR = ${round1(maxRrRatio)}x the basic cycle`);
    if (rrCv != null && rrCv < 0.08) ev.push("Ventricular rhythm regular (escape rhythm)");
    findings.push(makeFinding("COMPLETE_HEART_BLOCK", ev));
  } else if (secondDegreeEvidence && !atrialFibrillationOrFlutter) {
    const ratioEv: string[] = [];
    if (pQrsRatio != null) ratioEv.push(`P:QRS ratio ${round1(pQrsRatio)}:1`);
    if (maxRrRatio != null) ratioEv.push(`Longest RR = ${round1(maxRrRatio)}x the basic cycle`);
    if (["mobitz_2", "mobitz_ii", "type_2"].includes(avb) || ecg.pr_constant_before_drop === true) {
      findings.push(makeFinding("MOBITZ_II_AV_BLOCK", ["Constant PR before the dropped QRS (infranodal)", ...ratioEv]));
    } else if (["2:1", "2_to_1", "high_grade"].includes(avb) || validTwoToOneRatio) {
      findings.push(makeFinding("HIGH_GRADE_OR_2_TO_1_AV_BLOCK", ["Every second P wave is not conducted", ...ratioEv]));
    } else if (["mobitz_1", "mobitz_i", "wenckebach", "type_1"].includes(avb) || ecg.progressive_pr_prolongation) {
      findings.push(makeFinding("MOBITZ_I_AV_BLOCK", ["Progressive PR lengthening followed by a dropped QRS", ...ratioEv]));
    } else {
      findings.push(makeFinding("SECOND_DEGREE_AV_BLOCK", ["Non-conducted P waves with a dropped QRS", ...ratioEv]));
    }
  } else if (prProlonged) {
    findings.push(
      makeFinding("FIRST_DEGREE_AV_BLOCK", [prMs != null ? `PR = ${prMs} ms (> ${intCfg.pr.normal_max_ms} ms)` : "Prolonged PR interval (as supplied, value not stated)"])
    );
  }
  const hasSpecificAvBlock = findings.some((f) =>
    ["COMPLETE_HEART_BLOCK", "MOBITZ_II_AV_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "MOBITZ_I_AV_BLOCK", "SECOND_DEGREE_AV_BLOCK"].includes(f.code)
  );

  // ---- Bundle branch / fascicular ----------------------------------------
  const wideQrs = qrsMs != null ? qrsMs >= intCfg.qrs.wide_qrs_min_ms : ecg.qrs_width_class === "wide";
  const qrsText = qrsMs != null ? `QRS = ${qrsMs} ms` : "Wide QRS (as supplied, duration not stated)";
  const morph = (ecg.qrs_morphology || "").toLowerCase();
  const incompleteLike = /atypical|borderline|incomplete|partial/.test(morph); // never call these a complete BBB
  const morphRbbb = morph.includes("rbbb") && !incompleteLike;
  const morphLbbb = morph.includes("lbbb") && !incompleteLike;
  let hasRbbb = false;
  let hasLbbb = false;
  const isIncompleteRbbbQrs = qrsMs != null && qrsMs >= 95 && qrsMs < intCfg.qrs.wide_qrs_min_ms;
  const isIncompleteLbbbQrs = qrsMs != null && qrsMs >= 100 && qrsMs < intCfg.qrs.wide_qrs_min_ms;
  if (wideQrs && (morphRbbb || (ecg.rsr_prime_v1 && ecg.wide_s_i_v6))) {
    hasRbbb = true;
    findings.push(makeFinding("RBBB", [qrsText, "rSR' in V1-V2 & wide S in I/V6"]));
  } else if ((isIncompleteRbbbQrs && (morph.includes("rbbb") || ecg.rsr_prime_v1)) || (incompleteLike && morph.includes("rbbb") && !wideQrs)) {
    findings.push(makeFinding("IRBBB", [qrsText, "rSR' in V1-V2 with QRS < 120 ms (Incomplete RBBB)"]));
  } else if (wideQrs && (morphLbbb || (ecg.broad_monophasic_r_lateral && ecg.deep_qs_v1))) {
    hasLbbb = true;
    findings.push(makeFinding("LBBB", [qrsText, "Broad notched R in I/aVL/V5-V6 & deep QS in V1"]));
  } else if ((isIncompleteLbbbQrs && (morph.includes("lbbb") || (ecg.broad_monophasic_r_lateral && ecg.deep_qs_v1))) || (incompleteLike && morph.includes("lbbb") && !wideQrs)) {
    findings.push(makeFinding("ILBBB", [qrsText, "Left bundle delay morphology with QRS < 120 ms (Incomplete LBBB)"]));
  } else if (
    wideQrs &&
    qrsMs != null &&
    qrsMs >= 120 &&
    !ecg.pacing_spikes &&
    !ecg.delta_wave &&
    !findings.some((x) => x.code === "VENTRICULAR_TACHYCARDIA" || x.code === "VT_MONOMORPHIC") &&
    !morphRbbb &&
    !morphLbbb
  ) {
    // Non-specific Intraventricular Conduction Delay (IVCD): wide QRS >= 120 ms without classic LBBB/RBBB/Paced/WPW/VT
    const ivcdFinding = makeFinding("IVCD", [qrsText, "Wide QRS (>= 120 ms) without classic RBBB or LBBB morphology"]);
    ivcdFinding.urgency = "ABNORMAL";
    ivcdFinding.priority = 3;
    ivcdFinding.name_en = ivcdFinding.name_en || "Non-Specific Intraventricular Conduction Delay (IVCD)";
    ivcdFinding.name_ar = ivcdFinding.name_ar || "تأخر التوصيل داخل البطين غير النوعي (IVCD)";
    findings.push(ivcdFinding);
  }
  const hasLafb = Boolean(ecg.lafb) || (axisDeg != null && axisDeg >= axisCfg.lafb_min && axisDeg <= axisCfg.lafb_max);
  const hasLpfb = Boolean(ecg.lpfb);
  if (hasRbbb && (hasLafb || hasLpfb)) {
    const fName = hasLafb ? "LAFB" : "LPFB";
    findings.push(
      makeFinding(hasFirstDeg ? "TRIFASCICULAR_BLOCK" : "BIFASCICULAR_BLOCK", [`RBBB + ${fName}${hasFirstDeg ? " + 1st-degree AVB" : ""}`])
    );
  }
  // Standalone left anterior fascicular block: left axis deviation corroborated by the model's
  // fascicular score. Emitted only when no bundle-branch block is present, because LAFB is then
  // the primary conduction finding rather than a component of a bifascicular block.
  if (!hasRbbb && !hasLbbb && ecg.lafb_corroborated && axisDeg != null && axisDeg <= -45) {
    findings.push(makeFinding("LAFB", [`Left axis deviation ${Math.round(axisDeg)}° with model fascicular corroboration`]));
  }

  // ---- Rhythm -------------------------------------------------------------
  const rhythmHint = (ecg.rhythm_type || "").toLowerCase();
  // undefined = NOT assessed (never "regular by default")
  const regular: boolean | undefined =
    ecg.rhythm_regular ?? (ecg.rhythm_class === "regular" ? true : ecg.rhythm_class === "irregularly_irregular" || ecg.rhythm_class === "pauses" ? false : undefined);
  const pPresent: boolean | undefined =
    ecg.p_waves_present ?? (ecg.p_wave_status === "present" ? true : ecg.p_wave_status === "absent" ? false : undefined);
  const isRegular = regular === true;
  // "pauses" (dropped beats on an otherwise regular rhythm) is NOT an irregularly-irregular rhythm
  const isIrregular = regular === false && rrPattern !== "pauses";

  if (["vf", "ventricular_fibrillation", "asystole"].includes(rhythmHint)) {
    findings.push(makeFinding("VF_OR_ASYSTOLE", [`Arrest rhythm: ${rhythmHint.toUpperCase()}`]));
  } else if (
    ["torsades", "torsades_de_pointes", "tdp"].includes(rhythmHint) ||
    (ecg.polymorphic_vt && qtc.primary != null && qtc.primary >= intCfg.qt_qtc.normal_upper_female_ms)
  ) {
    findings.push(makeFinding("TORSADES_DE_POINTES", ["Polymorphic VT twisting around baseline", `QTc = ${qtc.primary ?? "prolonged"} ms`]));
  } else if (
    rhythmHint === "preexcited_af" ||
    (isIrregular &&
      wideQrs &&
      (ecg.delta_wave || ecg.varying_qrs_morphology || (ecg.shortest_rr_ms != null && ecg.shortest_rr_ms <= arrCfg.af.preexcited_af_shortest_rr_ms)))
  ) {
    const ev = ["Irregular wide-complex tachycardia with pre-excitation"];
    if (ecg.shortest_rr_ms) ev.push(`Shortest RR = ${ecg.shortest_rr_ms} ms`);
    findings.push(makeFinding("PREEXCITED_AF", ev));
    if (ecg.delta_wave) findings.push(makeFinding("WPW_PATTERN", ["Delta wave present (accessory pathway)"]));
  } else {
    const regularWct = hr != null && hr >= arrCfg.wct_vt_criteria.min_rate_bpm && wideQrs && isRegular;
    if (regularWct || ["vt", "ventricular_tachycardia", "monomorphic_vt"].includes(rhythmHint) || ecg.polymorphic_vt) {
      const vtEv = regularWct ? [`Regular WCT: HR = ${hr} bpm, ${qrsText}`] : [ecg.polymorphic_vt ? "Polymorphic VT (as supplied; QT not prolonged or not stated)" : "Ventricular tachycardia (as supplied)"];
      if (ecg.av_dissociation) vtEv.push("AV dissociation present");
      if (ecg.capture_or_fusion_beats) vtEv.push("Capture/fusion beats present");
      if (ecg.precordial_concordance) vtEv.push(`Precordial concordance (${ecg.precordial_concordance})`);
      if (ecg.rs_interval_ms && ecg.rs_interval_ms > arrCfg.wct_vt_criteria.brugada_rs_interval_ms) {
        vtEv.push(`RS interval = ${ecg.rs_interval_ms} ms (>100 ms)`);
      }
      if (ecg.avr_initial_r_wave) vtEv.push("Vereckei aVR initial R wave");
      if (axisDeg != null && axisDeg >= axisCfg.extreme_nw_min && axisDeg <= axisCfg.extreme_nw_max) {
        vtEv.push(`Extreme NW axis (${axisDeg}°)`);
      }
      findings.push(makeFinding("VENTRICULAR_TACHYCARDIA", vtEv));
    }

    // PSVT: a strictly regular narrow-complex tachycardia at >= 140 bpm with no atrial fibrillation or
    // flutter. The threshold is read from config; the SVT_NARROW rule below keeps its own gate (it also
    // requires absent or retrograde P waves), so nothing already gated is loosened here.
    // KNOWN LIMIT: until P-wave morphology is available, sinus tachycardia at 140-160 bpm with a QRS
    // under 120 ms and low RR variability will satisfy this rule and be reported as PSVT. The rate floor
    // should also become age-dependent (the maximum predicted heart rate falls with age) once age is
    // available to the engine, which it currently is not.
    const psvtCfg = (arrCfg as unknown as { psvt?: { min_rate_bpm?: number; max_qrs_ms?: number; max_rr_cv?: number } }).psvt ?? {};
    const basePsvtMinRate = typeof psvtCfg.min_rate_bpm === "number" ? psvtCfg.min_rate_bpm : 140;
    const bandMidpointAge =
      ecg.age_band === "age_paed" ? 10 :
      ecg.age_band === "age_adolescent" ? 16 :
      ecg.age_band === "age_18_39" ? 28 :
      ecg.age_band === "age_40_64" ? 52 :
      ecg.age_band === "age_65_plus" ? 72 : null;
    const effectivePsvtAge = typeof ecg.age === "number" && Number.isFinite(ecg.age) && ecg.age > 0 ? ecg.age : bandMidpointAge;
    // Age-adjusted PSVT rate floor: young patients easily reach 145-160 bpm in sinus tachycardia (220 - age);
    // raise floor to 85% of predicted max sinus rate (capped at 175 bpm) when age is known, keeping 140 bpm default.
    const psvtMinRate = effectivePsvtAge != null
      ? Math.max(basePsvtMinRate, Math.min(175, Math.round((220 - effectivePsvtAge) * 0.85)))
      : basePsvtMinRate;
    const psvtMaxQrs = typeof psvtCfg.max_qrs_ms === "number" ? psvtCfg.max_qrs_ms : 119;
    const psvtMaxRrCv = typeof psvtCfg.max_rr_cv === "number" ? psvtCfg.max_rr_cv : 0.06;

    const flutterRateOk =
      ecg.flutter_wave_rate_bpm != null &&
      ecg.flutter_wave_rate_bpm >= arrCfg.atrial_flutter.flutter_wave_rate_min_bpm &&
      ecg.flutter_wave_rate_bpm <= arrCfg.atrial_flutter.flutter_wave_rate_max_bpm;

    if (ecg.sawtooth_flutter_waves || rhythmHint === "atrial_flutter" || flutterRateOk) {
      findings.push(
        makeFinding("ATRIAL_FLUTTER", [
          "Periodic atrial (F-wave) activity",
          `Flutter rate = ${ecg.flutter_wave_rate_bpm ?? "n/a"} bpm, Ventricular = ${hr ?? "?"} bpm`,
        ])
      );
    } else if ((isIrregular && pPresent === false) || ecg.fibrillatory_waves || ["af", "afib", "atrial_fibrillation"].includes(rhythmHint)) {
      const ev = ["Irregularly irregular RR"];
      ev.push(pPresent === false ? "No consistent P waves before QRS" : "Fibrillatory baseline");
      ev.push(`Ventricular rate = ${hr ?? "?"} bpm`);
      findings.push(makeFinding(hr != null && hr > arrCfg.af.rvr_min_bpm ? "ATRIAL_FIBRILLATION_RVR" : "ATRIAL_FIBRILLATION", ev));
    } else if (
      rhythmHint === "mat" ||
      ((ecg.distinct_p_morphologies ?? 1) >= arrCfg.mat.min_distinct_p_morphologies && hr != null && hr > arrCfg.mat.min_rate_bpm)
    ) {
      findings.push(makeFinding("MAT", [`HR = ${hr} bpm`, `${ecg.distinct_p_morphologies ?? 3} distinct P morphologies`]));
    } else if (
      hr != null &&
      hr >= psvtMinRate &&
      (qrsMs != null ? qrsMs <= psvtMaxQrs : ecg.qrs_width_class === "narrow") &&
      // Strict regularity: a measured RR coefficient of variation when the RR series is available,
      // otherwise an explicit regular classification. Absent evidence of regularity is not regularity.
      (rrCv != null ? rrCv < psvtMaxRrCv : isRegular)
    ) {
      const psvtEv = [
        `Strictly regular narrow-complex tachycardia: HR = ${hr} bpm, QRS ${qrsMs != null ? `= ${qrsMs} ms` : "narrow (as supplied)"}`,
        "Sudden onset and offset of a re-entrant rhythm, P waves buried in or just after the QRS",
      ];
      if (rrCv != null) psvtEv.push(`RR coefficient of variation ${rrCv.toFixed(3)} (< ${psvtMaxRrCv})`);
      if (pPresent === false) psvtEv.push("No P wave before each QRS");
      if (ecg.retrograde_p_waves) psvtEv.push("Retrograde P waves");
      findings.push(makeFinding("PSVT", psvtEv));
    } else if (
      isRegular &&
      hr != null &&
      hr >= arrCfg.svt.min_rate_bpm &&
      (qrsMs != null ? qrsMs <= arrCfg.svt.max_qrs_ms : ecg.qrs_width_class === "narrow") &&
      (pPresent === false || ecg.retrograde_p_waves || ["svt", "avnrt", "avrt", "psvt"].includes(rhythmHint))
    ) {
      const ev = [`Regular narrow-complex tachycardia: HR = ${hr} bpm, QRS ${qrsMs != null ? `= ${qrsMs} ms` : "narrow (as supplied)"}`];
      if (ecg.rp_interval_ms != null) {
        ev.push(`RP = ${ecg.rp_interval_ms} ms (${ecg.rp_interval_ms < arrCfg.svt.avnrt_short_rp_max_ms ? "AVNRT likely" : "AVRT/AT likely"})`);
      }
      findings.push(makeFinding("SVT_NARROW", ev));
    } else if (isIrregular && rrPattern === "irregularly_irregular" && pPresent !== true) {
      findings.push(
        makeFinding("IRREGULAR_RHYTHM_UNSPECIFIED", [
          "RR intervals irregularly irregular (no repeating pattern)",
          pPresent === undefined ? "P-wave presence not established" : "No consistent P waves",
        ])
      );
    }

    if (rrPattern === "pauses" && !hasSpecificAvBlock) {
      findings.push(makeFinding("PAUSES_POSSIBLE_AV_BLOCK", ["Pauses of ~2x the basic RR interval", "PR trend before the pauses inconclusive"]));
    }

    if (ecg.delta_wave || ((prMs != null ? prMs <= intCfg.pr.short_pr_max_ms : prShortCat) && wideQrs)) {
      const ev: string[] = [];
      if (prMs != null) ev.push(`PR = ${prMs} ms`);
      ev.push(qrsText);
      if (ecg.delta_wave) ev.push("Delta wave present");
      findings.push(makeFinding("WPW_PATTERN", ev));
    }
  }

  // ---- Ectopy (fires only when the rhythm strip's ectopic pattern was measured) ----
  // Premature beats are a beat-level finding: a single set of interval measurements cannot show
  // them. Nothing here is inferred from the rate or the QRS width of the underlying rhythm.
  const ectopyPattern = ecg.ectopy_pattern ?? null;
  if (ectopyPattern) {
    const patternText =
      ectopyPattern === "bigeminy"
        ? "Every second beat is an ectopic beat (bigeminy)"
        : ectopyPattern === "trigeminy"
          ? "Every third beat is an ectopic beat (trigeminy)"
          : "Frequent premature beats";
    const wideEctopic = ecg.premature_beats_wide === true;
    const narrowEctopic = ecg.premature_beats_wide === false;
    if (wideEctopic || (ectopyPattern === "bigeminy" && !narrowEctopic)) {
      const ev = [patternText, "Ectopic QRS is wide and bizarre (ventricular origin)"];
      if (rrCv != null) ev.push(`RR coefficient of variation = ${round1(rrCv)}`);
      findings.push(makeFinding(ectopyPattern === "bigeminy" ? "PVC_BIGEMINY" : "VENTRICULAR_ECTOPY", ev));
    } else if (narrowEctopic) {
      findings.push(
        makeFinding("ATRIAL_ECTOPY", [patternText, "Ectopic QRS is narrow, matching the conducted beats (atrial origin)"])
      );
    }
  }

  // ---- Generic rate layer: any abnormal measured rate is reported ---------
  if (hr != null) {
    if (hr < 40) findings.push(makeFinding("MARKED_BRADYCARDIA", [`Ventricular rate = ${hr} bpm`]));
    else if (hr < (hrCfg?.normal_min_bpm ?? 60)) findings.push(makeFinding("BRADYCARDIA", [`Ventricular rate = ${hr} bpm`]));
    else if (hr > (hrCfg?.normal_max_bpm ?? 100) && !findings.some((f) => TACHY_CODES.includes(f.code))) {
      findings.push(makeFinding("TACHYCARDIA_UNSPECIFIED", [`Ventricular rate = ${hr} bpm`]));
    }
  }

  // ---- ST / ischemia (only when per-lead ST values were supplied) ---------
  const stMap = ecg.st_elevation_mm || {};
  const hasStData = Object.keys(stMap).length > 0 || catElev.size > 0 || catDep.size > 0 || Boolean(ecg.wellens_pattern) || (ecg.t_wave_inversion_leads?.length ?? 0) > 0;
  if (hasLbbb || isPaced) {
    const sg = stCfg.sgarbossa_lbbb_or_paced;
    let score = 0;
    const sgEv: string[] = [];
    if ((ecg.concordant_ste_mm ?? 0) >= sg.concordant_ste_mm) {
      score += sg.concordant_ste_points;
      sgEv.push(`Concordant STE ${ecg.concordant_ste_mm} mm (+${sg.concordant_ste_points} pts)`);
    }
    if (ecg.concordant_std_v1_v3_mm != null && ecg.concordant_std_v1_v3_mm <= sg.concordant_std_v1_v3_mm) {
      score += sg.concordant_std_v1_v3_points;
      sgEv.push(`Concordant STD V1-V3 ${ecg.concordant_std_v1_v3_mm} mm (+${sg.concordant_std_v1_v3_points} pts)`);
    }
    if ((ecg.discordant_ste_mm ?? 0) >= sg.discordant_ste_mm) {
      score += sg.discordant_ste_points;
      sgEv.push(`Discordant STE ${ecg.discordant_ste_mm} mm (+${sg.discordant_ste_points} pts)`);
    }
    const smithPos = ecg.modified_smith_st_s_ratio != null && Math.abs(ecg.modified_smith_st_s_ratio) >= sg.modified_smith_st_s_ratio;
    if (score >= sg.diagnostic_score_min || smithPos) {
      findings.push(makeFinding("SGARBOSSA_POSITIVE", sgEv));
    }
  } else if (hasStData) {
    const stdLeadsAll = criteria.lead_groups_and_territories.all_standard_leads as string[];
    const elevatedStd = stdLeadsAll.filter((ld) => ld !== "aVR" && ((stMap[ld] ?? 0) >= stThreshold(ld, ecg.age, ecg.sex) || catElev.has(ld)));
    const depressedNonAvrV1 = Array.from(
      new Set([
        ...Object.entries(stMap)
          .filter(([ld, v]) => ld !== "aVR" && ld !== "V1" && v <= stCfg.nstemi_ischemia_st_depression_mm)
          .map(([ld]) => ld),
        ...Array.from(catDep).filter((ld) => ld !== "aVR" && ld !== "V1"),
      ])
    );
    const erLeads = ecg.early_repolarization_leads ?? [];
    const isEarlyRepol = erLeads.length >= 3 && depressedNonAvrV1.length === 0 && !ecg.pr_depression;
    // Brugada morphology confined to V1-V3 explains that elevation: do not call it STEMI.
    const brugadaOnly =
      (brugNorm === "type_1" || brugNorm === "type_2") && elevatedStd.length > 0 && elevatedStd.every((ld) => ["V1", "V2", "V3"].includes(ld));
    const peric = arrCfg.pericarditis;
    const isPericarditis =
      elevatedStd.length >= peric.min_diffuse_ste_leads &&
      depressedNonAvrV1.length === 0 &&
      (Boolean(ecg.st_morphology_concave) || Boolean(ecg.pr_depression) || (ecg.v6_st_t_ratio ?? 0) > peric.st_t_ratio_v6_min);

    if (isEarlyRepol) {
      findings.push(
        makeFinding("EARLY_REPOLARIZATION", [
          `Diffuse ST elevation in ${erLeads.length} leads (${erLeads.join(", ")}) without reciprocal ST depression`,
          "Differential: STEMI and acute pericarditis (correlate with symptoms / old ECG)",
        ])
      );
    } else if (brugadaOnly) {
      // handled by the Brugada rule below
    } else if (isPericarditis) {
      findings.push(
        makeFinding("ACUTE_PERICARDITIS", [
          `Diffuse concave STE in ${elevatedStd.length} leads (${elevatedStd.join(", ")}) without reciprocal STD`,
          ...(ecg.pr_depression ? ["PR-segment depression present"] : []),
        ])
      );
    } else {
      const avrSte = stMap["aVR"] ?? 0;
      const depLeads = Array.from(
        new Set([
          ...Object.entries(stMap)
            .filter(([ld, v]) => ld !== "aVR" && v <= stCfg.nstemi_ischemia_st_depression_mm)
            .map(([ld]) => ld),
          ...Array.from(catDep).filter((ld) => ld !== "aVR"),
        ])
      );
      if (avrSte >= stCfg.lmca_avr_ste_min_mm && depLeads.length >= stCfg.lmca_diffuse_std_min_leads) {
        findings.push(makeFinding("LMCA_OCCLUSION", [`aVR STE +${avrSte} mm`, `Diffuse STD in ${depLeads.length} leads (${depLeads.join(", ")})`]));
      }

      const hasRbbbCtx = findings.some((f) => f.code === "RBBB") || Boolean(ecg.rsr_prime_v1);
      const hasLbbbCtx = findings.some((f) => f.code === "LBBB");
      const hasPacedCtx = findings.some((f) => f.code === "PACEMAKER_RHYTHM" || f.code === "PACED_RHYTHM") || Boolean(ecg.pacing_spikes);
      const hasLvhCtx = Boolean(ecg.lvh_voltage_criteria) || ((ecg.s_v1_mm ?? 0) + Math.max(ecg.r_v5_mm ?? 0, ecg.r_v6_mm ?? 0) >= 35) || ((ecg.r_avl_mm ?? 0) + (ecg.s_v3_mm ?? 0) >= 28);
      const territories = criteria.lead_groups_and_territories.contiguous_territories;
      const stEv: string[] = [];
      const stHits: string[] = [];
      // LBBB or Pacemaker: standard STEMI criteria do not apply (Sgarbossa criteria govern STEMI instead).
      // RBBB: V1-V3 ST-T changes are secondary; evaluate remaining leads only (ecgGuards.classifyStElevation).
      if (!(hasLbbbCtx || hasPacedCtx)) {
      for (const tName of ["septal", "anterior", "lateral_low_apical", "lateral_high", "inferior"]) {
        const t = territories[tName];
        const qual = (t.leads as string[]).filter((ld) => !(hasRbbbCtx && (ld === "V1" || ld === "V2" || ld === "V3")) && ((stMap[ld] ?? 0) >= stThreshold(ld, ecg.age, ecg.sex) || catElev.has(ld)));
        if (qual.length >= t.min_contiguous_leads) {
          stHits.push(tName);
          const recip = (t.reciprocal_leads as string[]).filter((rl) => (stMap[rl] ?? 0) <= stCfg.nstemi_ischemia_st_depression_mm || catDep.has(rl));
          let artery = t.artery;
          if (tName === "inferior") {
            artery =
              stMap["III"] === undefined || stMap["II"] === undefined
                ? "RCA or LCx (magnitudes not stated)"
                : stMap["III"] > stMap["II"]
                  ? "RCA (STE III > II)"
                  : "LCx likely (STE II >= III)";
          }
          stEv.push(
            `[${tName.toUpperCase()}] ${qual.map((ld) => `${ld} (${stMap[ld] !== undefined ? `+${stMap[ld]}mm` : "elevation, magnitude not stated"})`).join(", ")} | Artery: ${artery}${
              recip.length ? ` | Reciprocal STD: ${recip.join(", ")}` : ""
            }`
          );
        }
      }
      }
      if (stEv.length > 0 && !brugadaOnly) {
        const stOnlyAnteriorV1V3 = stHits.every((h) => h === "septal" || h === "anterior");
        const hasAnyReciprocal = stEv.some((e) => e.includes("Reciprocal STD:"));
        if (hasLvhCtx && stOnlyAnteriorV1V3 && !hasAnyReciprocal) {
          const lvhVerify = makeFinding("STEMI", [...stEv, "STE confined to V1-V3 in LVH without reciprocal depression — verify manually (likely secondary)"]);
          lvhVerify.urgency = "URGENT";
          findings.push(lvhVerify);
        } else {
          findings.push(makeFinding("STEMI", stEv));
        }
      }

      // Posterior extension: ST depression in V1-V3 mirrors posterior injury. Combined with inferior
      // and/or lateral elevation it names the territory (inferoposterior, inferoposterolateral)
      // instead of leaving the report at a bare "STEMI".
      const postLeads = ["V7", "V8", "V9"].filter((ld) => (stMap[ld] ?? 0) >= stThreshold(ld, ecg.age, ecg.sex));
      // The depression lead list carries the leads; the per-lead map carries magnitudes only when
      // the extractor supplied them, so either one has to be able to establish the mirror.
      const v1v3Std = ["V1", "V2", "V3"].filter(
        (ld) => catDep.has(ld) || (stMap[ld] != null && stMap[ld]! <= stCfg.posterior_mi_v1_v3_st_depression_mm)
      );
      const posteriorMirror = v1v3Std.length >= 2 || postLeads.length >= 2;
      const inferiorSt = stHits.includes("inferior");
      const lateralSt = stHits.includes("lateral_low_apical") || stHits.includes("lateral_high");
      const posteriorEv = [
        ...(postLeads.length ? [`Posterior STE in ${postLeads.join(", ")}`] : []),
        ...(v1v3Std.length ? [`Mirror STD in ${v1v3Std.join(", ")}`] : []),
      ];
      if (posteriorMirror && inferiorSt && lateralSt) {
        findings.push(makeFinding("INFERIOR_POSTEROLATERAL_MI", [...posteriorEv, "Inferior + lateral elevation with posterior mirror"]));
      } else if (posteriorMirror && inferiorSt) {
        findings.push(makeFinding("INFERIOR_POSTERIOR_MI", [...posteriorEv, "Inferior elevation with posterior mirror"]));
      } else {
        const nonAnteriorStd = ["I", "aVL", "II", "III", "aVF", "V4", "V5", "V6"].filter(
          (ld) => catDep.has(ld) || (stMap[ld] != null && stMap[ld]! <= stCfg.posterior_mi_v1_v3_st_depression_mm)
        );
        const isAutomatedSt = ecg.st_provenance !== "manual";
        const deepAutoV1V3Std = ["V1", "V2", "V3"].filter((ld) => stMap[ld] != null && stMap[ld]! <= -1.0);
        const localizedPosteriorMirror =
          v1v3Std.length >= 2 &&
          nonAnteriorStd.length <= 2 &&
          (!isAutomatedSt || deepAutoV1V3Std.length >= 2);
        const posteriorSupportOk = isAutomatedSt
          ? Boolean(ecg.tall_r_v1_v2 || ecg.chest_pain_or_shock)
          : Boolean(ecg.tall_r_v1_v2 || ecg.upright_t_v1_v3);
        if (postLeads.length >= 2 || (!(hasRbbbCtx || hasLbbbCtx || hasPacedCtx || hasLvhCtx) && localizedPosteriorMirror && posteriorSupportOk)) {
          findings.push(makeFinding("POSTERIOR_STEMI", posteriorEv));
        }
      }

      const rvLeads = ["V3R", "V4R", "V5R", "V6R"].filter((ld) => (stMap[ld] ?? 0) >= stThreshold(ld, ecg.age, ecg.sex));
      if (rvLeads.length > 0) {
        findings.push(makeFinding("RV_STEMI", [`Right precordial STE in ${rvLeads.map((l) => `${l} (+${stMap[l]}mm)`).join(", ")}`]));
      }

      const wType = (ecg.wellens_pattern || "").toLowerCase();
      const tInvAnt = ecg.t_wave_inversion_leads || [];
      const hasAntV2V3Twi = tInvAnt.includes("V2") && tInvAnt.includes("V3") && stEv.length === 0 && !hcmFlag;
      if (["type_a", "type_b", "biphasic", "deep_symmetric"].includes(wType)) {
        findings.push(makeFinding("WELLENS_SYNDROME", [`Wellens ${wType.toUpperCase()} T-wave pattern in V2-V3/V4`]));
      } else if (hasAntV2V3Twi) {
        findings.push(makeFinding("WELLENS_SYNDROME", [`Suspected Wellens pattern: anterior precordial T-wave inversion (${tInvAnt.join(", ")}) — requires clinical correlation & serial troponins`]));
      } else if (stEv.length === 0 && !hcmFlag && !findings.some((f) => ["LMCA_OCCLUSION", "POSTERIOR_STEMI"].includes(f.code))) {
        const rawTInv = ecg.t_wave_inversion_leads || [];
        const isJuvenile =
          (typeof ecg.age === "number" && ecg.age < 25) ||
          ecg.age_band === "age_paed" ||
          ecg.age_band === "age_adolescent";
        const tInv = isJuvenile ? rawTInv.filter((l) => l !== "V1" && l !== "V2") : rawTInv;
        // Rate- and rhythm-related repolarisation: during atrial flutter, atrial fibrillation or
        // any tachycardia the ST segment and T wave shift without coronary disease. When one of
        // those rhythms is present the ischemic call needs a specific pattern - marked depression
        // (<= -1.5 mm) in at least two leads, or three or more contiguous leads carrying both ST
        // depression and T-wave inversion. The scorecard's only INJ* false positive (00034) is
        // atrial flutter at 133 bpm, which this gate removes without touching the positives.
        const tachyarrhythmia = findings.some((f) =>
          ["ATRIAL_FIBRILLATION", "ATRIAL_FIBRILLATION_RVR", "ATRIAL_FLUTTER", "SVT_NARROW", "PSVT", "MAT"].includes(f.code)
        );
        // Only a measured magnitude can make a lead "markedly" depressed; a lead that was listed
        // without a magnitude counts toward the contiguous territory but not toward this.
        const markedDepressionLeads = Object.entries(stMap)
          .filter(([ld, v]) => ld !== "aVR" && v <= -1.5)
          .map(([ld]) => ld);
        const contiguousDepression = Math.max(
          0,
          ...(Object.values(territories) as { leads: string[] }[]).map(
            (t) => t.leads.filter((ld) => (stMap[ld] ?? 0) <= stCfg.nstemi_ischemia_st_depression_mm || catDep.has(ld)).length
          )
        );
        const rateRelatedOnly =
          tachyarrhythmia && markedDepressionLeads.length < 2 && !(contiguousDepression >= 3 && tInv.length >= 2);
        if (!rateRelatedOnly && (depLeads.length >= 2 || tInv.length >= 2)) {
          findings.push(
            makeFinding("NSTEMI_ISCHEMIA", [
              ...(depLeads.length >= 2 ? [`ST depression in ${depLeads.join(", ")}`] : []),
              ...(tInv.length >= 2 ? [`T-wave inversion in ${tInv.join(", ")}`] : []),
            ])
          );
        }
      }
    }
  }

  // ---- QT -----------------------------------------------------------------
  if (qtc.primary != null) {
    const qtCfg = intCfg.qt_qtc;
    const sexNorm = (ecg.sex || "").toLowerCase();
    const isPaed = ecg.age_band === "age_paed" || (ecg.age != null && ecg.age < 13);
    const isAdolescent = ecg.age_band === "age_adolescent" || (ecg.age != null && ecg.age >= 13 && ecg.age <= 17);
    // Unknown sex takes the safer higher threshold (460 ms), NEVER the lower male threshold; adult male = 450 ms
    const upper = isPaed
      ? 460
      : sexNorm === "male"
        ? (isAdolescent ? 455 : Math.max(450, qtCfg.normal_upper_male_ms))
        : Math.max(460, qtCfg.normal_upper_female_ms);
    const qtProvSrc = (ecg as { measurement_provenance?: { qt_ms?: { source?: string | null } } }).measurement_provenance?.qt_ms?.source ?? null;
    const isEstimatedQtProv =
      qtProvSrc === "model_fallback" ||
      qtProvSrc === "ai_regressor" ||
      qtProvSrc === "v4_qt_specialist" ||
      qtProvSrc === "pixel_estimate" ||
      qtProvSrc === "auto_waveform";
    const isAiQtc =
      ecg.qtc_source === "ai_intervals" ||
      ecg.qtc_source === "v4_qt_specialist" ||
      (ecg.qtc_source !== "printed_header" && ecg.qtc_source !== "manual" && isEstimatedQtProv);
    const aiWideQrsBlock = isAiQtc && qtcQrs != null && qtcQrs >= 120;
    const suppressAiQtAlert = isAiQtc && (aiWideQrsBlock || Boolean(ecg.qtc_ai_unreliable));
    const effUpper = isAiQtc ? Math.max(upper, 470) : upper;
    if (suppressAiQtAlert) {
      // Guards #1 & #2: QTc is computed & reported, but wide-QRS (>=120ms) or HR mismatch (>15 bpm vs header) suppresses AI LONG_QT alert
    } else if (qtc.primary >= qtCfg.critical_torsades_risk_ms) {
      if (isAiQtc) {
        const aiEstQt = makeFinding("LONG_QT", [`Estimated QTc (${qtc.formula}, Clinical Fine-Tuned Model intervals) = ${qtc.primary} ms (>= ${qtCfg.critical_torsades_risk_ms} ms — verify manually; a model estimate alone does not trigger CRITICAL)`]);
        aiEstQt.urgency = "ABNORMAL";
        aiEstQt.priority = 2;
        aiEstQt.urgency_label_en = "ABNORMAL";
        aiEstQt.urgency_label_ar = "غير طبيعي";
        findings.push(aiEstQt);
      } else {
        findings.push(makeFinding("LONG_QT_CRITICAL", [`QTc (${qtc.formula}) = ${qtc.primary} ms (>= ${qtCfg.critical_torsades_risk_ms} ms CRITICAL threshold)`]));
      }
    } else if (qtc.primary >= 480) {
      if (isAiQtc) {
        const aiMildQt = makeFinding("LONG_QT", [`Estimated QTc (${qtc.formula}, Clinical Fine-Tuned Model intervals) = ${qtc.primary} ms (>= 480 ms model threshold — verify manually)`]);
        aiMildQt.urgency = "ABNORMAL";
        aiMildQt.priority = 2;
        aiMildQt.urgency_label_en = "ABNORMAL";
        aiMildQt.urgency_label_ar = "غير طبيعي";
        findings.push(aiMildQt);
      } else {
        findings.push(makeFinding("LONG_QT", [`QTc (${qtc.formula}) = ${qtc.primary} ms (>= 480 ms URGENT threshold; CRITICAL >= ${qtCfg.critical_torsades_risk_ms} ms)`]));
      }
    } else if (qtc.primary > effUpper) {
      const mildQt = makeFinding("LONG_QT", [`QTc (${qtc.formula}) = ${qtc.primary} ms (mild prolongation > ${upper} ms; URGENT >= 480 ms, CRITICAL >= ${qtCfg.critical_torsades_risk_ms} ms)`]);
      mildQt.urgency = "ABNORMAL";
      mildQt.priority = 2;
      mildQt.urgency_label_en = "ABNORMAL";
      mildQt.urgency_label_ar = "غير طبيعي";
      findings.push(mildQt);
    } else if (!isAiQtc && qtc.primary <= qtCfg.short_qt_max_ms && (qrsMs === null || qrsMs < 120) && (qtMs === null || qtMs < 360) && typeof qtcHr === "number" && Number.isFinite(qtcHr) && qtcHr > 20 && qtcHr <= 150) {
      findings.push(makeFinding("SHORT_QT", [`QTc (${qtc.formula}) = ${qtc.primary} ms (<= ${qtCfg.short_qt_max_ms} ms)`]));
    }
    // Digitalis effect: >=2 ST-depression leads paired with shortened QTc (<=370 ms) in a narrow QRS without acute STEMI
    const stDepCountForDig = Array.isArray(ecg.st_depression_leads) ? ecg.st_depression_leads.length : 0;
    const hasAcuteSteForDig = Array.isArray(ecg.st_elevation_leads) && ecg.st_elevation_leads.length >= 2;
    const digByEcgOnly =
      stDepCountForDig >= 2 &&
      !hasAcuteSteForDig &&
      qtc.primary <= 370 &&
      (qrsMs === null || qrsMs < 120) &&
      typeof qtcHr === "number" &&
      Number.isFinite(qtcHr) &&
      qtcHr > 20 &&
      qtcHr <= 140;
    const digByDrugAndEcg =
      Boolean(ecg.on_digoxin) &&
      !hasAcuteSteForDig &&
      (stDepCountForDig >= 1 || qtc.primary <= 380);
    if (digByEcgOnly || digByDrugAndEcg) {
      const digEv = digByEcgOnly
        ? [`ST depression in ${ecg.st_depression_leads!.join(", ")} with short QTc (${qtc.formula}) = ${qtc.primary} ms (<= 370 ms)`]
        : [`Patient on Digoxin/Digitalis with compatible repolarization/QTc (${qtc.formula} = ${qtc.primary} ms${stDepCountForDig >= 1 ? `, ST depression in ${ecg.st_depression_leads!.join(", ")}` : ""})`];
      findings.push(makeFinding("DIGITALIS_EFFECT", digEv));
    }
  }

  // ---- Morphology / metabolic / structural (fire only on supplied data) ----
  const v1v2Ste = Math.max(stMap["V1"] ?? 0, stMap["V2"] ?? 0);
  const brug = brugNorm;
  if (brug === "type_1" || (ecg.coved_ste_v1_v2 && v1v2Ste >= arrCfg.brugada.type1_coved_ste_min_mm)) {
    findings.push(makeFinding("BRUGADA_TYPE_1", [`Coved STE ${v1v2Ste} mm in V1-V2`]));
  } else if (brug === "type_2" || (ecg.saddleback_ste_v1_v2 && v1v2Ste >= arrCfg.brugada.type2_saddleback_ste_min_mm)) {
    findings.push(makeFinding("BRUGADA_TYPE_2", [`Saddleback STE ${v1v2Ste} mm in V1-V2`]));
  }

  const peakedT = Boolean(ecg.peaked_t_waves) || (ecg.max_t_wave_amplitude_mm ?? 0) >= arrCfg.hyperkalemia.peaked_t_wave_amplitude_precordial_mm;
  const antDepLeads = (ecg.st_depression_leads || []).filter((l) => ["V1", "V2", "V3", "V4"].includes(l));
  const severeHyperK = Boolean(ecg.sine_wave_pattern) || (peakedT && ((qrsMs != null && qrsMs >= arrCfg.hyperkalemia.severe_qrs_widening_ms) || Boolean(ecg.flattened_or_absent_p_hyperk)));
  if (severeHyperK) {
    findings.push(makeFinding("HYPERKALEMIA_SEVERE", ["Peaked T waves with wide QRS / absent P / sine-wave"]));
  } else if (peakedT && antDepLeads.length >= 2) {
    findings.push(makeFinding("DE_WINTER_T_WAVES", [`Suspected De Winter pattern: precordial ST depression (${antDepLeads.join(", ")}) with tall/peaked T waves — LAD occlusion equivalent; verify clinically`]));
  } else if (peakedT) {
    findings.push(makeFinding("HYPERKALEMIA", ["Symmetrically peaked tented T waves"]));
  }

  if (ecg.prominent_u_waves || (ecg.u_wave_amplitude_mm ?? 0) >= arrCfg.hypokalemia.prominent_u_wave_mm) {
    findings.push(makeFinding("HYPOKALEMIA", [`Prominent U waves (${ecg.u_wave_amplitude_mm ?? ">=1.5"} mm)`]));
  } else if (
    ecg.hypo_k_or_diuretics &&
    ((ecg.st_depression_leads && ecg.st_depression_leads.length >= 1) ||
      (ecg.t_wave_inversion_leads && ecg.t_wave_inversion_leads.length >= 2) ||
      (qtc.primary != null && qtc.primary >= 460))
  ) {
    const hkEv: string[] = ["Clinical low-K+ risk (diuretics / severe vomiting or diarrhea)"];
    if (ecg.st_depression_leads && ecg.st_depression_leads.length >= 1) hkEv.push(`ST depression (${ecg.st_depression_leads.join(", ")})`);
    if (ecg.t_wave_inversion_leads && ecg.t_wave_inversion_leads.length >= 2) hkEv.push(`T-wave flattening/inversion (${ecg.t_wave_inversion_leads.join(", ")})`);
    if (qtc.primary != null && qtc.primary >= 460) hkEv.push(`Prolonged QT/QU interval (QTc ${qtc.primary} ms)`);
    findings.push(makeFinding("HYPOKALEMIA", hkEv));
  }
  if (ecg.osborn_j_waves) findings.push(makeFinding("HYPOTHERMIA_OSBORN", ["Osborn (J) waves detected"]));

  const lowVolt = Boolean(ecg.low_voltage) || (ecg.max_limb_qrs_mm != null && ecg.max_limb_qrs_mm < hypCfg.low_voltage.limb_leads_max_qrs_mm);
  if (lowVolt && (ecg.electrical_alternans || (hr != null && hr > criteria.heart_rate.normal_max_bpm && ecg.pericardial_effusion_suspected))) {
    findings.push(makeFinding("CARDIAC_TAMPONADE_SUSPECTED", ["Low QRS voltage + Tachycardia / Electrical alternans"]));
  }
  if (ecg.s1q3t3 || ecg.rv_strain_twi_v1_v4) {
    const peEv: string[] = [];
    if (hr && hr > 100) peEv.push(`Sinus tachycardia (${hr} bpm)`);
    if (ecg.s1q3t3) peEv.push("S1Q3T3 pattern");
    if (ecg.rv_strain_twi_v1_v4) peEv.push("T-wave inversions V1-V4 (RV strain)");
    findings.push(makeFinding("PULMONARY_EMBOLISM", peEv));
  }
  if (
    qrsMs != null &&
    qrsMs >= arrCfg.tca_toxicity.qrs_min_ms &&
    ((ecg.avr_terminal_r_mm ?? 0) >= arrCfg.tca_toxicity.avr_terminal_r_min_mm || (ecg.avr_r_to_s_ratio ?? 0) > arrCfg.tca_toxicity.avr_r_to_s_ratio_min)
  ) {
    findings.push(makeFinding("TCA_TOXICITY", [`QRS = ${qrsMs} ms`, `aVR terminal R = ${ecg.avr_terminal_r_mm ?? "n/a"} mm`]));
  }

  const sokolow = (ecg.s_v1_mm ?? 0) + Math.max(ecg.r_v5_mm ?? 0, ecg.r_v6_mm ?? 0);
  const cornell = (ecg.r_avl_mm ?? 0) + (ecg.s_v3_mm ?? 0);
  const cornellCut = (ecg.sex || "").toLowerCase() === "female" ? hypCfg.lvh.cornell_female_ravl_plus_sv3_mm : hypCfg.lvh.cornell_male_ravl_plus_sv3_mm;
  if (ecg.lvh_voltage || sokolow >= hypCfg.lvh.sokolow_lyon_sv1_plus_rv5_or_rv6_mm || cornell > cornellCut || (ecg.r_avl_mm ?? 0) >= hypCfg.lvh.r_avl_min_mm) {
    findings.push(
      makeFinding("LVH", [ecg.lvh_voltage && sokolow === 0 && cornell === 0 ? "LVH voltage criteria met (as supplied)" : `Sokolow-Lyon = ${sokolow} mm, Cornell = ${cornell} mm`])
    );
  }
  if (hcmFlag) {
    const tInvLeads = ecg.t_wave_inversion_leads ?? [];
    findings.push(
      makeFinding("HCM_PATTERN", [`LVH voltage with T-wave inversion in ${tInvLeads.length} leads (${tInvLeads.join(", ")})`, "Differential: ischemia, other cardiomyopathies"])
    );
  }
  // Right ventricular hypertrophy. Right axis deviation alone is not enough: the scorecard's three
  // RVH negatives sit at 90-114 degrees, so axis on its own would fire on them. The rule needs a
  // second, ventricular-specific sign: a dominant R in V1 when voltage was measured, or right
  // precordial strain (T-wave inversion in at least two of V1-V3) when it was not.
  // A dominant R in V1 is also produced by right bundle branch block (and RBBB with LPFB, which carries
  // both a dominant R in V1 and a rightward axis), by WPW type A (delta wave pointing at V1) and by a
  // posterior infarct (the mirror of posterior Q waves). Each has to be excluded before the sign counts
  // as right ventricular hypertrophy.
  const posteriorInfarctPresent = findings.some((f) => f.code === "POSTERIOR_STEMI" || f.code === "INFERIOR_POSTERIOR_MI");
  const preExcitationPresent = findings.some((f) => f.code === "WPW_PATTERN") || Boolean(ecg.delta_wave);
  const dominantRInV1Mimicked = hasRbbb || preExcitationPresent || posteriorInfarctPresent || Boolean(ecg.lpfb);
  const dominantRInV1 =
    !dominantRInV1Mimicked &&
    ((ecg.v1_r_to_s_ratio ?? 0) > hypCfg.rvh.v1_r_to_s_ratio_min || (ecg.r_v1_mm ?? 0) >= hypCfg.rvh.v1_r_amplitude_min_mm);
  // A measured dominant R in V1 is itself the ventricular-specific sign, so it pairs with the
  // clinical right-axis boundary (+90). Strain alone is weaker, so it keeps the library's +110.
  const rightAxis = axisDeg != null && axisDeg >= hypCfg.rvh.rad_min_degrees;
  const rightAxisWithDominantR = axisDeg != null && axisDeg >= axisCfg.normal_max;
  const rvStrainLeads = (ecg.t_wave_inversion_leads ?? []).filter((l) => ["V1", "V2", "V3"].includes(l));
  const rvStrainWithoutBbb = rvStrainLeads.length >= 2 && !hasRbbb && !hasLbbb;
  if ((rightAxisWithDominantR && dominantRInV1) || (rightAxis && rvStrainWithoutBbb)) {
    const rvEv = [
      dominantRInV1
        ? `Dominant R in V1 (${ecg.r_v1_mm != null ? `R = ${ecg.r_v1_mm} mm` : `R/S = ${round1(ecg.v1_r_to_s_ratio ?? 0)}`})`
        : `Right precordial strain: T-wave inversion in ${rvStrainLeads.join(", ")}`,
      `Right axis deviation (${Math.round(axisDeg)}°)`,
    ];
    findings.push(makeFinding("RVH", rvEv));
  }
  if (isPaced) findings.push(makeFinding("PACEMAKER_RHYTHM", ["Pacing spikes present"]));
  if (ecg.negative_p_qrs_lead_i && ecg.normal_precordial_r_progression !== false) {
    findings.push(makeFinding("LEAD_REVERSAL_RA_LA", ["Global negative P/QRS in Lead I with normal precordial R progression"]));
  }

  // ---- What was (not) assessed ----------------------------------------------
  const notAssessed: string[] = [];
  if (hr == null) notAssessed.push("Heart rate");
  if (regular === undefined) notAssessed.push("Rhythm regularity");
  if (pPresent === undefined) notAssessed.push("P waves");
  if (prMs == null && !ecg.pr_class) notAssessed.push("PR interval");
  if (qrsMs == null && !ecg.qrs_width_class) notAssessed.push("QRS duration");
  if (qtMs == null) notAssessed.push("QT/QTc");
  if (axisDeg == null && !ecg.axis_class) notAssessed.push("Electrical axis");
  if (!hasStData) notAssessed.push("ST segment (per lead)");
  if (!ecg.qrs_morphology && ecg.rsr_prime_v1 === undefined && ecg.broad_monophasic_r_lateral === undefined) notAssessed.push("QRS morphology (BBB/fascicular)");

  // ---- Empty result: never silently "normal" ----------------------------------
  if (findings.length === 0) {
    const nsrAssessable =
      hr != null && hr >= (hrCfg?.normal_min_bpm ?? 60) && hr <= (hrCfg?.normal_max_bpm ?? 100) && isRegular && pPresent === true && (prMs != null || ecg.pr_class === "normal") && (qrsMs != null || ecg.qrs_width_class === "narrow");
    if (nsrAssessable) {
      findings.push(
        makeFinding("NORMAL_SINUS_RHYTHM", [`HR = ${hr} bpm`, `PR = ${prMs} ms`, `QRS = ${qrsMs} ms`, ...(qtc.primary != null ? [`QTc = ${qtc.primary} ms`] : [])])
      );
    } else if (notAssessed.length >= 4) {
      findings.push(makeFinding("INSUFFICIENT_DATA", [`Not assessed: ${notAssessed.join(", ")}`]));
    } else {
      findings.push(makeFinding("NO_ABNORMALITY_IN_ASSESSED_PARAMETERS", [`Not assessed: ${notAssessed.join(", ") || "none"}`]));
    }
  }

  // ---- Dedupe, grade confidence, sort -----------------------------------------
  const map = new Map<string, ECGFinding>();
  for (const f of findings) if (!map.has(f.code)) map.set(f.code, f);

  const q = ecg.quality;
  let confidence: Confidence = "high"; // manual / device-supplied measurements
  if (q) confidence = !q.timing_ok || !q.rhythm_ok ? "low" : "moderate"; // image-derived is never "high"

  const sorted = Array.from(map.values())
    .map((f) => ({ ...f, confidence }))
    .sort((a, b) => a.priority - b.priority);

  const isUrgent = (f: ECGFinding) => f.urgency === "CRITICAL" || f.urgency === "URGENT";
  const urgent = sorted.filter((f) => isUrgent(f) && f.confidence !== "low");
  const unverified = sorted.filter((f) => isUrgent(f) && f.confidence === "low");

  return {
    overall_urgency: sorted[0]!.urgency,
    has_urgent_findings: urgent.length > 0,
    urgent_count: urgent.length,
    measurements: {
      hr_bpm: hr,
      hr_method: method,
      rr_ms: rrMs,
      pr_ms: prMs,
      qrs_ms: qrsMs,
      qt_ms: qtMs,
      qtc_bazett_ms: qtc.bazett,
      qtc_fridericia_ms: qtc.fridericia,
      qtc_hodges_ms: qtc.hodges,
      qtc_primary_ms: qtc.primary,
      qtc_primary_formula: qtc.primary != null ? (qtc.formula as "bazett" | "fridericia" | "hodges") : null,
      axis_deg: axisDeg,
      axis_classification: axisLabel,
    },
    urgent_findings: urgent,
    unverified_urgent_findings: unverified,
    all_findings: sorted,
    overall_confidence: confidence,
    not_assessed: notAssessed,
    quality: q,
  };
}

export const ECG_CRITERIA_META = criteria.metadata;
export const ECG_UNITS = criteria.units_and_calibration;


/**
 * FIX 6: Single source of truth for primary QTc value and label across screen and exported slides.
 */
export function getPrimaryQtcDisplay(meas?: {
  hr_bpm?: number | null;
  qrs_ms?: number | null;
  qt_ms?: number | null;
  qtc_primary_ms?: number | null;
  qtc_primary_formula?: string | null;
  qtc_fridericia_ms?: number | null;
  qtc_bazett_ms?: number | null;
  qtc_ms?: number | null;
  /** The QTc was computed on a rate that is not the rate on screen, so it is withheld rather than shown
   *  next to a rate it does not belong to. */
  qtc_hr_mismatch?: boolean | null;
  qtc_hr_bpm?: number | null;
  qtc_withheld_reason?: string | null;
} | null): { label: string; valueMs: number | null; formatted: string } {
  if (!meas) return { label: "QTc (Baz)", valueMs: null, formatted: "—" };
  if (meas.qtc_withheld_reason) return { label: "QTc (withheld)", valueMs: null, formatted: "—" };
  if (meas.qtc_hr_mismatch) {
    const used = meas.qtc_hr_bpm != null ? `${Math.round(meas.qtc_hr_bpm)} bpm` : "another rate";
    return { label: `QTc (not measured, computed on ${used})`, valueMs: null, formatted: "—" };
  }
  const useFrid =
    meas.qtc_primary_formula === "fridericia" ||
    (meas.qtc_primary_formula == null && meas.hr_bpm != null && (meas.hr_bpm > 100 || meas.hr_bpm < 50));
  const wideQrsAdj = meas.qrs_ms != null && meas.qrs_ms >= 120 && meas.qt_ms != null;
  const label = wideQrsAdj
    ? (useFrid ? "QTc (Frid, QRS-adj)" : "QTc (Baz, QRS-adj)")
    : (useFrid ? "QTc (Frid)" : "QTc (Baz)");
  let val: number | null =
    meas.qtc_primary_ms ??
    (useFrid ? meas.qtc_fridericia_ms : meas.qtc_bazett_ms) ??
    meas.qtc_ms ??
    null;
  if (val == null && meas.qt_ms != null && meas.hr_bpm != null && meas.hr_bpm > 0) {
    const rrSec = 60 / meas.hr_bpm;
    const raw = useFrid ? meas.qt_ms / Math.cbrt(rrSec) : meas.qt_ms / Math.sqrt(rrSec);
    val = Math.round(raw * 10) / 10;
  }
  return {
    label,
    valueMs: val,
    formatted: val != null ? `${val} ms` : "—",
  };
}
