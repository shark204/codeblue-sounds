import { UrgencyLevel } from "@/lib/ecgRules";
import type { ContextAdjustment, WizardFeatures } from "@/lib/ecgHybridEngine";

/**
 * Exhaustive Vitals x ECG Clinical Matrix (Zero Dropped Combinations).
 * Covers:
 *  - Every individual abnormal vital standalone (1 vital alone)
 *  - Every abnormal vital combined with specific ECG rhythms/conduction/ischemia patterns
 *  - Multi-vital critical emergencies (Septic Shock, Massive PE, Severe DKA, Cushing's Reflex, Cardiogenic Shock)
 *  - EM Cases / CAEP AFIB secondary-trigger rules
 */
/** Feature flag: enabled by default in v20.4 production (set SYNCOPE_OVERRIDE_ENABLED=false for ablation replay) */
export function isSyncopeOverrideEnabled(): boolean {
  return typeof process === "undefined" || process.env?.SYNCOPE_OVERRIDE_ENABLED !== "false";
}

export function evaluateVitalsContext(
  f: WizardFeatures,
  ruleCodes: Set<string>,
  aiCodes: Set<string>
): ContextAdjustment[] {
  const out: ContextAdjustment[] = [];
  const hasCode = (...codes: string[]) => codes.some((c) => ruleCodes.has(c) || aiCodes.has(c));

  const hasAfibOrFlutter = hasCode("ATRIAL_FIBRILLATION", "ATRIAL_FIBRILLATION_RVR", "ATRIAL_FLUTTER");
  const hasTachy =
    hasAfibOrFlutter ||
    hasCode("SVT_NARROW", "VENTRICULAR_TACHYCARDIA", "TACHYCARDIA_UNSPECIFIED", "MAT", "PREEXCITED_AF") ||
    (f.hr_bpm != null && f.hr_bpm > 100);
  const hasBrady =
    hasCode("BRADYCARDIA", "MARKED_BRADYCARDIA", "COMPLETE_HEART_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "MOBITZ_II_AV_BLOCK", "MOBITZ_I_AV_BLOCK") ||
    (f.hr_bpm != null && f.hr_bpm < 55);
  const hasAvBlock = hasCode(
    "FIRST_DEGREE_AV_BLOCK",
    "MOBITZ_I_AV_BLOCK",
    "MOBITZ_II_AV_BLOCK",
    "HIGH_GRADE_OR_2_TO_1_AV_BLOCK",
    "COMPLETE_HEART_BLOCK"
  );
  const hasIschemia =
    hasCode("STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "STEMI_ANTERIOR", "STEMI_INFERIOR", "DE_WINTER_STEMI", "DE_WINTER_T_WAVES", "POSTERIOR_STEMI", "RV_STEMI", "LMCA_OCCLUSION", "NSTEMI_ISCHEMIA", "WELLENS_SYNDROME", "SGARBOSSA_POSITIVE") ||
    f.st_elevation_leads.length >= 2 ||
    f.st_depression_leads.length >= 2;
  const hasLongQt = hasCode("LONG_QT", "LONG_QT_CRITICAL", "TORSADES_DE_POINTES") || f.prolonged_qt_visual;
  const hasBrugada = hasCode("BRUGADA_TYPE_1", "BRUGADA_TYPE_2") || f.brugada_pattern != null;
  const hasPeakedOrHyperK = hasCode("HYPERKALEMIA", "HYPERKALEMIA_SEVERE") || f.peaked_t_waves || f.qrs_width_class === "wide";
  const hasLvh = hasCode("LVH", "HCM_PATTERN") || f.lvh_voltage;
  const hasRbbbOrStrain = hasCode("RBBB", "PULMONARY_EMBOLISM", "RVH") || f.t_wave_inversion_leads.length >= 2 || f.s1q3t3 || f.rv_strain_twi_v1_v4;
  const hasPericarditisOrLowVolt = hasCode("ACUTE_PERICARDITIS", "CARDIAC_TAMPONADE_SUSPECTED") || f.low_voltage || f.pr_depression;

  const isUnstableOrLowBp = f.hemodynamic_unstable || f.bp_status === "low";
  const isHighBp = f.bp_status === "high";
  // High BP (hypertensive emergency) must never trigger contradictory hypotensive-shock cards
  const isHypotensiveOrShock = !isHighBp && isUnstableOrLowBp;
  const isLowSpo2 = f.spo2_status === "low";
  const isFever = f.temp_status === "fever";
  const isHypothermia = f.temp_status === "hypothermia";
  const isHighGluc = f.glucose_status === "high";
  const isLowGluc = f.glucose_status === "low";

  const add = (adj: ContextAdjustment) => {
    if (!out.some((x) => x.code === adj.code)) out.push(adj);
  };

  // =========================================================================
  // A. MULTI-VITAL CRITICAL EMERGENCIES (2+ Abnormal Vitals Combined)
  // =========================================================================
  if (isFever && isHypotensiveOrShock) {
    add({
      code: "SEPTIC_SHOCK_CARDIAC_STRESS",
      urgency: "CRITICAL",
      title_en: "Suspected Septic Shock (Fever + Hypotension/Instability)",
      title_ar: "اشتباه صدمة إنتانية (حمى + هبوط ضغط / عدم استقرار)",
      reason_en: "Fever with hypotension/instability strongly indicates septic shock driving secondary tachycardia, AFib, or demand ischemia.",
      reason_ar: "اجتماع الحمى مع هبوط الضغط أو عدم الاستقرار يرجّح بقوة صدمة إنتانية تسبب Tachycardia أو الرجفان الأذيني الثانوي.",
      action_en: "Start immediate sepsis bundle (IV crystalloids, blood cultures, broad-spectrum antibiotics, vasopressors); avoid aggressive rate control.",
      action_ar: "ابدأ بروتوكول الصدمة الإنتانية فوراً (سوائل وريدية، مزارع دم، مضاد حيوي واسع المدى، رافعات ضغط) وتجنب خفض النبض العنيف.",
    });
  }

  if (isLowSpo2 && isHypotensiveOrShock) {
    add({
      code: "MASSIVE_PE_OR_OBSTRUCTIVE_SHOCK",
      urgency: "CRITICAL",
      title_en: "Suspected Massive Pulmonary Embolism / Obstructive Shock (Hypoxia + Hypotension)",
      title_ar: "اشتباه Massive Pulmonary Embolism أو صدمة انسدادية (نقص أكسجين + هبوط ضغط)",
      reason_en: "Simultaneous hypoxemia and hypotension is a red flag for massive PE, tension pneumothorax, or cardiac tamponade.",
      reason_ar: "تزامن نقص الأكسجين مع هبوط الضغط علامة خطر كبرى لـ Massive Pulmonary Embolism أو استرواح صدري ضاغط أو Cardiac Tamponade.",
      action_en: "High-flow O2, immediate bedside POCUS (RV strain/effusion/lung sliding), and urgent systemic thrombolysis or thrombectomy evaluation.",
      action_ar: "أكسجين عالي التدفق + سونار قلب/صدر فوري (POCUS) لتقييم البطين الأيمن والتامور، وتقييم عاجل لمذيب الجلطة.",
    });
  }

  if (isHighGluc && (isUnstableOrLowBp || isLowSpo2)) {
    add({
      code: "SEVERE_DKA_DECOMPENSATION",
      urgency: "CRITICAL",
      title_en: "Severe DKA / Hyperglycemic Crisis with Hemodynamic or Respiratory Compromise",
      title_ar: "غيبوبة سكر كيتونية شديدة (DKA) مع هبوط ضغط أو نقص أكسجين",
      reason_en: "Hyperglycemia/DKA accompanied by hypotension or hypoxia signals severe volume depletion, acidosis, and life-threatening K+ shifts.",
      reason_ar: "ارتفاع السكر/DKA مع هبوط الضغط أو نقص الأكسجين يعني جفافاً حاداً وحماضاً واضطراباً خطيراً بالبوتاسيوم.",
      action_en: "Immediate isotonic IV fluid resuscitation, stat VBG/K+/lactate, and treat hyperkalemia with IV Calcium before insulin if ECG changes exist.",
      action_ar: "إنعاش فوري بالسوائل الوريدية وتحليل غازات وبوتاسيوم فوري، وإعطاء كالسيوم وريدي قبل الإنسولين لو ظهرت تغيرات بوتاسيوم.",
    });
  }

  // =========================================================================
  // B. LOW BP / HEMODYNAMIC INSTABILITY (Every ECG Combo + Standalone)
  // =========================================================================
  if (isUnstableOrLowBp) {
    let matchedLowBpSpecific = false;

    if (hasTachy) {
      matchedLowBpSpecific = true;
      add({
        code: "UNSTABLE_TACHYARRHYTHMIA",
        urgency: "CRITICAL",
        title_en: hasAfibOrFlutter
          ? (f.bp_status === "low" ? "Unstable Atrial Fibrillation / Flutter with RVR (Hypotension / Shock)" : "Unstable Atrial Fibrillation / Flutter with RVR")
          : (f.bp_status === "low" ? "Hemodynamically Unstable Tachyarrhythmia (Hypotension / Shock)" : "Hemodynamically Unstable Tachyarrhythmia"),
        title_ar: hasAfibOrFlutter
          ? (f.bp_status === "low" ? "رجفان/رفرفة أذينية سريعة غير مستقرة (هبوط ضغط / صدمة)" : "رجفان/رفرفة أذينية سريعة غير مستقرة دورياً")
          : (f.bp_status === "low" ? "تسارع قلب غير مستقر دورياً (هبوط ضغط / صدمة)" : "تسارع قلب غير مستقر دورياً"),
        reason_en: "Hypotension/instability with rapid arrhythmia requires immediate synchronized cardioversion if primary (especially pre-excited AF/WPW), while concurrently treating secondary shock causes.",
        reason_ar: "هبوط الضغط أو عدم الاستقرار مع التسارع القلبي يتطلب صدمة كهربائية متزامنة فورية إذا كان السبب أولياً (خاصة AF مع WPW) مع علاج أي سبب ثانوي للصدمة.",
        action_en: "Prepare immediate synchronized cardioversion; administer IV fluids/vasopressors if secondary shock is suspected.",
        action_ar: "جهّز صدمة كهربائية متزامنة فوراً، مع سوائل وريدية ورافعات ضغط إذا كان هناك سبب ثانوي للصدمة.",
      });
    }
    if (hasBrady) {
      matchedLowBpSpecific = true;
      add({
        code: "UNSTABLE_BRADYARRHYTHMIA",
        urgency: "CRITICAL",
        title_en: "Hemodynamically Unstable Bradycardia / AV Block",
        title_ar: "بطء قلب أو إحصار غير مستقر دورياً (مع هبوط ضغط / صدمة)",
        reason_en: "Symptomatic or hypotensive bradycardia/AV block requires immediate chronotropic therapy or pacing.",
        reason_ar: "Bradycardia أو إحصار التوصيل المصحوب بهبوط ضغط أو عدم استقرار يتطلب تدخلاً فورياً لرفع النبض.",
        action_en: "Give IV Atropine 1 mg (if nodal) and prepare immediate transcutaneous pacing (especially for high-grade/CHB) or dopamine/epinephrine infusion.",
        action_ar: "أعطِ أتروبين 1 مجم وريدياً وجهّز منظم ضربات خارجي فوري (Transcutaneous Pacing) خاصة في الإحصار عالي الدرجة/الكامل.",
      });
    }
    if (hasIschemia && isHypotensiveOrShock) {
      matchedLowBpSpecific = true;
      // Strict territory split: V4R / preload guidance applies ONLY to Inferior STEMI (NOT isolated Posterior STD, NOT Anterior/De Winter, NOT unspecified territory)
      const hasInferiorStemi =
        hasCode("INFERIOR_POSTERIOR_MI", "STEMI_INFERIOR", "RV_STEMI") ||
        f.st_elevation_leads.some((l) => l === "II" || l === "III" || l === "aVF");
      const hasAnteriorOrDeWinter =
        hasCode("ANTERIOR_SEPTAL_MI", "STEMI_ANTERIOR", "LATERAL_MI", "STEMI_LATERAL", "DE_WINTER_STEMI", "DE_WINTER_T_WAVES", "LMCA_OCCLUSION") ||
        f.st_elevation_leads.some((l) => ["V1", "V2", "V3", "V4", "V5", "V6", "I", "aVL"].includes(l));

      if (hasInferiorStemi && !hasAnteriorOrDeWinter) {
        add({
          code: "CARDIOGENIC_SHOCK_OR_RV_MI",
          urgency: "CRITICAL",
          title_en: "Suspected Right Ventricular MI / Cardiogenic Shock (Inferior STEMI + Hypotension)",
          title_ar: "اشتباه جلطة بالبطين الأيمن أو صدمة قلبية (جلطة سفلية + هبوط ضغط)",
          reason_en: "Hypotension with inferior STEMI strongly suggests preload-dependent right ventricular infarction or cardiogenic shock (for education & decision support).",
          reason_ar: "هبوط الضغط مع جلطة سفلية يرجّح جلطة بالبطين الأيمن أو صدمة قلبية (للتعليم الطبي ودعم القرار).",
          action_en: "Educational reference: obtain right-sided V4R lead, avoid nitrates/morphine if RV MI is confirmed, assess lungs before cautious preload support, and escalate for urgent reperfusion.",
          action_ar: "مرجع تعليمي: اطلب وصلة V4R، تجنب النيترات والمورفين عند تأكيد RV MI، قيّم الصدر قبل أي سوائل، وصعّد للقسطرة الطارئة.",
        });
      } else if (hasAnteriorOrDeWinter) {
        add({
          code: "CARDIOGENIC_SHOCK_LV_ISCHEMIA",
          urgency: "CRITICAL",
          title_en: "Suspected Cardiogenic Shock (Anterior / LAD / LV Pump Failure)",
          title_ar: "اشتباه صدمة قلبية (إسكيميا أمامية / فشل ضخ البطين الأيسر)",
          reason_en: "Hypotension with anterior/lateral/De Winter ischemia indicates LV pump-failure cardiogenic shock — do NOT assume RV infarction (for education & decision support).",
          reason_ar: "هبوط الضغط مع إسكيميا أمامية أو نمط De Winter يشير لصدمة قلبية من فشل البطين الأيسر وليس RV MI (للتعليم الطبي ودعم القرار).",
          action_en: "Educational reference: immediate senior/Cath Lab escalation, assess lungs/POCUS for pulmonary edema (avoid indiscriminate fluid boluses), and consider early vasopressor support per local protocol.",
          action_ar: "مرجع تعليمي: تصعيد فوري للقسطرة والعناية، فحص الرئة/الإيكو لاستبعاد الارتشاح الرئوي (تجنب السوائل العشوائية)، وتقييم رافع ضغط حسب البروتوكول.",
        });
      } else {
        add({
          code: "CARDIOGENIC_SHOCK_UNSPECIFIED",
          urgency: "CRITICAL",
          title_en: "Suspected Shock with Acute Ischemia (Territory Unspecified) — Escalate Immediately",
          title_ar: "اشتباه صدمة مع إسكيميا حادة (منطقة غير محددة) — تصعيد فوري",
          reason_en: "Hypotension with acute ischemia of unspecified territory requires immediate bedside clinician verification before territory-specific therapy.",
          reason_ar: "هبوط الضغط مع إسكيميا غير محددة المنطقة يتطلب تقييماً سريرياً فورياً للـ 12 مسرى قبل أي توصية علاجية مخصصة.",
          action_en: "Escalate immediately to senior clinician/resuscitation team and verify exact 12-lead ischemic territory and pulmonary exam directly.",
          action_ar: "صعّد الحالة فوراً للطبيب المختص/فريق الطوارئ وتحقق يدوياً من منطقة الإسكيميا وفحص الصدر.",
        });
      }
    }
    if (hasPericarditisOrLowVolt && isHypotensiveOrShock) {
      matchedLowBpSpecific = true;
      add({
        code: "OBSTRUCTIVE_SHOCK_TAMPONADE",
        urgency: "CRITICAL",
        title_en: "Suspected Cardiac Tamponade (Hypotension + Low Voltage/Pericarditis)",
        title_ar: "اشتباه اندحاس قلبي حاد (هبوط ضغط + انخفاض جهد / التهاب تامور)",
        reason_en: "Low BP with low QRS voltage or pericarditis pattern strongly suggests pericardial effusion with tamponade physiology.",
        reason_ar: "هبوط الضغط مع انخفاض جهد QRS أو Pericarditis يرجّح بشدة وجود انصباب تاموري ضاغط (Tamponade).",
        action_en: "Perform immediate bedside echo (POCUS) and prepare urgent pericardiocentesis; give IV fluids as a bridge.",
        action_ar: "اعمل إيكو طوارئ فوري (POCUS) وجهّز لبزل التامور العاجل مع سوائل وريدية كجسر مؤقت.",
      });
    }
    if (!matchedLowBpSpecific && isHypotensiveOrShock) {
      add({
        code: "SHOCK_OR_HYPOTENSION_STANDALONE",
        urgency: "CRITICAL",
        title_en: "Hypotension / Hemodynamic Instability — Immediate Shock Evaluation",
        title_ar: "هبوط ضغط / عدم استقرار دوري — تقييم فوري لسبب الصدمة",
        reason_en: "Even without a specific diagnostic ECG pattern yet, hypotension/instability demands immediate shock workup and serial ECGs.",
        reason_ar: "حتى مع عدم اكتمال نمط ECG محدد، هبوط الضغط أو عدم الاستقرار يستوجب تقييم الصدمة فوراً مع إعادة التخطيط دورياً.",
        action_en: "Establish IV access, start resuscitation, perform bedside POCUS (heart/IVC/lungs/FAST), and obtain serial ECGs & troponin/lactate.",
        action_ar: "ركّب خطين وريديين وابدأ الإنعاش مع سونار طوارئ (POCUS) وإعادة تخطيط القلب وتحليل لاكتات وتروبونين.",
      });
    }
  }

  // =========================================================================
  // C. HIGH BLOOD PRESSURE (Every ECG Combo + Standalone)
  // =========================================================================
  if (isHighBp) {
    let matchedHighBp = false;
    if (hasIschemia || f.chest_pain_or_shock) {
      matchedHighBp = true;
      add({
        code: "HYPERTENSIVE_ACS_OR_DISSECTION",
        urgency: "CRITICAL",
        title_en: "Severe Hypertension with Chest Pain/Ischemia — Rule Out Aortic Dissection",
        title_ar: "ارتفاع ضغط مع ألم صدري/إقفار — استبعد تسلخ الشريان الأورطي أولاً",
        reason_en: "Marked hypertension with chest pain or ST changes can reflect ACS or acute aortic dissection extending into a coronary ostium.",
        reason_ar: "ارتفاع الضغط مع ألم الصدر أو تغيرات ST قد يكون جلطة تاجية أو تسلخاً في الشريان الأورطي محاكياً للجلطة.",
        action_en: "Check bilateral arm BPs, pulse deficits, and tearing back pain before anticoagulants/thrombolytics; control BP/HR carefully.",
        action_ar: "قِس الضغط في الذراعين وتأكد من عدم وجود ألم ممزق بالظهر قبل إعطاء مسيلات أو مذيب جلطة.",
      });
    }
    if (hasLvh) {
      matchedHighBp = true;
      add({
        code: "HYPERTENSIVE_LVH_STRAIN",
        urgency: "URGENT",
        title_en: "Hypertensive Heart Disease / LVH Strain Pattern",
        title_ar: "تضخم بطين أيسر مع إجهاد بسبب ارتفاع ضغط الدم (LVH Strain)",
        reason_en: "Chronic or severe hypertension causes LVH voltage and secondary ST-T strain in lateral leads that mimics NSTEMI.",
        reason_ar: "ارتفاع الضغط يسبب تضخم البطين الأيسر وتغيرات ST-T ثانوية في الوصلات الجانبية تحاكي الإقفار الحاد.",
        action_en: "Compare with prior ECGs, check serial troponins if symptomatic, and evaluate for hypertensive end-organ damage.",
        action_ar: "قارن بتخطيط سابق واطلب تروبونين متسلسل عند وجود أعراض، مع تقييم تأثير الضغط على الأعضاء المستهدفة.",
      });
    }
    if (hasBrady) {
      matchedHighBp = true;
      add({
        code: "CUSHING_REFLEX_OR_DRUG_EFFECT",
        urgency: "URGENT",
        title_en: "Hypertension + Bradycardia — Check Cushing's Reflex (High ICP) or Nodal Agents",
        title_ar: "ارتفاع ضغط مع بطء قلب — افحص ارتفاع ضغط المخ (Cushing) أو أدوية الضغط",
        reason_en: "Hypertension paired with bradycardia is a classic warning for raised intracranial pressure (Cushing's triad) or beta-blocker/alpha-agonist effect.",
        reason_ar: "اجتماع ارتفاع الضغط مع Bradycardia علامة تحذير لارتفاع ضغط الجمجمة (منعكس كوشينج) أو تأثير حاصرات بيتا.",
        action_en: "Perform immediate neurological exam (GCS, pupils) and review antihypertensive/nodal-blocking medications.",
        action_ar: "اعمل فحصاً عصبياً فورياً (درجة الوعي وحدقة العين) وراجع أدوية الضغط والقلب.",
      });
    }
    if (!matchedHighBp) {
      add({
        code: "HYPERTENSION_STANDALONE",
        urgency: "ABNORMAL",
        title_en: "Elevated Blood Pressure — Assess End-Organ Risk & Baseline LVH",
        title_ar: "ارتفاع ضغط دم — قيّم خطورة الأعضاء المستهدفة وتضخم البطين",
        reason_en: "Elevated BP increases myocardial oxygen demand and predisposes to LVH, AFib, and demand ischemia.",
        reason_ar: "ارتفاع الضغط يزيد حمل القلب ويهيئ لتضخم البطين والرجفان الأذيني والإقفار.",
        action_en: "Screen for hypertensive emergency symptoms (neurologic, chest pain, dyspnea, renal) and avoid abrupt BP drops if asymptomatic.",
        action_ar: "تأكد من غياب أعراض طوارئ الضغط وتجنب خفض الضغط بشكل مفاجئ وعنيف إذا كان المريض بدون أعراض.",
      });
    }
  }

  // =========================================================================
  // D. LOW SpO2 / HYPOXIA (Every ECG Combo + Standalone)
  // =========================================================================
  if (isLowSpo2) {
    let matchedHypoxia = false;
    if (hasTachy || hasRbbbOrStrain) {
      matchedHypoxia = true;
      add({
        code: "PE_SUSPECTED_HYPOXIA",
        urgency: "URGENT",
        title_en: "Suspected Acute Pulmonary Embolism (Hypoxia + Tachycardia / RV Strain)",
        title_ar: "اشتباه جلطة رئوية حادة (نقص أكسجين + تسارع أو إجهاد بطين أيمن)",
        reason_en: "SpO2 <92% combined with tachycardia, AFib, RBBB, or anterior TWI strongly elevates clinical probability of PE.",
        reason_ar: "انخفاض الأكسجين (<92%) مع التسارع أو الرجفان الأذيني أو RBBB أو انقلاب T يرفع بقوة احتمالية الجلطة الرئوية.",
        action_en: "Administer supplemental O2, calculate Wells score, order D-dimer or CTPA, and evaluate for anticoagulation.",
        action_ar: "أعطِ أكسجين فوراً، احسب Wells Score، واطلب D-dimer أو أشعة مقطعية بالصبغة على شرايين الرئة (CTPA).",
      });
    }
    if (hasIschemia || f.chest_pain_or_shock) {
      matchedHypoxia = true;
      add({
        code: "ACUTE_PULMONARY_EDEMA_OR_ACS",
        urgency: "CRITICAL",
        title_en: "Hypoxia with Acute Ischemia / Dyspnea — Suspect Cardiogenic Pulmonary Edema",
        title_ar: "نقص أكسجين مع إقفار/ضيق نفس — اشتباه وذمة رئوية قلبية حادة",
        reason_en: "Hypoxemia during acute ischemia suggests acute LV failure / pulmonary edema worsening myocardial oxygen supply.",
        reason_ar: "نقص الأكسجين مع الإقفار الحاد يرجّح فشلاً حاداً بالبطين الأيسر ووذمة رئوية تزيد Ischemia.",
        action_en: "Give O2 / NIV (CPAP/BiPAP), sit patient upright, check lung ultrasound/CXR, and consider diuretics/nitrates if BP permits.",
        action_ar: "أعطِ أكسجين أو تنفساً غير تداخلي (CPAP/BiPAP) واجلس المريض مع تقييم السوائل ومدرات البول حسب الضغط.",
      });
    }
    if (!matchedHypoxia) {
      add({
        code: "HYPOXIA_STANDALONE",
        urgency: "URGENT",
        title_en: "Hypoxemia (SpO2 <92%) — Treat Oxygenation & Search Secondary Cardiopulmonary Cause",
        title_ar: "نقص أكسجين بالدم (<92%) — عالج الأكسجة وابحث عن السبب القلبي الرئوي",
        reason_en: "Hypoxia itself provokes arrhythmias (AFib, MAT, ectopy) and demand ischemia even before classic ECG signs appear.",
        reason_ar: "نقص الأكسجين وحده يثير اضطرابات النظم ونقص التروية الثانوي حتى قبل ظهور علامات ECG كاملة.",
        action_en: "Administer supplemental O2 immediately and evaluate for PE, CHF/pulmonary edema, pneumonia, or COPD exacerbation.",
        action_ar: "أعطِ أكسجين فوراً وقيّم احتمالات الجلطة الرئوية أو هبوط القلب أو الالتهاب الرئوي أو تفاقم COPD.",
      });
    }
  }

  // =========================================================================
  // E. FEVER & HYPOTHERMIA (Every ECG Combo + Standalone)
  // =========================================================================
  if (isFever) {
    let matchedFever = false;
    if (hasBrugada) {
      matchedFever = true;
      add({
        code: "FEVER_INDUCED_BRUGADA",
        urgency: "URGENT",
        title_en: "Fever-Unmasked Brugada Pattern (High Arrhythmic Risk)",
        title_ar: "نمط بروجدا مُستثار بالحمى (خطر اضطراب نظم بطيني)",
        reason_en: "Fever impairs mutant SCN5A sodium channels, unmasking Type 1 Brugada and triggering polymorphic VT/VF.",
        reason_ar: "الحمى تثبّط قنوات الصوديوم وتظهر نمط بروجدا وقد تثير رجفاناً بطينياً خطيراً.",
        action_en: "Give aggressive antipyretics immediately (acetaminophen/cooling), place on telemetry, and avoid sodium-channel blockers.",
        action_ar: "اخفض الحرارة بقوة وفوراً مع مراقبة مستمرة وتجنب أدوية Sodium-Channel Blockers.",
      });
    }
    if (hasAfibOrFlutter || hasTachy) {
      matchedFever = true;
      add({
        code: "SECONDARY_AFIB_OR_TACHY_FEVER",
        urgency: "URGENT",
        title_en: "Fever-Driven Secondary Tachycardia / AFib (Treat Underlying Infection First)",
        title_ar: "تسارع قلب / رجفان أذيني ثانوي بسبب الحمى (عالج العدوى أولاً)",
        reason_en: "Per EM Cases / CAEP AFib guidelines, secondary AFib/tachycardia from fever/sepsis has 3x higher mortality; aggressive rate control can destabilize the patient.",
        reason_ar: "وفق إرشادات طوارئ الرجفان الأذيني (AFIB Checklist)، التسارع الثانوي للحمى/الإنتان يحمل خطورة أعلى 3 أضعاف — عالج السبب أولاً قبل خفض النبض العنيف.",
        action_en: "Give antipyretics, IV fluids, and infectious workup/antibiotics; reassess heart rate after fever and volume are treated.",
        action_ar: "أعطِ خافض حرارة وسوائل وريدية وفحص عدوى/مضاد حيوي وأعد تقييم النبض بعد تحسن الحرارة والسوائل.",
      });
    }
    if (hasPericarditisOrLowVolt) {
      matchedFever = true;
      add({
        code: "INFECTIOUS_PERICARDITIS_MYOCARDITIS",
        urgency: "URGENT",
        title_en: "Suspected Acute Infectious Pericarditis / Myopericarditis",
        title_ar: "اشتباه التهاب تامور حاد أو التهاب عضلة القلب (Pericarditis / Myocarditis)",
        reason_en: "Fever paired with diffuse ST elevation or PR depression strongly points to acute infectious/viral pericarditis or myopericarditis.",
        reason_ar: "الحمى مع ارتفاع ST المنتشر أو انخفاض PR ترجّح Pericarditis أو عضلة القلب الفيروسي/البكتيري.",
        action_en: "Check troponin, CRP/ESR, and bedside echo for pericardial effusion; consider NSAID + colchicine if pure pericarditis.",
        action_ar: "اطلب تروبونين و CRP وإيكو للتأكد من عدم وجود انصباب تاموري أو إصابة لعضلة القلب.",
      });
    }
    if (hasAvBlock) {
      matchedFever = true;
      add({
        code: "FEVER_NEW_AV_BLOCK_ENDOCARDITIS",
        urgency: "URGENT",
        title_en: "Fever + AV Block — Rule Out Infective Endocarditis (Root Abscess) / Myocarditis / Lyme",
        title_ar: "حمى مع Atrioventricular Block (AV Block) — استبعد التهاب شغاف القلب أو عضلة القلب",
        reason_en: "New AV conduction block in a febrile patient is a high-risk sign for perivalvular abscess in infective endocarditis, myocarditis, or Lyme carditis.",
        reason_ar: "ظهور إحصار AV مع حمى علامة مهمة لاحتمال خراج صمامي في التهاب الشغاف أو التهاب عضلة القلب.",
        action_en: "Obtain blood cultures, urgent echocardiography, telemetry monitoring, and infectious disease/cardiology consult.",
        action_ar: "اسحب مزارع دم واطلب إيكو عاجل مع مراقبة قلب مستمرة واستشارة قلب ومعدية.",
      });
    }
    if (!matchedFever) {
      add({
        code: "FEVER_STANDALONE",
        urgency: "ABNORMAL",
        title_en: "Fever (≥38°C) — Secondary Cardiac Demand & Channelopathy Trigger",
        title_ar: "حمى (≥38°م) — عامل إجهاد قلبي ثانوي قد يكشف اضطرابات نظم",
        reason_en: "Fever elevates heart rate (~10 bpm per °C) and can unmask Brugada or provoke secondary arrhythmias.",
        reason_ar: "الحمى ترفع معدل النبض وتزيد احتياج العضلة للأكسجين وقد تكشف متلازمات كهربائية كامنة.",
        action_en: "Administer antipyretics, evaluate source of infection, and repeat ECG once afebrile if borderline findings exist.",
        action_ar: "أعطِ خافض حرارة وابحث عن مصدر العدوى وأعد التخطيط بعد هبوط الحرارة إذا وجدت تغيرات حدّية.",
      });
    }
  }

  if (isHypothermia) {
    add({
      code: "HYPOTHERMIA_ECG_PATTERN",
      urgency: "URGENT",
      title_en: hasBrady || hasLongQt || f.osborn_j_waves
        ? "Hypothermia-Related ECG Changes (Bradycardia / Osborn J-Waves / QT Prolongation)"
        : "Hypothermia (<35°C) — High Risk of Osborn Waves, Bradycardia & VF",
      title_ar: hasBrady || hasLongQt || f.osborn_j_waves
        ? "تغيرات تخطيط القلب بسبب انخفاض الحرارة الشديد (Hypothermia)"
        : "انخفاض حرارة الجسم (<35°م) — خطر بطء قلب وموجات Osborn وـ Ventricular Fibrillation (VF)",
      reason_en: "Core hypothermia (<35°C) slows conduction, prolongs PR/QRS/QT, produces Osborn J-waves, and makes the myocardium highly irritable to VF.",
      reason_ar: "انخفاض الحرارة (<35°م) يبطئ التوصيل ويطيل الفواصل ويظهر موجات Osborn ويجعل عضلة القلب شديدة التهيج للرجفان البطيني.",
      action_en: "Initiate active core rewarming and gentle handling; avoid unnecessary pacing or repeated shocks until core temp rises >30°C.",
      action_ar: "ابدأ التدفئة التدريجية الفورية مع التعامل اللطيف جداً وتجنب منظم الضربات غير الضروري.",
    });
  }

  // =========================================================================
  // F. BLOOD GLUCOSE ABNORMALITIES (High/DKA & Low — Every Combo + Standalone)
  // =========================================================================
  if (isHighGluc) {
    let matchedHighGluc = false;
    if (hasPeakedOrHyperK || hasIschemia) {
      matchedHighGluc = true;
      add({
        code: "DKA_HYPERKALEMIA_PSEUDO_STEMI",
        urgency: "CRITICAL",
        title_en: "Hyperglycemia / DKA with Repolarization or QRS Changes — Rule Out Hyperkalemia",
        title_ar: "ارتفاع سكر / DKA مع تغيرات موجات — استبعد ارتفاع البوتاسيوم فوراً",
        reason_en: "DKA causes severe transcellular K+ shifts producing peaked T waves, wide QRS, or Brugada/STEMI-like ST elevation.",
        reason_ar: "غيبوبة السكر الكيتونية تسبب ارتفاعاً خطيراً في البوتاسيوم يظهر كـ Peaked T أو توسع QRS أو ارتفاع ST محاكٍ للجلطة.",
        action_en: "Check stat K+ and VBG; give IV Calcium Gluconate FIRST for cardiac membrane protection before starting insulin.",
        action_ar: "اطلب بوتاسيوم وغازات دم فوراً، وأعطِ كالسيوم جلوكونات وريدياً أولاً لحماية القلب قبل بدء الإنسولين.",
      });
    }
    if (hasTachy) {
      matchedHighGluc = true;
      add({
        code: "DKA_SECONDARY_TACHYARRHYTHMIA",
        urgency: "URGENT",
        title_en: "Secondary Tachycardia / AFib Driven by Hyperglycemia / DKA",
        title_ar: "تسارع قلب / رجفان أذيني ثانوي لارتفاع السكر / DKA",
        reason_en: "Osmotic diuresis, dehydration, and acidosis in DKA drive secondary tachycardia or AFib; rate control alone is harmful.",
        reason_ar: "الجفاف الشديد والحماض في DKA يسببان تسارعاً أو رجفاناً أذينياً ثانوياً؛ العلاج الأساسي هو السوائل والإنسولين لا خفض النبض.",
        action_en: "Start IV isotonic fluids, check VBG/ketones/K+, and initiate DKA protocol; reassess rhythm after volume resuscitation.",
        action_ar: "ابدأ السوائل الوريدية وتحاليل DKA والبوتاسيوم، وأعد تقييم الإيقاع بعد تعويض السوائل.",
      });
    }
    if (!matchedHighGluc) {
      add({
        code: "HYPERGLYCEMIA_STANDALONE",
        urgency: "URGENT",
        title_en: "Hyperglycemia / Suspected DKA — Check Electrolytes (K+/Mg2+) & Silent ACS",
        title_ar: "ارتفاع سكر الدم / اشتباه DKA — افحص البوتاسيوم والجلطة الصامتة",
        reason_en: "Hyperglycemia/DKA alters potassium rapidly and diabetic patients frequently present with silent or atypical myocardial ischemia.",
        reason_ar: "ارتفاع السكر يغيّر مستوى البوتاسيوم بسرعة، كما أن مرضى السكر معرضون للجلطات الصامتة بدون ألم صدري كلاسيكي.",
        action_en: "Check serum K+, Mg2+, VBG/ketones, and troponin if any atypical dyspnea, fatigue, or diaphoresis is present.",
        action_ar: "افحص البوتاسيوم والمغنيسيوم وغازات الدم/الكيتون، والتروبونين عند وجود أي نهجان أو عرق أو إعياء غير مفسر.",
      });
    }
  }

  if (isLowGluc) {
    add({
      code: hasLongQt || hasTachy || hasIschemia ? "HYPOGLYCEMIA_ARRHYTHMIA_QT_RISK" : "HYPOGLYCEMIA_IMMEDIATE_TREATMENT",
      urgency: hasLongQt || hasTachy || hasIschemia ? "CRITICAL" : "URGENT",
      title_en: hasLongQt || hasTachy || hasIschemia
        ? "Hypoglycemia-Induced Arrhythmia / QT Prolongation / Demand Ischemia"
        : "Acute Hypoglycemia — Immediate Glucose Correction Required",
      title_ar: hasLongQt || hasTachy || hasIschemia
        ? "هبوط سكر حاد مسبّب لاضطراب النظم / Prolonged QTc (Long QT) / إقفار ثانوي"
        : "هبوط سكر حاد بالدم — يتطلب تصحيحاً فورياً بالجلوكوز",
      reason_en: "Acute hypoglycemia triggers massive catecholamine release and intracellular K+ shift, causing tachycardia, ST-T shifts, and dangerous QT prolongation.",
      reason_ar: "هبوط السكر الحاد يطلق أدرينالين كثيفاً ويدخل البوتاسيوم للخلايا مما يسبب تسارعاً وتغيرات ST-T وإطالة QT خطيرة.",
      action_en: "Administer IV Dextrose (D50W/D10W) or oral glucose immediately, recheck capillary glucose in 15 min, and repeat ECG after normoglycemia.",
      action_ar: "أعطِ جلوكوز وريدي أو فموي فوراً، أعد قياس السكر بعد 15 دقيقة، وأعد تخطيط القلب بعد عودة السكر للطبيعي.",
    });
  }

  // =========================================================================
  // G. SECONDARY AFIB TRIGGER FROM SYMPTOMS (Dehydration/Bleed/Pleuritic Pain)
  // =========================================================================
  if (hasAfibOrFlutter && f.pleuritic_or_dehydration_or_bleed) {
    add({
      code: "SECONDARY_AFIB_RVR",
      urgency: "URGENT",
      title_en: "Secondary Atrial Fibrillation / Flutter (Dehydration, Bleeding, or Pleuritic/PE Trigger)",
      title_ar: "رجفان أو رفرفة أذينية ثانوية (جفاف / نزيف / ألم جنبي)",
      reason_en: "Per EM Cases / CAEP AFIB Checklist, secondary AFib carries 3x higher mortality; prioritize treating hypovolemia, bleeding, or PE before aggressive rate/rhythm control.",
      reason_ar: "وفق بروتوكول طوارئ الرجفان الأذيني (AFIB Checklist)، الرجفان الثانوي أخطر بـ 3 أضعاف — عالج الجفاف أو النزيف أو الجلطة الرئوية أولاً.",
      action_en: "Treat the underlying trigger (IV fluids, CBC/coags, D-dimer/CTPA if pleuritic) and avoid aggressive AV nodal blockade until volume/cause is stabilized.",
      action_ar: "عالج السبب الأساسي أولاً (سوائل وريدية، صورة دم، فحص جلطة رئوية عند الألم الجنبي) وتجنب خفض النبض العنيف قبل الاستقرار.",
    });
  }

  // =========================================================================
  // H. CLINICAL ACUITY LINKAGE (Acute <48h / Subacute 2d-2w / Chronic >2w)
  // =========================================================================
  const onset = f.symptom_onset ?? "acute";
  if (hasAfibOrFlutter && onset === "chronic") {
    add({
      code: "CHRONIC_AFIB_RATE_ANTICOAG",
      urgency: "ABNORMAL",
      title_en: "Chronic / Persistent AFib (>48h) — Rate Control & Anticoagulation First",
      title_ar: "رجفان أذيني مزمن (>48 ساعة) — أولوية التحكم بالسرعة ومضادات التجلط",
      reason_en: "Chronic or >48h AFib carries high thromboembolic stroke risk with unprepared cardioversion.",
      reason_ar: "الرجفان الأذيني المزمن أو الممتد >48 ساعة يحمل خطر جلطة دماغية مرتفعاً عند الصدمة الكهربائية غير المحضّرة.",
      action_en: "Prioritize rate control & CHA2DS2-VASc anticoagulation; defer elective cardioversion until >=3 weeks anticoagulation or negative TEE (unless hemodynamically unstable).",
      action_ar: "أولوية للتحكم بالسرعة وتقييم CHA2DS2-VASc ومضادات التجلط؛ تجنب الصدمة الاختيارية قبل 3 أسابيع مضاد تجلط أو إيكو عبر المريء (إلا عند عدم الاستقرار).",
    });
  } else if (hasAfibOrFlutter && onset === "acute" && !isUnstableOrLowBp) {
    add({
      code: "ACUTE_AFIB_RHYTHM_WINDOW",
      urgency: "URGENT",
      title_en: "Acute-Onset AFib (<48h) — Rhythm vs Rate Control Window",
      title_ar: "رجفان أذيني حاد البداية (<48 ساعة) — نافذة إعادة النظم",
      reason_en: "Confirmed onset <48h opens early pharmacologic or electrical rhythm-control options after ruling out secondary causes.",
      reason_ar: "البداية المؤكدة خلال <48 ساعة تتيح خيار إعادة النظم الدوائي أو الكهربائي بعد استبعاد الأسباب الثانوية (عدوى/PE/جفاف).",
      action_en: "Screen for secondary triggers (sepsis, PE, hypovolemia, hyperthyroidism); evaluate early rhythm vs rate control & anticoagulation per CHA2DS2-VASc.",
      action_ar: "استبعد الأسباب الثانوية أولاً، ثم قيّم خيار إعادة النظم أو التحكم بالسرعة مع مضاد التجلط حسب CHA2DS2-VASc.",
    });
  }
  if (hasIschemia && onset === "chronic") {
    add({
      code: "CHRONIC_ISCHEMIA_COMPARE_PRIOR",
      urgency: "ABNORMAL",
      title_en: "Chronic Presentation (>2w) — Compare Prior ECG (Possible Old Infarct / LV Aneurysm)",
      title_ar: "أعراض مزمنة (>أسبوعين) — قارن بتخطيط سابق (احتمال جلطة قديمة / أم دم)",
      reason_en: "Persistent ST/Q/T changes in a chronic presentation may represent prior myocardial infarction or LV aneurysm rather than acute occlusion.",
      reason_ar: "تغيرات ST/Q/T المستمرة مع أعراض مزمنة قد تمثل جلطة قلبية قديمة أو تمدداً بطينياً وليست انسداداً حاداً.",
      action_en: "Compare immediately with baseline ECG and obtain serial hs-Troponin & bedside Echo before emergent reperfusion.",
      action_ar: "قارن فوراً مع تخطيط سابق واطلب تروبونين متسلسل وإيكو قبل تفعيل القسطرة الطارئة.",
    });
  } else if ((hasIschemia || hasAfibOrFlutter) && onset === "subacute") {
    add({
      code: "SUBACUTE_PRESENTATION_WORKUP",
      urgency: "ABNORMAL",
      title_en: "Subacute Course (2d–2w) — Evolving Ischemia / Arrhythmia Workup",
      title_ar: "مسار تحت حاد (أيام–أسبوعين) — تقييم تغيرات متطورة",
      reason_en: "Subacute presentations require serial ECGs, troponin trend, and structural echo assessment to distinguish evolving ACS/myocarditis from chronic baseline.",
      reason_ar: "الحالات تحت الحادة تتطلب تخطيطات متسلسلة وتروبونين وإيكو للتفريق بين تطور إقفاري/التهاب عضلة القلب والنمط المزمن.",
      action_en: "Compare with prior ECG, check serial hs-Troponin, inflammatory markers, and schedule echocardiography.",
      action_ar: "قارن بتخطيط سابق، افحص التروبونين المتسلسل ومؤشرات الالتهاب، ورتّب فحص إيكو.",
    });
  }


  // =========================================================================
  // D. 9-RULE SYNCOPE CONTEXT OVERRIDE (Gated behind SYNCOPE_OVERRIDE_ENABLED)
  // =========================================================================
  if (isSyncopeOverrideEnabled() && f.syncope_or_family_scd) {
    const hasHighGradeAvb = hasCode("COMPLETE_HEART_BLOCK", "HIGH_GRADE_AV_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "MOBITZ_II_AV_BLOCK");
    const hasTrifascicular =
      hasCode("TRIFASCICULAR_BLOCK", "TRIFASCICULAR_PATTERN") ||
      (hasCode("RBBB", "COMPLETE_RBBB") && hasCode("LAFB", "LPFB", "LAFB_LPFB", "FASCICULAR_BLOCK") && hasCode("FIRST_DEGREE_AV_BLOCK"));
    const hasVtTdp = hasCode("VENTRICULAR_TACHYCARDIA", "TORSADES_DE_POINTES", "VENTRICULAR_FIBRILLATION") || Boolean(f.polymorphic_vt);
    const hasWpw = hasCode("WPW_PATTERN", "WPW_PREEXCITATION");
    const hasPreExcitedAf = hasCode("PRE_EXCITED_AFIB", "PREEXCITED_AF");
    const hasLongQtCrit = hasCode("LONG_QT_CRITICAL", "TORSADES_DE_POINTES");
    const hasSevereBrady = f.hr_bpm != null && Number.isFinite(f.hr_bpm) && f.hr_bpm < 40;
    const hasBenignAvb = hasCode("FIRST_DEGREE_AV_BLOCK", "MOBITZ_I_AV_BLOCK");
    const nsrAiProb = (f.ai_predictions || []).find((p) => p.code === "NORMAL_SINUS_RHYTHM" || p.label === "NORMAL_SINUS_RHYTHM")?.prob ?? null;
    const isHighConfNormal = ruleCodes.has("NORMAL_SINUS_RHYTHM") || (nsrAiProb !== null && nsrAiProb >= 0.75);
    const hasNormalEcg = hasCode("NORMAL_SINUS_RHYTHM") && isHighConfNormal && !hasIschemia && !hasHighGradeAvb && !hasBrugada && !hasLongQt && !hasVtTdp && !hasWpw;
    const isLowConfNormalOnly = hasCode("NORMAL_SINUS_RHYTHM") && !isHighConfNormal && !hasIschemia && !hasHighGradeAvb && !hasBrugada && !hasLongQt && !hasVtTdp && !hasWpw;
    const hasBenignOnly =
      !hasIschemia && !hasHighGradeAvb && !hasBrugada && !hasLongQtCrit && !hasVtTdp && !hasWpw && !hasSevereBrady &&
      (Boolean(f.early_repolarization) || hasLvh || (f.hr_bpm != null && f.hr_bpm >= 50 && f.hr_bpm < 60));

    // Guard: never escalate blindly when ECG has zero readable signal/measurements
    const hasAnyReadableEcg = ruleCodes.size > 0 || aiCodes.size > 0 || f.hr_bpm != null;

    if (!hasAnyReadableEcg || isLowConfNormalOnly) {
      add({
        code: "SYNCOPE_NEEDS_ECG_VERIFICATION",
        urgency: "URGENT",
        title_en: "Syncope Reported — ECG Measurements Required Before Risk Stratification",
        title_ar: "إغماء مُبلَّغ عنه — يلزم التحقق من قياسات تخطيط القلب قبل التصنيف",
        reason_en: "Syncope cannot be safely stratified without verified rhythm/interval data (HR, PR, QRS, QTc).",
        reason_ar: "لا يمكن تصنيف خطورة الإغماء بأمان بدون التحقق من النظم وقياسات HR/PR/QRS/QTc.",
        action_en: "Verify 12-lead ECG intervals manually, keep patient on telemetry, and check orthostatic vitals.",
        action_ar: "تحقق يدوياً من قياسات تخطيط القلب، أبقِ المريض على المونيتور، وقس الضغط الوضعي.",
      });
    } else if (hasBrugada) {
      // Rule 1: Syncope + Brugada Type 1 -> CRITICAL
      add({
        code: "SYNCOPE_BRUGADA_CRITICAL",
        urgency: "CRITICAL",
        title_en: "Arrhythmogenic Syncope with Brugada Pattern (High SCD Risk)",
        title_ar: "إغماء اضطرابي مع نمط بروغادا (خطر موت قلبي مفاجئ مرتفع)",
        reason_en: "Syncope with Brugada pattern carries high risk of polymorphic VT/VF and sudden cardiac death.",
        reason_ar: "اجتماع الإغماء مع نمط بروغادا يحمل خطراً عالياً لحدوث تسارع بطيني خبيث وموت قلبي مفاجئ.",
        action_en: "Immediate continuous cardiac monitoring, emergent EP consultation (ICD evaluation), treat fever aggressively, avoid sodium-channel blockers.",
        action_ar: "مراقبة قلبية فورية، استشارة كهرباء قلب عاجلة لتقييم جهاز ICD، خفض أي حرارة فوراً، وتجنب Sodium-Channel Blockers.",
      });
    } else if (hasLongQtCrit) {
      // Rule 2: Syncope + Long QT Critical (QTc >= 500) -> CRITICAL
      add({
        code: "SYNCOPE_LONG_QT_CRITICAL",
        urgency: "CRITICAL",
        title_en: "Syncope with Critical QTc Prolongation (Imminent Torsades Risk)",
        title_ar: "إغماء مع تطاول حرج في QTc (خطر تورساد وشيك)",
        reason_en: "Syncope with QTc >= 500ms suggests self-terminating Torsades de Pointes.",
        reason_ar: "الإغماء مع Prolonged QTc (Long QT) >= 500ms يرجّح نوبات تورساد دي بوانت عابرة قابلة للتكرار.",
        action_en: "Immediate IV Magnesium Sulfate 2g, correct K+ (>4.0) and Mg2+, stop all QT-prolonging drugs, continuous telemetry.",
        action_ar: "أعطِ مغنيسيوم وريدي 2 جم فوراً، صحح البوتاسيوم والمغنيسيوم، أوقف جميع الأدوية المطيلة للـ QT، مع مراقبة مستمرة.",
      });
    } else if (hasHighGradeAvb) {
      // Rule 3: Syncope + CHB / Mobitz II -> CRITICAL
      add({
        code: "SYNCOPE_HIGH_GRADE_AVB_CRITICAL",
        urgency: "CRITICAL",
        title_en: "Stokes-Adams Syncope with High-Grade / Complete AV Block",
        title_ar: "إغماء ستوكس-آدامز مع إحصار أذيني بطيني عالي الدرجة / تام",
        reason_en: "Syncope paired with Mobitz II or 3rd-degree AV block indicates intermittent ventricular standstill.",
        reason_ar: "اجتماع الإغماء مع إحصار موبيتز 2 أو الإحصار التام يعني توقفاً بطينياً متقطعاً يهدد الحياة.",
        action_en: "Apply transcutaneous pacing pads immediately, prepare transvenous/permanent pacemaker, continuous monitoring.",
        action_ar: "جهّز ألواح التنظيم القلبي الخارجي فوراً وحضّر لمنظم ضربات وريدي/دائم مع مراقبة مستمرة.",
      });
    } else if (hasTrifascicular) {
      // Rule 4: Syncope + Trifascicular Pattern -> CRITICAL
      add({
        code: "SYNCOPE_TRIFASCICULAR_CRITICAL",
        urgency: "CRITICAL",
        title_en: "Syncope with Trifascicular Block Pattern (Impending Complete Heart Block)",
        title_ar: "إغماء مع نمط إحصار ثلاثي الحزم (تطور وشيك لإحصار تام)",
        reason_en: "Syncope with RBBB + fascicular block + 1st-degree AVB strongly suggests paroxysmal complete heart block (Stokes-Adams).",
        reason_ar: "الإغماء مع RBBB وإحصار حزمي وإحصار درجة أولى يرجّح بقوة إحصاراً قلبياً تاماً متقطعاً.",
        action_en: "Admit to telemetry/CCU, place pacing pads on standby, urgent cardiology/EP evaluation for permanent pacemaker.",
        action_ar: "حجز فوري على المونيتور/العناية، تجهيز ألواح التنظيم القلبي، وتقييم عاجل لتركيب منظم ضربات دائم.",
      });
    } else if (hasVtTdp) {
      // Rule 5: Syncope + VT / Torsades -> CRITICAL
      add({
        code: "SYNCOPE_VT_CRITICAL",
        urgency: "CRITICAL",
        title_en: "Arrhythmogenic Syncope with Ventricular Tachycardia / Torsades",
        title_ar: "إغماء اضطرابي مع Ventricular Tachycardia (VT) / تورساد",
        reason_en: "Ventricular tachyarrhythmia presenting with syncope carries imminent risk of cardiac arrest.",
        reason_ar: "التسارع البطيني المصحوب بإغماء يحمل خطراً وشيكاً لتوقف القلب.",
        action_en: "Defibrillator pads on immediately; synchronized cardioversion if unstable, urgent antiarrhythmic/electrolyte/EP management.",
        action_ar: "ضع ألواح الصدمات فوراً؛ تقويم كهربائي متزامن عند عدم الاستقرار وعلاج فوري للشوارد واضطراب النظم.",
      });
    } else if (hasSevereBrady) {
      // Rule 6: Syncope + Severe Bradycardia (HR < 40, measured) -> CRITICAL
      add({
        code: "SYNCOPE_SEVERE_BRADY_CRITICAL",
        urgency: "CRITICAL",
        title_en: "Symptomatic Severe Bradycardia with Syncope (HR < 40 bpm)",
        title_ar: "بطء قلب شديد عرضي مع إغماء (النبض < 40)",
        reason_en: "Measured HR < 40 bpm with syncope indicates cerebral hypoperfusion from severe bradyarrhythmia.",
        reason_ar: "النبض المقاس < 40 مع إغماء يعني نقص تروية دماغية بسبب Marked Bradycardia.",
        action_en: "Follow ACLS symptomatic bradycardia protocol (IV Atropine 1mg, transcutaneous pacing standby, check K+/drugs/ischemia).",
        action_ar: "اتبع بروتوكول بطء القلب العرضي (أتروبين 1 مجم وريدياً، تجهيز منظم خارجي، فحص البوتاسيوم والأدوية والإقفار).",
      });
    } else if (hasWpw) {
      // Rule 7: Syncope + WPW -> CRITICAL only if pre-excited AF/rapid tachy, else URGENT
      add({
        code: "SYNCOPE_WPW_EVAL",
        urgency: hasPreExcitedAf || hasTachy ? "CRITICAL" : "URGENT",
        title_en: hasPreExcitedAf || hasTachy
          ? "Syncope with Pre-Excited Tachyarrhythmia (WPW — High VF Risk)"
          : "Syncope with WPW Pattern — Urgent Electrophysiology Evaluation",
        title_ar: hasPreExcitedAf || hasTachy
          ? "إغماء مع تسارع وتنبيه مبكر WPW (خطر رجفان بطيني)"
          : "إغماء مع نمط WPW — تقييم عاجل لكهرباء القلب",
        reason_en: "Syncope in WPW warrants urgent EP risk stratification; escalate to CRITICAL if accompanied by rapid AFib or tachyarrhythmia.",
        reason_ar: "الإغماء مع WPW يتطلب تقييماً عاجلاً لكهرباء القلب، ويُصعَّد إلى حرج عند وجود تسارع أو رجفان أذيني سريع.",
        action_en: hasPreExcitedAf || hasTachy
          ? "Avoid AV-nodal blockers (adenosine/verapamil/diltiazem/digoxin); prepare synchronized cardioversion or IV procainamide."
          : "Continuous telemetry monitoring and urgent EP referral for accessory pathway ablation assessment.",
        action_ar: hasPreExcitedAf || hasTachy
          ? "تجنب مثبطات العقدة الأذينية البطينية تماماً؛ جهّز للتقويم الكهربائي أو بروكاييناميد وريدياً."
          : "مراقبة على المونيتور وإحالة عاجلة لكهرباء القلب لتقييم كي المسار الإضافي.",
      });
    } else if (f.is_competitive_athlete && hasBenignAvb && !isUnstableOrLowBp) {
      // Rule 9: Syncope + Athlete + Benign AVB -> ABNORMAL (prevent false critical / false urgent)
      add({
        code: "SYNCOPE_ATHLETE_BENIGN_AVB",
        urgency: "ABNORMAL",
        title_en: "Syncope in Competitive Athlete with Benign AV Conduction Variant",
        title_ar: "إغماء لدى رياضي مع تباطؤ توصيل أذيني بطيني حميد",
        reason_en: "Benign vagal 1st-degree or Mobitz I AV block in a competitive athlete with stable vitals does not warrant emergent CRITICAL escalation; evaluate for exertional vs vasovagal etiology.",
        reason_ar: "الإحصار الحميد (درجة أولى أو موبيتز 1) لدى رياضي مستقر لا يستدعي تصعيداً حرجاً؛ قيّم إن كان الإغماء مجهودياً أم وعائياً مبهمياً.",
        action_en: "Distinguish exertional syncope (requires urgent echo/EP) from post-exertional vasovagal syncope; avoid unnecessary pacing.",
        action_ar: "فرّق بين الإغماء أثناء المجهود (يتطلب إيكو وكهرباء قلب) والإغماء الوعائي بعد المجهود؛ تجنب التنظيم القلبي غير المبرر.",
      });
    } else if (hasNormalEcg || hasBenignOnly) {
      // Rule 7b & 8: Syncope + Normal ECG or Benign-only findings -> URGENT (never CRITICAL)
      add({
        code: "SYNCOPE_NORMAL_OR_BENIGN_ECG_WORKUP",
        urgency: "URGENT",
        title_en: "Unexplained Syncope with Normal / Benign ECG — Urgent Risk Stratification",
        title_ar: "إغماء غير مفسّر مع تخطيط طبيعي / تغيرات حميدة — تقييم عاجل",
        reason_en: "A normal or benign-variant ECG reduces immediate arrhythmic risk but does not exclude occult structural heart disease, PE, or intermittent arrhythmia.",
        reason_ar: "التخطيط الطبيعي أو التغيرات الحميدة تقلل خطر الاضطراب الفوري لكنها لا تستبعد مرضاً بنيوياً خفياً أو Pulmonary Embolism (PE) أو اضطراب نظم متقطع.",
        action_en: "Perform Canadian Syncope Risk Score, orthostatic vitals, targeted history (exertional/prodrome/family SCD), and observation/telemetry as indicated.",
        action_ar: "طبّق مقياس خطورة الإغماء الكندي، قس الضغط الوضعي، استكمل القصة المرضية بدقة، وراقب المريض حسب الخطورة.",
      });
    }
  }

  return out;
}
