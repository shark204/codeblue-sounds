'use client';

import { useAtlasLocale } from "@/lib/atlasI18n";
import {
  Minimize2,
  Pause,
  Play,
  Stethoscope,
  Volume2,
  VolumeX,
  Wind,
  X,
} from "lucide-react";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useBreathStore } from "@/stores/breathStore";
import { useSceneStore } from "@/stores/sceneStore";

import { BREATH_NOW } from "./BreathDriver";
import {
  BREATH_GROUPS,
  BREATH_PATTERN_LIST,
  BREATH_PATTERNS,
  type BreathPattern,
  type BreathPatternId,
} from "./breathing";
import { OVERLAY_CHIP, OVERLAY_CHIP_ACTION } from "./overlayChrome";

/**
 * Zero-rerender live Inspiration / Expiration telemetry bar.
 * Updates DOM width and phase text directly via refs inside rAF (~15fps throttle)
 * so the 10-item Breath tree NEVER re-renders during playback on mobile.
 */
const BreathLiveBar = memo(function BreathLiveBar({
  enabled,
  isAr,
}: {
  enabled: boolean;
  isAr: boolean;
}) {
  const labelRef = useRef<HTMLSpanElement | null>(null);
  const pctRef = useRef<HTMLSpanElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let rafId = 0;
    let lastTs = 0;
    let lastPhase: "in" | "out" | null = null;
    let lastPct = -1;

    const inText = isAr
      ? "● شهيق (Inspiration — انقباض الحجاب الحاجز)"
      : "● Inspiration (Diaphragm descent)";
    const outText = isAr
      ? "○ زفير (Expiration — ارتخاء القفص الصدري)"
      : "○ Expiration (Elastic recoil)";

    const tick = (ts: number) => {
      // Throttle DOM updates to ~15fps (every 66ms) — silky smooth and ultra-light on mobile
      if (ts - lastTs >= 66) {
        lastTs = ts;
        const nowPhase: "in" | "out" = BREATH_NOW.inhaling ? "in" : "out";
        const pct = Math.round(Math.max(0, Math.min(1, BREATH_NOW.fill)) * 100);

        if (nowPhase !== lastPhase && labelRef.current) {
          lastPhase = nowPhase;
          labelRef.current.textContent = nowPhase === "in" ? inText : outText;
          labelRef.current.style.color = nowPhase === "in" ? "#d98a96" : "#94a3b8";
        }
        if (Math.abs(pct - lastPct) >= 2) {
          lastPct = pct;
          if (pctRef.current) pctRef.current.textContent = `${pct}%`;
          if (barRef.current) {
            barRef.current.style.transform = `scaleX(${pct / 100})`;
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [enabled, isAr]);

  return (
    <div className="my-2 rounded-xl border border-[#26324d] bg-[#0b1120] p-2">
      <div className="mb-1 flex items-center justify-between text-[9.5px] font-bold">
        <span ref={labelRef} className="text-[#d98a96]">
          {isAr
            ? "● شهيق (Inspiration — انقباض الحجاب الحاجز)"
            : "● Inspiration (Diaphragm descent)"}
        </span>
        <span ref={pctRef} className="font-mono text-[#f1f5f9]">
          0%
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#131c31]">
        <div
          ref={barRef}
          className="h-full w-full origin-left rounded-full bg-[#d98a96] will-change-transform"
          style={{ transform: "scaleX(0)" }}
        />
      </div>
    </div>
  );
});

function formatTwoLineDiseaseLabel(
  candidate: BreathPattern,
  isAr: boolean,
): {
  line1Title: string;
  line1DashSub: string;
  line2Clinical: string;
} {
  const raw = isAr ? candidate.label_ar : candidate.label;
  const parenMatch = raw.match(/^(.*?)\s*\((.*?)\)\s*$/);
  const line1Title = parenMatch ? parenMatch[1]!.trim() : raw.trim();
  const line1DashSub = parenMatch
    ? parenMatch[2]!.trim()
    : candidate.id.replace(/_/g, " ").toUpperCase();
  const siteShort =
    candidate.auscultation_site.split("·")[0]?.trim() ||
    candidate.auscultation_site;
  return {
    line1Title,
    line1DashSub,
    line2Clinical: `${siteShort} — ${candidate.rate}`,
  };
}

/**
 * Memoized Respiratory Pattern Tree ("الشجر").
 * Only re-renders when active patternId or language changes — ZERO re-renders during audio playback.
 */
const BreathPatternTree = memo(function BreathPatternTree({
  activePatternId,
  isAr,
  onSelectPattern,
}: {
  activePatternId: BreathPatternId;
  isAr: boolean;
  onSelectPattern: (candidate: BreathPattern) => void;
}) {
  const grouped = useMemo(
    () =>
      BREATH_GROUPS.map((group, gIdx) => ({
        group,
        accentBar:
          gIdx % 3 === 0
            ? "border-s-[3.5px] border-s-[#c83e4d]"
            : gIdx % 3 === 1
              ? "border-s-[3.5px] border-s-[#2563eb]"
              : "border-s-[3.5px] border-s-[#ca8a04]",
        items: BREATH_PATTERN_LIST.filter((c) => c.group === group).map((c) => ({
          candidate: c,
          formatted: formatTwoLineDiseaseLabel(c, isAr),
        })),
      })).filter((g) => g.items.length > 0),
    [isAr],
  );

  return (
    <div
      role="radiogroup"
      aria-label="Respiratory pattern"
      className="space-y-2 rounded-xl border border-[#26324d] bg-[#0b1120] p-2"
    >
      {grouped.map(({ group, accentBar, items }) => (
        <div key={group} className="space-y-1">
          <p className="px-1 font-mono text-[8.5px] font-medium uppercase tracking-wider text-[#d98a96]">
            {group}
          </p>
          <div className="relative space-y-1.5 ps-3.5 before:absolute before:inset-y-2 before:start-1 before:w-[1.5px] before:bg-gradient-to-b before:from-[#d98a96]/65 before:via-[#3b4d71]/45 before:to-transparent">
            {items.map(({ candidate, formatted }) => {
              const active = candidate.id === activePatternId;
              return (
                <div key={candidate.id} className="relative flex items-center">
                  <svg
                    aria-hidden
                    viewBox="0 0 14 24"
                    className="pointer-events-none absolute -start-3.5 top-1/2 h-5 w-3.5 -translate-y-1/2 overflow-visible"
                  >
                    <path
                      d="M 1 2 C 1 12, 6 12, 13 12"
                      fill="none"
                      stroke={active ? "#d98a96" : "rgba(163, 155, 144, 0.42)"}
                      strokeWidth={active ? "1.6" : "1.15"}
                      strokeLinecap="round"
                    />
                  </svg>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onSelectPattern(candidate)}
                    className={`flex w-full flex-col gap-0.5 rounded-xl border ${accentBar} px-2.5 py-1.5 text-start transition-colors ${
                      active
                        ? "border-[#3b4d71] bg-[#1e293b] text-[#f1f5f9]"
                        : "border-[#26324d] bg-[#131c31]/90 text-[#f1f5f9] hover:border-[#3b4d71] hover:bg-[#1e293b]"
                    }`}
                  >
                    <div className="w-full text-[10px] font-semibold leading-snug text-[#f1f5f9]">
                      <span>{formatted.line1Title}</span>
                      <span className="mx-1 text-[#d98a96]">—</span>
                      <span className="font-mono text-[9px] text-[#d98a96]">
                        {formatted.line1DashSub}
                      </span>
                    </div>
                    <div className="w-full font-mono text-[8.5px] leading-tight text-[#94a3b8]">
                      {formatted.line2Clinical}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
});

const BREATH_CLINICAL_INFO: Record<string, { pitch: string; causes: string; mgmt: string }> = {
  quiet: {
    pitch: "Soft, low-pitched rustling · Inspiratory > Expiratory (no pause)",
    causes: "Healthy normal lung parenchyma and unobstructed airways",
    mgmt: "Normal finding — no intervention needed",
  },
  deep: {
    pitch: "Augmented vesicular breath sounds · Increased tidal volume",
    causes: "Post-exercise hyperpnea, physiological sighing, anxiety",
    mgmt: "Reassurance if physiological; check SpO2 if persistent",
  },
  bronchial: {
    pitch: "Loud, hollow, high-pitched (500–1100 Hz) · Distinct pause between I & E",
    causes: "Lobar pneumonia consolidation, dense pulmonary fibrosis, above pleural effusion",
    mgmt: "CXR/CT confirmation, antibiotics for pneumonia, O2 support",
  },
  asthma_wheeze: {
    pitch: "High-pitched musical polyphonic whistles (380–720 Hz) · Prolonged expiration",
    causes: "Bronchial asthma exacerbation, acute bronchospasm, anaphylaxis",
    mgmt: "Inhaled SABA (Albuterol) + Ipratropium + systemic corticosteroids + O2",
  },
  copd_rhonchi: {
    pitch: "Low-pitched snoring/rattling (140–220 Hz) · Often clears with coughing",
    causes: "Chronic bronchitis (COPD), retained thick bronchial secretions",
    mgmt: "Bronchodilators, airway clearance/mucolytics, smoking cessation, controlled O2",
  },
  stridor: {
    pitch: "Loud monophonic high-pitched crowing (600–850 Hz) · Predominantly inspiratory",
    causes: "Croup, epiglottitis, foreign body aspiration, post-thyroidectomy hematoma, anaphylaxis",
    mgmt: "AIRWAY EMERGENCY — Nebulized epinephrine, IV dexamethasone, heliox, prepare intubation/cricothyrotomy",
  },
  fine_crackles: {
    pitch: "Dry, high-pitched late-inspiratory Velcro pops (750–1400 Hz)",
    causes: "Idiopathic pulmonary fibrosis (IPF), interstitial lung disease, early CHF",
    mgmt: "HRCT chest, pulmonary function tests, antifibrotics / treat underlying ILD",
  },
  coarse_crackles: {
    pitch: "Low-pitched wet bubbling pops (200–450 Hz) · Early inspiration & expiration",
    causes: "Acute pulmonary edema (CHF), bronchiectasis, severe pneumonia",
    mgmt: "Diuretics (Furosemide) + nitrates + NIV if pulmonary edema; antibiotics if infection",
  },
  cheyne_stokes: {
    pitch: "Cyclical waxing-waning depth (crescendo–decrescendo) followed by central apnea",
    causes: "Advanced congestive heart failure, brainstem stroke, raised ICP, high altitude",
    mgmt: "Optimize heart failure GDMT / neuro status; ASV or nocturnal O2 if indicated",
  },
  kussmaul: {
    pitch: "Deep, rapid, labored sighing hyperpnea ('Air Hunger')",
    causes: "Diabetic ketoacidosis (DKA), uremia, lactic acidosis, salicylate/toxic alcohol poisoning",
    mgmt: "Check ABG, BMP, ketones/lactate — Treat DKA (IV fluids + insulin + K+) or underlying acidosis",
  },
};

// Module-level blob URL cache so every breath MP3 opens in <10ms on mobile after initial warm-up
const breathBlobCache = new Map<string, string>();
let warmStarted = false;

function warmBreathAudioCache(): void {
  if (warmStarted || typeof window === "undefined") return;
  warmStarted = true;
  // Fetch all 10 compact MP3s sequentially/lightly in background into memory Blob URLs for instant mobile playback
  const list = BREATH_PATTERN_LIST.map((p) => p.audioSrc);
  const loadNext = (idx: number) => {
    if (idx >= list.length) return;
    const url = list[idx]!;
    if (breathBlobCache.has(url)) {
      loadNext(idx + 1);
      return;
    }
    fetch(url, { cache: "force-cache" })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (blob) {
          breathBlobCache.set(url, URL.createObjectURL(blob));
        }
      })
      .catch(() => {})
      .finally(() => {
        // Yield slightly between fetches so UI stays 100% responsive
        window.setTimeout(() => loadNext(idx + 1), 60);
      });
  };
  loadNext(0);
}

export function BreathControls({ onClose }: { onClose?: () => void } = {}) {
  const { isAr, at } = useAtlasLocale();
  const enabled = useBreathStore((s) => s.enabled);
  const sound = useBreathStore((s) => s.sound);
  const patternId = useBreathStore((s) => s.pattern);
  const toggle = useBreathStore((s) => s.toggle);
  const setSound = useBreathStore((s) => s.setSound);
  const setPattern = useBreathStore((s) => s.setPattern);
  const clearSelection = useSceneStore((s) => s.clearSelection);
  const clearIsolation = useSceneStore((s) => s.clearIsolation);
  const hideAllSystems = useSceneStore((s) => s.hideAllSystems);

  const pattern = BREATH_PATTERNS[patternId] ?? BREATH_PATTERNS.quiet;

  const [panelMinimized, setPanelMinimized] = useState(false);
  const [volumePct, setVolumePct] = useState(100);
  const [muted, setMuted] = useState(false);
  const [clipDuration, setClipDuration] = useState(pattern.audioDuration);

  // Use DOM refs for the timeline slider & time readout so `timeupdate` NEVER re-renders the panel!
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sliderRef = useRef<HTMLInputElement | null>(null);
  const timeReadoutRef = useRef<HTMLSpanElement | null>(null);
  const activeSrcRef = useRef<string>("");

  // Start background Blob caching as soon as Breath mode opens so switching sounds is instantaneous on mobile
  useEffect(() => {
    if (enabled) {
      warmBreathAudioCache();
      setPanelMinimized(false);
      clearSelection();
      setSound(false);
    }
  }, [enabled, clearSelection, setSound]);

  useEffect(() => {
    setClipDuration(pattern.audioDuration);
    if (sliderRef.current) sliderRef.current.value = "0";
    if (timeReadoutRef.current) {
      timeReadoutRef.current.textContent = `0.0s / ${pattern.audioDuration.toFixed(1)}s`;
    }
  }, [pattern.id, pattern.audioDuration]);

  // Helper to play a given audio URL synchronously inside a user tap (keeps mobile WebView audio unlocked & instant)
  const playSourceInstant = useCallback(
    (audioUrl: string) => {
      const el = audioRef.current;
      if (!el) return;
      const resolvedSrc = breathBlobCache.get(audioUrl) ?? audioUrl;
      if (activeSrcRef.current !== resolvedSrc) {
        activeSrcRef.current = resolvedSrc;
        el.src = resolvedSrc;
        el.currentTime = 0;
      }
      el.muted = muted;
      el.volume = muted ? 0 : Math.max(0, Math.min(1, volumePct / 100));
      const p = el.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {});
      }
    },
    [muted, volumePct],
  );

  // Sync audio element when `sound` or `pattern.audioSrc` changes from store
  useEffect(() => {
    const el = audioRef.current;
    if (!enabled || !el) return;
    if (!sound) {
      el.pause();
      return;
    }
    playSourceInstant(pattern.audioSrc);
  }, [enabled, sound, pattern.audioSrc, playSourceInstant]);

  // Keep mute and volume synchronized immediately when adjusted
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.muted = muted;
    el.volume = muted ? 0 : Math.max(0, Math.min(1, volumePct / 100));
  }, [muted, volumePct]);

  // Pause audio cleanly on unmount
  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const handleSelectPattern = useCallback(
    (candidate: BreathPattern) => {
      setPattern(candidate.id);
      if (sliderRef.current) sliderRef.current.value = "0";
      if (timeReadoutRef.current) {
        timeReadoutRef.current.textContent = `0.0s / ${candidate.audioDuration.toFixed(1)}s`;
      }
      // Start audio synchronously inside the tap gesture for instant mobile response
      playSourceInstant(candidate.audioSrc);
      if (!sound) {
        setSound(true);
      }
    },
    [setPattern, playSourceInstant, sound, setSound],
  );

  const handleSeekAudio = (offsetSec: number) => {
    const clamped = Math.max(0, Math.min(clipDuration, offsetSec));
    if (timeReadoutRef.current) {
      timeReadoutRef.current.textContent = `${clamped.toFixed(1)}s / ${clipDuration.toFixed(1)}s`;
    }
    const el = audioRef.current;
    if (el) {
      el.currentTime = clamped;
      if (!sound) {
        setSound(true);
        playSourceInstant(pattern.audioSrc);
      } else {
        void el.play().catch(() => {});
      }
    } else if (!sound) {
      setSound(true);
    }
  };

  const stopAndClose = () => {
    setSound(false);
    audioRef.current?.pause();
    setPanelMinimized(false);
    clearIsolation();
    clearSelection();
    hideAllSystems();
    if (enabled) toggle();
    onClose?.();
  };

  if (!enabled) return null;

  const activeFormatted = formatTwoLineDiseaseLabel(pattern, isAr);
  const breathInfo = BREATH_CLINICAL_INFO[pattern.id] ?? BREATH_CLINICAL_INFO.quiet!;

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="pointer-events-auto w-full flex flex-col items-stretch md:items-start gap-1.5">
      {/* Persistent single HTML5 <audio> element (NO key remount — instant mobile switching) */}
      <audio
        ref={audioRef}
        loop
        preload="auto"
        playsInline
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) {
            const fixed = Number(dur.toFixed(2));
            setClipDuration(fixed);
            if (timeReadoutRef.current) {
              timeReadoutRef.current.textContent = `${e.currentTarget.currentTime.toFixed(1)}s / ${fixed.toFixed(1)}s`;
            }
          }
        }}
        onTimeUpdate={(e) => {
          const cur = e.currentTarget.currentTime;
          const dur = Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0
            ? e.currentTarget.duration
            : clipDuration;
          if (sliderRef.current) {
            sliderRef.current.value = String(Math.min(dur, cur));
          }
          if (timeReadoutRef.current) {
            timeReadoutRef.current.textContent = `${cur.toFixed(1)}s / ${dur.toFixed(1)}s`;
          }
        }}
      />

      {panelMinimized && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPanelMinimized(false)}
            className={`pointer-events-auto flex items-center gap-1 ${OVERLAY_CHIP} ${OVERLAY_CHIP_ACTION}`}
          >
            <span className="inline-flex items-center gap-1">
              <Wind size={12} className="text-[#d98a96]" />
              <span>{at("إظهار نافذة أصوات الصدر والتنفس", "Breath Sounds")}</span>
            </span>
          </button>
          <button
            type="button"
            onClick={stopAndClose}
            className="flex h-6 w-6 items-center justify-center rounded-lg border border-[#26324d] bg-[#131c31] text-xs font-bold text-[#f1f5f9] shadow transition hover:border-[#d98a96]"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {!panelMinimized && (
        <div
          onWheel={(e) => e.stopPropagation()}
          className="cb-ausc-panel pointer-events-auto atlas-scrollbar w-full md:w-[390px] md:max-h-[calc(100dvh-80px)] md:overflow-y-auto md:overscroll-contain rounded-2xl border border-[#26324d] bg-[#131c31] p-3.5 text-[11px] leading-snug text-[#f1f5f9] shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between border-b border-[#26324d] pb-2">
            <span className="font-bold text-[#d98a96]">
              <span className="inline-flex items-center gap-1.5">
                <Wind size={13} className="text-[#d98a96]" />
                <span>
                  {at("أصوات الصدر والتنفس", "Chest & Breath Sounds")} — {pattern.rate}
                </span>
              </span>
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPanelMinimized(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#26324d] bg-[#0f172a] px-2 py-0.5 text-[9.5px] font-bold text-[#94a3b8] transition hover:border-[#3b4d71] hover:text-[#f1f5f9]"
              >
                <Minimize2 size={10} />
                <span>{at("تصغير", "Hide")}</span>
              </button>
              <button
                type="button"
                onClick={stopAndClose}
                className="inline-flex items-center gap-1 rounded-lg border border-[#26324d] bg-[#0f172a] px-2 py-0.5 text-[9.5px] font-bold text-[#f1f5f9] transition hover:border-[#d98a96]"
              >
                <X size={10} />
                <span>{at("إغلاق", "Close")}</span>
              </button>
            </div>
          </div>

          {/* Active Pattern Card */}
          <div className="rounded-xl border border-[#26324d] bg-[#0b1120] p-2.5">
            <p className="text-[11px] font-bold text-[#d98a96]">
              {activeFormatted.line1Title} —{" "}
              <span className="text-[#f1f5f9]">{activeFormatted.line1DashSub}</span>
            </p>
            <p className="mt-0.5 font-mono text-[9.5px] text-[#94a3b8]">
              <span className="inline-flex items-center gap-1">
                <Stethoscope size={11} className="text-[#d98a96]" />
                <span>{activeFormatted.line2Clinical}</span>
              </span>
            </p>
            <p className="mt-1.5 text-[10px] leading-relaxed text-[#f1f5f9]">
              {isAr ? pattern.what_ar : pattern.what}
            </p>
          </div>

          {/* Zero-Rerender Live Inspiration / Expiration Progress Bar */}
          <BreathLiveBar enabled={enabled} isAr={isAr} />

          {/* Dedicated Audio Control Box + Interactive Audio Scrollbar */}
          <div className="my-2 rounded-xl border border-[#26324d] bg-[#0b1120] p-2.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = !sound;
                  if (next) {
                    playSourceInstant(pattern.audioSrc);
                  } else {
                    audioRef.current?.pause();
                  }
                  setSound(next);
                }}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-[10.5px] font-bold transition ${
                  sound
                    ? "border-[#3b4d71] bg-[#1e293b] text-[#f1f5f9]"
                    : "border-[#26324d] bg-[#0f172a] text-[#94a3b8] hover:text-[#f1f5f9]"
                }`}
              >
                {sound ? (
                  <>
                    <Pause size={13} className="shrink-0 text-[#d98a96]" />
                    <span>{at("إيقاف الصوت مؤقتاً", "Pause Breath Sound")}</span>
                  </>
                ) : (
                  <>
                    <Play size={13} className="shrink-0 text-[#d98a96]" />
                    <span>{at("تشغيل صوت السماعة الطبية", "Play Stethoscope Sound")}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextMuted = !muted;
                  setMuted(nextMuted);
                  if (audioRef.current) {
                    audioRef.current.muted = nextMuted;
                    if (!nextMuted) {
                      audioRef.current.volume = Math.max(0, Math.min(1, volumePct / 100));
                    }
                  }
                }}
                title={muted ? at("إلغاء كتم الصوت", "Unmute") : at("كتم الصوت", "Mute")}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition ${
                  muted
                    ? "border-rose-500/50 bg-rose-500/20 text-rose-300"
                    : "border-[#26324d] bg-[#0f172a] text-[#f1f5f9] hover:border-[#3b4d71]"
                }`}
              >
                {muted ? <VolumeX size={14} /> : <Volume2 size={14} className="text-[#d98a96]" />}
              </button>
            </div>

            {/* Interactive Audio Timeline Scrollbar (DOM-updated, zero React rerenders) */}
            <div className="mt-2.5 space-y-1">
              <div className="flex items-center justify-between font-mono text-[9px] text-[#94a3b8]">
                <span>{at("شريط تمرير الصوت (Audio Scrollbar)", "Audio Timeline Scrollbar")}</span>
                <span ref={timeReadoutRef} className="text-[#f1f5f9]">
                  0.0s / {clipDuration.toFixed(1)}s
                </span>
              </div>
              <input
                ref={sliderRef}
                type="range"
                min={0}
                max={clipDuration}
                step={0.1}
                defaultValue={0}
                onChange={(e) => handleSeekAudio(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-[#d98a96]"
              />
            </div>

            {/* Volume Slider */}
            <div className="mt-2 flex items-center gap-2">
              <span className="font-mono text-[9px] text-[#94a3b8]">
                {at("مستوى الصوت:", "Vol:")}
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={muted ? 0 : volumePct}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setVolumePct(v);
                  if (v > 0 && muted) {
                    setMuted(false);
                  }
                  if (audioRef.current) {
                    audioRef.current.muted = v === 0;
                    audioRef.current.volume = Math.max(0, Math.min(1, v / 100));
                  }
                }}
                className="h-1.5 flex-1 cursor-pointer accent-[#d98a96]"
              />
              <span className="w-8 text-end font-mono text-[9px] text-[#f1f5f9]">
                {muted ? "0%" : `${volumePct}%`}
              </span>
            </div>

            {/* Open-License Audio Attribution */}
            <p className="mt-1.5 truncate font-mono text-[8.5px] text-[#64748b]" title={pattern.audioAttribution}>
              {at("مصدر الصوت المجاني:", "Audio License:")} {pattern.audioAttribution}
            </p>
          </div>

          {/* 10 Respiratory Auscultation Patterns (Memoized Tree — Zero Lag) */}
          <div className="mt-2.5">
            <p className="mb-1.5 font-mono text-[9.5px] font-bold text-[#d98a96]">
              {at(
                "أنماط التنفس وأصوات الصدر المرضية (10 حالات):",
                "Respiratory Patterns & Lung Sounds (10 cases):",
              )}
            </p>
            <BreathPatternTree
              activePatternId={pattern.id}
              isAr={isAr}
              onSelectPattern={handleSelectPattern}
            />
          </div>

          <button
            type="button"
            onClick={stopAndClose}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#26324d] bg-[#0f172a] py-1.5 text-[10px] font-bold text-[#f1f5f9] transition hover:border-[#d98a96]"
          >
            <X size={11} className="text-[#d98a96]" />
            <span>{at("إيقاف الصوت والتنفس وإغلاق النافذة", "Stop Breathing & Close")}</span>
          </button>
        </div>
      )}

      {!panelMinimized && (
        <div
          onWheel={(e) => e.stopPropagation()}
          className="cb-ausc-panel pointer-events-auto atlas-scrollbar mt-2 w-full md:mt-0 md:fixed md:right-4 lg:right-12 xl:right-20 md:top-16 md:z-30 md:w-[300px] lg:w-[325px] md:max-h-[calc(100dvh-90px)] md:overflow-y-auto md:overscroll-contain rounded-2xl border border-[#26324d] bg-[#131c31] p-3.5 text-[11px] leading-relaxed text-[#f1f5f9] shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between border-b border-[#26324d] pb-2">
            <span className="font-bold text-[#d98a96]">{at("بطاقة المعلومات السريرية", "Clinical Disease Card")}</span>
            <span className="rounded-md border border-[#d98a96]/40 bg-[#d98a96]/15 px-2 py-0.5 font-mono text-[9px] font-bold text-[#d98a96]">
              {pattern.rate}
            </span>
          </div>
          <p className="text-xs font-black text-[#f1f5f9]">{isAr ? pattern.label_ar : pattern.label}</p>
          <p className="mt-1 text-[10px] text-[#cbd5e1]">{isAr ? pattern.what_ar : pattern.what}</p>
          <div className="mt-2.5 space-y-2 rounded-xl border border-[#26324d] bg-[#0b1120] p-2.5 text-[10px]">
            <div>
              <span className="font-bold text-[#d98a96]">{at("موضع السماعة:", "Auscultation Site:")} </span>
              <span className="text-[#e2e8f0]">{pattern.auscultation_site}</span>
            </div>
            <div>
              <span className="font-bold text-sky-300">{at("الخصائص الصوتية:", "Acoustic Profile:")} </span>
              <span className="text-[#e2e8f0]">{breathInfo.pitch}</span>
            </div>
            <div>
              <span className="font-bold text-amber-300">{at("الأسباب الشائعة:", "Common Causes:")} </span>
              <span className="text-[#e2e8f0]">{breathInfo.causes}</span>
            </div>
            <div>
              <span className="font-bold text-emerald-300">{at("التدبير العلاجي:", "Management:")} </span>
              <span className="text-[#e2e8f0]">{breathInfo.mgmt}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
