export type ImageQualityIssueCode =
  | "TOO_SMALL_HARD_BLOCK"
  | "LOW_RESOLUTION"
  | "BLURRY"
  | "GLARE_OVEREXPOSED"
  | "TOO_DARK"
  | "EXTREME_ASPECT";

export interface ImageQualityWarning {
  code: ImageQualityIssueCode;
  severity: "block" | "warn";
  titleEn: string;
  titleAr: string;
  tipEn: string;
  tipAr: string;
}

export interface EcgImageQualityReport {
  ok: boolean;
  hardBlocked: boolean;
  score: number; // 0..100
  width: number;
  height: number;
  laplacianVariance: number;
  brightFraction: number;
  darkFraction: number;
  warnings: ImageQualityWarning[];
}

/**
 * Pure pixel-level analyzer (testable in Node without DOM/Canvas).
 * Expects grayscale luminance values (0..255) on a downsampled grid (`gridW x gridH`)
 * plus the original image dimensions (`origW x origH`).
 */
export function analyzeGrayscalePixels(
  gray: Uint8Array,
  gridW: number,
  gridH: number,
  origW: number,
  origH: number,
  layoutMode: "12_lead" | "single_lead" = "12_lead",
): EcgImageQualityReport {
  const warnings: ImageQualityWarning[] = [];
  const minDim = Math.min(origW, origH);
  const aspect = origH > 0 ? origW / origH : 1;
  const isSingleLeadStrip = layoutMode === "single_lead" || (origW >= 400 && origH >= 80 && aspect >= 2.6);

  // 1. Resolution check — align hard block with backend floor (160x80 / 160x60) so valid cropped WhatsApp strips are warned, not blocked
  if (isSingleLeadStrip ? (origW < 160 || origH < 60) : (origW < 160 || origH < 80)) {
    warnings.push({
      code: "TOO_SMALL_HARD_BLOCK",
      severity: "block",
      titleEn: `Image resolution too small (${origW}×${origH} px)`,
      titleAr: `دقة الصورة صغيرة جداً (${origW}×${origH} بكسل)`,
      tipEn: "Please upload a clearer photo of the ECG tracing (at least 360 px on the shortest side).",
      tipAr: "ارفع صورة أوضح لتخطيط القلب (لا تقل عن 360 بكسل في أصغر ضلع).",
    });
  } else if (!isSingleLeadStrip && minDim < 360) {
    warnings.push({
      code: "LOW_RESOLUTION",
      severity: "warn",
      titleEn: `Low resolution (${origW}×${origH} px)`,
      titleAr: `دقة الصورة منخفضة (${origW}×${origH} بكسل)`,
      tipEn: "Fine ST-segment and P-wave details may be lost. Retaking closer is recommended.",
      tipAr: "تفاصيل الـ ST والـ P wave قد تضعف — يُفضّل تصوير الورقة عن قرب.",
    });
  }

  // 2. Exposure / Glare check
  // Clean white-paper or digital ECGs naturally have 40-80% white background pixels (v >= 248).
  // Only flag glare/overexposure when extreme whiteness washes out the dark waveform ink itself.
  const total = Math.max(1, gridW * gridH);
  let brightCount = 0;
  let darkCount = 0;
  for (let i = 0; i < gray.length; i++) {
    const v = gray[i]!;
    if (v >= 248) brightCount++;
    else if (v <= 80) darkCount++;
  }
  const brightFraction = brightCount / total;
  const darkFraction = darkCount / total;

  if (brightFraction > 0.85 && darkFraction < 0.008) {
    warnings.push({
      code: "GLARE_OVEREXPOSED",
      severity: "warn",
      titleEn: "Strong glare / overexposure detected",
      titleAr: "انعكاس فلاش أو إضاءة زائدة على الورقة",
      tipEn: "Turn off camera flash and angle the phone slightly to avoid washed-out leads.",
      tipAr: "أغلق فلاش الموبايل وميّل الكاميرا قليلاً لتجنب طمس الموجات.",
    });
  }
  if (darkFraction > 0.65 && brightFraction < 0.02) {
    warnings.push({
      code: "TOO_DARK",
      severity: "warn",
      titleEn: "Image is too dark / heavy shadows",
      titleAr: "الإضاءة ضعيفة جداً أو يوجد ظل ثقيل",
      tipEn: "Photograph the ECG paper under even room lighting.",
      tipAr: "صوّر التخطيط تحت إضاءة متوازنة بدون ظل على الورقة.",
    });
  }

  // 3. Sharpness / Blur check (Discrete Laplacian variance)
  // Threshold < 12 catches genuinely blurry/out-of-focus photos without false-flagging clean white-background ECGs.
  let sum = 0;
  let sumSq = 0;
  let lapN = 0;
  for (let y = 1; y < gridH - 1; y++) {
    const row = y * gridW;
    for (let x = 1; x < gridW - 1; x++) {
      const idx = row + x;
      const lap =
        gray[idx - gridW]! +
        gray[idx + gridW]! +
        gray[idx - 1]! +
        gray[idx + 1]! -
        4 * gray[idx]!;
      sum += lap;
      sumSq += lap * lap;
      lapN++;
    }
  }
  const mean = lapN > 0 ? sum / lapN : 0;
  const laplacianVariance = lapN > 0 ? Math.max(0, sumSq / lapN - mean * mean) : 0;

  if (laplacianVariance < 12) {
    warnings.push({
      code: "BLURRY",
      severity: "warn",
      titleEn: "Photo appears blurry or out of focus",
      titleAr: "الصورة مهزوزة أو غير مركّزة (Blur)",
      tipEn: "Hold the camera steady and tap to focus on the ECG grid before shooting.",
      tipAr: "ثبّت يدك واضغط على الشاشة للتركيز (Focus) على مربعات التخطيط قبل التصوير.",
    });
  }

  // 4. Aspect ratio check (cropped vertical strip or extreme sliver)
  if (!isSingleLeadStrip && (aspect < 0.45 || aspect > 4.8)) {
    warnings.push({
      code: "EXTREME_ASPECT",
      severity: "warn",
      titleEn: "Unusual framing / cropped aspect ratio",
      titleAr: "أبعاد الصورة غير معتادة أو مقصوصة بشدة",
      tipEn: "Frame the full 12-lead ECG paper horizontally if possible.",
      tipAr: "حاول تصوير ورقة الـ 12-lead كاملة بالعرض بشكل مستقيم.",
    });
  }

  const hardBlocked = warnings.some((w) => w.severity === "block");
  const warnCount = warnings.filter((w) => w.severity === "warn").length;
  const score = hardBlocked ? 15 : Math.max(25, 100 - warnCount * 22);

  return {
    ok: warnings.length === 0,
    hardBlocked,
    score,
    width: origW,
    height: origH,
    laplacianVariance: Math.round(laplacianVariance * 10) / 10,
    brightFraction: Math.round(brightFraction * 1000) / 1000,
    darkFraction: Math.round(darkFraction * 1000) / 1000,
    warnings,
  };
}

/**
 * Runs the Client-Side Image Quality Gate in <50ms using an offscreen HTMLCanvas.
 * Never throws; returns a clean pass if canvas decoding is unavailable.
 */
export async function assessEcgImageQuality(dataUrl: string, layoutMode: "12_lead" | "single_lead" = "12_lead"): Promise<EcgImageQualityReport> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return {
      ok: true,
      hardBlocked: false,
      score: 100,
      width: 0,
      height: 0,
      laplacianVariance: 100,
      brightFraction: 0,
      darkFraction: 0,
      warnings: [],
    };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const origW = img.naturalWidth || img.width;
        const origH = img.naturalHeight || img.height;
        const maxSide = 320;
        const scale = Math.min(1, maxSide / Math.max(origW, origH, 1));
        const gridW = Math.max(16, Math.round(origW * scale));
        const gridH = Math.max(16, Math.round(origH * scale));

        const canvas = document.createElement("canvas");
        canvas.width = gridW;
        canvas.height = gridH;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          resolve({
            ok: true,
            hardBlocked: false,
            score: 100,
            width: origW,
            height: origH,
            laplacianVariance: 100,
            brightFraction: 0,
            darkFraction: 0,
            warnings: [],
          });
          return;
        }
        ctx.drawImage(img, 0, 0, gridW, gridH);
        const rgba = ctx.getImageData(0, 0, gridW, gridH).data;
        const gray = new Uint8Array(gridW * gridH);
        for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
          gray[i] = Math.round(0.299 * rgba[p]! + 0.587 * rgba[p + 1]! + 0.114 * rgba[p + 2]!);
        }
        resolve(analyzeGrayscalePixels(gray, gridW, gridH, origW, origH, layoutMode));
      } catch {
        resolve({
          ok: true,
          hardBlocked: false,
          score: 100,
          width: 0,
          height: 0,
          laplacianVariance: 100,
          brightFraction: 0,
          darkFraction: 0,
          warnings: [],
        });
      }
    };
    img.onerror = () =>
      resolve({
        ok: true,
        hardBlocked: false,
        score: 100,
        width: 0,
        height: 0,
        laplacianVariance: 100,
        brightFraction: 0,
        darkFraction: 0,
        warnings: [],
      });
    img.src = dataUrl;
  });
}
