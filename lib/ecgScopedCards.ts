/**
 * Scoped Card Fusion Spec (ecg-card-rules-1cec2fb2.md)
 *
 * Contract:
 *   - Cards NEVER change a diagnosis `code`, `name_en`, or `name_ar`.
 *   - Cards NEVER add or remove a finding.
 *   - Cards ONLY adjust `urgency` (escalate, or de-escalate strictly on the 7 allowed codes)
 *     and attach one actionable warning line (`cardWarningEn` / `cardWarningAr`) when the card
 *     changes a concrete clinical action (withhold drug, act now, or stand down).
 *   - Default for any code not listed in SCOPED_CARD_RULES is `none` (returns finding verbatim).
 */
import type { UrgencyLevel } from "@/lib/ecgRules";
import type { WizardFeatures } from "@/lib/ecgHybridEngine";

export type CardMode = "scoped" | "legacy";

export interface StandaloneCardWarning {
  code: string;
  text_en: string;
  text_ar: string;
}

export interface ScopedFinding {
  code: string;
  urgency: UrgencyLevel;
  name_en: string;
  name_ar: string;
  cardWarningEn?: string | null;
  cardWarningAr?: string | null;
  isPlainNote?: boolean;
  [key: string]: unknown;
}

interface CardRuleResult {
  urgencyDelta?: "up_critical" | "up_urgent" | "down_normal";
  warningEn?: string;
  warningAr?: string;
  plainNote?: boolean;
}

const DE_ESCALATION_CODES = new Set<string>([
  "SINUS_BRADYCARDIA",
  "FIRST_DEGREE_AV_BLOCK",
  "MOBITZ_I_AV_BLOCK",
  "BRADYCARDIA",
  "MOBITZ_TYPE_1_WENCKEBACH",
  "VAGAL_AV_BLOCK_BENIGN",
  "EARLY_REPOLARIZATION",
]);

export type IschemiaInterpretability = "interpretable" | "limited" | "uninterpretable";

/**
 * Axis of ECG ischemia interpretability for non-ischemic findings when chest pain is present.
 * - uninterpretable: lead reversal, artifact, insufficient data, LBBB/paced (cannot exclude ACS)
 * - limited: readable non-ischemic abnormality (RBBB, LVH, fascicular block, ectopy, etc.)
 * - interpretable: NSR / normal (already handled by its own plain note)
 */
export const ISCHEMIA_INTERPRETABILITY: Record<string, IschemiaInterpretability> = {
  // Uninterpretable for ischemia
  DEXTROCARDIA_LEAD_REVERSAL: "uninterpretable",
  LEAD_REVERSAL_RA_LA: "uninterpretable",
  ARTIFACT_LEAD_FAULT: "uninterpretable",
  INSUFFICIENT_DATA: "uninterpretable",
  LBBB: "uninterpretable",
  PACEMAKER_RHYTHM: "uninterpretable",
  PACED_RHYTHM: "uninterpretable",
  PACEMAKER_DEMAND_INHIBITION: "uninterpretable",
  VF_OR_ASYSTOLE: "uninterpretable",
  VF_OR_POLYMORPHIC_VT: "uninterpretable",
  ASYSTOLE_OR_SINUS_ARREST: "uninterpretable",
  TORSADES_DE_POINTES: "uninterpretable",
  PRE_EXCITED_AFIB: "uninterpretable",
  PREEXCITED_AF: "uninterpretable",
  HYPERKALEMIA_SEVERE: "uninterpretable",
  TCA_SODIUM_BLOCKADE: "uninterpretable",
  TCA_TOXICITY: "uninterpretable",
  // Interpretable (normal baseline — handled directly by NSR plain note)
  NORMAL_SINUS_RHYTHM: "interpretable",
  NO_ABNORMALITY_IN_ASSESSED_PARAMETERS: "interpretable",
  // Limited (readable non-ischemic abnormality — does not exclude ACS)
  RBBB: "limited",
  FASCICULAR_BLOCK: "limited",
  LVH: "limited",
  RVH: "limited",
  SHORT_QT: "limited",
  LONG_QT: "limited",
  LONG_QT_CRITICAL: "limited",
  PVC_BIGEMINY: "limited",
  PVC_VENTRICULAR_ECTOPY: "limited",
  PAC_ATRIAL_ECTOPY: "limited",
  UNCLASSIFIED_QT_ECTOPY: "limited",
  IRREGULAR_RHYTHM_UNSPECIFIED: "limited",
  JUNCTIONAL_RHYTHM: "limited",
  MAT: "limited",
  HYPERKALEMIA: "limited",
  HYPOKALEMIA: "limited",
  FIRST_DEGREE_AV_BLOCK: "limited",
  SINUS_BRADYCARDIA: "limited",
  BRADYCARDIA: "limited",
  WPW_PATTERN: "limited",
  EARLY_REPOLARIZATION: "limited",
  BIFASCICULAR_BLOCK: "limited",
  TRIFASCICULAR_BLOCK_PATTERN: "limited",
};

export function getIschemiaInterpretability(code: string): IschemiaInterpretability {
  return ISCHEMIA_INTERPRETABILITY[code] ?? "limited";
}

/** The 41 legacy context codes (76-116) that must NEVER be emitted as ECG diagnoses in scoped mode. */
export const CONTEXT_ONLY_CODES = new Set<string>([
  "SEPTIC_SHOCK_CARDIAC_STRESS", "MASSIVE_PE_OR_OBSTRUCTIVE_SHOCK", "SEVERE_DKA_DECOMPENSATION",
  "UNSTABLE_TACHYARRHYTHMIA", "UNSTABLE_BRADYARRHYTHMIA", "CARDIOGENIC_SHOCK_OR_RV_MI",
  "CARDIOGENIC_SHOCK_LV_ISCHEMIA", "CARDIOGENIC_SHOCK_UNSPECIFIED", "OBSTRUCTIVE_SHOCK_TAMPONADE",
  "SHOCK_OR_HYPOTENSION_STANDALONE", "HYPERTENSIVE_ACS_OR_DISSECTION", "HYPERTENSIVE_LVH_STRAIN",
  "CUSHING_REFLEX_OR_DRUG_EFFECT", "HYPERTENSION_STANDALONE", "PE_SUSPECTED_HYPOXIA",
  "ACUTE_PULMONARY_EDEMA_OR_ACS", "HYPOXIA_STANDALONE", "FEVER_INDUCED_BRUGADA",
  "SECONDARY_AFIB_OR_TACHY_FEVER", "INFECTIOUS_PERICARDITIS_MYOCARDITIS", "FEVER_NEW_AV_BLOCK_ENDOCARDITIS",
  "FEVER_STANDALONE", "HYPOTHERMIA_ECG_PATTERN", "DKA_HYPERKALEMIA_PSEUDO_STEMI",
  "DKA_SECONDARY_TACHYARRHYTHMIA", "HYPERGLYCEMIA_STANDALONE", "SECONDARY_AFIB_RVR",
  "CHRONIC_AFIB_RATE_ANTICOAG", "ACUTE_AFIB_RHYTHM_WINDOW", "CHRONIC_ISCHEMIA_COMPARE_PRIOR",
  "SUBACUTE_PRESENTATION_WORKUP", "SYNCOPE_NEEDS_ECG_VERIFICATION", "SYNCOPE_BRUGADA_CRITICAL",
  "SYNCOPE_LONG_QT_CRITICAL", "SYNCOPE_HIGH_GRADE_AVB_CRITICAL", "SYNCOPE_TRIFASCICULAR_CRITICAL",
  "SYNCOPE_VT_CRITICAL", "SYNCOPE_SEVERE_BRADY_CRITICAL", "SYNCOPE_WPW_EVAL",
  "SYNCOPE_ATHLETE_BENIGN_AVB", "SYNCOPE_NORMAL_OR_BENIGN_ECG_WORKUP",
]);

function hasHypotensionOrShock(c: WizardFeatures): boolean {
  return c.bp_status === "low" || Boolean(c.hemodynamic_unstable);
}
function hasUnstable(c: WizardFeatures): boolean {
  return Boolean(c.hemodynamic_unstable) || c.bp_status === "low";
}
function hasFever(c: WizardFeatures): boolean {
  return c.temp_status === "fever" || Boolean(c.fever_or_cocaine_or_sodium_blocker);
}
function hasHypoxia(c: WizardFeatures): boolean {
  return c.spo2_status === "low";
}
function hasDrugsOrFever(c: WizardFeatures): boolean {
  return Boolean(c.fever_or_cocaine_or_sodium_blocker) || c.temp_status === "fever";
}
function hasChestPain(c: WizardFeatures): boolean {
  return Boolean(c.chest_pain_or_shock);
}
function hasSyncope(c: WizardFeatures): boolean {
  return Boolean(c.syncope_or_family_scd);
}
function hasPleuritic(c: WizardFeatures): boolean {
  return Boolean(c.pleuritic_or_dehydration_or_bleed);
}
function isSafeAthlete(c: WizardFeatures): boolean {
  return Boolean(c.is_competitive_athlete) && !hasUnstable(c) && !hasSyncope(c) && !hasChestPain(c);
}

/**
 * ECG codes whose management, urgency, or differential genuinely depends on clinical cards.
 * Any tracing whose active findings contain NONE of these codes (purely electrocardiographic
 * findings such as RBBB, LAFB, LPFB, IVCD, axis deviation, atrial enlargement, lead reversal,
 * ectopy, RVH, Short QT, etc.) automatically disables clinical card effects.
 */
export const CARD_RELEVANT_ECG_CODES = new Set<string>([
  "NORMAL_SINUS_RHYTHM",
  "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS",
  "STEMI",
  "ANTERIOR_SEPTAL_MI",
  "INFERIOR_POSTERIOR_MI",
  "LATERAL_MI",
  "RV_STEMI",
  "POSTERIOR_STEMI",
  "NSTEMI_ISCHEMIA",
  "WELLENS_SYNDROME",
  "DE_WINTER_T_WAVES",
  "LMCA_OCCLUSION",
  "SGARBOSSA_POSITIVE",
  "TAKOTSUBO_CARDIOMYOPATHY",
  "ATRIAL_FIBRILLATION",
  "ATRIAL_FIBRILLATION_RVR",
  "ATRIAL_FLUTTER",
  "SVT_TACHYCARDIA",
  "SVT_NARROW",
  "SINUS_BRADYCARDIA",
  "BRADYCARDIA",
  "MARKED_BRADYCARDIA",
  "FIRST_DEGREE_AV_BLOCK",
  "MOBITZ_I_AV_BLOCK",
  "MOBITZ_TYPE_1_WENCKEBACH",
  "VAGAL_AV_BLOCK_BENIGN",
  "EARLY_REPOLARIZATION",
  "HIGH_GRADE_AV_BLOCK",
  "COMPLETE_HEART_BLOCK",
  "THIRD_DEGREE_COMPLETE_AV_BLOCK",
  "HIGH_GRADE_OR_2_TO_1_AV_BLOCK",
  "SECOND_DEGREE_AV_BLOCK",
  "MOBITZ_II_AV_BLOCK",
  "MOBITZ_TYPE_2_AV_BLOCK",
  "TRIFASCICULAR_BLOCK_PATTERN",
  "BIFASCICULAR_BLOCK",
  "PAUSES_POSSIBLE_AV_BLOCK",
  "LBBB",
  "LVH",
  "LVH_STRAIN",
  "OLD_MI_WIDE",
  "PACEMAKER_RHYTHM",
  "PACED_RHYTHM",
  "PACEMAKER_DEMAND_INHIBITION",
  "LONG_QT",
  "LONG_QT_CRITICAL",
  "BRUGADA_TYPE_1",
  "BRUGADA_TYPE_2",
  "BRUGADA_PATTERN_DRUG_INDUCED",
  "WPW_PATTERN",
  "ACUTE_PERICARDITIS",
  "PULMONARY_EMBOLISM_S1Q3T3",
  "PULMONARY_EMBOLISM",
  "VENTRICULAR_TACHYCARDIA",
  "VT_MONOMORPHIC",
  "VENTRICULAR_FIBRILLATION",
  "VF_OR_POLYMORPHIC_VT",
  "TORSADES_DE_POINTES",
  "CARDIAC_TAMPONADE_SUSPECTED",
  "HYPOTHERMIA_OSBORN",
  "SINUS_TACHYCARDIA",
  "TACHYCARDIA_UNSPECIFIED",
  "HCM_PATTERN",
  "HYPERKALEMIA",
  "HYPERKALEMIA_SEVERE",
  "HYPOKALEMIA",
  "DIGITALIS_EFFECT",
  "VENTRICULAR_ECTOPY",
  "PVC_VENTRICULAR_ECTOPY",
  "PVC_BIGEMINY",
  "BIGEMINY",
  "ATRIAL_ECTOPY",
  "PAC_ATRIAL_ECTOPY",
]);

export function ecgFindingsNeedClinicalCards(activeCodes: string[]): boolean {
  const realCodes = activeCodes.filter((c) => c && c !== "INSUFFICIENT_DATA");
  if (realCodes.length === 0) return true;
  return realCodes.some((c) => CARD_RELEVANT_ECG_CODES.has(c));
}

/** Exact 46 ECG-only codes allowed to be touched by cards (absent = forbidden). */
function evaluateCardRule(code: string, c: WizardFeatures, finding?: ScopedFinding): CardRuleResult | null {
  switch (code) {
    // 1 & 121: Normal ECG + symptoms -> single plain warning line, NOT a red banner, no urgency change
    case "NORMAL_SINUS_RHYTHM":
    case "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS":
      if (hasChestPain(c) || hasPleuritic(c) || hasSyncope(c) || hasHypotensionOrShock(c)) {
        return {
          plainNote: true,
          warningEn: "A normal ECG does not exclude ACS or PE with these symptoms; repeat ECG in 15–30 minutes.",
          warningAr: "رسم طبيعي لا ينفي ACS أو PE مع الأعراض دي؛ أعد التخطيط خلال 15–30 دقيقة.",
        };
      }
      return null;

    // 2: Anterior/Septal STEMI + hypotension
    case "ANTERIOR_SEPTAL_MI":
      if (hasHypotensionOrShock(c)) {
        return {
          warningEn: "Hypotension with anterior STEMI signals cardiogenic shock — do not delay reperfusion/support.",
          warningAr: "هبوط ضغط مع STEMI أمامي = صدمة قلبية؛ متستناش.",
        };
      }
      return null;

    // 3 & 50: Inferior/Posterior MI, RV STEMI, or generic STEMI + hypotension
    case "INFERIOR_POSTERIOR_MI":
    case "RV_STEMI":
      if (hasHypotensionOrShock(c)) {
        return {
          warningEn: "Suspected RV involvement: obtain V4R immediately, withhold nitrates, and give cautious IV fluid bolus first.",
          warningAr: "اشتباه امتداد للبطين الأيمن (RV): اعمل V4R فوراً، ممنوع النيترات، وأعطِ سوائل وريدية بحذر أولاً.",
        };
      }
      return null;

    case "STEMI":
      if (hasHypotensionOrShock(c)) {
        const stLeads = [
          ...(c.st_elevation_leads || []),
          ...Object.entries(c.st_elevation_mm || {})
            .filter(([, v]) => typeof v === "number" && v >= 0.8)
            .map(([k]) => k),
        ].map((l) => l.toUpperCase());
        const isInferior =
          /inferior|posterior|rv/i.test(finding?.name_en || "") ||
          stLeads.filter((l) => l === "II" || l === "III" || l === "AVF").length >= 2;
        if (isInferior) {
          return {
            warningEn: "Suspected RV involvement (inferior STEMI + hypotension): obtain V4R immediately, withhold nitrates, and give cautious IV fluid bolus first.",
            warningAr: "اشتباه امتداد للبطين الأيمن (STEMI سفلي مع هبوط ضغط): اعمل V4R فوراً، ممنوع النيترات، وأعطِ سوائل وريدية بحذر أولاً.",
          };
        }
        return {
          warningEn: "Hypotension with acute STEMI signals cardiogenic shock — do not delay reperfusion/support.",
          warningAr: "هبوط ضغط مع STEMI حاد = صدمة قلبية؛ لا تؤخر إعادة التروية والدعم.",
        };
      }
      return null;

    // 5: NSTEMI/Ischemia + chest pain / syncope
    case "NSTEMI_ISCHEMIA":
      if (hasSyncope(c)) {
        return {
          urgencyDelta: "up_critical",
          warningEn: "Syncope with myocardial ischemia/NSTEMI is a high-risk ACS presentation — continuous telemetry, serial troponins, and urgent cardiology evaluation.",
          warningAr: "إغماء مع نقص تروية قلبي (NSTEMI) علامة خطورة عالية — مراقبة مستمرة وتروبونين متكرر وعرض عاجل للقلب.",
        };
      }
      if (hasChestPain(c)) return { urgencyDelta: "up_urgent" };
      return null;

    // 6, 7, 8, 55: AFib / Flutter / SVT + unstable/shock
    case "ATRIAL_FIBRILLATION":
    case "ATRIAL_FIBRILLATION_RVR":
    case "ATRIAL_FLUTTER":
    case "SVT_TACHYCARDIA":
    case "SVT_NARROW":
      if (hasUnstable(c)) {
        return {
          urgencyDelta: "up_critical",
          warningEn: "Hemodynamically unstable: proceed to immediate synchronized cardioversion.",
          warningAr: "غير مستقر = كارديوفيرجن فوري.",
        };
      }
      return null;

    // 9, 44, 69: Athlete + nocturnal de-escalation
    case "SINUS_BRADYCARDIA":
    case "MOBITZ_I_AV_BLOCK":
    case "VAGAL_AV_BLOCK_BENIGN":
      if (hasSyncope(c)) {
        return {
          urgencyDelta: "up_critical",
          warningEn: "Symptomatic AV block with syncope — evaluate immediately for pacing and exclude high-grade block.",
          warningAr: "إحصار أذيني بطيني مع إغماء — تقييم فوري للـ pacing واستبعاد إحصار عالي الدرجة.",
        };
      }
      if (isSafeAthlete(c) && c.asymptomatic_nocturnal) {
        return {
          urgencyDelta: "down_normal",
          warningEn: "Benign vagal finding in an asymptomatic athlete; no pacing needed.",
          warningAr: "benign في الرياضي؛ مفيش pacing.",
        };
      }
      return null;

    // 10, 59, 62, 73: Athlete de-escalation
    case "FIRST_DEGREE_AV_BLOCK":
    case "BRADYCARDIA":
    case "MOBITZ_TYPE_1_WENCKEBACH":
    case "EARLY_REPOLARIZATION":
      if (isSafeAthlete(c)) {
        return {
          urgencyDelta: "down_normal",
          warningEn: "Benign physiological finding in an asymptomatic athlete; no intervention needed.",
          warningAr: "طبيعي في الرياضي؛ مفيش تدخل.",
        };
      }
      return null;

    // 11, 20, 33, 36, 45, 60, 63, 64, 120, 122: Conduction block / severe brady + syncope
    case "HIGH_GRADE_AV_BLOCK":
    case "HIGH_GRADE_AVB":
    case "COMPLETE_HEART_BLOCK":
    case "THIRD_DEGREE_COMPLETE_AV_BLOCK":
    case "THIRD_DEGREE_AV_BLOCK":
    case "HIGH_GRADE_OR_2_TO_1_AV_BLOCK":
    case "SECOND_DEGREE_AV_BLOCK":
    case "SECOND_DEGREE_AVB":
    case "MOBITZ_II_AV_BLOCK":
    case "MOBITZ_TYPE_2_AV_BLOCK":
    case "MOBITZ_TYPE_2":
      if (hasSyncope(c)) {
        return {
          urgencyDelta: "up_critical",
          warningEn: "Stokes-Adams risk: prepare transcutaneous/transvenous pacing now.",
          warningAr: "Stokes-Adams: جهّز pacing الآن.",
        };
      }
      return null;

    case "TRIFASCICULAR_BLOCK_PATTERN":
    case "BIFASCICULAR_BLOCK":
    case "MARKED_BRADYCARDIA":
    case "PAUSES_POSSIBLE_AV_BLOCK":
      if (hasSyncope(c)) {
        return {
          urgencyDelta: "up_critical",
          warningEn: "Syncope with conduction disease: evaluate for urgent pacing before progression to CHB.",
          warningAr: "إغماء مع إحصار/تباطؤ شديد: تقييم pacing عاجل قبل تطوره لـ CHB.",
        };
      }
      return null;

    // 13: LBBB + chest pain -> high urgency + Sgarbossa line, diagnosis stays LBBB
    case "LBBB":
      if (hasChestPain(c)) {
        return {
          urgencyDelta: "up_critical",
          warningEn: "New/presumed-new LBBB with chest pain is a STEMI equivalent — apply Modified Sgarbossa criteria.",
          warningAr: "LBBB جديد + ألم صدر = معادل STEMI (طبّق معايير Sgarbossa).",
        };
      }
      return null;

    // 15: LVH / LVH_STRAIN + chest pain or syncope
    case "LVH":
    case "LVH_STRAIN":
      if (hasSyncope(c)) {
        return {
          urgencyDelta: "up_urgent",
          warningEn: "Syncope with LVH raises urgent concern for severe aortic stenosis or hypertrophic cardiomyopathy (HCM) — restrict exertion and obtain urgent echocardiography.",
          warningAr: "إغماء مع تضخم البطين الأيسر (LVH) يستدعي استبعاد ضيق الصمام الأورطي الشديد أو HCM فوراً — ممنوع المجهود وإيكو عاجل.",
        };
      }
      if (hasChestPain(c)) {
        return {
          warningEn: "LVH strain can mimic or mask STEMI — compare with a prior ECG and track serial troponins.",
          warningAr: "LVH بيقلّد ويخفي STEMI؛ قارن برسم سابق.",
        };
      }
      return null;

    // 16: PACEMAKER_RHYTHM + chest pain
    case "PACEMAKER_RHYTHM":
    case "PACED_RHYTHM":
      if (hasChestPain(c)) {
        return {
          urgencyDelta: "up_urgent",
          warningEn: "Evaluate ventricular-paced chest pain using Modified Sgarbossa criteria.",
          warningAr: "طبّق معايير Sgarbossa في المريض المنظّم مع ألم الصدر.",
        };
      }
      return null;

    // 19: LONG_QT + syncope / family SCD / drugs
    case "LONG_QT": {
      const qtProv = (c.measurement_provenance as { qt_ms?: { source?: string | null } } | undefined)?.qt_ms?.source ?? null;
      const isAiEstimatedQt =
        c.qtc_source === "ai_intervals" ||
        (c.qtc_source !== "printed_header" &&
          c.qtc_source !== "manual" &&
          ["model_fallback", "ai_regressor", "pixel_estimate", "auto_waveform"].includes(String(qtProv ?? "")));
      if (hasSyncope(c)) {
        if (isAiEstimatedQt) {
          return {
            warningEn: "Syncope with AI-estimated prolonged QT — verify QT manually before escalating; stop QT-prolonging medications if confirmed.",
            warningAr: "إغماء مع تطاول QT مقدّر من الموديل — تحقّق من QT يدوياً قبل التصعيد وأوقف الأدوية المطوّلة للـ QT عند التأكيد.",
          };
        }
        return {
          urgencyDelta: "up_critical",
          warningEn: "Syncope with prolonged QT: stop all QT-prolonging medications immediately and replete K+/Mg2+.",
          warningAr: "إغماء مع تطاول QT: أوقف الأدوية المطوّلة للـ QT فوراً وعوّض البوتاسيوم والمغنيسيوم.",
        };
      }
      if (hasDrugsOrFever(c)) {
        if (isAiEstimatedQt) {
          return {
            warningEn: "QTc was estimated by the AI model — verify QT manually before escalating; review QT-prolonging medications if confirmed.",
            warningAr: "قيمة QTc مقدّرة من الموديل — تحقّق من QT يدوياً قبل التصعيد وراجع الأدوية المطوّلة للـ QT عند التأكيد.",
          };
        }
        return {
          urgencyDelta: "up_critical",
          warningEn: "Stop all QT-prolonging medications immediately; avoid any QT-prolonging agents and replete K+/Mg2+.",
          warningAr: "أوقف الأدوية المطوّلة للـ QT فوراً؛ ممنوع أي دواء مطوّل للـ QT.",
        };
      }
      return null;
    }

    // 21: WELLENS_SYNDROME + chest pain / pain-free window -> CRITICAL (proximal LAD occlusion risk)
    case "WELLENS_SYNDROME":
      if (hasChestPain(c) || Boolean(c.pain_free_window)) {
        return {
          urgencyDelta: "up_critical",
          warningEn: "CRITICAL proximal LAD stenosis risk: do NOT perform a stress test; admit for urgent angiography.",
          warningAr: "خطر حرج لانسداد الشريان الأمامي النازل (LAD): ممنوع stress test؛ تنويم وعرض عاجل للقسطرة.",
        };
      }
      return null;

    // 23: BRUGADA_TYPE_1 + fever / drugs / syncope / family SCD
    case "BRUGADA_TYPE_1":
      if (hasDrugsOrFever(c) || hasSyncope(c)) {
        return {
          urgencyDelta: "up_critical",
          warningEn: "Treat fever aggressively now; strictly avoid Class I sodium-channel blockers.",
          warningAr: "عالج الحرارة فوراً؛ ممنوع أدوية Class I.",
        };
      }
      return null;

    // 34: BRUGADA_TYPE_2 + fever / drugs
    case "BRUGADA_TYPE_2":
      if (hasDrugsOrFever(c)) {
        return {
          warningEn: "Fever or sodium-channel blockers can unmask Type 1 Brugada — treat fever and repeat high-precordial ECG.",
          warningAr: "سخونة أو أدوية = Type 1 محتمل؛ عالج الحرارة وأعد التخطيط.",
        };
      }
      return null;

    // 70: BRUGADA_PATTERN_DRUG_INDUCED + fever / drugs
    case "BRUGADA_PATTERN_DRUG_INDUCED":
      if (hasDrugsOrFever(c)) {
        return {
          warningEn: "Discontinue the offending sodium-channel blocker immediately.",
          warningAr: "أوقف الدواء المسبب فوراً.",
        };
      }
      return null;

    // 24: WPW_PATTERN + syncope / palpitations -> Symptomatic WPW Syndrome (URGENT)
    case "WPW_PATTERN":
      if (hasSyncope(c) || Boolean(c.palpitations)) {
        return {
          urgencyDelta: "up_urgent",
          warningEn: "Symptomatic WPW syndrome (palpitations/syncope): urgent EP referral — strictly avoid AV nodal blockers (adenosine, diltiazem, verapamil, digoxin) if AFib develops.",
          warningAr: "متلازمة WPW عرضية (خفقان/إغماء): تقييم كهرباء قلب عاجل — وممنوع AV nodal blockers لو دخل AFib.",
        };
      }
      return null;

    // 24b: Symptomatic Ventricular Ectopy / Bigeminy + palpitations / syncope / low K+ / digoxin
    case "VENTRICULAR_ECTOPY":
    case "PVC_VENTRICULAR_ECTOPY":
    case "PVC_BIGEMINY":
    case "BIGEMINY":
      if (hasSyncope(c) || Boolean(c.palpitations) || Boolean(c.hypo_k_or_diuretics) || Boolean(c.on_digoxin)) {
        return {
          urgencyDelta: "up_urgent",
          warningEn: "Symptomatic ventricular ectopy / bigeminy: check stat K+, Mg2+, TSH, and digoxin level (if applicable), and arrange ambulatory rhythm monitoring.",
          warningAr: "انقباضات بطينية / Bigeminy عرضية: افحص البوتاسيوم والماغنسيوم وTSH ومستوى الديجوكسين (إن وجد) ورتب لمراقبة هولتر.",
        };
      }
      return null;

    // 24c: Symptomatic Atrial Ectopy + palpitations
    case "ATRIAL_ECTOPY":
    case "PAC_ATRIAL_ECTOPY":
      if (Boolean(c.palpitations)) {
        return {
          warningEn: "Symptomatic PACs with palpitations: screen for triggers (TSH, electrolytes, anemia, caffeine/stimulants) and consider Holter monitoring for paroxysmal AFib.",
          warningAr: "انقباضات أذينية مع خفقان: افحص TSH والشوارد والأنيميا والمنبهات وقيّم عمل هولتر لاستبعاد رجفان أذيني متقطع.",
        };
      }
      return null;

    // 28: ACUTE_PERICARDITIS + pleuritic
    case "ACUTE_PERICARDITIS":
      if (hasPleuritic(c)) {
        return {
          warningEn: "Pleuritic/positional profile supports NSAID + colchicine pathway rather than ACS anticoagulation.",
          warningAr: "NSAID + colchicine؛ مش مسار ACS.",
        };
      }
      return null;

    // 29 & 48: PE + pleuritic / hypoxia
    case "PULMONARY_EMBOLISM_S1Q3T3":
    case "PULMONARY_EMBOLISM":
      if (hasPleuritic(c) || hasHypoxia(c)) {
        return {
          warningEn: "Prioritize CTPA / PE workup; do not default to ACS antiplatelet pathway.",
          warningAr: "CTPA؛ متبدأش مسار ACS.",
        };
      }
      return null;

    // 30 & 57: VT + pulse / unstable check
    case "VENTRICULAR_TACHYCARDIA":
    case "VT_MONOMORPHIC":
      if (Boolean(c.pulse_absent) || hasUnstable(c) || hasSyncope(c)) {
        return {
          warningEn: "Verify pulse immediately: if pulseless, defibrillate now; if unstable with pulse, synchronized cardioversion.",
          warningAr: "لو النبض غائب = defib فوراً؛ لو غير مستقر بنبض = كارديوفيرجن.",
        };
      }
      return null;

    // 35: CARDIAC_TAMPONADE_SUSPECTED + hypotension
    case "CARDIAC_TAMPONADE_SUSPECTED":
      if (hasHypotensionOrShock(c)) {
        return {
          urgencyDelta: "up_critical",
          warningEn: "Hypotension with suspected tamponade: prepare urgent pericardiocentesis.",
          warningAr: "هبوط ضغط مع اشتباه Tamponade: جهّز pericardiocentesis عاجلاً.",
        };
      }
      return null;

    // 39: HYPOTHERMIA_OSBORN + hypothermia
    case "HYPOTHERMIA_OSBORN":
      if (c.temp_status === "hypothermia") {
        return {
          warningEn: "Active rewarming first; avoid repeated defibrillation shocks on a severely hypothermic heart.",
          warningAr: "تسخين؛ متكررش الـ defib على رسم بارد.",
        };
      }
      return null;

    // 56 & 123: Sinus tachycardia / Tachycardia unspecified + fever / hypoxia / DKA
    case "SINUS_TACHYCARDIA":
    case "TACHYCARDIA_UNSPECIFIED":
      if (hasFever(c) || hasHypoxia(c) || c.glucose_status === "high" || hasPleuritic(c)) {
        return {
          warningEn: "Treat the underlying cause (fever, hypoxia, DKA, volume loss) rather than rate-controlling the sinus tachycardia.",
          warningAr: "عالج السبب (سخونة، نقص أكسجين، DKA، جفاف) مش المعدل.",
        };
      }
      return null;

    // 72: HCM_PATTERN + syncope / family SCD
    case "HCM_PATTERN":
      if (hasSyncope(c)) {
        return {
          warningEn: "Restrict strenuous exertion immediately; urgent cardiology / ICD risk evaluation.",
          warningAr: "ممنوع مجهود؛ تقييم قلب عاجل.",
        };
      }
      return null;

    default:
      return null;
  }
}

function applyUrgencyChange(current: UrgencyLevel, code: string, delta?: CardRuleResult["urgencyDelta"]): UrgencyLevel {
  if (!delta) return current;
  if (delta === "down_normal") {
    return DE_ESCALATION_CODES.has(code) ? "NORMAL" : current;
  }
  if (delta === "up_critical") return "CRITICAL";
  if (delta === "up_urgent") return current === "CRITICAL" ? "CRITICAL" : "URGENT";
  return current;
}

/**
 * Contract function: runs ONCE after ECG findings are finalized.
 * Never mutates `code`, `name_en`, or `name_ar`. Never adds or removes findings.
 */
const URGENCY_TEXT_MAP: Record<UrgencyLevel, { en: string; ar: string }> = {
  CRITICAL: { en: "CRITICAL — ACT NOW", ar: "حرج — تدخّل فوراً" },
  URGENT: { en: "URGENT", ar: "عاجل" },
  ABNORMAL: { en: "ABNORMAL", ar: "غير طبيعي" },
  NORMAL: { en: "NORMAL", ar: "طبيعي" },
};

export function applyContext<T extends ScopedFinding>(findings: T[], cards: WizardFeatures): T[] {
  return findings.map((f) => {
    const rule = evaluateCardRule(f.code, cards, f);
    if (!rule) return f;
    const nextUrg = applyUrgencyChange(f.urgency, f.code, rule.urgencyDelta);
    return {
      ...f,
      urgency: nextUrg,
      urgency_label_en: URGENCY_TEXT_MAP[nextUrg]?.en ?? f.urgency_label_en,
      urgency_label_ar: URGENCY_TEXT_MAP[nextUrg]?.ar ?? f.urgency_label_ar,
      cardWarningEn: rule.warningEn ?? null,
      cardWarningAr: rule.warningAr ?? null,
      isPlainNote: Boolean(rule.plainNote),
    };
  });
}

/**
 * Emits ONLY the 9 standalone clinical-context warnings (never as diagnoses!) when their
 * vitals/symptom cards are selected and no ECG-attached rule already covers the action.
 */
export function collectStandaloneCardWarnings(cards: WizardFeatures, activeCodes: string[]): StandaloneCardWarning[] {
  const out: StandaloneCardWarning[] = [];
  const hasAny = (...codes: string[]) => codes.some((k) => activeCodes.includes(k));
  const hasIschemia = hasAny("STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "RV_STEMI", "POSTERIOR_STEMI", "NSTEMI_ISCHEMIA", "WELLENS_SYNDROME", "DE_WINTER_T_WAVES", "LMCA_OCCLUSION", "SGARBOSSA_POSITIVE", "TAKOTSUBO_CARDIOMYOPATHY");
  const hasBrady = hasAny("BRADYCARDIA", "SINUS_BRADYCARDIA", "MARKED_BRADYCARDIA", "HIGH_GRADE_AV_BLOCK", "COMPLETE_HEART_BLOCK", "THIRD_DEGREE_COMPLETE_AV_BLOCK");
  const hasTachy = hasAny("SINUS_TACHYCARDIA", "TACHYCARDIA_UNSPECIFIED", "ATRIAL_FIBRILLATION", "ATRIAL_FIBRILLATION_RVR", "ATRIAL_FLUTTER", "SVT_TACHYCARDIA", "SVT_NARROW", "VENTRICULAR_TACHYCARDIA", "VT_MONOMORPHIC");

  if (cards.bp_status === "low" && !hasIschemia && !hasAny("CARDIAC_TAMPONADE_SUSPECTED") && !hasTachy) {
    out.push({
      code: "SHOCK_OR_HYPOTENSION_STANDALONE",
      text_en: "Hypotension/shock reported: stabilize perfusion immediately and correlate with bedside echo/lactate.",
      text_ar: "هبوط ضغط/صدمة مسجّلة: استقرار الدورة الدموية فوراً وربطها بالإيكو والتحاليل.",
    });
  }
  if (cards.bp_status === "high" && cards.chest_pain_or_shock) {
    out.push({
      code: "HYPERTENSIVE_ACS_OR_DISSECTION",
      text_en: "Hypertension with chest pain: exclude aortic dissection before starting antithrombotic therapy.",
      text_ar: "ارتفاع ضغط مع ألم صدر: استبعد تسلّخ الأبهر قبل إعطاء مضادات التجلط.",
    });
  } else if (cards.bp_status === "high" && hasBrady) {
    out.push({
      code: "CUSHING_REFLEX_OR_DRUG_EFFECT",
      text_en: "Hypertension with bradycardia: assess for elevated ICP (Cushing reflex) or AV-nodal/beta-blocker effect.",
      text_ar: "ارتفاع ضغط مع براديكارديا: قيّم احتمال ارتفاع ضغط المخ (Cushing) أو تأثير أدوية.",
    });
  } else if (cards.bp_status === "high" && !hasAny("LVH", "LVH_STRAIN")) {
    out.push({
      code: "HYPERTENSION_STANDALONE",
      text_en: "Elevated blood pressure reported: assess for end-organ symptoms before aggressive BP lowering.",
      text_ar: "ارتفاع ضغط مسجّل: قيّم أعراض الأعضاء المستهدفة قبل خفض الضغط السريع.",
    });
  }
  if (cards.spo2_status === "low" && hasIschemia) {
    out.push({
      code: "ACUTE_PULMONARY_EDEMA_OR_ACS",
      text_en: "Hypoxia with ischemic ECG: give supplemental oxygen and evaluate for acute pulmonary edema.",
      text_ar: "نقص أكسجين مع إقفار: أعطِ أكسجين وقيّم احتمال وذمة رئوية حادة.",
    });
  } else if (cards.spo2_status === "low" && !hasAny("PULMONARY_EMBOLISM", "PULMONARY_EMBOLISM_S1Q3T3") && !hasTachy) {
    out.push({
      code: "HYPOXIA_STANDALONE",
      text_en: "SpO2 < 92% reported: initiate oxygen support and investigate respiratory/cardiopulmonary cause.",
      text_ar: "تشبّع أكسجين < 92%: ابدأ دعم الأكسجين وابحث عن السبب التنفسي/القلبي.",
    });
  }
  if (cards.temp_status === "fever" && !hasAny("BRUGADA_TYPE_1", "BRUGADA_TYPE_2", "BRUGADA_PATTERN_DRUG_INDUCED", "ACUTE_PERICARDITIS") && !hasTachy && !hasBrady) {
    out.push({
      code: "FEVER_STANDALONE",
      text_en: "Fever reported: treat pyrexia and evaluate for infectious/inflammatory source.",
      text_ar: "حرارة مرتفعة مسجّلة: عالج السخونة وقيّم المصدر الالتهابي/العدوى.",
    });
  }
  if (cards.glucose_status === "high" && !hasTachy && !hasAny("HYPERKALEMIA", "HYPERKALEMIA_SEVERE")) {
    out.push({
      code: "HYPERGLYCEMIA_STANDALONE",
      text_en: "Hyperglycemia reported: check serum potassium, venous blood gas, and ketones for DKA.",
      text_ar: "ارتفاع سكر مسجّل: افحص البوتاسيوم وغازات الدم والكيتونات لاستبعاد DKA.",
    });
  }
  if (cards.syncope_or_family_scd && activeCodes.length === 0) {
    out.push({
      code: "SYNCOPE_NEEDS_ECG_VERIFICATION",
      text_en: "Syncope/family SCD reported without a captured arrhythmia: monitor on telemetry and verify QT/Brugada/conduction.",
      text_ar: "إغماء/تاريخ موت مفاجئ بدون اضطراب نظم ظاهر: راقب على المونيتور وتأكد من QT وBrugada والتوصيل.",
    });
  }
  // Chest-pain ACS guard driven by ischemia_interpretability (never fires when an ischemic diagnosis or NSR/LBBB/LVH_STRAIN/PACEMAKER chest-pain rule already covers it)
  const hasOwnChestPainRule = hasAny("NORMAL_SINUS_RHYTHM", "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS", "LBBB", "LVH_STRAIN", "PACEMAKER_RHYTHM", "PACED_RHYTHM", "WELLENS_SYNDROME");
  if (cards.chest_pain_or_shock && !hasIschemia && !hasOwnChestPainRule && activeCodes.length > 0) {
    const anyUninterpretable = activeCodes.some((c) => getIschemiaInterpretability(c) === "uninterpretable");
    if (anyUninterpretable) {
      out.push({
        code: "CHEST_PAIN_UNINTERPRETABLE_ECG",
        text_en: "ECG is uninterpretable for ischemia — ACS cannot be excluded; repeat ECG after correcting lead/recording issue and compare with a prior tracing.",
        text_ar: "الرسم غير صالح لتقييم الإقفار — لا يمكن استبعاد ACS؛ أعد التخطيط بعد تصحيح المشكلة وقارن بـ ECG قديم.",
      });
    } else {
      out.push({
        code: "CHEST_PAIN_NON_ISCHEMIC_ECG",
        text_en: "Non-ischemic ECG does not exclude ACS; correlate clinically and repeat serial ECGs.",
        text_ar: "رسم غير إقفاري لا ينفي ACS؛ اربطه بالصورة السريرية وأعد التخطيط.",
      });
    }
  }
  if (hasUnstable(cards)) {
    const hasShockExplainingEcg = hasAny("STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "VENTRICULAR_TACHYCARDIA", "VT_MONOMORPHIC", "VENTRICULAR_FIBRILLATION", "VF_OR_POLYMORPHIC_VT", "TORSADES_DE_POINTES", "COMPLETE_HEART_BLOCK", "HIGH_GRADE_AV_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "PULMONARY_EMBOLISM", "PULMONARY_EMBOLISM_S1Q3T3");
    out.push(
      hasShockExplainingEcg
        ? {
            code: "HEMODYNAMIC_UNSTABLE_IMMEDIATE_RESUSCITATION",
            text_en: "CRITICAL: Hemodynamically unstable patient with acute high-risk ECG — initiate immediate ACLS resuscitation / cardioversion / reperfusion.",
            text_ar: "حرج: مريض غير مستقر ديناميكياً مع تخطيط عالي الخطورة — ابدأ الإنعاش الفوري أو الصدمة المتزامنة أو القسطرة العاجلة.",
          }
        : {
            code: "HEMODYNAMIC_UNSTABLE_NON_DIAGNOSTIC_ECG",
            text_en: "Hemodynamically unstable patient — ECG alone does not explain shock/altered mental status; stabilize ABCs immediately and evaluate occult cardiac or non-cardiac causes (PE, tamponade, sepsis, hemorrhage, aortic dissection).",
            text_ar: "مريض غير مستقر ديناميكياً — الرسم وحده لا يفسّر الصدمة/اضطراب الوعي؛ ثبّت المريض فوراً وابحث عن الأسباب الخفية (انصمام رئوي، انصباب تاموري، إنتان، نزيف، تسلّخ أبهر).",
          }
    );
  }
  if (cards.pain_free_window) {
    const highRiskIschemic = hasAny("WELLENS_SYNDROME", "STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI");
    out.push({
      code: "PAIN_FREE_RECENT_ACS_WINDOW",
      text_en: highRiskIschemic
        ? "CRITICAL: Pain-free window with ischemic/Wellens ECG — high-risk proximal LAD / ACS; do NOT perform stress testing; urgent cardiology / cath lab evaluation."
        : "Pain-free window after recent chest pain: do NOT reassure on a single ECG or perform a stress test — obtain serial ECGs/troponins and watch for evolving Wellens anterior T-wave inversions.",
      text_ar: highRiskIschemic
        ? "حرج: فترة راحة مع تخطيط إقفاري/Wellens — خطر عالٍ لانسداد LAD القريب؛ ممنوع اختبار المجهود؛ عرض عاجل للقسطرة."
        : "فترة راحة بعد ألم صدري حديث: لا تطمئن برسم واحد وممنوع اختبار المجهود — أعد التخطيط والتروبونين تسلسلياً وراقب تطور انقلاب T الأمامي (Wellens).",
    });
  }
  if (cards.palpitations && !hasAny("WPW_PATTERN", "ATRIAL_FIBRILLATION", "ATRIAL_FIBRILLATION_RVR", "ATRIAL_FLUTTER", "SVT_NARROW", "SVT_TACHYCARDIA", "VT_MONOMORPHIC", "VENTRICULAR_TACHYCARDIA", "PVC_BIGEMINY", "BIGEMINY", "PVC_VENTRICULAR_ECTOPY", "VENTRICULAR_ECTOPY", "PAC_ATRIAL_ECTOPY", "ATRIAL_ECTOPY")) {
    out.push({
      code: "PALPITATIONS_PAROXYSMAL_WORKUP",
      text_en: "Palpitations reported without a captured tachyarrhythmia on resting 12-lead — consider ambulatory rhythm monitoring (Holter/patch) and check electrolytes/TSH.",
      text_ar: "خفقان بدون اضطراب نظم ظاهر في التخطيط الساكن — قيّم المراقبة المتنقلة (Holter) وافحص الشوارد ووظائف الغدة الدرقية.",
    });
  }
  if ((cards.dka_ckd_or_high_k || cards.glucose_status === "high") && hasIschemia) {
    out.push({
      code: "DKA_METABOLIC_ISCHEMIA_MIMIC",
      text_en: "DKA / electrolyte disturbance reported alongside ST-T changes — verify stat serum K+, VBG, and ketones to exclude hyperkalemic pseudo-STEMI or metabolic ST depression.",
      text_ar: "DKA أو اضطراب شوارد مع تغيّرات ST-T — افحص البوتاسيوم وغازات الدم والكيتونات فوراً لاستبعاد محاكاة الجلطة أو الاكتئاب الأيضي لـ ST.",
    });
  }
  if (!cards.chest_pain_or_shock && hasAny("LBBB", "PACEMAKER_RHYTHM", "PACED_RHYTHM", "WPW_PATTERN", "RBBB", "DEXTROCARDIA_LEAD_REVERSAL")) {
    out.push({
      code: "ECG_ST_UNINTERPRETABLE_BASELINE",
      text_en: "Baseline ST-T segments are unreliable for standard ischemia assessment (LBBB / Paced / WPW / RBBB / Lead Reversal) — apply Sgarbossa criteria or compare with a prior ECG if clinically indicated.",
      text_ar: "شريحة ST-T غير صالحة لتقييم الإقفار التقليدي (LBBB / منظم قلب / WPW / RBBB / انعكاس أقطاب) — طبّق معايير Sgarbossa أو قارن بتخطيط سابق عند اللزوم.",
    });
  }
  return out;
}
