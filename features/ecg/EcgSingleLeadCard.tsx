"use client";
import React from "react";
import { AlertTriangle, BookOpen, GraduationCap, Activity, RotateCcw } from "lucide-react";
import { ExtractedMeasurementsInput } from "@/lib/ecgEducationalPearls";

export interface SingleLeadPrediction {
  label: string;
  code: string | null;
  prob: number;
  uncertainty?: number;
}

interface EcgSingleLeadCardProps {
  predictions: SingleLeadPrediction[];
  measurements?: ExtractedMeasurementsInput | null;
  focusRegion?: string | null;
  isAr: boolean;
  isLight: boolean;
  cardCls: string;
  onNewCase: () => void;
}

export function EcgSingleLeadCard({
  measurements,
  focusRegion,
  isAr,
  isLight,
  cardCls,
  onNewCase,
}: EcgSingleLeadCardProps) {
  const hasAnyInterval = Boolean(
    measurements &&
      (measurements.hr_bpm != null ||
        measurements.pr_ms != null ||
        measurements.qrs_ms != null ||
        measurements.qt_ms != null)
  );

  // FIX 3: Single-lead strips show neutral rhythm & morphology observations ONLY — no named diagnosis, no urgency badge
  const observations: { en: string; ar: string }[] = [];
  if (measurements?.hr_bpm != null) {
    const hr = Math.round(measurements.hr_bpm);
    const rateDescEn = hr > 100 ? "fast ventricular rate" : hr < 60 ? "slow ventricular rate" : "rate within 60–100 bpm range";
    const rateDescAr = hr > 100 ? "معدل بطيني سريع" : hr < 60 ? "معدل بطيني بطيء" : "معدل ضمن النطاق 60–100 نبضة/دقيقة";
    observations.push({
      en: `Estimated ventricular rate: ~${hr} bpm (${rateDescEn}).`,
      ar: `المعدل البطيني التقديري: ~${hr} نبضة/دقيقة (${rateDescAr}).`,
    });
  }
  if (measurements?.qrs_ms != null) {
    const qrs = Math.round(measurements.qrs_ms);
    observations.push({
      en: qrs >= 120 ? `QRS duration appears wide (~${qrs} ms) on this strip.` : `QRS duration appears narrow (~${qrs} ms) on this strip.`,
      ar: qrs >= 120 ? `عرض مركب QRS يبدو عريضاً (~${qrs} مللي ثانية) في هذا الشريط.` : `عرض مركب QRS يبدو ضيقاً (~${qrs} مللي ثانية) في هذا الشريط.`,
    });
  }
  if (focusRegion && !/AFib|Atrial|Flutter|STEMI|VT|SVT|Block|LBBB|RBBB/i.test(focusRegion)) {
    observations.push({ en: focusRegion, ar: focusRegion });
  }
  if (observations.length === 0) {
    observations.push({
      en: "Single-lead rhythm strip detected. Review R–R regularity, P-wave morphology, and QRS width directly on the waveform.",
      ar: "تم التعرف على شريط إيقاع بليد واحد. راجع انتظام المسافة R–R وشكل موجة P وعرض QRS مباشرة على التخطيط.",
    });
  }

  return (
    <div className="space-y-3">
      {/* 1. Single-Lead Educational Observation Card (No Named Diagnosis, No Urgency Badge) */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 ${
          isLight
            ? "border-cyan-200 bg-white/90 text-slate-900 shadow-sm"
            : "border-cyan-400/25 bg-slate-900/75 text-slate-50"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
              isLight
                ? "bg-cyan-50 text-cyan-800 border-cyan-200"
                : "bg-cyan-500/15 text-cyan-200 border-cyan-400/30"
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            {isAr ? "لوحة دراسة ليد واحد — ملاحظات فقط" : "Single-Lead Study Panel — Observations Only"}
          </span>
          <button
            type="button"
            onClick={onNewCase}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-bold cursor-pointer transition ${
              isLight
                ? "bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100"
                : "bg-white/5 border-white/15 text-slate-200 hover:bg-white/10"
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isAr ? "حالة جديدة" : "New Case"}</span>
          </button>
        </div>

        <div className="space-y-2">
          <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
            {isAr ? "ملاحظات الإيقاع والمورفولوجيا (بدون تشخيص سريري)" : "Rhythm & Morphology Observations (No Clinical Diagnosis)"}
          </h2>
          <ul className="space-y-1.5 text-xs sm:text-[13px] leading-relaxed list-disc ps-4 opacity-90">
            {observations.map((obs, idx) => (
              <li key={idx}>{isAr ? obs.ar : obs.en}</li>
            ))}
          </ul>
        </div>

        <div
          className={`rounded-xl border px-3 py-2 text-[11px] leading-relaxed flex items-center gap-2 ${
            isLight
              ? "border-amber-200 bg-amber-50/80 text-amber-900"
              : "border-amber-400/25 bg-amber-500/10 text-amber-100/90"
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
          <span>
            {isAr
              ? "الشريط أحادي الليد لا يكفي لإصدار تشخيص أو تقييم قطعة ST أو المحور — ارفع تخطيط 12-Lead كامل للتقييم السريري."
              : "A single-lead strip cannot establish a clinical diagnosis, ST territory, or axis — upload a full 12-lead ECG for clinical interpretation."}
          </span>
        </div>
      </div>

      {/* 2. Estimated Strip Measurements (only when printed/available) */}
      {hasAnyInterval && (
        <div className={`rounded-2xl border p-3.5 ${cardCls}`}>
          <div className="flex items-center gap-1.5 text-xs font-bold mb-2 opacity-80">
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            <span>{isAr ? "قياسات تقديرية من الشريط" : "Estimated Strip Measurements"}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono">
            {[
              { label: "HR", val: measurements?.hr_bpm != null ? `~${Math.round(measurements.hr_bpm)} bpm` : "—" },
              { label: "PR", val: measurements?.pr_ms != null ? `~${Math.round(measurements.pr_ms)} ms` : "—" },
              { label: "QRS", val: measurements?.qrs_ms != null ? `~${Math.round(measurements.qrs_ms)} ms` : "—" },
              { label: "QT", val: measurements?.qt_ms != null ? `~${Math.round(measurements.qt_ms)} ms` : "—" },
            ].map((item) => (
              <div
                key={item.label}
                className={`rounded-xl border py-2 px-2 ${
                  isLight ? "bg-slate-50 border-slate-200" : "bg-black/25 border-white/10"
                }`}
              >
                <div className="text-[10px] opacity-60">{item.label}</div>
                <div className="text-xs font-extrabold text-cyan-400">{item.val}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Systematic Single-Lead Review Checklist */}
      <div className={`rounded-2xl border p-4 space-y-2 ${cardCls}`}>
        <div className="flex items-center gap-2 text-xs font-extrabold">
          <BookOpen className="w-4 h-4 text-cyan-400" />
          <span>{isAr ? "قائمة الفحص التعليمي لشريط الإيقاع" : "Systematic Rhythm Strip Checklist"}</span>
        </div>
        <ul className="space-y-1 text-xs leading-relaxed opacity-85 list-disc ps-4">
          <li>{isAr ? "انتظام المسافة R–R: هل المسافات متساوية أم غير منتظمة بانتظام أم غير منتظمة تماماً؟" : "R–R regularity: regular, regularly irregular, or irregularly irregular?"}</li>
          <li>{isAr ? "موجات P: هل توجد موجة P واضحة قبل كل مركب QRS وبعلاقة ثابتة؟" : "P waves: upright, uniform P wave preceding every QRS with a consistent PR interval?"}</li>
          <li>{isAr ? "عرض QRS: ضيق (< 120 ms) أم عريض (≥ 120 ms)؟" : "QRS width: narrow (< 120 ms) or wide (≥ 120 ms)?"}</li>
          <li>{isAr ? "تأكد دائماً بتخطيط 12-Lead كامل قبل أي قرار علاجي." : "Always confirm with a standard 12-lead ECG before making any clinical decision."}</li>
        </ul>
      </div>
    </div>
  );
}
