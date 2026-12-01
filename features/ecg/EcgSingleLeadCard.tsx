"use client";
import React from "react";
import { AlertTriangle, BookOpen, GraduationCap, Activity, RotateCcw } from "lucide-react";
import {
  getEducationalPearlsForFindings,
  explainExtractedIntervals,
  buildClinicalSynthesis,
  ExtractedMeasurementsInput,
} from "@/lib/ecgEducationalPearls";

export interface SingleLeadPrediction {
  label: string;
  code: string | null;
  prob: number;
  uncertainty?: number;
}

interface EcgSingleLeadCardProps {
  predictions: SingleLeadPrediction[];
  measurements?: ExtractedMeasurementsInput | null;
  isAr: boolean;
  isLight: boolean;
  cardCls: string;
  onNewCase: () => void;
}

export function EcgSingleLeadCard({
  predictions,
  measurements,
  isAr,
  isLight,
  cardCls,
  onNewCase,
}: EcgSingleLeadCardProps) {
  const top = predictions[0] ?? null;
  const others = predictions.slice(1, 3);
  const pearls = getEducationalPearlsForFindings(
    predictions.map((p) => ({ code: p.code, label: p.label }))
  );
  const intervalNotes = explainExtractedIntervals(measurements);
  const synthesis = buildClinicalSynthesis(pearls, intervalNotes, true, isAr);

  const hasAnyInterval = Boolean(
    measurements &&
      (measurements.hr_bpm != null ||
        measurements.pr_ms != null ||
        measurements.qrs_ms != null ||
        measurements.qt_ms != null)
  );

  return (
    <div className="space-y-3">
      {/* Strictly Educational Warning Banner */}
      <div
        className={`rounded-2xl border p-4 space-y-3 ${
          isLight
            ? "border-rose-300 bg-rose-50/90 text-slate-900"
            : "border-rose-400/35 bg-[#2a0c18]/80 text-rose-50"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-rose-500/20 text-rose-200 border border-rose-400/35">
              <GraduationCap className="w-3.5 h-3.5" />
              {isAr ? "وضع تعليمي — ليد واحد فقط" : "Educational Mode — Single Lead"}
            </span>
          </div>
          <button
            type="button"
            onClick={onNewCase}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-bold cursor-pointer ${
              isLight
                ? "bg-white border-slate-300 text-slate-800 hover:bg-slate-50"
                : "bg-white/10 border-white/20 text-slate-100 hover:bg-white/15"
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isAr ? "حالة جديدة" : "New Case"}</span>
          </button>
        </div>

        <div
          className={`rounded-xl border px-3 py-2 text-xs leading-relaxed flex items-start gap-2 ${
            isLight
              ? "border-amber-300 bg-amber-50 text-amber-950"
              : "border-amber-400/30 bg-amber-500/10 text-amber-100"
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <span>
            {isAr
              ? "تحليل تعليمي للإيقاع فقط (غير تشخيصي): تم تعطيل بطاقات التشخيص السريري ومحرك الـ 12-Lead تلقائياً لأن الصورة تحتوي ليداً واحداً. لتقييم الجلطات (STEMI) أو المحور الكهربائي يلزم تخطيط 12-Lead كامل."
              : "Educational rhythm study only (not diagnostic): Clinical cards and the 12-lead diagnostic engine are bypassed because a single-lead strip was uploaded. A full 12-lead ECG is required for clinical diagnosis or STEMI localization."}
          </span>
        </div>

        {/* Primary Pattern from Single-Lead Deep Model */}
        {top ? (
          <div className="space-y-1.5 pt-1">
            <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">
              {isAr ? "النمط الإيقاعي الأقرب (موديل الليد الواحد)" : "Closest Rhythm Pattern (Single-Lead Model)"}
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">{top.label}</h2>
              <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/30">
                {Math.round(top.prob * 100)}% {isAr ? "تطابق" : "match"}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-teal-300"
                style={{ width: `${Math.min(100, Math.max(8, Math.round(top.prob * 100)))}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="text-sm font-bold opacity-85">
            {isAr
              ? "لم يتم استخراج نمط واضح من هذا الشريط — جرّب قصّ منطقة الموجة بوضوح."
              : "No clear pattern extracted from this strip — try cropping cleanly around the waveform."}
          </div>
        )}

        {/* Secondary Differential Patterns */}
        {others.length > 0 && (
          <div className="pt-2 space-y-1.5 border-t border-white/10">
            <div className="text-[11px] font-bold opacity-75">
              {isAr ? "أنماط مرافقة أو احتمالات أخرى للمراجعة" : "Accompanying / Secondary Patterns"}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {others.map((o, idx) => (
                <div
                  key={`${o.code ?? o.label}-${idx}`}
                  className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                    isLight
                      ? "bg-white/80 border-slate-200 text-slate-800"
                      : "bg-black/25 border-white/10 text-slate-100"
                  }`}
                >
                  <span className="font-bold truncate">{o.label}</span>
                  <span className="font-mono text-[11px] opacity-80 shrink-0">
                    {Math.round(o.prob * 100)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Optional Compact Intervals Row (only if measured) */}
      {hasAnyInterval && (
        <div className={`rounded-2xl border p-3 ${cardCls}`}>
          <div className="flex items-center gap-1.5 text-[11px] font-bold mb-2 opacity-80">
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            <span>{isAr ? "قياسات تقديرية من الشريط" : "Estimated Strip Measurements"}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono">
            {[
              { label: "HR", val: measurements?.hr_bpm != null ? `~${Math.round(measurements.hr_bpm)} bpm` : "—" },
              { label: "PR", val: measurements?.pr_ms != null ? `${Math.round(measurements.pr_ms)} ms` : "—" },
              { label: "QRS", val: measurements?.qrs_ms != null ? `${Math.round(measurements.qrs_ms)} ms` : "—" },
              { label: "QT", val: measurements?.qt_ms != null ? `${Math.round(measurements.qt_ms)} ms` : "—" },
            ].map((item) => (
              <div
                key={item.label}
                className={`rounded-xl border py-1.5 px-2 ${
                  isLight ? "bg-slate-50 border-slate-200" : "bg-black/25 border-white/10"
                }`}
              >
                <div className="text-[10px] opacity-65">{item.label}</div>
                <div className="text-xs font-bold text-cyan-400">{item.val}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Educational Rhythm Explanation */}
      {(pearls.length > 0 || synthesis) && (
        <div className={`rounded-2xl border p-4 space-y-3 ${cardCls}`}>
          <div className="flex items-center gap-2 text-xs font-extrabold">
            <BookOpen className="w-4 h-4 text-cyan-400" />
            <span>{isAr ? "الشرح التعليمي المبسط للشريط" : "Educational Rhythm Study Notes"}</span>
          </div>
          {pearls.slice(0, 2).map((pearl) => (
            <div
              key={pearl.code}
              className={`rounded-xl border p-3 space-y-1.5 ${
                isLight ? "bg-slate-50/90 border-slate-200" : "bg-black/25 border-white/10"
              }`}
            >
              <div className="text-xs font-extrabold text-cyan-400">
                {isAr ? pearl.title_ar : pearl.title_en}
              </div>
              <p className="text-xs leading-relaxed opacity-90">
                {isAr ? pearl.simple_ar : pearl.simple_en}
              </p>
              <ul className="list-disc ps-4 space-y-0.5 text-[11px] opacity-80">
                {(isAr ? pearl.key_criteria_ar : pearl.key_criteria_en).map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          ))}
          {synthesis && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${
                isLight
                  ? "bg-teal-50 border-teal-200 text-teal-950"
                  : "bg-teal-950/40 border-teal-400/25 text-teal-100"
              }`}
            >
              {synthesis}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
