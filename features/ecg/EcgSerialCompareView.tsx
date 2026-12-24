"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Clock,
  Columns2,
  GitCompareArrows,
  Layers,
  Minus,
  Printer,
  Plus,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { EcgHistoryRecord } from "@/lib/ecgHistoryDb";
import { computeSerialEcgDelta } from "@/lib/ecgSerialDelta";
import { buildSerialDeltaHandoffText } from "@/lib/ecgReportSlide";

interface EcgSerialCompareViewProps {
  baseline: EcgHistoryRecord;
  followup: EcgHistoryRecord;
  isAr: boolean;
  isLight: boolean;
  onClose: () => void;
}

function fmtTime(ts: number, isAr: boolean): string {
  try {
    return new Date(ts).toLocaleString(isAr ? "ar-EG" : "en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function fmtElapsedBetween(ts1: number, ts2: number, isAr: boolean): string {
  const diffMin = Math.round(Math.abs(ts2 - ts1) / 60000);
  if (diffMin < 1) return isAr ? "أقل من دقيقة" : "<1 min";
  if (diffMin < 60) return isAr ? `بعد ${diffMin} دقيقة` : `Δ ${diffMin} min`;
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return isAr
    ? `بعد ${h} س${m > 0 ? ` و ${m} د` : ""}`
    : `Δ ${h}h${m > 0 ? ` ${m}m` : ""}`;
}

export function EcgSerialCompareView({
  baseline,
  followup,
  isAr,
  isLight,
  onClose,
}: EcgSerialCompareViewProps) {
  const [copied, setCopied] = useState(false);
  const [visualMode, setVisualMode] = useState<"split" | "flicker">("split");
  const [flickerShowFollowup, setFlickerShowFollowup] = useState(true);

  const delta = useMemo(
    () =>
      computeSerialEcgDelta(
        { result: baseline.result, measurements: baseline.measurements },
        { result: followup.result, measurements: followup.measurements },
      ),
    [baseline, followup],
  );

  const verdictStyle =
    delta.verdict === "CRITICAL_EVOLUTION"
      ? isLight
        ? "bg-rose-50 border-rose-400 text-rose-950"
        : "bg-rose-950/70 border-rose-500/70 text-rose-100"
      : delta.verdict === "SIGNIFICANT_CHANGE"
        ? isLight
          ? "bg-amber-50 border-amber-400 text-amber-950"
          : "bg-amber-950/60 border-amber-400/60 text-amber-100"
        : delta.verdict === "IMPROVEMENT"
          ? isLight
            ? "bg-emerald-50 border-emerald-400 text-emerald-950"
            : "bg-emerald-950/60 border-emerald-400/60 text-emerald-100"
          : isLight
            ? "bg-slate-50 border-slate-300 text-slate-900"
            : "bg-slate-900/75 border-slate-700 text-slate-100";

  const cardBg = isLight
    ? "bg-white/90 border-slate-200 text-slate-900"
    : "bg-slate-900/80 border-white/15 text-slate-100";

  const handleCopySummary = async () => {
    const text = buildSerialDeltaHandoffText(
      delta,
      fmtTime(baseline.createdAt, isAr),
      fmtTime(followup.createdAt, isAr),
      isAr,
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback ignored silently
    }
  };

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-bold cursor-pointer transition ${
            isLight
              ? "bg-white border-slate-300 text-slate-800 hover:bg-slate-50"
              : "bg-slate-800/80 border-white/20 text-white hover:bg-slate-700"
          }`}
        >
          {isAr ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
          <span>{isAr ? "العودة للاستوديو" : "Back to Studio"}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-extrabold ${
              isLight
                ? "bg-sky-50 border-sky-200 text-sky-900"
                : "bg-sky-500/15 border-sky-400/35 text-sky-200"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{fmtElapsedBetween(baseline.createdAt, followup.createdAt, isAr)}</span>
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full border text-xs font-bold cursor-pointer transition ${
              isLight
                ? "bg-white border-slate-300 text-slate-800 hover:bg-slate-50"
                : "bg-slate-800/80 border-white/20 text-slate-100 hover:bg-slate-700"
            }`}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{isAr ? "طباعة / PDF" : "Print / PDF"}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="cb-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
            <span>
              {copied
                ? isAr
                  ? "تم نسخ ملخص المقارنة"
                  : "Serial Summary Copied"
                : isAr
                  ? "نسخ ملخص المقارنة لواتساب"
                  : "Copy Serial Handoff"}
            </span>
          </button>
        </div>
      </div>

      {/* Verdict Banner */}
      <div className={`rounded-2xl border-2 p-4 space-y-2 ${verdictStyle}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {delta.verdict === "CRITICAL_EVOLUTION" ? (
              <ShieldAlert className="w-5 h-5 shrink-0" />
            ) : delta.verdict === "SIGNIFICANT_CHANGE" ? (
              <AlertTriangle className="w-5 h-5 shrink-0" />
            ) : delta.verdict === "IMPROVEMENT" ? (
              <CheckCircle2 className="w-5 h-5 shrink-0" />
            ) : (
              <GitCompareArrows className="w-5 h-5 shrink-0" />
            )}
            <h2 className="text-sm sm:text-base font-black">
              {isAr ? delta.verdictTitleAr : delta.verdictTitleEn}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-black uppercase">
            <span className="px-2 py-0.5 rounded bg-black/20 border border-current/25">
              {delta.baselineUrgency}
            </span>
            <span>{isAr ? "←" : "→"}</span>
            <span className="px-2 py-0.5 rounded bg-black/30 border border-current/40">
              {delta.followupUrgency}
            </span>
          </div>
        </div>

        {/* Clinical Alerts */}
        {delta.clinicalAlerts.length > 0 && (
          <div className="space-y-1.5 pt-1">
            {delta.clinicalAlerts.map((alert) => (
              <div
                key={alert.code}
                className="rounded-xl bg-black/15 border border-current/20 px-3 py-2 text-xs space-y-0.5"
              >
                <div className="font-black">{isAr ? alert.titleAr : alert.titleEn}</div>
                <p className="opacity-90 leading-relaxed">{isAr ? alert.detailAr : alert.detailEn}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Findings Diff Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className={`rounded-2xl border p-3.5 space-y-2 ${cardBg}`}>
          <div className="flex items-center gap-1.5 text-xs font-black text-rose-400">
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? "علامات جديدة (NEW)" : "New Findings"}</span>
          </div>
          {delta.newFindings.length === 0 ? (
            <p className="text-xs opacity-60">{isAr ? "لا توجد علامات جديدة" : "None"}</p>
          ) : (
            <ul className="space-y-1.5">
              {delta.newFindings.map((f) => (
                <li
                  key={f.code}
                  className="text-xs font-bold px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-400/35"
                >
                  {isAr ? f.nameAr : f.nameEn}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={`rounded-2xl border p-3.5 space-y-2 ${cardBg}`}>
          <div className="flex items-center gap-1.5 text-xs font-black text-emerald-400">
            <Minus className="w-3.5 h-3.5" />
            <span>{isAr ? "علامات اختفت / تراجعت (RESOLVED)" : "Resolved Findings"}</span>
          </div>
          {delta.resolvedFindings.length === 0 ? (
            <p className="text-xs opacity-60">{isAr ? "لا توجد علامات اختفت" : "None"}</p>
          ) : (
            <ul className="space-y-1.5">
              {delta.resolvedFindings.map((f) => (
                <li
                  key={f.code}
                  className="text-xs font-bold px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35"
                >
                  {isAr ? f.nameAr : f.nameEn}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={`rounded-2xl border p-3.5 space-y-2 ${cardBg}`}>
          <div className="flex items-center gap-1.5 text-xs font-black text-sky-400">
            <GitCompareArrows className="w-3.5 h-3.5" />
            <span>{isAr ? "علامات مستمرة (PERSISTENT)" : "Persistent Findings"}</span>
          </div>
          {delta.persistentFindings.length === 0 ? (
            <p className="text-xs opacity-60">{isAr ? "لا توجد علامات مشتركة" : "None"}</p>
          ) : (
            <ul className="space-y-1.5">
              {delta.persistentFindings.map((f) => (
                <li
                  key={f.code}
                  className="text-xs font-bold px-2.5 py-1.5 rounded-lg bg-sky-500/15 border border-sky-400/35"
                >
                  {isAr ? f.nameAr : f.nameEn}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Measurements & Δ Table */}
      <div className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs sm:text-sm font-black">
            {isAr ? "مقارنة القياسات والفروق (Δ Intervals)" : "Measurements & Interval Deltas"}
          </h3>
          <span className="text-[11px] opacity-75">
            {isAr ? delta.stDeltaNoteAr : delta.stDeltaNoteEn}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-current/15 opacity-75">
                <th className="py-2 text-start font-bold">{isAr ? "القياس" : "Metric"}</th>
                <th className="py-2 text-start font-bold">
                  {isAr ? "الأساسي (Baseline)" : "Baseline"}
                </th>
                <th className="py-2 text-start font-bold">
                  {isAr ? "المتابعة (Follow-up)" : "Follow-up"}
                </th>
                <th className="py-2 text-start font-bold">Δ</th>
              </tr>
            </thead>
            <tbody>
              {delta.intervalDeltas.map((row) => (
                <tr key={row.key} className="border-b border-current/10">
                  <td className="py-2 font-bold">{isAr ? row.labelAr : row.labelEn}</td>
                  <td className="py-2">
                    {row.baseline !== null ? `${row.baseline} ${row.unit}` : "—"}
                  </td>
                  <td className="py-2">
                    {row.followup !== null ? `${row.followup} ${row.unit}` : "—"}
                  </td>
                  <td className="py-2 font-black">
                    {row.delta !== null ? (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded ${
                          row.isSignificant
                            ? "bg-amber-500/20 text-amber-300 border border-amber-400/40"
                            : "opacity-80"
                        }`}
                      >
                        {row.delta > 0 ? (
                          <TrendingUp className="w-3 h-3" />
                        ) : row.delta < 0 ? (
                          <TrendingDown className="w-3 h-3" />
                        ) : null}
                        {row.delta > 0 ? `+${row.delta}` : row.delta} {row.unit}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {delta.stDeltaReliable && delta.significantLeadStDeltas.length > 0 && (
          <div className="pt-2 border-t border-current/10">
            <div className="text-[11px] font-black mb-1.5 text-rose-400">
              {isAr ? "أقطاب ذات تغيّر ST ملحوظ (≥ 0.5 mm):" : "Leads with Significant ΔST (≥ 0.5 mm):"}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {delta.significantLeadStDeltas.map((s) => (
                <span
                  key={s.lead}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-500/15 border border-rose-400/35"
                >
                  {s.lead}: {s.baselineMm} → {s.followupMm} mm ({s.deltaMm > 0 ? `+${s.deltaMm}` : s.deltaMm})
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Visual Comparison: Side-by-Side or Flicker Toggle */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-black opacity-85">
            {isAr ? "المقارنة البصرية للتخطيطين" : "Visual Tracing Comparison"}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setVisualMode("split")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                visualMode === "split"
                  ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                  : isLight
                    ? "border-slate-300 bg-white text-slate-700"
                    : "border-white/15 bg-white/5 text-slate-300"
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>{isAr ? "جنباً إلى جنب" : "Side-by-Side"}</span>
            </button>
            <button
              type="button"
              onClick={() => setVisualMode("flicker")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                visualMode === "flicker"
                  ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                  : isLight
                    ? "border-slate-300 bg-white text-slate-700"
                    : "border-white/15 bg-white/5 text-slate-300"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{isAr ? "تبديل سريع (Flicker)" : "Flicker Toggle"}</span>
            </button>
          </div>
        </div>

        {visualMode === "split" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              { tagEn: "Baseline ECG", tagAr: "الرسمة الأساسية (Baseline)", rec: baseline },
              { tagEn: "Follow-up ECG", tagAr: "الرسمة المتابعة (Follow-up)", rec: followup },
            ].map(({ tagEn, tagAr, rec }) => (
              <div key={rec.id} className={`rounded-2xl border p-3 space-y-2 ${cardBg}`}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-black">{isAr ? tagAr : tagEn}</span>
                  <span className="opacity-70">{fmtTime(rec.createdAt, isAr)}</span>
                </div>
                {rec.thumbnailDataUrl ? (
                  <img
                    src={rec.thumbnailDataUrl}
                    alt={tagEn}
                    className="w-full max-h-60 object-contain rounded-xl bg-black/30 border border-white/10"
                  />
                ) : (
                  <div className="h-36 rounded-xl bg-black/20 flex items-center justify-center text-xs opacity-60">
                    {isAr ? "لا توجد معاينة صورة" : "No image preview"}
                  </div>
                )}
                <div className="text-xs font-bold">
                  {isAr ? rec.topFindingAr : rec.topFindingEn}{" "}
                  <span className="opacity-70">({rec.finalUrgency})</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className={`rounded-2xl border p-3.5 space-y-3 ${cardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-black">
                {flickerShowFollowup
                  ? isAr
                    ? `المعروض الآن: الرسمة المتابعة (${fmtTime(followup.createdAt, isAr)})`
                    : `Showing: Follow-up ECG (${fmtTime(followup.createdAt, isAr)})`
                  : isAr
                    ? `المعروض الآن: الرسمة الأساسية (${fmtTime(baseline.createdAt, isAr)})`
                    : `Showing: Baseline ECG (${fmtTime(baseline.createdAt, isAr)})`}
              </div>
              <button
                type="button"
                onClick={() => setFlickerShowFollowup((v) => !v)}
                className="px-3 py-1.5 rounded-xl bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 text-xs font-extrabold cursor-pointer hover:bg-cyan-500/30 transition"
              >
                {flickerShowFollowup
                  ? isAr ? "اعرض الأساسية (Baseline)" : "Switch to Baseline"
                  : isAr ? "اعرض المتابعة (Follow-up)" : "Switch to Follow-up"}
              </button>
            </div>
            {(flickerShowFollowup ? followup.thumbnailDataUrl : baseline.thumbnailDataUrl) ? (
              <img
                src={(flickerShowFollowup ? followup.thumbnailDataUrl : baseline.thumbnailDataUrl) || ""}
                alt="Flicker ECG"
                onClick={() => setFlickerShowFollowup((v) => !v)}
                className="w-full max-h-80 object-contain rounded-xl bg-black/30 border border-white/10 cursor-pointer"
              />
            ) : (
              <div className="h-44 rounded-xl bg-black/20 flex items-center justify-center text-xs opacity-60">
                {isAr ? "لا توجد معاينة صورة" : "No image preview"}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
