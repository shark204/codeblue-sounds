"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, Flashlight, Focus, X } from "lucide-react";

interface Props {
  isOpen: boolean;
  isAr: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
}

type ScanState = "searching" | "no_waveform" | "too_dark" | "blurry" | "hold_steady" | "locked";

/**
 * Fast (<12ms) client-side ECG waveform detector on a 240x150 probe frame.
 * Rejects blank white paper, folded paper, blankets, and desks by requiring:
 *  1) Local background-subtracted fine trace ink (ignores dark surroundings & soft shadows)
 *  2) Horizontal projection profile with >= 1 active ECG trace band (supports both 12-lead & single-lead strips)
 *  3) Periodic vertical QRS-like spike peaks along the strip (>=3 if pink/red grid present, >=5 if grayscale)
 */
function detectEcgWaveformInProbe(
  data: Uint8ClampedArray,
  W: number,
  H: number
): {
  meanLuma: number;
  sharpness: number;
  hasWaveform: boolean;
  gray: Uint8ClampedArray;
} {
  const n = W * H;
  const gray = new Uint8ClampedArray(n);
  let sumLuma = 0;
  let pinkPx = 0;
  let lightPaperPx = 0;
  let darkBlockPx = 0;
  let greenTracePx = 0;

  for (let i = 0; i < n; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    gray[i] = lum;
    sumLuma += lum;
    if (lum > 132) lightPaperPx++;
    if (lum < 75) darkBlockPx++;
    if (r - Math.min(g, b) > 16 && lum > 115) pinkPx++;
    if (g - r > 35 && g >= b - 10 && g > 120) greenTracePx++;
  }

  const meanLuma = sumLuma / n;
  const lightPaperRatio = lightPaperPx / n;
  const darkBlockRatio = darkBlockPx / n;
  const pinkRatio = pinkPx / n;
  const greenTraceRatio = greenTracePx / n;

  // Laplacian sharpness variance inside central region
  let lapSum = 0;
  let lapSq = 0;
  let lapCount = 0;
  for (let y = 8; y < H - 8; y += 2) {
    for (let x = 8; x < W - 8; x += 2) {
      const idx = y * W + x;
      const lap = 4 * gray[idx] - gray[idx - 1] - gray[idx + 1] - gray[idx - W] - gray[idx + W];
      lapSum += lap;
      lapSq += lap * lap;
      lapCount++;
    }
  }
  const lapMean = lapSum / Math.max(1, lapCount);
  const sharpness = lapSq / Math.max(1, lapCount) - lapMean * lapMean;

  // Local background-subtracted fine ink mask (radius=6 horizontal window on inner crop)
  const x0 = 12;
  const x1 = W - 12;
  const y0 = 10;
  const y1 = H - 10;
  const innerW = x1 - x0;
  const innerH = y1 - y0;
  const rowInkCount = new Uint16Array(H);
  const colSpikeScore = new Float32Array(W);
  let totalFineInk = 0;

  for (let y = y0; y < y1; y++) {
    const rowOff = y * W;
    // Sliding window sum (width 13) for fast local background estimate
    let winSum = 0;
    for (let k = x0 - 6; k <= x0 + 6; k++) winSum += gray[rowOff + k];
    for (let x = x0; x < x1; x++) {
      if (x > x0) {
        winSum += gray[rowOff + x + 6] - gray[rowOff + x - 7];
      }
      const localBg = winSum / 13;
      const px = gray[rowOff + x];
      // Fine dark ECG ink on light-to-medium paper (ignores dark blankets/shadows & solid blocks)
      if (localBg > 95 && localBg - px > 22) {
        rowInkCount[y]++;
        totalFineInk++;
        // Vertical gradient energy (sharp QRS deflections)
        const vDiff = Math.abs(gray[(y - 1) * W + x] - gray[(y + 1) * W + x]);
        if (vDiff > 18) {
          colSpikeScore[x] += 1 + vDiff / 40;
        }
      }
    }
  }

  const fineInkRatio = totalFineInk / Math.max(1, innerW * innerH);

  // 1) Horizontal Projection Profile: count active trace rows & bands (works for both 12-lead & single-lead)
  let traceRows = 0;
  const bandActive = [false, false, false, false];
  const bandH = Math.floor(innerH / 4);
  for (let y = y0; y < y1; y++) {
    const rRatio = rowInkCount[y] / innerW;
    if (rRatio >= 0.008 && rRatio <= 0.28) {
      traceRows++;
      const bi = Math.min(3, Math.floor((y - y0) / Math.max(1, bandH)));
      bandActive[bi] = true;
    }
  }
  const activeBands = bandActive.filter(Boolean).length;

  // 2) Vertical Spike Periodicity: count well-separated QRS-like spike peaks across X axis
  let maxCol = 0;
  let sumCol = 0;
  for (let x = x0; x < x1; x++) {
    if (colSpikeScore[x] > maxCol) maxCol = colSpikeScore[x];
    sumCol += colSpikeScore[x];
  }
  const meanCol = sumCol / innerW;
  const peakThr = Math.max(3.5, meanCol * 2.1);
  let periodicPeaks = 0;
  let lastPeakX = -99;
  for (let x = x0 + 2; x < x1 - 2; x++) {
    const v = colSpikeScore[x];
    if (
      v >= peakThr &&
      v >= colSpikeScore[x - 1] &&
      v >= colSpikeScore[x + 1] &&
      x - lastPeakX >= 8
    ) {
      periodicPeaks++;
      lastPeakX = x;
    }
  }

  // Pink/red thermal ECG paper gives a confidence bonus, while grayscale/blue/green ECGs
  // are still accepted when they have clear periodic QRS spikes (>=5) + horizontal trace continuity.
  const hasPinkGrid = pinkRatio >= 0.06;
  const minPeaks = hasPinkGrid ? 3 : 5;
  const isPaperEcg =
    lightPaperRatio >= 0.35 &&
    darkBlockRatio <= 0.28 &&
    fineInkRatio >= 0.004 &&
    fineInkRatio <= 0.18 &&
    traceRows >= 8 &&
    activeBands >= 1 &&
    periodicPeaks >= minPeaks;
  const isMonitorEcg =
    greenTraceRatio >= 0.012 &&
    greenTraceRatio <= 0.12 &&
    darkBlockRatio >= 0.40 &&
    traceRows >= 6;
  const hasWaveform = isPaperEcg || isMonitorEcg;

  return { meanLuma, sharpness, hasWaveform, gray };
}

export async function validateEcgImageDataUrl(dataUrl: string): Promise<boolean> {
  if (!dataUrl.startsWith("data:image/") || typeof window === "undefined") return true;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("decode_failed"));
      el.src = dataUrl;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 150;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return true;
    ctx.drawImage(img, 0, 0, 240, 150);
    const d = ctx.getImageData(0, 0, 240, 150).data;
    const n = 240 * 150;
    let lightPaper = 0, darkPx = 0, greenTrace = 0;
    for (let i = 0; i < n; i++) {
      const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum > 120) lightPaper++;
      if (lum < 75) darkPx++;
      if (g - r > 35 && g >= b - 10 && g > 120) greenTrace++;
    }
    const lightRatio = lightPaper / n;
    const darkRatio = darkPx / n;
    const greenRatio = greenTrace / n;
    // Block dark non-ECG photos (e.g. keyboards, desks, night shots) unless a green ECG monitor trace is present
    if (darkRatio > 0.45 && greenRatio < 0.01) return false;
    if (lightRatio < 0.15 && greenRatio < 0.01) return false;
    return true;
  } catch {
    return true;
  }
}

export function EcgSmartCameraModal({ isOpen, isAr, onClose, onCapture }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const prevFrameRef = useRef<Uint8ClampedArray | null>(null);
  const stableHitsRef = useRef<number>(0);
  const capturedRef = useRef<boolean>(false);

  const [scanState, setScanState] = useState<ScanState>("searching");
  const [lockProgress, setLockProgress] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [torchSupported, setTorchSupported] = useState<boolean>(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    prevFrameRef.current = null;
    stableHitsRef.current = 0;
  };

  const captureCurrentFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || capturedRef.current) return;
    capturedRef.current = true;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const cropW = Math.round(vw * 0.90);
    const cropH = Math.min(vh, Math.round(cropW * 0.64));
    const sx = Math.max(0, Math.round((vw - cropW) / 2));
    const sy = Math.max(0, Math.round((vh - cropH) / 2));

    const out = document.createElement("canvas");
    out.width = cropW;
    out.height = cropH;
    const ctx = out.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, cropW, cropH);

    out.toBlob(
      (blob) => {
        stopCamera();
        if (blob) {
          const file = new File([blob], `ecg-smart-scan-${Date.now()}.jpg`, {
            type: "image/jpeg",
          });
          onCapture(file);
        }
        onClose();
      },
      "image/jpeg",
      0.94
    );
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }
    capturedRef.current = false;
    setErrorMsg(null);
    setScanState("searching");
    setLockProgress(0);

    let cancelled = false;
    let timerId: number | null = null;
    const probe = document.createElement("canvas");
    probe.width = 240;
    probe.height = 150;
    const pctx = probe.getContext("2d", { willReadFrequently: true });

    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        const caps = (track.getCapabilities?.() ?? {}) as Record<string, unknown>;
        setTorchSupported(Boolean(caps.torch));

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        timerId = window.setInterval(() => {
          const video = videoRef.current;
          if (!video || video.readyState < 2 || !pctx || capturedRef.current) return;
          const vw = video.videoWidth;
          const vh = video.videoHeight;
          const cw = Math.round(vw * 0.88);
          const ch = Math.min(vh, Math.round(cw * 0.62));
          const sx = Math.round((vw - cw) / 2);
          const sy = Math.round((vh - ch) / 2);
          pctx.drawImage(video, sx, sy, cw, ch, 0, 0, probe.width, probe.height);

          const imgData = pctx.getImageData(0, 0, probe.width, probe.height).data;
          const { meanLuma, sharpness, hasWaveform, gray } = detectEcgWaveformInProbe(
            imgData,
            probe.width,
            probe.height
          );

          // Frame-to-frame stability (hand steadiness)
          let motion = 999;
          const n = gray.length;
          if (prevFrameRef.current) {
            let diff = 0;
            for (let i = 0; i < n; i += 4) {
              diff += Math.abs(gray[i] - prevFrameRef.current[i]);
            }
            motion = diff / (n / 4);
          }
          prevFrameRef.current = gray;

          if (meanLuma < 75) {
            stableHitsRef.current = 0;
            setLockProgress(0);
            setScanState("too_dark");
          } else if (!hasWaveform) {
            stableHitsRef.current = 0;
            setLockProgress(0);
            setScanState("no_waveform");
          } else if (sharpness < 120) {
            stableHitsRef.current = 0;
            setLockProgress(15);
            setScanState("blurry");
          } else if (motion > 7.5) {
            stableHitsRef.current = Math.max(0, stableHitsRef.current - 1);
            setLockProgress(Math.min(60, stableHitsRef.current * 25));
            setScanState("hold_steady");
          } else {
            stableHitsRef.current += 1;
            const pct = Math.min(100, stableHitsRef.current * 34);
            setLockProgress(pct);
            if (stableHitsRef.current >= 3) {
              setScanState("locked");
              captureCurrentFrame();
            } else {
              setScanState("hold_steady");
            }
          }
        }, 220);
      } catch {
        setErrorMsg(
          isAr
            ? "تعذّر فتح الكاميرا — تأكد من السماح بصلاحية الكاميرا في المتصفح."
            : "Camera access denied — please allow camera permissions in your browser."
        );
      }
    };

    void start();
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearInterval(timerId);
      stopCamera();
    };
  }, [isOpen]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // Ignore if device rejects torch toggle
    }
  };

  if (!isOpen) return null;

  const statusText: Record<ScanState, string> = {
    searching: isAr ? "جاري البحث عن تخطيط ECG... وجّه الكاميرا على الورقة" : "Searching for ECG trace — align inside frame",
    no_waveform: isAr ? "لم يتم رصد موجات تخطيط قلب — وجّه الكاميرا على الـ ECG" : "No ECG waveform detected — aim directly at ECG trace",
    too_dark: isAr ? "الإضاءة ضعيفة — شغّل الفلاش أو زوّد النور" : "Too dark — enable flash or add light",
    blurry: isAr ? "الصورة مهزوزة — قرّب أو انتظر التركيز" : "Out of focus — adjust distance",
    hold_steady: isAr ? "تم رصد موجات ECG! ثبّت إيدك..." : "ECG waveform detected! Hold steady...",
    locked: isAr ? "تم التثبيت! جاري الالتقاط..." : "Locked! Capturing...",
  };

  const frameColor =
    scanState === "locked" || scanState === "hold_steady"
      ? "border-emerald-400 shadow-[0_0_28px_rgba(52,211,153,0.45)]"
      : scanState === "blurry" || scanState === "too_dark"
      ? "border-amber-400"
      : "border-rose-500 shadow-[0_0_20px_rgba(244,63,94,0.35)]";

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white">
      <div className="flex items-center justify-between px-4 py-3 bg-slate-950/90 border-b border-white/10">
        <div className="flex items-center gap-2 text-sm font-extrabold">
          <Focus className="w-4 h-4 text-rose-400" />
          <span>{isAr ? "ماسح الـ ECG الذكي (التقاط تلقائي)" : "Smart ECG Auto-Capture Scanner"}</span>
        </div>
        <div className="flex items-center gap-2">
          {torchSupported && (
            <button
              type="button"
              onClick={() => void toggleTorch()}
              className={`p-2 rounded-full border cursor-pointer ${
                torchOn ? "bg-amber-400/25 border-amber-400 text-amber-200" : "bg-white/10 border-white/20 text-white"
              }`}
              aria-label="Toggle Flash"
            >
              <Flashlight className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 cursor-pointer"
            aria-label="Close Scanner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="relative flex-1 flex items-center justify-center overflow-hidden">
        {errorMsg ? (
          <div className="max-w-sm text-center p-6 rounded-2xl bg-slate-900 border border-rose-500/40 text-sm text-rose-200">
            {errorMsg}
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-4">
              <div
                className={`relative w-[90%] max-w-[640px] aspect-[16/10] rounded-2xl border-2 transition-all duration-200 ${frameColor}`}
              >
                <span className="absolute -top-1 -start-1 w-7 h-7 border-t-4 border-s-4 border-white rounded-tl-xl" />
                <span className="absolute -top-1 -end-1 w-7 h-7 border-t-4 border-e-4 border-white rounded-tr-xl" />
                <span className="absolute -bottom-1 -start-1 w-7 h-7 border-b-4 border-s-4 border-white rounded-bl-xl" />
                <span className="absolute -bottom-1 -end-1 w-7 h-7 border-b-4 border-e-4 border-white rounded-br-xl" />
              </div>

              <div className="mt-4 flex flex-col items-center gap-2">
                <div className="inline-flex items-center gap-2 rounded-full bg-black/75 border border-white/20 px-4 py-1.5 text-xs font-bold backdrop-blur-md">
                  {scanState === "locked" ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Focus className="w-4 h-4 text-rose-400" />
                  )}
                  <span>{statusText[scanState]}</span>
                </div>
                <div className="w-48 h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-200"
                    style={{ width: `${lockProgress}%` }}
                  />
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="p-4 bg-slate-950/95 border-t border-white/10 flex items-center justify-center">
        <button
          type="button"
          onClick={captureCurrentFrame}
          disabled={Boolean(errorMsg)}
          className="cb-btn-primary inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-extrabold cursor-pointer disabled:opacity-40"
        >
          <Camera className="w-4 h-4" />
          <span>{isAr ? "التقاط يدوي الآن" : "Capture Manually Now"}</span>
        </button>
      </div>
    </div>
  );
}
