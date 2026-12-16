"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, Check, CheckCircle2, Flashlight, Focus, Trash2, X } from "lucide-react";

const DEFAULT_MAX_IMAGES = 4;
const MAX_TOTAL_BYTES = 20 * 1024 * 1024; // 20 MB total across all images

interface CapturedShot {
  id: string;
  file: File;
  previewUrl: string;
  sizeBytes: number;
}

interface Props {
  isOpen: boolean;
  isAr: boolean;
  maxImages?: number;
  existingCount?: number;
  existingBytes?: number;
  onClose: () => void;
  onCapture: (files: File[]) => void;
}

type ScanState = "searching" | "no_waveform" | "too_dark" | "blurry" | "hold_steady" | "locked" | "captured" | "limit_reached";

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

  for (let i = 0; i < n; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    gray[i] = lum;
    sumLuma += lum;
    if (lum > 115) lightPaperPx++;
    if (r - Math.min(g, b) > 14 && lum > 105) pinkPx++;
  }

  const meanLuma = sumLuma / n;
  const lightPaperRatio = lightPaperPx / n;
  const pinkRatio = pinkPx / n;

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
    let winSum = 0;
    for (let k = x0 - 6; k <= x0 + 6; k++) winSum += gray[rowOff + k];
    for (let x = x0; x < x1; x++) {
      if (x > x0) {
        winSum += gray[rowOff + x + 6] - gray[rowOff + x - 7];
      }
      const localBg = winSum / 13;
      const px = gray[rowOff + x];
      if (localBg > 95 && localBg - px > 22) {
        rowInkCount[y]++;
        totalFineInk++;
        const vDiff = Math.abs(gray[(y - 1) * W + x] - gray[(y + 1) * W + x]);
        if (vDiff > 18) {
          colSpikeScore[x] += 1 + vDiff / 40;
        }
      }
    }
  }

  const fineInkRatio = totalFineInk / Math.max(1, innerW * innerH);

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

  const hasPinkGrid = pinkRatio >= 0.08;
  const minPeaks = hasPinkGrid ? 3 : 5;
  const hasWaveform =
    lightPaperRatio >= 0.35 &&
    fineInkRatio >= 0.0045 &&
    fineInkRatio <= 0.24 &&
    traceRows >= 8 &&
    activeBands >= 1 &&
    periodicPeaks >= minPeaks;

  return { meanLuma, sharpness, hasWaveform, gray };
}

export function EcgSmartCameraModal({
  isOpen,
  isAr,
  maxImages = DEFAULT_MAX_IMAGES,
  existingCount = 0,
  existingBytes = 0,
  onClose,
  onCapture,
}: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const prevFrameRef = useRef<Uint8ClampedArray | null>(null);
  const stableHitsRef = useRef<number>(0);
  const captureBusyRef = useRef<boolean>(false);
  const cooldownUntilRef = useRef<number>(0);
  const shotsRef = useRef<CapturedShot[]>([]);

  const [shots, setShots] = useState<CapturedShot[]>([]);
  const [scanState, setScanState] = useState<ScanState>("searching");
  const [lockProgress, setLockProgress] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [limitNotice, setLimitNotice] = useState<string | null>(null);
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [torchSupported, setTorchSupported] = useState<boolean>(false);

  const effectiveMax = Math.max(1, Math.min(DEFAULT_MAX_IMAGES, maxImages));
  const totalCount = existingCount + shots.length;
  const sessionBytes = shots.reduce((acc, s) => acc + s.sizeBytes, 0);
  const totalBytes = existingBytes + sessionBytes;
  const canTakeMore = totalCount < effectiveMax && totalBytes < MAX_TOTAL_BYTES;

  const revokeAllShots = (list: CapturedShot[]) => {
    list.forEach((s) => {
      try {
        URL.revokeObjectURL(s.previewUrl);
      } catch {
        // ignore
      }
    });
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    prevFrameRef.current = null;
    stableHitsRef.current = 0;
  };

  const handleClose = () => {
    stopCamera();
    revokeAllShots(shotsRef.current);
    shotsRef.current = [];
    setShots([]);
    setLimitNotice(null);
    onClose();
  };

  const handleFinishAndAnalyze = () => {
    if (shotsRef.current.length === 0) return;
    const files = shotsRef.current.map((s) => s.file);
    stopCamera();
    revokeAllShots(shotsRef.current);
    shotsRef.current = [];
    setShots([]);
    setLimitNotice(null);
    onCapture(files);
    onClose();
  };

  const removeShot = (id: string) => {
    const next = shotsRef.current.filter((s) => {
      if (s.id === id) {
        try {
          URL.revokeObjectURL(s.previewUrl);
        } catch {
          // ignore
        }
        return false;
      }
      return true;
    });
    shotsRef.current = next;
    setShots(next);
    setLimitNotice(null);
    stableHitsRef.current = 0;
    setScanState("searching");
  };

  const captureCurrentFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || captureBusyRef.current) return;

    const currentCount = existingCount + shotsRef.current.length;
    const currentBytes = existingBytes + shotsRef.current.reduce((acc, s) => acc + s.sizeBytes, 0);

    if (currentCount >= effectiveMax) {
      setScanState("limit_reached");
      setLimitNotice(
        isAr
          ? `وصلت للحد الأقصى (${effectiveMax} صور). اضغط "تم — ابدأ التشخيص" أو احذف لقطة لإعادة التصوير.`
          : `Maximum reached (${effectiveMax} images). Tap "Done — Analyze" or remove a shot to retake.`
      );
      return;
    }

    captureBusyRef.current = true;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const cropW = Math.round(vw * 0.92);
    const cropH = Math.min(vh, Math.round(cropW * 0.64));
    const sx = Math.max(0, Math.round((vw - cropW) / 2));
    const sy = Math.max(0, Math.round((vh - cropH) / 2));

    const out = document.createElement("canvas");
    out.width = cropW;
    out.height = cropH;
    const ctx = out.getContext("2d");
    if (!ctx) {
      captureBusyRef.current = false;
      return;
    }
    ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, cropW, cropH);

    out.toBlob(
      (blob) => {
        captureBusyRef.current = false;
        if (!blob) return;

        if (currentBytes + blob.size > MAX_TOTAL_BYTES) {
          setLimitNotice(
            isAr
              ? "⚠️ الحجم الإجمالي للصور تجاوز الحد الأقصى (20 ميجا). اضغط «تم» لتحليل اللقطات الحالية أو احذف لقطة."
              : "⚠️ Total image size exceeds the 20 MB limit. Tap Done to analyze current shots or remove one."
          );
          setScanState("limit_reached");
          return;
        }

        const file = new File([blob], `ecg-smart-scan-${Date.now()}-${shotsRef.current.length + 1}.jpg`, {
          type: "image/jpeg",
        });
        const previewUrl = URL.createObjectURL(blob);
        const nextShot: CapturedShot = {
          id: `${Date.now()}-${Math.random()}`,
          file,
          previewUrl,
          sizeBytes: blob.size,
        };
        const updated = [...shotsRef.current, nextShot];
        shotsRef.current = updated;
        setShots(updated);
        setLimitNotice(null);

        // Cooldown 1.8s so user can move camera to the next part of the strip without double-snapping
        stableHitsRef.current = 0;
        setLockProgress(0);
        cooldownUntilRef.current = Date.now() + 1800;

        if (existingCount + updated.length >= effectiveMax) {
          setScanState("limit_reached");
        } else {
          setScanState("captured");
        }
      },
      "image/jpeg",
      0.92
    );
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      revokeAllShots(shotsRef.current);
      shotsRef.current = [];
      setShots([]);
      return;
    }
    captureBusyRef.current = false;
    cooldownUntilRef.current = 0;
    setErrorMsg(null);
    setLimitNotice(null);
    setScanState(existingCount >= effectiveMax ? "limit_reached" : "searching");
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
          if (!video || video.readyState < 2 || !pctx || captureBusyRef.current) return;

          const curCount = existingCount + shotsRef.current.length;
          const curBytes = existingBytes + shotsRef.current.reduce((acc, s) => acc + s.sizeBytes, 0);
          if (curCount >= effectiveMax || curBytes >= MAX_TOTAL_BYTES) {
            setScanState("limit_reached");
            setLockProgress(0);
            return;
          }

          if (Date.now() < cooldownUntilRef.current) {
            return;
          }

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
            ? "تعذّر فتح الكاميرا — تأكد من السماح بصلاحية الكاميرا في التطبيق."
            : "Camera access denied — please allow camera permissions."
        );
      }
    };

    void start();
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearInterval(timerId);
      stopCamera();
    };
  }, [isOpen, effectiveMax, existingCount, existingBytes]);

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
    searching: isAr ? "وجّه الكاميرا على تخطيط الـ ECG داخل الإطار" : "Align ECG trace inside the frame",
    no_waveform: isAr ? "لم يتم رصد موجات تخطيط قلب — قرّب الكاميرا من الورقة" : "No ECG waveform detected — aim directly at ECG trace",
    too_dark: isAr ? "الإضاءة ضعيفة — شغّل الفلاش أو زوّد النور" : "Too dark — enable flash or add light",
    blurry: isAr ? "الصورة مهزوزة — ثبّت إيدك أو انتظر التركيز" : "Out of focus — steady your hand",
    hold_steady: isAr ? "تم رصد موجات ECG! ثبّت إيدك..." : "ECG waveform detected! Hold steady...",
    locked: isAr ? "تم التثبيت! جاري حفظ اللقطة..." : "Locked! Saving shot...",
    captured: isAr
      ? `تم حفظ اللقطة (${totalCount}/${effectiveMax}) — صوّر الجزء التالي أو اضغط «تم»`
      : `Shot saved (${totalCount}/${effectiveMax}) — capture next part or tap Done`,
    limit_reached: isAr
      ? `اكتمل الحد الأقصى (${totalCount}/${effectiveMax}) — اضغط «تم — ابدأ التشخيص»`
      : `Max shots reached (${totalCount}/${effectiveMax}) — tap Done to analyze`,
  };

  const frameColor =
    scanState === "locked" || scanState === "hold_steady" || scanState === "captured"
      ? "border-emerald-400 shadow-[0_0_28px_rgba(52,211,153,0.45)]"
      : scanState === "blurry" || scanState === "too_dark" || scanState === "limit_reached"
      ? "border-amber-400"
      : "border-rose-500 shadow-[0_0_20px_rgba(244,63,94,0.35)]";

  const totalMbLabel = (totalBytes / (1024 * 1024)).toFixed(1);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white">
      <div className="flex items-center justify-between px-4 py-2.5 bg-slate-950/95 border-b border-white/10">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold">
          <Focus className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{isAr ? "ماسح الـ ECG الذكي (متعدد اللقطات)" : "Smart Multi-Shot ECG Scanner"}</span>
          <span className="px-2 py-0.5 rounded-full bg-white/10 text-[11px] font-mono text-cyan-200">
            {totalCount}/{effectiveMax} · {totalMbLabel}/20MB
          </span>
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
            onClick={handleClose}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 cursor-pointer"
            aria-label="Close Scanner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Hospital long-strip photography tip */}
      <div className="px-3 py-1.5 bg-sky-950/85 border-b border-sky-400/25 text-[11px] text-sky-100 leading-snug text-center">
        {isAr
          ? "💡 شريط المستشفى الطويل (3-channel أو بالعرض): لف الموبايل بالعرض وصوّره على لقطتين أو 3 بالكتير (لقطة لـ I–aVF ولقطة لـ V1–V6) — بحد أقصى 4 صور (≤ 20 ميجا)، ثم اضغط «تم» للتشخيص."
          : "💡 Long hospital strips (3-channel / horizontal): rotate phone to landscape and take 2–3 shots max (I–aVF, then V1–V6) — max 4 photos (≤ 20 MB), then tap Done to analyze."}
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
                className={`relative w-[92%] max-w-[680px] aspect-[16/10] rounded-2xl border-2 transition-all duration-200 ${frameColor}`}
              >
                <span className="absolute -top-1 -start-1 w-7 h-7 border-t-4 border-s-4 border-white rounded-tl-xl" />
                <span className="absolute -top-1 -end-1 w-7 h-7 border-t-4 border-e-4 border-white rounded-tr-xl" />
                <span className="absolute -bottom-1 -start-1 w-7 h-7 border-b-4 border-s-4 border-white rounded-bl-xl" />
                <span className="absolute -bottom-1 -end-1 w-7 h-7 border-b-4 border-e-4 border-white rounded-br-xl" />
              </div>

              <div className="mt-3 flex flex-col items-center gap-1.5">
                <div className="inline-flex items-center gap-2 rounded-full bg-black/80 border border-white/20 px-4 py-1.5 text-xs font-bold backdrop-blur-md text-center">
                  {scanState === "locked" || scanState === "captured" ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Focus className="w-4 h-4 text-rose-400 shrink-0" />
                  )}
                  <span>{statusText[scanState]}</span>
                </div>
                {canTakeMore && (
                  <div className="w-48 h-1.5 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-200"
                      style={{ width: `${lockProgress}%` }}
                    />
                  </div>
                )}
                {limitNotice && (
                  <div className="max-w-md rounded-xl bg-amber-950/90 border border-amber-400/50 px-3 py-1.5 text-[11px] font-bold text-amber-100 text-center">
                    {limitNotice}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Captured shots thumbnail strip */}
      {shots.length > 0 && (
        <div className="px-4 py-2 bg-slate-950/95 border-t border-white/10 flex items-center gap-2 overflow-x-auto">
          <span className="text-[11px] font-bold text-slate-300 shrink-0">
            {isAr ? `اللقطات (${shots.length}):` : `Shots (${shots.length}):`}
          </span>
          {shots.map((shot, idx) => (
            <div
              key={shot.id}
              className="relative shrink-0 w-16 h-11 rounded-lg overflow-hidden border border-emerald-400/60 bg-slate-900"
            >
              <img src={shot.previewUrl} alt={`Shot ${idx + 1}`} className="w-full h-full object-cover" />
              <span className="absolute bottom-0.5 start-0.5 px-1 rounded bg-black/75 text-[9px] font-mono text-emerald-300">
                #{existingCount + idx + 1}
              </span>
              <button
                type="button"
                onClick={() => removeShot(shot.id)}
                className="absolute top-0.5 end-0.5 p-0.5 rounded bg-black/75 text-rose-300 hover:text-rose-100 cursor-pointer"
                aria-label="Remove shot"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Bottom controls: Capture + explicit Done/Analyze button */}
      <div className="p-3.5 bg-slate-950 border-t border-white/10 flex items-center justify-center gap-3 flex-wrap">
        <button
          type="button"
          onClick={captureCurrentFrame}
          disabled={Boolean(errorMsg) || !canTakeMore}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-full text-xs sm:text-sm font-extrabold border border-white/25 bg-white/10 hover:bg-white/20 text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Camera className="w-4 h-4" />
          <span>
            {shots.length > 0
              ? isAr
                ? "إضافة لقطة أخرى"
                : "Add Another Shot"
              : isAr
                ? "التقاط لقطة الآن"
                : "Capture Shot Now"}
          </span>
        </button>

        <button
          type="button"
          onClick={handleFinishAndAnalyze}
          disabled={shots.length === 0}
          className="cb-btn-primary inline-flex items-center gap-2 px-6 py-3 rounded-full text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Check className="w-4 h-4" />
          <span>
            {isAr
              ? `تم — ابدأ التشخيص (${shots.length})`
              : `Done — Analyze (${shots.length})`}
          </span>
        </button>
      </div>
    </div>
  );
}
