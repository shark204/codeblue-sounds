"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  Heart,
  Home,
  Moon,
  Lock,
  Sparkles,
  Stethoscope,
  Sun,
  Wind,
} from "lucide-react";
import { NeuralDiagnosticTree } from "@/components/NeuralDiagnosticTree";
import { CloudDiagnosticFlow } from "@/components/CloudDiagnosticFlow";
import { useHeartStore, startHeartRhythm } from "@/stores/heartStore";
import type { RhythmId } from "@/features/viewer/rhythms";
import { useBreathStore } from "@/stores/breathStore";
import { useUIStore } from "@/stores/uiStore";
import { primeHeartSound } from "@/features/viewer/heartSound";
import { useAtlasLocale } from "@/lib/atlasI18n";

const SoundsSpecimenCanvas = dynamic(
  () => import("@/features/viewer/SoundsSpecimenCanvas").then((m) => m.SoundsSpecimenCanvas),
  { ssr: false }
);
const HeartControls = dynamic(
  () => import("@/features/viewer/HeartControls").then((m) => m.HeartControls),
  { ssr: false }
);
const BreathControls = dynamic(
  () => import("@/features/viewer/BreathControls").then((m) => m.BreathControls),
  { ssr: false }
);
const EcgDiagnosticStudio = dynamic(
  () => import("@/features/ecg/EcgDiagnosticStudio").then((m) => m.EcgDiagnosticStudio),
  { ssr: false }
);

import { AuthHeaderButton, useAppAuth } from "@/components/AuthGate";
import { PricingModal } from "@/components/PricingModal";
import { InstallAppButton } from "@/components/InstallAppButton";


export default function SoundsLabPage() {
  const { user, isAdmin, isPro, openAuthModal, openPricingModal, requireAuth } = useAppAuth();
  const [wsPricingOpen, setWsPricingOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [view, setView] = useState<"landing" | "workspace">("landing");
  const [mode, setMode] = useState<"heart" | "breath" | "ecg-ai">("heart");
  const [ecgMounted, setEcgMounted] = useState(false);
  const [returnToEcg, setReturnToEcg] = useState(false);

  const heartEnabled = useHeartStore((s) => s.enabled);
  const toggleHeart = useHeartStore((s) => s.toggle);
  const setHeartSound = useHeartStore((s) => s.setSound);
  const breathEnabled = useBreathStore((s) => s.enabled);
  const toggleBreath = useBreathStore((s) => s.toggle);
  const setBreathSound = useBreathStore((s) => s.setSound);
  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const { locale, setLocale } = useAtlasLocale();
  const isAr = locale === "ar";
  const isLight = theme === "light";

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    setIsDesktop(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener?.("change", onChange);
    // Defer non-critical background preconnect & desktop GLB warmup until after first paint
    const warm = () => {
      try {
        ["https://www.youtube.com", "https://i.ytimg.com"].forEach((href) => {
          if (!document.querySelector(`link[rel="preconnect"][href="${href}"]`)) {
            const lk = document.createElement("link");
            lk.rel = "preconnect"; lk.href = href; lk.crossOrigin = "anonymous";
            document.head.appendChild(lk);
          }
        });
        if (mq.matches) {
          fetch("/holo-chest-heart.webp", { cache: "force-cache" }).catch(() => {});
          fetch("/holo-chest-lungs.webp", { cache: "force-cache" }).catch(() => {});
        }
      } catch {}
    };
    const idleId = typeof window.requestIdleCallback === "function"
      ? window.requestIdleCallback(warm, { timeout: 1500 })
      : window.setTimeout(warm, 900);
    return () => {
      mq.removeEventListener?.("change", onChange);
      if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idleId as number);
      else window.clearTimeout(idleId as number);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("codeblue_theme", theme);
      localStorage.removeItem("sky:mode-override");
      document.documentElement.dataset.theme = theme;
      document.documentElement.classList.toggle("dark", theme === "dark");
      document.documentElement.classList.toggle("light", theme === "light");
    } catch {}
  }, [theme]);

  useEffect(() => {
    if (view !== "workspace") return;
    const onOpen = () => setWsPricingOpen(true);
    window.addEventListener("codeblue:open-pricing", onOpen);
    return () => window.removeEventListener("codeblue:open-pricing", onOpen);
  }, [view]);

  const handleToggleTheme = () => {
    toggleTheme();
    const next = theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem("codeblue_theme", next);
      document.documentElement.dataset.theme = next;
      document.documentElement.classList.toggle("dark", next === "dark");
    } catch {}
  };

  const launchMode = (target: "heart" | "breath" | "ecg-ai") => {
    requireAuth(() => {
      if (target === "heart" && !isPro) {
        openPricingModal();
        return;
      }
      setHeartSound(false);
      setBreathSound(false);
      if (target === "heart") {
        primeHeartSound();
        if (breathEnabled) toggleBreath();
        if (!heartEnabled) toggleHeart();
      } else if (target === "breath") {
        if (heartEnabled) toggleHeart();
        if (!breathEnabled) toggleBreath();
      } else {
        if (heartEnabled) toggleHeart();
        if (breathEnabled) toggleBreath();
      }
      if (target === "ecg-ai") setEcgMounted(true);
      setReturnToEcg(false);
      setMode(target);
      setView("workspace");
    });
  };

  const handleOpenRhythmFromEcg = (rhythmId: RhythmId) => {
    if (!isPro) {
      openPricingModal();
      return;
    }
    if (breathEnabled) toggleBreath();
    setBreathSound(false);
    // Prime & start rhythm directly inside click handler (zero browser autoplay block)
    startHeartRhythm(rhythmId, true);
    setEcgMounted(true);
    setReturnToEcg(true);
    setMode("heart");
    setView("workspace");
  };

  const handleReturnToEcgResult = () => {
    setHeartSound(false);
    if (heartEnabled) toggleHeart();
    setReturnToEcg(false);
    setMode("ecg-ai");
  };

  if (view === "landing") {
    return (
      <div
        id="cb-landing-scroll"
        dir="ltr"
        style={{ scrollbarWidth: "thin", scrollbarColor: isLight ? "rgba(190,18,60,0.45) transparent" : "rgba(244,63,94,0.5) transparent" }}
        className={`h-[100dvh] w-full overflow-y-scroll overflow-x-hidden bg-transparent flex flex-col [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-rose-500/50 hover:[&::-webkit-scrollbar-thumb]:bg-rose-400/80 ${
          isLight ? "text-slate-900" : "text-slate-100"
        }`}
      >
        <header dir={isAr ? "rtl" : "ltr"} className="shrink-0 mx-2 sm:mx-4 lg:mx-6 mt-2 sm:mt-2.5 cb-glass-pill min-h-[46px] sm:min-h-[54px] px-2 sm:px-4 lg:px-6 py-1.5 flex items-center justify-between gap-1.5 sm:gap-3 z-40 max-w-full overflow-x-clip">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink">
            <img
              src="/icon.png"
              alt="Code Blue"
              className="w-6 h-6 sm:w-7 sm:h-7 shrink-0 rounded-lg sm:rounded-xl border border-rose-500/45 shadow-lg shadow-rose-950/40"
            />
            <div className="leading-tight whitespace-nowrap min-w-0">
              <div className={`font-extrabold text-[11px] sm:text-sm tracking-tight whitespace-nowrap ${isLight ? "text-slate-900" : "text-white"}`}>
                Code Blue
              </div>
              <div className={`hidden sm:block text-[9px] sm:text-[10px] font-mono whitespace-nowrap ${isLight ? "text-[#9f1239]" : "text-[#fb7185]"}`}>
                codeblue-ecg
              </div>
            </div>
          </div>

          <div
            aria-hidden="true"
            className={`hidden xl:flex items-center gap-5 text-xs font-semibold select-none cursor-default ${
              isLight ? "text-slate-500" : "text-slate-300/80"
            }`}
          >
            <span>{isAr ? "أصوات القلب" : "Heart Sounds"}</span>
            <span className="opacity-40">•</span>
            <span>{isAr ? "أصوات التنفس" : "Breath Sounds"}</span>
            <span className="opacity-40">•</span>
            <span>{isAr ? "محرك تشخيص الـ ECG" : "ECG Diagnostic Engine"}</span>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs shrink-0">
            <InstallAppButton isAr={isAr} isLight={isLight} />
            <AuthHeaderButton isAr={isAr} isLight={isLight} onToggleLocale={() => setLocale(isAr ? "en" : "ar")} onToggleTheme={handleToggleTheme} />
            <a
              href="/validations"
              title={isAr ? "التحقق العلمي (STARD-AI)" : "Clinical Validations (STARD-AI)"}
              className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-xl border font-bold whitespace-nowrap shrink-0 transition ${
                isLight
                  ? "bg-emerald-50/90 hover:bg-emerald-100 text-emerald-800 border-emerald-300/80"
                  : "bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border-emerald-400/35"
              }`}
            >
              <span>{isAr ? "التحقق العلمي" : "Validations"}</span>
            </a>
            <button
              type="button"
              disabled
              aria-disabled="true"
              title={isAr ? "بنك الأسئلة — قريباً" : "Main Bank — Soon"}
              aria-label={isAr ? "بنك الأسئلة — قريباً" : "Main Bank — Soon"}
              className={`inline-flex items-center gap-1.5 px-2 lg:px-2.5 py-1 rounded-xl border whitespace-nowrap shrink-0 cursor-not-allowed select-none ${
                isLight
                  ? "bg-slate-100/60 text-slate-500 border-slate-300/60"
                  : "bg-white/[0.04] text-slate-400 border-white/10"
              }`}
            >
              <span className="hidden lg:inline">{isAr ? "بنك الأسئلة" : "Main Bank"}</span>
              <span
                className={`text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md leading-none ${
                  isLight
                    ? "bg-amber-100/90 text-amber-800 border border-amber-300/70"
                    : "bg-amber-500/15 text-amber-300 border border-amber-400/30"
                }`}
              >
                {isAr ? "قريباً" : "Soon"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setLocale(isAr ? "en" : "ar")}
              className={`px-2 sm:px-2.5 py-1 rounded-xl border font-bold transition cursor-pointer shrink-0 ${
                isLight
                  ? "bg-rose-50/90 hover:bg-rose-100 text-[#9f1239] border-rose-300/80"
                  : "bg-rose-950/45 hover:bg-rose-900/55 text-rose-100 border-rose-400/35"
              }`}
            >
              {isAr ? "EN" : "AR"}
            </button>
            <button
              type="button"
              onClick={handleToggleTheme}
              className={`p-1.5 rounded-xl border transition cursor-pointer shrink-0 ${
                isLight
                  ? "bg-slate-100/80 hover:bg-slate-200/80 text-slate-800 border-slate-300/70"
                  : "bg-white/5 hover:bg-white/10 text-slate-200 border-white/10"
              }`}
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </header>

        <main dir={isAr ? "rtl" : "ltr"} className="shrink-0 min-h-[calc(100dvh-78px)] w-full max-w-[1440px] mx-auto px-4 md:px-8 lg:px-10 py-3 flex items-center">
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 items-center gap-4 lg:gap-6 xl:gap-8">
            {/* Start Column: Entry / Launch Controls + Unmodified ECG Monitor Directly Below */}
            <div className="lg:col-span-4 flex flex-col gap-3">
              <div className="space-y-1.5">
                <h1 className={`text-xl sm:text-2xl xl:text-[28px] font-black leading-[1.18] ${isLight ? "text-slate-900" : "text-white"}`}>
                  {isAr ? "منصة أصوات القلب والتنفس ومحرك تشخيص الـ ECG" : "Interactive Heart, Breath Sounds & ECG Engine"}
                </h1>
                <p className={`text-xs sm:text-[13px] leading-relaxed ${isLight ? "text-slate-600" : "text-slate-300"}`}>
                  {isAr ? (
                    <>
                      محاكي تفاعلي ثلاثي الأبعاد لأصوات القلب واللغط القلبي وأصوات الصدر والتنفس، مع{" "}
                      <span className={isLight ? "text-[#9f1239] font-extrabold" : "text-[#fb7185] font-extrabold"}>
                        محرك تشخيص الـ ECG الهجين وكشف الفخاخ السريرية
                      </span>
                    </>
                  ) : (
                    <>
                      Interactive 3D simulator for heart murmurs &amp; clinical breath auscultation, paired with a{" "}
                      <span className={isLight ? "text-[#9f1239] font-extrabold" : "text-[#fb7185] font-extrabold"}>
                        hybrid ECG diagnostic engine &amp; clinical pitfalls detector
                      </span>
                    </>
                  )}
                </p>
                <div className="pt-1 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => launchMode("ecg-ai")}
                    className="cb-btn-primary min-h-[42px] px-4 py-2 rounded-2xl font-black text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    {isAr ? "محرك تشخيص الـ ECG" : "ECG Diagnostic Engine"}
                  </button>
                  <button
                    type="button"
                    onClick={() => launchMode(isPro ? "heart" : "breath")}
                    className={`min-h-[42px] px-4 py-2 rounded-2xl border font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 transition transform hover:scale-[1.02] cursor-pointer ${
                      isLight
                        ? "cb-glass-nested border-rose-400/60 text-[#9f1239] hover:bg-rose-50/90"
                        : "cb-glass-nested border-rose-400/45 text-rose-100 hover:bg-rose-950/45"
                    }`}
                  >
                    <Stethoscope className="w-4 h-4" />
                    {isAr ? "أصوات القلب والتنفس" : "Heart & Breath Sounds"}
                  </button>
                </div>
              </div>

              {/* ECG Monitor with Dual-Theme Ambient Blend & Smooth Anti-Aliased Edges */}
              <div className="hidden lg:flex justify-start pt-1">
                <div className="relative w-full max-w-[310px] sm:max-w-[345px] isolate">
                  {/* Soft Dual-Theme Ambient Backlight */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-5 -z-10 rounded-full blur-2xl transition-opacity duration-300"
                    style={{
                      background: isLight
                        ? "radial-gradient(ellipse at 52% 52%, rgba(14, 116, 144, 0.13) 0%, rgba(159, 18, 57, 0.06) 45%, transparent 72%)"
                        : "radial-gradient(ellipse at 52% 48%, rgba(56, 189, 248, 0.16) 0%, rgba(159, 18, 57, 0.12) 44%, transparent 72%)",
                    }}
                  />
                  {/* Grounded Contact Shadow Under Base */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-1.5 left-5 right-7 -z-10 h-6 rounded-full blur-xl transition-opacity duration-300"
                    style={{
                      background: isLight
                        ? "rgba(15, 23, 42, 0.18)"
                        : "rgba(0, 0, 0, 0.72)",
                    }}
                  />
                  <img
                    src="/hero-ecg-monitor.png"
                    alt="Code Blue ECG Diagnostic Monitor"
                    draggable={false}
                    className="relative z-10 w-full h-auto object-contain select-none pointer-events-none transition-[filter] duration-300"
                    style={{
                      filter: isLight
                        ? "brightness(1.01) contrast(1.02) drop-shadow(0 14px 24px rgba(15, 23, 42, 0.16)) drop-shadow(0 2px 6px rgba(15, 23, 42, 0.08))"
                        : "brightness(0.93) contrast(1.04) saturate(1.04) drop-shadow(0 18px 30px rgba(0, 0, 0, 0.6)) drop-shadow(0 0 18px rgba(56, 189, 248, 0.14))",
                    }}
                  />
                </div>
              </div>
            </div>

            {/* End Column: Custom Flowing Burgundy Neural Tree with Compact Boxes on Both Sides */}
            <div className="lg:col-span-8 flex items-center justify-center">
              <NeuralDiagnosticTree
                isAr={isAr}
                isLight={isLight}
                onLaunchEcg={() => launchMode("ecg-ai")}
              />
            </div>
          </div>
        </main>

        <div dir={isAr ? "rtl" : "ltr"} className="w-full">
        <CloudDiagnosticFlow
          isAr={isAr}
          isLight={isLight}
          onLaunchEcg={() => launchMode("ecg-ai")}
          onLaunchBreath={() => launchMode("breath")}
          onLaunchHeart={() => launchMode("heart")}
        />
        </div>
      </div>
    );
  }

  const isEcgMode = mode === "ecg-ai";

  return (
    <div className={`h-[100dvh] w-screen bg-transparent flex flex-col overflow-hidden ${isLight ? "text-slate-900" : "text-slate-100"}`}>
      <header className="shrink-0 mx-2 sm:mx-5 mt-1.5 sm:mt-2 cb-glass-pill min-h-[44px] sm:min-h-[52px] px-2 sm:px-5 py-1 sm:py-1.5 flex items-center justify-between gap-1.5 sm:gap-2 z-30 max-w-full overflow-x-clip">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setView("landing")}
            className="w-7 h-7 sm:w-8 sm:h-8 shrink-0 rounded-lg bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 hover:bg-emerald-500/25 transition cursor-pointer"
            title={isAr ? "العودة للرئيسية" : "Back to Home"}
          >
            <Home className="w-4 h-4" />
          </button>
          <span className={`font-bold text-[11px] sm:text-sm tracking-tight truncate ${isLight ? "text-slate-900" : "text-white"}`}>
            <span className="hidden sm:inline">Code Blue </span>
            <span className="text-emerald-400">{isEcgMode ? "ECG Engine" : "Sounds Lab"}</span>
          </span>

          {isEcgMode ? (
            <div className="hidden md:inline-flex ms-2 items-center gap-1.5 px-3 py-1 rounded-full bg-rose-950/50 border border-rose-400/40 text-rose-200 text-xs font-bold shrink-0">
              <Sparkles className="w-3.5 h-3.5 text-rose-400" />
              <span>{isAr ? "محرك تشخيص الـ ECG الهجين" : "ECG Diagnostic Engine"}</span>
            </div>
          ) : (
            <div className="hidden md:flex ms-2 items-center p-1 rounded-full cb-glass-nested shrink-0">
              <button
                type="button"
                onClick={() => launchMode("heart")}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  mode === "heart" ? "bg-[#9f1239]/40 text-rose-100 border border-rose-400/50" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Heart className="w-3.5 h-3.5" />
                <span>{isAr ? "أصوات القلب" : "Heart Sounds"}</span>
                {!isPro && (
                  <span className="inline-flex items-center gap-0.5 rounded-md bg-rose-500/25 border border-rose-400/50 px-1.5 py-0.5 text-[9px] font-black text-rose-200">
                    <Lock className="w-2.5 h-2.5" />
                    PRO
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => launchMode("breath")}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  mode === "breath" ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Wind className="w-3.5 h-3.5" />
                <span>{isAr ? "أصوات الصدر والتنفس" : "Chest & Breath"}</span>
              </button>
            </div>
          )}
        </div>

        <nav className="flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs shrink-0">
          {!isEcgMode && (
            <button
              type="button"
              onClick={() => launchMode(mode === "heart" ? "breath" : "heart")}
              className={`md:hidden inline-flex items-center gap-1 px-2 py-1 rounded-lg border font-bold cursor-pointer transition ${
                mode === "heart"
                  ? isLight
                    ? "bg-cyan-100 hover:bg-cyan-200 text-cyan-900 border-cyan-400"
                    : "bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border-cyan-400/50"
                  : isLight
                    ? "bg-rose-100 hover:bg-rose-200 text-[#881337] border-rose-400"
                    : "bg-[#9f1239]/40 hover:bg-[#9f1239]/55 text-rose-100 border-rose-400/50"
              }`}
            >
              {mode === "heart" ? <Wind className="w-3.5 h-3.5" /> : <Heart className="w-3.5 h-3.5" />}
              <span>{mode === "heart" ? (
                isAr ? "أصوات التنفس" : "Breath Sounds"
              ) : (
                <span className="inline-flex items-center gap-1">
                  <span>{isAr ? "أصوات القلب" : "Heart Sounds"}</span>
                  {!isPro && <span className="rounded bg-rose-500/25 px-1 text-[9px] font-black text-rose-200">PRO</span>}
                </span>
              )}</span>
            </button>
          )}
          <a
            href="/validations"
            title={isAr ? "التحقق العلمي (STARD-AI)" : "Clinical Validations (STARD-AI)"}
            className={`hidden sm:inline-flex items-center px-2.5 py-1.5 rounded-lg border font-bold whitespace-nowrap transition ${
              isLight
                ? "bg-emerald-50/90 hover:bg-emerald-100 text-emerald-800 border-emerald-300/80"
                : "bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border-emerald-400/35"
            }`}
          >
            {isAr ? "التحقق العلمي" : "Validations"}
          </a>
          <button
            type="button"
            onClick={() => setLocale(isAr ? "en" : "ar")}
            className={`px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer transition ${isLight ? "bg-white/80 hover:bg-white text-slate-800 border-slate-300/80" : "bg-slate-800/70 hover:bg-slate-700/80 text-slate-200 border-slate-700/60"}`}
          >
            {isAr ? "EN" : "AR"}
          </button>
          <button
            type="button"
            onClick={handleToggleTheme}
            className={`p-1.5 rounded-lg border transition cursor-pointer ${isLight ? "bg-white/80 hover:bg-white text-slate-800 border-slate-300/80" : "bg-slate-800/70 hover:bg-slate-700/80 text-slate-200 border-slate-700/60"}`}
            aria-label="Toggle theme"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </nav>
      </header>

      <main
        className={`relative flex-1 w-full ${
          isEcgMode ? "overflow-hidden" : "overflow-y-auto md:overflow-hidden"
        }`}
      >
        {(isEcgMode || ecgMounted) && (
          <div className={isEcgMode ? "h-full w-full" : "hidden"}>
            <EcgDiagnosticStudio onOpenHeartRhythm={handleOpenRhythmFromEcg} />
          </div>
        )}
        {!isEcgMode && (
          <div className="flex flex-col items-center md:block pb-12 md:pb-0">
            {mode === "heart" && returnToEcg && (
              <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40">
                <button
                  type="button"
                  onClick={handleReturnToEcgResult}
                  className="cb-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-black shadow-2xl cursor-pointer"
                >
                  <span>{isAr ? "← العودة لنتيجة الـ ECG" : "← Back to ECG Result"}</span>
                </button>
              </div>
            )}
            <SoundsSpecimenCanvas mode={mode} />
            <div className="pointer-events-none relative md:fixed md:inset-x-0 md:top-16 md:bottom-3 z-20 w-full flex items-start justify-center md:justify-start px-3 lg:px-12 xl:px-20 mt-1 md:mt-0">
              <div className="pointer-events-none w-full max-w-[380px] md:max-w-[340px]">
                {mode === "heart" ? <HeartControls onClose={() => setView("landing")} /> : <BreathControls onClose={() => setView("landing")} />}
              </div>
            </div>
          </div>
        )}
      </main>
      <PricingModal
        open={wsPricingOpen}
        onClose={() => setWsPricingOpen(false)}
        isAr={isAr}
        isLight={isLight}
        isAdmin={isAdmin}
        userEmail={user?.email || null}
        onRequireLogin={() => openAuthModal("signin")}
      />
    </div>
  );
}
