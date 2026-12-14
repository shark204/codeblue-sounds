"use client";
import React, { useState } from "react";
import { AlertTriangle, BookOpen, ChevronDown, ChevronUp, GraduationCap, Activity, RotateCcw, Volume2 } from "lucide-react";
import { ExtractedMeasurementsInput, getEducationalPearlsForFindings } from "@/lib/ecgEducationalPearls";
import { getHeartRhythmForEcgCode } from "@/lib/ecgSoundMap";
import type { RhythmId } from "@/features/viewer/rhythms";

export interface SingleLeadPrediction {
  label: string;
  code: string | null;
  prob: number | null;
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
  onListenRhythm?: (rhythmId: RhythmId) => void;
}

// 12-lead-only territorial / axis / hypertrophy codes cannot be established from a single rhythm strip
const TWELVE_LEAD_ONLY_CODES = new Set([
  "STEMI",
  "ANTERIOR_STEMI",
  "INFERIOR_STEMI",
  "LATERAL_STEMI",
  "POSTERIOR_STEMI",
  "ACUTE_STEMI",
  "ACUTE_STEMI_POSTERIOR",
  "NSTEMI",
  "LMCA_OCCLUSION",
  "WELLENS_SYNDROME",
  "LVH",
  "LVH_STRAIN",
  "RVH",
  "LAFB",
  "LPFB",
  "BIFASCICULAR_BLOCK",
  "LEFT_AXIS_DEVIATION",
  "RIGHT_AXIS_DEVIATION",
  "EXTREME_AXIS_DEVIATION",
  "OLD_MI",
  "OLD_MI_WIDE",
  "EARLY_REPOLARIZATION",
  "ACUTE_PERICARDITIS",
  "BRUGADA_TYPE_1",
  "BRUGADA_TYPE_2",
]);

function isRhythmCompatible(pred: SingleLeadPrediction): boolean {
  const code = (pred.code || "").toUpperCase();
  if (!code) return true;
  if (TWELVE_LEAD_ONLY_CODES.has(code)) return false;
  if (code.includes("STEMI") || code.includes("AXIS") || code.includes("LAFB") || code.includes("LPFB")) return false;
  return true;
}

export function EcgSingleLeadCard({
  predictions,
  measurements,
  focusRegion,
  isAr,
  isLight,
  cardCls,
  onNewCase,
  onListenRhythm,
}: EcgSingleLeadCardProps) {
  const [openPearls, setOpenPearls] = useState<Record<string, boolean>>({});

  // Sort and filter single-lead compatible rhythm predictions (top 1 primary + max 2 secondary)
  const rhythmPreds = [...(predictions || [])]
    .filter((p) => (p.prob === null || (typeof p.prob === "number" && p.prob >= 0.25)) && isRhythmCompatible(p))
    .sort((a, b) => (b.prob ?? 0.75) - (a.prob ?? 0.75));

  const primaryPred = rhythmPreds[0] ?? null;
  const secondaryPreds = rhythmPreds.slice(1, 3);
  const primarySound = primaryPred?.code ? getHeartRhythmForEcgCode(primaryPred.code) : null;

  const pearls = getEducationalPearlsForFindings(
    rhythmPreds.slice(0, 2).map((p) => ({ code: p.code || p.label, label: p.label })),
  ).slice(0, 2);

  const hasAnyInterval = Boolean(
    measurements &&
      (measurements.hr_bpm != null ||
        measurements.pr_ms != null ||
        measurements.qrs_ms != null ||
        measurements.qt_ms != null),
  );

  const observations: { en: string; ar: string }[] = [];
  if (measurements?.hr_bpm != null) {
    const hr = Math.round(measurements.hr_bpm);
    const rateDescEn = hr > 100 ? "fast ventricular rate" : hr < 60 ? "slow ventricular rate" : "rate within 60–100 bpm";
    const rateDescAr = hr > 100 ? "معدل بطيني سريع" : hr < 60 ? "معدل بطيني بطيء" : "معدل ضمن 60–100 نبضة/دقيقة";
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
  if (focusRegion) {
    observations.push({
      en: `Focused strip segment: ${focusRegion}`,
      ar: `الجزء المُركّز عليه في الشريط: ${focusRegion}`,
    });
  }

  return (
    <div className="space-y-3">
      {/* 1. Primary Single-Lead Rhythm Classification Card */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 ${
          isLight
            ? "border-cyan-200 bg-white/95 text-slate-900 shadow-sm"
            : "border-cyan-400/30 bg-slate-900/80 text-slate-50"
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
            {isAr ? "تحليل شريط ليد واحد (إيقاع)" : "Single-Lead Rhythm Strip Analysis"}
          </span>

          <div className="flex items-center gap-1.5">
            {primarySound && onListenRhythm && (
              <button
                type="button"
                onClick={() => onListenRhythm(primarySound.rhythmId)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-emerald-400/60 bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-100 text-[11px] font-extrabold cursor-pointer transition"
                title={isAr ? `استمع لصوت ${primarySound.labelAr}` : `Listen to ${primarySound.labelEn}`}
              >
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
                <span>{isAr ? "اسمع الصوت" : "Listen Sound"}</span>
              </button>
            )}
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
        </div>

        {primaryPred ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg sm:text-xl font-black tracking-tight">
                {primaryPred.label}
              </h2>
              <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded-md bg-cyan-500/20 text-cyan-300 border border-cyan-400/35">
                {primaryPred.prob != null ? `${Math.round(primaryPred.prob * 100)}%` : (isAr ? "تحليل 1D" : "1D Rhythm")}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all"
                style={{ width: `${Math.min(100, Math.max(8, Math.round((primaryPred.prob ?? 0.75) * 100)))}%` }}
              />
            </div>

            {secondaryPreds.length > 0 && (
              <div className="pt-2 space-y-1.5">
                <div className="text-[10.5px] font-bold uppercase tracking-wider opacity-70">
                  {isAr ? "احتمالات إيقاع أخرى في الشريط" : "Other Rhythm Possibilities"}
                </div>
                {secondaryPreds.map((sp, i) => {
                  const spSound = sp.code ? getHeartRhythmForEcgCode(sp.code) : null;
                  return (
                    <div
                      key={`${sp.code || sp.label}-${i}`}
                      className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 ${
                        isLight ? "bg-slate-50 border-slate-200" : "bg-black/25 border-white/10"
                      }`}
                    >
                      <span className="text-xs font-bold truncate">{sp.label}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[11px] font-bold text-cyan-300">
                          {sp.prob != null ? `${Math.round(sp.prob * 100)}%` : "1D"}
                        </span>
                        {spSound && onListenRhythm && (
                          <button
                            type="button"
                            onClick={() => onListenRhythm(spSound.rhythmId)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-400/50 bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-100 text-[10px] font-bold cursor-pointer transition"
                          >
                            <Volume2 className="w-3 h-3 shrink-0" />
                            <span>{isAr ? "الصوت" : "Sound"}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-1.5">
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
              {isAr ? "لم يتم التقاط إيقاع محدد بثقة كافية" : "No Definite Rhythm Classified"}
            </h2>
            <p className="text-xs opacity-80 leading-relaxed">
              {isAr
                ? "راجع انتظام المسافة R–R وشكل موجة P وعرض QRS مباشرة على التخطيط أو قصّ الشريط بشكل أوضح."
                : "Review R–R regularity, P-wave morphology, and QRS width directly on the strip, or crop more tightly around the waveform."}
            </p>
          </div>
        )}

        {observations.length > 0 && (
          <ul className="space-y-1 text-xs leading-relaxed list-disc ps-4 opacity-90">
            {observations.map((obs, idx) => (
              <li key={idx}>{isAr ? obs.ar : obs.en}</li>
            ))}
          </ul>
        )}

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
              ? "تنبيه: الليد الواحد يفحص الإيقاع فقط ولا يستبعد الجلطات (STEMI) أو تغيرات المحور — للتشخيص السريري الكامل ارفع تخطيط 12-Lead."
              : "Note: A single-lead strip assesses rhythm only and cannot rule out STEMI, ischemia, or axis shifts — confirm with a full 12-lead ECG."}
          </span>
        </div>
      </div>

      {/* 2. Estimated Strip Measurements */}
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

      {/* 3. Matching Educational Pearls (max 2) */}
      {pearls.length > 0 && (
        <div className="space-y-2">
          {pearls.map((pearl) => {
            const isOpen = Boolean(openPearls[pearl.code]);
            return (
              <div
                key={pearl.code}
                className={`rounded-xl border overflow-hidden ${
                  isLight
                    ? "bg-indigo-50/80 border-indigo-200 text-slate-800"
                    : "bg-indigo-950/30 border-indigo-400/25 text-slate-100"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setOpenPearls((prev) => ({ ...prev, [pearl.code]: !prev[pearl.code] }))}
                  className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-start cursor-pointer hover:bg-white/5 transition"
                >
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-indigo-400">
                    <GraduationCap className="w-4 h-4 shrink-0" />
                    <span>{isAr ? pearl.title_ar : pearl.title_en}</span>
                  </span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-indigo-300 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-indigo-300 shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <div className="px-3 pb-3 pt-1 border-t border-white/10 text-[11.5px] leading-relaxed">
                    {isAr ? pearl.simple_ar : pearl.simple_en}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Systematic Single-Lead Review Checklist */}
      <div className={`rounded-2xl border p-4 space-y-2 ${cardCls}`}>
        <div className="flex items-center gap-2 text-xs font-extrabold">
          <BookOpen className="w-4 h-4 text-cyan-400" />
          <span>{isAr ? "قائمة الفحص السريع لشريط الإيقاع" : "Quick Rhythm Strip Checklist"}</span>
        </div>
        <ul className="space-y-1 text-xs leading-relaxed opacity-85 list-disc ps-4">
          <li>{isAr ? "انتظام R–R: منتظم أم غير منتظم بانتظام أم عشوائي تماماً؟" : "R–R regularity: regular, regularly irregular, or irregularly irregular?"}</li>
          <li>{isAr ? "موجات P: هل توجد موجة P واضحة قبل كل QRS بعلاقة ثابتة؟" : "P waves: upright, uniform P wave before every QRS with a consistent PR?"}</li>
          <li>{isAr ? "عرض QRS: ضيق (< 120 ms) أم عريض (≥ 120 ms)؟" : "QRS width: narrow (< 120 ms) or wide (≥ 120 ms)?"}</li>
        </ul>
      </div>
    </div>
  );
}
