"use client";

import React, { useEffect, useRef, useState } from "react";
import { useUIStore } from "@/stores/uiStore";

export type PhonoEventKind = "s1" | "s2" | "murmur" | "extra" | "vf";

interface PhonoPulse {
  kind: PhonoEventKind;
  intensity: number;
  ts: number;
}

const phonoQueue: PhonoPulse[] = [];

/** Called directly from HeartControls' live audio tick so the phonocardiogram is 100% phase-locked to real WebAudio output. */
export function pushPhonoEvent(kind: PhonoEventKind, intensity = 1.0): void {
  phonoQueue.push({ kind, intensity: Math.max(0.2, Math.min(1.5, intensity)), ts: performance.now() });
  if (phonoQueue.length > 64) phonoQueue.splice(0, phonoQueue.length - 64);
}

interface Props {
  isAr: boolean;
  soundOn: boolean;
  rhythmId: string;
}

const MURMUR_TIMING_LABEL: Record<string, { ar: string; en: string }> = {
  aortic_stenosis: { ar: "نفخة انقباضية متصاعدة-متناقصة (Systolic Ejection)", en: "Crescendo-Decrescendo Systolic Murmur" },
  mitral_regurgitation: { ar: "نفخة شاملة للانقباض (Holosystolic Murmur)", en: "Holosystolic (Pansystolic) Murmur" },
  aortic_regurgitation: { ar: "نفخة انبساطية مبكرة متناقصة (Early Diastolic)", en: "Early Diastolic Decrescendo Murmur" },
  mitral_stenosis: { ar: "صوت انفتاح + قعقعة انبساطية متوسطة (Mid-Diastolic)", en: "Opening Snap + Mid-Diastolic Rumble" },
};

export function LivePhonoSyncBar({ isAr, soundOn, rhythmId }: Props) {
  const theme = useUIStore((s) => s.theme);
  const isLight = theme === "light";
  const isLightRef = useRef(isLight);
  isLightRef.current = isLight;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [activePhase, setActivePhase] = useState<"idle" | "s1" | "systole" | "s2" | "diastole" | "murmur">("idle");
  const phaseRef = useRef<"idle" | "s1" | "systole" | "s2" | "diastole" | "murmur">("idle");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 340;
    const H = 56;
    canvas.width = W;
    canvas.height = H;

    const drawStaticIdle = () => {
      const lightNow = isLightRef.current;
      ctx.fillStyle = lightNow ? "#f8fafc" : "#080f1e";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = lightNow ? "rgba(15,23,42,0.08)" : "rgba(148,163,184,0.09)";
      for (let x = 0; x < W; x += 28) ctx.fillRect(x, 0, 1, H);
      ctx.fillRect(0, H / 2, W, 1);
    };

    const setPhaseSafe = (next: "idle" | "s1" | "systole" | "s2" | "diastole" | "murmur") => {
      if (phaseRef.current !== next) {
        phaseRef.current = next;
        setActivePhase(next);
      }
    };

    if (!soundOn) {
      phonoQueue.length = 0;
      setPhaseSafe("idle");
      drawStaticIdle();
      return;
    }

    const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
    const minFrameMs = isMobile ? 42 : 20; // ~24fps on mobile, ~50fps on desktop
    const stepSamples = isMobile ? 4 : 2;

    const samples = new Float32Array(W);
    const colors = new Uint8Array(W); // 0=base, 1=s1(rose), 2=s2(cyan), 3=murmur(amber), 4=extra(violet)
    let writeIdx = 0;
    let envelope = 0;
    let envColor = 0;
    let murmurDecay = 0;
    let lastEventTs = 0;
    let lastS1Ts = 0;
    let lastS2Ts = 0;
    let lastFrameTs = 0;
    let raf = 0;

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - lastFrameTs < minFrameMs) return;
      lastFrameTs = now;

      // Drain newly fired audio events from HeartControls
      while (phonoQueue.length > 0) {
        const ev = phonoQueue.shift()!;
        if (now - ev.ts > 400) continue;
        lastEventTs = now;
        if (ev.kind === "s1") {
          envelope = Math.max(envelope, 0.95 * ev.intensity);
          envColor = 1;
          lastS1Ts = now;
          setPhaseSafe("s1");
        } else if (ev.kind === "s2") {
          envelope = Math.max(envelope, 0.78 * ev.intensity);
          envColor = 2;
          lastS2Ts = now;
          setPhaseSafe("s2");
        } else if (ev.kind === "murmur") {
          murmurDecay = Math.max(murmurDecay, 0.62 * ev.intensity);
          envColor = 3;
          setPhaseSafe("murmur");
        } else if (ev.kind === "extra") {
          envelope = Math.max(envelope, 0.55 * ev.intensity);
          envColor = 4;
        } else if (ev.kind === "vf") {
          murmurDecay = 0.75;
          envColor = 1;
        }
      }

      if (now - lastEventTs > 110) {
        if (lastS1Ts > lastS2Ts && now - lastS1Ts < 420) {
          setPhaseSafe(murmurDecay > 0.12 ? "murmur" : "systole");
        } else if (lastS2Ts > lastS1Ts && now - lastS2Ts < 700) {
          setPhaseSafe(murmurDecay > 0.12 ? "murmur" : "diastole");
        } else {
          setPhaseSafe("idle");
        }
      }

      for (let step = 0; step < stepSamples; step++) {
        const noise = Math.random() * 2 - 1;
        const val = noise * (envelope * 0.95 + murmurDecay * 0.65 + 0.025);
        samples[writeIdx] = val;
        colors[writeIdx] = envelope > 0.18 ? envColor : murmurDecay > 0.12 ? 3 : 0;
        writeIdx = (writeIdx + 1) % W;
        envelope *= 0.84;
        murmurDecay *= 0.94;
      }

      const lightNow = isLightRef.current;
      ctx.fillStyle = lightNow ? "#f8fafc" : "#080f1e";
      ctx.fillRect(0, 0, W, H);

      // Fast grid via fillRect (zero stroke path overhead)
      ctx.fillStyle = lightNow ? "rgba(15,23,42,0.08)" : "rgba(148,163,184,0.09)";
      for (let x = 0; x < W; x += 28) ctx.fillRect(x, 0, 1, H);
      ctx.fillRect(0, H / 2, W, 1);

      // Fast acoustic trace via fillRect (10x faster than 340 ctx.stroke calls on Android WebView)
      const mid = H / 2;
      const palette = lightNow
        ? ["rgba(5,150,105,0.55)", "#e11d48", "#0284c7", "#d97706", "#9333ea"]
        : ["rgba(52,211,153,0.45)", "#fb7185", "#38bdf8", "#fbbf24", "#c084fc"];
      let lastColor = -1;
      const stride = isMobile ? 2 : 1;
      for (let i = 0; i < W; i += stride) {
        const idx = (writeIdx + i) % W;
        const h = Math.max(1, Math.abs(samples[idx] * (H * 0.44)));
        const c = colors[idx];
        if (c !== lastColor) {
          ctx.fillStyle = palette[c] || palette[0];
          lastColor = c;
        }
        ctx.fillRect(i, mid - h, stride, h * 2);
      }

      ctx.fillStyle = lightNow ? "rgba(15,23,42,0.65)" : "rgba(255,255,255,0.85)";
      ctx.fillRect(W - 2, 4, 2, H - 8);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [rhythmId, soundOn, isLight]);

  const timing = MURMUR_TIMING_LABEL[rhythmId];

  const pillCls = (active: boolean, activeStyle: string) =>
    `px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border transition-all duration-100 ${
      active
        ? activeStyle
        : isLight
          ? "border-slate-300/80 bg-white text-slate-600"
          : "border-white/10 bg-white/5 text-slate-400"
    }`;

  return (
    <div
      className={`mt-1.5 rounded-xl border p-2 space-y-1.5 ${
        isLight
          ? "border-slate-300/80 bg-slate-50/95"
          : "border-[#26324d] bg-[#080f1e]"
      }`}
    >
      <div className="flex items-center justify-between gap-1 text-[9.5px] font-bold">
        <span className={isLight ? "text-sky-700" : "text-cyan-300"}>
          {isAr ? "مخطط الصوت الحي المتزامن مع ECG (Phonocardiogram)" : "Live ECG-Synced Phonocardiogram"}
        </span>
        <span
          className={`font-mono text-[9px] ${
            soundOn
              ? isLight
                ? "text-emerald-700"
                : "text-emerald-400"
              : isLight
                ? "text-slate-600"
                : "text-slate-400"
          }`}
        >
          {soundOn ? (isAr ? "● متزامن صوتياً" : "● AUDIO SYNCED") : (isAr ? "صامت (شغّل الصوت)" : "MUTED")}
        </span>
      </div>

      <canvas
        ref={canvasRef}
        className={`w-full h-[52px] rounded-lg border block ${
          isLight ? "border-slate-300/80" : "border-white/10"
        }`}
      />

      <div className="flex flex-wrap items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <span
            className={pillCls(
              activePhase === "s1",
              isLight
                ? "border-rose-400 bg-rose-100 text-rose-800 shadow-sm"
                : "border-rose-400 bg-rose-500/30 text-rose-100 shadow-[0_0_10px_rgba(251,113,133,0.5)]"
            )}
          >
            S1 (QRS)
          </span>
          <span
            className={pillCls(
              activePhase === "systole",
              isLight
                ? "border-emerald-400 bg-emerald-100 text-emerald-800"
                : "border-emerald-400/70 bg-emerald-500/20 text-emerald-200"
            )}
          >
            {isAr ? "انقباض" : "Systole"}
          </span>
          <span
            className={pillCls(
              activePhase === "s2",
              isLight
                ? "border-sky-400 bg-sky-100 text-sky-800 shadow-sm"
                : "border-sky-400 bg-sky-500/30 text-sky-100 shadow-[0_0_10px_rgba(56,189,248,0.5)]"
            )}
          >
            S2 (End-T)
          </span>
          <span
            className={pillCls(
              activePhase === "diastole",
              isLight
                ? "border-indigo-400 bg-indigo-100 text-indigo-800"
                : "border-indigo-400/70 bg-indigo-500/20 text-indigo-200"
            )}
          >
            {isAr ? "انبساط" : "Diastole"}
          </span>
          <span
            className={pillCls(
              activePhase === "murmur",
              isLight
                ? "border-amber-400 bg-amber-100 text-amber-800 shadow-sm"
                : "border-amber-400 bg-amber-500/30 text-amber-100 shadow-[0_0_10px_rgba(251,191,36,0.5)]"
            )}
          >
            {isAr ? "نفخة" : "Murmur"}
          </span>
        </div>
      </div>

      {timing && (
        <div className={`text-[9.5px] font-semibold ${isLight ? "text-amber-700" : "text-amber-200/90"}`}>
          {isAr ? timing.ar : timing.en}
        </div>
      )}
    </div>
  );
}
