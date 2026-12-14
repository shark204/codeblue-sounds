"use client";

import React, { useEffect, useRef, useState } from "react";
import { BarChart3, CalendarDays, RotateCcw, ShieldCheck } from "lucide-react";

interface VisualProps {
  progress: number; // 0..1 scroll progress
  isLight: boolean;
  isAr: boolean;
}

interface AnalyticsBar {
  id: string;
  labelEn: string;
  labelAr: string;
  pct: number;
  subEn: string;
  subAr: string;
  tier: "guard" | "critical" | "urgent" | "ensemble";
}

// Ordered strictly smallest -> largest so bars rise sequentially left-to-right in 3.0s total
const ANALYTICS_BARS: AnalyticsBar[] = [
  {
    id: "urgency",
    labelEn: "Urgency Level",
    labelAr: "تحديد الخطورة",
    pct: 63.4,
    subEn: "154 / 243",
    subAr: "154 من 243",
    tier: "ensemble",
  },
  {
    id: "overall-top3",
    labelEn: "Image Only",
    labelAr: "تشخيص بالصورة",
    pct: 71.4,
    subEn: "No symptoms",
    subAr: "بدون أعراض",
    tier: "ensemble",
  },
  {
    id: "scoped-top3",
    labelEn: "With +Cards",
    labelAr: "تشخيص بالأعراض",
    pct: 78.4,
    subEn: "29 / 37",
    subAr: "مع الكروت",
    tier: "urgent",
  },
  {
    id: "crit-cards",
    labelEn: "Critical Catch",
    labelAr: "رصد الحالات الحرجة",
    pct: 80.0,
    subEn: "16 / 20 ER",
    subAr: "16 من 20",
    tier: "critical",
  },
  {
    id: "normal-guard",
    labelEn: "Normal Safety",
    labelAr: "أمان الطبيعي",
    pct: 100,
    subEn: "0 false crit.",
    subAr: "صفر خطأ حرج",
    tier: "guard",
  },
  {
    id: "blind-acute-catch",
    labelEn: "Acute Injury Catch",
    labelAr: "رصد الإصابة الحادة",
    pct: 100,
    subEn: "5 / 5 Urgent",
    subAr: "5 من 5 بدون تفويت",
    tier: "guard",
  },
];

const TOTAL_ANIM_MS = 3000;
const SLOT_MS = TOTAL_ANIM_MS / ANALYTICS_BARS.length; // 500ms per bar, sequential

export function CriticalAnalyticsVisual({ isLight, isAr }: VisualProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hasEntered, setHasEntered] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [runId, setRunId] = useState(0);

  // Trigger the 3-second sequential rise once the chart enters the viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setHasEntered(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setHasEntered(true);
          obs.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!hasEntered) return;
    let rafId = 0;
    const start = performance.now();
    setElapsedMs(0);

    const tick = (now: number) => {
      const dt = Math.min(TOTAL_ANIM_MS, now - start);
      setElapsedMs(dt);
      if (dt < TOTAL_ANIM_MS) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [hasEntered, runId]);

  const barGradient = (tier: AnalyticsBar["tier"]) => {
    if (tier === "guard")
      return isLight
        ? "linear-gradient(180deg, #059669 0%, #10b981 55%, #34d399 100%)"
        : "linear-gradient(180deg, #34d399 0%, #10b981 55%, #065f46 100%)";
    if (tier === "critical")
      return isLight
        ? "linear-gradient(180deg, #be123c 0%, #e11d48 55%, #fb7185 100%)"
        : "linear-gradient(180deg, #fb7185 0%, #e11d48 55%, #881337 100%)";
    if (tier === "urgent")
      return isLight
        ? "linear-gradient(180deg, #e11d48 0%, #f43f5e 60%, #fda4af 100%)"
        : "linear-gradient(180deg, #fda4af 0%, #f43f5e 55%, #9f1239 100%)";
    return isLight
      ? "linear-gradient(180deg, #d97706 0%, #f59e0b 60%, #fbbf24 100%)"
      : "linear-gradient(180deg, #fbbf24 0%, #f59e0b 55%, #92400e 100%)";
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full max-w-[540px] rounded-3xl border p-4 sm:p-5 backdrop-blur-xl transition-colors duration-300 ${
        isLight
          ? "bg-white/90 border-rose-300/60 shadow-[0_18px_50px_rgba(190,18,60,0.12)]"
          : "bg-[#110a12]/85 border-rose-400/30 shadow-[0_20px_60px_rgba(0,0,0,0.55)]"
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-rose-500/15">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
              isLight
                ? "bg-rose-50 border-rose-300/70 text-[#be123c]"
                : "bg-rose-500/15 border-rose-400/35 text-rose-300"
            }`}
          >
            <BarChart3 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className={`text-[11px] sm:text-xs font-black truncate ${isLight ? "text-slate-900" : "text-white"}`}>
              {isAr ? "نتائج الدقة على 243 رسم قلب حقيقي" : "Real-World Accuracy on 243 Real ECGs"}
            </div>
            <div className={`text-[9.5px] ${isLight ? "text-slate-600" : "text-slate-400"}`}>
              {isAr ? "من الأصغر للأعلى · كل عمود يوضح نسبة النجاح" : "Smallest to highest · Verified v5.11 results"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setHasEntered(true);
              setRunId((n) => n + 1);
            }}
            title={isAr ? "إعادة الحركة" : "Replay animation"}
            aria-label={isAr ? "إعادة الحركة" : "Replay animation"}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-full border transition-colors ${
              isLight
                ? "bg-slate-100 border-slate-300 text-slate-700 hover:bg-rose-50 hover:text-[#be123c]"
                : "bg-white/5 border-white/15 text-slate-300 hover:bg-rose-500/20 hover:text-rose-200"
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[9.5px] font-extrabold border ${
              isLight
                ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                : "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
            }`}
          >
            <ShieldCheck className="w-3 h-3" />
            <span>v5.11</span>
          </span>
        </div>
      </div>

      {/* Vertical Column Chart (LTR plot so columns climb naturally smallest -> largest left-to-right) */}
      <div dir="ltr" className="relative pt-5 pb-1">
        {/* Horizontal reference gridlines (0% -> 100%) */}
        <div className="pointer-events-none absolute inset-x-0 top-5 bottom-[54px] flex flex-col justify-between">
          {[100, 75, 50, 25, 0].map((mark) => (
            <div key={mark} className="flex items-center gap-1.5">
              <span className={`w-7 text-[8.5px] font-mono text-right ${isLight ? "text-slate-400" : "text-slate-500"}`}>
                {mark}%
              </span>
              <div className={`flex-1 border-t border-dashed ${isLight ? "border-slate-300/70" : "border-white/10"}`} />
            </div>
          ))}
        </div>

        {/* Sequential Bars: each bar finishes in 500ms, then the next bar starts (6 * 500ms = 3.0s) */}
        <div className="relative z-10 ml-8 grid grid-cols-6 gap-1.5 sm:gap-2.5 items-end">
          {ANALYTICS_BARS.map((bar, i) => {
            const raw = Math.max(0, Math.min(1, (elapsedMs - i * SLOT_MS) / SLOT_MS));
            const eased = 1 - Math.pow(1 - raw, 3);
            const currentPct = bar.pct * eased;
            const started = raw > 0.01;
            return (
              <div key={bar.id} className="flex flex-col items-center">
                {/* Bar track */}
                <div className="relative h-[165px] sm:h-[188px] w-full flex flex-col justify-end items-center">
                  {/* Floating animated percentage */}
                  <span
                    className={`mb-1 font-mono text-[9.5px] sm:text-[10.5px] font-black tabular-nums ${
                      bar.tier === "guard"
                        ? isLight
                          ? "text-emerald-700"
                          : "text-emerald-300"
                        : bar.tier === "critical" || bar.tier === "urgent"
                          ? isLight
                            ? "text-[#be123c]"
                            : "text-rose-300"
                          : isLight
                            ? "text-amber-700"
                            : "text-amber-300"
                    }`}
                    style={{ opacity: started ? 1 : 0.25 }}
                  >
                    {started
                      ? `${currentPct.toFixed(currentPct >= 99.5 ? 0 : 1)}%`
                      : "0%"}
                  </span>

                  {/* Column rising smoothly from 0% */}
                  <div
                    className="w-full max-w-[34px] rounded-t-xl relative overflow-hidden"
                    style={{
                      height: `${started ? Math.max(3, currentPct) : 2}%`,
                      background: barGradient(bar.tier),
                      opacity: started ? 1 : 0.2,
                      boxShadow:
                        eased > 0.35
                          ? bar.tier === "guard"
                            ? "0 0 18px rgba(16,185,129,0.35)"
                            : "0 0 18px rgba(244,63,94,0.32)"
                          : "none",
                    }}
                  >
                    <div
                      className="absolute inset-x-0 top-0 h-2 opacity-60"
                      style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.65), transparent)" }}
                    />
                  </div>
                </div>

                {/* Clear Label + Sub-metric */}
                <div
                  dir={isAr ? "rtl" : "ltr"}
                  className="mt-2 text-center leading-tight h-[46px] flex flex-col justify-start"
                >
                  <div
                    className={`text-[8.5px] sm:text-[9.5px] font-bold leading-snug ${
                      isLight ? "text-slate-900" : "text-slate-100"
                    }`}
                  >
                    {isAr ? bar.labelAr : bar.labelEn}
                  </div>
                  <div className={`text-[7.5px] sm:text-[8px] mt-0.5 ${isLight ? "text-slate-500" : "text-slate-400"}`}>
                    {isAr ? bar.subAr : bar.subEn}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Simple Footer */}
      <div
        className={`mt-2 pt-2.5 border-t text-[9.5px] flex flex-wrap items-center justify-between gap-2 ${
          isLight ? "border-slate-200 text-slate-600" : "border-white/10 text-slate-400"
        }`}
      >
        <span>
          {isAr
            ? "كل حالات الجلطة الحادة (5 من 5) التقطها كحالة عاجلة بدون تفويت"
            : "All 5/5 blind acute heart attacks caught as urgent (zero misses)"}
        </span>
        <span className="font-mono font-bold text-[#e11d48] dark:text-rose-300">PTB-XL · MIMIC · MIT-BIH</span>
      </div>
    </div>
  );
}

interface CalendarCondition {
  day: string;
  code: string;
  needsCards?: boolean;
}

const CALENDAR_CONDITIONS: CalendarCondition[] = [
  { day: "01", code: "STEMI" },
  { day: "02", code: "NSTEMI" },
  { day: "03", code: "OMI", needsCards: true },
  { day: "04", code: "Wellens" },
  { day: "05", code: "de Winter" },
  { day: "06", code: "VT" },
  { day: "07", code: "VF" },
  { day: "08", code: "CHB" },
  { day: "09", code: "Mobitz II" },
  { day: "10", code: "AFib", needsCards: true },
  { day: "11", code: "AFlutter" },
  { day: "12", code: "SVT" },
  { day: "13", code: "WPW" },
  { day: "14", code: "LBBB", needsCards: true },
  { day: "15", code: "RBBB" },
  { day: "16", code: "LAFB" },
  { day: "17", code: "LPFB" },
  { day: "18", code: "1° AVB" },
  { day: "19", code: "PVC" },
  { day: "20", code: "PAC" },
  { day: "21", code: "Bigeminy" },
  { day: "22", code: "Trigeminy" },
  { day: "23", code: "LVH" },
  { day: "24", code: "RVH" },
  { day: "25", code: "RAE / LAE" },
  { day: "26", code: "Long QT", needsCards: true },
  { day: "27", code: "Low QRS" },
  { day: "28", code: "HyperK+", needsCards: true },
  { day: "29", code: "Pericard.", needsCards: true },
  { day: "30", code: "PE S1Q3", needsCards: true },
  { day: "31", code: "HCM", needsCards: true },
  { day: "32", code: "Torsades", needsCards: true },
  { day: "33", code: "Early Rep." },
  { day: "34", code: "Paced" },
  { day: "35", code: "NSR" },
];

export function ClinicalCoverageCalendarVisual({ progress, isLight, isAr }: VisualProps) {
  const drawFactor = Math.max(0, Math.min(1, (progress - 0.1) / 0.55));
  const penPerimeter = 260;
  const dashOffset = penPerimeter * (1 - drawFactor);
  const penColor = isLight ? "#059669" : "#34d399";

  const headers = isAr
    ? ["جلطات", "نظم", "توصيل", "تضخم", "طوارئ"]
    : ["ACS", "RHYTHM", "CONDUCTION", "CHAMBER", "CONTEXT"];

  return (
    <div
      className={`relative w-full max-w-[560px] rounded-3xl border p-4 sm:p-5 backdrop-blur-xl transition-all duration-300 ${
        isLight
          ? "bg-white/90 border-rose-300/60 shadow-[0_18px_50px_rgba(190,18,60,0.12)]"
          : "bg-[#110a12]/88 border-rose-400/30 shadow-[0_20px_60px_rgba(0,0,0,0.55)]"
      }`}
    >
      {/* Calendar Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-rose-500/15">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border ${
              isLight
                ? "bg-rose-50 border-rose-300/70 text-[#be123c]"
                : "bg-rose-500/15 border-rose-400/35 text-rose-300"
            }`}
          >
            <CalendarDays className="w-4 h-4" />
          </span>
          <div>
            <div className={`text-[11px] sm:text-xs font-black ${isLight ? "text-slate-900" : "text-white"}`}>
              {isAr ? "تقويم التغطية الإكلينيكية · 35+ تشخيص" : "Clinical Coverage Calendar · 35+ Conditions"}
            </div>
            <div className={`text-[9.5px] font-mono ${isLight ? "text-slate-600" : "text-slate-400"}`}>
              {isAr ? "الدائرة الخضراء = تتطلب / تترقى بـ + Cards" : "Green pen circle = Unlocked / Upgraded by + Cards"}
            </div>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[9.5px] font-black border ${
            isLight
              ? "bg-emerald-50 text-emerald-800 border-emerald-400/80"
              : "bg-emerald-500/15 text-emerald-300 border-emerald-400/50"
          }`}
        >
          <span>+ Cards</span>
        </span>
      </div>

      {/* Calendar Column Headers */}
      <div className="grid grid-cols-5 gap-1.5 mb-2 text-center">
        {headers.map((h) => (
          <div
            key={h}
            className={`text-[8.5px] sm:text-[9.5px] font-black tracking-wider uppercase py-1 rounded-lg ${
              isLight ? "bg-slate-100 text-slate-600" : "bg-white/[0.04] text-slate-400"
            }`}
          >
            {h}
          </div>
        ))}
      </div>

      {/* 35-Condition Calendar Grid */}
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {CALENDAR_CONDITIONS.map((item) => (
          <div
            key={item.day}
            className={`relative rounded-xl border px-1.5 py-2 text-center transition-colors ${
              item.needsCards
                ? isLight
                  ? "bg-emerald-50/75 border-emerald-300/70"
                  : "bg-emerald-950/30 border-emerald-500/30"
                : isLight
                  ? "bg-slate-50/90 border-slate-200/90"
                  : "bg-white/[0.03] border-white/10"
            }`}
          >
            {/* Floating + Cards badge above hand-circled items */}
            {item.needsCards && (
              <span
                className={`pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 z-20 whitespace-nowrap rounded-full px-1.5 py-[1px] text-[7px] sm:text-[7.5px] font-black tracking-tight shadow-sm transition-opacity duration-500 ${
                  isLight
                    ? "bg-emerald-600 text-white"
                    : "bg-emerald-500 text-slate-950"
                }`}
                style={{ opacity: drawFactor > 0.25 ? 1 : 0 }}
              >
                + Cards
              </span>
            )}

            {/* Organic hand-drawn green pen circle SVG */}
            {item.needsCards && (
              <svg
                viewBox="0 0 100 54"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="pointer-events-none absolute -inset-[3px] w-[calc(100%+6px)] h-[calc(100%+6px)] z-10 overflow-visible"
              >
                <path
                  d="M 14 8 C 36 1, 78 2, 92 14 C 101 24, 98 44, 78 49 C 52 54, 15 51, 6 38 C -1 26, 4 11, 24 6"
                  fill="none"
                  stroke={penColor}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={penPerimeter}
                  strokeDashoffset={dashOffset}
                  style={{ transition: "stroke-dashoffset 650ms cubic-bezier(0.22,1,0.36,1)" }}
                />
              </svg>
            )}

            <div className={`text-[7.5px] font-mono leading-none mb-0.5 ${isLight ? "text-slate-400" : "text-slate-500"}`}>
              {item.day}
            </div>
            <div
              className={`text-[9px] sm:text-[10px] font-extrabold leading-tight truncate ${
                item.needsCards
                  ? isLight
                    ? "text-emerald-900"
                    : "text-emerald-200"
                  : isLight
                    ? "text-slate-800"
                    : "text-slate-100"
              }`}
            >
              {item.code}
            </div>
          </div>
        ))}
      </div>

      {/* Calendar Legend */}
      <div
        className={`mt-3 pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-[9.5px] ${
          isLight ? "border-slate-200 text-slate-600" : "border-white/10 text-slate-400"
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-emerald-500" />
          <span>{isAr ? "تحتاج كروت سريرية (+ Cards) للترقية أو التأكيد" : "Circled in green = + Cards clinical unlock / upgrade"}</span>
        </span>
        <span className="font-mono font-bold text-[#e11d48] dark:text-rose-300">9 Context-Gated · 26 Blind</span>
      </div>
    </div>
  );
}
