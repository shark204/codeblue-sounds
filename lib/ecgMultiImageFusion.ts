/**
 * Code Blue ECG — Multi-Image Smart Fusion Engine (2 to 10 ECG Images / Lead Groups)
 *
 * - Single image (N=1): passes through verbatim (0% impact on verified v22 N=200 benchmark).
 * - Multi-image (N=2..10):
 *     * Pathological/abnormal codes (all 60+ diagnoses): Max-Confidence Pooling + Corroboration Boost,
 *       strictly deduplicated by canonical code (zero duplicate diagnoses).
 *     * NORMAL_SINUS_RHYTHM: Minimum-Confidence across all uploaded images (normal only if ALL groups are normal).
 *     * Measurements (HR/PR/QRS/QT/Axis): Priority 1 = Printed OCR from any photo -> Priority 2 = Deep AI Regressor
 *       (median across photos) -> Priority 3 = Automatic waveform estimate fallback.
 */

export interface AiPredictionItem {
  label: string;
  code: string | null;
  prob: number;
  uncertainty?: number;
}

export interface PerImageMeasurements {
  hr_bpm: number | null;
  pr_ms: number | null;
  qrs_ms: number | null;
  qt_ms: number | null;
  axis_deg: number | null;
  source: "device_ocr" | "ai_regressor" | "auto_waveform" | null;
  /** True when the rate the QTc was computed on is not the rate on screen, so the QTc is not shown. */
  qtc_hr_mismatch?: boolean | null;
  /** The rate the QTc was actually computed on, when it differs from hr_bpm. */
  qtc_hr_bpm?: number | null;
}

export interface PerImageAnalysis {
  imageId: string;
  ai_diagnoses: AiPredictionItem[];
  measurements: PerImageMeasurements;
  gradcamUrl: string | null;
  gradcamFocusRegion: string | null;
  lead_reversal_alert: boolean;
  lead_reversal_prob?: number;
  detected_speed_mm_s: 25 | 50;
  detected_gain_mm_mv: 5 | 10 | 20;
}

export interface FusedMultiImageResult {
  ai_diagnoses: AiPredictionItem[];
  measurements: PerImageMeasurements;
  lead_reversal_alert: boolean;
  lead_reversal_prob?: number;
  detected_speed_mm_s: 25 | 50;
  detected_gain_mm_mv: 5 | 10 | 20;
  imageCount: number;
}

function medianNum(vals: number[]): number | null {
  if (vals.length === 0) return null;
  const s = [...vals].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

export function fuseMultiImageAnalyses(items: PerImageAnalysis[]): FusedMultiImageResult | null {
  if (items.length === 0) return null;
  if (items.length === 1) {
    const only = items[0];
    return {
      ai_diagnoses: only.ai_diagnoses,
      measurements: only.measurements,
      lead_reversal_alert: only.lead_reversal_alert,
      lead_reversal_prob: only.lead_reversal_prob ?? 0,
      detected_speed_mm_s: only.detected_speed_mm_s,
      detected_gain_mm_mv: only.detected_gain_mm_mv,
      imageCount: 1,
    };
  }

  // 1. Deduplicated prediction fusion across all uploaded images
  const byKey = new Map<string, { label: string; code: string | null; probs: number[]; uncs: number[] }>();
  for (const img of items) {
    const seenInImg = new Set<string>();
    for (const d of img.ai_diagnoses) {
      const key = (d.code || d.label).trim().toUpperCase();
      if (!key || seenInImg.has(key)) continue;
      seenInImg.add(key);
      const entry = byKey.get(key) ?? { label: d.label, code: d.code, probs: [], uncs: [] };
      entry.probs.push(d.prob);
      if (typeof d.uncertainty === "number") entry.uncs.push(d.uncertainty);
      byKey.set(key, entry);
    }
  }

  const fusedDx: AiPredictionItem[] = [];
  for (const [key, entry] of byKey.entries()) {
    const isNsr = key === "NORMAL_SINUS_RHYTHM";
    let prob: number;
    if (isNsr) {
      // Patient is only truly NSR if ALL uploaded lead groups appear normal
      prob = entry.probs.length === items.length ? Math.min(...entry.probs) : Math.min(...entry.probs) * 0.5;
    } else {
      // Max-confidence pooling + gentle corroboration boost when multiple lead groups agree
      const maxP = Math.max(...entry.probs);
      const agreeCount = entry.probs.filter((p) => p >= 0.25).length;
      const boost = agreeCount > 1 ? Math.min(0.10, 0.04 * (agreeCount - 1)) : 0;
      prob = Math.min(0.98, Number((maxP + boost).toFixed(4)));
    }
    const minUnc = entry.uncs.length > 0 ? Math.min(...entry.uncs) : undefined;
    fusedDx.push({ label: entry.label, code: entry.code, prob, uncertainty: minUnc });
  }
  fusedDx.sort((a, b) => b.prob - a.prob);

  // 2. Priority-tiered measurement fusion: device_ocr > ai_regressor > auto_waveform
  const pickField = (field: "hr_bpm" | "pr_ms" | "qrs_ms" | "qt_ms" | "axis_deg"): { val: number | null; src: PerImageMeasurements["source"] } => {
    const ocrVals = items.filter((i) => i.measurements.source === "device_ocr" && i.measurements[field] != null).map((i) => i.measurements[field] as number);
    if (ocrVals.length > 0) return { val: medianNum(ocrVals), src: "device_ocr" };
    const aiVals = items.filter((i) => i.measurements.source === "ai_regressor" && i.measurements[field] != null).map((i) => i.measurements[field] as number);
    if (aiVals.length > 0) return { val: medianNum(aiVals), src: "ai_regressor" };
    const wfVals = items.filter((i) => i.measurements[field] != null).map((i) => i.measurements[field] as number);
    if (wfVals.length > 0) return { val: medianNum(wfVals), src: "auto_waveform" };
    return { val: null, src: null };
  };

  const hr = pickField("hr_bpm");
  const pr = pickField("pr_ms");
  const qrs = pickField("qrs_ms");
  const qt = pickField("qt_ms");
  const ax = pickField("axis_deg");
  const topSrc: PerImageMeasurements["source"] =
    [hr.src, pr.src, qrs.src, qt.src, ax.src].includes("device_ocr")
      ? "device_ocr"
      : [hr.src, pr.src, qrs.src, qt.src, ax.src].includes("ai_regressor")
        ? "ai_regressor"
        : [hr.src, pr.src, qrs.src, qt.src, ax.src].includes("auto_waveform")
          ? "auto_waveform"
          : null;

  return {
    ai_diagnoses: fusedDx,
    measurements: { hr_bpm: hr.val, pr_ms: pr.val, qrs_ms: qrs.val, qt_ms: qt.val, axis_deg: ax.val, source: topSrc },
    lead_reversal_alert: items.some((i) => i.lead_reversal_alert),
    lead_reversal_prob: Math.max(0, ...items.map((i) => i.lead_reversal_prob ?? 0)),
    detected_speed_mm_s: items.some((i) => i.detected_speed_mm_s === 50) ? 50 : 25,
    detected_gain_mm_mv: items.some((i) => i.detected_gain_mm_mv === 5) ? 5 : items.every((i) => i.detected_gain_mm_mv === 20) ? 20 : 10,
    imageCount: items.length,
  };
}
