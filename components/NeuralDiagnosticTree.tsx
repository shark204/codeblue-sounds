"use client";

import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Sparkles, X } from "lucide-react";

interface TreeFruitOutput {
  id: string;
  num: string;
  /** Position on the burgundy neural tree crown (percentage of container) */
  leftPct: number;
  topPct: number;
  floatDelay: string;
  shortAr: string;
  shortEn: string;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  chipsAr: [string, string, string];
  chipsEn: [string, string, string];
}

const TREE_FRUITS: TreeFruitOutput[] = [
  {
    id: "multi-dx",
    num: "01",
    leftPct: 16,
    topPct: 28,
    floatDelay: "0s",
    shortAr: "التشخيص التفريقي",
    shortEn: "Multi-Diagnosis",
    titleAr: "تشخيص تفريقي مرتّب وبوابة يقين",
    titleEn: "Ranked Multi-Diagnosis & Certainty Gate",
    descAr:
      "يغطي 37 كوداً تشخيصياً (45 صيغة سريرية) ويعرض جميع التشخيصات المؤكدة المتزامنة بلا بتر، مع بوابة يقين تحجب أي انطباع ضعيف بدلاً من التخمين.",
    descEn:
      "Covers 37 canonical diagnostic codes (45 clinical forms) displaying all confirmed co-existing findings without truncation, backed by a certainty gate that withholds uncertain outputs instead of guessing.",
    chipsAr: ["37 كوداً تشخيصياً", "تشخيصات متزامنة", "صفر تخمين"],
    chipsEn: ["37 Diagnostic Codes", "Co-Existing Findings", "Zero Guessing"],
  },
  {
    id: "urgency-triage",
    num: "02",
    leftPct: 33,
    topPct: 11,
    floatDelay: "0.7s",
    shortAr: "فرز الخطورة",
    shortEn: "Urgency Triage",
    titleAr: "فرز خطورة رباعي وحراسة الطوارئ",
    titleEn: "4-Tier Urgency Triage & ER Guard",
    descAr:
      "تصنيف واضح (CRITICAL / URGENT / ABNORMAL / NORMAL) مع أولوية STEMI فوق NSTEMI وحماية ضد إنذارات الـ CRITICAL الكاذبة.",
    descEn:
      "Clear four-tier clinical triage (CRITICAL, URGENT, ABNORMAL, NORMAL) enforcing STEMI-over-NSTEMI precedence with strict False-CRITICAL suppression.",
    chipsAr: ["أولوية STEMI", "فرز 4 مستويات", "حماية ضد الإنذار الكاذب"],
    chipsEn: ["STEMI Precedence", "4-Tier Triage", "False-CRITICAL Guard"],
  },
  {
    id: "intervals",
    num: "03",
    leftPct: 53,
    topPct: 5,
    floatDelay: "1.4s",
    shortAr: "القياسات والشبكة",
    shortEn: "Intervals & Grid",
    titleAr: "قياسات معايرة ومصدر كل رقم",
    titleEn: "Calibrated Intervals & Provenance",
    descAr:
      "استخراج ومعايرة HR وPR وQRS وQT/QTc والمحور الكهربائي بدقة مع شبكة grid-consensus-v5 ومراعاة سرعة 25/50 مم/ث ووسم مصدر كل قياس.",
    descEn:
      "Extracts and calibrates HR, PR, QRS, QT/QTc, and frontal axis using grid-consensus-v5 millimeter scaling, 25/50 mm/s verification, and explicit provenance badges for every number.",
    chipsAr: ["HR · PR · QRS · QTc", "grid-consensus-v5", "مصدر كل قياس"],
    chipsEn: ["HR · PR · QRS · QTc", "grid-consensus-v5", "Explicit Provenance"],
  },
  {
    id: "gradcam",
    num: "04",
    leftPct: 76,
    topPct: 12,
    floatDelay: "2.1s",
    shortAr: "خريطة Grad-CAM",
    shortEn: "Grad-CAM Map",
    titleAr: "خريطة التركيز البصري وكشف الفخاخ",
    titleEn: "Visual Grad-CAM & Pitfall Detection",
    descAr:
      "يُظهر أعلى 3 أقطاب مسؤولة عن التشخيص مباشرة فوق ورقة رسم القلب، مع رصد تلقائي لعكس أقطاب الأطراف (LA–RA) والتشابهات المخادعة.",
    descEn:
      "Maps the top-3 culprit leads directly over your ECG tracing via active Grad-CAM while screening for limb-lead reversals (LA–RA) and dangerous mimics.",
    chipsAr: ["أعلى 3 أقطاب", "كشف عكس LA–RA", "تفسير بصري شفاف"],
    chipsEn: ["Top-3 Culprit Leads", "LA–RA Reversal Guard", "Explainable AI"],
  },
  {
    id: "clinical-cards",
    num: "05",
    leftPct: 86,
    topPct: 35,
    floatDelay: "2.8s",
    shortAr: "الكروت التكيفية",
    shortEn: "Clinical Cards",
    titleAr: "بطاقات إكلينيكية تكيفية لحسم المتشابهات",
    titleEn: "Adaptive Scoped Clinical Cards",
    descAr:
      "تفتح فقط عند الحاجة السريرية لدمج الأعراض والعلامات الحيوية وحسم المتشابهات مثل التهاب التامور مقابل STEMI وWellens وفرط البوتاسيوم.",
    descEn:
      "Opens selectively when clinical context matters—fusing vitals and symptoms to resolve look-alikes like Pericarditis vs STEMI, pain-free Wellens, and Hyperkalemia.",
    chipsAr: ["تفتح عند الحاجة", "دمج الأعراض والحيوية", "حسم المتشابهات"],
    chipsEn: ["Scoped Activation", "Vitals & Symptoms", "Mimic Resolution"],
  },
  {
    id: "bedside-plan",
    num: "06",
    leftPct: 14,
    topPct: 50,
    floatDelay: "3.5s",
    shortAr: "خطة التعامل",
    shortEn: "Bedside Plan",
    titleAr: "خطة التعامل والدرر السريرية والتقرير",
    titleEn: "Bedside Plan, Pearls & Slide Export",
    descAr:
      "فحوصات تأكيدية، إجراءات طوارئ فورية، ودرر تعليمية بالعربية والإنجليزية مع إمكانية تصدير شريحة التقرير — بخصوصية تامة بدون تخزين صورك.",
    descEn:
      "Bilingual EN/AR confirmatory investigations, immediate ER actions, focused bedside pearls, and one-click report slide export with 100% in-memory zero-storage privacy.",
    chipsAr: ["عربي وإنجليزي", "تصدير شريحة التقرير", "خصوصية بلا تخزين"],
    chipsEn: ["Bilingual EN/AR", "Report Slide Export", "Zero-Storage Privacy"],
  },
];

export function NeuralDiagnosticTree({
  isAr,
  isLight,
  onLaunchEcg,
}: {
  isAr: boolean;
  isLight: boolean;
  onLaunchEcg?: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const selectedIndex = selectedId ? TREE_FRUITS.findIndex((f) => f.id === selectedId) : -1;
  const activeFruit = selectedIndex >= 0 ? TREE_FRUITS[selectedIndex] : null;

  useEffect(() => {
    if (!selectedId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedId(null);
      else if (e.key === "ArrowRight") {
        setSelectedId(TREE_FRUITS[(selectedIndex + 1) % TREE_FRUITS.length].id);
      } else if (e.key === "ArrowLeft") {
        setSelectedId(TREE_FRUITS[(selectedIndex - 1 + TREE_FRUITS.length) % TREE_FRUITS.length].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, selectedIndex]);

  const maskStyle: React.CSSProperties = {
    WebkitMaskImage: "url('/neural-tree-burgundy.png')",
    maskImage: "url('/neural-tree-burgundy.png')",
    WebkitMaskSize: "contain",
    maskSize: "contain",
    WebkitMaskRepeat: "no-repeat",
    maskRepeat: "no-repeat",
    WebkitMaskPosition: "center",
    maskPosition: "center",
  };

  const stepFruit = (delta: number) => {
    if (selectedIndex < 0) return;
    const nextIdx = (selectedIndex + delta + TREE_FRUITS.length) % TREE_FRUITS.length;
    setSelectedId(TREE_FRUITS[nextIdx].id);
  };

  return (
    <div className="w-full space-y-2.5 select-none">
      <style>{`
        @keyframes cbTreeRootImpulse {
          0% { background-position: 50% 135%; opacity: 0; }
          6% { opacity: 0.95; }
          56% { background-position: 50% -25%; opacity: 0.92; }
          64% { background-position: 50% -45%; opacity: 0; }
          100% { background-position: 50% -45%; opacity: 0; }
        }
        .cb-tree-impulse {
          background-image: linear-gradient(
            to top,
            transparent 0%,
            rgba(190, 18, 60, 0.35) 36%,
            rgba(253, 164, 175, 0.92) 48%,
            rgba(255, 241, 242, 1) 51%,
            rgba(251, 113, 133, 0.85) 55%,
            transparent 70%
          );
          background-size: 100% 340%;
          background-repeat: no-repeat;
          animation: cbTreeRootImpulse 10s cubic-bezier(0.32, 0.04, 0.25, 1) infinite;
        }
        @keyframes cbAppleFloat {
          0%, 100% { transform: translate(-50%, -50%) translateY(0px) scale(1); }
          50% { transform: translate(-50%, -50%) translateY(-4px) scale(1.04); }
        }
        .cb-apple-node {
          animation: cbAppleFloat 4.6s ease-in-out infinite;
        }
        @keyframes cbFruitCardIn {
          from { opacity: 0; transform: translateY(10px) scale(0.97); }
          to { opacity: 1; transform: translateY(0px) scale(1); }
        }
        .cb-fruit-card-in {
          animation: cbFruitCardIn 240ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
      `}</style>

      {/* Eyebrow Headline */}
      <div
        dir={isAr ? "rtl" : "ltr"}
        className={`text-center text-[11px] sm:text-xs md:text-sm font-black leading-snug ${
          isLight ? "text-[#881337]" : "text-[#fda4af]"
        }`}
      >
        {isAr
          ? "ثمار المحرك النهائية — اضغط على أي تفاحة على قمة الشجرة لاستكشاف المخرجات"
          : "The Fruit of the Engine — Tap any glowing apple on the tree crown to explore outputs"}
      </div>

      {/* Clean Majestic Neural Tree Stage with Interactive Glowing Burgundy Apples */}
      <div
        dir="ltr"
        className="relative w-full h-[380px] sm:h-[465px] md:h-[540px] flex items-center justify-center"
        onClick={(e) => {
          if (e.target === e.currentTarget) setSelectedId(null);
        }}
      >
        {/* Ambient Radial Burgundy Glow */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute w-[220px] h-[220px] sm:w-[320px] sm:h-[320px] md:w-[410px] md:h-[410px] rounded-full blur-3xl ${
            isLight ? "bg-[#be123c]/14" : "bg-[#9f1239]/28"
          }`}
        />

        {/* Tree + Apples Anchored Coordinate Box (exact aspect match to /neural-tree-burgundy.png) */}
        <div className="relative h-[345px] w-[290px] sm:h-[430px] sm:w-[360px] md:h-[505px] md:w-[425px] flex items-center justify-center">
          <img
            src="/neural-tree-burgundy.png"
            alt="Code Blue Flowing Burgundy Neural Tree"
            draggable={false}
            className={`pointer-events-none relative h-full w-full object-contain select-none ${
              isLight
                ? "brightness-95 contrast-110 drop-shadow-[0_12px_26px_rgba(136,19,55,0.24)]"
                : "opacity-95 drop-shadow-[0_0_30px_rgba(190,18,60,0.48)]"
            }`}
          />
          <div
            aria-hidden="true"
            style={maskStyle}
            className="cb-tree-impulse pointer-events-none absolute inset-0 mix-blend-screen drop-shadow-[0_0_14px_rgba(251,113,133,0.95)]"
          />

          {/* 6 Interactive Glowing Burgundy Crystal Apples on the Upper Branch Tips */}
          {TREE_FRUITS.map((fruit) => {
            const isSelected = selectedId === fruit.id;
            const isHovered = hoveredId === fruit.id;
            return (
              <button
                key={fruit.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedId(isSelected ? null : fruit.id);
                }}
                onMouseEnter={() => setHoveredId(fruit.id)}
                onMouseLeave={() => setHoveredId(null)}
                aria-label={isAr ? fruit.titleAr : fruit.titleEn}
                aria-expanded={isSelected}
                style={{
                  left: `${fruit.leftPct}%`,
                  top: `${fruit.topPct}%`,
                  animationDelay: fruit.floatDelay,
                }}
                className="cb-apple-node group absolute z-20 flex flex-col items-center cursor-pointer focus:outline-none"
              >
                {/* Luminous Aura Ring behind the Apple */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 rounded-full blur-md transition-all duration-300 ${
                    isSelected
                      ? "bg-[#fb7185]/65 scale-125"
                      : isHovered
                        ? "bg-[#fb7185]/45 scale-115"
                        : "bg-[#be123c]/25 scale-95"
                  }`}
                />
                {/* Crystal Burgundy Apple Asset */}
                <span
                  className={`relative flex items-center justify-center w-11 h-11 sm:w-14 sm:h-14 md:w-16 md:h-16 rounded-full transition-transform duration-300 ${
                    isSelected
                      ? "scale-125 ring-2 ring-[#fda4af]/85 shadow-[0_0_24px_rgba(251,113,133,0.9)]"
                      : "group-hover:scale-115"
                  }`}
                >
                  <img
                    src="/tree-apple-burgundy.png"
                    alt={isAr ? fruit.shortAr : fruit.shortEn}
                    draggable={false}
                    className={`w-full h-full object-contain transition-[filter] duration-300 ${
                      isLight
                        ? "drop-shadow-[0_6px_14px_rgba(136,19,55,0.38)]"
                        : "drop-shadow-[0_0_14px_rgba(251,113,133,0.72)]"
                    }`}
                  />
                  {/* Tiny Crisp Output Index Badge */}
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 sm:w-[18px] sm:h-[18px] rounded-full text-[8px] sm:text-[9px] font-black font-mono flex items-center justify-center border ${
                      isSelected
                        ? "bg-[#ffe4e6] text-[#881337] border-[#fb7185]"
                        : isLight
                          ? "bg-white/95 text-[#881337] border-rose-300 shadow-sm"
                          : "bg-[#1a0710]/90 text-[#fda4af] border-[#fb7185]/55"
                    }`}
                  >
                    {fruit.num}
                  </span>
                </span>

                {/* Compact Floating Label Pill */}
                <span
                  dir={isAr ? "rtl" : "ltr"}
                  className={`mt-1 px-2 py-0.5 rounded-full text-[8.5px] sm:text-[10px] font-extrabold whitespace-nowrap border backdrop-blur-md transition-all duration-200 ${
                    isSelected || isHovered
                      ? isLight
                        ? "bg-[#881337] text-white border-[#881337] shadow-md opacity-100"
                        : "bg-[#2a0a18]/95 text-[#ffe4e6] border-[#fb7185]/70 shadow-[0_0_16px_rgba(251,113,133,0.45)] opacity-100"
                      : isLight
                        ? "bg-white/88 text-[#881337] border-rose-200/90 opacity-90"
                        : "bg-[#14070e]/80 text-rose-100/90 border-rose-400/30 opacity-85"
                  }`}
                >
                  {isAr ? fruit.shortAr : fruit.shortEn}
                </span>
              </button>
            );
          })}
        </div>

        {/* Floating Burgundy Glass Output Card (Appears when an Apple is clicked) */}
        {activeFruit && (
          <div
            dir={isAr ? "rtl" : "ltr"}
            role="dialog"
            aria-label={isAr ? activeFruit.titleAr : activeFruit.titleEn}
            onClick={(e) => e.stopPropagation()}
            className={`cb-fruit-card-in absolute z-30 bottom-2 sm:bottom-4 inset-x-2 sm:inset-x-auto sm:w-[440px] md:w-[470px] rounded-2xl border p-4 sm:p-5 backdrop-blur-2xl ${
              isLight
                ? "bg-white/95 border-[#be123c]/45 text-slate-900 shadow-[0_20px_50px_rgba(136,19,55,0.22)]"
                : "bg-[#190711]/92 border-[#fb7185]/50 text-white shadow-[0_20px_60px_rgba(190,18,60,0.42)]"
            }`}
          >
            {/* Top Row: Mini Apple + Index + Title + Close */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-10 h-10 shrink-0 rounded-xl border p-1 flex items-center justify-center ${
                    isLight
                      ? "bg-rose-50 border-rose-200"
                      : "bg-[#2b0b1a]/80 border-rose-400/40 shadow-[0_0_14px_rgba(251,113,133,0.3)]"
                  }`}
                >
                  <img
                    src="/tree-apple-burgundy.png"
                    alt=""
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div
                    className={`text-[10px] font-black font-mono tracking-wider uppercase ${
                      isLight ? "text-[#be123c]" : "text-[#fda4af]"
                    }`}
                  >
                    {isAr ? `المخرج ${activeFruit.num} من 06` : `OUTPUT ${activeFruit.num} OF 06`}
                  </div>
                  <h3 className="text-sm sm:text-base font-black leading-snug">
                    {isAr ? activeFruit.titleAr : activeFruit.titleEn}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label={isAr ? "إغلاق" : "Close"}
                className={`p-1.5 rounded-xl border transition cursor-pointer shrink-0 ${
                  isLight
                    ? "bg-rose-50 hover:bg-rose-100 border-rose-200 text-[#881337]"
                    : "bg-white/5 hover:bg-rose-950/70 border-rose-400/30 text-rose-200"
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body Description */}
            <p
              className={`mt-2.5 text-xs sm:text-[13px] leading-relaxed ${
                isLight ? "text-slate-600" : "text-slate-200/90"
              }`}
            >
              {isAr ? activeFruit.descAr : activeFruit.descEn}
            </p>

            {/* 3 Crisp Highlight Chips */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(isAr ? activeFruit.chipsAr : activeFruit.chipsEn).map((chip, idx) => (
                <span
                  key={idx}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] sm:text-[11px] font-bold border ${
                    isLight
                      ? "bg-rose-50/90 border-rose-200 text-[#881337]"
                      : "bg-[#881337]/35 border-rose-400/35 text-[#fda4af]"
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#fb7185]" />
                  {chip}
                </span>
              ))}
            </div>

            {/* Bottom Controls: Prev / Next Fruit + Launch CTA */}
            <div className="mt-3.5 pt-2.5 border-t border-rose-400/20 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => stepFruit(-1)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                    isLight
                      ? "bg-slate-50 hover:bg-rose-50 border-slate-200 text-slate-700"
                      : "bg-white/5 hover:bg-rose-950/60 border-rose-400/25 text-rose-100"
                  }`}
                >
                  <ChevronLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                  <span>{isAr ? "السابق" : "Prev"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => stepFruit(1)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                    isLight
                      ? "bg-slate-50 hover:bg-rose-50 border-slate-200 text-slate-700"
                      : "bg-white/5 hover:bg-rose-950/60 border-rose-400/25 text-rose-100"
                  }`}
                >
                  <span>{isAr ? "التالي" : "Next"}</span>
                  <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </button>
              </div>

              {onLaunchEcg && (
                <button
                  type="button"
                  onClick={onLaunchEcg}
                  className="cb-btn-primary px-3 py-1 rounded-xl text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{isAr ? "جرّب المحرك" : "Try Engine"}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Subtle Interactive Hint Bar when no fruit is open */}
      {!activeFruit && (
        <div
          dir={isAr ? "rtl" : "ltr"}
          className={`flex items-center justify-center gap-1.5 text-[10.5px] sm:text-xs font-semibold ${
            isLight ? "text-slate-500" : "text-rose-200/75"
          }`}
        >
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#fb7185] animate-pulse" />
          <span>
            {isAr
              ? "6 ثمار تفاعلية تمثل مخرجات التشخيص — اضغط على أي تفاحة لعرض التفاصيل"
              : "6 interactive outputs perched on the crown — click any apple for details"}
          </span>
        </div>
      )}
    </div>
  );
}
