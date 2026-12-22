"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Crop, RotateCcw, X } from "lucide-react";

interface Props {
  isOpen: boolean;
  isAr: boolean;
  imageDataUrl: string;
  onClose: () => void;
  onApplyCrop: (croppedDataUrl: string, croppedFile: File) => void;
}

interface Box {
  x: number; // normalized 0..1
  y: number;
  w: number;
  h: number;
}

export function EcgQuickCropModal({ isOpen, isAr, imageDataUrl, onClose, onApplyCrop }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [box, setBox] = useState<Box>({ x: 0.06, y: 0.12, w: 0.88, h: 0.72 });
  const dragRef = useRef<{
    mode: "move" | "nw" | "ne" | "sw" | "se";
    startX: number;
    startY: number;
    startBox: Box;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setBox({ x: 0.05, y: 0.10, w: 0.90, h: 0.76 });
    }
  }, [isOpen, imageDataUrl]);

  const startDrag = (mode: "move" | "nw" | "ne" | "sw" | "se", clientX: number, clientY: number) => {
    dragRef.current = { mode, startX: clientX, startY: clientY, startBox: { ...box } };
  };

  useEffect(() => {
    if (!isOpen) return;
    const onMove = (clientX: number, clientY: number) => {
      const drag = dragRef.current;
      const el = containerRef.current;
      if (!drag || !el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      const dx = (clientX - drag.startX) / rect.width;
      const dy = (clientY - drag.startY) / rect.height;
      const sb = drag.startBox;
      const minSize = 0.08;

      let { x, y, w, h } = sb;
      if (drag.mode === "move") {
        x = Math.max(0, Math.min(1 - w, sb.x + dx));
        y = Math.max(0, Math.min(1 - h, sb.y + dy));
      } else {
        if (drag.mode.includes("w")) {
          const nx = Math.max(0, Math.min(sb.x + sb.w - minSize, sb.x + dx));
          w = sb.w - (nx - sb.x);
          x = nx;
        }
        if (drag.mode.includes("e")) {
          w = Math.max(minSize, Math.min(1 - sb.x, sb.w + dx));
        }
        if (drag.mode.includes("n")) {
          const ny = Math.max(0, Math.min(sb.y + sb.h - minSize, sb.y + dy));
          h = sb.h - (ny - sb.y);
          y = ny;
        }
        if (drag.mode.includes("s")) {
          h = Math.max(minSize, Math.min(1 - sb.y, sb.h + dy));
        }
      }
      setBox({ x, y, w, h });
    };

    const handleMouseMove = (e: MouseEvent) => onMove(e.clientX, e.clientY);
    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) onMove(e.touches[0].clientX, e.touches[0].clientY);
    };
    const handleEnd = () => {
      dragRef.current = null;
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleEnd);
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    window.addEventListener("touchend", handleEnd);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleEnd);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleEnd);
    };
  }, [isOpen]);

  const applyCrop = () => {
    const img = imgRef.current;
    if (!img || !img.naturalWidth) return;
    const sx = Math.round(box.x * img.naturalWidth);
    const sy = Math.round(box.y * img.naturalHeight);
    const sw = Math.max(40, Math.round(box.w * img.naturalWidth));
    const sh = Math.max(40, Math.round(box.h * img.naturalHeight));

    const canvas = document.createElement("canvas");
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.94);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `ecg-cropped-${Date.now()}.jpg`, { type: "image/jpeg" });
        onApplyCrop(dataUrl, file);
        onClose();
      },
      "image/jpeg",
      0.94
    );
  };

  if (!isOpen) return null;

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-md">
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl border border-cyan-400/40 bg-[#0d1527] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-black">
            <Crop className="w-4 h-4 text-cyan-400" />
            <span>{isAr ? "قصّ صورة الـ ECG (تحديد الشبكة وإزالة الحواف)" : "Crop ECG Image (Trim Margins & Background)"}</span>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick 12-Lead Crop Presets */}
        <div className="px-4 py-2 bg-slate-900/70 border-b border-white/10 flex flex-wrap items-center gap-2 text-[11px]">
          <span className="text-slate-400 font-semibold">{isAr ? "قوالب سريعة:" : "Quick Presets:"}</span>
          <button
            type="button"
            onClick={() => setBox({ x: 0.04, y: 0.08, w: 0.92, h: 0.84 })}
            className="px-2.5 py-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 text-emerald-200 font-bold cursor-pointer hover:bg-emerald-500/25"
          >
            {isAr ? "شيت 12-Lead كامل" : "Full 12-Lead Sheet"}
          </button>
          <button
            type="button"
            onClick={() => setBox({ x: 0.06, y: 0.14, w: 0.88, h: 0.74 })}
            className="px-2.5 py-1 rounded-lg border border-cyan-400/40 bg-cyan-500/15 text-cyan-200 font-bold cursor-pointer hover:bg-cyan-500/25"
          >
            {isAr ? "شبكة التخطيط فقط (قصّ الحواف)" : "ECG Grid Only (Trim Margins)"}
          </button>
          <button
            type="button"
            onClick={() => setBox({ x: 0, y: 0, w: 1, h: 1 })}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-white/15 bg-white/5 text-slate-300 font-bold cursor-pointer hover:bg-white/10"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{isAr ? "إعادة ضبط" : "Reset"}</span>
          </button>
        </div>

        {/* Interactive Image + Crop Overlay */}
        <div className="flex-1 overflow-auto flex items-center justify-center p-4 bg-black/60 select-none">
          <div ref={containerRef} className="relative inline-block max-w-full">
            <img
              ref={imgRef}
              src={imageDataUrl}
              alt="Crop ECG"
              draggable={false}
              className="max-h-[58vh] w-auto block rounded-lg"
            />
            {/* Crop Selection Rectangle */}
            <div
              onMouseDown={(e) => {
                e.preventDefault();
                startDrag("move", e.clientX, e.clientY);
              }}
              onTouchStart={(e) => {
                if (e.touches[0]) startDrag("move", e.touches[0].clientX, e.touches[0].clientY);
              }}
              style={{
                left: `${box.x * 100}%`,
                top: `${box.y * 100}%`,
                width: `${box.w * 100}%`,
                height: `${box.h * 100}%`,
                boxShadow: "0 0 0 9999px rgba(0,0,0,0.58)",
              }}
              className="absolute border-2 border-cyan-400 cursor-move"
            >
              {(["nw", "ne", "sw", "se"] as const).map((corner) => {
                const posCls =
                  corner === "nw"
                    ? "-top-2 -left-2 cursor-nwse-resize"
                    : corner === "ne"
                      ? "-top-2 -right-2 cursor-nesw-resize"
                      : corner === "sw"
                        ? "-bottom-2 -left-2 cursor-nesw-resize"
                        : "-bottom-2 -right-2 cursor-nwse-resize";
                return (
                  <span
                    key={corner}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      startDrag(corner, e.clientX, e.clientY);
                    }}
                    onTouchStart={(e) => {
                      e.stopPropagation();
                      if (e.touches[0]) startDrag(corner, e.touches[0].clientX, e.touches[0].clientY);
                    }}
                    className={`absolute w-4 h-4 rounded-full bg-cyan-400 border-2 border-slate-950 shadow ${posCls}`}
                  />
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-4 py-3 border-t border-white/10 bg-slate-950/90 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400">
            {isAr ? "اسحب الإطار أو الزوايا لإبقاء شبكة الـ 12-Lead كاملة وإزالة الحواف والخلفية." : "Drag the frame or corner handles to keep the full 12-lead ECG grid and trim desk borders."}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl border border-white/15 text-xs font-bold cursor-pointer hover:bg-white/10">
              {isAr ? "إلغاء" : "Cancel"}
            </button>
            <button
              type="button"
              onClick={applyCrop}
              className="cb-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{isAr ? "تطبيق القص وإعادة التحليل" : "Apply Crop & Re-Analyze"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
