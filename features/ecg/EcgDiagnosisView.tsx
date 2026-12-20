"use client";

import React, { useState } from "react";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Volume2,
  ClipboardCopy,
  Check,
  Printer,
  Loader2,
  Flame, GraduationCap,
  FlaskConical,
  Minus,
  Pill,
  Plus,
  BookOpen,
  ShieldAlert,
  X,
} from "lucide-react";
import { HybridDiagnosisResult, WizardFeatures } from "@/lib/ecgHybridEngine";
import { getPrimaryQtcDisplay } from "@/lib/ecgRules";
import { getClinicalInvTtt } from "@/lib/ecgClinicalLibrary";
import { buildClinicalSynthesis, ExtractedMeasurementsInput, getEducationalPearlsForFindings } from "@/lib/ecgEducationalPearls";
import { EcgKeyLeadsAnimator } from "./EcgKeyLeadsAnimator";
import { downloadEcgReportSlide, buildClinicalHandoffText } from "@/lib/ecgReportSlide";
import { getHeartRhythmForEcgCode } from "@/lib/ecgSoundMap";
import type { RhythmId } from "@/features/viewer/rhythms";
import {
  MeasurementValueKey,
  measurementSourceBadgeLabel,
  measurementSourceTag,
  orderMeasurementSources,
  resolveMeasurementDisplaySources,
  type ProvenancedLike,
} from "@/lib/ecgMeasurementSourceDisplay";

interface Props {
  result: HybridDiagnosisResult;
  isAr: boolean;
  isLight: boolean;
  cardCls: string;
  onEditInputs: () => void;
  onApplyCheck: (checkId: string, flagKey: keyof WizardFeatures) => void;
  measurementSource?: "device_ocr" | "auto_waveform" | "manual" | null;
  /** Per-measurement provenance from the API, so each value is labelled with the source that produced it. */
  measurementProvenance?: Partial<Record<MeasurementValueKey, ProvenancedLike>> | null;
  /** Raw model intervals (`ai_intervals`); tells a model value apart from an image-only estimate. */
  aiIntervals?: Partial<Record<MeasurementValueKey, number | null>> | null;
  /** Values the clinician typed by hand. */
  manualMeasurementKeys?: MeasurementValueKey[] | null;
  showCalibratedPercent?: boolean;
  ecgImageDataUrl?: string | null;
  isSingleLead?: boolean;
  leadReversalAlert?: boolean;
  leadReversalProb?: number;
  /** Server-side QTc provenance: "ai_intervals" means the header had no printed QT/HR. */
  qtcSource?: "printed_header" | "ai_intervals" | "manual" | null;
  /** Per field, what the record itself prints: a value on the paper that could not be read is not the same
   *  as a value the machine never printed, and the card must not call the first one "not printed". */
  headerPrintState?: Record<string, "printed_and_read" | "printed_but_unreadable" | "not_printed"> | null;
  /** The paper scale the analysis ran on. A page read at the wrong gain puts every millivolt on it out by that
   *  factor, so the card says which gain it used and whether the record actually printed one. */
  paperScale?: { speed_mm_s?: number | null; gain_mm_mv?: number | null; gain_source?: string | null; gain_assumed_default?: boolean } | null;
  /** Evaluated V2 ONNX neural heads that fired on this ECG (surfaced transparently as model signals). */
  v2FiredSignals?: { head: string; code: string; label: string; prob: number; evaluated: boolean; reason?: string | null; source?: string }[] | null;
  onListenRhythm?: (rhythmId: RhythmId) => void;
}

/** Short, localized labels for the four engine urgency levels (display only — engine order untouched). */
const URGENCY_LEVELS: { key: string; en: string; ar: string }[] = [
  { key: "NORMAL", en: "Normal", ar: "طبيعي" },
  { key: "ABNORMAL", en: "Abnormal", ar: "غير طبيعي" },
  { key: "URGENT", en: "Urgent", ar: "تقييم سريع" },
  { key: "CRITICAL", en: "Critical", ar: "حرج" },
];

const urgencyShortLabel = (u: string, isAr: boolean) => {
  const hit = URGENCY_LEVELS.find((l) => l.key === u);
  if (!hit) return u;
  return isAr ? hit.ar : hit.en;
};

const urgencyBadgeCls = (u: string, isLight: boolean) => {
  if (u === "CRITICAL") return isLight ? "bg-red-100 border-red-500 text-red-900" : "bg-red-500/25 border-red-400/70 text-red-50";
  if (u === "URGENT") return isLight ? "bg-amber-100 border-amber-500 text-amber-900" : "bg-amber-500/25 border-amber-400/70 text-amber-50";
  if (u === "NORMAL") return isLight ? "bg-teal-100 border-teal-500 text-teal-900" : "bg-teal-500/25 border-teal-400/70 text-teal-50";
  return isLight ? "bg-sky-100 border-sky-500 text-sky-900" : "bg-sky-500/25 border-sky-400/70 text-sky-50";
};

/** Grad-CAM focus regions arrive as fixed English strings from the analysis backend. */
const FOCUS_REGION_AR: Record<string, string> = {
  "Left Zone — Limb Leads (I, II, III / aVR–aVF)": "المنطقة اليسرى — أقطاب الأطراف (I, II, III / aVR–aVF)",
  "Center-Left Zone — Limb / Augmented Leads": "المنطقة الوسطى اليسرى — أقطاب الأطراف والمعززة",
  "Center-Right Zone — Precordial Leads (V1–V4)": "المنطقة الوسطى اليمنى — الأقطاب الصدرية (V1–V4)",
  "Right Zone — Precordial Leads (V4–V6)": "المنطقة اليمنى — الأقطاب الصدرية (V4–V6)",
  "Lower-Right Zone (V6 / Rhythm Strip)": "المنطقة السفلية اليمنى (V6 / شريط الإيقاع)",
  "Lower-Left Zone (Inferior Leads / Rhythm Strip)": "المنطقة السفلية اليسرى (الأقطاب السفلية / شريط الإيقاع)",
  "Rhythm Strip (Bottom Lead II) — RR regularity & P-wave zone": "شريط الإيقاع (ليد II بالأسفل) — انتظام R-R ومنطقة موجة P",
  "Limb Leads (I, II, III)": "أقطاب الأطراف (I, II, III)",
  "Augmented Limb Leads (aVR, aVL, aVF)": "أقطاب الأطراف المعززة (aVR, aVL, aVF)",
  "Anterior / Septal Precordial Leads (V1–V3)": "الأقطاب الصدرية الأمامية والحاجزية (V1–V3)",
  "Lateral Precordial Leads (V4–V6)": "الأقطاب الصدرية الجانبية (V4–V6)",
  "Single-Lead Rhythm Strip (Educational Observations Only — Full 12-Lead Required)": "شريط إيقاع بليد واحد (ملاحظات تعليمية فقط — يلزم تخطيط 12 ليد كامل)",
};

const focusRegionLabel = (region: string, isAr: boolean) => (isAr ? FOCUS_REGION_AR[region] ?? region : region);


interface GuidelineCitation {
  en: string;
  ar: string;
}

function getGuidelineCitation(code: string): GuidelineCitation | null {
  const c = (code || "").toUpperCase();
  if (!c || c === "INSUFFICIENT_DATA") return null;

  if (
    c.includes("STEMI") ||
    c.includes("WELLENS") ||
    c.includes("DE_WINTER") ||
    c.includes("ANTERIOR_SEPTAL_MI") ||
    c.includes("INFERIOR_POSTERIOR_MI") ||
    c.includes("LATERAL_MI") ||
    c.includes("OLD_MI") ||
    c.includes("MYOCARDIAL_INFARCTION") ||
    c.includes("NSTEMI") ||
    c.includes("ISCHEMIA")
  ) {
    return {
      en: "2023 ESC Guidelines for Acute Coronary Syndromes · Fourth Universal Definition of MI (AHA/ACC/ESC 2018)",
      ar: "إرشادات ESC 2023 لمتلازمة الشريان التاجي الحادة · التعريف العالمي الرابع لاحتشاء عضلة القلب (AHA/ACC/ESC 2018)",
    };
  }
  if (c === "ATRIAL_FIBRILLATION") {
    return {
      en: "2023 ACC/AHA/ACCP/HRS Atrial Fibrillation Guideline · 2024 ESC Guidelines for AF Management",
      ar: "إرشادات ACC/AHA/HRS 2023 و ESC 2024 لتشخيص وعلاج الرجفان الأذيني",
    };
  }
  if (
    c === "ATRIAL_FLUTTER" ||
    c.includes("SVT") ||
    c === "WPW_PATTERN" ||
    c === "ATRIAL_ECTOPY"
  ) {
    return {
      en: "2019 ESC Guidelines for Supraventricular Tachycardia · 2015 ACC/AHA/HRS SVT Guideline",
      ar: "إرشادات ESC 2019 و ACC/AHA/HRS 2015 لتسرع القلب فوق البطيني",
    };
  }
  if (
    c.includes("AV_BLOCK") ||
    c === "COMPLETE_HEART_BLOCK" ||
    c.includes("BRADYCARDIA") ||
    c === "PACEMAKER_RHYTHM"
  ) {
    return {
      en: "2018 ACC/AHA/HRS Bradycardia & Conduction Delay Guideline · 2021 ESC Cardiac Pacing Guidelines",
      ar: "إرشادات ACC/AHA/HRS 2018 لبطء القلب وتأخر التوصيل · إرشادات ESC 2021 لمنظمات ضربات القلب",
    };
  }
  if (
    c === "RBBB" ||
    c === "LBBB" ||
    c === "LAFB" ||
    c === "LPFB" ||
    c.includes("FASCICULAR") ||
    c === "IVCD"
  ) {
    return {
      en: "AHA/ACCF/HRS ECG Standardization Recommendations — Part III: Intraventricular Conduction (2009) · 2018 ACC/AHA/HRS",
      ar: "توصيات AHA/ACCF/HRS لتوحيد تفسير التخطيط (الجزء الثالث: اضطرابات التوصيل داخل البطينين) · ACC/AHA/HRS 2018",
    };
  }
  if (
    c.includes("VENTRICULAR") ||
    c.includes("PVC") ||
    c.includes("LONG_QT") ||
    c.includes("BRUGADA")
  ) {
    return {
      en: "2022 ESC Guidelines for Ventricular Arrhythmias & SCD Prevention · 2017 AHA/ACC/HRS VA Guideline",
      ar: "إرشادات ESC 2022 لاضطرابات النظم البطيني والوقاية من الموت القلبي المفاجئ · AHA/ACC/HRS 2017",
    };
  }
  if (c === "LVH" || c === "RVH" || c === "LVH_RVH") {
    return {
      en: "AHA/ACCF/HRS ECG Standardization Recommendations — Part V: Cardiac Chamber Hypertrophy (Circulation 2009)",
      ar: "توصيات AHA/ACCF/HRS لتوحيد تفسير التخطيط (الجزء الخامس: تضخم حجرات القلب · 2009)",
    };
  }
  if (c === "ACUTE_PERICARDITIS" || c === "EARLY_REPOLARIZATION") {
    return {
      en: "2015 ESC Guidelines for Pericardial Diseases · AHA/ACCF/HRS ECG Standardization Part VI (2009)",
      ar: "إرشادات ESC 2015 لأمراض التامور · توصيات AHA/ACCF/HRS لتوحيد تفسير التخطيط (الجزء السادس · 2009)",
    };
  }
  if (c === "HYPERKALEMIA") {
    return {
      en: "2020 AHA Guidelines for CPR & ECC (Hyperkalemia) · KDIGO Clinical Practice Consensus on Dyskalemias",
      ar: "إرشادات AHA 2020 للطوارئ والإنعاش القلبي (فرط بوتاسيوم الدم) · توافق KDIGO السريري",
    };
  }
  if (
    c === "SINUS_TACHYCARDIA" ||
    c === "NORMAL_SINUS_RHYTHM" ||
    c === "DEXTROCARDIA_LEAD_REVERSAL"
  ) {
    return {
      en: "AHA/ACCF/HRS Recommendations for Standardization and Interpretation of the ECG — Parts I & II (2007)",
      ar: "توصيات AHA/ACCF/HRS القياسية لتفسير تخطيط القلب الكهربائي (الجزآن الأول والثاني · 2007)",
    };
  }
  return {
    en: "AHA/ACCF/HRS Recommendations for the Standardization and Interpretation of the Electrocardiogram",
    ar: "توصيات AHA/ACCF/HRS القياسية لتفسير تخطيط القلب الكهربائي",
  };
}

export function EcgResultsPanel({
  result,
  isAr,
  isLight,
  cardCls,
  onEditInputs,
  onApplyCheck,
  measurementSource,
  measurementProvenance = null,
  aiIntervals = null,
  manualMeasurementKeys = null,
  showCalibratedPercent = false,
  ecgImageDataUrl = null,
  isSingleLead = false,
  leadReversalAlert = false,
  leadReversalProb = 0,
  qtcSource = null,
  headerPrintState = null,
  paperScale = null,
  v2FiredSignals = null,
  onListenRhythm,
}: Props) {
  const [exportingSlide, setExportingSlide] = useState(false);
  const [exportingLight, setExportingLight] = useState(false);
  const [copiedHandoff, setCopiedHandoff] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  // Expandable inline Inv/TTT drawer for each Co-Existing Confirmed Diagnosis inside the main panel
  const [expandedCoDx, setExpandedCoDx] = useState<string | null>(null);

  const urgencyBannerStyle = (u: string, insufficient: boolean) => {
    if (insufficient) {
      return isLight
        ? "bg-amber-100/90 border-amber-500/80 text-amber-950"
        : "bg-amber-500/18 border-amber-400/70 text-amber-50";
    }
    if (u === "CRITICAL") {
      return isLight
        ? "bg-red-100/90 border-red-500/80 text-red-950"
        : "bg-red-500/20 border-red-500/70 text-red-50";
    }
    if (u === "URGENT") {
      return isLight
        ? "bg-amber-100/85 border-amber-500/75 text-amber-950"
        : "bg-amber-500/18 border-amber-400/65 text-amber-50";
    }
    if (u === "NORMAL") {
      return isLight
        ? "bg-teal-100/85 border-teal-500/70 text-teal-950"
        : "bg-teal-500/16 border-teal-400/55 text-teal-50";
    }
    return isLight
      ? "bg-sky-100/85 border-sky-500/70 text-slate-900"
      : "bg-sky-500/16 border-sky-400/55 text-sky-50";
  };

  // 3-Level Evidence Meter (Low / Moderate / High — never color-only, respects showCalibratedPercent)
  const renderEvidenceMeter = (f: typeof primary) => {
    if (!f || !("concordanceLevel" in f)) return null;
    const level = f.concordanceLevel === "strong" ? 3 : f.concordanceLevel === "moderate" ? 2 : 1;
    const label =
      level === 3
        ? isAr ? "دليل قوي" : "High Evidence"
        : level === 2
          ? isAr ? "دليل متوسط" : "Moderate Evidence"
          : isAr ? "دليل مبدئي" : "Low Evidence";
    const pct = "fusionConfidence" in f && f.fusionConfidence > 0 ? Math.round(f.fusionConfidence * 100) : null;
    const barColor =
      level === 3 ? "bg-teal-400" : level === 2 ? "bg-amber-400" : "bg-slate-400";
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:py-1 rounded-full text-[10.5px] font-bold border whitespace-nowrap ${
          isLight ? "bg-white/75 border-slate-300 text-slate-800" : "bg-black/30 border-white/15 text-slate-100"
        }`}
      >
        <span className="inline-flex items-end gap-0.5 h-3" aria-hidden="true">
          {[1, 2, 3].map((idx) => (
            <span
              key={idx}
              className={`w-1 rounded-full ${idx === 1 ? "h-1.5" : idx === 2 ? "h-2.5" : "h-3"} ${
                idx <= level ? barColor : isLight ? "bg-slate-300" : "bg-white/20"
              }`}
            />
          ))}
        </span>
        <span>{label}</span>
        {showCalibratedPercent && pct !== null && <span className="font-mono opacity-85">({pct}%)</span>}
      </span>
    );
  };

  const m = result.rulesResult.measurements;
  const subCardCls = isLight
    ? "border-slate-200/90 bg-white/75 text-slate-900"
    : "border-white/10 bg-[#0a1224]/65 text-slate-100";

  // Certainty-Gated Multi-Diagnosis: Primary + all additional CONFIRMED co-existing diagnoses (up to 4 total; zero unverified)
  const activeOnly = result.primaryFindings.filter((f) => !("isDemoted" in f && f.isDemoted));
  // When every finding is withheld there is nothing to headline. Falling back to a withheld finding would
  // put a diagnosis the card refuses to back with a number at the top of the card, which is the same
  // contradiction in the other direction.
  const allDemoted = activeOnly.length === 0 && result.primaryFindings.some((f) => "isDemoted" in f && f.isDemoted);
  const withheldFindings = result.primaryFindings.filter((f) => "isDemoted" in f && f.isDemoted);
  const primary =
    activeOnly[0] ??
    (allDemoted
      ? ({
          code: "NO_CONFIRMED_FINDING",
          urgency: "NORMAL",
          name_en: "No confirmed diagnosis - the findings for this record are withheld",
          name_ar: "لا يوجد تشخيص مؤكد - تشخيصات هذا السجل محبوسة",
        } as unknown as (typeof result.primaryFindings)[number])
      : result.primaryFindings[0]);
  const isInsufficient = primary?.code === "INSUFFICIENT_DATA";
  // FIX 5: Render ALL confirmed co-existing findings (no .slice(1, 4) truncation)
  // Cap co-existing confirmed diagnoses to max 2 (Primary + up to 2 secondary)
  const coExisting = isInsufficient
    ? []
    : activeOnly.slice(1).filter((f) => !("isConfirmed" in f) || f.isConfirmed).slice(0, 2);

  const isAfibCase = [primary, ...coExisting].some(
    (f) =>
      f &&
      ["ATRIAL_FIBRILLATION", "ATRIAL_FIBRILLATION_RVR", "ATRIAL_FLUTTER", "SECONDARY_AFIB_RVR", "SECONDARY_AFIB_SEPSIS_FEVER"].includes(
        f.code
      )
  );

  const primaryInvTtt = primary
    ? getClinicalInvTtt(primary.code, primary.immediate_action_en, primary.immediate_action_ar, primary.name_en)
    : null;

  // Always display full English medical term before abbreviation (never translated to Arabic)
  const FULL_MED_TITLES: Record<string, string> = {
    NORMAL_SINUS_RHYTHM: "Normal Sinus Rhythm (NSR)",
    NO_ABNORMALITY_IN_ASSESSED_PARAMETERS: "Normal Sinus Rhythm — No Abnormality in Assessed Parameters (NSR)",
    STEMI: "ST-Elevation Myocardial Infarction (STEMI)",
    ANTERIOR_SEPTAL_MI: "Anterior / Septal ST-Elevation Myocardial Infarction (Anterior STEMI)",
    INFERIOR_POSTERIOR_MI: "Inferior / Posterior ST-Elevation Myocardial Infarction (Inferior STEMI)",
    LATERAL_MI: "Lateral ST-Elevation Myocardial Infarction (Lateral STEMI)",
    POSTERIOR_STEMI: "Posterior ST-Elevation Myocardial Infarction (Posterior STEMI)",
    RV_STEMI: "Right Ventricular ST-Elevation Myocardial Infarction (RV STEMI)",
    NSTEMI_ISCHEMIA: "Non-ST-Elevation Myocardial Infarction / Myocardial Ischemia (NSTEMI)",
    LMCA_OCCLUSION: "Left Main Coronary Artery Occlusion Pattern (LMCA)",
    DE_WINTER_T_WAVES: "De Winter T-Wave Pattern (Proximal LAD Occlusion)",
    WELLENS_SYNDROME: "Wellens Syndrome (Critical Proximal LAD Stenosis)",
    SGARBOSSA_POSITIVE: "Sgarbossa-Positive Acute Myocardial Infarction (LBBB / Paced STEMI Equivalent)",
    ATRIAL_FIBRILLATION: "Atrial Fibrillation (AFib)",
    ATRIAL_FLUTTER: "Atrial Flutter (AFlutter)",
    SVT_TACHYCARDIA: "Supraventricular Tachycardia (SVT)",
    SVT_NARROW: "Narrow-Complex Supraventricular Tachycardia (SVT)",
    SINUS_TACHYCARDIA: "Sinus Tachycardia (STach)",
    TACHYCARDIA_UNSPECIFIED: "Tachycardia (Unspecified)",
    SINUS_BRADYCARDIA: "Sinus Bradycardia",
    BRADYCARDIA: "Bradycardia",
    MARKED_BRADYCARDIA: "Marked Bradycardia",
    VENTRICULAR_TACHYCARDIA: "Ventricular Tachycardia (VT)",
    VT_MONOMORPHIC: "Monomorphic Ventricular Tachycardia (Monomorphic VT)",
    VF_OR_POLYMORPHIC_VT: "Ventricular Fibrillation / Polymorphic Ventricular Tachycardia (VF / PMVT)",
    VF_OR_ASYSTOLE: "Ventricular Fibrillation / Asystole (VF / Asystole)",
    TORSADES_DE_POINTES: "Torsades de Pointes (TdP)",
    MAT: "Multifocal Atrial Tachycardia (MAT)",
    JUNCTIONAL_RHYTHM: "Junctional Escape Rhythm",
    LBBB: "Left Bundle Branch Block (LBBB)",
    RBBB: "Right Bundle Branch Block (RBBB)",
    FASCICULAR_BLOCK: "Left Anterior / Posterior Fascicular Block (LAFB / LPFB)",
    LAFB: "Left Anterior Fascicular Block (LAFB)",
    LPFB: "Left Posterior Fascicular Block (LPFB)",
    BIFASCICULAR_BLOCK: "Bifascicular Block (RBBB + LAFB / LPFB)",
    TRIFASCICULAR_BLOCK_PATTERN: "Trifascicular Block Pattern (RBBB + LAFB/LPFB + 1st-Degree AVB)",
    FIRST_DEGREE_AV_BLOCK: "First-Degree Atrioventricular Block (1st-Degree AVB)",
    MOBITZ_I_AV_BLOCK: "Second-Degree Atrioventricular Block — Mobitz Type I (Wenckebach)",
    MOBITZ_TYPE_1_WENCKEBACH: "Second-Degree Atrioventricular Block — Mobitz Type I (Wenckebach)",
    MOBITZ_II_AV_BLOCK: "Second-Degree Atrioventricular Block — Mobitz Type II (Mobitz II AVB)",
    MOBITZ_TYPE_2_AV_BLOCK: "Second-Degree Atrioventricular Block — Mobitz Type II (Mobitz II AVB)",
    HIGH_GRADE_AV_BLOCK: "High-Grade Atrioventricular Block (High-Grade AVB)",
    HIGH_GRADE_OR_2_TO_1_AV_BLOCK: "High-Grade / 2:1 Atrioventricular Block (2:1 AVB)",
    COMPLETE_HEART_BLOCK: "Third-Degree / Complete Heart Block (CHB)",
    THIRD_DEGREE_COMPLETE_AV_BLOCK: "Third-Degree / Complete Atrioventricular Block (CHB)",
    VAGAL_AV_BLOCK_BENIGN: "Benign Vagally Mediated Atrioventricular Block (Vagal AVB)",
    LVH: "Left Ventricular Hypertrophy (LVH)",
    LVH_STRAIN: "Left Ventricular Hypertrophy with Strain Pattern (LVH Strain)",
    RVH: "Right Ventricular Hypertrophy (RVH)",
    HCM_PATTERN: "Hypertrophic Cardiomyopathy Pattern (HCM)",
    WPW_PATTERN: "Wolff-Parkinson-White Pre-Excitation Pattern (WPW)",
    PRE_EXCITED_AFIB: "Pre-Excited Atrial Fibrillation (WPW + AFib)",
    PREEXCITED_AF: "Pre-Excited Atrial Fibrillation (WPW + AFib)",
    LONG_QT: "Prolonged QT Interval (Long QT)",
    LONG_QT_CRITICAL: "Critical QT Prolongation — Torsades Risk (Critical Long QT)",
    SHORT_QT: "Short QT Interval (Short QT)",
    BRUGADA_TYPE_1: "Brugada Syndrome Pattern — Type 1 (Coved ST Elevation)",
    BRUGADA_TYPE_2: "Brugada Pattern — Type 2 (Saddleback ST Elevation)",
    BRUGADA_PATTERN_DRUG_INDUCED: "Drug-Induced Brugada Pattern",
    ACUTE_PERICARDITIS: "Acute Pericarditis",
    EARLY_REPOLARIZATION: "Benign Early Repolarization (BER)",
    PULMONARY_EMBOLISM: "Pulmonary Embolism / Right Ventricular Strain Pattern (PE)",
    PULMONARY_EMBOLISM_S1Q3T3: "Pulmonary Embolism Pattern (PE / S1Q3T3)",
    CARDIAC_TAMPONADE_SUSPECTED: "Suspected Cardiac Tamponade",
    HYPERKALEMIA: "Hyperkalemia",
    HYPERKALEMIA_SEVERE: "Severe Hyperkalemia",
    HYPOKALEMIA: "Hypokalemia",
    HYPOTHERMIA_OSBORN: "Hypothermia — Osborn J-Wave Pattern",
    TCA_SODIUM_BLOCKADE: "Sodium-Channel Blocker / Tricyclic Antidepressant Toxicity (TCA)",
    TCA_TOXICITY: "Tricyclic Antidepressant Toxicity (TCA)",
    PACEMAKER_RHYTHM: "Ventricular Paced Rhythm (Pacemaker)",
    PACEMAKER_DEMAND_INHIBITION: "Normal Demand Pacemaker Function",
    PVC_BIGEMINY: "Premature Ventricular Contractions — Bigeminy (PVC Bigeminy)",
    PVC_VENTRICULAR_ECTOPY: "Premature Ventricular Contractions (PVCs)",
    VENTRICULAR_ECTOPY: "Premature Ventricular Contractions (PVCs)",
    PAC_ATRIAL_ECTOPY: "Premature Atrial Contractions (PACs)",
    ATRIAL_ECTOPY: "Premature Atrial Contractions (PACs)",
    IVCD: "Non-Specific Intraventricular Conduction Delay (IVCD)",
    DEXTROCARDIA_LEAD_REVERSAL: "Suspected Limb Lead Reversal vs Dextrocardia",
    LEAD_REVERSAL_RA_LA: "Right Arm – Left Arm Lead Reversal (RA–LA Swap)",
    TAKOTSUBO_CARDIOMYOPATHY: "Takotsubo (Stress-Induced) Cardiomyopathy",
    ARTIFACT_LEAD_FAULT: "Motion Artifact / Loose Lead Fault",
    INSUFFICIENT_DATA: "Insufficient ECG Data for Definitive Diagnosis",
  };
  const formatDxTitle = (code: string, nameEn: string) => FULL_MED_TITLES[code] || nameEn;

  const sourceLabel = (src: string) => {
    if (src === "printed_interpretation") return isAr ? "قراءة الجهاز (مطبوع على الورق)" : "Device Reading (printed on the record)";
    if (src === "context_override") return isAr ? "سياق المريض والفايتلز" : "Vitals & Context";
    if (src === "ai_model") return isAr ? "قياسات مساعدة بالـ AI (بانتظار مراجعة الطبيب)" : "AI-Assisted Measurements (Pending Sign-off)";
    if (src === "case_kb") return isAr ? "حالة مرجعية" : "Reference Case";
    return isAr ? "محرك القواعد" : "Rules Engine";
  };

  const concordancePill = (f: typeof primary) => {
    if (!f || !("concordanceLevel" in f)) return null;
    const cls =
      f.concordanceLevel === "strong"
        ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/40"
        : f.concordanceLevel === "moderate"
          ? "bg-amber-500/20 text-amber-200 border-amber-400/40"
          : "bg-slate-700/60 text-slate-200 border-slate-500/40";
    return (
      <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${cls}`}>
        {isAr ? f.concordanceLabelAr : f.concordanceLabelEn}
      </span>
    );
  };

  // Source of every value actually on the card, resolved from measurement_provenance per measurement.
  // A card can mix sources (e.g. header HR/PR/QRS with a model-derived QT), so the badge names all of them.
  const displaySources = resolveMeasurementDisplaySources({
    values: { hr_bpm: m.hr_bpm, pr_ms: m.pr_ms, qrs_ms: m.qrs_ms, qt_ms: m.qt_ms, axis_deg: m.axis_deg },
    provenance: measurementProvenance,
    aiIntervals,
    manualKeys: manualMeasurementKeys,
    qtcSource,
    fallbackSource: measurementSource,
  });
  const cardSources = orderMeasurementSources(displaySources);
  const measurementSourceBadge = measurementSourceBadgeLabel(cardSources, isAr);

  return (
    <div className="space-y-3">
      {/* TOP PRIMARY DIAGNOSIS BANNER — Clean inline Inv & TTT panels (no redundant top buttons) */}
      {primary && (
        <div
          className={`cb-glass-card px-5 py-4 space-y-3 ${urgencyBannerStyle(
            result.finalUrgency,
            isInsufficient
          )}`}
        >
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
              {isInsufficient ? (
                <AlertTriangle className={`w-6 h-6 shrink-0 mt-0.5 ${isLight ? "text-amber-700" : "text-amber-300"}`} />
              ) : result.finalUrgency === "CRITICAL" ? (
                <AlertOctagon className={`w-6 h-6 shrink-0 mt-0.5 ${isLight ? "text-red-700" : "text-red-300"}`} />
              ) : result.finalUrgency === "URGENT" ? (
                <AlertTriangle className={`w-6 h-6 shrink-0 mt-0.5 ${isLight ? "text-amber-700" : "text-amber-300"}`} />
              ) : (
                <CheckCircle2 className={`w-6 h-6 shrink-0 mt-0.5 ${isLight ? "text-teal-700" : "text-teal-300"}`} />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span
                    className={`inline-flex items-baseline gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded border whitespace-nowrap ${urgencyBadgeCls(allDemoted ? "ABNORMAL" : result.finalUrgency, isLight)}`}
                  >
                    <span className="font-mono">{allDemoted ? (isAr ? "محبوس" : "WITHHELD") : result.finalUrgency}</span>
                    <span className="font-bold normal-case tracking-normal">· {allDemoted ? (isAr ? "لا تشخيص مؤكد" : "no confirmed finding") : urgencyShortLabel(result.finalUrgency, isAr)}</span>
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/15 whitespace-nowrap">
                    {sourceLabel(primary.source)}
                  </span>
                  {!isInsufficient && renderEvidenceMeter(primary)}
                </div>
                {isAr && primary.name_ar ? (
                  <>
                    <div dir="rtl" className="font-black text-base sm:text-lg leading-snug mt-1.5 break-words text-start">
                      {primary.name_ar}
                    </div>
                    <div dir="ltr" className="text-[10.5px] font-semibold opacity-75 mt-0.5 break-words text-start">
                      {formatDxTitle(primary.code, primary.name_en)}
                    </div>
                  </>
                ) : (
                  <div dir="ltr" className="font-black text-base sm:text-lg leading-snug mt-1.5 break-words text-start">
                    {formatDxTitle(primary.code, primary.name_en)}
                  </div>
                )}
                {/* Compact monochromatic stepped-gradient urgency dots — single color family, active severity glows larger */}
                {!allDemoted && (
                <div
                  className={`inline-flex items-center gap-2 mt-2 px-2.5 py-1 rounded-full border ${
                    isLight ? "bg-white/70 border-slate-200" : "bg-black/30 border-white/10"
                  }`}
                  role="list"
                  aria-label={isAr ? "درجة الخطورة" : "Urgency level"}
                >
                  {URGENCY_LEVELS.map((lv, idx) => {
                    const active = lv.key === result.finalUrgency;
                    const monoSteps =
                      result.finalUrgency === "CRITICAL"
                        ? ["bg-rose-300/30", "bg-rose-400/50", "bg-rose-500/75", "bg-rose-500"]
                        : result.finalUrgency === "URGENT"
                          ? ["bg-amber-200/30", "bg-amber-300/50", "bg-amber-400/75", "bg-amber-500/90"]
                          : result.finalUrgency === "NORMAL"
                            ? ["bg-emerald-200/30", "bg-emerald-300/50", "bg-emerald-400/75", "bg-emerald-500/90"]
                            : ["bg-sky-200/30", "bg-sky-300/50", "bg-sky-400/75", "bg-sky-500/90"];
                    const activeGlow =
                      result.finalUrgency === "CRITICAL"
                        ? "bg-rose-500 shadow-[0_0_14px_4px_rgba(244,63,94,0.95)] ring-2 ring-rose-200/90 animate-pulse"
                        : result.finalUrgency === "URGENT"
                          ? "bg-amber-400 shadow-[0_0_12px_3px_rgba(251,191,36,0.9)] ring-2 ring-amber-200/80"
                          : result.finalUrgency === "NORMAL"
                            ? "bg-emerald-400 shadow-[0_0_12px_3px_rgba(52,211,153,0.85)] ring-2 ring-emerald-200/80"
                            : "bg-sky-400 shadow-[0_0_12px_3px_rgba(56,189,248,0.85)] ring-2 ring-sky-200/80";
                    const dotColor = active ? activeGlow : monoSteps[idx] ?? monoSteps[0];
                    return (
                      <span
                        key={lv.key}
                        role="listitem"
                        aria-current={active ? "true" : undefined}
                        title={isAr ? lv.ar : lv.en}
                        className={`rounded-full transition-all duration-300 ${
                          active ? "w-3.5 h-3.5 scale-110" : "w-2 h-2"
                        } ${dotColor}`}
                      />
                    );
                  })}
                  <span className={`text-[10px] font-extrabold ps-1 ${isLight ? "text-slate-700" : "text-slate-200"}`}>
                    {urgencyShortLabel(result.finalUrgency, isAr)}
                  </span>
                </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto sm:shrink-0">
              {(() => {
                const primarySound = !isInsufficient ? getHeartRhythmForEcgCode(primary?.code) : null;
                if (!primarySound || !onListenRhythm) return null;
                return (
                  <button
                    type="button"
                    onClick={() => onListenRhythm(primarySound.rhythmId)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[42px] px-3 py-1.5 rounded-full border border-emerald-400/60 bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-100 text-[11px] sm:text-xs font-extrabold cursor-pointer transition"
                    title={isAr ? `استمع لصوت ${primarySound.labelAr}` : `Listen to ${primarySound.labelEn}`}
                  >
                    <Volume2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{isAr ? "اسمع الصوت" : "Listen Sound"}</span>
                  </button>
                );
              })()}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setExportMenuOpen((v) => !v)}
                  className="cb-btn-primary inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[42px] px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-extrabold cursor-pointer"
                >
                  {exportingSlide || exportingLight ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : copiedHandoff ? (
                    <Check className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Download className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">
                    {copiedHandoff ? (isAr ? "تم النسخ" : "Copied") : isAr ? "تصدير / طباعة" : "Export"}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${exportMenuOpen ? "rotate-180" : ""}`} />
                </button>
                {exportMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setExportMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div
                      className={`absolute end-0 mt-1.5 w-52 rounded-2xl border p-1.5 shadow-2xl backdrop-blur-xl z-40 space-y-1 ${
                        isLight
                          ? "bg-white/95 border-slate-200 text-slate-900"
                          : "bg-slate-950/95 border-white/15 text-slate-100"
                      }`}
                    >
                      <button
                        type="button"
                        disabled={exportingSlide}
                        onClick={async () => {
                          setExportMenuOpen(false);
                          setExportingSlide(true);
                          try {
                            await downloadEcgReportSlide({
                              result,
                              isAr,
                              ecgImageDataUrl,
                              measurementSource,
                              measurementProvenance,
                              aiIntervals,
                              manualMeasurementKeys,
                              qtcSource,
                              theme: "dark",
                            });
                          } finally {
                            setExportingSlide(false);
                          }
                        }}
                        className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                          isLight ? "hover:bg-slate-100" : "hover:bg-white/10"
                        }`}
                      >
                        <Download className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        <span>{isAr ? "سلايد داكن (صورة)" : "Dark Slide (PNG)"}</span>
                      </button>
                      <button
                        type="button"
                        disabled={exportingLight}
                        onClick={async () => {
                          setExportMenuOpen(false);
                          setExportingLight(true);
                          try {
                            await downloadEcgReportSlide({
                              result,
                              isAr,
                              ecgImageDataUrl,
                              measurementSource,
                              measurementProvenance,
                              aiIntervals,
                              manualMeasurementKeys,
                              qtcSource,
                              theme: "light",
                            });
                          } finally {
                            setExportingLight(false);
                          }
                        }}
                        className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                          isLight ? "hover:bg-slate-100" : "hover:bg-white/10"
                        }`}
                      >
                        <Printer className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        <span>{isAr ? "تقرير طباعة فاتح" : "Light Print Report"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setExportMenuOpen(false);
                          const text = buildClinicalHandoffText({
                            result,
                            isAr,
                            ecgImageDataUrl,
                            measurementSource,
                            measurementProvenance,
                            aiIntervals,
                            manualMeasurementKeys,
                            qtcSource,
                          });
                          try {
                            await navigator.clipboard.writeText(text);
                            setCopiedHandoff(true);
                            setTimeout(() => setCopiedHandoff(false), 2200);
                          } catch {}
                        }}
                        className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                          isLight ? "hover:bg-slate-100" : "hover:bg-white/10"
                        }`}
                      >
                        <ClipboardCopy className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>{isAr ? "نسخ ملخص للواتساب" : "Copy WhatsApp Summary"}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
              {!isSingleLead && (
                <button
                  type="button"
                  onClick={onEditInputs}
                  className={`inline-flex items-center justify-center min-h-[40px] sm:min-h-[44px] px-3 sm:px-3.5 py-2 rounded-full border text-[11px] sm:text-xs font-bold cursor-pointer sm:shrink-0 cb-hover-lift ${isLight ? "bg-white/75 border-slate-300 text-slate-900 hover:bg-white" : "bg-black/30 hover:bg-black/45 border-white/20 text-white"}`}
                >
                  {isAr ? "تعديل الاختيارات" : "Edit Inputs"}
                </button>
              )}
            </div>
          </div>

          {isSingleLead && (
            <div className={`rounded-xl border px-3.5 py-2.5 text-xs font-extrabold flex items-start gap-2 ${isLight ? "bg-cyan-100/90 border-cyan-500/80 text-cyan-950" : "bg-cyan-950/60 border-cyan-400/60 text-cyan-100"}`}>
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-cyan-400" />
              <span>
                {isAr
                  ? "⚠️ وضع تعليمي فقط (ليد واحد): لم يتم الاعتماد على البطاقات السريرية لأن الإدخال ليد واحد — هذه النتيجة تعليمية وليست تشخيصية سريرية."
                  : "⚠️ Educational Mode Only (Single-Lead): Clinical cards were NOT used because a single lead was provided — this output is educational, not clinical diagnosis."}
              </span>
            </div>
          )}

          {/* Legacy single-model v2 raw signal strip removed in v5.5: all 5 models + clinical rules are unified in primary + coExisting findings */}
      {leadReversalAlert && (
            <div className={`rounded-xl border px-3.5 py-2.5 text-xs font-extrabold flex items-start gap-2 ${isLight ? "bg-amber-100 border-amber-500 text-amber-950" : "bg-amber-950/60 border-amber-400/70 text-amber-100"}`}>
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <span>
                {isAr
                  ? `⚠️ اشتباه عكس أقطاب الأطراف (سكور كاشف الأقطاب ${Math.round(leadReversalProb * 100)}%) — تأكد من تركيب أقطاب RA / LA / LL قبل اعتماد التشخيص.`
                  : `⚠️ Possible limb lead reversal (Reversal Detector Score ${Math.round(leadReversalProb * 100)}%) — confirm RA/LA/LL placement before acting.`}
              </span>
            </div>
          )}

          {/* Scoped Card Action Warning Line (plain line on NSR+symptoms, action line on escalated findings) */}
          {primary && ((primary as { cardWarningEn?: string | null }).cardWarningEn || (primary as { cardWarningAr?: string | null }).cardWarningAr) && (
            (primary as { isPlainNote?: boolean }).isPlainNote ? (
              <p className={`text-xs leading-relaxed ${isLight ? "text-slate-700" : "text-slate-200"}`}>
                {isAr ? (primary as { cardWarningAr?: string | null }).cardWarningAr : (primary as { cardWarningEn?: string | null }).cardWarningEn}
              </p>
            ) : (
              <div className={`rounded-xl border px-3.5 py-2 text-xs font-semibold ${isLight ? "bg-amber-50 border-amber-300 text-amber-950" : "bg-amber-950/40 border-amber-400/40 text-amber-100"}`}>
                {isAr ? (primary as { cardWarningAr?: string | null }).cardWarningAr : (primary as { cardWarningEn?: string | null }).cardWarningEn}
              </div>
            )
          )}

          {(result.cardsAutoDisabled || result.standaloneWarnings?.some((sw) => sw.code === "CLINICAL_CARDS_AUTO_DISABLED")) && (
            <div
              data-testid="cards-auto-disabled-banner"
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold flex items-start gap-2 ${isLight ? "bg-sky-50 border-sky-300 text-sky-950" : "bg-sky-950/50 border-sky-400/50 text-sky-100"}`}
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-sky-400" />
              <span>
                {isAr
                  ? "تشخيص مكتمل من التخطيط وحده: هذه النتيجة لا تحتاج بطاقات سريرية — تم تعطيل أثر اختيارات البطاقات تلقائياً."
                  : "Self-contained ECG diagnosis: this finding does not require clinical cards — clinical card selections were automatically disabled."}
              </span>
            </div>
          )}

          {result.standaloneWarnings && result.standaloneWarnings.filter((sw) => sw.code !== "CLINICAL_CARDS_AUTO_DISABLED").length > 0 && (
            <div className="space-y-1">
              {result.standaloneWarnings
                .filter((sw) => sw.code !== "CLINICAL_CARDS_AUTO_DISABLED")
                .map((sw) => (
                  <p key={sw.code} className={`text-xs leading-relaxed ${isLight ? "text-slate-700" : "text-slate-200"}`}>
                    • {isAr ? sw.text_ar : sw.text_en}
                  </p>
                ))}
            </div>
          )}

          {/* Mandatory Safety Warning on Insufficient Certainty (never looks normal/green) */}
          {isInsufficient && (
            <div className={`rounded-xl border px-3.5 py-2.5 text-xs font-extrabold flex items-center gap-2 ${isLight ? "bg-amber-200/70 border-amber-500/70 text-amber-950" : "bg-amber-950/55 border-amber-400/60 text-amber-100"}`}>
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                {isAr
                  ? "هذا لا يستبعد وجود حالة طارئة — راجع التخطيط يدوياً أو صعّد الحالة فوراً."
                  : "This does NOT rule out an emergency — verify manually / escalate."}
              </span>
            </div>
          )}

          {/* Primary Textbook Clinical Explanation */}
          <p className="text-xs sm:text-[13px] leading-relaxed opacity-95">
            {isAr ? primary.explanation_ar : primary.explanation_en}
          </p>

          {/* Unified Investigations & Management (Guideline-Backed) — clean premium layout */}
          {!isInsufficient && (() => {
            const ref = getGuidelineCitation(primary.code);
            return (
              <div className={`rounded-2xl border p-3.5 space-y-3 mt-1 ${isLight ? "bg-slate-50/95 border-slate-200 text-slate-900" : "bg-[#0d1424]/90 border-[#1f2b44] text-slate-100"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/70">
                  <div className="text-xs sm:text-[13px] font-bold tracking-tight">
                    {isAr ? "الفحوصات وخطة التعامل (Guideline-Backed)" : "Management & Guideline-Backed Actions"}
                  </div>
                  {ref && (
                    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium ${isLight ? "bg-white border-slate-300 text-slate-700" : "bg-slate-900 border-slate-700 text-slate-300"}`}>
                      <BookOpen className="w-3 h-3 shrink-0 text-slate-400" />
                      <span className="truncate max-w-[260px]">{isAr ? ref.ar : ref.en}</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className={`rounded-xl border p-3 space-y-1.5 ${isLight ? "bg-white border-slate-200" : "bg-[#111827] border-slate-800/90"}`}>
                    <div className="text-[11px] font-semibold text-rose-300 flex items-center gap-1.5">
                      <Pill className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAr ? "التعامل الفوري والأمان (Immediate / Safety)" : "Immediate / Safety Actions"}</span>
                    </div>
                    <p className={`text-[12px] leading-relaxed ${isLight ? "text-slate-700" : "text-slate-200"}`}>
                      {isAr ? (primaryInvTtt?.ttt_ar ?? primary.immediate_action_ar ?? "") : (primaryInvTtt?.ttt_en ?? primary.immediate_action_en ?? "")}
                    </p>
                  </div>

                  <div className={`rounded-xl border p-3 space-y-1.5 ${isLight ? "bg-white border-slate-200" : "bg-[#111827] border-slate-800/90"}`}>
                    <div className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
                      <FlaskConical className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                      <span>{isAr ? "الفحوصات المطلوبة (Workup & Investigations)" : "Recommended Investigations"}</span>
                    </div>
                    <p className={`text-[12px] leading-relaxed ${isLight ? "text-slate-700" : "text-slate-300"}`}>
                      {isAr ? (primaryInvTtt?.inv_ar ?? primary.explanation_ar ?? "") : (primaryInvTtt?.inv_en ?? primary.explanation_en ?? "")}
                    </p>
                  </div>
                </div>

                <p className={`text-[10.5px] leading-snug ${isLight ? "text-slate-500" : "text-slate-400"}`}>
                  {isAr
                    ? "للدعم السريري والتعليم فقط — أي إجراء علاجي حساس يتطلب مراجعة وتوقيع الطبيب المعالج."
                    : "Clinical decision support only — high-risk interventions require treating physician review & sign-off."}
                </p>
              </div>
            );
          })()}

          {/* Co-Existing Confirmed Diagnoses INSIDE the same Primary Panel (Name Only + '+' + Certainty %) */}
          {!isInsufficient && coExisting.length > 0 && (
            <div className="pt-2 mt-1 border-t border-white/15 space-y-1.5">
              <div className="cb-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wide select-none pointer-events-none">
                <Activity className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isAr ? "تشخيصات أخرى مؤكدة في نفس التخطيط" : "Other Confirmed Diagnoses"}
                </span>
              </div>
              <div className="space-y-1.5">
                {coExisting.map((dx) => {
                  const isOpen = expandedCoDx === dx.code;
                  const dxInvTtt = getClinicalInvTtt(dx.code, dx.immediate_action_en, dx.immediate_action_ar, dx.name_en);
                  const certPct = "fusionConfidence" in dx ? Math.round(dx.fusionConfidence * 100) : null;
                  return (
                    <div key={dx.code} className="rounded-xl bg-black/25 border border-white/15 overflow-hidden">
                      <div className="w-full min-h-[44px] px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-white/5 transition">
                        <button
                          type="button"
                          onClick={() => setExpandedCoDx((cur) => (cur === dx.code ? null : dx.code))}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-start cursor-pointer"
                        >
                          <span className="w-5 h-5 rounded-md bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                            {isOpen ? <Minus className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                          </span>
                          <span
                            className={`shrink-0 text-[9.5px] font-black px-1.5 py-0.5 rounded border whitespace-nowrap ${urgencyBadgeCls(dx.urgency, isLight)}`}
                          >
                            {urgencyShortLabel(dx.urgency, isAr)}
                          </span>
                          <span
                            dir={isAr && dx.name_ar ? "rtl" : "ltr"}
                            className="font-extrabold text-xs sm:text-[13px] leading-snug break-words text-start"
                          >
                            {isAr && dx.name_ar ? dx.name_ar : formatDxTitle(dx.code, dx.name_en)}
                          </span>
                        </button>
                        {(() => {
                          const dxSound = getHeartRhythmForEcgCode(dx.code);
                          if (!dxSound || !onListenRhythm) return null;
                          return (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onListenRhythm(dxSound.rhythmId);
                              }}
                              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-emerald-400/50 bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-100 text-[10.5px] font-extrabold cursor-pointer transition"
                              title={isAr ? `استمع لصوت ${dxSound.labelAr}` : `Listen to ${dxSound.labelEn}`}
                            >
                              <Volume2 className="w-3 h-3 shrink-0" />
                              <span>{isAr ? "الصوت" : "Sound"}</span>
                            </button>
                          );
                        })()}
                      </div>

                      {isOpen && (
                        <div className="px-3 pb-3 pt-1 border-t border-white/10 space-y-2">
                          <p className="text-[11.5px] leading-relaxed opacity-90">
                            {isAr ? dx.explanation_ar : dx.explanation_en}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div className="rounded-lg bg-black/30 border border-cyan-300/30 px-2.5 py-2 space-y-0.5">
                              <div className="text-[10.5px] font-black text-cyan-200 flex items-center gap-1">
                                <FlaskConical className="w-3 h-3 shrink-0" />
                                <span>{isAr ? "الفحوصات" : "Investigations (Inv)"}</span>
                              </div>
                              <p className="text-[11.5px] leading-relaxed opacity-95">
                                {isAr ? dxInvTtt.inv_ar : dxInvTtt.inv_en}
                              </p>
                            </div>
                            <div className="rounded-lg bg-black/30 border border-emerald-300/30 px-2.5 py-2 space-y-0.5">
                              <div className="text-[10.5px] font-black text-emerald-200 flex items-center gap-1">
                                <Pill className="w-3 h-3 shrink-0" />
                                <span>{isAr ? "العلاج" : "Treatment (TTT)"}</span>
                              </div>
                              <p className="text-[11.5px] leading-relaxed opacity-95">
                                {isAr ? dxInvTtt.ttt_ar : dxInvTtt.ttt_en}
                              </p>
                            </div>
                          </div>
                          {(() => {
                            const dxRef = getGuidelineCitation(dx.code);
                            if (!dxRef) return null;
                            return (
                              <div className={`rounded-lg border px-2.5 py-1.5 text-[10.5px] leading-relaxed flex items-start gap-1.5 ${isLight ? "bg-indigo-50/85 border-indigo-200 text-indigo-950" : "bg-indigo-500/10 border-indigo-400/25 text-indigo-100/90"}`}>
                                <BookOpen className={`w-3 h-3 shrink-0 mt-0.5 ${isLight ? "text-indigo-600" : "text-indigo-300"}`} />
                                <span>
                                  <strong className="font-extrabold">{isAr ? "المرجع: " : "Guideline: "}</strong>
                                  {isAr ? dxRef.ar : dxRef.en}
                                </span>
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}



      {/* FIX 5: Collapsed disclosure for any computed findings set aside by specificity/context */}
      {result.suppressedFindings && result.suppressedFindings.length > 0 && (
        <details className={`rounded-xl border px-3.5 py-2 text-xs ${isLight ? "border-slate-200 bg-slate-50 text-slate-700" : "border-white/10 bg-white/[0.03] text-slate-300"}`}>
          <summary className="cursor-pointer font-bold select-none">
            {isAr
              ? `نتائج تم تقييمها واستبعادها بالسياق (${result.suppressedFindings.length})`
              : `Considered & Set Aside (${result.suppressedFindings.length})`}
          </summary>
          <ul className="mt-2 space-y-1.5 list-disc ps-4 text-[11.5px]">
            {result.suppressedFindings.map((sf, idx) => (
              <li key={`${sf.code}-${idx}`}>
                <span dir={isAr && sf.name_ar ? "rtl" : "ltr"} className="font-bold">
                  {isAr && sf.name_ar ? sf.name_ar : formatDxTitle(sf.code, sf.name_en)}
                </span>
                {" — "}
                <span className="opacity-80">{isAr ? sf.suppressedReasonAr : sf.suppressedReasonEn}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {/* Explicit Source Conflict Banner (Requirement 5: never silently outvote) */}
      {result.sourceConflict && (
        <div className="rounded-xl border border-amber-400/60 bg-amber-500/15 backdrop-blur-xl px-4 py-2.5 flex items-start gap-2.5 text-amber-100">
          <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            <div className="font-black text-amber-200">
              {isAr ? "تعارض بين التقدير الآلي وClinical Fine-Tuned Model — تحقق من القياس" : "Conflict — Verify Measurement"}
            </div>
            <div className="opacity-95 mt-0.5">
              {isAr ? result.sourceConflict.messageAr : result.sourceConflict.messageEn}
            </div>
          </div>
        </div>
      )}

      {/* Conditional 1-Tap Pitfall Verification Cards */}
      {result.conditionalChecks.length > 0 && (
        <div className="space-y-2">
          {result.conditionalChecks.map((chk) => (
            <div
              key={chk.id}
              className="rounded-xl border border-amber-400/45 bg-amber-500/12 backdrop-blur-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            >
              <div className="space-y-0.5">
                <div className="text-xs font-extrabold text-amber-200 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{isAr ? chk.question_ar : chk.question_en}</span>
                </div>
                <div className="text-[11px] text-amber-100/80">
                  {isAr ? chk.why_ar : chk.why_en}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onApplyCheck(chk.id, chk.flagKey)}
                className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs cursor-pointer"
              >
                {isAr ? "نعم — عدّل التشخيص" : "Yes — Update"}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Unified ECG Measurements Grid (with range bars, Native vs Paced context, & JT/Bogossian QTc guard) */}
      {(() => {
        const isPacedCase = result.primaryFindings.some((f) => /PACEMAKER|PACED/i.test(f.code));
        const isWideQrsCase = isPacedCase || result.primaryFindings.some((f) => f.code === "LBBB" || f.code === "RBBB") || (typeof m.qrs_ms === "number" && m.qrs_ms >= 120);
        const qtcDisp = getPrimaryQtcDisplay(m);
        const rawQtcNum =
          typeof m.qtc_bazett_ms === "number"
            ? Math.round(m.qtc_bazett_ms)
            : typeof m.qtc_fridericia_ms === "number"
              ? Math.round(m.qtc_fridericia_ms)
              : null;
        const jtMs = typeof m.qt_ms === "number" && typeof m.qrs_ms === "number" ? Math.round(m.qt_ms - m.qrs_ms) : null;
        const bogossianEst =
          isWideQrsCase && typeof m.qt_ms === "number" && typeof m.qrs_ms === "number" && typeof m.hr_bpm === "number" && m.hr_bpm > 25
            ? Math.round((m.qt_ms - 0.485 * m.qrs_ms) / Math.sqrt(60 / m.hr_bpm))
            : null;

        type TileTone = "normal" | "caution" | "abnormal" | "raw";
        const toneBadge = (tone: TileTone) =>
          tone === "normal"
            ? "bg-emerald-500/15 text-emerald-300"
            : tone === "caution"
              ? "bg-amber-500/15 text-amber-300"
              : tone === "abnormal"
                ? "bg-rose-500/15 text-rose-300"
                : "bg-slate-700/60 text-slate-300";
        const toneBar = (tone: TileTone) =>
          tone === "normal"
            ? "bg-emerald-400"
            : tone === "caution"
              ? "bg-amber-400"
              : tone === "abnormal"
                ? "bg-rose-400"
                : "bg-slate-400";

        const hrNum = typeof m.hr_bpm === "number" ? m.hr_bpm : null;
        const hrTone: TileTone = hrNum == null ? "raw" : hrNum < 60 || hrNum > 100 ? (hrNum < 45 || hrNum > 130 ? "abnormal" : "caution") : "normal";
        const hrTag = hrNum == null ? "—" : hrNum < 60 ? "Brady" : hrNum > 100 ? "Tachy" : "Normal";
        const hrPct = hrNum == null ? 0 : Math.max(12, Math.min(96, Math.round((hrNum / 150) * 100)));

        const prNum = typeof m.pr_ms === "number" ? m.pr_ms : null;
        const prTone: TileTone = prNum == null ? "raw" : prNum < 120 || prNum > 200 ? "caution" : "normal";
        const prTag = prNum == null ? "—" : prNum < 120 ? "Short" : prNum > 200 ? "Prolonged" : "Normal";
        const prPct = prNum == null ? 0 : Math.max(15, Math.min(95, Math.round((prNum / 280) * 100)));

        const qrsNum = typeof m.qrs_ms === "number" ? m.qrs_ms : null;
        const qrsTone: TileTone = qrsNum == null ? "raw" : qrsNum >= 120 ? "caution" : "normal";
        const qrsTag = qrsNum == null ? "—" : qrsNum >= 120 ? "Wide" : "Normal";
        const qrsPct = qrsNum == null ? 0 : Math.max(18, Math.min(95, Math.round((qrsNum / 170) * 100)));

        const qtNum = typeof m.qt_ms === "number" ? m.qt_ms : null;
        const qtPct = qtNum == null ? 0 : Math.max(18, Math.min(95, Math.round((qtNum / 600) * 100)));

        const qtcTone: TileTone =
          rawQtcNum == null
            ? "raw"
            : isWideQrsCase
              ? "caution"
              : rawQtcNum >= 500
                ? "abnormal"
                : rawQtcNum >= 460
                  ? "caution"
                  : "normal";
        const qtcTag =
          rawQtcNum == null
            ? "—"
            : isWideQrsCase
              ? "⚠ Unreliable"
              : rawQtcNum >= 500
                ? "Critical"
                : rawQtcNum >= 460
                  ? "Borderline"
                  : "Normal";
        const qtcPct = rawQtcNum == null ? 0 : Math.max(18, Math.min(96, Math.round((rawQtcNum / 560) * 100)));

        const axisNum = typeof m.axis_deg === "number" ? m.axis_deg : null;
        const axisTone: TileTone = axisNum == null ? "raw" : axisNum < -30 || axisNum > 90 ? "caution" : "normal";
        const axisTag = axisNum == null ? "—" : axisNum < -30 ? "LAD" : axisNum > 90 ? "RAD" : "Normal";
        const axisPct = axisNum == null ? 0 : Math.max(12, Math.min(94, Math.round(((axisNum + 90) / 270) * 100)));

        const tiles = [
          {
            key: "hr_bpm" as const,
            title: isAr ? "معدل النبض (HR)" : "Heart Rate",
            value: hrNum != null ? (displaySources.hr_bpm === "auto_waveform" ? `~${Math.round(hrNum)}` : `${Math.round(hrNum)}`) : "—",
            unit: hrNum != null ? "bpm" : "",
            tag: hrTag,
            tone: hrTone,
            pct: hrPct,
            sub: isAr ? "الطبيعي: 60–100 bpm" : "Ref: 60–100 bpm",
            highlight: false,
          },
          {
            key: "pr_ms" as const,
            title: isPacedCase ? "PR / AV Delay*" : "PR Interval",
            value: prNum != null ? `${Math.round(prNum)}` : "—",
            unit: prNum != null ? "ms" : "",
            tag: prTag,
            tone: prTone,
            pct: prPct,
            sub: isPacedCase
              ? isAr ? "تحقق: Native vs Paced AV" : "Verify native vs paced"
              : isAr ? "الطبيعي: 120–200 ms" : "Ref: 120–200 ms",
            highlight: false,
          },
          {
            key: "qrs_ms" as const,
            title: isPacedCase ? "QRS Duration*" : "QRS Duration",
            value: qrsNum != null ? `${Math.round(qrsNum)}` : "—",
            unit: qrsNum != null ? "ms" : "",
            tag: qrsTag,
            tone: qrsTone,
            pct: qrsPct,
            sub: isPacedCase
              ? isAr ? "متوقع عريض مع V-pacing" : "Expected in V-pacing"
              : isAr ? "الطبيعي: <120 ms" : "Ref: <120 ms",
            highlight: false,
          },
          {
            key: "qt_ms" as const,
            title: "QT Interval",
            value: qtNum != null ? `${Math.round(qtNum)}` : "—",
            unit: qtNum != null ? "ms" : "",
            tag: "Raw",
            tone: "raw" as TileTone,
            pct: qtPct,
            sub: jtMs != null ? `JT = ${jtMs} ms (${jtMs < 360 ? "Normal" : "Prolonged"})` : "Raw QT",
            highlight: false,
          },
          {
            key: "qtc" as const,
            title: qtcDisp.label || "QTc (Bazett)",
            value: rawQtcNum != null ? `${rawQtcNum}` : qtcDisp.formatted,
            unit: rawQtcNum != null ? "ms" : "",
            tag: qtcTag,
            tone: qtcTone,
            pct: qtcPct,
            sub:
              bogossianEst != null
                ? `Bogossian est: ~${bogossianEst} ms`
                : isWideQrsCase
                  ? isAr ? "قيّم بـ JT / Bogossian" : "Use JT / Bogossian"
                  : isAr ? "الطبيعي: <450–460 ms" : "Ref: <450–460 ms",
            highlight: isWideQrsCase && rawQtcNum != null,
          },
          {
            key: "axis_deg" as const,
            title: "QRS Axis",
            value: axisNum != null ? `${axisNum > 0 ? "+" : ""}${Math.round(axisNum)}°` : "—",
            unit: "",
            tag: axisTag,
            tone: axisTone,
            pct: axisPct,
            sub: isAr ? "الطبيعي: −30° إلى +90°" : "Ref: −30° to +90°",
            highlight: false,
          },
        ];

        const cleanSourceBadge = measurementSourceBadge
          ? measurementSourceBadge.replace(/Fine-Tuned Model Estimate/i, isAr ? "قياسات مساعدة بالـ AI" : "AI-Assisted Measurements")
          : null;
        return (
          <div className={`rounded-2xl border p-2.5 space-y-2 ${cardCls}`}>
            {/* Top Status & Legend Row */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
              <div className="flex flex-wrap items-center gap-1.5">
                {cleanSourceBadge && (
                  <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border font-medium ${isLight ? "bg-slate-100 border-slate-300 text-slate-700" : "bg-[#0d1424] border-slate-700/80 text-slate-300"}`}>
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                    {cleanSourceBadge}
                  </span>
                )}
                {paperScale && typeof paperScale.gain_mm_mv === "number" && (
                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border font-medium ${paperScale.gain_source === "printed_header" ? (isLight ? "bg-slate-100 border-slate-300 text-slate-700" : "bg-[#0d1424] border-slate-700/80 text-slate-300") : (isLight ? "bg-amber-50 border-amber-300 text-amber-900" : "bg-amber-500/10 border-amber-500/30 text-amber-200")}`}>
                    {isAr
                      ? `Calibration: ${paperScale.gain_mm_mv} mm/mV (${paperScale.gain_source === "printed_header" ? "مطبوع" : "Assumed — Verify"})`
                      : `Calibration: ${paperScale.gain_mm_mv} mm/mV (${paperScale.gain_source === "printed_header" ? "Printed" : "Assumed — Verify"})`}
                  </span>
                )}
                {result.stEstimatePrompt && (
                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border font-medium ${isLight ? "bg-amber-50 border-amber-300 text-amber-900" : "bg-amber-500/10 border-amber-500/30 text-amber-200"}`}>
                    {isAr ? "ST: يتطلب مراجعة يدوية لكل Lead" : "ST: Manual Per-Lead Review Required"}
                  </span>
                )}
              </div>

              <div className={`inline-flex items-center gap-2 rounded-lg border px-2 py-0.5 text-[10px] ${isLight ? "bg-slate-50 border-slate-200 text-slate-600" : "bg-[#0d1424] border-slate-800 text-slate-400"}`}>
                <span className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Normal</span>
                <span className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-amber-400" />Caution / Paced</span>
                <span className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-rose-400" />Abnormal</span>
              </div>
            </div>

            {allDemoted && (
              <p className={`text-[11px] px-2.5 py-1.5 rounded-lg border ${isLight ? "bg-amber-50 border-amber-300 text-amber-900" : "bg-amber-500/10 border-amber-400/30 text-amber-200"}`}>
                {isAr
                  ? `ℹ️ محبوس: ${withheldFindings.map((f) => f.code).join(", ")} — ${String((withheldFindings[0] as { demotionReason?: string }).demotionReason ?? "")}`
                  : `ℹ️ Withheld: ${withheldFindings.map((f) => f.code).join(", ")} - ${String((withheldFindings[0] as { demotionReason?: string }).demotionReason ?? "")}`}
              </p>
            )}

            {/* 6 Compact Metric Cards with Visual Range Bars */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
              {tiles.map((t) => (
                <div
                  key={t.key}
                  className={`rounded-xl border px-2.5 py-2 transition ${
                    t.highlight
                      ? isLight
                        ? "bg-amber-50/70 border-amber-400/70"
                        : "bg-[#0d1424] border-amber-500/45"
                      : isLight
                        ? "bg-slate-50 border-slate-200"
                        : "bg-[#0d1424] border-slate-800/90"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-[9.5px] font-medium truncate ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                      {t.title}
                    </span>
                    <span className={`rounded px-1 py-0.5 text-[8.5px] font-semibold shrink-0 leading-none ${toneBadge(t.tone)}`}>
                      {t.tag}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-0.5">
                    <span className={`text-sm font-bold tracking-tight ${t.highlight ? "text-amber-300" : isLight ? "text-slate-900" : "text-white"}`}>
                      {t.value}
                    </span>
                    {t.unit && <span className="text-[9.5px] text-slate-400">{t.unit}</span>}
                  </div>
                  <div className={`mt-1.5 h-1 w-full rounded-full overflow-hidden ${isLight ? "bg-slate-200" : "bg-slate-800"}`}>
                    <div className={`h-full rounded-full ${toneBar(t.tone)}`} style={{ width: `${t.pct}%` }} />
                  </div>
                  <div className={`mt-1 text-[9px] truncate ${t.highlight ? "text-amber-300/90 font-medium" : isLight ? "text-slate-500" : "text-slate-400"}`}>
                    {t.sub}
                  </div>
                </div>
              ))}
            </div>

            {isWideQrsCase && rawQtcNum != null && (
              <p className={`text-[11px] px-2.5 py-1.5 rounded-lg border ${isLight ? "bg-amber-50 border-amber-300 text-amber-900" : "bg-amber-500/10 border-amber-500/30 text-amber-200"}`}>
                {isAr
                  ? `⚠️ QTc غير دقيق في وجود Pacemaker أو Wide QRS — قيّم الـ repolarization بـ JT interval${jtMs != null ? ` (${jtMs} ms)` : ""} أو معادلة Bogossian${bogossianEst != null ? ` (~${bogossianEst} ms)` : ""}.`
                  : `⚠️ QTc is unreliable in paced/wide-QRS rhythm — evaluate repolarization using JT interval${jtMs != null ? ` (${jtMs} ms)` : ""} or Bogossian formula${bogossianEst != null ? ` (~${bogossianEst} ms)` : ""}.`}
              </p>
            )}
            {m.qtc_near_threshold && !isWideQrsCase && (
              <p className="text-[11px] px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-400/30 text-amber-200 font-medium">
                {isAr ? (m.qtc_near_threshold_note_ar ?? "QTc قريب من الحد — راجع القياس.") : (m.qtc_near_threshold_note_en ?? "QTc near threshold — verify measurement.")}
              </p>
            )}
            {m.qtc_withheld_reason && (
              <p className="text-[11px] px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-400/30 text-amber-200 font-medium">
                {isAr ? `ℹ️ ${m.qtc_withheld_reason_ar ?? m.qtc_withheld_reason}` : `ℹ️ ${m.qtc_withheld_reason}`}
              </p>
            )}
            {result.standaloneWarnings?.filter((w) => w.code.startsWith("HR_NEAR_")).map((w) => (
              <p key={w.code} className="text-[11px] px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-400/30 text-amber-200 font-medium">
                {isAr ? w.text_ar : w.text_en}
              </p>
            ))}
            {result.standaloneWarnings?.filter((w) => w.code === "AI_QTC_ALERT_SUPPRESSED").map((w) => (
              <p key={w.code} className="text-[11px] px-2.5 py-1.5 rounded-lg bg-sky-500/10 border border-sky-400/30 text-sky-200 font-medium">
                ℹ️ {isAr ? w.text_ar : w.text_en}
              </p>
            ))}
        {["pr_ms", "qrs_ms", "qt_ms"].some((k) => displaySources[k as MeasurementValueKey] === "device_ocr") && (
          <p className="text-[11px] px-2 py-1.5 rounded-lg bg-amber-500/10 border border-amber-400/30 text-amber-200 font-semibold">
            {isAr
              ? "⚠️ مصدر الفترات: قراءة الجهاز المطبوعة (OCR). تخطئ أجهزة الـ ECG غالباً في قياس PR و QRS و QT مع الرجفان الأذيني والإحصارات — تحقق يدوياً قبل اعتماد أي قاعدة معتمدة على الهيدر."
              : "⚠️ Interval Source: Machine Printed Header (OCR). Automated ECG machines frequently mismeasure PR/QRS/QT in AFib and conduction blocks — verify manually before acting on header-derived rules."}
          </p>
        )}
        {m.pr_ms == null && m.qrs_ms == null && m.qt_ms == null && (
          <p className={`text-[11px] px-2.5 py-1.5 rounded-lg border ${isLight ? "bg-amber-50 border-amber-300 text-amber-900" : "bg-amber-500/10 border-amber-400/30 text-amber-200"}`}>
            {isAr
              ? "ℹ️ لا يوجد هيدر قياسات مطبوع على الصورة — أدخل القياسات يدوياً عند الحاجة."
              : "ℹ️ No printed machine header detected — enter intervals manually if needed."}
          </p>
        )}
          </div>
        );
      })()}

      {/* Context Checklists (AFIB / Look-Alikes) — Clinical Pitfalls moved to left column below Grad-CAM */}
      {(isAfibCase || result.lookAlikeWarnings.length > 0) && (
        <div className={`rounded-2xl border p-4 space-y-3 flex flex-col relative ${cardCls}`}>
          {isAfibCase && (
            <div className="rounded-xl border border-sky-400/35 bg-sky-950/25 p-3 space-y-1.5 text-[11.5px]">
              <div className="font-black text-sky-300">
                {isAr ? "بروتوكول طوارئ الرجفان الأذيني (AFIB Checklist):" : "ED Atrial Fibrillation Approach (AFIB Checklist):"}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-slate-200">
                <div><strong className="text-sky-300">A</strong> — {isAr ? "تأكد إنه AFib حقيقي وليس Flutter أو Artifact" : "Confirm AF vs Flutter / Artifact"}</div>
                <div><strong className="text-sky-300">F</strong> — {isAr ? "ابحث عن سبب ثانوي (إنتان، جفاف، PE، نزيف) وعالجه أولاً" : "Fast from secondary cause (sepsis, PE, bleed, hypovolemia)?"}</div>
                <div><strong className="text-sky-300">I</strong> — {isAr ? "صدمة متزامنة لغير المستقر، أو Rhythm/Rate للمستقر" : "Cardiovert if unstable; rhythm vs rate if stable"}</div>
                <div><strong className="text-sky-300">B</strong> — {isAr ? "مضاد تجلط (DOAC) لو في عوامل CHADS-65 بدون موانع" : "Blood thinner (DOAC) if CHADS-65 risk factors"}</div>
              </div>
            </div>
          )}

          {result.lookAlikeWarnings.length > 0 && (
            <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/25 p-3 space-y-1">
              <div className="text-xs font-extrabold text-cyan-300">
                {isAr ? "تشخيصات مشابهة تم استبعادها بالسياق (Look-Alikes):" : "Ruled-Down Look-Alikes:"}
              </div>
              {result.lookAlikeWarnings.map((w) => (
                <div key={w.code} className="text-xs text-slate-300">
                  • {isAr ? w.label_ar : w.label_en}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Explicit Educational & Clinical Decision-Support Notice */}
      <p className={`text-[11px] px-2 text-center ${isLight ? "text-slate-600" : "text-slate-400"}`}>
        {isAr
          ? "للتعليم الطبي ودعم القرار فقط — لا يُعدّ بديلاً عن قراءة الطبيب اليدوية أو التقييم السريري المباشر."
          : "For medical education and decision support only — not a substitute for clinician ECG interpretation or direct clinical assessment."}
      </p>
    </div>
  );
}

/**
 * Compact Grad-CAM Visual Attention Panel directly beneath the ECG Image inside the scrollable column.
 */
export function EcgGradCamPanel({
  isAr,
  isLight,
  cardCls,
  gradcamUrl,
  gradcamFocusRegion,
  primaryCode,
  primaryLabel,
  extractedFindings,
  measurements,
  isSingleLead,
}: {
  isAr: boolean;
  isLight: boolean;
  cardCls: string;
  gradcamUrl: string;
  gradcamFocusRegion?: string | null;
  primaryCode?: string | null;
  primaryLabel?: string | null;
  extractedFindings?: Array<{ code?: string | null; label?: string | null }>;
  measurements?: ExtractedMeasurementsInput | null;
  isSingleLead?: boolean;
}) {
  const [openPearls, setOpenPearls] = useState<Record<string, boolean>>({});

  const narrowQrs = measurements?.qrs_ms != null && measurements.qrs_ms < 110;
  // Cap educational pearls to max 2 total (Primary + at most 1 secondary)
  const pearls = getEducationalPearlsForFindings(
    extractedFindings && extractedFindings.length > 0
      ? extractedFindings
      : [{ code: primaryCode, label: primaryLabel }]
  )
    .filter((p) => !(narrowQrs && p.code !== primaryCode && (p.code === "RBBB" || p.code === "LBBB")))
    .slice(0, 2);
  return (
    <div className={`rounded-2xl border p-3 space-y-2.5 ${cardCls}`}>
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="text-xs font-black flex items-center gap-1.5">
          <Flame className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{isAr ? "منطقة التركيز البصري (Grad-CAM)" : "Visual Focus Zone (Grad-CAM)"}</span>
        </div>
        {isSingleLead && (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-cyan-500/20 text-cyan-200 border border-cyan-400/40">
            {isAr ? "شريط Lead واحد — وضع تعليمي (بدون كاردس)" : "Single-Lead Strip — Study Mode (Cards Bypassed)"}
          </span>
        )}
        {gradcamFocusRegion && (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-rose-500/20 text-rose-200 border border-rose-400/35">
            {focusRegionLabel(gradcamFocusRegion, isAr)}
          </span>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-white/10 bg-black/45">
        <img
          src={gradcamUrl}
          alt="ECG Grad-CAM Heatmap"
          className="w-full h-auto object-contain"
        />
      </div>

      {gradcamFocusRegion && (
        <p className={`text-[11px] leading-snug ${isLight ? "text-slate-600" : "text-slate-300"}`}>
          <strong className="text-rose-300">{isAr ? "الجزء المُركّز عليه: " : "Focused Segment: "}</strong>
          {focusRegionLabel(gradcamFocusRegion, isAr)}
        </p>
      )}

      {/* 3 Interactive Key-Lead Diagnostic Panels (Static Annotated by Default + Play/Pause Live Sweep) */}
      <EcgKeyLeadsAnimator primaryCode={primaryCode} isAr={isAr} isLight={isLight} />

      {pearls.length > 0 && (
        <div className="space-y-2">
          {pearls.map((pearl) => {
            const isOpen = Boolean(openPearls[pearl.code]);
            return (
              <div key={pearl.code} className={`rounded-xl border overflow-hidden ${isLight ? "bg-indigo-50/80 border-indigo-200 text-slate-800" : "bg-indigo-950/30 border-indigo-400/25 text-slate-100"}`}>
                <button
                  type="button"
                  onClick={() => setOpenPearls((prev) => ({ ...prev, [pearl.code]: !prev[pearl.code] }))}
                  className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-start cursor-pointer hover:bg-white/5 transition"
                >
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-indigo-400">
                    <GraduationCap className="w-4 h-4 shrink-0" />
                    <span>{isAr ? pearl.title_ar : pearl.title_en}</span>
                  </span>
                  {isOpen ? <ChevronUp className="w-4 h-4 text-indigo-300 shrink-0" /> : <ChevronDown className="w-4 h-4 text-indigo-300 shrink-0" />}
                </button>
                {isOpen && (
                  <div className="px-3 pb-3 pt-1 space-y-1.5 border-t border-white/10">
                    <p className={`text-[11.5px] leading-relaxed ${isLight ? "text-slate-700" : "text-slate-200"}`}>
                      {isSingleLead ? (isAr ? pearl.simple_ar : pearl.simple_en) : (isAr ? pearl.explanation_ar : pearl.explanation_en)}
                    </p>
                    <ul className="space-y-1 ps-4 list-disc text-[11px] leading-snug opacity-95">
                      {(isAr ? pearl.key_criteria_ar : pearl.key_criteria_en).map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Clinical Pitfalls & Traps panel rendered in the left column directly beneath Grad-CAM.
 */
export function EcgClinicalPitfallsPanel({
  pitfalls,
  isAr,
  isLight,
  cardCls,
}: {
  pitfalls: HybridDiagnosisResult["aggregatedPitfalls"];
  isAr: boolean;
  isLight: boolean;
  cardCls: string;
}) {
  const [open, setOpen] = useState(true);
  if (!pitfalls || pitfalls.length === 0) return null;
  const primaryTag = pitfalls[0]?.from_diagnosis;
  return (
    <div className={`rounded-2xl border overflow-hidden flex flex-col ${isLight ? "bg-white border-slate-200 text-slate-900" : "bg-[#111827] border-[#1f2b44] text-slate-100"} ${cardCls}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-start hover:bg-white/[0.02] transition"
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="text-xs sm:text-sm font-bold tracking-tight">
            {isAr ? "أخطاء شائعة خاصة بهذه الحالة" : "Case-Specific Clinical Pitfalls"}
          </span>
          {primaryTag && (
            <span className={`rounded-md px-2 py-0.5 text-[10px] font-medium truncate max-w-[180px] ${isLight ? "bg-slate-100 text-slate-600" : "bg-slate-800/90 text-slate-400"}`}>
              {isAr ? `مخصص لـ ${primaryTag}` : `Tailored to ${primaryTag}`}
            </span>
          )}
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />}
      </button>

      {open && (
        <div className="border-t border-slate-800/80 px-4 py-3 space-y-2.5">
          {pitfalls.map((p, idx) => (
            <div key={idx} className="flex items-start gap-2 text-xs leading-relaxed">
              <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0" />
              <div className="space-y-0.5 min-w-0">
                <div>
                  <strong className={isLight ? "text-slate-900" : "text-slate-100"}>{p.trap}: </strong>
                  <span className={isLight ? "text-slate-600" : "text-slate-300"}>
                    {p.why_it_misleads.replace(/^Per source text,\s*/i, "").replace(/^[a-z]/, (c) => c.toUpperCase())}
                  </span>
                </div>
                <div className={`text-[11px] font-medium ${isLight ? "text-emerald-700" : "text-emerald-300/90"}`}>
                  → {p.how_to_avoid}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
