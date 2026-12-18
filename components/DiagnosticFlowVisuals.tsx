"use client";

import React, { useEffect, useRef, useState } from "react";
import { BarChart3, CalendarDays, RotateCcw, ShieldCheck } from "lucide-react";

interface VisualProps {
  progress: number; // 0..1 scroll progress
  isLight: boolean;
  isAr: boolean;
}

interface DiseaseRow {
  id: string;
  labelEn: string;
  labelAr: string;
  sphSens: number;      // SPHDB China (Full Hybrid Engine v5.12) Sensitivity
  sphSpec: number;      // SPHDB China (Full Hybrid Engine v5.12) Specificity
  codeRaw?: number;     // CODE-test Brazil (N=827, Raw Neural Backend) Sensitivity (6 benchmarked classes)
}

// Top 8 high-accuracy life-critical & core ECG conditions ordered by clinical priority (v5.12: 92.6%–100% Sens, 89.7%–100% Spec)
const DISEASE_ROWS: DiseaseRow[] = [
  { id: "stemi", labelEn: "STEMI", labelAr: "ستيمي", sphSens: 100.0, sphSpec: 100.0 },
  { id: "chb", labelEn: "CHB/AVB", labelAr: "إحصار تام", sphSens: 92.9, sphSpec: 100.0 },
  { id: "afib", labelEn: "AFib", labelAr: "رجفان", sphSens: 100.0, sphSpec: 89.7, codeRaw: 76.9 },
  { id: "aflut", labelEn: "Flutter", labelAr: "رفرفة", sphSens: 92.6, sphSpec: 94.6 },
  { id: "lbbb", labelEn: "LBBB", labelAr: "حصر أيسر", sphSens: 96.2, sphSpec: 97.3, codeRaw: 73.3 },
  { id: "rbbb", labelEn: "RBBB", labelAr: "حصر أيمن", sphSens: 100.0, sphSpec: 91.6, codeRaw: 82.4 },
  { id: "pvc", labelEn: "PVC", labelAr: "بطينية", sphSens: 96.0, sphSpec: 98.8 },
  { id: "stach", labelEn: "S.Tach", labelAr: "تسارع", sphSens: 100.0, sphSpec: 93.9, codeRaw: 78.4 },
];

const TOTAL_ANIM_MS = 2200;
const SLOT_MS = TOTAL_ANIM_MS / DISEASE_ROWS.length;

export function CriticalAnalyticsVisual({ isLight, isAr }: VisualProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hasEntered, setHasEntered] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [runId, setRunId] = useState(0);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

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

  const sensGrad = isLight
    ? "linear-gradient(180deg, #be123c 0%, #e11d48 55%, #fb7185 100%)"
    : "linear-gradient(180deg, #fb7185 0%, #e11d48 55%, #881337 100%)";
  const specGrad = isLight
    ? "linear-gradient(180deg, #059669 0%, #10b981 55%, #34d399 100%)"
    : "linear-gradient(180deg, #34d399 0%, #10b981 55%, #065f46 100%)";
  const rawGrad = isLight
    ? "linear-gradient(180deg, #d97706 0%, #f59e0b 60%, #fbbf24 100%)"
    : "linear-gradient(180deg, #fbbf24 0%, #f59e0b 55%, #92400e 100%)";

  const activeRow = hoveredId ? DISEASE_ROWS.find((r) => r.id === hoveredId) ?? null : null;

  return (
    <div
      ref={containerRef}
      className={`relative w-full max-w-[640px] rounded-3xl border p-4 sm:p-5 backdrop-blur-xl transition-colors duration-300 ${
        isLight
          ? "bg-white/90 border-rose-300/60 shadow-[0_18px_50px_rgba(190,18,60,0.12)]"
          : "bg-[#110a12]/85 border-rose-400/30 shadow-[0_20px_60px_rgba(0,0,0,0.55)]"
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-3 mb-2.5 border-b border-rose-500/15">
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
              {isAr
                ? "أهم 8 تشخيصات عالية الدقة · 1,357 رسم قلب مُحقَّق"
                : "Top 8 High-Accuracy ECG Conditions · 1,357 Verified ECGs"}
            </div>
            <div className={`text-[9.5px] truncate ${isLight ? "text-slate-600" : "text-slate-400"}`}>
              {activeRow
                ? activeRow.id === "stemi"
                  ? isAr
                    ? "ستيمي / الإصابة الحادة: رصد أعمى 100% (5/5 حالات طوارئ حقيقية) · أمان الطبيعي 100% (0 إنذار حرج كاذب)"
                    : "STEMI / Acute Injury: 100% Blind Catch (5/5 real ER cases) · 100% Normal Safety (0 false critical)"
                  : activeRow.id === "chb"
                    ? isAr
                      ? "إحصار قلبي تام/عالي الدرجة (CHB/AVB): حساسية 92.9% (26/28 حالة SPHDB حقيقية) · أمان الطبيعي 100% (0/30 كاذب)"
                      : "Complete / High-Grade AV Block: 92.9% Sens (26/28 true SPHDB cases) · 100% NSR Safety (0/30 FP)"
                    : isAr
                    ? `${activeRow.labelAr}: حساسية SPHDB ${activeRow.sphSens}% · نوعية ${activeRow.sphSpec}%${activeRow.codeRaw !== undefined ? ` · خام البرازيل ${activeRow.codeRaw}%` : ""}`
                    : `${activeRow.labelEn}: SPHDB Sens ${activeRow.sphSens}% · Spec ${activeRow.sphSpec}%${activeRow.codeRaw !== undefined ? ` · CODE-test Raw ${activeRow.codeRaw}%` : ""}`
                : isAr
                  ? "SPHDB الصين (287 هجين) + CODE-test البرازيل (827 خام) + 243 صورة حقيقية"
                  : "SPHDB China (287 Hybrid) + CODE-test Brazil (827 Raw) + 243 Real Photos"}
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
            <span>v5.12</span>
          </span>
        </div>
      </div>

      {/* 3-Bar Legend */}
      <div className="flex flex-wrap items-center gap-2 mb-2 text-[9px] font-semibold">
        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${isLight ? "bg-rose-50 border-rose-200 text-[#be123c]" : "bg-rose-500/15 border-rose-400/30 text-rose-300"}`}>
          <span className="h-2 w-2 rounded-full bg-[#e11d48]" />
          <span>{isAr ? "حساسية SPHDB الهجين (287)" : "SPHDB Hybrid Sens (287)"}</span>
        </span>
        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${isLight ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-emerald-500/15 border-emerald-400/30 text-emerald-300"}`}>
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          <span>{isAr ? "النوعية Specificity" : "Specificity (SPHDB)"}</span>
        </span>
        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${isLight ? "bg-amber-50 border-amber-200 text-amber-800" : "bg-amber-500/15 border-amber-400/30 text-amber-300"}`}>
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          <span>{isAr ? "خام البرازيل CODE (827)" : "CODE-test Raw AI (827)"}</span>
        </span>
      </div>

      {/* Slim 10-Disease Side-by-Side Column Chart */}
      <div dir="ltr" className="overflow-x-auto pb-1">
        <div className="relative min-w-[380px] sm:min-w-0 pt-4 pb-1">
          {/* Horizontal reference gridlines (0% -> 100%) */}
          <div className="pointer-events-none absolute inset-x-0 top-4 bottom-[38px] flex flex-col justify-between">
            {[100, 75, 50, 25, 0].map((mark) => (
              <div key={mark} className="flex items-center gap-1.5">
                <span className={`w-7 text-[8px] font-mono text-right ${isLight ? "text-slate-400" : "text-slate-500"}`}>
                  {mark}%
                </span>
                <div className={`flex-1 border-t border-dashed ${isLight ? "border-slate-300/70" : "border-white/10"}`} />
              </div>
            ))}
          </div>

          <div className="relative z-10 ml-8 grid grid-cols-8 gap-1.5 items-end">
            {DISEASE_ROWS.map((row, i) => {
              const raw = Math.max(0, Math.min(1, (elapsedMs - i * SLOT_MS) / SLOT_MS));
              const eased = 1 - Math.pow(1 - raw, 3);
              const started = raw > 0.01;
              const sensPct = row.sphSens * eased;
              const specPct = row.sphSpec * eased;
              const brPct = row.codeRaw !== undefined ? row.codeRaw * eased : null;
              const isHover = hoveredId === row.id;

              return (
                <div
                  key={row.id}
                  onMouseEnter={() => setHoveredId(row.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => setHoveredId(isHover ? null : row.id)}
                  title={`${row.labelEn}: SPHDB Sens ${row.sphSens}% | Spec ${row.sphSpec}%${row.codeRaw !== undefined ? ` | CODE-test Raw ${row.codeRaw}%` : ""}`}
                  className={`flex flex-col items-center rounded-lg px-0.5 transition-colors cursor-pointer ${
                    isHover
                      ? isLight
                        ? "bg-rose-50/80"
                        : "bg-white/5"
                      : ""
                  }`}
                >
                  {/* Top headline sensitivity value */}
                  <span
                    className={`mb-1 font-mono text-[7.5px] sm:text-[8.5px] font-black tabular-nums ${
                      isLight ? "text-[#be123c]" : "text-rose-300"
                    }`}
                    style={{ opacity: started ? 1 : 0.25 }}
                  >
                    {started ? `${sensPct >= 99.5 ? "100" : sensPct.toFixed(0)}%` : "0%"}
                  </span>

                  {/* Slim side-by-side bars */}
                  <div className="relative h-[150px] sm:h-[168px] w-full flex items-end justify-center gap-[2px] sm:gap-[3px]">
                    {/* Bar 1: SPHDB Hybrid Sensitivity */}
                    <div
                      className="w-[7px] sm:w-[9px] rounded-t-sm relative overflow-hidden"
                      style={{
                        height: `${started ? Math.max(3, sensPct) : 2}%`,
                        background: sensGrad,
                        opacity: started ? 1 : 0.2,
                        boxShadow: eased > 0.35 ? "0 0 10px rgba(244,63,94,0.28)" : "none",
                      }}
                    />
                    {/* Bar 2: Specificity */}
                    <div
                      className="w-[7px] sm:w-[9px] rounded-t-sm relative overflow-hidden"
                      style={{
                        height: `${started ? Math.max(3, specPct) : 2}%`,
                        background: specGrad,
                        opacity: started ? 0.92 : 0.2,
                      }}
                    />
                    {/* Bar 3: CODE-test Brazil Raw AI (when class exists in CODE-test) */}
                    {brPct !== null && (
                      <div
                        className="w-[7px] sm:w-[9px] rounded-t-sm relative overflow-hidden"
                        style={{
                          height: `${started ? Math.max(3, brPct) : 2}%`,
                          background: rawGrad,
                          opacity: started ? 0.9 : 0.2,
                        }}
                      />
                    )}
                  </div>

                  {/* Disease label */}
                  <div
                    dir={isAr ? "rtl" : "ltr"}
                    className="mt-1.5 text-center leading-tight h-[30px] flex flex-col justify-start"
                  >
                    <div className={`text-[7.5px] sm:text-[8.5px] font-bold leading-tight ${isLight ? "text-slate-900" : "text-slate-100"}`}>
                      {isAr ? row.labelAr : row.labelEn}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Compact Real-World Photos Strip (Internal 243) */}
      <div
        className={`mt-2 pt-2 border-t text-[9px] flex flex-wrap items-center justify-between gap-1.5 ${
          isLight ? "border-slate-200 text-slate-700" : "border-white/10 text-slate-300"
        }`}
      >
        <span className="font-bold">
          {isAr ? "صور حقيقية (243):" : "Real Photos (243):"}
        </span>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[8.5px]">
          <span>{isAr ? "صورة" : "Img"} <strong>71.4%</strong></span>
          <span>·</span>
          <span>{isAr ? "+كروت" : "+Cards"} <strong className={isLight ? "text-[#be123c]" : "text-rose-300"}>78.4%</strong></span>
          <span>·</span>
          <span>{isAr ? "حرج" : "Crit"} <strong className={isLight ? "text-[#be123c]" : "text-rose-300"}>80.0%</strong></span>
          <span>·</span>
          <span>{isAr ? "أمان الطبيعي" : "Normal Safe"} <strong className={isLight ? "text-emerald-700" : "text-emerald-300"}>100%</strong></span>
        </div>
      </div>
      <p className={`mt-2 text-[9px] leading-snug ${isLight ? "text-slate-500" : "text-slate-400"}`}>
        {isAr
          ? "مرجع بحثي وتعليمي داخلي على عينات اختبار منشورة — ليس جهازاً طبياً مستقلاً ولا يغني عن تقييم الطبيب المختص."
          : "Internal research benchmark on published test cohorts — educational & clinical reference only, not a standalone medical device."}
      </p>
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
              {isAr ? "تقويم التغطية الإكلينيكية · 37 أساسي / 73 تشخيص" : "Clinical Coverage Calendar · 37 Core / 73 Library"}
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
        <span className="font-mono font-bold text-[#e11d48] dark:text-rose-300">9 Context-Gated · 73 Library</span>
      </div>
    </div>
  );
}
