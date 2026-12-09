/**
 * Display-only provenance resolution for the computed-measurements card.
 *
 * The API already ships `measurement_provenance` as { value, source } per measurement, where the
 * source is "device_ocr" (the printed machine header), "pixel_estimate" (derived from the image)
 * or "manual". The card used to collapse that per-value truth into a single screen-level flag, so a
 * QT that actually came from the model's `ai_intervals` was still shown under "Device Reading".
 *
 * These helpers map each displayed value back to the source that really produced it, and turn the
 * set of sources into a card badge / per-value tag. Nothing here feeds the diagnostic rules,
 * thresholds or finding order — it only decides what the label says.
 */

export type MeasurementValueKey = "hr_bpm" | "pr_ms" | "qrs_ms" | "qt_ms" | "axis_deg";
export type QtcValueKey = "qtc";
export type DisplayValueKey = MeasurementValueKey | QtcValueKey;

/** "device_ocr" = printed header, "ai_model" = model intervals, "auto_waveform" = image estimate. */
export type MeasurementDisplaySource = "device_ocr" | "grid_measure" | "ai_model" | "auto_waveform" | "manual";

export interface ProvenancedLike {
  value?: number | null;
  source?: string | null;
}

export interface SourceResolutionInput {
  /** Values as they are displayed on the card (the engine's effective measurements). */
  values?: Partial<Record<MeasurementValueKey, number | null | undefined>> | null;
  /** Server `measurement_provenance` (or the client-side map when the server sent none). */
  provenance?: Partial<Record<MeasurementValueKey, ProvenancedLike>> | null;
  /** Raw model intervals from the API (`ai_intervals`) — tells a model value apart from a pixel estimate. */
  aiIntervals?: Partial<Record<MeasurementValueKey, number | null | undefined>> | null;
  /** Values the clinician typed by hand (client-side only; the server never sees these). */
  manualKeys?: MeasurementValueKey[] | null;
  /** Server-side QTc provenance (`rules_qtc.source`). */
  qtcSource?: "printed_header" | "ai_intervals" | "manual" | null;
  /** Legacy single card-level flag, used only for values the provenance map does not cover. */
  fallbackSource?: "device_ocr" | "auto_waveform" | "manual" | null;
}

const MEASUREMENT_KEYS: MeasurementValueKey[] = ["hr_bpm", "pr_ms", "qrs_ms", "qt_ms", "axis_deg"];

/** Fixed display order, so a mixed badge reads the same way every time. */
const SOURCE_ORDER: MeasurementDisplaySource[] = ["device_ocr", "grid_measure", "ai_model", "auto_waveform", "manual"];

const sameNumber = (a: number | null | undefined, b: number | null | undefined) =>
  typeof a === "number" && Number.isFinite(a) && typeof b === "number" && Number.isFinite(b) && Math.round(a) === Math.round(b);

export function resolveMeasurementDisplaySources(
  input: SourceResolutionInput
): Partial<Record<DisplayValueKey, MeasurementDisplaySource>> {
  const { values, provenance, aiIntervals, manualKeys, qtcSource, fallbackSource } = input;
  const out: Partial<Record<DisplayValueKey, MeasurementDisplaySource>> = {};
  const manual = new Set(manualKeys ?? []);

  for (const key of MEASUREMENT_KEYS) {
    const prov = provenance?.[key];
    // When the caller supplies the displayed values, trust them: a value that is not on the card must
    // never get a source tag, even if the provenance map still carries a number for it.
    const value = values != null ? values[key] ?? null : prov?.value ?? null;
    if (value == null || !Number.isFinite(value)) continue;

    if (manual.has(key) || prov?.source === "manual") {
      out[key] = "manual";
      continue;
    }
    // The server names the source more precisely than the three card-level values: printed_header is the
    // machine's own print, grid is the measurement taken off the paper grid, model_fallback is the model.
    // A grid rate is not a printed rate - on the photographed abnormal print the grid says 72 and the
    // paper prints 78 - so it gets its own label instead of borrowing "Device header".
    if (prov?.source === "device_ocr" || prov?.source === "printed_header") {
      out[key] = "device_ocr";
      continue;
    }
    if (prov?.source === "grid") {
      out[key] = "grid_measure";
      continue;
    }
    if (prov?.source === "model_fallback") {
      out[key] = "ai_model";
      continue;
    }
    if (prov?.source === "ai_model") {
      out[key] = "ai_model";
      continue;
    }
    if (sameNumber(aiIntervals?.[key], value)) {
      out[key] = "ai_model";
      continue;
    }
    if (prov?.source === "pixel_estimate") {
      out[key] = "auto_waveform";
      continue;
    }
    if (fallbackSource) out[key] = fallbackSource === "auto_waveform" && sameNumber(aiIntervals?.[key], value) ? "ai_model" : fallbackSource;
  }

  // QTc cannot exist without a QT, so it only earns a tag when a QT is actually displayed.
  const qtcShown = values != null ? values.qt_ms != null : true;
  if (!qtcShown) return out;
  if (qtcSource === "printed_header") out.qtc = "device_ocr";
  else if (qtcSource === "ai_intervals") out.qtc = "ai_model";
  else if (qtcSource === "manual") out.qtc = "manual";

  return out;
}

/** Distinct sources present on the card, in a stable order. */
export function orderMeasurementSources(
  sources: Partial<Record<DisplayValueKey, MeasurementDisplaySource>>
): MeasurementDisplaySource[] {
  const present = new Set(Object.values(sources).filter(Boolean) as MeasurementDisplaySource[]);
  return SOURCE_ORDER.filter((s) => present.has(s));
}

const SINGLE_LABEL: Record<MeasurementDisplaySource, { en: string; ar: string }> = {
  device_ocr: { en: "Device Reading — Verify Clinically", ar: "قراءة الجهاز — تُراجع سريرياً" },
  grid_measure: { en: "Measured From The Trace — Verify Clinically", ar: "مقيس من الشبكة — يُراجع سريرياً" },
  ai_model: { en: "Fine-Tuned Model Estimate", ar: "تقدير النموذج المُدرَّب" },
  auto_waveform: { en: "Auto Waveform Estimate", ar: "تقدير آلي من الموجة" },
  manual: { en: "Manual Entry", ar: "إدخال يدوي" },
};

const SHORT_LABEL: Record<MeasurementDisplaySource, { en: string; ar: string }> = {
  device_ocr: { en: "Device Reading", ar: "قراءة الجهاز" },
  grid_measure: { en: "From The Trace", ar: "من الشبكة" },
  ai_model: { en: "Model Estimate", ar: "تقدير النموذج" },
  auto_waveform: { en: "Auto Estimate", ar: "تقدير آلي" },
  manual: { en: "Manual Entry", ar: "إدخال يدوي" },
};

/** Per-value tag shown inside a measurement tile. */
export function measurementSourceTag(source: MeasurementDisplaySource | undefined, isAr: boolean): string | null {
  if (!source) return null;
  if (source === "device_ocr") return isAr ? "هيدر الجهاز" : "Device header";
  if (source === "grid_measure") return isAr ? "من الشبكة" : "From the trace";
  if (source === "ai_model") return isAr ? "الموديل" : "Model";
  if (source === "auto_waveform") return isAr ? "تقدير آلي" : "Auto";
  return isAr ? "يدوي" : "Manual";
}

/**
 * Card-level badge. One source keeps its own wording; more than one source is named explicitly so
 * the card never claims a single origin for values that came from different places.
 */
export function measurementSourceBadgeLabel(
  sources: MeasurementDisplaySource[],
  isAr: boolean
): string | null {
  if (sources.length === 0) return null;
  if (sources.length === 1) return isAr ? SINGLE_LABEL[sources[0]].ar : SINGLE_LABEL[sources[0]].en;
  const parts = sources.map((s) => (isAr ? SHORT_LABEL[s].ar : SHORT_LABEL[s].en)).join(" + ");
  const needsVerify = sources.includes("device_ocr") || sources.includes("grid_measure") || sources.includes("auto_waveform");
  if (!needsVerify) return parts;
  return isAr ? `${parts} — تُراجع سريرياً` : `${parts} — Verify Clinically`;
}
