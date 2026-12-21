"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Stethoscope } from "lucide-react";
import { useAtlasLocale } from "@/lib/atlasI18n";
import { useHeartStore } from "@/stores/heartStore";
import { useBreathStore } from "@/stores/breathStore";
import { useUIStore } from "@/stores/uiStore";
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
  type AuscPoint,
  type ChestView,
} from "./auscultationPoints";

export interface SelectedSpotPayload {
  code: string;
  point: AuscPoint;
  isActiveForCondition: boolean;
  chestView: ChestView;
}



const SPOT_LETTER_CODES: Record<string, string> = {
  // Heart (8)
  aortic: "A",
  pulmonic: "P",
  erbs: "E",
  tricuspid: "T",
  mitral: "M",
  axilla: "Ax",
  carotid: "C",
  epigastric: "Ep",
  // Anterior Lungs (9)
  kronig: "K",
  trachea: "Tr",
  r_apex: "RA",
  l_apex: "LA",
  r_mid: "RM",
  l_mid: "LM",
  r_base: "RB",
  l_base: "LB",
  traube: "Tb",
  // Posterior Lungs (9)
  p1: "LU",
  p2: "RU",
  p3: "LI",
  p4: "RI",
  p_tri: "AT",
  p5: "LL",
  p6: "RL",
  p7: "LB",
  p8: "RB",
  // Lateral Lungs (5)
  lat_high: "HA",
  lat_mid: "MA",
  lat_base: "LA",
  lat_traube: "Tb",
  lat_cp: "CP",
};

function getSpotCode(id: string, fallback: string | number): string {
  return SPOT_LETTER_CODES[id] ?? String(fallback);
}

function stripLeadingOrder(label: string): string {
  return label.replace(/^[0-9A-Za-z]+\s*·\s*/, "");
}


const HEART_SOUND_CADENCE: Record<string, { en: string; ar: string }> = {
  normal: { en: "Lub – Dub · Lub – Dub  (Regular S1–S2)", ar: "لوب – دوب · لوب – دوب  (إيقاع منتظم طبيعي)" },
  sinus_tachycardia: { en: "Lub-dub · Lub-dub · Lub-dub  (Rapid regular ~130/min)", ar: "لوب-دوب · لوب-دوب  (سريع ومنتظم ~130/د)" },
  sinus_bradycardia: { en: "Lub – dub ......... Lub – dub  (Slow regular ~45/min)", ar: "لوب – دوب ........ لوب – دوب  (بطيء ومنتظم ~45/د)" },
  av_block_1: { en: "Lub – dub · Lub – dub  (Regular, delayed AV conduction)", ar: "لوب – دوب · لوب – دوب  (منتظم مع إطالة PR)" },
  mobitz_1: { en: "Lub-dub · Lub-dub · Lub-dub ... [dropped beat]", ar: "لوب-دوب · لوب-دوب ... [نبضة ساقطة متكررة]" },
  mobitz_2: { en: "Lub-dub · Lub-dub ... [sudden dropped beat]", ar: "لوب-دوب · لوب-دوب ... [سقوط مفاجئ للنبضة]" },
  av_block_3: { en: "LUB-dub ..... lub-dub ..... LUB-dub  (Slow, variable S1)", ar: "لوب قوي ..... لوب خافت  (بطيء مع تغير شدة S1)" },
  atrial_fibrillation: { en: "Lub-dub .. Lub-dub · Lub-dub ....  (Irregularly irregular)", ar: "لوب-دوب .. لوب-دوب ....  (غير منتظم إطلاقاً)" },
  atrial_flutter: { en: "Lub-dub · Lub-dub · Lub-dub  (Fast regular 2:1 ~150/min)", ar: "لوب-دوب · لوب-دوب  (سريع ومنتظم ~150/د)" },
  premature_ventricular: { en: "Lub-dub · Lub-dub · LUB-dub(early) ..... [pause]", ar: "لوب-دوب · لوب-دوب · نبضة مبكرة ..... [وقفة تعويضية]" },
  ventricular_tachycardia: { en: "Lub-dub-lub-dub-lub-dub  (Very rapid ~170/min)", ar: "لوب-دوب-لوب-دوب  (سريع جداً ~170/د)" },
  ventricular_fibrillation: { en: "Chaotic quivering — No distinct Lub–Dub", ar: "ارتجاف فوضوي — لا يوجد لوب–دوب واضح" },
  asystole: { en: "Flatline — Complete absence of heart sounds", ar: "خط مستقيم — غياب تام لأصوات القلب" },
  aortic_stenosis: { en: "Lub — shhHHHshh — (soft) dub  (Crescendo–decrescendo)", ar: "لوب — شششش (يزيد ويقل) — دوب خافت" },
  mitral_regurgitation: { en: "SHHHHHHHHHH – dub  (Blowing holosystolic, masks S1)", ar: "شششششش متصل يغطي S1 — دوب" },
  aortic_regurgitation: { en: "Lub – dub – SHHhhhaa...  (Early diastolic decrescendo)", ar: "لوب – دوب – ششش هابط بعد S2 مباشرة" },
  mitral_stenosis: { en: "LUB! – dub – (snap) – rrrRRRUMBLE  (Diastolic rumble)", ar: "لوب قوي! – دوب – طقّة – هدر انبساطي منخفض" },
  third_heart_sound: { en: "Lub – dub – ta  (\"Ken-tuck-y\" — S3 after S2)", ar: "لوب – دوب – تا  (\"كين-تاك-ي\" — صوت S3 بعد S2)" },
  fourth_heart_sound: { en: "Ta – lub – dub  (\"Ten-nes-see\" — S4 before S1)", ar: "تا – لوب – دوب  (\"تين-يس-سي\" — صوت S4 قبل S1)" },
};

const BREATH_SOUND_CADENCE: Record<string, { en: string; ar: string }> = {
  quiet: { en: "Shhhh (insp) – sh (early exp)  (Soft vesicular)", ar: "شـشـش ناعم (شهيق) – ش خفيف (أول الزفير)" },
  deep: { en: "Shhhhhh (deep insp) – shhh (exp)  (Amplified vesicular)", ar: "شـشـشـش عميق (شهيق) – شـش (زفير)" },
  bronchial: { en: "HAAAH (insp) — [pause] — HAAAAAH (louder tubular exp)", ar: "هاااه (شهيق) — [وقفة] — هاااااه (زفير أنبوبي أعلى)" },
  asthma_wheeze: { en: "Shh (insp) — weeeeee-eeeeee  (Prolonged musical exp)", ar: "شـش (شهيق) — ويييييه (صفير موسيقي زفيري طويل)" },
  copd_rhonchi: { en: "Shh (insp) — grrrrr-rrrrr  (Low snoring/rattling exp)", ar: "شـش (شهيق) — خـرررر (غطيط/شخير منخفض بالزفير)" },
  stridor: { en: "CREEEEEAK (harsh high insp) — shh (exp)", ar: "صرير شهيقي حاد وعالي — شـش (زفير)" },
  fine_crackles: { en: "Shhh-krr-krr-krr  (Late-inspiratory Velcro pops)", ar: "شـش-كر-كر-كر  (فرقعات ناعمة بنهاية الشهيق كالفيلكرو)" },
  coarse_crackles: { en: "Bub-bl-bl (early insp) — bub-bl (wet exp)", ar: "بق-بق-بق رطب (أول الشهيق والزفير — فقاعات)" },
  cheyne_stokes: { en: "sh → SHH → SHHHH → sh → ... [apnea pause]", ar: "خفيف ← عميق ← خفيف ← ... [توقف تنفس مؤقت]" },
  kussmaul: { en: "HAAAH – HAAAH – HAAAH  (Deep, rapid air hunger)", ar: "هاااه – هاااه – هاااه  (تنفس عميق وسريع جداً)" },
};

export function SoundsSpecimenCanvas({
  mode,
  onSpotSelect,
}: {
  mode: "heart" | "breath";
  onSpotSelect?: (spot: SelectedSpotPayload | null) => void;
}) {
  const { locale } = useAtlasLocale();
  const isAr = locale === "ar";
  const isLight = useUIStore((s) => s.theme === "light");

  const heartRhythm = useHeartStore((s) => s.rhythm);
  const heartEnabled = useHeartStore((s) => s.enabled);
  const breathPattern = useBreathStore((s) => s.pattern);
  const breathEnabled = useBreathStore((s) => s.enabled);

  const [chestView, setChestView] = useState<ChestView>("anterior");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAllSpots, setShowAllSpots] = useState<boolean>(false);

  useEffect(() => {
    setSelectedId(null);
    onSpotSelect?.(null);
  }, [mode, heartRhythm, breathPattern, chestView, onSpotSelect]);

  useEffect(() => {
    ["/holo-chest-heart.webp?v=torso5", "/holo-chest-lungs.webp?v=torso5", "/holo-chest-lungs-post.webp?v=torso5", "/holo-chest-lungs-lat.webp?v=torso5"].forEach((src) => {
      const img = new window.Image();
      img.decoding = "async";
      img.src = src;
    });
  }, []);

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
  const activeCadence = isHeart
    ? HEART_SOUND_CADENCE[heartRhythm]
    : BREATH_SOUND_CADENCE[breathPattern];

  const imageSrc = isHeart
    ? "/holo-chest-heart.webp?v=torso5"
    : chestView === "anterior"
      ? "/holo-chest-lungs.webp?v=torso5"
      : chestView === "posterior"
        ? "/holo-chest-lungs-post.webp?v=torso5"
        : "/holo-chest-lungs-lat.webp?v=torso5";

  const ribNumbers = isHeart ? RIB_NUMBERS_BILATERAL : chestView === "lateral" ? RIB_NUMBERS_LATERAL : chestView === "posterior" ? RIB_NUMBERS_POSTERIOR : RIB_NUMBERS_BILATERAL;
  const seqPoints = points.filter((p) => p.inSequence);

  const LEFT_ANCHOR_X = 20;
  const RIGHT_ANCHOR_X = 80;

  return (
    <div
      className="relative md:fixed md:inset-0 z-10 w-full md:h-screen md:overflow-hidden flex flex-col items-center justify-start px-2.5 pt-2 pb-3 md:pt-[78px] md:pb-3 md:pl-[405px] md:pr-[320px] lg:pl-[445px] lg:pr-[380px] xl:pl-[475px] xl:pr-[410px] select-none"
      style={{
        background: isLight
          ? "radial-gradient(ellipse at 52% 42%, rgba(248, 250, 252, 0.92) 0%, rgba(226, 232, 240, 0.97) 72%)"
          : "radial-gradient(ellipse at 52% 42%, rgba(20, 34, 58, 0.52) 0%, rgba(7, 11, 20, 0.96) 72%)",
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
        <div
          className="flex items-center gap-1.5 px-3 py-1 rounded-full border shadow-sm"
          style={{
            backgroundColor: isLight ? "#ffffff" : "#07090f",
            borderColor: isLight ? "rgba(15, 23, 42, 0.14)" : "rgba(255, 255, 255, 0.16)",
          }}
        >
          <Stethoscope
            className={`w-3.5 h-3.5 shrink-0 ${isHeart ? (isLight ? "text-rose-600" : "text-rose-400") : (isLight ? "text-sky-600" : "text-cyan-400")}`}
          />
          <span
            className="text-[11px] sm:text-xs font-bold tracking-wide"
            style={{ color: isLight ? "#0f172a" : "#ffffff" }}
          >
            {isHeart
              ? isAr
                ? "مواقع السماعة والإشعاعات"
                : "Heart Auscultation & Radiation"
              : isAr
                ? "مواقع فحص الصدر"
                : "Chest Auscultation"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowAllSpots((v) => !v)}
          className="px-2.5 py-1 rounded-full text-[10.5px] sm:text-[11px] font-bold border transition cursor-pointer shadow-sm"
          style={
            showAllSpots
              ? {
                  backgroundColor: isLight ? "#ffffff" : "#0b0e17",
                  color: isLight ? "#0f172a" : "#ffffff",
                  borderColor: isLight ? "rgba(15, 23, 42, 0.18)" : "rgba(255, 255, 255, 0.22)",
                }
              : isHeart
                ? {
                    backgroundColor: isLight ? "#fff1f2" : "rgba(225, 29, 72, 0.22)",
                    color: isLight ? "#be123c" : "#fecdd3",
                    borderColor: isLight ? "rgba(225, 29, 72, 0.35)" : "rgba(251, 113, 133, 0.45)",
                  }
                : {
                    backgroundColor: isLight ? "#f0f9ff" : "rgba(14, 165, 233, 0.22)",
                    color: isLight ? "#0369a1" : "#bae6fd",
                    borderColor: isLight ? "rgba(14, 165, 233, 0.35)" : "rgba(56, 189, 248, 0.45)",
                  }
          }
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
          <div
            className="inline-flex items-center rounded-full border p-0.5 shadow-sm"
            style={{
              backgroundColor: isLight ? "#ffffff" : "#07090f",
              borderColor: isLight ? "rgba(15, 23, 42, 0.14)" : "rgba(255, 255, 255, 0.16)",
            }}
          >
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
                  className="px-2.5 py-0.5 rounded-full text-[10.5px] sm:text-[11px] font-bold transition-colors cursor-pointer border"
                  style={
                    active
                      ? {
                          backgroundColor: isLight ? "#0f172a" : "#ffffff",
                          color: isLight ? "#ffffff" : "#05070c",
                          borderColor: "transparent",
                        }
                      : {
                          backgroundColor: "transparent",
                          color: isLight ? "#475569" : "#94a3b8",
                          borderColor: "transparent",
                        }
                  }
                >
                  {isAr ? v.ar : v.en}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Static Holographic Ribcage + Organ Stage (Organ-Bound Coordinates + Hollow Rings) */}
      <div className="relative w-full max-w-[390px] sm:max-w-[430px] lg:max-w-[450px] aspect-[5/4.5] max-h-[50vh] md:flex-1 md:min-h-0 md:max-h-[48vh] flex items-center justify-center">
        <div
          className="pointer-events-none absolute inset-6 rounded-full opacity-45"
          style={{
            background: isHeart
              ? "radial-gradient(circle, rgba(190,18,60,0.22) 0%, rgba(15,23,42,0.08) 58%, transparent 78%)"
              : "radial-gradient(circle, rgba(56,189,248,0.20) 0%, rgba(15,23,42,0.08) 58%, transparent 78%)",
          }}
        />

        {/* Outer SVG Overlay: Leader Lines from exact Organ-Bound Point to Side Callout Pills */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-20 w-full h-full"
        >
          {points.map((p) => {
            const isActive = p.id === activeId || (isPlaying && pulsingIds.includes(p.id));
            const orgX = ((p.x - 21) / 58) * 100;
            const orgY = ((p.y - 6.8) / 86.4) * 100;
            // Exact invariant mapping from inner h-[94%] aspect-[764/1024] box onto outer aspect-[5/4.5] stage
            const stageX = 18.441 + orgX * 0.63118;
            const stageY = 3.0 + orgY * 0.94;
            const endX = p.labelSide === "left" ? LEFT_ANCHOR_X : RIGHT_ANCHOR_X;
            return (
              <line
                key={`line-${p.id}`}
                x1={stageX}
                y1={stageY}
                x2={endX}
                y2={p.labelY}
                stroke={isActive ? ACCENT_ACTIVE : "rgba(148, 163, 184, 0.28)"}
                strokeWidth={isActive ? "0.55" : "0.3"}
                strokeDasharray={isActive ? undefined : "1.2 1.2"}
              />
            );
          })}
        </svg>

        {/* Exact Aspect-Locked Organ Box (764/1024): Image + Rib Numbers + Hollow Rings locked 1:1 to the Organ */}
        <div className="relative z-10 h-[94%] aspect-[764/1024] shrink-0">
          <img
            src={imageSrc}
            alt={
              isHeart
                ? "Holographic Ribcage and Heart Auscultation"
                : `Holographic Ribcage and Lungs (${chestView})`
            }
            draggable={false}
            decoding="sync"
            loading="eager"
            fetchPriority="high"
            className="pointer-events-none w-full h-full object-contain block"
          />

          {/* Sequence Dotted Path Bound Directly to the Organ */}
          {seqPoints.length >= 2 && (
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 z-10 w-full h-full"
            >
              <polyline
                points={seqPoints
                  .map((p) => {
                    const ox = ((p.x - 21) / 58) * 100;
                    const oy = ((p.y - 6.8) / 86.4) * 100;
                    return `${ox},${oy}`;
                  })
                  .join(" ")}
                fill="none"
                stroke={isHeart ? "rgba(226, 232, 240, 0.34)" : "rgba(56, 189, 248, 0.36)"}
                strokeWidth="0.6"
                strokeDasharray="1.8 1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}

          {/* Rib Numbers Bound Directly to Each Rib on the Organ Image */}
          <div className="pointer-events-none absolute inset-0 z-20">
            {ribNumbers.map((r) => {
              const ly = ((r.y - 6.8) / 86.4) * 100;
              const lx = ((r.leftX - 21) / 58) * 100;
              const rx = ((r.rightX - 21) / 58) * 100;
              return (
                <React.Fragment key={`rib-${chestView}-${r.rib}`}>
                  <span
                    style={{
                      left: `${lx}%`,
                      top: `${ly}%`,
                      color: "#ffffff",
                      textShadow: "0 1px 2px rgba(0,0,0,0.92), 0 0 3px rgba(0,0,0,0.75)",
                    }}
                    className="cb-rib-num absolute -translate-x-1/2 -translate-y-1/2 text-[7px] sm:text-[8px] font-sans font-bold leading-none opacity-90 select-none"
                  >
                    {r.rib}
                  </span>
                  <span
                    style={{
                      left: `${rx}%`,
                      top: `${ly}%`,
                      color: "#ffffff",
                      textShadow: "0 1px 2px rgba(0,0,0,0.92), 0 0 3px rgba(0,0,0,0.75)",
                    }}
                    className="cb-rib-num absolute -translate-x-1/2 -translate-y-1/2 text-[7px] sm:text-[8px] font-sans font-bold leading-none opacity-90 select-none"
                  >
                    {r.rib}
                  </span>
                </React.Fragment>
              );
            })}
          </div>

          {/* Hollow Numbered Auscultation Rings Bound Directly to the Organ */}
          <div className="absolute inset-0 z-30">
            {points.map((pt) => {
              const isSelected = pt.id === activeId;
              const isPulsing = isPlaying && pulsingIds.includes(pt.id);
              const ox = ((pt.x - 21) / 58) * 100;
              const oy = ((pt.y - 6.8) / 86.4) * 100;
              return (
                <button
                  key={pt.id}
                  type="button"
                  onClick={() => { setSelectedId(pt.id); onSpotSelect?.({ code: getSpotCode(pt.id, pt.order), point: pt, isActiveForCondition: pulsingIds.includes(pt.id), chestView }); }}
                  aria-label={isAr ? pt.nameAr : pt.nameEn}
                  style={{ left: `${ox}%`, top: `${oy}%` }}
                  className="group absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer focus:outline-none"
                >
                  {isPulsing && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-2 rounded-full"
                      style={{
                        border: `1.5px solid ${ACCENT_ACTIVE}99`,
                        animation: `cbSpotHalo ${pulseDur} cubic-bezier(0.2, 0.7, 0.3, 1) infinite`,
                        willChange: "transform, opacity",
                      }}
                    />
                  )}
                  <span
                    className="relative flex items-center justify-center rounded-full font-black transition-all duration-150"
                    style={{
                      width: isSelected || isPulsing ? 26 : 21,
                      height: isSelected || isPulsing ? 26 : 21,
                      fontSize: getSpotCode(pt.id, pt.order).length > 1 ? (isSelected || isPulsing ? 9.5 : 8.5) : (isSelected || isPulsing ? 11 : 9.5),
                      background: "transparent",
                      color: isSelected || isPulsing ? "#ffffff" : isLight ? "#0f172a" : "#f1f5f9",
                      border: isSelected || isPulsing
                        ? `2.2px solid ${ACCENT_ACTIVE}`
                        : `1.6px solid ${isLight ? "rgba(51, 65, 85, 0.72)" : "rgba(226, 232, 240, 0.75)"}`,
                      boxShadow:
                        isSelected || isPulsing
                          ? `0 0 10px ${ACCENT_GLOW}, inset 0 0 5px ${ACCENT_GLOW}`
                          : "0 1px 3px rgba(0,0,0,0.45)",
                      textShadow: isLight && !(isSelected || isPulsing)
                        ? "0 0 4px rgba(255,255,255,0.95)"
                        : "0 1px 3px rgba(0,0,0,0.95), 0 0 6px rgba(0,0,0,0.85)",
                      animation: isPulsing
                        ? `cbSpotCore ${pulseDur} ease-in-out infinite`
                        : undefined,
                      willChange: isPulsing ? "transform" : undefined,
                    }}
                  >
                    {getSpotCode(pt.id, pt.order)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Side Callout Pills Anchored to Stage Left / Right Edges */}
        <div className="pointer-events-none absolute inset-0 z-30">
          {points.map((pt) => {
            const isSelected = pt.id === activeId;
            const isPulsing = isPlaying && pulsingIds.includes(pt.id);
            return (
              <button
                key={`pill-${pt.id}`}
                type="button"
                onClick={() => { setSelectedId(pt.id); onSpotSelect?.({ code: getSpotCode(pt.id, pt.order), point: pt, isActiveForCondition: pulsingIds.includes(pt.id), chestView }); }}
                style={{
                  top: `${pt.labelY}%`,
                  ...(pt.labelSide === "left" ? { left: "2px" } : { right: "2px" }),
                  borderColor:
                    isSelected || isPulsing ? `${ACCENT_ACTIVE}99` : "rgba(71, 85, 105, 0.45)",
                }}
                className={`pointer-events-auto absolute -translate-y-1/2 px-2 py-0.5 rounded-md text-[9.5px] sm:text-[10px] font-semibold whitespace-nowrap border transition-colors cursor-pointer backdrop-blur-sm ${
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
                {`${getSpotCode(pt.id, pt.order)} · ${stripLeadingOrder(isAr ? pt.shortAr : pt.shortEn)}`}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Clinical Auscultation Detail Card — Pure White (Light) / Deep Black (Dark) */}
      <div
        dir={isAr ? "rtl" : "ltr"}
        className="shrink-0 mt-1.5 w-full max-w-[440px] md:max-w-[420px] md:max-h-[26vh] flex flex-col rounded-2xl border px-3.5 py-2.5 shadow-xl"
        style={{
          backgroundColor: isLight ? "#ffffff" : "#07090f",
          borderColor: isLight ? "rgba(15, 23, 42, 0.14)" : "rgba(255, 255, 255, 0.14)",
        }}
      >
        <div
          className="shrink-0 flex items-center justify-between gap-2 pb-2 border-b"
          style={{
            borderColor: isLight ? "rgba(15, 23, 42, 0.10)" : "rgba(255, 255, 255, 0.10)",
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="flex items-center justify-center w-6 h-6 rounded-full text-[11px] font-bold text-white shrink-0"
              style={{
                background: `linear-gradient(145deg, ${ACCENT_ACTIVE}, ${isHeart ? "#9f1239" : "#0284c7"})`,
                border: "1px solid rgba(255,255,255,0.35)",
              }}
            >
              {getSpotCode(activeInfo.id, activeInfo.order)}
            </span>
            <div className="min-w-0">
              <div
                className="text-xs sm:text-[13px] font-bold leading-tight truncate"
                style={{ color: isLight ? "#0f172a" : "#ffffff" }}
              >
                {activeInfo.nameEn}
              </div>
              <div
                className="text-[10.5px] font-mono truncate"
                style={{ color: isLight ? "#475569" : "#94a3b8" }}
              >
                {activeInfo.landmarkEn}
              </div>
            </div>
          </div>

          {isBestSelected && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0"
              style={{
                backgroundColor: isLight ? "#f1f5f9" : "#141824",
                color: isLight ? "#0f172a" : "#ffffff",
                borderColor: isLight ? "rgba(15, 23, 42, 0.16)" : "rgba(255, 255, 255, 0.18)",
              }}
            >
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

        <div
          className="mt-2 text-[11.5px] leading-relaxed md:flex-1 md:min-h-0 md:overflow-y-auto md:pr-1"
          style={{ color: isLight ? "#1e293b" : "#e2e8f0" }}
        >
          {activeCadence && (
            <div
              className="mb-1.5 font-mono text-[11px] font-bold tracking-tight"
              style={{ color: isHeart ? (isLight ? "#be123c" : "#fda4af") : (isLight ? "#0369a1" : "#7dd3fc") }}
            >
              {isAr ? `الصوت: ${activeCadence.ar}` : `Sound: ${activeCadence.en}`}
            </div>
          )}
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