"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Stethoscope, Info, Sparkles } from "lucide-react";
import { useAtlasLocale } from "@/lib/atlasI18n";
import { useHeartStore } from "@/stores/heartStore";
import { useBreathStore } from "@/stores/breathStore";
import {
  HEART_POINTS,
  LUNG_POINTS_BY_VIEW,
  RIB_NUMBERS_BILATERAL,
  RIB_NUMBERS_POSTERIOR,
  RIB_NUMBERS_LATERAL,
  activeHeartPulseIds,
  activeLungPulseIds,
  pulseDurationSec,
  getConditionAuscultationGuide,
  type ChestView,
} from "./auscultationPoints";

export function SoundsSpecimenCanvas({ mode }: { mode: "heart" | "breath" }) {
  const { locale } = useAtlasLocale();
  const isAr = locale === "ar";

  const heartRhythm = useHeartStore((s) => s.rhythm);
  const heartEnabled = useHeartStore((s) => s.enabled);
  const breathPattern = useBreathStore((s) => s.pattern);
  const breathEnabled = useBreathStore((s) => s.enabled);

  const [chestView, setChestView] = useState<ChestView>("anterior");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAllSpots, setShowAllSpots] = useState<boolean>(false);

  useEffect(() => {
    setSelectedId(null);
  }, [mode, heartRhythm, breathPattern, chestView]);

  const isHeart = mode === "heart";
  const allPoints = isHeart ? HEART_POINTS : LUNG_POINTS_BY_VIEW[chestView];
  const pulsingIds = useMemo(
    () => (isHeart ? activeHeartPulseIds(heartRhythm) : activeLungPulseIds(breathPattern, chestView)),
    [isHeart, heartRhythm, breathPattern, chestView]
  );
  const points = useMemo(() => {
    if (showAllSpots) return allPoints;
    if (pulsingIds.length === 0) return [];
    return allPoints.filter((p) => pulsingIds.includes(p.id));
  }, [allPoints, pulsingIds, showAllSpots]);

  const isPlaying = isHeart ? heartEnabled : breathEnabled;
  const pulseDur = pulseDurationSec(mode, heartRhythm);

  const primaryBestId = pulsingIds[0] ?? points[0]?.id ?? allPoints[0].id;
  const activeId = selectedId ?? primaryBestId;
  const activeInfo = useMemo(
    () => points.find((p) => p.id === activeId) ?? allPoints.find((p) => p.id === activeId) ?? allPoints[0],
    [points, allPoints, activeId]
  );
  const isBestSelected = pulsingIds.includes(activeInfo.id);
  const conditionGuide = useMemo(
    () => getConditionAuscultationGuide(mode, isHeart ? heartRhythm : breathPattern),
    [mode, isHeart, heartRhythm, breathPattern]
  );

  const imageSrc = isHeart
    ? "/holo-chest-heart.webp"
    : chestView === "anterior"
      ? "/holo-chest-lungs.webp"
      : chestView === "posterior"
        ? "/holo-chest-lungs-post.webp"
        : "/holo-chest-lungs-lat.webp";

  const ribNumbers = isHeart ? RIB_NUMBERS_BILATERAL : chestView === "lateral" ? RIB_NUMBERS_LATERAL : chestView === "posterior" ? RIB_NUMBERS_POSTERIOR : RIB_NUMBERS_BILATERAL;
  const seqPoints = points.filter((p) => p.inSequence);

  const LEFT_ANCHOR_X = 20;
  const RIGHT_ANCHOR_X = 80;

  return (
    <div
      className="relative md:fixed md:inset-0 z-10 w-full md:h-screen md:overflow-hidden flex flex-col items-center justify-start px-2.5 pt-2 pb-3 md:pt-[78px] md:pb-3 md:pl-[405px] md:pr-[320px] lg:pl-[445px] lg:pr-[380px] xl:pl-[475px] xl:pr-[410px] select-none"
      style={{
        background:
          "radial-gradient(ellipse at 52% 42%, rgba(20, 34, 58, 0.52) 0%, rgba(7, 11, 20, 0.96) 72%)",
      }}
    >
      {/* Pure CSS Synchronized Ring Pulse (Only on Active Clinical Point Circles, Zero Hologram Motion) */}
      <style>{`
        @keyframes cbSpotHalo {
          0% { transform: scale(1); opacity: 0.85; }
          70% { transform: scale(1.95); opacity: 0; }
          100% { transform: scale(1.95); opacity: 0; }
        }
        @keyframes cbSpotCore {
          0%, 100% { transform: scale(1); }
          35% { transform: scale(1.14); }
          65% { transform: scale(1); }
        }
      `}</style>

      {/* Top Header + Chest View Switcher (Anterior / Posterior / Lateral) */}
      <div className="shrink-0 mb-1.5 flex flex-wrap items-center justify-center gap-1.5">
        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-700/60 bg-slate-900/80 backdrop-blur-md shadow-lg">
          <Stethoscope
            className={`w-3.5 h-3.5 shrink-0 ${isHeart ? "text-rose-400" : "text-cyan-400"}`}
          />
          <span className="text-[11px] sm:text-xs font-bold tracking-wide text-slate-100">
            {isHeart
              ? isAr
                ? "مواقع السماعة والإشعاعات (1–8)"
                : "Heart Auscultation & Radiation (1–8)"
              : isAr
                ? "مواقع فحص الصدر"
                : "Chest Auscultation"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowAllSpots((v) => !v)}
          className={`px-2.5 py-1 rounded-full text-[10.5px] sm:text-[11px] font-bold border backdrop-blur-md transition cursor-pointer ${
            showAllSpots
              ? "bg-slate-800/90 text-slate-200 border-slate-600/70 hover:bg-slate-700/90"
              : isHeart
                ? "bg-rose-500/20 text-rose-200 border-rose-400/45 shadow-sm"
                : "bg-cyan-500/20 text-cyan-200 border-cyan-400/45 shadow-sm"
          }`}
          title={isAr ? "تبديل بين بؤر الحالة فقط أو جميع المواقع التشريحية" : "Toggle between active condition spots only or all landmarks"}
        >
          {showAllSpots
            ? isAr
              ? "إظهار بؤر الحالة فقط"
              : "Focus Condition Spots"
            : isAr
              ? "إظهار كل النقاط"
              : "Show All Spots"}
        </button>

        {!isHeart && (
          <div className="inline-flex items-center rounded-full border border-slate-700/70 bg-slate-900/85 p-0.5 backdrop-blur-md shadow-lg">
            {(
              [
                { id: "anterior", en: "Anterior", ar: "أمامي" },
                { id: "posterior", en: "Posterior", ar: "خلفي" },
                { id: "lateral", en: "Lateral", ar: "جانبي" },
              ] as const
            ).map((v) => {
              const active = chestView === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setChestView(v.id)}
                  className={`px-2.5 py-0.5 rounded-full text-[10.5px] sm:text-[11px] font-bold transition-colors cursor-pointer ${
                    active
                      ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/50 shadow-sm"
                      : "text-slate-400 hover:text-slate-100 border border-transparent"
                  }`}
                >
                  {isAr ? v.ar : v.en}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Static Holographic Ribcage + Organ Stage */}
      <div className="relative w-full max-w-[390px] sm:max-w-[430px] lg:max-w-[450px] aspect-[5/4.5] max-h-[50vh] md:flex-1 md:min-h-0 md:max-h-[48vh] flex items-center justify-center">
        <div
          className="pointer-events-none absolute inset-10 rounded-full blur-3xl opacity-35"
          style={{
            background: isHeart
              ? "radial-gradient(circle, rgba(244,63,94,0.38) 0%, rgba(56,189,248,0.12) 55%, transparent 78%)"
              : "radial-gradient(circle, rgba(34,211,238,0.36) 0%, rgba(16,185,129,0.14) 55%, transparent 78%)",
          }}
        />

        {/* Isolated Holographic Ribcage + Organ (100% Static) */}
        <img
          src={imageSrc}
          alt={
            isHeart
              ? "Holographic Ribcage and Heart Auscultation"
              : `Holographic Ribcage and Lungs (${chestView})`
          }
          draggable={false}
          decoding="async"
          loading="eager"
          className="pointer-events-none relative z-10 h-[94%] w-auto max-w-[56%] sm:max-w-[58%] object-contain"
          style={{
            filter: isHeart
              ? "drop-shadow(0 0 20px rgba(244,63,94,0.22))"
              : "drop-shadow(0 0 20px rgba(34,211,238,0.22))",
          }}
        />

        {/* SVG Overlay: Sequence Path + Leader Lines */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-20 w-full h-full"
        >
          <defs>
            <filter id="cbNeonLine" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="0.65" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {seqPoints.length >= 2 && (
            <polyline
              points={seqPoints.map((p) => `${p.x},${p.y}`).join(" ")}
              fill="none"
              stroke={isHeart ? "rgba(226, 232, 240, 0.30)" : "rgba(56, 189, 248, 0.32)"}
              strokeWidth="0.42"
              strokeDasharray="1.5 1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {points.map((p) => {
            const isActive = p.id === activeId || (isPlaying && pulsingIds.includes(p.id));
            const endX = p.labelSide === "left" ? LEFT_ANCHOR_X : RIGHT_ANCHOR_X;
            return (
              <line
                key={`line-${p.id}`}
                x1={p.x}
                y1={p.y}
                x2={endX}
                y2={p.labelY}
                stroke={isActive ? p.color : "rgba(148, 163, 184, 0.32)"}
                strokeWidth={isActive ? "0.62" : "0.32"}
                strokeDasharray={isActive ? undefined : "1.2 1.2"}
                
              />
            );
          })}
        </svg>

        {/* Matte 3D Embossed White Rib Numbers Centered Directly On Top of Each Rib (Zero Glow) */}
        <div className="pointer-events-none absolute inset-0 z-[25]">
          {ribNumbers.map((r) => (
            <React.Fragment key={`rib-${chestView}-${r.rib}`}>
              <span
                style={{
                  left: `${r.leftX}%`,
                  top: `${r.y}%`,
                  textShadow: "0 1px 0 #334155, 0 2px 0 #0f172a, 0 3px 3px rgba(0,0,0,0.85)",
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 text-[10px] sm:text-[11px] font-sans font-black text-white tracking-tight select-none"
              >
                {r.rib}
              </span>
              <span
                style={{
                  left: `${r.rightX}%`,
                  top: `${r.y}%`,
                  textShadow: "0 1px 0 #334155, 0 2px 0 #0f172a, 0 3px 3px rgba(0,0,0,0.85)",
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 text-[10px] sm:text-[11px] font-sans font-black text-white tracking-tight select-none"
              >
                {r.rib}
              </span>
            </React.Fragment>
          ))}
        </div>

        {/* Translucent Numbered Circles (Synchronized Pulse on Active Audio Spots) + Side Callouts */}
        <div className="absolute inset-0 z-30">
          {points.map((pt) => {
            const isSelected = pt.id === activeId;
            const isPulsing = isPlaying && pulsingIds.includes(pt.id);
            const isRecommended = pulsingIds.includes(pt.id);
            return (
              <React.Fragment key={pt.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(pt.id)}
                  aria-label={isAr ? pt.nameAr : pt.nameEn}
                  style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                  className="group absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer focus:outline-none"
                >
                  {/* Outer diffused misty neon fog */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute rounded-full transition-all duration-200"
                    style={{
                      inset: isSelected || isPulsing ? -11 : -7,
                      background: `radial-gradient(circle, ${pt.color}88 0%, ${pt.color}38 46%, transparent 76%)`,
                      
                    }}
                  />
                  {/* Synchronized expanding misty neon wave when this spot matches the playing sound */}
                  {isPulsing && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-2.5 rounded-full"
                      style={{
                        background: `radial-gradient(circle, transparent 34%, ${pt.color}99 58%, ${pt.color}28 76%, transparent 90%)`,
                        filter: "blur(4px)",
                        animation: `cbSpotHalo ${pulseDur} cubic-bezier(0.2, 0.7, 0.3, 1) infinite`,
                      }}
                    />
                  )}
                  <span
                    className="relative flex items-center justify-center rounded-full font-black transition-all duration-150"
                    style={{
                      width: isSelected || isPulsing ? 29 : 23,
                      height: isSelected || isPulsing ? 29 : 23,
                      fontSize: isSelected || isPulsing ? 11.5 : 10,
                      background:
                        isSelected || isPulsing
                          ? `radial-gradient(circle at 38% 35%, rgba(255,255,255,0.42) 0%, ${pt.color}cc 38%, ${pt.color}55 74%, ${pt.color}14 100%)`
                          : `radial-gradient(circle at 38% 35%, rgba(255,255,255,0.24) 0%, ${pt.color}99 42%, ${pt.color}38 76%, ${pt.color}0d 100%)`,
                      color: "#ffffff",
                      border: `1.5px solid ${pt.color}${isSelected || isPulsing ? "bb" : "66"}`,
                      boxShadow:
                        isSelected || isPulsing
                          ? `0 0 8px rgba(255,255,255,0.55), 0 0 18px ${pt.color}, 0 0 34px ${pt.color}aa, inset 0 0 10px rgba(255,255,255,0.45)`
                          : `0 0 12px ${pt.color}aa, 0 0 22px ${pt.glow}, inset 0 0 6px rgba(255,255,255,0.25)`,
                      textShadow: `0 0 6px ${pt.color}, 0 1px 3px rgba(0,0,0,0.95)`,
                      animation: isPulsing
                        ? `cbSpotCore ${pulseDur} ease-in-out infinite`
                        : undefined,
                    }}
                  >
                    {pt.order}
                  </span>
                </button>

                {/* Non-Overlapping Side Callout Pill */}
                <button
                  type="button"
                  onClick={() => setSelectedId(pt.id)}
                  style={{
                    top: `${pt.labelY}%`,
                    ...(pt.labelSide === "left" ? { left: "2px" } : { right: "2px" }),
                    borderColor:
                      isSelected || isPulsing ? pt.color : "rgba(71, 85, 105, 0.55)",
                    boxShadow:
                      isSelected || isPulsing
                        ? `0 0 10px ${pt.color}99, 0 0 22px ${pt.glow}`
                        : "none",
                  }}
                  className={`absolute -translate-y-1/2 px-1.5 py-0.5 sm:px-2 sm:py-0.5 rounded-md text-[9px] sm:text-[10px] font-bold whitespace-nowrap border backdrop-blur-md transition-colors cursor-pointer ${
                    isSelected || isPulsing
                      ? "bg-slate-950/92 text-white"
                      : "bg-slate-900/72 text-slate-200 hover:text-white hover:bg-slate-900/90"
                  }`}
                >
                  <span
                    className="inline-block w-1.5 h-1.5 rounded-full mr-1 align-middle"
                    style={{ backgroundColor: pt.color, boxShadow: `0 0 7px ${pt.color}` }}
                  />
                  {isAr ? pt.shortAr : pt.shortEn}
                  {isRecommended ? " ★" : ""}
                </button>
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Bottom Clinical Auscultation Detail Card */}
      <div
        dir={isAr ? "rtl" : "ltr"}
        className="shrink-0 mt-1.5 w-full max-w-[440px] md:max-w-[410px] md:max-h-[28vh] flex flex-col rounded-2xl border border-slate-700/60 bg-slate-900/88 backdrop-blur-md px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-2xl"
      >
        <div className="shrink-0 flex items-center justify-between gap-2 mb-1">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="flex items-center justify-center w-6 h-6 rounded-full text-[11px] font-extrabold text-white shrink-0"
              style={{
                background: `radial-gradient(circle at 38% 35%, rgba(255,255,255,0.35) 0%, ${activeInfo.color}cc 45%, ${activeInfo.color}44 82%, transparent 100%)`,
                boxShadow: `0 0 10px ${activeInfo.color}, 0 0 20px ${activeInfo.glow}`,
              }}
            >
              {activeInfo.order}
            </span>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-white leading-tight truncate">
                {isAr ? activeInfo.nameAr : activeInfo.nameEn}
              </div>
              <div className="text-[10.5px] sm:text-[11px] text-slate-400 font-mono truncate">
                {isAr ? activeInfo.landmarkAr : activeInfo.landmarkEn}
              </div>
            </div>
          </div>

          {isBestSelected && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35 shrink-0">
              <Sparkles className="w-3 h-3" />
              {isAr
                ? pulsingIds.length > 1
                  ? "مناطق متزامنة"
                  : "أفضل نقطة"
                : pulsingIds.length > 1
                  ? "Synced Spots"
                  : "Best Spot"}
            </span>
          )}
        </div>

        <div className="mt-1 space-y-1.5 text-[11px] leading-snug md:flex-1 md:min-h-0 md:overflow-y-auto md:pr-1">
          {conditionGuide ? (
            <>
              <div className="flex items-start gap-1.5 text-slate-100 bg-rose-950/35 rounded-lg px-2.5 py-1.5 border border-rose-500/30">
                <Stethoscope className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-rose-300">
                    {isAr ? "وضع السماعة: " : "Stethoscope: "}
                  </span>
                  <span>{isAr ? conditionGuide.stethoscopeAr : conditionGuide.stethoscopeEn}</span>
                </div>
              </div>
              <div className="flex items-start gap-1.5 text-slate-200 bg-slate-800/65 rounded-lg px-2.5 py-1.5 border border-slate-700/55">
                <Info className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-sky-300">
                    {isAr ? "الوضعية والمناورة: " : "Position & Maneuver: "}
                  </span>
                  <span>{isAr ? conditionGuide.maneuverAr : conditionGuide.maneuverEn}</span>
                </div>
              </div>
              <div className="flex items-start gap-1.5 text-slate-200 bg-amber-950/25 rounded-lg px-2.5 py-1.5 border border-amber-500/30">
                <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-amber-300">
                    {isAr ? "الانتشار والمفتاح السريري: " : "Propagation & Key Pearl: "}
                  </span>
                  <span>{isAr ? conditionGuide.propagationAr : conditionGuide.propagationEn}</span>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start gap-1.5 text-slate-200">
                <span className="font-semibold text-rose-300 shrink-0">
                  {isAr ? "الأفضل سماعًا:" : "Best heard:"}
                </span>
                <span>{isAr ? activeInfo.bestHeardAr : activeInfo.bestHeardEn}</span>
              </div>
              <div className="flex items-start gap-1.5 text-slate-300 bg-slate-800/60 rounded-lg px-2.5 py-1.5 border border-slate-700/50">
                <Info className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                <span>{isAr ? activeInfo.positionAr : activeInfo.positionEn}</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}