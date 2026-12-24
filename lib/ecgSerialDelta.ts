import type { EcgHistoryMeasurements } from "@/lib/ecgHistoryDb";
import type { HybridDiagnosisResult } from "@/lib/ecgHybridEngine";

export type SerialDeltaVerdict =
  | "CRITICAL_EVOLUTION"
  | "SIGNIFICANT_CHANGE"
  | "IMPROVEMENT"
  | "STABLE";

export type UrgencyShiftKind =
  | "ESCALATED_CRITICAL"
  | "ESCALATED"
  | "DEESCALATED"
  | "UNCHANGED";

export interface SerialClinicalAlert {
  code: string;
  severity: "critical" | "warning" | "positive";
  titleEn: string;
  titleAr: string;
  detailEn: string;
  detailAr: string;
}

export interface SerialFindingSummary {
  code: string;
  nameEn: string;
  nameAr: string;
  urgency: string;
}

export interface SerialIntervalDelta {
  key: "hr_bpm" | "pr_ms" | "qrs_ms" | "qtc_ms";
  labelEn: string;
  labelAr: string;
  unit: string;
  baseline: number | null;
  followup: number | null;
  delta: number | null;
  isSignificant: boolean;
  flagEn?: string;
  flagAr?: string;
}

export interface SerialLeadStDelta {
  lead: string;
  baselineMm: number;
  followupMm: number;
  deltaMm: number;
}

export interface SerialEcgDeltaReport {
  verdict: SerialDeltaVerdict;
  verdictTitleEn: string;
  verdictTitleAr: string;
  urgencyShift: UrgencyShiftKind;
  baselineUrgency: HybridDiagnosisResult["finalUrgency"];
  followupUrgency: HybridDiagnosisResult["finalUrgency"];
  newFindings: SerialFindingSummary[];
  resolvedFindings: SerialFindingSummary[];
  persistentFindings: SerialFindingSummary[];
  clinicalAlerts: SerialClinicalAlert[];
  intervalDeltas: SerialIntervalDelta[];
  stDeltaReliable: boolean;
  stDeltaNoteEn: string;
  stDeltaNoteAr: string;
  significantLeadStDeltas: SerialLeadStDelta[];
}

export interface SerialScanInput {
  result: HybridDiagnosisResult;
  measurements: EcgHistoryMeasurements;
}

const URGENCY_RANK: Record<string, number> = {
  CRITICAL: 3,
  URGENT: 2,
  ABNORMAL: 1,
  NORMAL: 0,
};

const ACUTE_ISCHEMIA_CODES = new Set([
  "STEMI",
  "POSTERIOR_STEMI",
  "ANTERIOR_SEPTAL_MI",
  "INFERIOR_POSTERIOR_MI",
  "LATERAL_MI",
  "WELLENS_SYNDROME",
  "DE_WINTER_T_WAVES",
  "HYPERACUTE_T_WAVES",
  "SGARBOSSA_POSITIVE",
  "NSTEMI_ISCHEMIA",
  "LMCA_OCCLUSION",
]);

const HYPERKALEMIA_CODES = new Set(["HYPERKALEMIA", "HYPERKALEMIA_SEVERE"]);

const NEW_BBB_CODES = new Set(["LBBB", "RBBB"]);
const HIGH_GRADE_BLOCK_CODES = new Set([
  "COMPLETE_HEART_BLOCK",
  "HIGH_GRADE_AV_BLOCK",
  "HIGH_GRADE_OR_2_TO_1_AV_BLOCK",
  "MOBITZ_II_AV_BLOCK",
]);
const MAJOR_ARRHYTHMIA_CODES = new Set([
  "VENTRICULAR_TACHYCARDIA",
  "VT_MONOMORPHIC",
  "ATRIAL_FIBRILLATION",
  "ATRIAL_FIBRILLATION_RVR",
  "ATRIAL_FLUTTER",
  "SVT_NARROW",
  "SVT_TACHYCARDIA",
]);

function activeFindingsOf(result: HybridDiagnosisResult): SerialFindingSummary[] {
  const list = (result.primaryFindings ?? []).filter(
    (f) => !("isDemoted" in f && f.isDemoted) && f.code !== "INSUFFICIENT_DATA",
  );
  return list.map((f) => ({
    code: f.code,
    nameEn: f.name_en || f.code,
    nameAr: f.name_ar || f.name_en || f.code,
    urgency: f.urgency,
  }));
}

function isReliableStProvenance(prov: string | null | undefined): boolean {
  if (!prov) return false;
  const p = prov.toLowerCase();
  return p !== "pixel_estimate" && p !== "unknown";
}

export function computeSerialEcgDelta(
  baseline: SerialScanInput,
  followup: SerialScanInput,
): SerialEcgDeltaReport {
  const baseFindings = activeFindingsOf(baseline.result);
  const fupFindings = activeFindingsOf(followup.result);

  const baseCodes = new Set(baseFindings.map((f) => f.code));
  const fupCodes = new Set(fupFindings.map((f) => f.code));

  const newFindings = fupFindings.filter((f) => !baseCodes.has(f.code) && f.code !== "NORMAL_SINUS_RHYTHM");
  const resolvedFindings = baseFindings.filter((f) => !fupCodes.has(f.code) && f.code !== "NORMAL_SINUS_RHYTHM");
  const persistentFindings = fupFindings.filter((f) => baseCodes.has(f.code));

  const baseRank = URGENCY_RANK[baseline.result.finalUrgency] ?? 0;
  const fupRank = URGENCY_RANK[followup.result.finalUrgency] ?? 0;
  let urgencyShift: UrgencyShiftKind = "UNCHANGED";
  if (fupRank > baseRank) {
    urgencyShift = followup.result.finalUrgency === "CRITICAL" ? "ESCALATED_CRITICAL" : "ESCALATED";
  } else if (fupRank < baseRank) {
    urgencyShift = "DEESCALATED";
  }

  const clinicalAlerts: SerialClinicalAlert[] = [];

  // 1. Ischemic evolution (new acute ischemia/STEMI vs resolution)
  const newIschemia = newFindings.filter((f) => ACUTE_ISCHEMIA_CODES.has(f.code));
  if (newIschemia.length > 0) {
    const namesEn = newIschemia.map((x) => x.nameEn).join(", ");
    const namesAr = newIschemia.map((x) => x.nameAr).join("، ");
    clinicalAlerts.push({
      code: "NEW_ACUTE_ISCHEMIA",
      severity: "critical",
      titleEn: "New Dynamic Ischemic Evolution",
      titleAr: "تطور إقفاري حاد جديد (Dynamic Ischemia)",
      detailEn: `Newly emerged on follow-up ECG: ${namesEn}. Immediate clinical correlation and ACS protocol evaluation required.`,
      detailAr: `ظهر حديثاً في الرسمة المتابعة: ${namesAr}. يتطلب تقييماً فورياً وبروتوكول متلازمة الشريان التاجي الحادة.`,
    });
  }

  const resolvedIschemia = resolvedFindings.filter((f) => ACUTE_ISCHEMIA_CODES.has(f.code));
  if (resolvedIschemia.length > 0 && newIschemia.length === 0) {
    const hadWellens = resolvedIschemia.some((x) => x.code === "WELLENS_SYNDROME");
    const namesEn = resolvedIschemia.map((x) => x.nameEn).join(", ");
    const namesAr = resolvedIschemia.map((x) => x.nameAr).join("، ");
    if (hadWellens) {
      clinicalAlerts.push({
        code: "WELLENS_PSEUDONORMALIZATION_TRAP",
        severity: "critical",
        titleEn: "⚠️ Beware Wellens Pseudonormalization (LAD Re-Occlusion Trap)",
        titleAr: "⚠️ احذر التطبيع الكاذب لـ Wellens (فخ إعادة انسداد LAD)",
        detailEn:
          "Previously inverted Wellens T-waves disappeared on follow-up. If chest pain recurred, T-wave 'normalization' signals acute LAD re-occlusion (pseudonormalization) — NOT improvement!",
        detailAr:
          "اختفت موجات T المقلوبة (Wellens) في المتابعة. إذا عاد ألم الصدر فهذا 'تطبيع كاذب' ينذر بإعادة انسداد حاد في الشريان الأمامي النازل (LAD) وليس تحسّناً!",
      });
    } else {
      clinicalAlerts.push({
        code: "ISCHEMIA_RESOLUTION",
        severity: "positive",
        titleEn: "Ischemic / ST-Segment Improvement",
        titleAr: "تحسن / تراجع علامات نقص التروية",
        detailEn: `Previously noted (${namesEn}) is no longer active on follow-up ECG.`,
        detailAr: `العلامة السابقة (${namesAr}) لم تعد فعالة في الرسمة المتابعة.`,
      });
    }
  }

  // 1b. Hyperkalemia progression vs treatment response (QRS widening/narrowing + new/resolved K+ pattern)
  const baseHasHyperK = baseFindings.some((f) => HYPERKALEMIA_CODES.has(f.code));
  const fupHasHyperK = fupFindings.some((f) => HYPERKALEMIA_CODES.has(f.code));
  const fupSevereHyperK = fupCodes.has("HYPERKALEMIA_SEVERE");
  const rawQrsDiff =
    baseline.measurements.qrs_ms != null && followup.measurements.qrs_ms != null
      ? Math.round(followup.measurements.qrs_ms - baseline.measurements.qrs_ms)
      : null;
  if ((!baseHasHyperK && fupHasHyperK) || (fupHasHyperK && rawQrsDiff !== null && rawQrsDiff >= 20) || (fupSevereHyperK && !baseCodes.has("HYPERKALEMIA_SEVERE"))) {
    clinicalAlerts.push({
      code: "HYPERKALEMIA_PROGRESSION",
      severity: "critical",
      titleEn: "Worsening / New Hyperkalemia ECG Toxicity",
      titleAr: "تفاقم أو ظهور تسمّم فرط البوتاسيوم (Hyperkalemia)",
      detailEn:
        rawQrsDiff !== null && rawQrsDiff >= 20
          ? `Hyperkalemia pattern with progressive QRS widening (+${rawQrsDiff} ms) — immediate IV Calcium Gluconate membrane stabilization & repeat K⁺/ABG.`
          : "New or escalating hyperkalemia ECG changes on follow-up — verify K⁺ immediately and prepare IV Calcium + potassium-shifting therapy.",
      detailAr:
        rawQrsDiff !== null && rawQrsDiff >= 20
          ? `علامات فرط البوتاسيوم مع اتساع متزايد في QRS (+${rawQrsDiff} مللي ثانية) — أعطِ Calcium Gluconate وريدياً فوراً لحماية القلب وأعد فحص K⁺.`
          : "ظهور أو تصاعد علامات فرط البوتاسيوم في المتابعة — افحص البوتاسيوم فوراً وجهّز الكالسيوم الوريدي وخفض البوتاسيوم.",
    });
  } else if (baseHasHyperK && (!fupHasHyperK || (rawQrsDiff !== null && rawQrsDiff <= -20))) {
    clinicalAlerts.push({
      code: "HYPERKALEMIA_RESPONSE",
      severity: "positive",
      titleEn: "Hyperkalemia ECG Response / Stabilization",
      titleAr: "استجابة وتراجع علامات فرط البوتاسيوم",
      detailEn:
        rawQrsDiff !== null && rawQrsDiff <= -20
          ? `QRS narrowed by ${Math.abs(rawQrsDiff)} ms after baseline hyperkalemia — reflects membrane stabilization; recheck K⁺ to prevent rebound.`
          : "Baseline hyperkalemia pattern improved on follow-up ECG — continue monitoring serum K⁺ for rebound.",
      detailAr:
        rawQrsDiff !== null && rawQrsDiff <= -20
          ? `ضاق مركّب QRS بمقدار ${Math.abs(rawQrsDiff)} مللي ثانية — يشير لاستجابة غشاء القلب للعلاج؛ تابع البوتاسيوم لمنع الارتداد.`
          : "تحسّنت علامات فرط البوتاسيوم مقارنة بالتخطيط السابق — استمر في متابعة البوتاسيوم بالدم.",
    });
  }

  // 2. New Bundle Branch Block (especially new LBBB)
  const newBbb = newFindings.filter((f) => NEW_BBB_CODES.has(f.code));
  for (const bbb of newBbb) {
    clinicalAlerts.push({
      code: `NEW_${bbb.code}`,
      severity: bbb.code === "LBBB" ? "critical" : "warning",
      titleEn: `New-Onset ${bbb.code}`,
      titleAr: `ظهور ${bbb.code} جديد لم يكن موجوداً`,
      detailEn:
        bbb.code === "LBBB"
          ? "New LBBB compared to baseline ECG — evaluate immediately for acute coronary occlusion / Sgarbossa criteria if symptomatic."
          : "New RBBB compared to baseline ECG — evaluate for acute ischemia or acute right-ventricular strain (PE).",
      detailAr:
        bbb.code === "LBBB"
          ? "ظهور LBBB جديد مقارنة بالرسمة الأساسية — قيّم فوراً لاحتمال انسداد تاجي حاد ومعايير Sgarbossa مع الأعراض."
          : "ظهور RBBB جديد مقارنة بالرسمة الأساسية — قيّم لاحتمال إقفار حاد أو إجهاد البطين الأيمن (PE).",
    });
  }

  // 3. New High-Grade AV Block
  const newBlock = newFindings.filter((f) => HIGH_GRADE_BLOCK_CODES.has(f.code));
  if (newBlock.length > 0) {
    clinicalAlerts.push({
      code: "NEW_HIGH_GRADE_AV_BLOCK",
      severity: "critical",
      titleEn: "Progression to High-Grade / Complete AV Block",
      titleAr: "تطور إلى إحصار أذيني بطيني عالي الدرجة / كامل",
      detailEn: `New conduction block detected: ${newBlock.map((x) => x.nameEn).join(", ")}.`,
      detailAr: `تم رصد إحصار توصيل جديد: ${newBlock.map((x) => x.nameAr).join("، ")}.`,
    });
  }

  // 4. New Major Arrhythmia
  const newArr = newFindings.filter((f) => MAJOR_ARRHYTHMIA_CODES.has(f.code));
  if (newArr.length > 0) {
    const isVt = newArr.some((x) => x.code === "VENTRICULAR_TACHYCARDIA" || x.code === "VT_MONOMORPHIC");
    clinicalAlerts.push({
      code: "NEW_ARRHYTHMIA",
      severity: isVt ? "critical" : "warning",
      titleEn: `New-Onset Arrhythmia (${newArr.map((x) => x.nameEn).join(", ")})`,
      titleAr: `ظهور اضطراب نظم جديد (${newArr.map((x) => x.nameAr).join("، ")})`,
      detailEn: "Rhythm has changed from baseline ECG — assess hemodynamic stability and reversible triggers.",
      detailAr: "تغيّر نظم القلب مقارنة بالرسمة الأساسية — قيّم استقرار الدورة الدموية والأسباب القابلة للعلاج.",
    });
  }

  // 5. Interval Deltas
  const bM = baseline.measurements;
  const fM = followup.measurements;
  const makeDelta = (
    key: SerialIntervalDelta["key"],
    labelEn: string,
    labelAr: string,
    unit: string,
    bVal: number | null,
    fVal: number | null,
    check: (d: number, f: number) => { sig: boolean; flagEn?: string; flagAr?: string },
  ): SerialIntervalDelta => {
    const hasBoth = typeof bVal === "number" && Number.isFinite(bVal) && typeof fVal === "number" && Number.isFinite(fVal);
    const delta = hasBoth ? Math.round((fVal - bVal) * 10) / 10 : null;
    const res = delta !== null && fVal !== null ? check(delta, fVal) : { sig: false };
    return {
      key,
      labelEn,
      labelAr,
      unit,
      baseline: bVal ?? null,
      followup: fVal ?? null,
      delta,
      isSignificant: res.sig,
      flagEn: res.flagEn,
      flagAr: res.flagAr,
    };
  };

  const hrDelta = makeDelta("hr_bpm", "Heart Rate", "نبض القلب", "bpm", bM.hr_bpm, fM.hr_bpm, (d) =>
    Math.abs(d) >= 25
      ? {
          sig: true,
          flagEn: `Marked HR shift (${d > 0 ? "+" : ""}${d} bpm)`,
          flagAr: `تغيّر حاد في النبض (${d > 0 ? "+" : ""}${d} نبضة/د)`,
        }
      : { sig: false },
  );
  const prDelta = makeDelta("pr_ms", "PR Interval", "فترة PR", "ms", bM.pr_ms, fM.pr_ms, (d) =>
    d >= 30
      ? {
          sig: true,
          flagEn: `PR prolongation (+${d} ms)`,
          flagAr: `إطالة فترة PR (+${d} مللي ثانية)`,
        }
      : { sig: false },
  );
  const qrsDelta = makeDelta("qrs_ms", "QRS Duration", "عرض QRS", "ms", bM.qrs_ms, fM.qrs_ms, (d) =>
    d >= 20
      ? {
          sig: true,
          flagEn: `QRS widening (+${d} ms)`,
          flagAr: `اتساع QRS (+${d} مللي ثانية)`,
        }
      : { sig: false },
  );
  const qtcDelta = makeDelta("qtc_ms", "QTc Interval", "فترة QTc", "ms", bM.qtc_ms, fM.qtc_ms, (d, f) =>
    d >= 30 || (f >= 500 && (bM.qtc_ms ?? 0) < 500)
      ? {
          sig: true,
          flagEn: f >= 500 ? `Critical QTc ≥ 500 ms (+${d} ms)` : `QTc prolongation (+${d} ms)`,
          flagAr: f >= 500 ? `إطالة خطيرة لـ QTc ≥ 500 ms (+${d} ms)` : `إطالة QTc (+${d} ms)`,
        }
      : { sig: false },
  );

  const intervalDeltas = [hrDelta, prDelta, qrsDelta, qtcDelta];

  if (qtcDelta.isSignificant) {
    const crossed500 = (fM.qtc_ms ?? 0) >= 500;
    clinicalAlerts.push({
      code: "QTC_PROLONGATION_SHIFT",
      severity: crossed500 ? "critical" : "warning",
      titleEn: crossed500 ? "Critical QTc Crossing ≥ 500 ms" : "Significant QTc Prolongation",
      titleAr: crossed500 ? "تجاوز QTc الحرج (≥ 500 مللي ثانية)" : "إطالة ملحوظة في QTc",
      detailEn: `QTc rose from ${bM.qtc_ms} ms to ${fM.qtc_ms} ms (Δ ${qtcDelta.delta! > 0 ? "+" : ""}${qtcDelta.delta} ms) — review QT-prolonging drugs and electrolytes (K⁺/Mg²⁺).`,
      detailAr: `ارتفع QTc من ${bM.qtc_ms} إلى ${fM.qtc_ms} مللي ثانية (Δ +${qtcDelta.delta} ms) — راجع الأدوية المطيلة للـ QT والشوارد (K⁺/Mg²⁺).`,
    });
  }

  if (qrsDelta.isSignificant) {
    clinicalAlerts.push({
      code: "QRS_WIDENING_SHIFT",
      severity: "warning",
      titleEn: "Progressive QRS Widening",
      titleAr: "اتساع تدريجي في مركّب QRS",
      detailEn: `QRS widened from ${bM.qrs_ms} ms to ${fM.qrs_ms} ms (+${qrsDelta.delta} ms) — evaluate for conduction disease, hyperkalemia, or Na⁺-channel blockade.`,
      detailAr: `اتسع QRS من ${bM.qrs_ms} إلى ${fM.qrs_ms} مللي ثانية (+${qrsDelta.delta} ms) — قيّم التوصيل أو فرط البوتاسيوم أو سمية الأدوية.`,
    });
  }

  // 6. Provenance-safe per-lead ΔST comparison
  const stDeltaReliable =
    isReliableStProvenance(bM.st_provenance) &&
    isReliableStProvenance(fM.st_provenance) &&
    Boolean(bM.per_lead_st_mm && Object.keys(bM.per_lead_st_mm).length > 0) &&
    Boolean(fM.per_lead_st_mm && Object.keys(fM.per_lead_st_mm).length > 0);

  const significantLeadStDeltas: SerialLeadStDelta[] = [];
  if (stDeltaReliable && bM.per_lead_st_mm && fM.per_lead_st_mm) {
    for (const lead of Object.keys(fM.per_lead_st_mm)) {
      const bVal = bM.per_lead_st_mm[lead];
      const fVal = fM.per_lead_st_mm[lead];
      if (typeof bVal === "number" && typeof fVal === "number") {
        const d = Math.round((fVal - bVal) * 100) / 100;
        if (Math.abs(d) >= 0.5) {
          significantLeadStDeltas.push({
            lead,
            baselineMm: Math.round(bVal * 100) / 100,
            followupMm: Math.round(fVal * 100) / 100,
            deltaMm: d,
          });
        }
      }
    }
    significantLeadStDeltas.sort((a, b) => Math.abs(b.deltaMm) - Math.abs(a.deltaMm));
    if (significantLeadStDeltas.length >= 2) {
      const rising = significantLeadStDeltas.filter((x) => x.deltaMm >= 0.5);
      if (rising.length >= 2) {
        clinicalAlerts.push({
          code: "DYNAMIC_ST_ELEVATION_DELTA",
          severity: "critical",
          titleEn: `Dynamic ST Elevation Shift in ${rising.length} Leads`,
          titleAr: `ارتفاع ديناميكي في ST عبر ${rising.length} أقطاب`,
          detailEn: `Leads with ΔST ≥ +0.5 mm: ${rising.map((r) => `${r.lead} (+${r.deltaMm} mm)`).join(", ")}.`,
          detailAr: `الأقطاب ذات ارتفاع ΔST ≥ +0.5 mm: ${rising.map((r) => `${r.lead} (+${r.deltaMm} mm)`).join("، ")}.`,
        });
      }
    }
  }

  const stDeltaNoteEn = stDeltaReliable
    ? significantLeadStDeltas.length > 0
      ? `Calibrated per-lead ST delta computed (${significantLeadStDeltas.length} lead(s) shifted ≥ 0.5 mm).`
      : "Calibrated per-lead ST delta computed — no lead shifted ≥ 0.5 mm."
    : "Visual comparison only for ST amplitude — one or both ECGs lack calibrated per-lead ST provenance.";

  const stDeltaNoteAr = stDeltaReliable
    ? significantLeadStDeltas.length > 0
      ? `تم حساب فرق ΔST المعاير لكل قطب (${significantLeadStDeltas.length} أقطاب تغيرت ≥ 0.5 مم).`
      : "تم حساب فرق ΔST المعاير — لا يوجد قطب تغير بمقدار ≥ 0.5 مم."
    : "مقارنة بصرية فقط لارتفاع ST — إحدى الصورتين أو كلتاهما لا تملك معايرة رقمية موثوقة لـ ST.";

  // 7. Overall Verdict
  const hasCriticalAlert = clinicalAlerts.some((a) => a.severity === "critical");
  const hasWarningAlert = clinicalAlerts.some((a) => a.severity === "warning");
  const hasPositiveAlert = clinicalAlerts.some((a) => a.severity === "positive");

  let verdict: SerialDeltaVerdict = "STABLE";
  let verdictTitleEn = "No Major Dynamic Evolution Detected";
  let verdictTitleAr = "لا يوجد تطور ديناميكي كبير بين الرسمتين";

  if (hasCriticalAlert || urgencyShift === "ESCALATED_CRITICAL") {
    verdict = "CRITICAL_EVOLUTION";
    verdictTitleEn = "Critical Dynamic Evolution Detected";
    verdictTitleAr = "تطور ديناميكي حرج جديد مقارنة بالرسمة الأساسية";
  } else if (hasWarningAlert || urgencyShift === "ESCALATED" || newFindings.length > 0) {
    verdict = "SIGNIFICANT_CHANGE";
    verdictTitleEn = "Significant Serial ECG Change";
    verdictTitleAr = "تغيّر سريري ملحوظ بين الرسمتين";
  } else if (hasPositiveAlert || urgencyShift === "DEESCALATED" || resolvedFindings.length > 0) {
    verdict = "IMPROVEMENT";
    verdictTitleEn = "Interval Improvement / Resolution";
    verdictTitleAr = "تحسن أو تراجع في العلامات السابقة";
  }

  return {
    verdict,
    verdictTitleEn,
    verdictTitleAr,
    urgencyShift,
    baselineUrgency: baseline.result.finalUrgency,
    followupUrgency: followup.result.finalUrgency,
    newFindings,
    resolvedFindings,
    persistentFindings,
    clinicalAlerts,
    intervalDeltas,
    stDeltaReliable,
    stDeltaNoteEn,
    stDeltaNoteAr,
    significantLeadStDeltas,
  };
}
