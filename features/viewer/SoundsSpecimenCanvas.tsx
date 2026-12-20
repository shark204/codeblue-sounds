"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Stethoscope } from "lucide-react";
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
  // Unified restrained clinical palette (no rainbow neon clutter)
  const ACCENT_ACTIVE = isHeart ? "#e11d48" : "#38bdf8";
  const ACCENT_GLOW = isHeart ? "rgba(225, 29, 72, 0.28)" : "rgba(56, 189, 248, 0.26)";
  const ACCENT_MUTED = "#64748b";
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
          0% { transform: scale3d(1, 1, 1); opacity: 0.82; }
          70% { transform: scale3d(1.9, 1.9, 1); opacity: 0; }
          100% { transform: scale3d(1.9, 1.9, 1); opacity: 0; }
        }
        @keyframes cbSpotCore {
          0%, 100% { transform: scale3d(1, 1, 1); }
          35% { transform: scale3d(1.12, 1.12, 1); }
          65% { transform: scale3d(1, 1, 1); }
        }
        .cb-rib-num,
        [data-theme="light"] .cb-rib-num,
        .light .cb-rib-num,
        .cb-light .cb-rib-num {
          color: #ffffff !important;
          -webkit-text-fill-color: #ffffff !important;
        }
      `}</style>

      {/* Top Header + Chest View Switcher (Anterior / Posterior / Lateral) */}
      <div className="shrink-0 mb-1.5 flex flex-wrap items-center justify-center gap-1.5">
        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-700/60 bg-slate-900/80 shadow-lg">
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
          className={`px-2.5 py-1 rounded-full text-[10.5px] sm:text-[11px] font-bold border transition cursor-pointer ${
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
          <div className="inline-flex items-center rounded-full border border-slate-700/70 bg-slate-900/85 p-0.5 shadow-lg">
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
          className="pointer-events-none absolute inset-6 rounded-full opacity-45"
          style={{
            background: isHeart
              ? "radial-gradient(circle, rgba(190,18,60,0.22) 0%, rgba(15,23,42,0.08) 58%, transparent 78%)"
              : "radial-gradient(circle, rgba(56,189,248,0.20) 0%, rgba(15,23,42,0.08) 58%, transparent 78%)",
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

        />

        {/* SVG Overlay: Sequence Path + Leader Lines */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-20 w-full h-full"
        >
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
                stroke={isActive ? ACCENT_ACTIVE : "rgba(148, 163, 184, 0.28)"}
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
                  color: "#ffffff",
                  textShadow: "0 1px 0 #334155, 0 2px 0 #0f172a, 0 3px 3px rgba(0,0,0,0.85)",
                }}
                className="cb-rib-num absolute -translate-x-1/2 -translate-y-1/2 text-[10px] sm:text-[11px] font-sans font-black tracking-tight select-none"
              >
                {r.rib}
              </span>
              <span
                style={{
                  left: `${r.rightX}%`,
                  top: `${r.y}%`,
                  color: "#ffffff",
                  textShadow: "0 1px 0 #334155, 0 2px 0 #0f172a, 0 3px 3px rgba(0,0,0,0.85)",
                }}
                className="cb-rib-num absolute -translate-x-1/2 -translate-y-1/2 text-[10px] sm:text-[11px] font-sans font-black tracking-tight select-none"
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
                  {/* Subtle clinical halo for active spot only */}
                  {(isSelected || isPulsing) && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute rounded-full transition-all duration-200"
                      style={{
                        inset: -9,
                        background: `radial-gradient(circle, ${ACCENT_GLOW} 0%, transparent 72%)`,
                      }}
                    />
                  )}
                  {isPulsing && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-2 rounded-full"
                      style={{
                        border: `1.5px solid ${ACCENT_ACTIVE}88`,
                        animation: `cbSpotHalo ${pulseDur} cubic-bezier(0.2, 0.7, 0.3, 1) infinite`,
                        willChange: "transform, opacity",
                      }}
                    />
                  )}
                  <span
                    className="relative flex items-center justify-center rounded-full font-bold transition-all duration-150"
                    style={{
                      width: isSelected || isPulsing ? 26 : 21,
                      height: isSelected || isPulsing ? 26 : 21,
                      fontSize: isSelected || isPulsing ? 11 : 9.5,
                      background:
                        isSelected || isPulsing
                          ? `linear-gradient(145deg, ${ACCENT_ACTIVE}, ${isHeart ? "#9f1239" : "#0284c7"})`
                          : "rgba(15, 23, 42, 0.88)",
                      color: isSelected || isPulsing ? "#ffffff" : "#cbd5e1",
                      border: `1.5px solid ${isSelected || isPulsing ? "rgba(255,255,255,0.65)" : "rgba(148,163,184,0.45)"}`,
                      boxShadow:
                        isSelected || isPulsing
                          ? `0 2px 10px ${ACCENT_GLOW}, 0 0 0 1px ${ACCENT_ACTIVE}66`
                          : "0 1px 4px rgba(0,0,0,0.65)",
                      animation: isPulsing
                        ? `cbSpotCore ${pulseDur} ease-in-out infinite`
                        : undefined,
                      willChange: isPulsing ? "transform" : undefined,
                    }}
                  >
                    {pt.order}
                  </span>
                </button>

                {/* Clean Minimal Side Callout Pill */}
                <button
                  type="button"
                  onClick={() => setSelectedId(pt.id)}
                  style={{
                    top: `${pt.labelY}%`,
                    ...(pt.labelSide === "left" ? { left: "2px" } : { right: "2px" }),
                    borderColor:
                      isSelected || isPulsing ? `${ACCENT_ACTIVE}99` : "rgba(71, 85, 105, 0.45)",
                  }}
                  className={`absolute -translate-y-1/2 px-2 py-0.5 rounded-md text-[9.5px] sm:text-[10px] font-semibold whitespace-nowrap border transition-colors cursor-pointer backdrop-blur-sm ${
                    isSelected || isPulsing
                      ? "bg-slate-950/95 text-white shadow-md"
                      : "bg-slate-900/78 text-slate-300 hover:text-white hover:bg-slate-900/92"
                  }`}
                >
                  <span
                    className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle"
                    style={{
                      backgroundColor: isSelected || isPulsing ? ACCENT_ACTIVE : ACCENT_MUTED,
                    }}
                  />
                  {isAr ? pt.shortAr : pt.shortEn}
                </button>
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Bottom Clinical Auscultation Detail Card — Unified, To-The-Point */}
      <div
        dir={isAr ? "rtl" : "ltr"}
        className="shrink-0 mt-1.5 w-full max-w-[440px] md:max-w-[420px] md:max-h-[26vh] flex flex-col rounded-2xl border border-slate-700/50 bg-[#0d1424]/92 px-3.5 py-2.5 shadow-2xl backdrop-blur-md"
      >
        <div className="shrink-0 flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="flex items-center justify-center w-6 h-6 rounded-full text-[11px] font-bold text-white shrink-0"
              style={{
                background: `linear-gradient(145deg, ${ACCENT_ACTIVE}, ${isHeart ? "#9f1239" : "#0284c7"})`,
                border: "1px solid rgba(255,255,255,0.35)",
              }}
            >
              {activeInfo.order}
            </span>
            <div className="min-w-0">
              <div className="text-xs sm:text-[13px] font-bold text-slate-100 leading-tight truncate">
                {activeInfo.nameEn}
              </div>
              <div className="text-[10.5px] text-slate-400 font-mono truncate">
                {activeInfo.landmarkEn}
              </div>
            </div>
          </div>

          {isBestSelected && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800/90 text-slate-200 border border-slate-700/80 shrink-0">
              {isAr
                ? pulsingIds.length > 1
                  ? "مناطق الفحص"
                  : "أفضل نقطة"
                : pulsingIds.length > 1
                  ? "Active Spots"
                  : "Best Spot"}
            </span>
          )}
        </div>

        <div className="mt-2 text-[11.5px] leading-relaxed text-slate-200 md:flex-1 md:min-h-0 md:overflow-y-auto md:pr-1">
          {conditionGuide ? (
            <p>{isAr ? conditionGuide.bedsideAr : conditionGuide.bedsideEn}</p>
          ) : (
            <p>
              {isAr
                ? `${activeInfo.bestHeardAr} — ${activeInfo.positionAr}`
                : `${activeInfo.bestHeardEn} — ${activeInfo.positionEn}`}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}