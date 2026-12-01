"use client";

import React, { useEffect, useRef, useState } from "react";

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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [activePhase, setActivePhase] = useState<"idle" | "s1" | "systole" | "s2" | "diastole" | "murmur">("idle");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 340;
    const H = 56;
    canvas.width = W;
    canvas.height = H;

    const samples = new Float32Array(W);
    const colors = new Uint8Array(W); // 0=base, 1=s1(rose), 2=s2(cyan), 3=murmur(amber), 4=extra(violet)
    let writeIdx = 0;
    let envelope = 0;
    let envColor = 0;
    let murmurDecay = 0;
    let lastEventTs = 0;
    let lastS1Ts = 0;
    let lastS2Ts = 0;
    let raf = 0;

    const draw = (now: number) => {
      // Drain newly fired audio events from HeartControls
      while (phonoQueue.length > 0) {
        const ev = phonoQueue.shift()!;
        if (now - ev.ts > 400) continue;
        lastEventTs = now;
        if (ev.kind === "s1") {
          envelope = Math.max(envelope, 0.95 * ev.intensity);
          envColor = 1;
          lastS1Ts = now;
          setActivePhase("s1");
        } else if (ev.kind === "s2") {
          envelope = Math.max(envelope, 0.78 * ev.intensity);
          envColor = 2;
          lastS2Ts = now;
          setActivePhase("s2");
        } else if (ev.kind === "murmur") {
          murmurDecay = Math.max(murmurDecay, 0.62 * ev.intensity);
          envColor = 3;
          setActivePhase("murmur");
        } else if (ev.kind === "extra") {
          envelope = Math.max(envelope, 0.55 * ev.intensity);
          envColor = 4;
        } else if (ev.kind === "vf") {
          murmurDecay = 0.75;
          envColor = 1;
        }
      }

      // Phase transition indicator between S1 and S2
      if (now - lastEventTs > 110) {
        if (lastS1Ts > lastS2Ts && now - lastS1Ts < 420) {
          setActivePhase(murmurDecay > 0.12 ? "murmur" : "systole");
        } else if (lastS2Ts > lastS1Ts && now - lastS2Ts < 700) {
          setActivePhase(murmurDecay > 0.12 ? "murmur" : "diastole");
        } else {
          setActivePhase("idle");
        }
      }

      // Generate 2 scrolling acoustic samples per frame
      for (let step = 0; step < 2; step++) {
        const noise = (Math.random() * 2 - 1);
        const val = noise * (envelope * 0.95 + murmurDecay * 0.65 + 0.025);
        samples[writeIdx] = val;
        colors[writeIdx] = envelope > 0.18 ? envColor : murmurDecay > 0.12 ? 3 : 0;
        writeIdx = (writeIdx + 1) % W;
        envelope *= 0.84;
        murmurDecay *= 0.94;
      }

      // Render phonocardiogram oscilloscope
      ctx.fillStyle = "#080f1e";
      ctx.fillRect(0, 0, W, H);

      // Subtle clinical grid
      ctx.strokeStyle = "rgba(148,163,184,0.09)";
      ctx.lineWidth = 1;
      for (let x = 0; x < W; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, H / 2);
      ctx.lineTo(W, H / 2);
      ctx.stroke();

      // Draw scrolling acoustic trace
      const mid = H / 2;
      for (let i = 0; i < W; i++) {
        const idx = (writeIdx + i) % W;
        const amp = samples[idx] * (H * 0.44);
        const c = colors[idx];
        ctx.strokeStyle =
          c === 1
            ? "#fb7185" // S1 Rose
            : c === 2
              ? "#38bdf8" // S2 Cyan
              : c === 3
                ? "#fbbf24" // Murmur Amber
                : c === 4
                  ? "#c084fc" // Extra S3/S4 Violet
                  : "rgba(52,211,153,0.45)";
        ctx.beginPath();
        ctx.moveTo(i, mid - Math.abs(amp));
        ctx.lineTo(i, mid + Math.abs(amp));
        ctx.stroke();
      }

      // Bright sweep head
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillRect(W - 2, 4, 2, H - 8);

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [rhythmId]);

  const timing = MURMUR_TIMING_LABEL[rhythmId];

  const pillCls = (active: boolean, activeStyle: string) =>
    `px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border transition-all duration-100 ${
      active ? activeStyle : "border-white/10 bg-white/5 text-slate-400"
    }`;

  return (
    <div className="mt-1.5 rounded-xl border border-[#26324d] bg-[#080f1e] p-2 space-y-1.5">
      <div className="flex items-center justify-between gap-1 text-[9.5px] font-bold">
        <span className="text-cyan-300">
          {isAr ? "مخطط الصوت الحي المتزامن مع ECG (Phonocardiogram)" : "Live ECG-Synced Phonocardiogram"}
        </span>
        <span className={`font-mono text-[9px] ${soundOn ? "text-emerald-400" : "text-slate-400"}`}>
          {soundOn ? (isAr ? "● متزامن صوتياً" : "● AUDIO SYNCED") : (isAr ? "صامت (شغّل الصوت)" : "MUTED")}
        </span>
      </div>

      <canvas ref={canvasRef} className="w-full h-[52px] rounded-lg border border-white/10 block" />

      <div className="flex flex-wrap items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <span className={pillCls(activePhase === "s1", "border-rose-400 bg-rose-500/30 text-rose-100 shadow-[0_0_10px_rgba(251,113,133,0.5)]")}>
            S1 (QRS)
          </span>
          <span className={pillCls(activePhase === "systole", "border-emerald-400/70 bg-emerald-500/20 text-emerald-200")}>
            {isAr ? "انقباض" : "Systole"}
          </span>
          <span className={pillCls(activePhase === "s2", "border-sky-400 bg-sky-500/30 text-sky-100 shadow-[0_0_10px_rgba(56,189,248,0.5)]")}>
            S2 (End-T)
          </span>
          <span className={pillCls(activePhase === "diastole", "border-indigo-400/70 bg-indigo-500/20 text-indigo-200")}>
            {isAr ? "انبساط" : "Diastole"}
          </span>
          <span className={pillCls(activePhase === "murmur", "border-amber-400 bg-amber-500/30 text-amber-100 shadow-[0_0_10px_rgba(251,191,36,0.5)]")}>
            {isAr ? "نفخة" : "Murmur"}
          </span>
        </div>
      </div>

      {timing && (
        <div className="text-[9.5px] text-amber-200/90 font-semibold">
          {isAr ? timing.ar : timing.en}
        </div>
      )}
    </div>
  );
}
