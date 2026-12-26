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
  HelpCircle,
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
  leadReversalAlert?: boolean;
  leadReversalProb?: number;
  /** Server-side QTc provenance: "ai_intervals" means the header had no printed QT/HR. */
  qtcSource?: "printed_header" | "ai_intervals" | "manual" | null;
  /** Per field, what the record itself prints: a value on the paper that could not be read is not the same
   *  as a value the machine never printed, and the card must not call the first one "not printed". */
  headerPrintState?: Record<string, "printed_and_read" | "printed_but_unreadable" | "not_printed"> | null;
  /** The paper scale the analysis ran on. A page read at the wrong gain puts every millivolt on it out by that
   *  factor, so the card says which gain it used and whether the record actually printed one. */
  paperScale?: {
    speed_mm_s?: number | null;
    speed_source?: string | null;
    speed_assumed_default?: boolean;
    gain_mm_mv?: number | null;
    gain_source?: string | null;
    gain_assumed_default?: boolean;
  } | null;
  /** Optional callback triggered ONLY when paper margins are cropped and scale fell back to assumed_default. */
  onOverridePaperScale?: (speedMmS: 12.5 | 25 | 50, gainMmMv: 5 | 10 | 20) => void;
  reanalyzingPaperScale?: boolean;
  /** Evaluated V2 ONNX neural heads that fired on this ECG (surfaced transparently as model signals). */
  v2FiredSignals?: { head: string; code: string; label: string; prob: number; evaluated: boolean; reason?: string | null; source?: string }[] | null;
  onListenRhythm?: (rhythmId: RhythmId) => void;
  /** Emergency Rapid-ER mode: displays prominent calibrated Confidence Level bar & per-finding % */
  emergencyMode?: boolean;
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
  if (u === "URGENT") return isLight ? "bg-orange-100 border-orange-500 text-orange-900" : "bg-orange-500/25 border-orange-400/70 text-orange-50";
  if (u === "NORMAL") return isLight ? "bg-emerald-100 border-emerald-500 text-emerald-900" : "bg-emerald-500/25 border-emerald-400/70 text-emerald-50";
  return isLight ? "bg-yellow-100 border-yellow-500 text-yellow-900" : "bg-yellow-400/25 border-yellow-400/70 text-yellow-50";
};

const urgencyCardSurface = (u: string | null | undefined, isLight: boolean) => {
  const level = (u || "").toUpperCase();
  if (level === "CRITICAL") {
    return isLight
      ? { outer: "bg-red-50/80 border-red-300/80 text-slate-900", inner: "bg-white/95 border-red-200/80", divider: "border-red-200/80", pill: "bg-white border-red-300 text-red-900" }
      : { outer: "bg-[#1d0c10]/92 border-red-500/38 text-slate-100", inner: "bg-[#271116]/90 border-red-500/24", divider: "border-red-500/22", pill: "bg-[#2a1218] border-red-500/35 text-red-100" };
  }
  if (level === "URGENT") {
    return isLight
      ? { outer: "bg-orange-50/80 border-orange-300/80 text-slate-900", inner: "bg-white/95 border-orange-200/80", divider: "border-orange-200/80", pill: "bg-white border-orange-300 text-orange-900" }
      : { outer: "bg-[#1c130a]/92 border-orange-400/38 text-slate-100", inner: "bg-[#261a0e]/90 border-orange-400/24", divider: "border-orange-400/22", pill: "bg-[#2b1d0f] border-orange-400/35 text-orange-100" };
  }
  if (level === "NORMAL") {
    return isLight
      ? { outer: "bg-emerald-50/80 border-emerald-300/80 text-slate-900", inner: "bg-white/95 border-emerald-200/80", divider: "border-emerald-200/80", pill: "bg-white border-emerald-300 text-emerald-900" }
      : { outer: "bg-[#0b1815]/92 border-emerald-500/32 text-slate-100", inner: "bg-[#0f211c]/90 border-emerald-500/20", divider: "border-emerald-500/20", pill: "bg-[#122721] border-emerald-500/30 text-emerald-100" };
  }
  // ABNORMAL (Yellow)
  return isLight
    ? { outer: "bg-yellow-50/80 border-yellow-300/80 text-slate-900", inner: "bg-white/95 border-yellow-200/80", divider: "border-yellow-200/80", pill: "bg-white border-yellow-300 text-yellow-900" }
    : { outer: "bg-[#19160b]/92 border-yellow-400/35 text-slate-100", inner: "bg-[#221e0f]/90 border-yellow-400/22", divider: "border-yellow-400/20", pill: "bg-[#292411] border-yellow-400/32 text-yellow-100" };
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
};

const focusRegionLabel = (region: string, isAr: boolean): string => {
  if (!isAr) return region;
  if (FOCUS_REGION_AR[region]) return FOCUS_REGION_AR[region];
  const r = region || "";
  const leadsMatch = r.match(/\(([^)]+)\)/);
  const leads = leadsMatch ? leadsMatch[1] : "";
  if (r.includes("Atrial Flutter")) return `الأقطاب السفلية (II, III, aVF) + V1 — موجات الرفرفة الأذينية`;
  if (r.includes("AFib") || r.includes("Fibrillatory")) return `الأقطاب II و V1 (وشريط الإيقاع) — الرجفان الأذيني (AFib)`;
  if (r.includes("Anterior / Septal")) return `الأقطاب الصدرية (${leads || "V1–V4"}) — الجدار الأمامي والحاجز`;
  if (r.includes("Inferior Territory")) return `الأقطاب السفلية (${leads || "II, III, aVF"}) — الجدار السفلي`;
  if (r.includes("Lateral Territory")) return `الأقطاب الجانبية (${leads || "I, aVL, V5–V6"}) — الجدار الجانبي`;
  if (r.includes("Posterior Reciprocal")) return `الأقطاب الصدرية (${leads || "V1–V3"}) — تغيّرات الجدار الخلفي`;
  if (r.includes("ST-T Territory")) return `أقطاب الإقفار (${leads || "ST-T"}) — تغيّرات ST-T`;
  if (r.includes("Peaked T-Wave")) return `الأقطاب الصدرية (V2–V5) — موجات T الحادة (فرط البوتاسيوم)`;
  if (r.includes("Brugada")) return `الأقطاب الصدرية اليمنى (V1–V2) — نمط بروجاده`;
  if (r.includes("Delta-Wave")) return `الأقطاب V1–V3 والسفلية — موجة دلتا (WPW)`;
  if (r.includes("RV Strain")) return `الأقطاب I و III و V1–V3 — إجهاد البطين الأيمن (PE)`;
  if (r.includes("RBBB")) return `الأقطاب الصدرية (V1–V2, V5–V6) — إحصار الحزمة اليمنى (RBBB)`;
  if (r.includes("LBBB")) return `الأقطاب الصدرية والجانبية (V1, V5–V6, I, aVL) — إحصار الحزمة اليسرى (LBBB)`;
  if (r.includes("LVH Voltage")) return `الأقطاب الصدرية والجانبية (V1, V5–V6, aVL) — تضخم البطين الأيسر (LVH)`;
  if (r.includes("Repolarization Territory")) return `الأقطاب II و V2–V5 — قياس فترة QT وإعادة الاستقطاب`;
  if (r.includes("Tachyarrhythmia")) return `الأقطاب II و V1–V2 — شكل التسارع القلبي`;
  return region;
};

interface GeneralLeadGuideItem {
  leads: string;
  territoryAr: string;
  territoryEn: string;
  descAr: string;
  descEn: string;
}

function getGeneralLeadsOverview(region: string | null | undefined, isAr: boolean): { title: string; items: GeneralLeadGuideItem[] } | null {
  const raw = (region || "").trim();
  if (!raw) return null;
  const r = raw.toLowerCase();
  const matched = new Set<string>();

  // Detect explicit lead tokens or ranges
  if (/\b(ii|iii|avf)\b/.test(r) || r.includes("inferior") || r.includes("rhythm strip") || r.includes("lower-left")) {
    matched.add("inferior");
  }
  if (/\b(i|avl)\b/.test(r) || r.includes("high lateral") || r.includes("limb leads") || r.includes("left zone") || r.includes("augmented")) {
    if (/\b(i|avl)\b/.test(r) || r.includes("lateral") || r.includes("limb")) matched.add("high_lateral");
  }
  if (/\bavr\b/.test(r) || r.includes("augmented")) {
    matched.add("avr");
  }
  if (/\b(v1|v2)\b/.test(r) || r.includes("v1–v") || r.includes("v1-v") || r.includes("septal") || r.includes("right precordial") || r.includes("brugada") || r.includes("posterior") || r.includes("rbbb") || r.includes("rv strain") || r.includes("flutter") || r.includes("afib") || r.includes("tachyarrhythmia")) {
    matched.add("v1_v2");
  }
  if (/\b(v3|v4)\b/.test(r) || r.includes("v1–v4") || r.includes("v1-v4") || r.includes("v2–v5") || r.includes("v2-v5") || r.includes("anterior") || r.includes("peaked") || r.includes("repolarization")) {
    matched.add("v3_v4");
  }
  if (/\b(v5|v6)\b/.test(r) || r.includes("v4–v6") || r.includes("v4-v6") || r.includes("v5–v6") || r.includes("v5-v6") || r.includes("lateral") || r.includes("lower-right") || r.includes("lbbb") || r.includes("lvh")) {
    matched.add("v5_v6");
  }

  // Fallback if zone name had no explicit lead tokens
  if (matched.size === 0) {
    matched.add("inferior");
    matched.add("v1_v2");
  }

  const catalog: Record<string, GeneralLeadGuideItem> = {
    inferior: {
      leads: "II, III, aVF",
      territoryAr: "الجدار السفلي وشريط الإيقاع",
      territoryEn: "Inferior Wall & Rhythm Strip",
      descAr: "تلتقط الأقطاب السفلية النشاط الكهربائي للسطح السفلي للبطين الأيسر؛ ويُعد القطب II المحور الأقرب لمسار النبضة الطبيعي لذا يُستخدم كمرجع أساسي لقراءة الإيقاع وموجة P وفترة PR.",
      descEn: "View the diaphragmatic (inferior) surface of the left ventricle. Lead II aligns closely with the normal electrical axis, making it the primary lead for assessing rhythm, P-waves, and PR intervals.",
    },
    v1_v2: {
      leads: "V1–V2",
      territoryAr: "الأقطاب الصدرية اليمنى والحاجز",
      territoryEn: "Right Precordial & Septal Leads",
      descAr: "تُوضع مباشرة فوق البطين الأيمن والأذين الأيمن والحاجز بين البطينين؛ وتُستخدم عموماً لتقييم نشاط الأذينين، ومسار التوصيل في الحزم (Bundle Branches)، والقوى الكهربائية للجانب الأيمن.",
      descEn: "Positioned over the right ventricle, right atrium, and interventricular septum. Commonly used to evaluate atrial deflections, bundle branch conduction, and right-sided electrical forces.",
    },
    v3_v4: {
      leads: "V3–V4",
      territoryAr: "الأقطاب الصدرية الأمامية",
      territoryEn: "Anterior Precordial Leads",
      descAr: "تعكس الجدار الأمامي للبطين الأيسر وتمثّل المنطقة الانتقالية الطبيعية لتدرّج موجة R (R-wave progression) عبر الصدر وتقييم قطعة ST وموجة T الأمامية.",
      descEn: "Face the anterior wall of the left ventricle and represent the normal precordial R-wave transition zone as well as anterior ST–T repolarization.",
    },
    v5_v6: {
      leads: "V5–V6",
      territoryAr: "الأقطاب الصدرية الجانبية السفلية",
      territoryEn: "Low Lateral Precordial Leads",
      descAr: "تُوضع على الجانب الأيسر السفلي للصدر فوق قمة وجدار البطين الأيسر الجانبي؛ وتعكس القوة الكهربائية الرئيسية لإزالة استقطاب البطين الأيسر.",
      descEn: "Positioned over the anterolateral and apical left ventricle, capturing the main left ventricular depolarization forces and lateral repolarization.",
    },
    high_lateral: {
      leads: "I, aVL",
      territoryAr: "الأقطاب الجانبية العلوية (الأطراف)",
      territoryEn: "High Lateral Limb Leads",
      descAr: "تلتقط النشاط الكهربائي للجدار الجانبي العلوي للبطين الأيسر عبر محور الأطراف الأفقي والعلوي الأيسر، وتساعد في تحديد المحور الكهربائي للقلب (Axis).",
      descEn: "View the superior-lateral wall of the left ventricle across the horizontal frontal plane and help determine the frontal QRS electrical axis.",
    },
    avr: {
      leads: "aVR",
      territoryAr: "تجويف القلب العلوي الأيمن",
      territoryEn: "Right Upper Cavity View",
      descAr: "ينظر إلى القلب من ناحية الكتف الأيمن بزاوية معاكسة لمعظم الأقطاب، لذا تكون موجاته سالبة في الوضع الطبيعي ويعكس التوازن الكهربائي القاعدي للقلب.",
      descEn: "Views the heart from the right shoulder opposite the main depolarization vector, so its deflections are normally negative and reflect basal/global electrical balance.",
    },
  };

  const order = ["inferior", "v1_v2", "v3_v4", "v5_v6", "high_lateral", "avr"];
  const items = order.filter((k) => matched.has(k)).map((k) => catalog[k]);
  return {
    title: isAr ? "دليل تشريحي عام لهذه الأقطاب" : "General Anatomical Guide to These Leads",
    items,
  };
}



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
  if (c === "HYPERKALEMIA" || c === "HYPERKALEMIA_SEVERE") {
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


// --- Clinical DDx, Text Sanitization, Unified QTc & Why-Diagnosed Helpers ---
const MUTUALLY_EXCLUSIVE_RHYTHMS = new Set<string>([
  "ATRIAL_FLUTTER",
  "ATRIAL_FIBRILLATION",
  "ATRIAL_FIBRILLATION_RVR",
  "SECONDARY_AFIB_RVR",
  "SECONDARY_AFIB_SEPSIS_FEVER",
  "SVT_TACHYCARDIA",
  "SVT_NARROW",
  "NORMAL_SINUS_RHYTHM",
  "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS",
  "SINUS_TACHYCARDIA",
  "SINUS_BRADYCARDIA",
  "JUNCTIONAL_RHYTHM",
  "VENTRICULAR_TACHYCARDIA",
  "VT_MONOMORPHIC",
  "VF_OR_POLYMORPHIC_VT",
  "VF_OR_ASYSTOLE",
  "TORSADES_DE_POINTES",
  "MAT",
]);

const AXIS_DEPENDENT_DX_CODES = new Set<string>([
  "LAFB",
  "LPFB",
  "FASCICULAR_BLOCK",
  "LAD",
  "RAD",
  "LEFT_AXIS_DEVIATION",
  "RIGHT_AXIS_DEVIATION",
  "BIFASCICULAR_BLOCK",
  "TRIFASCICULAR_BLOCK_PATTERN",
]);

function sanitizeClinicalText(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .replace(/\b(?:ai_intervals|v4_qt_specialist|v2_onnx|v3_unified|v4_rhythm|v4_stemi|rare_er_v5|chamber_voltage_v5)\b/gi, "")
    .replace(/\bqtc_reliable\s*=\s*(?:false|true)\b/gi, "")
    .replace(/\(?\s*sigma\s*[:=]?\s*\d+(?:\.\d+)?\s*ms\s*\)?/gi, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,;:])/g, "$1")
    .trim();
}

function computeUnifiedQtcDisplay(
  m: { hr_bpm?: number | null; qt_ms?: number | null; qrs_ms?: number | null },
  isPaced: boolean,
  fallback: { label: string; formatted: string; value?: number | null }
): { value: number | null; label: string; formatted: string; formula: string; bogossian: boolean } {
  const hr = typeof m.hr_bpm === "number" && Number.isFinite(m.hr_bpm) ? m.hr_bpm : null;
  const qt = typeof m.qt_ms === "number" && Number.isFinite(m.qt_ms) ? m.qt_ms : null;
  const qrs = typeof m.qrs_ms === "number" && Number.isFinite(m.qrs_ms) ? m.qrs_ms : null;
  if (hr && hr > 20 && hr < 300 && qt && qt > 150 && qt < 900) {
    const rr = 60 / hr;
    const useFrid = hr < 60 || hr > 100;
    const isWide = isPaced || (qrs != null && qrs >= 120);
    const effQt = isWide && qrs != null ? Math.max(180, qt - 0.485 * qrs) : qt;
    const rawQtc = useFrid ? effQt / Math.cbrt(rr) : effQt / Math.sqrt(rr);
    const val = Math.round(rawQtc);
    const shortFormula = isWide ? (useFrid ? "Frid·Bog" : "Baz·Bog") : useFrid ? "Frid" : "Baz";
    return {
      value: val,
      label: `QTc (${shortFormula})`,
      formatted: `${val} ms`,
      formula: useFrid ? "Fridericia" : "Bazett",
      bogossian: isWide,
    };
  }
  const fbVal = typeof fallback.value === "number" && Number.isFinite(fallback.value) ? Math.round(fallback.value) : null;
  return {
    value: fbVal,
    label: fallback.label,
    formatted: fallback.formatted,
    formula: fallback.label,
    bogossian: false,
  };
}

function getDifferentialGuidance(
  code: string,
  primaryCode: string,
  hasLeadReversal: boolean,
  isAr: boolean
): { why: string; diff: string } {
  const isAfib = code === "ATRIAL_FIBRILLATION" || code === "ATRIAL_FIBRILLATION_RVR" || code === "SECONDARY_AFIB_RVR";
  const primaryIsAfib = primaryCode === "ATRIAL_FIBRILLATION" || primaryCode === "ATRIAL_FIBRILLATION_RVR";
  if (isAfib && primaryCode === "ATRIAL_FLUTTER") {
    return isAr
      ? {
          why: "الاستجابة البطينية السريعة أو المتغيرة قد تشبه الـ Coarse AFib.",
          diff: "ابحث عن موجات sawtooth منتظمة (~300/دقيقة) في II و III و aVF وموجات F واضحة في V1؛ لو غابت مع R-R غير منتظم تماماً فالأرجح AFib.",
        }
      : {
          why: "Rapid or variable ventricular response can mimic coarse AFib.",
          diff: "Confirm regular ~300 bpm sawtooth waves in II/III/aVF and discrete upright F-waves in V1; if absent with irregularly irregular R-R, AFib is more likely.",
        };
  }
  if (code === "ATRIAL_FLUTTER" && primaryIsAfib) {
    return isAr
      ? {
          why: "موجات الرجفان الخشنة في V1 قد تشبه موجات الرفرفة الأذينية.",
          diff: "افحص الأقطاب السفلية (II, III, aVF) للتأكد من وجود خط sawtooth منتظم (~300/دقيقة) مقابل خط أذيني عشوائي.",
        }
      : {
          why: "Coarse fibrillatory waves in V1 can mimic atrial flutter.",
          diff: "Inspect inferior leads (II, III, aVF) for a uniform ~300 bpm sawtooth baseline versus chaotic fibrillatory activity.",
        };
  }
  if (hasLeadReversal && AXIS_DEPENDENT_DX_CODES.has(code)) {
    return isAr
      ? {
          why: "تشخيص يعتمد على المحور الكهربائي (Axis) بينما يوجد اشتباه عكس أقطاب الأطراف — لا يمكن اعتماد المحور حالياً.",
          diff: "أعد التخطيط بعد التأكد من تركيب أقطاب RA / LA / LL، ولا تعتمد انحراف المحور أو الإحصار الحزمي إلا على تخطيط مضبوط.",
        }
      : {
          why: "Axis-dependent conduction finding flagged while limb lead reversal is suspected — electrical axis is unreliable.",
          diff: "Verify RA/LA/LL electrode placement and repeat the ECG before confirming axis deviation or fascicular block.",
        };
  }
  if (MUTUALLY_EXCLUSIVE_RHYTHMS.has(code)) {
    return isAr
      ? {
          why: "إيقاع أساسي منافس يتشابه في السرعة أو شكل الـ QRS مع التشخيص الأساسي.",
          diff: "راجع شريط إيقاع طويل (II و V1) لتقييم شكل موجات P/F والانتظام وعلاقة الأذين بالبطين للتمييز الدقيق.",
        }
      : {
          why: "Competing primary rhythm pattern with overlapping rate or QRS morphology.",
          diff: "Inspect a long rhythm strip (II & V1) for P/F-wave morphology, R-R regularity, and AV relationship to separate from the primary rhythm.",
        };
  }
  return isAr
    ? {
        why: "ملامح تخطيطية متداخلة ظهرت في التحليل الآلي.",
        diff: "قارن شكل الموجات في كل الأقطاب مع تخطيط سابق والسياق السريري.",
      }
    : {
        why: "Overlapping ECG features flagged on automated analysis.",
        diff: "Correlate lead-by-lead morphology with prior ECGs and clinical presentation.",
      };
}

function shortRhythmLabel(
  code: string | undefined,
  isAr: boolean,
  allCodes?: string[],
  hrBpm?: number | null
): string {
  const codes = new Set<string>([
    ...(code ? [String(code).toUpperCase()] : []),
    ...((allCodes || []).map((c) => String(c || "").toUpperCase())),
  ]);
  const pick = (en: string, ar: string) => (isAr ? ar : en);

  // 1) Arrest / Chaotic rhythms
  if (codes.has("VF_OR_POLYMORPHIC_VT")) return pick("VF / PMVT · Irregular", "رجفان بطيني · غير منتظم");
  if (codes.has("ASYSTOLE_OR_SINUS_ARREST")) return pick("Asystole · Absent", "توقف قلبي · غائب");

  // 2) True primary arrhythmias with explicit regularity
  if (codes.has("ATRIAL_FIBRILLATION_RVR")) return pick("AFib RVR · Irregular", "رجفان أذيني سريع · غير منتظم");
  if (codes.has("ATRIAL_FIBRILLATION")) return pick("AFib · Irregular", "رجفان أذيني · غير منتظم");
  if (codes.has("ATRIAL_FLUTTER")) return pick("Atrial Flutter · Regular", "رفرفة أذينية · منتظم");
  if (codes.has("VENTRICULAR_TACHYCARDIA") || codes.has("VT_MONOMORPHIC")) return pick("VT · Regular", "تسارع بطيني · منتظم");
  if (codes.has("SVT_TACHYCARDIA") || codes.has("SVT_NARROW")) return pick("SVT · Regular", "تسارع فوق بطيني · منتظم");
  if (codes.has("PACEMAKER_RHYTHM")) return pick("Paced · Regular", "منظّم ضربات · منتظم");
  if (codes.has("JUNCTIONAL_RHYTHM")) return pick("Junctional · Regular", "إيقاع وصلي · منتظم");
  if (codes.has("COMPLETE_HEART_BLOCK") || codes.has("HIGH_GRADE_AV_BLOCK") || codes.has("HIGH_GRADE_OR_2_TO_1_AV_BLOCK")) {
    return pick("AV Block · Regular/Escape", "إحصار أذيني بطيني");
  }

  // 3) Ectopy on top of underlying sinus rhythm
  if (codes.has("VENTRICULAR_ECTOPY") || codes.has("PVC_ECTOPY") || codes.has("PVC_BIGEMINY")) {
    return pick("Sinus + PVCs · Irregular", "جيبي + ضربات بطينية · غير منتظم");
  }
  if (codes.has("ATRIAL_ECTOPY") || codes.has("PAC_ECTOPY")) {
    return pick("Sinus + PACs · Irregular", "جيبي + ضربات أذينية · غير منتظم");
  }

  // 4) Sinus rhythm (even when primary dx is morphological like Wellens, STEMI, RBBB, LVH, Hyperkalemia)
  if (codes.has("SINUS_TACHYCARDIA") || (typeof hrBpm === "number" && hrBpm > 100)) {
    return pick("Sinus Tach · Regular", "تسارع جيبي · منتظم");
  }
  if (codes.has("SINUS_BRADYCARDIA") || (typeof hrBpm === "number" && hrBpm > 0 && hrBpm < 60)) {
    return pick("Sinus Brady · Regular", "تباطؤ جيبي · منتظم");
  }
  if (codes.size > 0 || (typeof hrBpm === "number" && hrBpm > 0)) {
    return pick("Sinus · Regular", "إيقاع جيبي · منتظم");
  }
  return "—";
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
  leadReversalAlert = false,
  leadReversalProb = 0,
  qtcSource = null,
  headerPrintState = null,
  paperScale = null,
  v2FiredSignals = null,
  onListenRhythm,
  emergencyMode = false,
}: Props) {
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
        ? "bg-orange-100/85 border-orange-500/75 text-orange-950"
        : "bg-orange-500/18 border-orange-400/65 text-orange-50";
    }
    if (u === "NORMAL") {
      return isLight
        ? "bg-emerald-100/85 border-emerald-500/70 text-emerald-950"
        : "bg-emerald-500/16 border-emerald-400/55 text-emerald-50";
    }
    return isLight
      ? "bg-yellow-100/85 border-yellow-500/70 text-yellow-950"
      : "bg-yellow-400/16 border-yellow-400/55 text-yellow-50";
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
        {(showCalibratedPercent || emergencyMode) && pct !== null && <span className="font-mono opacity-95">({pct}%)</span>}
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

  const hasLeadReversalRisk =
    Boolean(leadReversalAlert) || (typeof leadReversalProb === "number" && leadReversalProb >= 0.7);
  const primaryIsExclusiveRhythm = Boolean(primary && MUTUALLY_EXCLUSIVE_RHYTHMS.has(primary.code));
  const differentialDiagnoses = coExisting.filter((dx) => {
    if (primaryIsExclusiveRhythm && MUTUALLY_EXCLUSIVE_RHYTHMS.has(dx.code) && dx.code !== primary?.code) {
      return true;
    }
    if (hasLeadReversalRisk && AXIS_DEPENDENT_DX_CODES.has(dx.code)) {
      return true;
    }
    return false;
  });
  const confirmedCoExisting = coExisting.filter(
    (dx) => !differentialDiagnoses.some((d) => d.code === dx.code)
  );
  const isPacedCase = [primary, ...coExisting].some(
    (f) => f && ["PACEMAKER_RHYTHM", "PACEMAKER_DEMAND_INHIBITION"].includes(f.code)
  );
  const rawQtcFallback = getPrimaryQtcDisplay(m);
  const unifiedQtc = computeUnifiedQtcDisplay(m, isPacedCase, rawQtcFallback);
  const hasSuppressedQtcAlert = Boolean(
    result.standaloneWarnings?.some((w) => w.code === "AI_QTC_ALERT_SUPPRESSED")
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
    HYPERACUTE_T_WAVES: "Hyperacute T-Waves (Early Occlusion Myocardial Infarction / OMI)",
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
          className={`relative overflow-hidden cb-glass-card px-5 py-4 space-y-3 ${urgencyBannerStyle(
            result.finalUrgency,
            isInsufficient
          )}`}
        >
          {/* Mobile-only subtle background shadow/watermark behind the header text */}
          <div
            aria-hidden="true"
            className="pointer-events-none select-none sm:hidden absolute top-1 -end-3 z-0"
          >
            {isInsufficient ? (
              <AlertTriangle className={`w-28 h-28 stroke-[1.35] ${isLight ? "text-amber-700/[0.10]" : "text-amber-300/[0.11]"}`} />
            ) : result.finalUrgency === "CRITICAL" ? (
              <AlertOctagon className={`w-28 h-28 stroke-[1.35] ${isLight ? "text-red-700/[0.10]" : "text-red-300/[0.11]"}`} />
            ) : result.finalUrgency === "URGENT" ? (
              <AlertTriangle className={`w-28 h-28 stroke-[1.35] ${isLight ? "text-amber-700/[0.10]" : "text-amber-300/[0.11]"}`} />
            ) : (
              <CheckCircle2 className={`w-28 h-28 stroke-[1.35] ${isLight ? "text-teal-700/[0.10]" : "text-teal-300/[0.11]"}`} />
            )}
          </div>
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
              {isInsufficient ? (
                <AlertTriangle className={`hidden sm:block w-6 h-6 shrink-0 mt-0.5 ${isLight ? "text-amber-700" : "text-amber-300"}`} />
              ) : result.finalUrgency === "CRITICAL" ? (
                <AlertOctagon className={`hidden sm:block w-6 h-6 shrink-0 mt-0.5 ${isLight ? "text-red-700" : "text-red-300"}`} />
              ) : result.finalUrgency === "URGENT" ? (
                <AlertTriangle className={`hidden sm:block w-6 h-6 shrink-0 mt-0.5 ${isLight ? "text-amber-700" : "text-amber-300"}`} />
              ) : (
                <CheckCircle2 className={`hidden sm:block w-6 h-6 shrink-0 mt-0.5 ${isLight ? "text-teal-700" : "text-teal-300"}`} />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span
                    className={`inline-flex items-baseline gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded border whitespace-nowrap ${urgencyBadgeCls(allDemoted ? "ABNORMAL" : result.finalUrgency, isLight)}`}
                  >
                    <span className="font-mono">{allDemoted ? (isAr ? "محبوس" : "WITHHELD") : result.finalUrgency}</span>
                    <span className="font-bold normal-case tracking-normal">· {allDemoted ? (isAr ? "لا تشخيص مؤكد" : "no confirmed finding") : urgencyShortLabel(result.finalUrgency, isAr)}</span>
                  </span>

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
                {/* Distinct 4-tier semantic urgency dots: Green (Normal) -> Yellow (Abnormal) -> Orange (Urgent) -> Red (Critical) */}
                {!allDemoted && (
                <div
                  className={`inline-flex items-center gap-2 mt-2 px-2.5 py-1 rounded-full border ${
                    isLight ? "bg-white/80 border-slate-200" : "bg-black/35 border-white/10"
                  }`}
                  role="list"
                  aria-label={isAr ? "درجة الخطورة" : "Urgency level"}
                >
                  {URGENCY_LEVELS.map((lv) => {
                    const active = lv.key === result.finalUrgency;
                    const inactiveColor =
                      lv.key === "NORMAL"
                        ? "bg-emerald-500/55"
                        : lv.key === "ABNORMAL"
                          ? "bg-yellow-400/55"
                          : lv.key === "URGENT"
                            ? "bg-orange-500/60"
                            : "bg-red-500/60";
                    const activeGlow =
                      lv.key === "NORMAL"
                        ? "bg-emerald-400 shadow-[0_0_12px_3px_rgba(52,211,153,0.9)] ring-2 ring-emerald-200/90"
                        : lv.key === "ABNORMAL"
                          ? "bg-yellow-300 shadow-[0_0_12px_3px_rgba(250,204,21,0.9)] ring-2 ring-yellow-100/90"
                          : lv.key === "URGENT"
                            ? "bg-orange-400 shadow-[0_0_12px_3px_rgba(251,146,60,0.95)] ring-2 ring-orange-200/90"
                            : "bg-red-500 shadow-[0_0_14px_4px_rgba(239,68,68,0.95)] ring-2 ring-red-200/90 animate-pulse";
                    const dotColor = active ? activeGlow : inactiveColor;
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
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[42px] px-3.5 py-1.5 rounded-full border text-[11px] sm:text-xs font-extrabold cursor-pointer transition ${isLight ? "bg-slate-900 text-white border-slate-900 hover:bg-slate-800" : "bg-white/15 hover:bg-white/25 text-white border-white/25 backdrop-blur-sm"}`}
                >
                  {exportingLight ? (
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
                      className={`absolute end-0 mt-1.5 w-56 rounded-2xl border p-1.5 shadow-2xl backdrop-blur-xl z-40 space-y-1 ${
                        isLight
                          ? "bg-white/95 border-slate-200 text-slate-900"
                          : "bg-slate-950/95 border-white/15 text-slate-100"
                      }`}
                    >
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
                        <span>{isAr ? "تقرير طباعة فاتح (Light Print)" : "Light Print Report"}</span>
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
                        <span>{isAr ? "نسخ استشارة SBAR للواتساب" : "Copy WhatsApp SBAR"}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={onEditInputs}
                className={`inline-flex items-center justify-center min-h-[40px] sm:min-h-[44px] px-3 sm:px-3.5 py-2 rounded-full border text-[11px] sm:text-xs font-bold cursor-pointer sm:shrink-0 cb-hover-lift ${isLight ? "bg-white/75 border-slate-300 text-slate-900 hover:bg-white" : "bg-black/30 hover:bg-black/45 border-white/20 text-white"}`}
              >
                {emergencyMode ? (isAr ? "تخطيط جديد" : "New ECG") : (isAr ? "تعديل الاختيارات" : "Edit Inputs")}
              </button>
            </div>
          </div>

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

          {!emergencyMode && (result.cardsAutoDisabled || result.standaloneWarnings?.some((sw) => sw.code === "CLINICAL_CARDS_AUTO_DISABLED")) && (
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

          {result.standaloneWarnings &&
            result.standaloneWarnings.filter((sw) => {
              if (sw.code === "CLINICAL_CARDS_AUTO_DISABLED" || sw.code === "AI_QTC_ALERT_SUPPRESSED") return false;
              if (sw.code.startsWith("HR_NEAR_")) return false;
              const txt = `${sw.code} ${sw.text_en || ""}`.toLowerCase();
              if (txt.includes("st-t") || txt.includes("sgarbossa") || txt.includes("lead reversal")) return false;
              return true;
            }).length > 0 && (
              <div className="space-y-1">
                {result.standaloneWarnings
                  .filter((sw) => {
                    if (sw.code === "CLINICAL_CARDS_AUTO_DISABLED" || sw.code === "AI_QTC_ALERT_SUPPRESSED") return false;
                    if (sw.code.startsWith("HR_NEAR_")) return false;
                    const txt = `${sw.code} ${sw.text_en || ""}`.toLowerCase();
                    if (txt.includes("st-t") || txt.includes("sgarbossa") || txt.includes("lead reversal")) return false;
                    return true;
                  })
                  .map((sw) => {
                    const cleanMsg = sanitizeClinicalText(isAr ? sw.text_ar : sw.text_en);
                    if (!cleanMsg) return null;
                    return (
                      <p key={sw.code} className={`text-xs leading-relaxed ${isLight ? "text-slate-700" : "text-slate-200"}`}>
                        • {cleanMsg}
                      </p>
                    );
                  })}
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

          {/* Emergency Rapid-ER Mode: Full-Width Sleek Calibrated Confidence Strip */}
          {emergencyMode && !isInsufficient && primary && (() => {
            const rawFusion = "fusionConfidence" in primary && typeof primary.fusionConfidence === "number" && primary.fusionConfidence > 0
              ? primary.fusionConfidence
              : primary.confidence === "high" ? 0.9 : primary.confidence === "moderate" ? 0.72 : 0.55;
            const confPct = Math.max(1, Math.min(99, Math.round(rawFusion * 100)));
            const isVeryHigh = confPct >= 85;
            const isHigh = confPct >= 70 && confPct < 85;
            const tierLabel = isVeryHigh
              ? (isAr ? "ثقة عالية جداً" : "Very High Confidence")
              : isHigh
                ? (isAr ? "ثقة عالية" : "High Confidence")
                : (isAr ? "ثقة متوسطة — تأكيد سريري مطلوب" : "Moderate Confidence — Verify Clinically");
            const barCls = isVeryHigh
              ? "bg-gradient-to-r from-emerald-500 to-teal-400"
              : isHigh
                ? "bg-gradient-to-r from-sky-500 to-cyan-400"
                : "bg-gradient-to-r from-amber-500 to-orange-400";
            const badgeCls = isVeryHigh
              ? (isLight ? "bg-emerald-50 text-emerald-800 border-emerald-300" : "bg-emerald-500/20 text-emerald-200 border-emerald-400/50")
              : isHigh
                ? (isLight ? "bg-sky-50 text-sky-800 border-sky-300" : "bg-sky-500/20 text-sky-200 border-sky-400/50")
                : (isLight ? "bg-amber-50 text-amber-800 border-amber-300" : "bg-amber-500/20 text-amber-200 border-amber-400/50");
            const nSources = "nStrongSources" in primary && typeof primary.nStrongSources === "number" ? primary.nStrongSources : null;
            return (
              <div
                data-testid="emergency-confidence-meter"
                className={`relative z-10 w-full rounded-xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5 ${
                  isLight ? "bg-white/90 border-slate-200/90 shadow-xs" : "bg-black/35 border-white/12"
                }`}
              >
                <div className="flex items-center justify-between sm:justify-start gap-2 shrink-0">
                  <span className={`text-[11px] font-black flex items-center gap-1.5 ${isLight ? "text-slate-900" : "text-slate-100"}`}>
                    <Activity className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span>{isAr ? "مستوى الثقة" : "Emergency Confidence"}</span>
                  </span>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-black whitespace-nowrap ${badgeCls}`}>
                    <span className="font-mono">{confPct}%</span>
                    <span>· {tierLabel}</span>
                  </span>
                </div>
                <div className="flex-1 flex flex-col gap-1 min-w-0">
                  <div className={`w-full h-1.5 rounded-full overflow-hidden ${isLight ? "bg-slate-200" : "bg-white/15"}`}>
                    <div className={`h-full rounded-full transition-all duration-500 ${barCls}`} style={{ width: `${confPct}%` }} />
                  </div>
                  {nSources !== null && nSources > 0 && (
                    <div className={`text-[10px] font-semibold ${isLight ? "text-slate-500" : "text-slate-400"}`}>
                      {isAr
                        ? `مدعوم بعدد ${nSources} ${nSources >= 2 ? "مصادر متطابقة (ذكاء اصطناعي + قواعد طوارئ)" : "مصدر تشخيصي"}`
                        : `Backed by ${nSources} ${nSources >= 2 ? "concordant sources (AI + ER rules)" : "diagnostic source"}`}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Case-Specific "Why Diagnosed" Reasoning + Clean Caveats (Zero Debug Tokens) */}
          {!isInsufficient && (() => {
            const cleanExpl = sanitizeClinicalText(isAr ? primary.explanation_ar : primary.explanation_en);
            const metricBits: string[] = [];
            if (m.hr_bpm) metricBits.push(`HR ~${Math.round(m.hr_bpm)} bpm`);
            if (m.qrs_ms) metricBits.push(`QRS ${m.qrs_ms} ms`);
            if (m.axis_deg != null) metricBits.push(`Axis ${m.axis_deg}°`);
            const caveats: string[] = [];
            if (hasLeadReversalRisk) {
              const pct = Math.round((leadReversalProb || 0) * 100);
              caveats.push(
                isAr
                  ? `تقييم المحور و ST-T غير موثوق بسبب اشتباه عكس أقطاب الأطراف (${pct}%) — تأكد من تركيب RA/LA/LL قبل اتخاذ قرار.`
                  : `ST-T & axis assessment is unreliable due to suspected limb lead reversal (${pct}%) — verify RA/LA/LL placement before acting.`
              );
            }
            if (hasSuppressedQtcAlert || (qtcSource === "ai_intervals" && unifiedQtc.value && unifiedQtc.value >= 460)) {
              caveats.push(
                isAr
                  ? `الـ QTc (${unifiedQtc.formatted}): تقدير آلي منخفض الثقة — راجع الـ QT يدوياً (تم كبت إنذار Long-QT التلقائي).`
                  : `QTc (${unifiedQtc.formatted}): Low-confidence automated estimate — verify QT manually (Long-QT alert suppressed).`
              );
            }
            const whyTitle = isAr
              ? `لماذا تم تشخيص ${primary.name_ar || formatDxTitle(primary.code, primary.name_en)}:`
              : `Why ${formatDxTitle(primary.code, primary.name_en)}:`;
            const rawStMap = (m as unknown as { st_elevation_mm?: Record<string, number> }).st_elevation_mm;
            const stMmEntries: [string, number][] = rawStMap && typeof rawStMap === "object"
              ? Object.entries(rawStMap)
                  .filter(([, v]) => typeof v === "number" && Number.isFinite(v) && v >= 0.5)
                  .sort((a, b) => b[1] - a[1])
              : Array.from(cleanExpl.matchAll(/(I|II|III|aVR|aVL|aVF|V[1-6])\s*\(\s*([0-9]+(?:\.[0-9]+)?)\s*mm\s*\)/g))
                  .map((mt) => [mt[1], Number(mt[2])] as [string, number])
                  .filter(([, v]) => Number.isFinite(v) && v >= 0.5);
            return (
              <div className={`rounded-xl border px-3.5 py-2.5 space-y-2 text-xs sm:text-[12.5px] leading-relaxed ${isLight ? "bg-white/85 border-slate-200/90 text-slate-800" : "bg-black/25 border-white/15 text-slate-100"}`}>
                <div>
                  <span className={`font-black ${isLight ? "text-[#881337]" : "text-rose-200"}`}>{whyTitle} </span>
                  <span className="opacity-95">{cleanExpl}</span>
                </div>
                {(metricBits.length > 0 || stMmEntries.length > 0) && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {metricBits.map((bit) => (
                      <span
                        key={bit}
                        className={`inline-flex items-center font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-lg border ${
                          isLight
                            ? "bg-slate-100 border-slate-300/90 text-slate-800"
                            : "bg-white/8 border-white/15 text-slate-200"
                        }`}
                      >
                        {bit}
                      </span>
                    ))}
                    {stMmEntries.map(([ld, mm]) => (
                      <span
                        key={ld}
                        className={`inline-flex items-center gap-1 font-mono text-[10.5px] font-extrabold px-2 py-0.5 rounded-lg border ${
                          isLight
                            ? "bg-rose-50 border-rose-300 text-[#881337]"
                            : "bg-rose-500/15 border-rose-400/40 text-rose-200"
                        }`}
                      >
                        <span>{ld}</span>
                        <span>+{mm.toFixed(1)} mm</span>
                      </span>
                    ))}
                  </div>
                )}
                {caveats.length > 0 && (
                  <ul className={`space-y-0.5 pt-1 border-t text-[11.5px] ${isLight ? "border-slate-200 text-amber-900" : "border-white/10 text-amber-200/95"}`}>
                    {caveats.map((c, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="font-black shrink-0">•</span>
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })()}

          {/* Unified Investigations & Management (Guideline-Backed) — severity-matched theme */}
          {!isInsufficient && (() => {
            const ref = getGuidelineCitation(primary.code);
            const surf = urgencyCardSurface(result.finalUrgency, isLight);
            return (
              <div className={`rounded-2xl border p-3.5 space-y-3 mt-1 ${surf.outer}`}>
                <div className={`flex flex-wrap items-center justify-between gap-2 pb-2 border-b ${surf.divider}`}>
                  <div className="text-xs sm:text-[13px] font-bold tracking-tight">
                    {isAr ? "الفحوصات وخطة التعامل (Guideline-Backed)" : "Management & Guideline-Backed Actions"}
                  </div>
                  {ref && (
                    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium ${surf.pill}`}>
                      <BookOpen className="w-3 h-3 shrink-0 opacity-75" />
                      <span className="truncate max-w-[260px]">{isAr ? ref.ar : ref.en}</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className={`rounded-xl border p-3 space-y-1.5 ${surf.inner}`}>
                    <div className={`text-[11px] font-semibold flex items-center gap-1.5 ${isLight ? "text-slate-900" : "text-slate-100"}`}>
                      <Pill className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAr ? "التعامل الفوري والأمان (Immediate / Safety)" : "Immediate / Safety Actions"}</span>
                    </div>
                    <p className={`text-[12px] leading-relaxed ${isLight ? "text-slate-700" : "text-slate-200"}`}>
                      {isAr ? (primaryInvTtt?.ttt_ar ?? primary.immediate_action_ar ?? "") : (primaryInvTtt?.ttt_en ?? primary.immediate_action_en ?? "")}
                    </p>
                  </div>

                  <div className={`rounded-xl border p-3 space-y-1.5 ${surf.inner}`}>
                    <div className={`text-[11px] font-semibold flex items-center gap-1.5 ${isLight ? "text-slate-900" : "text-slate-100"}`}>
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

          {/* Co-Existing Confirmed Diagnoses INSIDE the same Primary Panel (Strictly non-conflicting confirmed findings) */}
          {!isInsufficient && confirmedCoExisting.length > 0 && (
            <div className="pt-2 mt-1 border-t border-white/15 space-y-1.5">
              <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-black uppercase tracking-wide select-none pointer-events-none ${isLight ? "bg-black/[0.06] text-slate-800 border-black/15" : "bg-white/10 text-slate-100 border-white/20"}`}>
                <Activity className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isAr ? "تشخيصات أخرى مؤكدة في نفس التخطيط" : "Other Confirmed Diagnoses"}
                </span>
              </div>
              <div className="space-y-1.5">
                {confirmedCoExisting.map((dx) => {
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
                          {emergencyMode && certPct !== null && certPct > 0 && (
                            <span className={`shrink-0 font-mono text-[10px] font-black px-1.5 py-0.5 rounded-full border ${
                              certPct >= 85
                                ? (isLight ? "bg-emerald-100 border-emerald-400 text-emerald-900" : "bg-emerald-500/20 border-emerald-400/50 text-emerald-200")
                                : certPct >= 70
                                  ? (isLight ? "bg-sky-100 border-sky-400 text-sky-900" : "bg-sky-500/20 border-sky-400/50 text-sky-200")
                                  : (isLight ? "bg-amber-100 border-amber-400 text-amber-900" : "bg-amber-500/20 border-amber-400/50 text-amber-200")
                            }`}>
                              {certPct}%
                            </span>
                          )}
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

          {/* Differential Diagnoses (DDx) — Conflicting rhythms or axis-dependent findings under Lead Reversal */}
          {!isInsufficient && differentialDiagnoses.length > 0 && (
            <div className="pt-2 mt-1 border-t border-white/15 space-y-1.5">
              <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-black uppercase tracking-wide select-none pointer-events-none ${isLight ? "bg-rose-950/10 text-[#881337] border-[#881337]/30" : "bg-rose-500/15 text-rose-200 border-rose-400/35"}`}>
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isAr ? "التشخيص التفريقي (Differential Diagnoses — DDx)" : "Differential Diagnoses (DDx)"}
                </span>
              </div>
              <div className="space-y-1.5">
                {differentialDiagnoses.map((dx) => {
                  const guidance = getDifferentialGuidance(dx.code, primary?.code ?? "", hasLeadReversalRisk, isAr);
                  return (
                    <div
                      key={dx.code}
                      className={`rounded-xl border px-3.5 py-2.5 space-y-1 ${isLight ? "bg-white/80 border-slate-300/90 text-slate-900" : "bg-black/25 border-white/15 text-slate-100"}`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-[9.5px] font-black px-1.5 py-0.5 rounded border uppercase ${isLight ? "bg-rose-50 border-[#881337]/30 text-[#881337]" : "bg-rose-500/20 border-rose-400/40 text-rose-200"}`}>
                          DDx
                        </span>
                        <span
                          dir={isAr && dx.name_ar ? "rtl" : "ltr"}
                          className="font-extrabold text-xs sm:text-[13px] leading-snug"
                        >
                          {isAr && dx.name_ar ? dx.name_ar : formatDxTitle(dx.code, dx.name_en)}
                        </span>
                      </div>
                      <p className={`text-[11.5px] leading-relaxed ${isLight ? "text-slate-700" : "text-slate-200"}`}>
                        <strong className={isLight ? "text-[#881337]" : "text-rose-200"}>
                          {isAr ? "لماذا في الـ DDx: " : "Why DDx: "}
                        </strong>
                        {guidance.why}
                      </p>
                      <p className={`text-[11.5px] leading-relaxed ${isLight ? "text-slate-700" : "text-slate-300"}`}>
                        <strong className={isLight ? "text-slate-900" : "text-sky-200"}>
                          {isAr ? "كيف تفرّق: " : "How to differentiate: "}
                        </strong>
                        {guidance.diff}
                      </p>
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

      {/* Explicit Source Conflict Banner (Compact) */}
      {result.sourceConflict && (
        <div className="rounded-lg border border-amber-400/45 bg-amber-500/10 backdrop-blur-md px-2.5 py-1.5 flex items-start gap-2 text-amber-100">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
          <div className="text-[11px] leading-snug">
            <span className="font-extrabold text-amber-200">
              {isAr ? "تحقق من القياس: " : "Verify Measurement: "}
            </span>
            <span className="opacity-90">
              {(isAr ? result.sourceConflict.messageAr : result.sourceConflict.messageEn)
                .replace(/^Conflict\s*[—–-]\s*verify measurement:\s*/i, "")
                .replace(/^تعارض\s*[—–-]\s*تحقق من القياس:\s*/i, "")}
            </span>
          </div>
        </div>
      )}

      {/* In Emergency Rapid-ER Mode, Pitfall Check + Case-Specific Clinical Pitfalls render under Measurements on the left */}
      {!emergencyMode && (
        <EcgPitfallsStack
          result={result}
          isAr={isAr}
          isLight={isLight}
          cardCls={cardCls}
          onApplyCheck={onApplyCheck}
        />
      )}

      {/* Context Checklists (AFIB / Look-Alikes) */}
      {(isAfibCase || result.lookAlikeWarnings.length > 0) && (
        <div className={`rounded-2xl border p-4 space-y-3 flex flex-col relative ${cardCls}`}>
          {isAfibCase && (
            <div className={`rounded-xl border p-3 space-y-1.5 text-[11.5px] ${isLight ? "border-sky-300 bg-sky-50/90 text-slate-800" : "border-sky-400/35 bg-sky-950/25 text-slate-200"}`}>
              <div className={`font-black ${isLight ? "text-sky-900" : "text-sky-300"}`}>
                {isAr ? "بروتوكول طوارئ الرجفان الأذيني (AFIB Checklist):" : "ED Atrial Fibrillation Approach (AFIB Checklist):"}
              </div>
              <div className={`grid grid-cols-1 sm:grid-cols-2 gap-1.5 ${isLight ? "text-slate-800" : "text-slate-200"}`}>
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
export function EcgPitfallsStack({
  result,
  isAr,
  isLight,
  cardCls,
  onApplyCheck,
}: {
  result: HybridDiagnosisResult;
  isAr: boolean;
  isLight: boolean;
  cardCls: string;
  onApplyCheck: (checkId: string, flagKey: keyof WizardFeatures) => void;
}) {
  const primary =
    result.primaryFindings?.find((f) => !("isDemoted" in f && f.isDemoted)) ??
    result.primaryFindings?.[0] ??
    result.rulesResult?.findings?.[0];
  if ((result.conditionalChecks?.length ?? 0) === 0 && (result.aggregatedPitfalls?.length ?? 0) === 0) return null;
  return (
    <div className="space-y-2.5">
      {result.conditionalChecks.length > 0 && (
        <div className="space-y-2">
          {result.conditionalChecks.map((chk) => (
            <div
              key={chk.id}
              className="rounded-xl border border-amber-400/45 bg-amber-500/12 backdrop-blur-xl p-3 flex flex-col gap-2.5"
            >
              <div className="space-y-0.5">
                <div className="text-xs font-extrabold text-amber-200 flex items-start gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>{isAr ? chk.question_ar : chk.question_en}</span>
                </div>
                <div className="text-[11px] text-amber-100/80 leading-relaxed">
                  {isAr ? chk.why_ar : chk.why_en}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onApplyCheck(chk.id, chk.flagKey)}
                className="self-start px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs cursor-pointer"
              >
                {isAr ? "نعم — عدّل التشخيص" : "Yes — Update"}
              </button>
            </div>
          ))}
        </div>
      )}

      {result.aggregatedPitfalls.length > 0 && (
        <EcgClinicalPitfallsPanel
          pitfalls={result.aggregatedPitfalls}
          isAr={isAr}
          isLight={isLight}
          cardCls={cardCls}
          urgency={primary?.urgency ?? null}
        />
      )}
    </div>
  );
}

export function EcgGradCamPanel({
  isAr,
  isLight,
  cardCls,
  gradcamUrl,
  loading = false,
  originalImageUrl = null,
  gradcamFocusRegion,
  primaryCode,
  primaryLabel,
  extractedFindings,
  measurements,
  urgency,
}: {
  isAr: boolean;
  isLight: boolean;
  cardCls: string;
  gradcamUrl?: string | null;
  loading?: boolean;
  originalImageUrl?: string | null;
  gradcamFocusRegion?: string | null;
  primaryCode?: string | null;
  primaryLabel?: string | null;
  extractedFindings?: Array<{ code?: string | null; label?: string | null }>;
  measurements?: ExtractedMeasurementsInput | null;
  urgency?: string | null;
}) {
  const [openPearls, setOpenPearls] = useState<Record<string, boolean>>({});
  const [showOriginal, setShowOriginal] = useState(false);

  const narrowQrs = measurements?.qrs_ms != null && measurements.qrs_ms < 110;
  // Cap educational pearls to max 2 total (Primary + at most 1 secondary)
  const pearls = getEducationalPearlsForFindings(
    extractedFindings && extractedFindings.length > 0
      ? extractedFindings
      : [{ code: primaryCode, label: primaryLabel }]
  )
    .filter((p) => !(narrowQrs && p.code !== primaryCode && (p.code === "RBBB" || p.code === "LBBB")))
    .slice(0, 2);
  const activeImgSrc = showOriginal && originalImageUrl ? originalImageUrl : gradcamUrl;
  return (
    <div className={`rounded-2xl border p-3 space-y-2.5 ${cardCls}`}>
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="text-xs font-black flex items-center gap-1.5">
          <Flame className={`w-4 h-4 shrink-0 ${isLight ? "text-[#881337]" : "text-rose-400"}`} />
          <span>{isAr ? "منطقة التركيز البصري (Grad-CAM)" : "Visual Focus Zone (Grad-CAM)"}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {originalImageUrl && gradcamUrl && (
            <button
              type="button"
              onClick={() => setShowOriginal((v) => !v)}
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer transition ${
                showOriginal
                  ? isLight ? "bg-slate-800 text-white border-slate-800" : "bg-white text-slate-950 border-white"
                  : isLight ? "bg-white text-slate-700 border-slate-300 hover:bg-slate-100" : "bg-white/10 text-slate-200 border-white/15 hover:bg-white/15"
              }`}
            >
              {showOriginal ? (isAr ? "إظهار الخريطة الحرارية" : "Show Heatmap") : isAr ? "مقارنة بالأصل" : "Compare Original"}
            </button>
          )}
          {gradcamFocusRegion && (
            <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${isLight ? "bg-rose-50 text-[#881337] border-[#881337]/30" : "bg-rose-500/15 text-rose-200 border-rose-400/35"}`}>
              {focusRegionLabel(gradcamFocusRegion, isAr)}
            </span>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-white/10 bg-black/45">
        {loading && !gradcamUrl ? (
          <div className={`flex flex-col items-center justify-center gap-2 py-10 px-4 text-center animate-pulse ${isLight ? "bg-slate-100 text-slate-600" : "bg-slate-900/70 text-slate-300"}`}>
            <div className="h-6 w-6 rounded-full border-2 border-rose-500/40 border-t-rose-500 animate-spin" />
            <span className="text-xs font-bold">
              {isAr ? "جاري تجهيز الخريطة الحرارية (Grad-CAM)..." : "Generating visual heatmap (Grad-CAM)..."}
            </span>
          </div>
        ) : activeImgSrc ? (
          <img
            src={activeImgSrc}
            alt={showOriginal ? "Original ECG" : "ECG Grad-CAM Heatmap"}
            className="w-full h-auto object-contain"
          />
        ) : null}
      </div>

      {/* Compact Intensity Scale Legend */}
      <div className={`flex items-center justify-between gap-2 text-[10px] font-semibold px-0.5 ${isLight ? "text-slate-600" : "text-slate-400"}`}>
        <span>{isAr ? "تركيز منخفض" : "Low focus"}</span>
        <span
          aria-hidden="true"
          className="h-1.5 flex-1 max-w-[140px] rounded-full"
          style={{ background: "linear-gradient(90deg, #1d4ed8 0%, #06b6d4 28%, #22c55e 52%, #eab308 76%, #dc2626 100%)" }}
        />
        <span className={isLight ? "text-[#881337] font-bold" : "text-rose-300 font-bold"}>
          {isAr ? "تركيز عالٍ" : "High focus"}
        </span>
      </div>

      {/* Smart Compact Static ECG Reference Strip (1–3 Dynamic Key Leads) */}
      <EcgKeyLeadsAnimator
        primaryCode={primaryCode}
        primaryLabel={primaryLabel}
        measurements={measurements}
        urgency={urgency}
        gradcamFocusRegion={gradcamFocusRegion}
        isAr={isAr}
        isLight={isLight}
      />

      {pearls.length > 0 && (
        <div className="space-y-2">
          {pearls.map((pearl) => {
            const isOpen = Boolean(openPearls[pearl.code]);
            return (
              <div key={pearl.code} className={`rounded-xl border overflow-hidden ${isLight ? "bg-slate-50/90 border-slate-200 text-slate-800" : "bg-slate-900/60 border-slate-700/60 text-slate-100"}`}>
                <button
                  type="button"
                  onClick={() => setOpenPearls((prev) => ({ ...prev, [pearl.code]: !prev[pearl.code] }))}
                  className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-start cursor-pointer hover:bg-white/5 transition"
                >
                  <span className={`flex items-center gap-1.5 text-xs font-extrabold ${isLight ? "text-sky-700" : "text-sky-300"}`}>
                    <GraduationCap className="w-4 h-4 shrink-0" />
                    <span>{isAr ? pearl.title_ar : pearl.title_en}</span>
                  </span>
                  {isOpen ? <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />}
                </button>
                {isOpen && (
                  <div className="px-3 pb-3 pt-1 space-y-1.5 border-t border-white/10">
                    <p className={`text-[11.5px] leading-relaxed ${isLight ? "text-slate-700" : "text-slate-200"}`}>
                      {isAr ? pearl.explanation_ar : pearl.explanation_en}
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
 * Systematic ECG Measurements panel rendered in the left column directly before Clinical Pitfalls.
 */
export function EcgMeasurementsPanel({
  result,
  isAr,
  isLight,
  cardCls,
  measurementSource,
  measurementProvenance = null,
  aiIntervals = null,
  manualMeasurementKeys = null,
  leadReversalAlert = false,
  leadReversalProb = 0,
  qtcSource = null,
  paperScale = null,
  onOverridePaperScale,
  reanalyzingPaperScale = false,
}: Pick<
  Props,
  | "result"
  | "isAr"
  | "isLight"
  | "cardCls"
  | "measurementSource"
  | "measurementProvenance"
  | "aiIntervals"
  | "manualMeasurementKeys"
  | "leadReversalAlert"
  | "leadReversalProb"
  | "qtcSource"
  | "paperScale"
  | "onOverridePaperScale"
  | "reanalyzingPaperScale"
>) {
  const [overrideSpeed, setOverrideSpeed] = useState<12.5 | 25 | 50>(
    paperScale?.speed_mm_s === 50 ? 50 : paperScale?.speed_mm_s === 12.5 ? 12.5 : 25
  );
  const [overrideGain, setOverrideGain] = useState<5 | 10 | 20>(
    paperScale?.gain_mm_mv === 5 ? 5 : paperScale?.gain_mm_mv === 20 ? 20 : 10
  );
  const needsScaleOverride = Boolean(
    onOverridePaperScale &&
    paperScale &&
    (paperScale.speed_assumed_default === true || paperScale.gain_assumed_default === true)
  );
  const m = result.rulesResult.measurements;
  const subCardCls = isLight
    ? "border-slate-200/90 bg-white/75 text-slate-900"
    : "border-white/10 bg-[#0a1224]/65 text-slate-100";
  const activeOnly = result.primaryFindings.filter((f) => !("isDemoted" in f && f.isDemoted));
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
  const hasLeadReversalRisk =
    Boolean(leadReversalAlert) || (typeof leadReversalProb === "number" && leadReversalProb >= 0.7);
  const isPacedCase = [primary, ...coExisting].some(
    (f) => f && ["PACEMAKER_RHYTHM", "PACEMAKER_DEMAND_INHIBITION"].includes(f.code)
  );
  const rawQtcFallback = getPrimaryQtcDisplay(m);
  const unifiedQtc = computeUnifiedQtcDisplay(m, isPacedCase, rawQtcFallback);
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

  // Unified ECG Measurements Grid — Clinician Reading Order (Rate → Rhythm → P/PR → QRS → QT/QTc → Axis → ST-T)
  return (
      <div className={`rounded-2xl border p-3 space-y-2.5 ${cardCls}`}>
        {(() => {
          const hrNum = typeof m.hr_bpm === "number" && Number.isFinite(m.hr_bpm) ? Math.round(m.hr_bpm) : null;
          const hrFlag: "high" | "low" | "ok" | "none" = hrNum == null ? "none" : hrNum > 100 ? "high" : hrNum < 60 ? "low" : "ok";
          const prNum = typeof m.pr_ms === "number" && Number.isFinite(m.pr_ms) ? Math.round(m.pr_ms) : null;
          const prFlag: "high" | "low" | "ok" | "none" = prNum == null ? "none" : prNum > 200 ? "high" : prNum < 120 ? "low" : "ok";
          const qrsNum = typeof m.qrs_ms === "number" && Number.isFinite(m.qrs_ms) ? Math.round(m.qrs_ms) : null;
          const qrsFlag: "high" | "low" | "ok" | "none" = qrsNum == null ? "none" : qrsNum >= 120 ? "high" : "ok";
          const allFindingCodes = (result.primaryFindings || result.rulesResult?.findings || []).map((f) => String(f.code || ""));
          const hasLongQtFinding = allFindingCodes.some((c) => c === "LONG_QT" || c === "LONG_QT_SYNDROME" || c === "PROLONGED_QT");
          const qtcUnconfirmedAi =
            (qtcSource === "ai_intervals" || Boolean(result.standaloneWarnings?.some((w) => w.code === "AI_QTC_ALERT_SUPPRESSED"))) &&
            !hasLongQtFinding;
          const qtcNum = unifiedQtc.value;
          const qtcFlag: "high" | "low" | "ok" | "none" =
            qtcNum == null
              ? "none"
              : qtcNum >= 450
                ? (qtcUnconfirmedAi ? "none" : "high")
                : qtcNum < 340
                  ? (qtcUnconfirmedAi ? "none" : "low")
                  : "ok";
          const axisNum = typeof m.axis_deg === "number" && Number.isFinite(m.axis_deg) ? Math.round(m.axis_deg) : null;
          const axisFlag: "high" | "low" | "ok" | "warn" | "none" =
            axisNum == null
              ? "none"
              : hasLeadReversalRisk
                ? "warn"
                : axisNum < -30
                  ? "low"
                  : axisNum > 90
                    ? "high"
                    : "ok";
          const rhythmText = shortRhythmLabel(primary?.code, isAr, allFindingCodes, m.hr_bpm);
          const stText = hasLeadReversalRisk
            ? isAr ? "غير موثوق (عكس أقطاب)" : "Unreliable (Lead Swap)"
            : result.stEstimatePrompt
              ? isAr ? "تحقق يدوياً" : "Verify manually"
              : primary?.code === "NORMAL_SINUS_RHYTHM" || primary?.code === "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS"
                ? isAr ? "لا تغيّر حاد" : "No acute shift"
                : isAr ? "تحقق يدوياً" : "Verify manually";

          const flagBadge = (flag: "high" | "low" | "ok" | "warn" | "none") => {
            if (flag === "high") return <span className={`text-[10px] font-black px-1 rounded ${isLight ? "bg-rose-100 text-[#881337]" : "bg-rose-500/20 text-rose-300"}`}>↑</span>;
            if (flag === "low") return <span className={`text-[10px] font-black px-1 rounded ${isLight ? "bg-amber-100 text-amber-800" : "bg-amber-500/20 text-amber-300"}`}>↓</span>;
            if (flag === "warn") return <span className={`text-[10px] font-black px-1 rounded ${isLight ? "bg-amber-100 text-amber-800" : "bg-amber-500/20 text-amber-300"}`}>⚠</span>;
            if (flag === "ok") return <span className={`text-[10px] font-black px-1 rounded ${isLight ? "bg-emerald-100 text-emerald-700" : "bg-emerald-500/20 text-emerald-300"}`}>✓</span>;
            return null;
          };

          const rows: { label: string; value: string; normal: string; flag: "high" | "low" | "ok" | "warn" | "none" }[] = [
            {
              label: isAr ? "النبض (Rate)" : "Rate",
              value: hrNum != null ? (displaySources.hr_bpm === "auto_waveform" ? `~${hrNum} bpm` : `${hrNum} bpm`) : "—",
              normal: "60–100",
              flag: hrFlag,
            },
            {
              label: isAr ? "الإيقاع (Rhythm)" : "Rhythm",
              value: rhythmText,
              normal: isAr ? "جيبي منتظم" : "Regular sinus",
              flag: primary?.code === "NORMAL_SINUS_RHYTHM" || primary?.code === "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS" ? "ok" : "none",
            },
            {
              label: "P / PR",
              value: prNum != null ? `${prNum} ms` : isAfibCase ? (isAr ? "غير مقاس (AF/AFL)" : "N/A (AF/AFL)") : "—",
              normal: "120–200 ms",
              flag: prFlag,
            },
            {
              label: "QRS",
              value: qrsNum != null ? `${qrsNum} ms` : "—",
              normal: "< 120 ms",
              flag: qrsFlag,
            },
            {
              label: `QT / ${unifiedQtc.label}`,
              value: qtcUnconfirmedAi && qtcNum != null
                ? (m.qt_ms ? `~${Math.round(m.qt_ms)} / ~${unifiedQtc.formatted}` : `~${unifiedQtc.formatted}`)
                : (m.qt_ms ? `${Math.round(m.qt_ms)} / ${unifiedQtc.formatted}` : unifiedQtc.formatted),
              normal: "< 450 ms",
              flag: qtcFlag,
            },
            {
              label: isAr ? "المحور (Axis)" : "Axis",
              value: axisNum != null ? `${axisNum}°` : "—",
              normal: "-30° to +90°",
              flag: axisFlag,
            },

          ];



          const gainPillLabel =
            paperScale && typeof paperScale.gain_mm_mv === "number"
              ? paperScale.gain_source === "printed_header"
                ? `${paperScale.gain_mm_mv} mm/mV ${isAr ? "مطبوع" : "printed"}`
                : `${paperScale.gain_mm_mv} mm/mV ${isAr ? "افتراضي" : "assumed"}`
              : null;

          return (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`text-[11px] font-black uppercase tracking-wide ${isLight ? "text-slate-800" : "text-slate-100"}`}>
                    {isAr ? "القياسات المنهجية للتخطيط" : "Systematic ECG Measurements"}
                  </span>

                </div>

              </div>

              {allDemoted && (
                <p className={`text-[11px] px-2 py-1.5 rounded-lg border ${isLight ? "bg-amber-50 border-amber-300 text-amber-900" : "bg-amber-500/10 border-amber-400/30 text-amber-200"}`}>
                  {isAr
                    ? `ℹ️ محبوس: ${withheldFindings.map((f) => f.code).join(", ")} — ${sanitizeClinicalText(String((withheldFindings[0] as { demotionReason?: string }).demotionReason ?? ""))}`
                    : `ℹ️ Withheld: ${withheldFindings.map((f) => f.code).join(", ")} - ${sanitizeClinicalText(String((withheldFindings[0] as { demotionReason?: string }).demotionReason ?? ""))}`}
                </p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-2">
                {rows.map((row) => (
                  <div key={row.label} className={`rounded-xl border px-2.5 py-2 flex flex-col justify-between ${subCardCls}`}>
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-[10px] font-bold ${isLight ? "text-slate-500" : "text-slate-400"}`}>{row.label}</span>
                      {flagBadge(row.flag)}
                    </div>
                    <div className={`text-xs font-extrabold font-mono mt-1 break-words ${row.flag === "warn" ? (isLight ? "text-amber-800" : "text-amber-300") : row.flag === "high" ? (isLight ? "text-[#881337]" : "text-rose-200") : isLight ? "text-slate-900" : "text-slate-100"}`}>
                      {row.value}
                    </div>

                  </div>
                ))}
              </div>

              {needsScaleOverride && (
                <div className={`mt-2.5 rounded-xl border p-3 space-y-2.5 ${isLight ? "bg-amber-50/90 border-amber-300 text-amber-950" : "bg-amber-500/10 border-amber-400/35 text-amber-100"}`}>
                  <p className="text-[11px] font-bold leading-relaxed">
                    {isAr
                      ? "⚠️ حواف الورقة مقصوصة — تم التحليل على المقياس القياسي افتراضياً (25 mm/s، 10 mm/mV). إذا كان التخطيط بسرعة أو فولتية مختلفة، حدّدها هنا:"
                      : "⚠️ Paper margins cropped — analyzed using standard defaults (25 mm/s, 10 mm/mV). If recorded at a different speed or gain, select below:"}
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[10px] font-extrabold ${isLight ? "text-amber-900" : "text-amber-200"}`}>
                        {isAr ? "السرعة:" : "Speed:"}
                      </span>
                      {([25, 50, 12.5] as const).map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setOverrideSpeed(spd)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-extrabold font-mono border transition cursor-pointer ${
                            overrideSpeed === spd
                              ? (isLight ? "bg-amber-600 text-white border-amber-700" : "bg-amber-400 text-slate-950 border-amber-300")
                              : (isLight ? "bg-white text-amber-900 border-amber-300 hover:bg-amber-100" : "bg-slate-900/60 text-amber-200 border-amber-400/30 hover:bg-amber-500/20")
                          }`}
                        >
                          {spd} mm/s
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[10px] font-extrabold ${isLight ? "text-amber-900" : "text-amber-200"}`}>
                        {isAr ? "الفولتية:" : "Gain:"}
                      </span>
                      {([10, 5, 20] as const).map((gn) => (
                        <button
                          key={gn}
                          type="button"
                          onClick={() => setOverrideGain(gn)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-extrabold font-mono border transition cursor-pointer ${
                            overrideGain === gn
                              ? (isLight ? "bg-amber-600 text-white border-amber-700" : "bg-amber-400 text-slate-950 border-amber-300")
                              : (isLight ? "bg-white text-amber-900 border-amber-300 hover:bg-amber-100" : "bg-slate-900/60 text-amber-200 border-amber-400/30 hover:bg-amber-500/20")
                          }`}
                        >
                          {gn} mm/mV
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={reanalyzingPaperScale}
                    onClick={() => onOverridePaperScale?.(overrideSpeed, overrideGain)}
                    className={`w-full sm:w-auto px-3 py-1.5 rounded-lg text-[11px] font-black border transition cursor-pointer disabled:opacity-50 ${
                      isLight
                        ? "bg-amber-700 hover:bg-amber-800 text-white border-amber-800"
                        : "bg-amber-400/20 hover:bg-amber-400/30 text-amber-100 border-amber-400/50"
                    }`}
                  >
                    {reanalyzingPaperScale
                      ? (isAr ? "جاري إعادة التحليل..." : "Re-analyzing...")
                      : (isAr ? "إعادة التحليل بالمقياس المحدد" : "Re-analyze with selected scale")}
                  </button>
                </div>
              )}
            </>
          );
        })()}

        {m.qtc_near_threshold && (
          <p className="text-[11px] px-2 py-1.5 rounded-lg bg-amber-500/10 border border-amber-400/30 text-amber-200 font-semibold">
            {sanitizeClinicalText(isAr ? (m.qtc_near_threshold_note_ar ?? "QTc على الحد — النبض مقدّر.") : (m.qtc_near_threshold_note_en ?? "QTc near the threshold - the rate is estimated."))}
          </p>
        )}
        {m.qtc_withheld_reason && (
          <p className="text-[11px] px-2 py-1.5 rounded-lg bg-amber-500/10 border border-amber-400/30 text-amber-200 font-semibold">
            {sanitizeClinicalText(isAr ? `ℹ️ ${m.qtc_withheld_reason_ar ?? m.qtc_withheld_reason}` : `ℹ️ ${m.qtc_withheld_reason}`)}
          </p>
        )}
        {result.standaloneWarnings?.filter((w) => w.code.startsWith("HR_NEAR_")).map((w) => (
          <p key={w.code} className="text-[11px] px-2 py-1.5 rounded-lg bg-amber-500/10 border border-amber-400/30 text-amber-200 font-semibold">
            {sanitizeClinicalText(isAr ? w.text_ar : w.text_en)}
          </p>
        ))}
        {["pr_ms", "qrs_ms", "qt_ms"].some((k) => displaySources[k as MeasurementValueKey] === "device_ocr") && (
          <p className="text-[11px] px-2 py-1.5 rounded-lg bg-amber-500/10 border border-amber-400/30 text-amber-200 font-semibold">
            {isAr
              ? "⚠️ مصدر الفترات: قراءة الجهاز المطبوعة (OCR). تحقق يدوياً مع الرجفان الأذيني والإحصارات."
              : "⚠️ Interval Source: Machine Printed Header (OCR) — verify manually in AFib and conduction blocks."}
          </p>
        )}
        {m.pr_ms == null && m.qrs_ms == null && m.qt_ms == null && (
          <p className={`text-[11px] px-2 py-1.5 rounded-lg border ${isLight ? "bg-amber-50 border-amber-300 text-amber-900" : "bg-amber-500/10 border-amber-400/30 text-amber-200"}`}>
            {isAr
              ? "ℹ️ لا يوجد هيدر قياسات مطبوع على الصورة — أدخل الفترات يدوياً عند الحاجة."
              : "ℹ️ No printed machine header detected — enter intervals manually if needed."}
          </p>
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
  urgency,
}: {
  pitfalls: HybridDiagnosisResult["aggregatedPitfalls"];
  isAr: boolean;
  isLight: boolean;
  cardCls: string;
  urgency?: string | null;
}) {
  const [open, setOpen] = useState(false);
  if (!pitfalls || pitfalls.length === 0) return null;
  const primaryTag = pitfalls[0]?.from_diagnosis;
  const pSurf = urgencyCardSurface(urgency || "NORMAL", isLight);
  return (
    <div className={`rounded-2xl border overflow-hidden flex flex-col ${cardCls}`}>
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
        <div className={`border-t px-4 py-3 space-y-2.5 ${pSurf.divider}`}>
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
