"use client";

import React, { useState } from "react";
import { AlertTriangle, Columns2, Eye, ImagePlus, Layers, X, ZoomIn, ZoomOut } from "lucide-react";

interface Props {
  isOpen: boolean;
  isAr: boolean;
  currentImageUrl: string;
  onClose: () => void;
}

const DYNAMIC_CHECKS = [
  { id: "new_ste", ar: "ارتفاع ST جديد ≥ 1 mm في اتجاهين متجاورين", en: "New ST elevation ≥ 1 mm in ≥2 contiguous leads" },
  { id: "new_std_t", ar: "انخفاض ST جديد أو انقلاب T عميق (تغيّر ديناميكي / Wellens)", en: "New ST depression or deep T-wave inversion (dynamic / Wellens)" },
  { id: "new_lbbb", ar: "ظهور LBBB جديد غير موجود في التخطيط القديم", en: "New-onset LBBB absent on prior ECG" },
  { id: "new_q", ar: "ظهور موجات Q مرضية جديدة أو فقدان موجة R", en: "New pathological Q waves or loss of R-wave progression" },
  { id: "new_rhythm", ar: "اضطراب نظم أو إحصار AV جديد (AFib / AV Block / RBBB)", en: "New arrhythmia or conduction block (AFib / AVB / RBBB)" },
];

export function EcgCompareModal({ isOpen, isAr, currentImageUrl, onClose }: Props) {
  const [priorUrl, setPriorUrl] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"split" | "flicker">("split");
  const [flickerShowPrior, setFlickerShowPrior] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [highContrast, setHighContrast] = useState(false);
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  if (!isOpen) return null;

  const handlePriorUpload = (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setPriorUrl(reader.result);
    };
    reader.readAsDataURL(f);
  };

  const toggleCheck = (id: string) => setChecked((prev) => ({ ...prev, [id]: !prev[id] }));
  const checkedCount = Object.values(checked).filter(Boolean).length;
  const imgFilter = highContrast ? "contrast(1.4) saturate(1.15)" : undefined;

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-md">
      <div className="w-full max-w-6xl max-h-[94vh] flex flex-col rounded-2xl border border-rose-400/35 bg-[#0d1527] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-black">
            <Columns2 className="w-4 h-4 text-rose-400" />
            <span>{isAr ? "مقارنة التخطيط الحالي بتخطيط قديم (Serial ECG Comparison)" : "Compare Current vs Prior ECG (Serial Comparison)"}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode("split")}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${viewMode === "split" ? "border-cyan-400 bg-cyan-500/20 text-cyan-200" : "border-white/15 bg-white/5"}`}
            >
              {isAr ? "جنباً إلى جنب" : "Side-by-Side"}
            </button>
            <button
              type="button"
              onClick={() => setViewMode("flicker")}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${viewMode === "flicker" ? "border-cyan-400 bg-cyan-500/20 text-cyan-200" : "border-white/15 bg-white/5"}`}
            >
              <Layers className="w-3.5 h-3.5 inline me-1" />
              {isAr ? "تبديل سريع (Flicker)" : "Flicker Toggle"}
            </button>
            <button type="button" onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))} className="p-1.5 rounded-lg bg-white/10 cursor-pointer"><ZoomOut className="w-3.5 h-3.5" /></button>
            <span className="text-[11px] font-mono px-1">{Math.round(zoom * 100)}%</span>
            <button type="button" onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))} className="p-1.5 rounded-lg bg-white/10 cursor-pointer"><ZoomIn className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => setHighContrast((v) => !v)} className={`p-1.5 rounded-lg cursor-pointer ${highContrast ? "bg-cyan-500/30 text-cyan-200" : "bg-white/10"}`}><Eye className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {viewMode === "split" ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* Current ECG */}
              <div className="rounded-xl border border-rose-400/40 bg-black/50 p-2.5 space-y-2">
                <div className="text-xs font-black text-rose-300">{isAr ? "التخطيط الحالي (Current ECG)" : "Current ECG"}</div>
                <div className="overflow-auto max-h-[46vh] rounded-lg border border-white/10">
                  <img src={currentImageUrl} alt="Current ECG" style={{ transform: `scale(${zoom})`, transformOrigin: "top left", filter: imgFilter }} className="w-full h-auto" />
                </div>
              </div>

              {/* Prior ECG */}
              <div className="rounded-xl border border-cyan-400/40 bg-black/50 p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-cyan-300">{isAr ? "التخطيط القديم (Prior Baseline ECG)" : "Prior Baseline ECG"}</span>
                  {priorUrl && (
                    <label className="text-[11px] font-bold text-cyan-300 hover:underline cursor-pointer">
                      {isAr ? "تغيير الصورة" : "Replace"}
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePriorUpload(e.target.files)} />
                    </label>
                  )}
                </div>
                {priorUrl ? (
                  <div className="overflow-auto max-h-[46vh] rounded-lg border border-white/10">
                    <img src={priorUrl} alt="Prior ECG" style={{ transform: `scale(${zoom})`, transformOrigin: "top left", filter: imgFilter }} className="w-full h-auto" />
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center gap-2 min-h-[220px] rounded-xl border-2 border-dashed border-cyan-400/40 bg-cyan-950/20 hover:bg-cyan-950/35 cursor-pointer p-6 text-center">
                    <ImagePlus className="w-8 h-8 text-cyan-400" />
                    <span className="text-xs font-bold text-cyan-100">{isAr ? "اضغط لرفع التخطيط القديم للمريض للمقارنة البصرية المباشرة" : "Click to upload the patient's Prior ECG for direct comparison"}</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePriorUpload(e.target.files)} />
                  </label>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-cyan-400/40 bg-black/50 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className={`text-xs font-black ${flickerShowPrior ? "text-cyan-300" : "text-rose-300"}`}>
                  {flickerShowPrior ? (isAr ? "المعروض الآن: التخطيط القديم (Prior)" : "Showing: Prior ECG") : (isAr ? "المعروض الآن: التخطيط الحالي (Current)" : "Showing: Current ECG")}
                </span>
                <button
                  type="button"
                  disabled={!priorUrl}
                  onClick={() => setFlickerShowPrior((v) => !v)}
                  className="cb-btn-primary px-4 py-1.5 rounded-xl text-xs font-black cursor-pointer disabled:opacity-40"
                >
                  {isAr ? "تبديل (قديم ⇄ حالي)" : "Toggle (Prior ⇄ Current)"}
                </button>
              </div>
              <div className="overflow-auto max-h-[50vh] rounded-lg border border-white/10">
                <img
                  src={flickerShowPrior && priorUrl ? priorUrl : currentImageUrl}
                  alt="Flicker Compare ECG"
                  style={{ transform: `scale(${zoom})`, transformOrigin: "top left", filter: imgFilter }}
                  className="w-full h-auto"
                />
              </div>
            </div>
          )}

          {/* Dynamic Change Clinical Checklist */}
          <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-black text-amber-300">
                {isAr ? "قائمة فحص التغيّرات الديناميكية (Serial ECG Delta Checklist):" : "Serial ECG Dynamic Change Checklist:"}
              </span>
              {checkedCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/25 border border-rose-400/60 px-3 py-0.5 text-[11px] font-black text-rose-200">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {isAr ? `تم رصد ${checkedCount} تغيّر ديناميكي حاد` : `${checkedCount} Acute Dynamic Change(s) Flagged`}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
              {DYNAMIC_CHECKS.map((item) => (
                <label
                  key={item.id}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs cursor-pointer transition ${
                    checked[item.id] ? "border-rose-400/60 bg-rose-500/15 text-rose-100 font-bold" : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                  }`}
                >
                  <input type="checkbox" checked={Boolean(checked[item.id])} onChange={() => toggleCheck(item.id)} className="accent-rose-500" />
                  <span>{isAr ? item.ar : item.en}</span>
                </label>
              ))}
            </div>
            <p className="text-[10.5px] text-slate-400">
              {isAr
                ? "ملاحظة: المقارنة البصرية والتبديل السريع جاهزان للاستخدام السريري الفوري؛ والمقارنة الآلية بين تخطيطين عبر Clinical Fine-Tuned Model ستُضاف لاحقاً بعد تدريب نموذج مخصص على أزواج Serial ECGs."
                : "Note: Visual side-by-side and flicker comparison are ready for immediate bedside use; automated model-to-model delta scoring requires dedicated paired serial-ECG training."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
