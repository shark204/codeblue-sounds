"use client";
import React from "react";
import { AlertTriangle, BookOpen, GraduationCap, Activity, RotateCcw, Sparkles } from "lucide-react";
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
      {/* 1. Primary Rhythm Result Hero Card */}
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
            {isAr ? "وضع تعليمي — ليد واحد فقط" : "Educational Study — Single Lead"}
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

        {top ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="text-[11px] font-semibold opacity-65">
                  {isAr ? "النمط الإيقاعي الأقرب" : "Closest Rhythm Pattern"}
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">{top.label}</h2>
              </div>
              <div
                className={`px-3 py-1 rounded-xl border font-mono text-sm font-extrabold ${
                  isLight
                    ? "bg-cyan-50 border-cyan-200 text-cyan-800"
                    : "bg-cyan-500/15 border-cyan-400/35 text-cyan-200"
                }`}
              >
                {Math.round(top.prob * 100)}%
              </div>
            </div>
            <div className={`w-full h-2 rounded-full overflow-hidden ${isLight ? "bg-slate-200" : "bg-white/10"}`}>
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-teal-400 transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(8, Math.round(top.prob * 100)))}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="text-sm font-bold opacity-80">
            {isAr
              ? "لم يتم استخراج نمط واضح من هذا الشريط — جرّب قصّ منطقة الموجة بوضوح."
              : "No clear pattern extracted — try cropping cleanly around the waveform."}
          </div>
        )}

        {others.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-bold opacity-65">
              {isAr ? "أنماط مرافقة:" : "Also noted:"}
            </span>
            {others.map((o, idx) => (
              <span
                key={`${o.code ?? o.label}-${idx}`}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${
                  isLight
                    ? "bg-slate-50 border-slate-200 text-slate-700"
                    : "bg-white/5 border-white/10 text-slate-200"
                }`}
              >
                <span>{o.label}</span>
                <span className="font-mono text-[10px] opacity-70">{Math.round(o.prob * 100)}%</span>
              </span>
            ))}
          </div>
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
              ? "تحليل تعليمي للإيقاع فقط وليس تشخيصاً سريرياً — التأكيد التشخيصي يتطلب تخطيط 12-Lead كامل."
              : "Educational rhythm study only (not a clinical diagnosis) — full 12-lead ECG required for clinical confirmation."}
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

      {/* 3. Structured Study Notes & Key ECG Criteria */}
      {(pearls.length > 0 || synthesis) && (
        <div className={`rounded-2xl border p-4 space-y-3 ${cardCls}`}>
          <div className="flex items-center gap-2 text-xs font-extrabold">
            <BookOpen className="w-4 h-4 text-cyan-400" />
            <span>{isAr ? "ملخص المراجعة التعليمية ومعايير القراءة" : "Educational Summary & Key ECG Criteria"}</span>
          </div>
          <div className={`grid gap-3 ${pearls.length > 1 ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1"}`}>
            {pearls.slice(0, 2).map((pearl) => (
              <div
                key={pearl.code}
                className={`rounded-xl border p-3.5 space-y-2 ${
                  isLight ? "bg-slate-50/90 border-slate-200" : "bg-black/25 border-white/10"
                }`}
              >
                <div className="text-xs font-extrabold text-cyan-400">
                  {isAr ? pearl.title_ar : pearl.title_en}
                </div>
                <p className="text-xs leading-relaxed opacity-90">
                  {isAr ? pearl.simple_ar : pearl.simple_en}
                </p>
                <ul className="list-disc ps-4 space-y-1 text-[11px] opacity-80">
                  {(isAr ? pearl.key_criteria_ar : pearl.key_criteria_en).map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {synthesis && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed flex items-start gap-2 ${
                isLight
                  ? "bg-teal-50 border-teal-200 text-teal-950"
                  : "bg-teal-950/35 border-teal-400/25 text-teal-100"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-teal-400" />
              <span>{synthesis}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
