import { canonicalizeAiDiagnoses } from "@/lib/ecgCanonicalCodes";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, verifyBearerUser } from "@/lib/supabaseAdmin";
import { acquireEcgSlot, releaseEcgSlot, type AcquiredEcgSlot } from "@/lib/ecgSlotGate";
import { INITIAL_WIZARD_FEATURES, type WizardFeatures, runHybridEcgDiagnosis } from "@/lib/ecgHybridEngine";
import type { CardMode } from "@/lib/ecgScopedCards";
import { makeProvenanced, PIXEL_ESTIMATOR_P95, type MeasurementProvenanceMap, type MeasurementSource } from "@/lib/ecgMeasurementUncertainty";
import { stLeadLists } from "@/lib/ecgWaveformMetrics";

export const runtime = "nodejs";
export const maxDuration = 120;

// Time budget for the backend call (hosted natively on OVH with 0ms loopback to codeblue-ecg-ai).
// Allows 2 concurrent CPU scans (~36-45s wall for scan #2) + mobile upload without premature 504.
const ROUTE_BUDGET_MS = 110_000;
const POST_BACKEND_RESERVE_MS = 10_000;
const BACKEND_DEADLINE_MS = ROUTE_BUDGET_MS - POST_BACKEND_RESERVE_MS; // 100 s for the backend phase
const FIRST_ATTEMPT_MS = 88_000;
const RETRY_ATTEMPT_MS = 45_000;
const RETRY_GAP_MS = 1_400;
const MIN_ATTEMPT_MS = 12_000; // shorter than this cannot return a ~25 s analysis
const HEALTH_PROBE_MS = 1_500; // /health answers in ~0.1 s when the service is up

// The Modal address this used to fall back to is gone: its workspace is disabled and every request
// returns 404, so an environment that forgot the variable went dark instead of degrading. The default is
// now the Cloud Run service that answers /health 200.
const DENSENET_BACKEND_URL = (
  process.env.ECG_BACKEND_URL ||
  process.env.NEXT_PUBLIC_ECG_BACKEND_URL ||
  "https://api.codebluebank.com"
).replace(/\/+$/, "");

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB (supports full multi-page hospital PDFs on OVH)
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 6;
const PRO_COOLDOWN_MS = 5 * 60 * 1000; // Legacy map reference (zero cooldown enforced)
const FREE_WINDOW_MS = 24 * 60 * 60 * 1000; // 24-hour window anchored to FIRST attempt
const FREE_LOW_CONF_RETRY_WAIT_MS = 0; // Immediate 1x recovery retry when first photo is unclear/rejected

interface FreeWindowState {
  firstAttemptAt: number;
  attemptsUsed: number;
  retryAvailableAt: number | null;
  lastWasLowConf: boolean;
}

const proCooldownUntil = new Map<string, number>();
const freeWindowByUser = new Map<string, FreeWindowState>();

function formatWaitAr(sec: number): string {
  const s = Math.max(1, Math.ceil(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return m > 0 ? `${h} ساعة و${m} دقيقة` : `${h} ساعة`;
  if (m > 0) return rem > 0 ? `${m} دقيقة و${rem} ثانية` : `${m} دقيقة`;
  return `${rem} ثانية`;
}

function formatWaitEn(sec: number): string {
  const s = Math.max(1, Math.ceil(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
  return `${rem}s`;
}

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "image/heic-sequence",
  "image/heif-sequence",
  "image/bmp",
  "image/x-ms-bmp",
  "image/gif",
  "image/tiff",
  "image/avif",
  "application/pdf",
]);

const burstHits = new Map<string, number[]>();

function checkBurstLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const prev = (burstHits.get(key) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQ) {
    const oldest = prev[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000));
    burstHits.set(key, prev);
    return { allowed: false, retryAfterSec };
  }
  prev.push(now);
  burstHits.set(key, prev);
  if (burstHits.size > 2000) {
    for (const [k, arr] of burstHits.entries()) {
      if (arr.every((t) => now - t >= RATE_WINDOW_MS)) burstHits.delete(k);
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}

function hasValidMagicBytes(buf: Uint8Array): boolean {
  if (buf.length < 4) return false;
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  // PDF (%PDF)
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) return true;
  // WebP (RIFF....WEBP)
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) {
    return true;
  }
  // BMP (BM)
  if (buf[0] === 0x42 && buf[1] === 0x4d) return true;
  // GIF (GIF8)
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return true;
  // TIFF (II*\0 or MM\0*)
  if (
    (buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) ||
    (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a)
  ) {
    return true;
  }
  // HEIC / HEIF / AVIF (ISO BMFF 'ftyp' at bytes 4..7)
  if (
    buf.length >= 12 &&
    buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70
  ) {
    return true;
  }
  return false;
}

/** Parse optional clinical cards from FormData (`cards` JSON object, JSON array, or comma-separated tokens). */
const MAX_VERCEL_RESPONSE_BYTES = 10_000_000; // 10 MB ceiling on OVH native Node server

function safeJsonResponse(payload: Record<string, unknown>, init?: ResponseInit): NextResponse {
  try {
    const initialSize = Buffer.byteLength(JSON.stringify(payload), "utf8");
    if (initialSize <= MAX_VERCEL_RESPONSE_BYTES) {
      return NextResponse.json(payload, init);
    }

    // Deep clone so caller references are never mutated
    const trimmed = JSON.parse(JSON.stringify(payload)) as Record<string, unknown>;
    const droppedKeys: string[] = [];

    // Collect every large string (including nested objects/arrays & raw base64 blobs without data:image prefix)
    type StringEntry = { path: string; len: number; isDataImg: boolean; parent: Record<string, unknown> | unknown[]; key: string | number };
    const entries: StringEntry[] = [];
    const walk = (node: unknown, path: string, depth: number) => {
      if (depth > 8 || node == null) return;
      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) {
          const val = node[i];
          if (typeof val === "string") {
            const isDataImg = val.startsWith("data:image/");
            if (isDataImg ? val.length > 40_000 : val.length > 100_000) {
              entries.push({ path: `${path}[${i}]`, len: val.length, isDataImg, parent: node, key: i });
            }
          } else if (val && typeof val === "object") {
            walk(val, `${path}[${i}]`, depth + 1);
          }
        }
      } else if (typeof node === "object") {
        const rec = node as Record<string, unknown>;
        for (const k of Object.keys(rec)) {
          const val = rec[k];
          if (typeof val === "string") {
            const isDataImg = val.startsWith("data:image/");
            if (isDataImg ? val.length > 40_000 : val.length > 100_000) {
              entries.push({ path: path ? `${path}.${k}` : k, len: val.length, isDataImg, parent: rec, key: k });
            }
          } else if (val && typeof val === "object") {
            walk(val, path ? `${path}.${k}` : k, depth + 1);
          }
        }
      }
    };
    walk(trimmed, "", 0);

    // Drop largest fields first until safely under Vercel's response cap
    entries.sort((a, b) => b.len - a.len);
    let currentSize = initialSize;
    for (const e of entries) {
      if (currentSize <= MAX_VERCEL_RESPONSE_BYTES) break;
      if (Array.isArray(e.parent)) {
        e.parent[e.key as number] = null;
      } else {
        delete e.parent[e.key as string];
      }
      droppedKeys.push(e.path);
      currentSize -= e.len;
    }

    // Re-measure accurately; if still over cap, drop any remaining giant non-essential numeric/object arrays
    if (Buffer.byteLength(JSON.stringify(trimmed), "utf8") > MAX_VERCEL_RESPONSE_BYTES) {
      const stripHeavyArrays = (node: unknown, path: string, depth: number) => {
        if (depth > 6 || !node || typeof node !== "object" || Array.isArray(node)) return;
        const rec = node as Record<string, unknown>;
        for (const k of Object.keys(rec)) {
          const val = rec[k];
          if (Array.isArray(val) && val.length > 500) {
            const itemSize = Buffer.byteLength(JSON.stringify(val), "utf8");
            if (itemSize > 150_000) {
              delete rec[k];
              droppedKeys.push(path ? `${path}.${k}` : k);
            }
          } else if (val && typeof val === "object" && !Array.isArray(val)) {
            stripHeavyArrays(val, path ? `${path}.${k}` : k, depth + 1);
          }
        }
      };
      stripHeavyArrays(trimmed, "", 0);
    }

    if (droppedKeys.length > 0) {
      trimmed.gradcam_omitted_for_size = true;
      trimmed.omitted_large_fields = droppedKeys;
    }
    const headers = new Headers(init?.headers);
    if (droppedKeys.length > 0) headers.set("X-Payload-Trimmed", "1");
    return NextResponse.json(trimmed, { ...init, headers });
  } catch {
    // Fall through to standard NextResponse.json
  }
  return NextResponse.json(payload, init);
}

export function parseCardsFromForm(raw: FormDataEntryValue | null): { cards: Partial<WizardFeatures>; ignored: string[] } {
  if (!raw || typeof raw !== "string" || !raw.trim()) return { cards: {}, ignored: [] };
  const trimmed = raw.trim();
  const out: Partial<WizardFeatures> = {};
  const ignored: string[] = [];

  const applyToken = (tok: string) => {
    const t = tok.trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (!t || t === "asymptomatic" || t === "none" || t === "free" || t === "routine") return;
    if (["chest_pain", "acute_chest_pain", "chest_pain_or_shock", "angina"].includes(t)) out.chest_pain_or_shock = true;
    else if (["hypotension", "shock", "low_bp", "bp_low"].includes(t)) { out.bp_status = "low"; out.hemodynamic_unstable = true; }
    else if (["unstable", "hemodynamic_unstable"].includes(t)) out.hemodynamic_unstable = true;
    else if (["htn", "hypertension", "high_bp", "bp_high"].includes(t)) out.bp_status = "high";
    else if (["syncope", "family_scd", "syncope_or_family_scd"].includes(t)) out.syncope_or_family_scd = true;
    else if (["pleuritic", "positional", "dyspnea", "dehydration", "bleeding", "pleuritic_or_dehydration_or_bleed"].includes(t)) out.pleuritic_or_dehydration_or_bleed = true;
    else if (["athlete", "is_competitive_athlete", "competitive_athlete"].includes(t)) out.is_competitive_athlete = true;
    else if (["nocturnal", "asymptomatic_nocturnal", "sleep"].includes(t)) out.asymptomatic_nocturnal = true;
    else if (["fever", "temp_fever"].includes(t)) out.temp_status = "fever";
    else if (["hypothermia", "cold"].includes(t)) out.temp_status = "hypothermia";
    else if (["drugs", "cocaine", "sodium_blocker", "fever_or_cocaine_or_sodium_blocker"].includes(t)) out.fever_or_cocaine_or_sodium_blocker = true;
    else if (["hypoxia", "low_spo2", "spo2_low"].includes(t)) out.spo2_status = "low";
    else if (["hyperglycemia", "dka", "high_glucose", "glucose_high"].includes(t)) { out.glucose_status = "high"; out.dka_ckd_or_high_k = true; }
    else if (["dka_ckd_or_high_k", "ckd", "high_k", "hyperkalemia", "renal_failure"].includes(t)) out.dka_ckd_or_high_k = true;
    else if (["on_digoxin", "digoxin", "digitalis"].includes(t)) out.on_digoxin = true;
    else if (["hypo_k_or_diuretics", "hypokalemia", "low_k", "diuretics", "diarrhea", "vomiting"].includes(t)) out.hypo_k_or_diuretics = true;
    else if (["has_pacemaker", "pacemaker", "paced"].includes(t)) out.has_pacemaker = true;
    else if (["tremor_or_nebulizer_or_loose_lead", "tremor", "nebulizer", "loose_lead", "artifact"].includes(t)) out.tremor_or_nebulizer_or_loose_lead = true;
    else if (["post_emotional_stress", "emotional_stress", "stress", "takotsubo"].includes(t)) out.post_emotional_stress = true;
    else if (["onset_acute", "acute"].includes(t)) out.symptom_onset = "acute";
    else if (["onset_subacute", "subacute"].includes(t)) out.symptom_onset = "subacute";
    else if (["onset_chronic", "chronic"].includes(t)) out.symptom_onset = "chronic";
    else if (["pulse", "pulseless", "no_pulse", "pulse_absent"].includes(t)) out.pulse_absent = true;
    else if (["palpitations", "palpitation"].includes(t)) out.palpitations = true;
    else if (["pain_free", "pain_free_window"].includes(t)) out.pain_free_window = true;
    else if (t === "male" || t === "m") out.sex = "male";
    else if (t === "female" || t === "f") out.sex = "female";
    else if (t === "sex_unknown" || t === "unknown_sex") out.sex = "unknown";
    else if (t === "age_paed" || t === "paed") { out.age_band = "age_paed"; out.age = out.age ?? 8; }
    else if (t === "age_adolescent" || t === "adolescent") { out.age_band = "age_adolescent"; out.age = out.age ?? 15; }
    else if (t === "age_18_39") { out.age_band = "age_18_39"; out.age = out.age ?? 28; }
    else if (t === "age_40_64") { out.age_band = "age_40_64"; out.age = out.age ?? 50; }
    else if (t === "age_65_plus") { out.age_band = "age_65_plus"; out.age = out.age ?? 72; }
    else ignored.push(tok.trim());
  };

  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      for (const item of parsed) if (typeof item === "string") applyToken(item);
      return { cards: out, ignored };
    }
    if (parsed && typeof parsed === "object") {
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (k === "age" && typeof v === "number" && Number.isFinite(v) && v > 0 && v <= 120) {
          out.age = Math.round(v);
        } else if (k === "sex" && typeof v === "string") {
          const sv = v.trim().toLowerCase();
          if (sv === "male" || sv === "m") out.sex = "male";
          else if (sv === "female" || sv === "f") out.sex = "female";
          else if (sv === "unknown") out.sex = "unknown";
          else ignored.push(`${k}:${v}`);
        } else if (k in INITIAL_WIZARD_FEATURES) {
          (out as Record<string, unknown>)[k] = v;
        } else if (v === true) {
          applyToken(k);
        } else if (v !== false && v !== null && v !== undefined) {
          ignored.push(k);
        }
      }
      return { cards: out, ignored };
    }
  } catch {
    for (const part of trimmed.split(",")) applyToken(part);
  }
  return { cards: out, ignored };
}

export function buildServerHybridDiagnosis(modalData: Record<string, unknown>, cards: Partial<WizardFeatures>, cardMode: CardMode) {
  if (modalData.invalid_ecg_image) return null;
  const isCjkHeader = modalData.header_script === "cjk";
  const ocr = (isCjkHeader ? {} : (modalData.measurements || {})) as Record<string, number | null | undefined>;
  const eff = (modalData.effective_measurements || {}) as Record<string, unknown>;
  const aiIv = (modalData.ai_intervals || {}) as Record<string, number | null | undefined>;
  // The extractor can miss a header field that is plainly on the paper: on Abnormal-135 it returned no rate,
  // no QT and no axis while the record prints 78 bpm, QT/QTc 390/444 ms and a QRS axis of -26. A number
  // printed on the record outranks a value estimated from the trace, so it is read here from the raw header
  // text and used only where the extractor returned nothing - the trace and the model stay the fallback.
  // BRIDGE_STALE_BACKEND_HEADER_PARSE: this reads printed header fields in the app because the deployed
  // analysis service (build_sha d2a8140f98ce at the time of writing) returns null for them while the record
  // prints them, even though hf_ecg_space/modal_app.py already parses them. It is a second parser beside the
  // service's own, and two parsers that disagree would put contradictory numbers on one screen, so it fills
  // a field ONLY when the service returned nothing for it, and the response says when it fired. Delete this
  // block once a deploy carries the service-side parser, and delete the header_bridge flag with it.
  const headerBridgeFilled: string[] = [];
  const rawHeaderText = String((modalData.ocr_raw_preview as unknown as string) ?? "");
  if (!isCjkHeader) {
    const rawHdrText = rawHeaderText;
    if (rawHdrText.length > 0) {
      const missing = (k: string) => !(typeof ocr[k] === "number" && Number.isFinite(ocr[k] as number));
      const fill = (k: string, v: number | null) => {
        if (v != null && missing(k)) {
          ocr[k] = v;
          headerBridgeFilled.push(k);
        }
      };
      const hrHit = rawHdrText.match(/(\d{2,3})\s*b\s*[o0]\s*m\b/i);
      const hrRead = hrHit ? Number(hrHit[1]) : null;
      if (hrRead != null && hrRead >= 20 && hrRead <= 300) fill("hr_bpm", hrRead);
      const qtHit = rawHdrText.match(/\bQT\b[^\d]{0,14}(\d{2,3})\s*(?:\/\s*(\d{2,3}))?\s*ms/i);
      if (qtHit) {
        const qtRead = Number(qtHit[1]);
        const qtcRead = qtHit[2] ? Number(qtHit[2]) : null;
        if (qtRead >= 200 && qtRead <= 800) {
          fill("qt_ms", qtRead);
          if (qtcRead != null && qtcRead >= 200 && qtcRead <= 800) fill("qtc_ms", qtcRead);
        }
      }
      // The header prints three axes as P/QRS/T (the printer mangles the label to PIORS/T). The QRS axis is
      // the middle of the three, and a "-" in a slot means that axis was not printed.
      const axHit = rawHdrText.match(/P[I/]?ORS\s*\/\s*T\s*([-\d\s/]{1,20}?)\s*degrees?/i);
      if (axHit) {
        const parts = axHit[1].split("/").map((x) => x.trim());
        const mid = parts.length >= 2 ? parts[1] : parts[0];
        const axRead = mid && /^-?\d{1,3}$/.test(mid) ? Number(mid) : null;
        if (axRead != null && axRead >= -180 && axRead <= 270) fill("axis_deg", axRead);
      }
    }
  }
  const pickNum = (k: string): number | null => {
    const vOcr = ocr[k];
    if (typeof vOcr === "number" && Number.isFinite(vOcr)) return vOcr;
    const vEff = eff[k];
    if (typeof vEff === "number" && Number.isFinite(vEff)) return vEff;
    const vAi = aiIv[k];
    return typeof vAi === "number" && Number.isFinite(vAi) ? vAi : null;
  };
  type ProvKey = keyof typeof PIXEL_ESTIMATOR_P95;
  // Rules-facing provenance: unchanged on purpose. The rules, the uncertainty gate and the fusion
  // availability weights keep seeing exactly what they saw before (OCR -> device_ocr, everything else ->
  // pixel_estimate with the measured P95 error), so no diagnosis, ordering or wording moves.
  const pickProv = (k: ProvKey, overrideVal?: number | null) => {
    const vOcr = ocr[k];
    if (typeof vOcr === "number" && Number.isFinite(vOcr) && (overrideVal === undefined || overrideVal === vOcr)) {
      return makeProvenanced(vOcr, "device_ocr", k);
    }
    const val = overrideVal !== undefined ? overrideVal : pickNum(k);
    if (typeof val === "number" && Number.isFinite(val)) return makeProvenanced(val, "pixel_estimate", k);
    return undefined;
  };
  // Report-facing provenance: the modal says where each effective measurement really came from in
  // effective_measurements.sources ("printed_header" | "model_fallback" | "grid" | "computed_bazett").
  // This map is what the API returns for the UI; it never reaches the rules.
  const sourceFromEffective = (k: ProvKey, val: number): MeasurementSource => {
    const declared = effSources[k];
    if (declared === "printed_header") return "device_ocr";
    if (declared === "model_fallback") return "ai_model";
    if (declared) return "pixel_estimate";
    // Older payloads carry no per-field source: a value equal to the model interval is the model's own.
    const aiVal = aiIv[k];
    return typeof aiVal === "number" && Number.isFinite(aiVal) && aiVal === val ? "ai_model" : "pixel_estimate";
  };
  const pickReportProv = (k: ProvKey, overrideVal?: number | null) => {
    const vOcr = ocr[k];
    if (typeof vOcr === "number" && Number.isFinite(vOcr) && (overrideVal === undefined || overrideVal === vOcr)) {
      return makeProvenanced(vOcr, "device_ocr", k);
    }
    const val = overrideVal !== undefined ? overrideVal : pickNum(k);
    if (typeof val !== "number" || !Number.isFinite(val)) return undefined;
    return makeProvenanced(val, sourceFromEffective(k, val), k);
  };

  const stMap: Record<string, number> = modalData.st_elevation_mm && typeof modalData.st_elevation_mm === "object"
    ? { ...(modalData.st_elevation_mm as Record<string, number>) }
    : {};
  // Waveform measurements from the analyzer: per-lead ST at J+60, chest voltages, the RR series and the
  // premature-beat pattern. They are measured from the trace itself, so they stand even when the ST head
  // reports itself unsure, and they are what the posterior, ischemia, hypertrophy and ectopy rules read.
  const wfRaw = (modalData.waveform && typeof modalData.waveform === "object" ? modalData.waveform : {}) as Record<string, unknown>;
  const wfNum = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const wfSt = (wfRaw.st_j60_mm && typeof wfRaw.st_j60_mm === "object" ? wfRaw.st_j60_mm : {}) as Record<string, number>;
  const wfR = (wfRaw.r_mm && typeof wfRaw.r_mm === "object" ? wfRaw.r_mm : {}) as Record<string, number>;
  const wfS = (wfRaw.s_mm && typeof wfRaw.s_mm === "object" ? wfRaw.s_mm : {}) as Record<string, number>;
  const hasWaveform = Object.keys(wfSt).length > 0 || wfNum(wfRaw.rr_cv) != null;
  const wfAv = (wfRaw.av_block && typeof wfRaw.av_block === "object" ? wfRaw.av_block : {}) as Record<string, unknown>;
  const wfAvNum = (k: string): number | null => wfNum(wfAv[k]);
  // The two beat-relationship paths get the same treatment as ST: the measurement block reports whether it
  // trusts its own finding, and the rules only see the fields when it does. AV block is graded from an
  // atrial train and from pauses, so those are gated separately from the premature-beat pattern.
  const wfArr = (wfRaw.arrhythmia_quality && typeof wfRaw.arrhythmia_quality === "object" ? wfRaw.arrhythmia_quality : {}) as Record<string, unknown>;
  const wfAvAllowed = wfArr.av_reliable === true;
  const wfPauseAllowed = wfArr.rr_pause_reliable === true;
  const wfEctopyAllowed = wfArr.ectopy_reliable === true;
  // One signed map, and the two lead lists derived from its sign. Listing every key as an elevation is
  // what turns ST depression into an infarct.
  // The trace-derived ST levels are display-only unless their own quality block says the measurement is
  // trustworthy: at 6 px/mm the J+60 window is three samples wide and the ischemia codes fired on more
  // records than carry an infarct label. The model's own ST head is a separate estimator with its own gate
  // and is merged in regardless.
  const wfStQuality = (wfRaw.st_quality && typeof wfRaw.st_quality === "object" ? wfRaw.st_quality : {}) as Record<string, unknown>;
  const wfStAllowed = wfStQuality.reliable === true;
  const stDep: string[] = Array.isArray(modalData.st_depression_leads) ? [...(modalData.st_depression_leads as string[])] : [];
  const twi: string[] = Array.isArray(modalData.t_wave_inversion_leads) ? [...(modalData.t_wave_inversion_leads as string[])] : [];
  // --- V2_ONNX_MERGE ---
  // Populate stMap/stDep/twi from v2_onnx BEFORE building stSigned & stLists, and do not gate v2_onnx on
  // legacy PyTorch modalData.st_measurable (which is false whenever legacy .pt ST models are absent even
  // though v2_onnx.st_j60_mm and t_amp_mv are live on Cloud Run).
  const v2 = modalData.v2_onnx && typeof modalData.v2_onnx === "object"
    ? (modalData.v2_onnx as {
        probs_v2?: Record<string, number>;
        fired_v2?: string[];
        st_j60_mm?: Record<string, number>;
        t_amp_mv?: Record<string, number>;
        pwave?: {
          p_present?: boolean;
          p_rate?: number | null;
          pr_median?: number | null;
          pr_sd?: number | null;
          p_qrs_ratio?: number | null;
          av_dissociation?: boolean;
          nonconducted_p_waves?: number;
        };
      })
    : null;

  const v2StEntries = v2?.st_j60_mm && typeof v2.st_j60_mm === "object"
    ? Object.entries(v2.st_j60_mm).filter(([, val]) => typeof val === "number" && Number.isFinite(val))
    : [];
  const v2HasSt = v2StEntries.length > 0;

  if (Array.isArray(modalData.ai_diagnoses)) canonicalizeAiDiagnoses(modalData.ai_diagnoses as { code?: string | null; raw_class?: string | null }[]);
  const rawAiListPre = Array.isArray(modalData.ai_diagnoses) ? (modalData.ai_diagnoses as { code?: string | null; prob?: number }[]) : [];
  const v3FiredRawPre = Array.isArray((modalData.v3_unified as { fired?: unknown[] } | undefined)?.fired)
    ? ((modalData.v3_unified as { fired: unknown[] }).fired.map((x) => String(x)))
    : [];
  const v2FiredRawPre = Array.isArray(v2?.fired_v2) ? v2.fired_v2 : [];
  const MI_ONLY_CODES = new Set(["STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "POSTERIOR_STEMI"]);
  const ISCH_CODES = new Set(["STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "NSTEMI_ISCHEMIA", "POSTERIOR_STEMI"]);
  const aiHasStrongMi =
    rawAiListPre.some((d) => d?.code && MI_ONLY_CODES.has(String(d.code)) && (d.prob ?? 0) >= 0.50) ||
    v3FiredRawPre.some((c) => MI_ONLY_CODES.has(c));
  const aiHasIschemiaOrMi =
    aiHasStrongMi ||
    rawAiListPre.some((d) => d?.code && ISCH_CODES.has(String(d.code)) && (d.prob ?? 0) >= 0.35) ||
    v3FiredRawPre.some((c) => ISCH_CODES.has(c)) ||
    v2FiredRawPre.some((h) => h === "y_ACUTE_STEMI" || h === "y_ISCHEMIA_ST");
  const aiDominantNsr = rawAiListPre.some((d) => d?.code === "NORMAL_SINUS_RHYTHM" && (d.prob ?? 0) >= 0.65);
  const wfSokolow = (wfNum(wfS.V1) ?? 0) + Math.max(wfNum(wfR.V5) ?? 0, wfNum(wfR.V6) ?? 0);
  const wfCornell = (wfNum(wfR.aVL) ?? 0) + (wfNum(wfS.V3) ?? 0);
  const wfHasLvh = wfSokolow >= 35 || wfCornell >= 28;
  const aiHasLvh =
    rawAiListPre.some((d) => (d?.code === "LVH" || d?.code === "LVH_RVH") && (d.prob ?? 0) >= 0.40) ||
    v3FiredRawPre.includes("LVH") ||
    v2FiredRawPre.includes("y_LVH") ||
    wfHasLvh;
  const isolatedLvhMimic = aiHasLvh && !aiHasStrongMi;
  const dominantNsrWithoutMi = aiDominantNsr && !aiHasStrongMi;

  if (v2HasSt && Object.keys(stMap).length === 0 && stDep.length === 0) {
    const candSte: Record<string, number> = {};
    const candDep: string[] = [];
    const depFloor = aiHasIschemiaOrMi ? -0.8 : -1.0;
    for (const [ld, val] of v2StEntries) {
      const steFloor = (ld === "V2" || ld === "V3") ? 2.0 : 1.0;
      if (ld !== "aVR" && val >= steFloor) candSte[ld] = Number(val.toFixed(2));
      if (ld !== "aVR" && val <= depFloor) candDep.push(ld);
    }
    const steLeadSet = new Set(Object.keys(candSte));
    const antSte = ["V1", "V2", "V3", "V4"].filter((l) => steLeadSet.has(l));
    const infSte = ["II", "III", "aVF"].filter((l) => steLeadSet.has(l));
    const latSte = ["I", "aVL", "V5", "V6"].filter((l) => steLeadSet.has(l));
    const hasContiguousSte = antSte.length >= 2 || infSte.length >= 2 || latSte.length >= 2;
    const depSet = new Set(candDep);
    const hasTrueReciprocalDep =
      (infSte.length >= 2 && ["I", "aVL", "V1", "V2", "V3"].filter((l) => depSet.has(l)).length >= 2) ||
      (antSte.length >= 2 && ["II", "III", "aVF"].filter((l) => depSet.has(l)).length >= 2) ||
      (latSte.length >= 2 && ["II", "III", "aVF"].filter((l) => depSet.has(l)).length >= 2);
    const candSteEntries = Object.entries(candSte);
    const hasMarkedContiguousSte =
      hasContiguousSte &&
      candSteEntries.some(([ld, val]) => ((ld === "V2" || ld === "V3") ? val >= 3.0 : val >= 2.0));
    // Promote v2_onnx ST elevations into hard STEMI rules only when anatomically contiguous AND corroborated,
    // and never let isolated LVH discordant STE/strain or dominant NSR without strong MI trigger false STEMI CRITICAL.
    const steCorroborated =
      hasContiguousSte &&
      !isolatedLvhMimic &&
      !dominantNsrWithoutMi &&
      (aiHasIschemiaOrMi || hasTrueReciprocalDep || hasMarkedContiguousSte);

    if (steCorroborated) {
      for (const [ld, val] of candSteEntries) stMap[ld] = val;
    }
    if (!dominantNsrWithoutMi && !isolatedLvhMimic && candDep.length >= 2) {
      for (const ld of candDep) stDep.push(ld);
    }
  }
  if (v2?.t_amp_mv && typeof v2.t_amp_mv === "object" && twi.length === 0 && !dominantNsrWithoutMi && !isolatedLvhMimic) {
    const candTwi: string[] = [];
    for (const [ld, val] of Object.entries(v2.t_amp_mv)) {
      if (typeof val !== "number" || !Number.isFinite(val)) continue;
      if (ld !== "aVR" && ld !== "V1" && ld !== "III" && val <= -0.15) candTwi.push(ld);
    }
    if (candTwi.length >= 2) {
      for (const ld of candTwi) twi.push(ld);
    }
  }
  const stSigned: Record<string, number> = { ...stMap, ...(wfStAllowed ? wfSt : {}) };
  const stLists = stLeadLists(stSigned);
  const mergedStDep = Array.from(new Set([...stDep, ...stLists.depressionLeads]));
  const effectiveStMeasurable = modalData.st_measurable === true || v2HasSt || (hasWaveform && wfStAllowed);
  const hasStModel = (modalData.st_measurable === true || v2HasSt) && (Object.keys(stMap).length > 0 || stDep.length > 0 || twi.length > 0);
  type AiListEntry = {
    label: string;
    code: string | null;
    prob: number;
    uncertainty?: number;
    source?: string;
    signal_only?: boolean;
    requires_confirmation?: boolean;
    v3_uncorroborated?: boolean;
    v4_corroborated?: boolean;
  };
  if (!Array.isArray(modalData.ai_diagnoses)) modalData.ai_diagnoses = [];
  const aiList: AiListEntry[] = modalData.ai_diagnoses as AiListEntry[];

  // Heads whose own validation says they cannot separate positives from negatives. Their probability is
  // still reported, but it is reported as not evaluated rather than as a low risk: a 0.01 on this head is
  // not evidence that the patient is clear.
  const V2_UNRELIABLE_HEADS: Record<string, string> = {
    y_ACUTE_STEMI:
      "head AUC 0.723 with a median positive score of 0.0115 - it does not separate STEMI from non-STEMI, so its probability is not a measurement of this record",
  };
  const v2SignalCodes = new Set<string>();
  const v2FiredSignals: {
    head: string;
    code: string;
    label: string;
    prob: number;
    evaluated: boolean;
    reason: string | null;
    source: string;
  }[] = [];
  const v2Heads: {
    head: string;
    code: string;
    label: string;
    prob: number;
    fired: boolean;
    evaluated: boolean;
    reason: string | null;
    source: string;
    signal_only: boolean;
  }[] = [];

  // Every head the backend fired, kept at this scope so the Normal Sinus Rhythm guard can read it
  // without its own list of codes.
  const v2FiredHeads = new Set<string>();
  if (v2?.probs_v2) {
    const firedSet = new Set(Array.isArray(v2.fired_v2) ? v2.fired_v2 : []);
    for (const h of firedSet) v2FiredHeads.add(String(h));
    const p2 = v2.probs_v2;
    const V2_HEAD_MAP: Record<string, { code: string; label: string }> = {
      y_LVH: { code: "LVH", label: "Left Ventricular Hypertrophy (LVH)" },
      y_RVH: { code: "RVH", label: "Right Ventricular Hypertrophy (RVH)" },
      y_PVC: { code: "VENTRICULAR_ECTOPY", label: "Premature Ventricular Contractions (PVCs)" },
      y_PAC: { code: "ATRIAL_ECTOPY", label: "Premature Atrial Contractions (PACs)" },
      y_BIGU: { code: "PVC_BIGEMINY", label: "Ventricular Bigeminy (Alternating PVCs)" },
      y_CRBBB: { code: "RBBB", label: "Right Bundle Branch Block (RBBB)" },
      y_IRBBB: { code: "IRBBB", label: "Incomplete Right Bundle Branch Block (IRBBB)" },
      y_CLBBB: { code: "LBBB", label: "Left Bundle Branch Block (LBBB)" },
      y_ILBBB: { code: "ILBBB", label: "Incomplete Left Bundle Branch Block (ILBBB)" },
      y_LAFB: { code: "LAFB", label: "Left Anterior Fascicular Block (LAFB)" },
      y_LPFB: { code: "LPFB", label: "Left Posterior Fascicular Block (LPFB)" },
      y_PACE: { code: "PACEMAKER_RHYTHM", label: "Pacemaker Rhythm" },
      y_WPW: { code: "WPW_PATTERN", label: "WPW Pre-excitation" },
      y_AFIB: { code: "ATRIAL_FIBRILLATION", label: "Atrial Fibrillation" },
      y_AFLT: { code: "ATRIAL_FLUTTER", label: "Atrial Flutter" },
      y_IVCD: { code: "IVCD", label: "Non-Specific Intraventricular Conduction Delay (IVCD)" },
      y_STACH: { code: "SINUS_TACHYCARDIA", label: "Sinus Tachycardia (STach)" },
      // The three the map never carried. They fired and were dropped between the model and the response, so
      // an ischemia signal the printed interpretation itself agrees with never reached the page.
      y_ACUTE_STEMI: { code: "STEMI", label: "Acute Myocardial Infarction / STEMI pattern (model signal, needs confirmation)" },
      y_NSTEMI_ISCHEMIA: { code: "NSTEMI_ISCHEMIA", label: "Subendocardial Ischemia / NSTEMI pattern (model signal, needs confirmation)" },
      y_OLD_MI_WIDE: { code: "OLD_MI_WIDE", label: "Old Myocardial Infarction with wide Q waves (model signal, needs confirmation)" },
    };
    for (const [head, info] of Object.entries(V2_HEAD_MAP)) {
      const headProb = Number((p2[head] ?? 0).toFixed(4));
      const unreliableReason = V2_UNRELIABLE_HEADS[head] ?? null;
      v2Heads.push({
        head,
        code: info.code,
        label: info.label,
        prob: headProb,
        fired: firedSet.has(head),
        evaluated: unreliableReason === null,
        reason: unreliableReason,
        source: "v2_onnx_head",
        signal_only: true,
      });
      if (!firedSet.has(head)) continue;
      if (head === "y_BIGU" && (p2.y_PVC ?? 0) < 0.30) continue; // حارس BIGU
      if (head === "y_LPFB" && firedSet.has("y_RVH")) continue;  // حارس LPFB
      // A head is a model signal, never a diagnosis. It is reported with its probability in its own block
      // and is not pushed into the finding list: on 20 SSMCH records y_OLD_MI_WIDE fired at 0.98-0.999 on
      // five of seven normal hearts, so a fired head is not evidence for the finding it names, and it must
      // not set the urgency either.
      v2FiredSignals.push({
        head,
        code: info.code,
        label: info.label,
        prob: headProb,
        evaluated: unreliableReason === null,
        reason: unreliableReason,
        source: "v2_onnx_head",
      });
      // Wire reliable, calibrated V2 ONNX heads into the fusion pipeline as tagged neural signals
      // (keep y_OLD_MI_WIDE and unreliable heads like y_ACUTE_STEMI out of NSR suppression / aiList).
      if (unreliableReason === null && head !== "y_OLD_MI_WIDE") {
        v2SignalCodes.add(info.code);
        const alreadyInAi = aiList.some((d) => String(d.code) === info.code);
        if (!alreadyInAi && headProb >= 0.55) {
          aiList.push({
            label: info.label,
            code: info.code,
            prob: headProb,
            source: "v2_onnx_head",
            signal_only: true,
            requires_confirmation: true,
          });
        }
      }
    }
  }

  // --- V3_UNIFIED_MERGE ---
  const v3 = modalData.v3_unified && typeof modalData.v3_unified === "object"
    ? (modalData.v3_unified as {
        enabled?: boolean;
        prob_map?: Record<string, number>;
        fired_classes?: string[];
        brugada_prob?: number;
      })
    : null;
  // Pre-inspect v4 specialists so dedicated v4 heads take precedence over coarse/bundled v3 classes
  const v4Pre = (modalData.v4_specialists && typeof modalData.v4_specialists === "object") ? (modalData.v4_specialists as { stemi?: { fired_v4_stemi?: string[] }; rhythm?: { fired_v4_rhythm?: string[] }; qt?: { qtc_reliable?: boolean; long_qt_480_fired?: boolean; long_qt_500_fired?: boolean }; rare_er?: { fired_v5_rare_er?: string[] } }) : null;
  const v4StemiPresent = Boolean(v4Pre?.stemi && Array.isArray(v4Pre.stemi.fired_v4_stemi));
  const v4StemiFiredSet = new Set(Array.isArray(v4Pre?.stemi?.fired_v4_stemi) ? v4Pre!.stemi!.fired_v4_stemi! : []);
  const v4StemiHasAcute = v4StemiFiredSet.has("ACUTE_STEMI_ANTERIOR") || v4StemiFiredSet.has("ACUTE_STEMI_INFERIOR") || v4StemiFiredSet.has("ACUTE_STEMI_LATERAL") || v4StemiFiredSet.has("ACUTE_STEMI_POSTERIOR");
  const v4StemiHasMimicOrOld = v4StemiFiredSet.has("MIMIC_LBBB") || v4StemiFiredSet.has("MIMIC_RBBB") || v4StemiFiredSet.has("MIMIC_LVH_STRAIN") || v4StemiFiredSet.has("OLD_Q_WAVE_MI");
  const v4RhythmPresent = Boolean(v4Pre?.rhythm && Array.isArray(v4Pre.rhythm.fired_v4_rhythm));
  const v4RhythmFiredSet = new Set(Array.isArray(v4Pre?.rhythm?.fired_v4_rhythm) ? v4Pre!.rhythm!.fired_v4_rhythm! : []);
  const v4RhythmHasHighAvb = v4RhythmFiredSet.has("COMPLETE_HEART_BLOCK") || v4RhythmFiredSet.has("HIGH_GRADE_OR_MOBITZ_II");
  const v4QtReliableNoLongQt = Boolean(v4Pre?.qt?.qtc_reliable === true && !v4Pre.qt.long_qt_480_fired && !v4Pre.qt.long_qt_500_fired);
  // If v4 STEMI specialist ran and explicitly identified a mimic/old MI without acute STEMI, strip coarse legacy STEMI from aiList
  if (v4StemiPresent && !v4StemiHasAcute && v4StemiHasMimicOrOld) {
    for (let idx = aiList.length - 1; idx >= 0; idx--) {
      const c = String(aiList[idx]?.code ?? "");
      const src = String((aiList[idx] as { source?: string })?.source ?? "");
      if (src === "subtle_omi_camera_v53" || src === "subtle_omi_camera_v52") continue;
      if (c === "STEMI" || c === "POSTERIOR_STEMI" || c === "ANTERIOR_SEPTAL_MI" || c === "INFERIOR_POSTERIOR_MI" || c === "LATERAL_MI") aiList.splice(idx, 1);
    }
  }
  // If v4 QT specialist is reliable and cleared Long QT, strip coarse legacy LONG_QT (e.g., v3 LONG_QT_OR_ECTOPY on PVCs)
  if (v4QtReliableNoLongQt) {
    for (let idx = aiList.length - 1; idx >= 0; idx--) {
      const c = String(aiList[idx]?.code ?? "");
      if (c === "LONG_QT" || c === "LONG_QT_CRITICAL") aiList.splice(idx, 1);
    }
  }
  const v5RarePresent = Boolean(v4Pre?.rare_er && Array.isArray(v4Pre.rare_er.fired_v5_rare_er));
  const v5RareFiredSet = new Set(Array.isArray(v4Pre?.rare_er?.fired_v5_rare_er) ? v4Pre!.rare_er!.fired_v5_rare_er! : []);
  // Commercial compliance & zero-hijack: strip legacy neural BRUGADA_TYPE_1 predictions;
  // Type-1 Brugada is emitted strictly via textbook clinical morphology criteria (or explicit clinician card).
  for (let idx = aiList.length - 1; idx >= 0; idx--) {
    const src = String((aiList[idx] as { source?: string })?.source ?? "");
    if (src === "subtle_omi_camera_v53") continue;
    if (String(aiList[idx]?.code ?? "") === "BRUGADA_TYPE_1") aiList.splice(idx, 1);
  }
  if (v3?.enabled) {
    const v3Fired = new Set(Array.isArray(v3.fired_classes) ? v3.fired_classes : []);
    const v3Probs = v3.prob_map ?? {};
    const V3_CLASS_MAP: Record<string, { code: string; label: string }> = {
      BRUGADA_TYPE_1: { code: "BRUGADA_TYPE_1", label: "Brugada Pattern (Type 1)" },
      ANTERIOR_SEPTAL_MI: { code: "STEMI", label: "Anterior / Septal MI (STEMI)" },
      INFERIOR_POSTERIOR_MI: { code: "STEMI", label: "Inferior / Posterior MI (STEMI)" },
      LATERAL_MI: { code: "STEMI", label: "Lateral MI (STEMI)" },
      ACUTE_STEMI: { code: "STEMI", label: "Acute STEMI" },
      HIGH_GRADE_AV_BLOCK: { code: "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", label: "High-Grade / Complete AV Block" },
      SINUS_TACHYCARDIA: { code: "SINUS_TACHYCARDIA", label: "Sinus Tachycardia" },
    };
    for (const cls of v3Fired) {
      const info = V3_CLASS_MAP[cls];
      if (!info) continue;
      // Do not allow coarse v3 MI classes to fabricate STEMI CRITICAL when v4 STEMI specialist ruled out acute STEMI
      if (info.code === "STEMI" && v4StemiPresent && !v4StemiHasAcute) continue;
      // Do not allow coarse v3 HIGH_GRADE_AV_BLOCK to fabricate 2:1 AVB when v4 Rhythm specialist did not confirm high-grade/complete AVB (or already fired COMPLETE_HEART_BLOCK)
      if (cls === "HIGH_GRADE_AV_BLOCK" && v4RhythmPresent && (!v4RhythmHasHighAvb || v4RhythmFiredSet.has("COMPLETE_HEART_BLOCK"))) continue;
      // Commercial compliance & zero-hijack: never emit BRUGADA_TYPE_1 from coarse v3 neural head
      if (cls === "BRUGADA_TYPE_1") continue;
      const pr = Number((v3Probs[cls] ?? 0).toFixed(4));
      if (pr <= 0) continue;
      const existing = aiList.find((d) => String(d.code) === info.code);
      if (!existing) {
        aiList.push({
          label: info.label,
          code: info.code,
          prob: pr,
          source: "v3_unified_onnx",
        });
      } else if (
        pr > existing.prob &&
        existing.source !== "subtle_omi_camera_v53" &&
        existing.source !== "subtle_omi_camera_v52" &&
        existing.source !== "rhythm_avb_pwave_v52" &&
        existing.source !== "v4_stemi_specialist"
      ) {
        existing.prob = pr;
        existing.source = "v3_unified_onnx";
      }
    }
    const v3MiKeys = ["ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "ACUTE_STEMI"];
    const v3HasMi = v3MiKeys.some((k) => v3Fired.has(k) || (v3Probs[k] ?? 0) >= 0.45);
    if (!v3HasMi) {
      for (const d of aiList) {
        if (
          d.source !== "v3_unified_onnx" &&
          d.source !== "v4_stemi_specialist" &&
          d.source !== "subtle_omi_camera_v53" &&
          d.source !== "subtle_omi_camera_v52" &&
          d.source !== "rhythm_avb_pwave_v52" &&
          (d.code === "STEMI" || d.code === "ANTERIOR_SEPTAL_MI" || d.code === "INFERIOR_POSTERIOR_MI" || d.code === "LATERAL_MI")
        ) {
          d.v3_uncorroborated = true;
        }
      }
    }
  }

  // --- V4_SPECIALISTS_MERGE (STEMI/NSTEMI + QT + Rhythm/AV-Block/Conduction) ---
  type V4StemiPayload = {
    probs_v4_stemi?: Record<string, number>;
    fired_v4_stemi?: string[];
    stemi_corroborated_territories?: string[];
    st_j60_mm_v4?: Record<string, number>;
    t_amp_mv_v4?: Record<string, number>;
  };
  type V4QtPayload = {
    qt_ms?: number;
    qtc_bazett_ms?: number;
    qtc_fridericia_ms?: number;
    hr_bpm?: number;
    qrs_ms?: number;
    qtc_sigma_ms?: number;
    qtc_reliable?: boolean;
    p_long_qt_480?: number;
    p_long_qt_500?: number;
    long_qt_480_fired?: boolean;
    long_qt_500_fired?: boolean;
  };
  type V4RhythmPayload = {
    probs_v4_rhythm?: Record<string, number>;
    fired_v4_rhythm?: string[];
  };
  type V5RareErPayload = {
    probs_v5_rare_er?: Record<string, number>;
    fired_v5_rare_er?: string[];
    nsr_guard_p?: number;
  };
  type V5ChamberVoltagePayload = {
    probs_v5_chamber_voltage?: Record<string, number>;
    fired_v5_chamber_voltage?: string[];
    accepted_heads?: string[];
    nsr_guard_p?: number;
  };
  const v4 = modalData.v4_specialists && typeof modalData.v4_specialists === "object"
    ? (modalData.v4_specialists as {
        loaded?: Record<string, boolean>;
        stemi?: V4StemiPayload | null;
        qt?: V4QtPayload | null;
        rhythm?: V4RhythmPayload | null;
        rare_er?: V5RareErPayload | null;
        chamber_voltage?: V5ChamberVoltagePayload | null;
      })
    : null;

  const upsertV4Ai = (
    code: string,
    label: string,
    prob: number,
    source: string,
    opts?: { signal_only?: boolean; requires_confirmation?: boolean; v4_corroborated?: boolean }
  ) => {
    const existing = aiList.find((d) => String(d.code) === code);
    if (!existing) {
      aiList.push({
        label,
        code,
        prob: Number(prob.toFixed(4)),
        source,
        ...(opts?.signal_only ? { signal_only: true } : {}),
        ...(opts?.requires_confirmation ? { requires_confirmation: true } : {}),
        ...(opts?.v4_corroborated ? { v4_corroborated: true } : {}),
      });
    } else if (prob > existing.prob || existing.v3_uncorroborated || opts?.v4_corroborated) {
      existing.prob = Math.max(existing.prob, Number(prob.toFixed(4)));
      existing.source = source;
      if (opts?.v4_corroborated) existing.v4_corroborated = true;
      if (!opts?.signal_only) {
        delete existing.signal_only;
        delete existing.v3_uncorroborated;
      }
    }
  };

  const demoPre = (modalData.demographics || {}) as { age?: number | null; sex?: "male" | "female" | "unknown" | null };
  const effAgePre = cards.age ?? demoPre.age ?? null;
  const effSexPre: "male" | "female" | "unknown" = (cards.sex ?? demoPre.sex ?? "unknown") as "male" | "female" | "unknown";
  // ESC / ACC-AHA Age & Sex-specific V2-V3 STEMI ST-elevation thresholds:
  // Female: >= 1.5 mm | Male < 40y: >= 2.5 mm | Male >= 40y or unknown: >= 2.0 mm (1.5 mm if v4_stemi already corroborated)
  const getV2V3SteFloor = (corroborated: boolean): number => {
    if (effSexPre === "female") return 1.5;
    if (effSexPre === "male") return (effAgePre != null && effAgePre < 40) ? 2.5 : 2.0;
    return corroborated ? 1.5 : 2.0;
  };

  let v4HasSt = false;
  if (v4?.stemi && typeof v4.stemi === "object") {
    const stProbs = v4.stemi.probs_v4_stemi ?? {};
    const stFired = new Set(Array.isArray(v4.stemi.fired_v4_stemi) ? v4.stemi.fired_v4_stemi : []);
    const V4_STEMI_MAP: Record<string, { code: string; label: string; signal_only?: boolean }> = {
      ACUTE_STEMI_ANTERIOR: { code: "STEMI", label: "Acute Anterior STEMI (v4 Specialist)" },
      ACUTE_STEMI_INFERIOR: { code: "STEMI", label: "Acute Inferior STEMI (v4 Specialist)" },
      ACUTE_STEMI_LATERAL: { code: "STEMI", label: "Acute Lateral STEMI (v4 Specialist)" },
      ACUTE_STEMI_POSTERIOR: { code: "POSTERIOR_STEMI", label: "Acute Posterior STEMI (v4 Specialist)" },
      NSTEMI_STD_TWI: { code: "NSTEMI_ISCHEMIA", label: "Subendocardial Ischemia / NSTEMI (v4 Specialist)" },
      OLD_Q_WAVE_MI: { code: "OLD_MI_WIDE", label: "Old Q-Wave Myocardial Infarction (v4 Specialist)", signal_only: true },
      MIMIC_LVH_STRAIN: { code: "LVH", label: "LVH with Strain Pattern (v4 Specialist)", signal_only: true },
      MIMIC_LBBB: { code: "LBBB", label: "Left Bundle Branch Block (v4 Specialist)", signal_only: true },
      MIMIC_RBBB: { code: "RBBB", label: "Right Bundle Branch Block (v4 Specialist)", signal_only: true },
    };
    const corroboratedTerritories = new Set(
      (Array.isArray(v4.stemi.stemi_corroborated_territories) ? v4.stemi.stemi_corroborated_territories : [])
        .map((t) => String(t).toLowerCase())
    );
    const isV4HeadCorroborated = (h: string): boolean => {
      const hl = h.toLowerCase();
      if (corroboratedTerritories.has(hl)) return true;
      if (h === "ACUTE_STEMI_ANTERIOR") return corroboratedTerritories.has("anterior") || corroboratedTerritories.has("anteroseptal") || corroboratedTerritories.has("septal");
      if (h === "ACUTE_STEMI_INFERIOR") return corroboratedTerritories.has("inferior");
      if (h === "ACUTE_STEMI_LATERAL") return corroboratedTerritories.has("lateral") || corroboratedTerritories.has("high_lateral") || corroboratedTerritories.has("anterolateral");
      if (h === "ACUTE_STEMI_POSTERIOR") return corroboratedTerritories.has("posterior");
      return false;
    };
    const posteriorUncorroboratedLow =
      stFired.has("ACUTE_STEMI_POSTERIOR") &&
      !isV4HeadCorroborated("ACUTE_STEMI_POSTERIOR") &&
      Number(stProbs["ACUTE_STEMI_POSTERIOR"] ?? 0) < 0.35;
    const v4StemiFired =
      stFired.has("ACUTE_STEMI_ANTERIOR") ||
      stFired.has("ACUTE_STEMI_INFERIOR") ||
      stFired.has("ACUTE_STEMI_LATERAL") ||
      (stFired.has("ACUTE_STEMI_POSTERIOR") && !posteriorUncorroboratedLow);
    const v4NstemiFired = stFired.has("NSTEMI_STD_TWI");

    const v4RhyFiredPre = new Set(Array.isArray(v4?.rhythm?.fired_v4_rhythm) ? v4.rhythm.fired_v4_rhythm : []);
    const hasConfounderMimic =
      stFired.has("MIMIC_RBBB") ||
      stFired.has("MIMIC_LBBB") ||
      stFired.has("MIMIC_LVH_STRAIN") ||
      v4RhyFiredPre.has("RBBB") ||
      v4RhyFiredPre.has("LBBB") ||
      v4RhyFiredPre.has("WPW_PATTERN") ||
      v4RhyFiredPre.has("PACEMAKER_RHYTHM") ||
      v4RhyFiredPre.has("ATRIAL_FLUTTER");
    const pureNsrStemiProb = Number(stProbs["PURE_NSR"] ?? 0);

    for (const h of stFired) {
      const info = V4_STEMI_MAP[h];
      if (!info) continue;
      // Keep weak/confounded OLD_Q_WAVE_MI out of primary aiList so unconfirmed Q-wave signals never hijack #1 on normal/LVH/BBB photos;
      // allow promotion ONLY when v4 STEMI is highly confident (>=0.85), PURE_NSR < 0.25, and zero bundle-branch/LVH/WPW/pacemaker mimics fired.
      if (h === "OLD_Q_WAVE_MI") {
        const oldMiProb = Number(stProbs["OLD_Q_WAVE_MI"] ?? 0);
        if (oldMiProb < 0.85 || pureNsrStemiProb >= 0.25 || hasConfounderMimic) continue;
      }
      if (h === "ACUTE_STEMI_POSTERIOR" && posteriorUncorroboratedLow) continue;
      const pr = Number((stProbs[h] ?? 0).toFixed(4));
      if (pr <= 0) continue;
      if (h === "MIMIC_LVH_STRAIN" && pr < 0.50) continue;
      const headCorroborated = isV4HeadCorroborated(h);
      upsertV4Ai(info.code, info.label, pr, "v4_stemi_specialist", {
        signal_only: info.signal_only,
        requires_confirmation: info.signal_only,
        v4_corroborated: headCorroborated,
      });
    }

    // Upgrade confirmed Acute STEMI label with V5 STEMI Territory & Culprit Artery Specialist (0.93-0.98 AUROC)
    const v5Terr = (v4 as Record<string, unknown>)?.stemi_territory_v5 as {
      territory_summary?: string | null;
      likely_culprit?: string | null;
      likely_culprit_prob?: number | null;
      fired_territories?: string[];
      st_j60_mm_v5?: Record<string, number>;
    } | undefined;
    if (v4StemiFired && v5Terr && typeof v5Terr.territory_summary === "string" && v5Terr.territory_summary.trim()) {
      const culpritSuffix = v5Terr.likely_culprit ? ` — Likely ${v5Terr.likely_culprit}` : "";
      const localizedLabel = `Acute ${v5Terr.territory_summary} STEMI${culpritSuffix}`;
      for (const item of aiList) {
        if (item.code === "STEMI" || item.code === "POSTERIOR_STEMI") {
          item.label = localizedLabel;
        }
      }
    }
    if (v4StemiFired && v5Terr?.st_j60_mm_v5 && typeof v5Terr.st_j60_mm_v5 === "object") {
      for (const [ld, val] of Object.entries(v5Terr.st_j60_mm_v5)) {
        if (typeof val !== "number" || !Number.isFinite(val)) continue;
        const steFloor = (ld === "V2" || ld === "V3") ? getV2V3SteFloor(v4StemiFired) : 0.9;
        if (ld !== "aVR" && val >= steFloor && !(typeof stMap[ld] === "number" && stMap[ld] >= steFloor)) {
          stMap[ld] = Number(val.toFixed(2));
          stSigned[ld] = Number(val.toFixed(2));
        }
      }
    }

    // Populate per-lead ST/T measurements from v4's calibrated st_j60_mm_v4 (0.443mm Tail MAE)
    // when v4 STEMI or NSTEMI fired and stMap/stDep are still empty.
    const v4StEntries = v4.stemi.st_j60_mm_v4 && typeof v4.stemi.st_j60_mm_v4 === "object"
      ? Object.entries(v4.stemi.st_j60_mm_v4).filter(([, val]) => typeof val === "number" && Number.isFinite(val))
      : [];
    if (v4StEntries.length > 0 && (v4StemiFired || v4NstemiFired)) {
      v4HasSt = true;
      if (v4StemiFired) {
        for (const [ld, val] of v4StEntries) {
          const steFloor = (ld === "V2" || ld === "V3") ? getV2V3SteFloor(v4StemiFired) : 0.9;
          if (ld !== "aVR" && val >= steFloor && !(typeof stMap[ld] === "number" && stMap[ld] >= steFloor)) {
            stMap[ld] = Number(val.toFixed(2));
            stSigned[ld] = Number(val.toFixed(2));
          }
        }
      }
      if ((v4StemiFired || v4NstemiFired) && stDep.length === 0) {
        for (const [ld, val] of v4StEntries) {
          if (ld !== "aVR" && val <= -0.8) {
            stDep.push(ld);
            if (!mergedStDep.includes(ld)) mergedStDep.push(ld);
          }
        }
      }
    }
    if (v4.stemi.t_amp_mv_v4 && typeof v4.stemi.t_amp_mv_v4 === "object" && (v4StemiFired || v4NstemiFired) && twi.length === 0) {
      for (const [ld, val] of Object.entries(v4.stemi.t_amp_mv_v4)) {
        if (typeof val === "number" && Number.isFinite(val) && ld !== "aVR" && ld !== "V1" && ld !== "III" && val <= -0.15) {
          twi.push(ld);
        }
      }
    }
  }

  if (v4?.qt && typeof v4.qt === "object") {
    const qt4 = v4.qt;
    if (qt4.qtc_reliable === true) {
      const qtcF = typeof qt4.qtc_fridericia_ms === "number" && Number.isFinite(qt4.qtc_fridericia_ms) ? qt4.qtc_fridericia_ms : null;
      const p500 = typeof qt4.p_long_qt_500 === "number" && Number.isFinite(qt4.p_long_qt_500) ? qt4.p_long_qt_500 : 0;
      const p480 = typeof qt4.p_long_qt_480 === "number" && Number.isFinite(qt4.p_long_qt_480) ? qt4.p_long_qt_480 : 0;
      // v4_qt_specialist_report.json thresholds sit at 0.20 search floor; require either genuine probability (>=0.55)
      // or corroborated Fridericia QTc >= 480/500 ms so normal QTc hearts are never inflated to 0.65 LONG_QT.
      const strong500 = qt4.long_qt_500_fired && (p500 >= 0.55 || (qtcF != null && qtcF >= 500 && p500 >= 0.35));
      const strong480 = qt4.long_qt_480_fired && ((p480 >= 0.55 && (qtcF == null || qtcF >= 465)) || (qtcF != null && qtcF >= 480 && p480 >= 0.35));
      if (strong500) {
        upsertV4Ai("LONG_QT", `Prolonged QTc >= 500 ms (v4 QT Specialist, QTcF ${qtcF ?? "?"} ms)`, Math.max(p500, 0.70), "v4_qt_specialist");
      } else if (strong480) {
        upsertV4Ai("LONG_QT", `Prolonged QTc >= 480 ms (v4 QT Specialist, QTcF ${qtcF ?? "?"} ms)`, Math.max(p480, 0.65), "v4_qt_specialist");
      }
    }
  }

  if (v4?.rhythm && typeof v4.rhythm === "object") {
    const rProbs = v4.rhythm.probs_v4_rhythm ?? {};
    const rFired = new Set(Array.isArray(v4.rhythm.fired_v4_rhythm) ? v4.rhythm.fired_v4_rhythm : []);
    const V4_RHYTHM_MAP: Record<string, { code: string; label: string }> = {
      VENTRICULAR_TACHYCARDIA: { code: "VENTRICULAR_TACHYCARDIA", label: "Ventricular Tachycardia (v4 Specialist)" },
      COMPLETE_HEART_BLOCK: { code: "COMPLETE_HEART_BLOCK", label: "Complete Heart Block (3rd-Degree AV Block, v4 Specialist)" },
      HIGH_GRADE_OR_MOBITZ_II: { code: "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", label: "High-Grade / Mobitz II AV Block (v4 Specialist)" },
      MOBITZ_I_AV_BLOCK: { code: "MOBITZ_I_AV_BLOCK", label: "Mobitz Type I (Wenckebach) AV Block (v4 Specialist)" },
      FIRST_DEGREE_AV_BLOCK: { code: "FIRST_DEGREE_AV_BLOCK", label: "First-Degree AV Block (v4 Specialist)" },
      SVT_NARROW: { code: "SVT_NARROW", label: "Supraventricular Tachycardia (SVT, v4 Specialist)" },
      ATRIAL_FIBRILLATION: { code: "ATRIAL_FIBRILLATION", label: "Atrial Fibrillation (v4 Specialist)" },
      ATRIAL_FLUTTER: { code: "ATRIAL_FLUTTER", label: "Atrial Flutter (v4 Specialist)" },
      RBBB: { code: "RBBB", label: "Right Bundle Branch Block (v4 Specialist)" },
      LBBB: { code: "LBBB", label: "Left Bundle Branch Block (v4 Specialist)" },
      LAFB: { code: "LAFB", label: "Left Anterior Fascicular Block (v4 Specialist)" },
      WPW_PATTERN: { code: "WPW_PATTERN", label: "WPW Pre-excitation Pattern (v4 Specialist)" },
      PACEMAKER_RHYTHM: { code: "PACEMAKER_RHYTHM", label: "Pacemaker Rhythm (v4 Specialist)" },
      EARLY_REPOLARIZATION: { code: "EARLY_REPOLARIZATION", label: "Early Repolarization (v4 Specialist)" },
      PVC_ECTOPY: { code: "VENTRICULAR_ECTOPY", label: "Premature Ventricular Contractions (PVCs, v4 Specialist)" },
      SINUS_BRADYCARDIA: { code: "SINUS_BRADYCARDIA", label: "Sinus Bradycardia (v4 Specialist)" },
      SINUS_TACHYCARDIA: { code: "SINUS_TACHYCARDIA", label: "Sinus Tachycardia (v4 Specialist)" },
    };
    const V4_RHYTHM_MIN_PROB: Partial<Record<string, number>> = {
      PVC_ECTOPY: 0.45,
      EARLY_REPOLARIZATION: 0.45,
      COMPLETE_HEART_BLOCK: 0.55,
      VENTRICULAR_TACHYCARDIA: 0.55,
      PACEMAKER_RHYTHM: 0.82,
    };
    const effHrForRhy = pickNum("hr_bpm");
    const v52RhyProbs: Record<string, number> = (v4 as { v52_specialists?: { rhythm_avb?: { probs?: Record<string, number> } } })?.v52_specialists?.rhythm_avb?.probs ?? {};
    const hasV52RhyProbs = Object.keys(v52RhyProbs).length > 0;
    const V52_SHARED_RHY_CLASSES = new Set(["ATRIAL_FIBRILLATION", "ATRIAL_FLUTTER", "LBBB", "RBBB", "COMPLETE_HEART_BLOCK", "SVT_NARROW"]);
    const v4StemiMimicLbbb = Array.isArray(v4?.stemi?.fired_v4_stemi) && v4.stemi.fired_v4_stemi.includes("MIMIC_LBBB");
    for (const h of rFired) {
      const info = V4_RHYTHM_MAP[h];
      if (!info) continue;
      if (hasV52RhyProbs && V52_SHARED_RHY_CLASSES.has(h) && Number(v52RhyProbs[h] ?? 0) < 0.35) {
        if (!(h === "LBBB" && (v4StemiMimicLbbb || Number(rProbs[h] ?? 0) >= 0.65))) continue;
      }
      const pr = Number((rProbs[h] ?? 0).toFixed(4));
      if (pr <= 0) continue;
      const minFloor = V4_RHYTHM_MIN_PROB[h] ?? 0;
      if (pr < minFloor) continue;
      // v6.4 Physiological HR hard guards (independent of inflated raw model probabilities)
      if (h === "COMPLETE_HEART_BLOCK" && effHrForRhy != null && (effHrForRhy >= 85 || (effHrForRhy >= 75 && pr < 0.92))) continue;
      if (h === "HIGH_GRADE_OR_MOBITZ_II" && effHrForRhy != null && effHrForRhy >= 85) continue;
      if (h === "VENTRICULAR_TACHYCARDIA" && effHrForRhy != null && effHrForRhy < 105 && pr < 0.78) continue;
      upsertV4Ai(info.code, info.label, pr, "v4_rhythm_specialist");
    }
    // If v4 Rhythm fired COMPLETE_HEART_BLOCK, remove weaker 2:1 AVB so Complete Heart Block (CRITICAL) is never downgraded
    if (rFired.has("COMPLETE_HEART_BLOCK")) {
      for (let idx = aiList.length - 1; idx >= 0; idx--) {
        if (String(aiList[idx]?.code ?? "") === "HIGH_GRADE_OR_2_TO_1_AV_BLOCK") aiList.splice(idx, 1);
      }
    }
  }

  if (v4?.rare_er && typeof v4.rare_er === "object") {
    const rareProbs = v4.rare_er.probs_v5_rare_er ?? {};
    const rareFired = new Set(Array.isArray(v4.rare_er.fired_v5_rare_er) ? v4.rare_er.fired_v5_rare_er : []);
    const V5_RARE_ER_MAP: Record<string, { code: string; label: string }> = {
      DE_WINTER_T_WAVES: { code: "DE_WINTER_T_WAVES", label: "De Winter T-Wave Pattern (v5.3 Specialist)" },
      HYPERKALEMIA: { code: "HYPERKALEMIA", label: "Hyperkalemia (v5.3 Specialist)" },
      HYPERKALEMIA_SEVERE: { code: "HYPERKALEMIA_SEVERE", label: "Severe Hyperkalemia / Wide-QRS Sine-Wave Pattern (v5.3 Specialist)" },
      HYPERACUTE_T_WAVES: { code: "HYPERACUTE_T_WAVES", label: "Hyperacute T-Waves / Early OMI (v5.3 Specialist)" },
      LMCA_OCCLUSION: { code: "LMCA_OCCLUSION", label: "aVR / Left Main / 3-Vessel OMI Pattern (v5.3 Specialist)" },
      SGARBOSSA_POSITIVE: { code: "SGARBOSSA_POSITIVE", label: "Modified Sgarbossa-Positive OMI in LBBB (v5.3 Specialist)" },
      BRUGADA_TYPE_1: { code: "BRUGADA_TYPE_1", label: "Brugada Type 1 Pattern (v5.3 Specialist)" },
      ACUTE_PERICARDITIS: { code: "ACUTE_PERICARDITIS", label: "Acute Pericarditis (v5.3 Specialist)" },
      VENTRICULAR_TACHYCARDIA: { code: "VENTRICULAR_TACHYCARDIA", label: "Ventricular Tachycardia (v5 Rare-ER Specialist)" },
      WELLENS_SYNDROME: { code: "WELLENS_SYNDROME", label: "Wellens Syndrome (v5.3 Specialist)" },
      ACUTE_STEMI_POSTERIOR: { code: "POSTERIOR_STEMI", label: "Acute Posterior STEMI / OMI (v5.3 Specialist)" },
      HIGH_GRADE_OR_2_TO_1_AV_BLOCK: { code: "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", label: "High-Grade / Mobitz II / 2:1 AV Block (v5.3 Specialist)" },
      COMPLETE_HEART_BLOCK: { code: "COMPLETE_HEART_BLOCK", label: "Complete Heart Block / AV Dissociation (v5.3 Specialist)" },
      SINUS_BRADYCARDIA: { code: "SINUS_BRADYCARDIA", label: "Sinus Bradycardia (v5 Rare-ER Specialist)" },
      PVC_ECTOPY: { code: "VENTRICULAR_ECTOPY", label: "Premature Ventricular Contractions (PVCs, v5 Rare-ER Specialist)" },
    };
    const V5_RARE_ER_MIN_PROB: Partial<Record<string, number>> = {
      WELLENS_SYNDROME: 0.60,
      DE_WINTER_T_WAVES: 0.55,
      HYPERKALEMIA: 0.55,
      HYPERKALEMIA_SEVERE: 0.62,
      HYPERACUTE_T_WAVES: 0.60,
      LMCA_OCCLUSION: 0.60,
      SGARBOSSA_POSITIVE: 0.60,
      BRUGADA_TYPE_1: 0.60,
      ACUTE_PERICARDITIS: 0.55,
      VENTRICULAR_TACHYCARDIA: 0.58,
      ACUTE_STEMI_POSTERIOR: 0.55,
      HIGH_GRADE_OR_2_TO_1_AV_BLOCK: 0.62,
      COMPLETE_HEART_BLOCK: 0.65,
    };
    const effHrForRare = pickNum("hr_bpm");
    for (const h of rareFired) {
      const info = V5_RARE_ER_MAP[h];
      if (!info) continue;
      const pr = Number((rareProbs[h] ?? 0).toFixed(4));
      if (pr <= 0) continue;
      const minFloor = V5_RARE_ER_MIN_PROB[h] ?? 0;
      if (pr < minFloor) continue;
      if (h === "VENTRICULAR_TACHYCARDIA" && effHrForRare != null && effHrForRare < 105 && pr < 0.78) continue;
      upsertV4Ai(info.code, info.label, pr, "v5_rare_er_specialist", { v4_corroborated: true });
    }
  }

  // --- V5.3_CHAMBER_VOLTAGE_MERGE (Accepted Fold-10 Heads: RAE, LOW_VOLTAGE, VENTRICULAR_TRIGEMINY, LONG_QT) ---
  if (v4?.chamber_voltage && typeof v4.chamber_voltage === "object") {
    const cvProbs = v4.chamber_voltage.probs_v5_chamber_voltage ?? {};
    const cvFired = new Set(Array.isArray(v4.chamber_voltage.fired_v5_chamber_voltage) ? v4.chamber_voltage.fired_v5_chamber_voltage : []);
    const V5_CV_MAP: Record<string, { code: string; label: string }> = {
      RAE: { code: "RIGHT_ATRIAL_ENLARGEMENT", label: "Right Atrial Enlargement (v5.3 Specialist)" },
      LOW_VOLTAGE: { code: "LOW_QRS_VOLTAGE", label: "Low QRS Voltage (v5.3 Specialist)" },
      VENTRICULAR_TRIGEMINY: { code: "VENTRICULAR_TRIGEMINY", label: "Ventricular Trigeminy (v5.3 Specialist)" },
      LONG_QT: { code: "LONG_QT", label: "Prolonged QTc / Long QT (v5.3 Specialist)" },
    };
    const measuredQtcForV5 = pickNum("qtc_ms");
    for (const h of cvFired) {
      if (h === "LONG_QT" && v4QtReliableNoLongQt) continue;
      const info = V5_CV_MAP[h];
      if (!info) continue;
      const pr = Number((cvProbs[h] ?? 0).toFixed(4));
      if (pr <= 0) continue;
      if (h === "LONG_QT") {
        // v5_chamber_voltage LONG_QT sits at 0.20 search floor: require strong confidence (>=0.65)
        // AND either reliable v4 QT corroboration or measured QTc >= 470 ms so noisy photos never crowd Top-3
        const hasQtcSupport = v4?.qt?.qtc_reliable === true || (measuredQtcForV5 != null && measuredQtcForV5 >= 470);
        if (pr < 0.65 || !hasQtcSupport) continue;
      }
      if (h === "LOW_VOLTAGE" && pr < 0.55) continue;
      upsertV4Ai(info.code, info.label, pr, "v5_chamber_voltage_specialist");
    }
  }

  // --- AUTHORITATIVE V4.1 ARREST SPECIALIST PRECEDENCE GUARD ---
  // Prevent v2_onnx (y_AFLT) or v4_rhythm (ATRIAL_FLUTTER) from re-injecting non-arrest mimics
  // after backend V4.1 Arrest Specialist promoted VF_OR_POLYMORPHIC_VT / VT_MONOMORPHIC / ASYSTOLE.
  {
    const ac = (modalData as Record<string, unknown>)?.arrest_crosscheck as Record<string, unknown> | null | undefined;
    const promoted = typeof ac?.promoted === "string" ? ac.promoted : "";
    if (promoted === "VF_OR_POLYMORPHIC_VT" || promoted === "ASYSTOLE_OR_SINUS_ARREST") {
      const blocked = new Set([
        "ATRIAL_FLUTTER", "ATRIAL_FIBRILLATION", "SVT_NARROW", "SVT_TACHYCARDIA",
        "NORMAL_SINUS_RHYTHM", "SINUS_BRADYCARDIA", "SINUS_TACHYCARDIA", "BRADYCARDIA",
        "FIRST_DEGREE_AV_BLOCK", "MOBITZ_I_AV_BLOCK", "EARLY_REPOLARIZATION",
        "VENTRICULAR_ECTOPY", "PVC_VENTRICULAR_ECTOPY", "PAC_ATRIAL_ECTOPY",
      ]);
      for (let idx = aiList.length - 1; idx >= 0; idx--) {
        const c = String(aiList[idx]?.code ?? "").toUpperCase();
        if (blocked.has(c)) aiList.splice(idx, 1);
      }
      canonicalizeAiDiagnoses(aiList as { code?: string | null; raw_class?: string | null }[]);
    } else if (promoted === "VT_MONOMORPHIC") {
      const blockedVt = new Set(["ATRIAL_FLUTTER", "SVT_NARROW", "SVT_TACHYCARDIA", "NORMAL_SINUS_RHYTHM"]);
      for (let idx = aiList.length - 1; idx >= 0; idx--) {
        const c = String(aiList[idx]?.code ?? "").toUpperCase();
        if (blockedVt.has(c)) aiList.splice(idx, 1);
      }
      canonicalizeAiDiagnoses(aiList as { code?: string | null; raw_class?: string | null }[]);
    }
  }

  // --- STRICT TEXTBOOK TYPE-1 BRUGADA MORPHOLOGY DETECTOR (Commercial-Safe, Zero Hijack) ---
  // Only emits BRUGADA_TYPE_1 when isolated V1/V2 coved ST >= 2.0 mm + negative T-wave in V1/V2
  // with NO competing acute STEMI territory, LBBB, LVH strain, Pacemaker, or Hyperkalemia.
  {
    const stJ60 = (v4?.stemi?.st_j60_mm_v4 && typeof v4.stemi.st_j60_mm_v4 === "object") ? v4.stemi.st_j60_mm_v4 : {};
    const tAmp = (v4?.stemi?.t_amp_mv_v4 && typeof v4.stemi.t_amp_mv_v4 === "object") ? v4.stemi.t_amp_mv_v4 : {};
    const v1St = Math.max(Number(stJ60["V1"] ?? 0), Number(stMap["V1"] ?? 0));
    const v2St = Math.max(Number(stJ60["V2"] ?? 0), Number(stMap["V2"] ?? 0));
    const v1NegT = (typeof tAmp["V1"] === "number" && tAmp["V1"] <= -0.15) || twi.includes("V1");
    const v2NegT = (typeof tAmp["V2"] === "number" && tAmp["V2"] <= -0.15) || twi.includes("V2");
    const hasIsolatedCovedV1V2 = (v1St >= 2.0 && v1NegT) || (v2St >= 2.0 && v2NegT);
    const otherLeadsSte = ["V3", "V4", "V5", "V6", "II", "III", "aVF", "I", "aVL"].some(
      (ld) => Math.max(Number(stJ60[ld] ?? 0), Number(stMap[ld] ?? 0)) >= 1.0
    );
    const hasBrugadaConfounder =
      v4StemiHasAcute ||
      v4StemiFiredSet.has("MIMIC_LBBB") ||
      v4StemiFiredSet.has("MIMIC_LVH_STRAIN") ||
      v4RhythmFiredSet.has("LBBB") ||
      v4RhythmFiredSet.has("PACEMAKER_RHYTHM") ||
      v5RareFiredSet.has("HYPERKALEMIA") ||
      otherLeadsSte;
    if (hasIsolatedCovedV1V2 && !hasBrugadaConfounder) {
      upsertV4Ai("BRUGADA_TYPE_1", "Brugada Type 1 Coved ST Morphology (V1-V2 >= 2 mm + Inverted T)", 0.82, "clinical_morphology_type1");
    }
  }


  // --- SMITH-MODIFIED SGARBOSSA CRITERIA (Acute MI / OMI inside LBBB or Ventricular Paced Rhythm) ---
  let sgarbossaResult: { positive: boolean; criteria_met: string[]; context: "LBBB" | "PACEMAKER" | null } = {
    positive: false,
    criteria_met: [],
    context: null,
  };
  {
    const hasLbbb = v4RhythmFiredSet.has("LBBB") || v4StemiFiredSet.has("MIMIC_LBBB") || aiList.some((d) => String(d.code) === "LBBB");
    const hasPaced = v4RhythmFiredSet.has("PACEMAKER_RHYTHM") || aiList.some((d) => String(d.code) === "PACEMAKER_RHYTHM");
    if (hasLbbb || hasPaced) {
      const stJ4 = (v4?.stemi?.st_j60_mm_v4 && typeof v4.stemi.st_j60_mm_v4 === "object") ? v4.stemi.st_j60_mm_v4 : {};
      const stJ5 = ((v4 as Record<string, unknown>)?.stemi_territory_v5 as { st_j60_mm_v5?: Record<string, number> } | undefined)?.st_j60_mm_v5 ?? {};
      const getLeadSt = (ld: string): number | null => {
        const vals = [stJ5[ld], stJ4[ld], stSigned[ld], stMap[ld]].filter((v): v is number => typeof v === "number" && Number.isFinite(v));
        return vals.length ? vals[0] : null;
      };
      const met: string[] = [];
      // Criterion 1: Concordant ST elevation >= 1.0 mm in positive-QRS LBBB leads (I, aVL, V5, V6)
      const concSteLeads = ["I", "aVL", "V5", "V6"].filter((ld) => {
        const v = getLeadSt(ld);
        return v != null && v >= 1.0;
      });
      if (concSteLeads.length > 0) {
        met.push(`Concordant ST elevation >= 1.0 mm in ${concSteLeads.join(", ")}`);
      }
      // Criterion 2: Concordant ST depression <= -1.0 mm in V1, V2, or V3
      const concStdLeads = ["V1", "V2", "V3"].filter((ld) => {
        const v = getLeadSt(ld);
        return v != null && v <= -1.0;
      });
      if (concStdLeads.length > 0) {
        met.push(`Concordant ST depression >= 1.0 mm in ${concStdLeads.join(", ")}`);
      }
      // Criterion 3: Extreme discordant ST elevation >= 5.0 mm in V1-V4
      const extDiscLeads = ["V1", "V2", "V3", "V4"].filter((ld) => {
        const v = getLeadSt(ld);
        return v != null && v >= 5.0;
      });
      if (extDiscLeads.length > 0) {
        met.push(`Excessively discordant ST elevation >= 5.0 mm in ${extDiscLeads.join(", ")}`);
      }
      if (met.length > 0) {
        sgarbossaResult = { positive: true, criteria_met: met, context: hasLbbb ? "LBBB" : "PACEMAKER" };
        upsertV4Ai(
          "SGARBOSSA_POSITIVE",
          `Acute MI in ${hasLbbb ? "LBBB" : "Paced Rhythm"} (Modified Sgarbossa Positive)`,
          0.88,
          "modified_sgarbossa_criteria"
        );
        upsertV4Ai(
          "STEMI",
          `Acute MI in ${hasLbbb ? "LBBB" : "Paced Rhythm"} (Modified Sgarbossa Positive)`,
          0.88,
          "modified_sgarbossa_criteria"
        );
      }
    }
  }

  // --- BOGOSSIAN QTc CORRECTION FOR WIDE QRS (LBBB / Pacemaker / QRS >= 120 ms) ---
  // Prevents false Long-QT alarms in LBBB/Paced rhythms using QTm = QT - 0.485 * QRS (Fridericia corrected).
  const leadPlacementCheck = (modalData.lead_placement_check && typeof modalData.lead_placement_check === "object")
    ? (modalData.lead_placement_check as {
        placement_subtype?: string;
        dextrocardia_suspect?: boolean;
        precordial_swap_alert?: boolean;
        limb_swap_suspect?: boolean;
        precordial_v1_v6_polarity?: Record<string, number>;
        limb_polarity?: Record<string, number>;
        clinical_note?: string | null;
      })
    : null;
  const dextrocardiaSuspect = Boolean(leadPlacementCheck?.dextrocardia_suspect);
  const hasArrestForPlacement = aiList.some((x) =>
    ["VF_OR_POLYMORPHIC_VT", "VT_MONOMORPHIC", "ASYSTOLE_OR_SINUS_ARREST", "VENTRICULAR_FIBRILLATION", "VENTRICULAR_TACHYCARDIA"].includes(String(x.code))
  );
  if (dextrocardiaSuspect && !hasArrestForPlacement) {
    upsertV4Ai(
      "DEXTROCARDIA_LEAD_REVERSAL",
      "True Dextrocardia Suspected (Inverted Lead I + Positive aVR + Reverse V1-V6 Progression — Repeat with V3R-V6R)",
      0.84,
      "lead_placement_physics"
    );
  }

  // v5.3-real Placement/Artifact Specialist (0.993-1.000 Fold-10 AUROC) -> surface Dextrocardia, Precordial Swap & Tremor/AC artifacts
  const v52PlcObj = (
    (v4 as Record<string, unknown> | null)?.v52_specialists as Record<string, unknown> | undefined
  )?.placement_artifact as { top_class?: string; top_prob?: number; probs?: Record<string, number> } | undefined;
  const v52PlcProbs = v52PlcObj?.probs ?? {};
  if (!hasArrestForPlacement && v52PlcObj) {
    const pDextro = Number(v52PlcProbs["TRUE_DEXTROCARDIA"] ?? 0);
    const pPrecSwap = Number(v52PlcProbs["PRECORDIAL_SWAP_V1_V4"] ?? 0);
    const pTremor = Number(v52PlcProbs["MUSCLE_TREMOR_PARKINSON"] ?? 0);
    const pAcNoise = Number(v52PlcProbs["AC_50_60HZ_OR_BASELINE_WANDER"] ?? 0);
    if (pDextro >= 0.85) {
      upsertV4Ai(
        "DEXTROCARDIA_LEAD_REVERSAL",
        "True Dextrocardia Suspected (v5.3-real Placement AI — Repeat with Right-Sided V3R–V6R)",
        Math.min(0.98, pDextro),
        "placement_artifact_v52"
      );
    }
    if (pPrecSwap >= 0.85) {
      upsertV4Ai(
        "LEAD_REVERSAL_RA_LA",
        "Precordial Lead Swap Suspected (V1–V4 Reversal — Verify Chest Electrode Placement)",
        Math.min(0.96, pPrecSwap),
        "placement_artifact_v52"
      );
    }
    if (pTremor >= 0.85) {
      upsertV4Ai(
        "ARTIFACT_LEAD_FAULT",
        "Muscle Tremor / Parkinsonian Artifact Detected (May Mimic Atrial Flutter — Repeat Tracing)",
        Math.min(0.96, pTremor),
        "placement_artifact_v52"
      );
    } else if (pAcNoise >= 0.88) {
      upsertV4Ai(
        "ARTIFACT_LEAD_FAULT",
        "50/60 Hz AC Interference or Baseline Wander Detected (Verify Grounding / Repeat Tracing)",
        Math.min(0.95, pAcNoise),
        "placement_artifact_v52"
      );
    }
  }

  let qtcBogossianMs: number | null = null;
  {
    const qtForBog = pickNum("qt_ms");
    const qrsForBog = pickNum("qrs_ms");
    const hrForBog = pickNum("hr_bpm");
    const isWideQrsBog =
      (qrsForBog != null && qrsForBog >= 120) ||
      v4RhythmFiredSet.has("LBBB") ||
      v4RhythmFiredSet.has("PACEMAKER_RHYTHM");
    if (isWideQrsBog && qtForBog != null && qrsForBog != null && hrForBog != null && hrForBog > 25) {
      const qtm = qtForBog - 0.485 * qrsForBog;
      const qtcB = qtm / Math.cbrt(60 / hrForBog);
      if (Number.isFinite(qtcB) && qtcB >= 250 && qtcB <= 700) {
        qtcBogossianMs = Math.round(qtcB);
        if (qtcBogossianMs < 470) {
          for (let idx = aiList.length - 1; idx >= 0; idx--) {
            const c = String(aiList[idx]?.code ?? "");
            if (c === "LONG_QT" || c === "LONG_QT_CRITICAL") aiList.splice(idx, 1);
          }
        }
      }
    }
  }

  // --- PHYSIOLOGICAL SANITY & MULTI-SPECIALIST PURE_NSR CONSENSUS GUARD ---
  // 1) Never allow SVT or Sinus Tachycardia when measured HR < 95 bpm.
  // 2) Never allow uncorroborated coarse RBBB/LBBB when measured QRS < 105 ms and v4.rhythm / v2 did not confirm it.
  // 3) When v4 STEMI (PURE_NSR >= 0.85), v4 Rhythm (no firing), v5 Rare-ER (no firing), and v2/waveform voltage
  //    all agree the tracing is clean normal sinus rhythm, strip coarse v3 LVH false positive and surface NSR.
  {
    const effHrPre = pickNum("hr_bpm");
    const effQrsPre = pickNum("qrs_ms");
    if (effHrPre != null && effHrPre >= 62) {
      for (let idx = aiList.length - 1; idx >= 0; idx--) {
        const c = String(aiList[idx]?.code ?? "");
        if (c === "SINUS_BRADYCARDIA" || c === "BRADYCARDIA") {
          aiList.splice(idx, 1);
        }
      }
    }
    if (effHrPre != null && effHrPre < 95) {
      for (let idx = aiList.length - 1; idx >= 0; idx--) {
        const c = String(aiList[idx]?.code ?? "");
        if (c === "SVT_NARROW" || c === "SVT_TACHYCARDIA" || c === "SINUS_TACHYCARDIA") {
          aiList.splice(idx, 1);
        }
      }
    }
    if (effHrPre != null && (effHrPre >= 110 || effHrPre <= 50)) {
      for (let idx = aiList.length - 1; idx >= 0; idx--) {
        const c = String(aiList[idx]?.code ?? "");
        if (c === "NORMAL_SINUS_RHYTHM") aiList.splice(idx, 1);
      }
    }
    if (effQrsPre != null && effQrsPre >= 125) {
      for (let idx = aiList.length - 1; idx >= 0; idx--) {
        const c = String(aiList[idx]?.code ?? "");
        if (c === "SVT_NARROW" || c === "SVT_TACHYCARDIA") aiList.splice(idx, 1);
      }
    }
    if (effHrPre != null && effHrPre >= 75) {
      for (let idx = aiList.length - 1; idx >= 0; idx--) {
        const c = String(aiList[idx]?.code ?? "");
        const p = Number(aiList[idx]?.prob ?? 0);
        if (c === "COMPLETE_HEART_BLOCK" && p < 0.92) aiList.splice(idx, 1);
      }
    }
    if (effHrPre != null && effHrPre < 100) {
      for (let idx = aiList.length - 1; idx >= 0; idx--) {
        const c = String(aiList[idx]?.code ?? "");
        const p = Number(aiList[idx]?.prob ?? 0);
        if (c === "VENTRICULAR_TACHYCARDIA" && p < 0.85) aiList.splice(idx, 1);
      }
    }
    const hasAfibOrFlutter = aiList.some((d) => {
      const c = String(d?.code ?? "");
      return (c === "ATRIAL_FIBRILLATION" || c === "ATRIAL_FLUTTER") && Number(d?.prob ?? 0) >= 0.60;
    });
    const ocrPrVal = typeof ocr.pr_ms === "number" && Number.isFinite(ocr.pr_ms) ? ocr.pr_ms : null;
    if (hasAfibOrFlutter) {
      for (let idx = aiList.length - 1; idx >= 0; idx--) {
        const c = String(aiList[idx]?.code ?? "");
        if (c === "SINUS_BRADYCARDIA" || c === "SINUS_TACHYCARDIA" || c === "NORMAL_SINUS_RHYTHM" || c === "FIRST_DEGREE_AV_BLOCK") {
          aiList.splice(idx, 1);
        }
      }
    } else if (ocrPrVal != null && ocrPrVal < 190) {
      for (let idx = aiList.length - 1; idx >= 0; idx--) {
        if (String(aiList[idx]?.code ?? "") === "FIRST_DEGREE_AV_BLOCK") aiList.splice(idx, 1);
      }
    }
    if (aiList.some((d) => String(d?.code ?? "") === "COMPLETE_HEART_BLOCK")) {
      for (let idx = aiList.length - 1; idx >= 0; idx--) {
        const c = String(aiList[idx]?.code ?? "");
        if (c === "HIGH_GRADE_OR_2_TO_1_AV_BLOCK" || c === "HIGH_GRADE_AV_BLOCK") aiList.splice(idx, 1);
      }
    }
    const v52SpecPre = (v4 as Record<string, unknown> | null)?.v52_specialists as {
      subtle_omi?: { fired?: string[] };
      rhythm_avb?: { fired?: string[] };
    } | undefined;
    const v52OmiFiredArr = Array.isArray(v52SpecPre?.subtle_omi?.fired) ? v52SpecPre!.subtle_omi!.fired! : [];
    const v52RhyFiredSet = new Set(Array.isArray(v52SpecPre?.rhythm_avb?.fired) ? v52SpecPre!.rhythm_avb!.fired! : []);
    const v52OmiNonNsrFired = v52OmiFiredArr.some((k) => k !== "PURE_NSR");
    const v52RhyNonNsrFired = Array.from(v52RhyFiredSet).some((k) => k !== "PURE_NSR" && k !== "NORMAL_SINUS_RHYTHM");
    if (effQrsPre != null && effQrsPre < 105) {
      const rbbbConfirmed = v4RhythmFiredSet.has("RBBB") || v2FiredHeads.has("y_CRBBB") || v52RhyFiredSet.has("RBBB");
      const lbbbConfirmed = v4RhythmFiredSet.has("LBBB") || v2FiredHeads.has("y_CLBBB") || v52RhyFiredSet.has("LBBB");
      for (let idx = aiList.length - 1; idx >= 0; idx--) {
        const c = String(aiList[idx]?.code ?? "");
        if ((c === "RBBB" && !rbbbConfirmed) || (c === "LBBB" && !lbbbConfirmed)) {
          aiList.splice(idx, 1);
        }
      }
    }
    const v4StemiPureNsrP = Number(v4?.stemi?.probs_v4_stemi?.PURE_NSR ?? 0);
    const v5RarePureNsrP = Number(v4?.rare_er?.probs_v5_rare_er?.PURE_NSR ?? 0);
    const _hrContradicted = (k: string) =>
      (effHrPre != null && effHrPre >= 62 && (k === "SINUS_BRADYCARDIA" || k === "BRADYCARDIA")) ||
      (effHrPre != null && effHrPre < 95 && (k === "SINUS_TACHYCARDIA" || k === "SVT_NARROW" || k === "SVT_TACHYCARDIA"));
    const v4RhythmNonNsrFired = Array.from(v4RhythmFiredSet).some((k) => k !== "PURE_NSR" && k !== "NORMAL_SINUS_RHYTHM" && !_hrContradicted(k));
    const v5RareNonNsrFired = Array.from(v5RareFiredSet).some((k) => k !== "PURE_NSR" && k !== "NORMAL_SINUS_RHYTHM" && !_hrContradicted(k));
    const v4PureNsrConsensus =
      (effHrPre == null || (effHrPre > 50 && effHrPre < 110)) &&
      v4StemiFiredSet.has("PURE_NSR") &&
      v4StemiPureNsrP >= 0.75 &&
      (v5RarePureNsrP === 0 || v5RarePureNsrP >= 0.75) &&
      !v4StemiHasAcute &&
      !v4StemiFiredSet.has("NSTEMI_STD_TWI") &&
      !v4RhythmNonNsrFired &&
      !v5RareNonNsrFired &&
      !v52OmiNonNsrFired &&
      !v52RhyNonNsrFired &&
      !v2FiredHeads.has("y_LVH") &&
      !wfHasLvh;
    if (v4PureNsrConsensus) {
      for (let idx = aiList.length - 1; idx >= 0; idx--) {
        const c = String(aiList[idx]?.code ?? "");
        if (c === "LVH" || c === "LVH_RVH") aiList.splice(idx, 1);
      }
      upsertV4Ai("NORMAL_SINUS_RHYTHM", "Normal Sinus Rhythm (v4 Multi-Specialist Consensus)", v4StemiPureNsrP, "v4_stemi_specialist");
    }
  }

  const demo = (modalData.demographics || {}) as { age?: number | null; age_band?: WizardFeatures["age_band"]; sex?: "male" | "female" | "unknown" | null };
  const effAge = cards.age ?? demo.age ?? null;
  const effBand: WizardFeatures["age_band"] =
    cards.age_band ??
    (effAge != null
      ? effAge < 13 ? "age_paed" : effAge <= 17 ? "age_adolescent" : effAge <= 39 ? "age_18_39" : effAge <= 64 ? "age_40_64" : "age_65_plus"
      : demo.age_band ?? null);
  const effSex: WizardFeatures["sex"] = cards.sex ?? demo.sex ?? "unknown";
  // Strict same-source QT/HR rule: NEVER mix printed_header OR grid HR with model_fallback QT in Bazett!
  const effSources = (eff.sources || {}) as Record<string, string | null | undefined>;
  // A QTc HR must be a real, usable rate: finite and above the physiological floor. 0, negatives and NaN
  // are not "known" HRs — Number.isFinite(0) is true, so finiteness alone is not enough.
  const validQtcHr = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 20;
  const hasPrintedQtHr = !isCjkHeader && typeof ocr.qt_ms === "number" && Number.isFinite(ocr.qt_ms) && validQtcHr(ocr.hr_bpm);
  const v4Qt = v4?.qt && v4.qt.qtc_reliable === true && typeof v4.qt.qt_ms === "number" && Number.isFinite(v4.qt.qt_ms) && validQtcHr(v4.qt.hr_bpm)
    ? v4.qt
    : null;
  const hasAiQtHr = v4Qt !== null || (typeof aiIv.qt_ms === "number" && Number.isFinite(aiIv.qt_ms) && validQtcHr(aiIv.hr_bpm));
  const qtcSource: "printed_header" | "ai_intervals" | null = hasPrintedQtHr ? "printed_header" : (hasAiQtHr ? "ai_intervals" : null);
  const qtcSourceLabel: "printed_header" | "v4_qt_specialist" | "ai_intervals" | null = hasPrintedQtHr ? "printed_header" : (v4Qt !== null ? "v4_qt_specialist" : qtcSource);
  const sameSourceQtHr = qtcSource !== null;
  const hdrHrForCheck = typeof ocr.hr_bpm === "number" && Number.isFinite(ocr.hr_bpm) ? ocr.hr_bpm : null;
  const qtcHrMs = hasPrintedQtHr
    ? (ocr.hr_bpm as number)
    : (v4Qt ? (v4Qt.hr_bpm as number) : (hasAiQtHr ? (aiIv.hr_bpm as number) : null));
  const qtcQrsMs = hasPrintedQtHr
    ? (typeof ocr.qrs_ms === "number" && Number.isFinite(ocr.qrs_ms) ? ocr.qrs_ms : pickNum("qrs_ms"))
    : (v4Qt && typeof v4Qt.qrs_ms === "number" && Number.isFinite(v4Qt.qrs_ms)
        ? v4Qt.qrs_ms
        : (hasAiQtHr && typeof aiIv.qrs_ms === "number" && Number.isFinite(aiIv.qrs_ms) ? aiIv.qrs_ms : null));
  const aiHrMismatch = qtcSource === "ai_intervals" && hdrHrForCheck != null && qtcHrMs != null && Math.abs(qtcHrMs - hdrHrForCheck) > 15;
  const aiWideQrsSuppressed = qtcSource === "ai_intervals" && qtcQrsMs != null && qtcQrsMs >= 120;
  const v4QtUnreliable = qtcSource === "ai_intervals" && v4?.qt != null && v4.qt.qtc_reliable === false;
  // When no printed header QT exists (qtcSource === "ai_intervals") and ZERO neural QT specialists
  // corroborated LONG_QT (v4_qt_specialist, v5_chamber_voltage, etc. all stayed below promotion threshold),
  // do NOT let a noisy regressed/pixel-estimated QT (±210 ms uncertainty) alone flag a normal tracing as Long QT.
  const neuralCorroboratesLongQt = aiList.some(
    (x) => x.code === "LONG_QT" || x.code === "LONG_QT_CRITICAL"
  );
  const v4QtClearedLongQt = Boolean(
    qtcSource === "ai_intervals" &&
    !neuralCorroboratesLongQt
  );
  const aiSuppressedReason = aiWideQrsSuppressed
    ? `QRS ${Math.round(qtcQrsMs!)} ms >= 120`
    : (aiHrMismatch
      ? `HR diff ${Math.round(Math.abs(qtcHrMs! - hdrHrForCheck!))} bpm vs header`
      : (v4QtUnreliable
        ? `v4_qt_specialist qtc_reliable=false (sigma ${Math.round(Number(v4?.qt?.qtc_sigma_ms ?? 0))} ms)`
        : (v4QtClearedLongQt
          ? `v4_qt_specialist cleared Long QT (p480=${Number(v4?.qt?.p_long_qt_480 ?? 0).toFixed(2)}, p500=${Number(v4?.qt?.p_long_qt_500 ?? 0).toFixed(2)})`
          : null)));
  const safeQtMs = hasPrintedQtHr
    ? (ocr.qt_ms as number)
    : (v4Qt ? (v4Qt.qt_ms as number) : (hasAiQtHr ? (aiIv.qt_ms as number) : null));
  // Reported alongside the diagnosis instead of the rules-facing map, so the UI can label each value
  // with its real source while the rules keep their own footing.
  const reportProvenance: Partial<MeasurementProvenanceMap> = {
    hr_bpm: pickReportProv("hr_bpm"),
    pr_ms: pickReportProv("pr_ms"),
    qrs_ms: pickReportProv("qrs_ms"),
    qt_ms: safeQtMs !== null ? pickReportProv("qt_ms", safeQtMs) : undefined,
    axis_deg: pickReportProv("axis_deg"),
  };
  // The gain is printed on the paper the same way the speed is, and a page read at the wrong gain puts every
  // millivolt on it out by that factor. Only 5, 10 and 20 mm/mV are printed by these machines; anything else
  // is a misread and is not used.
  const normaliseGain = (v: unknown): 5 | 10 | 20 | null => {
    const n = Number(v);
    return n === 5 || n === 10 || n === 20 ? (n as 5 | 10 | 20) : null;
  };
  const gainHeaderHit = rawHeaderText.match(/(\d{1,2}(?:\.\d)?)\s*mm\s*\/\s*m\s*v\b/i)
    ?? rawHeaderText.match(/1\s*m\s*v\s*=\s*(\d{1,2}(?:\.\d)?)\s*mm\b/i);
  const gainPrinted = gainHeaderHit ? normaliseGain(gainHeaderHit[1]) : null;
  const gainFromService = normaliseGain(modalData.detected_gain_mm_mv);
  const rawGainSrc = typeof modalData.gain_source === "string" ? modalData.gain_source : null;
  const rawSpeedSrc = typeof modalData.speed_source === "string" ? modalData.speed_source : null;
  const backendGainAssumed = modalData.gain_assumed_default === true || rawGainSrc === "assumed_default";
  const backendSpeedAssumed = modalData.speed_assumed_default === true || rawSpeedSrc === "assumed_default";
  const gainValue: 5 | 10 | 20 =
    rawGainSrc === "manual_override"
      ? (gainFromService ?? 10)
      : (gainPrinted ?? gainFromService ?? 10);
  const gainSource: "manual_override" | "printed_header" | "header_ocr" | "cal_pulse" | "analysis_service" | "assumed_default" =
    rawGainSrc === "manual_override"
      ? "manual_override"
      : gainPrinted != null
        ? "printed_header"
        : rawGainSrc === "header_ocr" || rawGainSrc === "cal_pulse"
          ? rawGainSrc
          : backendGainAssumed
            ? "assumed_default"
            : gainFromService != null
              ? "analysis_service"
              : "assumed_default";
  const rawDetSpeed = Number(modalData.detected_speed_mm_s);
  const speedValue: 12.5 | 25 | 50 = rawDetSpeed === 50 ? 50 : rawDetSpeed === 12.5 ? 12.5 : 25;
  const speedSource: "manual_override" | "header_ocr" | "cal_pulse" | "analysis_service" | "assumed_default" =
    rawSpeedSrc === "manual_override"
      ? "manual_override"
      : rawSpeedSrc === "header_ocr" || rawSpeedSrc === "cal_pulse"
        ? rawSpeedSrc
        : backendSpeedAssumed
          ? "assumed_default"
          : "analysis_service";
  const speedAssumedDefault = speedSource === "assumed_default";
  const gainAssumedDefault = gainSource === "assumed_default";
  if (gainPrinted != null && gainPrinted !== gainFromService) headerBridgeFilled.push("gain_mm_mv");
  // Pixel-waveform ectopy guard: on phone photos with desk shadows/baseline drift, the ink digitizer can
  // emit false wide premature-beat patterns (ectopy_pattern) even when every neural rhythm/ectopy specialist
  // is completely silent (e.g., v4_rhythm.PVC_ECTOPY = 0.0057, v5_rare_er & v2_onnx silent).
  // When v4_rhythm is active, require at least weak neural PVC corroboration before passing pixel-derived
  // ventricular ectopy into the deterministic rules layer.
  const v4RhythmPvcProb = Number(v4?.rhythm?.probs_v4_rhythm?.PVC_ECTOPY ?? 0);
  const v5CvFiredArr = Array.isArray(v4?.chamber_voltage?.fired_v5_chamber_voltage)
    ? (v4!.chamber_voltage!.fired_v5_chamber_voltage as string[])
    : [];
  const neuralCorroboratesPvc =
    v4RhythmPvcProb >= 0.30 ||
    v4RhythmFiredSet.has("PVC_ECTOPY") ||
    v5RareFiredSet.has("PVC_ECTOPY") ||
    v2FiredHeads.has("y_PVC") ||
    v2FiredHeads.has("y_BIGU") ||
    v5CvFiredArr.includes("VENTRICULAR_TRIGEMINY");
  const v2PacProb = Number(v2?.probs_v2?.y_PAC ?? 0);
  const neuralCorroboratesPac =
    v2PacProb >= 0.25 ||
    v2FiredHeads.has("y_PAC") ||
    v4RhythmFiredSet.has("PAC_ECTOPY") ||
    v4RhythmFiredSet.has("PAC_ATRIAL_ECTOPY");
  const wfIsVentricularEctopy =
    wfRaw.premature_beats_wide === true ||
    (wfRaw.ectopy_pattern === "bigeminy" && wfRaw.premature_beats_wide !== false);
  const wfIsAtrialEctopy =
    wfRaw.premature_beats_wide === false && Boolean(wfRaw.ectopy_pattern);
  const effectiveWfEctopyAllowed =
    wfEctopyAllowed &&
    (!v4RhythmPresent || !wfIsVentricularEctopy || neuralCorroboratesPvc) &&
    (!v4RhythmPresent || !wfIsAtrialEctopy || neuralCorroboratesPac);
  const features: WizardFeatures = {
    ...INITIAL_WIZARD_FEATURES,
    age: effAge,
    age_band: effBand,
    sex: effSex,
    ...cards,
    paper_speed_mm_s: modalData.detected_speed_mm_s === 50 ? 50 : 25,
    gain_mm_mv: gainValue,
    hr_bpm: pickNum("hr_bpm"),
    pr_ms: pickNum("pr_ms"),
    qrs_ms: pickNum("qrs_ms"),
    qt_ms: safeQtMs,
    qtc_hr_bpm: qtcHrMs,
    qtc_qrs_ms: qtcQrsMs,
    qtc_source: qtcSource,
    qtc_ai_unreliable: aiHrMismatch || aiWideQrsSuppressed || v4QtUnreliable || v4QtClearedLongQt,
    qtc_ai_suppressed_reason: aiSuppressedReason,
    axis_deg: pickNum("axis_deg"),
    ...(v4RhythmFiredSet.has("COMPLETE_HEART_BLOCK") ? { av_block_type: "complete" } : {}),
    st_measurable: (v4StemiPresent && !v4StemiHasAcute && !v4StemiFiredSet.has("NSTEMI_STD_TWI") && (v4StemiHasMimicOrOld || v4RhythmFiredSet.has("LBBB") || v4RhythmFiredSet.has("RBBB") || v4RhythmFiredSet.has("PACEMAKER_RHYTHM"))) ? false : (effectiveStMeasurable || v4HasSt),
    ...(hasStModel || v4HasSt || (hasWaveform && wfStAllowed)
      ? (() => {
          const ruledOutAcuteSte = v4StemiPresent && !v4StemiHasAcute && (v4StemiHasMimicOrOld || v4RhythmFiredSet.has("LBBB") || v4RhythmFiredSet.has("PACEMAKER_RHYTHM"));
          const wideOrMimicUninterp = ruledOutAcuteSte && (v4StemiHasMimicOrOld || v4RhythmFiredSet.has("LBBB") || v4RhythmFiredSet.has("RBBB") || v4RhythmFiredSet.has("PACEMAKER_RHYTHM") || v4RhythmFiredSet.has("ATRIAL_FLUTTER"));
          const allowNstemiDep = !wideOrMimicUninterp || v4StemiFiredSet.has("NSTEMI_STD_TWI");
          return {
            st_elevation_mm: ruledOutAcuteSte ? {} : stSigned,
            st_elevation_leads: ruledOutAcuteSte ? [] : stLeadLists(stSigned).elevationLeads,
            st_depression_leads: allowNstemiDep ? (ruledOutAcuteSte ? mergedStDep.filter((ld) => ld !== "V1" && ld !== "V2" && ld !== "V3") : mergedStDep) : [],
            t_wave_inversion_leads: allowNstemiDep ? twi : [],
            ...(hasStModel || v4HasSt ? { st_provenance: "ai_model" as const } : {}),
          };
        })()
      : {}),
    // Waveform-derived measurements, absent when the analyzer could not measure them.
    s_v1_mm: wfNum(wfS.V1),
    r_v1_mm: wfNum(wfR.V1),
    r_v5_mm: wfNum(wfR.V5),
    r_v6_mm: wfNum(wfR.V6),
    s_v3_mm: wfNum(wfS.V3),
    r_avl_mm: wfNum(wfR.aVL),
    v1_r_to_s_ratio: wfNum(wfRaw.v1_r_to_s_ratio),
    tall_r_v1_v2: (wfNum(wfR.V1) ?? 0) >= 7 || (wfNum(wfR.V2) ?? 0) >= 7 || undefined,
    lvh_voltage:
      Boolean(cards.lvh_voltage) ||
      (wfNum(wfRaw.sokolow_lyon_mm) ?? wfSokolow) >= 35 ||
      (wfNum(wfRaw.cornell_mm) ?? wfCornell) > (effSex === "female" ? 20 : 28) ||
      (wfNum(wfR.aVL) ?? 0) >= 11,
    rr_cv: wfNum(wfRaw.rr_cv),
    // A pause on its own is not a blocked beat: on these prints the longest RR is a 1.75-2.25x outlier as
    // often as it is a dropped QRS. The RR limb therefore needs the pause to reproduce across the rows AND a
    // measurable P-to-QRS relationship to explain it, which is what av_reliable means. Without both, a printed
    // second-degree block would be an alarming claim resting on one long interval.
    max_rr_ratio: wfPauseAllowed && wfAvAllowed ? wfNum(wfRaw.max_rr_ratio) : null,
    n_beats: wfNum(wfRaw.n_beats),
    ectopy_pattern: effectiveWfEctopyAllowed
      ? ((wfRaw.ectopy_pattern as "bigeminy" | "trigeminy" | "frequent" | null | undefined) ?? null)
      : null,
    // AV conduction: only measured waveform P-waves may assert AV block ratios (ecgGuards.classifyAv).
    // Unmeasured AI pwave estimates are never allowed to fabricate 2:1 AV block.
    atrial_source: (wfAvAllowed && !(v4RhythmPresent && !v4RhythmHasHighAvb && !aiList.some((x) => x.code === "COMPLETE_HEART_BLOCK" || x.code === "HIGH_GRADE_OR_2_TO_1_AV_BLOCK") && v4RhythmFiredSet.has("SINUS_BRADYCARDIA") && (pickNum("hr_bpm") == null || (pickNum("hr_bpm") as number) < 62))) ? ("measured" as const) : ("ai_estimate" as const),
    p_qrs_ratio: (wfAvAllowed && !(v4RhythmPresent && !v4RhythmHasHighAvb && !aiList.some((x) => x.code === "COMPLETE_HEART_BLOCK" || x.code === "HIGH_GRADE_OR_2_TO_1_AV_BLOCK") && v4RhythmFiredSet.has("SINUS_BRADYCARDIA") && (pickNum("hr_bpm") == null || (pickNum("hr_bpm") as number) < 62))) ? wfAvNum("p_qrs_ratio") : null,
    atrial_rate_bpm: wfAvAllowed ? wfAvNum("p_rate_bpm") : (v2?.pwave?.p_present === true ? wfNum(v2.pwave.p_rate) : null),
    av_dissociation: wfAvAllowed ? wfAv.av_dissociation === true : false,
    nonconducted_p_waves: (wfAvAllowed && !(v4RhythmPresent && !v4RhythmHasHighAvb && !aiList.some((x) => x.code === "COMPLETE_HEART_BLOCK" || x.code === "HIGH_GRADE_OR_2_TO_1_AV_BLOCK") && v4RhythmFiredSet.has("SINUS_BRADYCARDIA") && (pickNum("hr_bpm") == null || (pickNum("hr_bpm") as number) < 62))) ? (wfAvNum("p_qrs_ratio") ?? 0) >= 1.25 : false,
    premature_beats_wide: effectiveWfEctopyAllowed && typeof wfRaw.premature_beats_wide === "boolean" ? wfRaw.premature_beats_wide : undefined,
    measurement_provenance: {
      hr_bpm: pickProv("hr_bpm"),
      pr_ms: pickProv("pr_ms"),
      qrs_ms: pickProv("qrs_ms"),
      qt_ms: safeQtMs !== null ? pickProv("qt_ms", safeQtMs) : undefined,
      axis_deg: pickProv("axis_deg"),
    } satisfies Partial<MeasurementProvenanceMap>,
    ai_predictions: aiList,
    lead_reversal_alert: Boolean(modalData.lead_reversal_alert),
    lead_reversal_prob: typeof modalData.lead_reversal_prob === "number" ? modalData.lead_reversal_prob : 0,
  };

  try {
    const res = runHybridEcgDiagnosis(features, { cardMode });
    const rm = res.rulesResult.measurements;
    const isPaed = effBand === "age_paed" || (effAge != null && effAge < 13);
    const isAdol = effBand === "age_adolescent" || (effAge != null && effAge >= 13 && effAge <= 17);
    const upperUsed = isPaed ? 460 : (effSex === "male" ? (isAdol ? 455 : 450) : 460);
    // The HR the UI shows comes from the engine's effective_measurements, while the HR the QTc
    // rules use comes from the qtcSource branch above. When they disagree the displayed QTc was
    // computed from a different rate than the one on screen, so expose both and flag it.
    // The rate on the card is the rate the record prints, when it prints one: the effective_measurements HR can
    // be a value read from the trace, and showing that beside a QTc computed on the printed rate makes the two
    // describe different beats.
    const hrBpmDisplay = pickNum("hr_bpm");
    const hrBpmRule = qtcHrMs ?? rm.hr_bpm ?? null;
    const hrMismatchTol = qtcSource === "printed_header" ? 5 : Math.max(10, 0.10 * (hrBpmDisplay ?? 0));
    const hrSourceMismatch = hrBpmDisplay != null && hrBpmRule != null && Math.abs(hrBpmDisplay - hrBpmRule) > hrMismatchTol;
    // A normal conclusion must not survive a rate that contradicts it or a fired ischemia / infarct /
    // conduction signal. The photographed abnormal print answered Normal Sinus Rhythm 0.7273 with the
    // printed interpretation saying ischemia, so the guard is here as well as in the engine's ranking.
    const NSR_CODES = new Set(["NORMAL_SINUS_RHYTHM", "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS"]);
    const ISCHEMIA_OR_BLOCK_CODES = new Set([
      "STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "POSTERIOR_STEMI", "RV_STEMI",
      "NSTEMI_ISCHEMIA", "OLD_MI_WIDE", "WELLENS_SYNDROME", "DE_WINTER_T_WAVES", "LMCA_OCCLUSION",
      "SGARBOSSA_POSITIVE", "RBBB", "LBBB", "LAFB", "LPFB", "FASCICULAR_BLOCK", "BIFASCICULAR_BLOCK",
      "FIRST_DEGREE_AV_BLOCK", "HIGH_GRADE_AV_BLOCK", "COMPLETE_HEART_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK",
      "THIRD_DEGREE_COMPLETE_AV_BLOCK", "TRIFASCICULAR_BLOCK_PATTERN",
    ]);
    const firedCodes = new Set(
      [...res.primaryFindings, ...(res.unverifiedSignals ?? [])]
        .filter((f) => !f.isDemoted)
        .map((f) => String(f.code))
    );
    const hrOver100 = hrBpmDisplay != null && hrBpmDisplay > 100;
    // Three reasons withhold a normal conclusion, and no others: the interpretation printed on the record
    // itself, a rate above 100, or an abnormal diagnosis from the primary model. A model head is not one of
    // them - it fired on five of seven normal SSMCH records, so it cannot be what makes a normal record
    // stop being normal.
    const printedRaw = String((modalData.ocr_raw_preview as string | undefined) ?? "");
    const PRINTED_NORMAL_RE = /\b(normal\s+(ecg|sinus|resting)|no\s+abnormalit)/i;
    const PRINTED_ABNORMAL_RE = /\b(abnormal|ischemi\w*|infarct\w*|stemi|nstemi|block|fibrillation|flutter|tachycardi\w*|bradycardi\w*|junctional|hypertroph\w*|prolong\w*|t\s*wave|old\s+mi|paced?)\b/i;
    const printedAbnormal = printedRaw.trim().length > 0 && PRINTED_ABNORMAL_RE.test(printedRaw) && !PRINTED_NORMAL_RE.test(printedRaw);
    const primaryModelAbnormalCodes = aiList
      .filter((d) => d.code && !d.signal_only && !NSR_CODES.has(String(d.code)) && String(d.code) !== "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS")
      .map((d) => String(d.code));
    // The interpretation the machine printed on the record is the strongest evidence we have: the device
    // itself read the paper and wrote the diagnosis on it. It enters the findings as a tagged source, and
    // the urgency follows the words it printed, not a probability.
    const PRINTED_STATEMENTS: { code: string; re: RegExp; urgency: "ABNORMAL" | "URGENT" }[] = [
      { code: "PRINTED_STEMI", re: /\bacute\s+(?:stemi|myocardial\s+infarction)\b[^.]{0,40}/i, urgency: "URGENT" },
      { code: "PRINTED_ST_T_ABNORMALITY", re: /ST\s*&?\s*T\s*wave\s*abnormality(?:[.,;\s]*consider\s*[A-Za-z]*\s*ischemia)?/i, urgency: "ABNORMAL" },
      { code: "PRINTED_ISCHEMIA", re: /(?:consider\s+)?[A-Za-z ]{0,24}ischemia/i, urgency: "ABNORMAL" },
      { code: "PRINTED_INFARCTION", re: /(?:acute\s+|old\s+)?[A-Za-z ]{0,20}infarct(?:ion)?[A-Za-z ]{0,20}/i, urgency: "ABNORMAL" },
      { code: "PRINTED_JUNCTIONAL_RHYTHM", re: /accelerated\s*junctional\s*rhythm(?:\s*with\s*[A-Za-z ]{0,40})?/i, urgency: "ABNORMAL" },
      { code: "PRINTED_ATRIAL_FIBRILLATION", re: /atrial\s+fibrillation/i, urgency: "ABNORMAL" },
      { code: "PRINTED_ATRIAL_FLUTTER", re: /atrial\s+flutter/i, urgency: "ABNORMAL" },
      { code: "PRINTED_BUNDLE_BRANCH_BLOCK", re: /(?:bundle\s+branch\s+block|[LR]BBB)/i, urgency: "ABNORMAL" },
      { code: "PRINTED_AV_BLOCK", re: /(?:first|second|third)[- ]degree\s+(?:AV\s+)?block|complete\s+heart\s+block|2:1\s*(?:AV)?\s*block|high[- ]grade\s*(?:AV)?\s*block|mobitz|wenckebach/i, urgency: "ABNORMAL" },
      { code: "PRINTED_HYPERTROPHY", re: /(?:left|right)\s+ventricular\s+hypertrophy/i, urgency: "ABNORMAL" },
      { code: "PRINTED_PROLONGED_QT", re: /prolonged\s+QT|long\s+QT/i, urgency: "ABNORMAL" },
    ];
    // The printer glues words together ("ST&Twaveabnormality.considerlateralischemia"), so the raw hit is
    // kept as evidence but the card shows a readable label for the statement the machine printed.
    const printedLabel = (code: string, text: string): string => {
      const has = (w: RegExp) => w.test(text);
      const region = (text.match(/(anterior|lateral|inferior|posterior|septal)/i)?.[1] ?? "").toLowerCase();
      switch (code) {
        case "PRINTED_STEMI": return "Acute STEMI";
        case "PRINTED_ST_T_ABNORMALITY":
          return has(/ischemi/i)
            ? `ST & T wave abnormality, consider ${region ? `${region} ` : ""}ischemia`
            : "ST & T wave abnormality";
        case "PRINTED_ISCHEMIA": {
          const base = region ? `${region} ischemia` : "ischemia";
          return has(/consider/i) ? `Consider ${base}` : `${base[0].toUpperCase()}${base.slice(1)}`;
        }
        case "PRINTED_INFARCTION":
          return has(/old/i) ? "Old myocardial infarction" : has(/acute/i) ? "Acute myocardial infarction" : "Myocardial infarction";
        case "PRINTED_JUNCTIONAL_RHYTHM":
          return has(/retrograde/i) ? "Accelerated junctional rhythm with retrograde conduction" : "Accelerated junctional rhythm";
        case "PRINTED_ATRIAL_FIBRILLATION": return "Atrial fibrillation";
        case "PRINTED_ATRIAL_FLUTTER": return "Atrial flutter";
        case "PRINTED_BUNDLE_BRANCH_BLOCK":
          return has(/left|lbbb/i) ? "Left bundle branch block" : has(/right|rbbb/i) ? "Right bundle branch block" : "Bundle branch block";
        case "PRINTED_AV_BLOCK": return has(/complete\s+heart\s+block/i) ? "Complete heart block" : "Atrioventricular block";
        case "PRINTED_HYPERTROPHY": return has(/left/i) ? "Left ventricular hypertrophy" : "Right ventricular hypertrophy";
        case "PRINTED_PROLONGED_QT": return "Prolonged QT";
        case "PRINTED_ABNORMAL_ECG": return "Abnormal ECG";
        default: return text;
      }
    };
    const printedStatements: { code: string; text: string; label: string; urgency: "ABNORMAL" | "URGENT" }[] = [];
    if (printedRaw.trim().length > 0 && !PRINTED_NORMAL_RE.test(printedRaw)) {
      for (const p of PRINTED_STATEMENTS) {
        const hit = printedRaw.match(p.re);
        if (hit) {
          const text = hit[0].replace(/\s+/g, " ").trim();
          if (!printedStatements.some((x) => x.code === p.code)) {
            printedStatements.push({ code: p.code, text, label: printedLabel(p.code, text), urgency: p.urgency });
          }
        }
      }
      if (/\babnormal\s*ecg\b/i.test(printedRaw)) {
        printedStatements.push({ code: "PRINTED_ABNORMAL_ECG", text: "Abnormal ECG", label: "Abnormal ECG", urgency: "ABNORMAL" });
      }
    }
    // One sentence on the paper must not become two findings: drop a statement whose words are already
    // inside a longer printed statement.
    const printedSquashed = printedStatements.filter(
      (a) => !printedStatements.some((b) => b !== a && b.text.replace(/[^a-z]/gi, "").toLowerCase().includes(a.text.replace(/[^a-z]/gi, "").toLowerCase()))
    );
    // "Abnormal ECG" is a classification, not a diagnosis: beside a named printed statement it says nothing
    // the statement does not already say, so it stays in the printed-header view and out of the finding list.
    // It is a finding only when the record prints nothing more specific than that.
    const printedForFindings = printedSquashed.filter((x) => x.code !== "PRINTED_ABNORMAL_ECG" || printedSquashed.length === 1);
    const nsrBlocked = hrOver100 || printedAbnormal || primaryModelAbnormalCodes.length > 0;
    const nsrSuppressionReason = !nsrBlocked
      ? null
      : [
          printedAbnormal ? "the interpretation printed on the record reads abnormal" : null,
          hrOver100 ? `HR ${Math.round(hrBpmDisplay as number)} bpm is above 100` : null,
          primaryModelAbnormalCodes.length > 0
            ? `the primary model returned an abnormal diagnosis (${primaryModelAbnormalCodes.join(", ")})`
            : null,
        ]
          .filter(Boolean)
          .join("; ");
    // What the record actually prints, per field, read off the raw header text: a value that is on the
    // paper and was not extracted is a different fact from a value the machine never printed, and the card
    // must not call the first one "not printed".
    const rawHdr = String((modalData.ocr_raw_preview as string | undefined) ?? "");
    const printedInRaw: Record<string, RegExp> = {
      hr_bpm: /(\d{2,3})\s*(?:b\s*[p8o0]\s*[mn]|bp\b)/i,
      pr_ms: /\bPR\s*\(?\s*(\d{2,3})\s*ms/i,
      qrs_ms: /\b[QO]RS\s*\(?\s*(\d{2,3})\s*ms/i,
      qt_ms: /\bQT\b[^\d]{0,14}\d{2,3}\s*(?:\/\s*\d{2,3})?\s*ms/i,
      axis_deg: /(-?\d{1,3})\s*degrees/i,
    };
    const provSrc: Record<string, string | null | undefined> = {
      hr_bpm: ocr.hr_bpm != null ? "printed_header" : null,
      pr_ms: ocr.pr_ms != null ? "printed_header" : null,
      qrs_ms: ocr.qrs_ms != null ? "printed_header" : null,
      qt_ms: ocr.qt_ms != null ? "printed_header" : null,
      axis_deg: ocr.axis_deg != null ? "printed_header" : null,
    };
    const headerPrintState: Record<string, "printed_and_read" | "printed_but_unreadable" | "not_printed"> = {};
    for (const key of Object.keys(printedInRaw)) {
      const onPaper = printedInRaw[key].test(rawHdr);
      const read = provSrc[key] === "printed_header";
      headerPrintState[key] = read ? "printed_and_read" : onPaper ? "printed_but_unreadable" : "not_printed";
    }

    // A finding that rests on a number this response withholds must be withheld with it. The QTc is
    // withheld when it was computed on a rate the page does not show, so every finding derived from that
    // QTc is demoted for the same reason. The list is mechanical: it is every code the rules build from
    // the QTc, not a judgement about which findings matter.
    const QTC_DERIVED_CODES = new Set(["LONG_QT", "LONG_QT_CRITICAL", "SHORT_QT", "AI_SHORT_QT"]);
    const qtcAlertSuppressed = Boolean(aiHrMismatch || aiWideQrsSuppressed || v4QtUnreliable || v4QtClearedLongQt);
    const qtcWithheld = (hrSourceMismatch && rm.qtc_primary_ms != null) || qtcAlertSuppressed;
    const qtcWithheldReason = hrSourceMismatch && rm.qtc_primary_ms != null
      ? `QTc withheld (computed on HR ${Math.round(qtcHrMs as number)} from ${qtcSourceLabel}, shown rate ${hrBpmDisplay != null ? Math.round(hrBpmDisplay) : "absent"} bpm), so a finding built on it is withheld too`
      : qtcAlertSuppressed
        ? `AI Long-QT alert suppressed (${aiSuppressedReason ?? "wide QRS / HR mismatch"})`
        : null;
    const LIMB_REVERSAL_COMPROMISED_CODES = new Set([
      "LAFB", "LPFB", "LEFT_AXIS_DEVIATION", "RIGHT_AXIS_DEVIATION", "EXTREME_AXIS_DEVIATION", "FASCICULAR_BLOCK",
    ]);
    const limbSwapActive = Boolean(
      (Boolean(modalData.lead_reversal_alert) || Boolean(leadPlacementCheck?.limb_swap_suspect)) && !dextrocardiaSuspect
    );
    const limbSwapWithheldReason = limbSwapActive
      ? "Limb lead reversal suspected (LA-RA / RA-LL swap) — frontal axis and fascicular block findings are unreliable until ECG is repeated with verified limb electrodes"
      : null;
    const getWithheldReason = (code: string): string | null => {
      if (qtcWithheld && QTC_DERIVED_CODES.has(code)) return qtcWithheldReason;
      if (limbSwapActive && LIMB_REVERSAL_COMPROMISED_CODES.has(code)) return limbSwapWithheldReason;
      return null;
    };
    const isWithheld = (code: string) => getWithheldReason(code) !== null;
    const qtcUpperLimit = qtcSource === "ai_intervals" ? Math.max(upperUsed, 480) : upperUsed;
    const qtcNearThreshold = Boolean(
      !hrSourceMismatch &&
      rm.qtc_primary_ms != null &&
      Math.abs(rm.qtc_primary_ms - qtcUpperLimit) <= 10
    );
    const effectiveUrgencyRank: Record<string, number> = { NORMAL: 0, MODERATE: 1, ABNORMAL: 1, URGENT: 2, CRITICAL: 3 };
    const activePrimaryFindings = res.primaryFindings.filter(
      (f) => !(Boolean(f.isDemoted) || (nsrBlocked && NSR_CODES.has(f.code)) || isWithheld(String(f.code)))
    );
    const cardCriticalEscalated =
      !res.cardsAutoDisabled &&
      res.finalUrgency === "CRITICAL" &&
      (Boolean(cards.hemodynamic_unstable || cards.bp_status === "low") ||
        (Boolean(cards.dka_ckd_or_high_k || cards.glucose_status === "high") &&
          activePrimaryFindings.some((x) => x.code === "HYPERKALEMIA" || x.code === "HYPERKALEMIA_SEVERE")));
    const computedFinalUrgency = (() => {
      if (cardCriticalEscalated) return "CRITICAL";
      if (printedForFindings.some((x) => x.urgency === "URGENT")) return "URGENT";
      if (activePrimaryFindings.length > 0) {
        let best = "NORMAL";
        for (const f of activePrimaryFindings) {
          if ((effectiveUrgencyRank[f.urgency] ?? 0) > (effectiveUrgencyRank[best] ?? 0)) best = f.urgency;
        }
        if (printedForFindings.length > 0 && best === "NORMAL") return "ABNORMAL";
        return best;
      }
      return printedForFindings.length > 0 ? "ABNORMAL" : "NORMAL";
    })();
    // --- DR. SMITH OMI / 2022 ACC STEMI-EQUIVALENT CLINICAL GUIDELINES LAYER ---
    const activeCodeSet = new Set(activePrimaryFindings.map((f) => String(f.code)));
    const OMI_EQUIV_CODES = new Set([
      "STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "POSTERIOR_STEMI", "RV_STEMI",
      "LMCA_OCCLUSION", "DE_WINTER_T_WAVES", "WELLENS_SYNDROME", "SGARBOSSA_POSITIVE", "HYPERACUTE_T_WAVES",
      "SOUTH_AFRICAN_FLAG", "ASLANGER_PATTERN", "SUBTLE_OMI", "RBBB_LAFB_PROXIMAL_LAD_OMI",
    ]);
    const isOmiEquivalent = Array.from(activeCodeSet).some((c) => OMI_EQUIV_CODES.has(c));
    const hasRbbbAndLafb = activeCodeSet.has("RBBB") && (activeCodeSet.has("LAFB") || activeCodeSet.has("BIFASCICULAR_BLOCK"));
    const widimskyRbbbLafbAlert = Boolean(
      hasRbbbAndLafb && (cards.chest_pain_or_shock || cards.hemodynamic_unstable || isOmiEquivalent)
    );
    const omiGuidelinesMeta = (isOmiEquivalent || widimskyRbbbLafbAlert) ? {
      is_omi_equivalent: isOmiEquivalent,
      widimsky_rbbb_lafb_alert: widimskyRbbbLafbAlert,
      widimsky_note: widimskyRbbbLafbAlert
        ? "Acute RBBB + LAFB with ischemic presentation carries 18.8% in-hospital mortality and high VF/cardiogenic shock risk (Widimsky et al., EHJ 2012) — RBBB masks J-point STE; evaluate for emergent LAD/LMCA cath."
        : null,
      negative_troponin_warning: isOmiEquivalent
        ? "Initial hs-Troponin I is below the 99th percentile in 14.4% of STEMI(+) OMIs (26.4% if <2h; Wereski et al., JAMA Cardiol 2020) — never delay emergent reperfusion for a negative initial troponin."
        : null,
      early_q_wave_acuity_note: (isOmiEquivalent && (activeCodeSet.has("OLD_MI") || activeCodeSet.has("OLD_MI_WIDE") || activeCodeSet.has("OLD_Q_WAVE_MI")))
        ? "Early QR waves appear in 50% of anterior OMIs within Hour 1 — do not withhold emergent reperfusion based on Q-waves when ST elevation or upright T-waves indicate salvageable myocardium."
        : null,
      anterior_reciprocal_note: (activeCodeSet.has("ANTERIOR_SEPTAL_MI") || activeCodeSet.has("STEMI"))
        ? "30–60% of anterior OMIs lack inferior reciprocal ST depression; absence of inferior STD does not exclude LAD occlusion, while presence correlates with proximal LAD."
        : null,
    } : null;

    return {
      cardMode: res.cardMode ?? cardMode,
      cardsAutoDisabled: Boolean(res.cardsAutoDisabled),
      sgarbossa_criteria: sgarbossaResult.positive ? sgarbossaResult : null,
      qtc_bogossian_ms: qtcBogossianMs,
      lead_placement_check: leadPlacementCheck,
      omi_guidelines_meta: omiGuidelinesMeta,
      finalUrgency: computedFinalUrgency,
      measurement_provenance: reportProvenance,
      rules_qtc: {
        // The rate this QTc was computed on is not the rate the page shows, so the value is withheld instead
        // of standing next to a rate it does not belong to. The computed value is kept for diagnosis.
        primary_ms: hrSourceMismatch ? null : (rm.qtc_primary_ms ?? null),
        computed_primary_ms: rm.qtc_primary_ms ?? null,
        withheld_reason: hrSourceMismatch
          ? `QTc was computed on HR ${Math.round(qtcHrMs as number)} (${qtcSourceLabel}) while the rate shown is ${hrBpmDisplay != null ? Math.round(hrBpmDisplay) : "absent"} bpm, so the two would not describe the same beat`
          : ((rm as { qtc_withheld_reason?: string | null }).qtc_withheld_reason ?? null),
        // Within 10 ms of the active QTc upper cutoff (threshold_upper_ms, e.g. 480 ms for AI/v4, 450/460 ms printed).
        near_threshold: qtcNearThreshold,
        formula: rm.qtc_primary_formula ?? null,
        wide_qrs_adjusted: Boolean((qtcQrsMs ?? rm.qrs_ms) != null && (qtcQrsMs ?? rm.qrs_ms)! >= 120 && rm.qt_ms != null),
        qt_ms_in: rm.qt_ms ?? null,
        hr_bpm_in: qtcHrMs ?? rm.hr_bpm ?? null,
        hr_bpm_display: hrBpmDisplay,
        hr_source_mismatch: hrSourceMismatch,
        qrs_ms_in: qtcQrsMs ?? rm.qrs_ms ?? null,
        source: qtcSourceLabel,
        ai_alert_suppressed: qtcAlertSuppressed,
        ai_alert_suppressed_reason: aiSuppressedReason,
        qt_hr_same_source: sameSourceQtHr && !hrSourceMismatch,
        threshold_upper_ms: qtcUpperLimit,
      },
      primaryFindings: [
        ...printedForFindings.map((pst) => ({
          code: pst.code,
          urgency: pst.urgency,
          name_en: pst.label,
          name_ar: pst.label,
          printedText: pst.text,
          cardWarningEn: null,
          cardWarningAr: null,
          isPlainNote: false,
          isDemoted: false,
          source: "printed_interpretation",
          sourceLabel: "Device Reading (printed on the record)",
        })),
        ...res.primaryFindings.map((f) => ({
        code: f.code,
        urgency: f.urgency,
        name_en: f.name_en,
        name_ar: f.name_ar,
        source: f.source ?? null,
        sourceBreakdown: Array.isArray(f.sourceBreakdown) ? f.sourceBreakdown : [],
        cardWarningEn: (f as { cardWarningEn?: string | null }).cardWarningEn ?? null,
        cardWarningAr: (f as { cardWarningAr?: string | null }).cardWarningAr ?? null,
        isPlainNote: Boolean((f as { isPlainNote?: boolean }).isPlainNote),
        isDemoted: Boolean(f.isDemoted) || (nsrBlocked && NSR_CODES.has(f.code)) || isWithheld(String(f.code)),
        ...(nsrBlocked && NSR_CODES.has(f.code)
          ? { demotionReason: `Normal Sinus Rhythm withheld: ${nsrSuppressionReason}` }
          : isWithheld(String(f.code))
            ? { demotionReason: getWithheldReason(String(f.code)) }
            : {}),
        ...(v2SignalCodes.has(String(f.code))
          ? { signal_only: true, requires_confirmation: true, source: "v2_onnx_head", prob: (aiList.find((d) => d.code === f.code)?.prob ?? null) }
          : {}),
      })),
      ],
      // Signals the certainty gate kept out of the confirmed list. They used to be dropped here, which is how
      // a fired 0.87 ischemia head disappeared from the response entirely. They are reported as signals, with
      // their probability and source, and never as a verdict.
      withheld_findings: (res.unverifiedSignals ?? [])
        .filter((f) => isWithheld(String(f.code)))
        .map((f) => ({ code: f.code, name_en: f.name_en, name_ar: f.name_ar, reason: getWithheldReason(String(f.code)) })),
      unverified_signals: (res.unverifiedSignals ?? []).filter((f) => !isWithheld(String(f.code))).map((f) => ({
        code: f.code,
        urgency: f.urgency,
        name_en: f.name_en,
        name_ar: f.name_ar,
        prob: aiList.find((d) => d.code === f.code)?.prob ?? null,
        source: v2SignalCodes.has(String(f.code)) ? "v2_onnx_head" : (f.source ?? "rules"),
        signal_only: true,
        requires_confirmation: true,
      })),
      v2_heads: v2Heads,
      // Fired heads, reported as model signals with their probability. Not diagnoses, no urgency, and not
      // part of the findings list.
      v2_fired_signals: v2FiredSignals,
      v4_specialists: v4,
      header_bridge: {
        marker: "BRIDGE_STALE_BACKEND_HEADER_PARSE",
        active: headerBridgeFilled.length > 0,
        fields: headerBridgeFilled,
        reason: headerBridgeFilled.length > 0
          ? "the analysis service returned no value for these fields while the record prints them, so they were read in the app; remove the bridge once a deploy parses the printed header itself"
          : null,
      },
      paper_scale: {
        speed_mm_s: speedValue,
        speed_source: speedSource,
        speed_assumed_default: speedAssumedDefault,
        gain_mm_mv: gainValue,
        gain_source: gainSource,
        gain_assumed_default: gainAssumedDefault,
        gain_printed_raw: gainHeaderHit ? gainHeaderHit[0] : null,
      },
      v4_sync: (() => {
        const _v52s = (v4 as Record<string, unknown> | null)?.v52_specialists as {
          subtle_omi?: { fired?: string[] };
          rhythm_avb?: { fired?: string[] };
        } | undefined;
        const _v53OmiSet = new Set(Array.isArray(_v52s?.subtle_omi?.fired) ? _v52s!.subtle_omi!.fired! : []);
        const _v52RhySet = new Set(Array.isArray(_v52s?.rhythm_avb?.fired) ? _v52s!.rhythm_avb!.fired! : []);
        const _v53HasAcuteOmi = [
          "POSTERIOR_OMI", "SUBTLE_OMI", "HYPERACUTE_T_WAVES_EARLY_OMI",
          "SGARBOSSA_OMI_IN_LBBB", "AVR_LMCA_3VD_OMI", "DE_WINTER_T_WAVES",
          "WELLENS_TYPE_A", "WELLENS_TYPE_B"
        ].some((k) => _v53OmiSet.has(k));
        const _anyHighAvb = v4RhythmHasHighAvb ||
          _v52RhySet.has("COMPLETE_HEART_BLOCK") || _v52RhySet.has("HIGH_GRADE_OR_2_TO_1_AV_BLOCK") ||
          _v53OmiSet.has("HIDDEN_P_WAVE_AV_DISSOCIATION") || _v53OmiSet.has("HIGH_GRADE_OR_MOBITZ_II_AVB");
        const _anyChb = v4RhythmFiredSet.has("COMPLETE_HEART_BLOCK") ||
          _v52RhySet.has("COMPLETE_HEART_BLOCK") || _v53OmiSet.has("HIDDEN_P_WAVE_AV_DISSOCIATION");
        return {
          ruledOutAcuteStemi: Boolean(v4StemiPresent && !v4StemiHasAcute && !_v53HasAcuteOmi && (v4StemiHasMimicOrOld || v4RhythmFiredSet.has("LBBB") || v4RhythmFiredSet.has("PACEMAKER_RHYTHM"))),
          suppressWaveformAvb: Boolean(v4RhythmPresent && !_anyHighAvb && v4RhythmFiredSet.has("SINUS_BRADYCARDIA") && (pickNum("hr_bpm") == null || (pickNum("hr_bpm") as number) < 62)),
          completeHeartBlockFired: Boolean(_anyChb),
        };
      })(),
      // Single Source of Truth: exact WizardFeatures object evaluated by runHybridEcgDiagnosis on the server
      canonical_features: features,
      resolved_st: (() => {
        const resolvedSteMm = Object.keys(stMap).length > 0
          ? stMap
          : (Object.keys(stSigned).length > 0
              ? Object.fromEntries(Object.entries(stSigned).filter(([, v]) => v > 0))
              : null);
        const resolvedSteLeads = resolvedSteMm ? stLeadLists(resolvedSteMm).elevationLeads : [];
        return {
          st_measurable: (v4StemiPresent && !v4StemiHasAcute && !v4StemiFiredSet.has("NSTEMI_STD_TWI") && (v4StemiHasMimicOrOld || v4RhythmFiredSet.has("LBBB") || v4RhythmFiredSet.has("RBBB") || v4RhythmFiredSet.has("PACEMAKER_RHYTHM"))) ? false : (effectiveStMeasurable || v4HasSt),
          st_elevation_mm: resolvedSteMm,
          st_elevation_leads: resolvedSteLeads,
          st_depression_leads: mergedStDep,
          t_wave_inversion_leads: twi,
          source: v4HasSt
          ? "v4_stemi_specialist"
          : (v2HasSt ? "v2_onnx" : (modalData.st_measurable === true ? "legacy_st_model" : (hasWaveform && wfStAllowed ? "waveform" : null))),
        };
      })(),
      printed_interpretation: {
        present: printedRaw.trim().length > 0,
        abnormal: printedAbnormal,
        statements: printedSquashed.map((pst) => ({ code: pst.code, label: pst.label, printedText: pst.text, urgency: pst.urgency })),
      },
      header_print_state: headerPrintState,
      nsr_suppression: nsrBlocked ? { blocked: true, reason: nsrSuppressionReason } : null,
      standaloneWarnings: res.standaloneWarnings ?? [],
    };
  } catch (err) {
    console.error("Server hybrid diagnosis error:", err);
    return null;
  }
}

// A timeout on its own does not say which failure this is: a container that is still starting and an
// analysis that is genuinely too slow look identical from here. /health is cheap and answers in ~0.1 s
// once the service is up, so one call separates the two after the fact.
async function probeBackendState(): Promise<"warm" | "cold" | "unknown"> {
  try {
    const resp = await fetch(`${DENSENET_BACKEND_URL}/health`, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(HEALTH_PROBE_MS),
    });
    return resp.ok ? "warm" : "unknown";
  } catch {
    return "cold";
  }
}

async function callModalWithRetry(
  fileBytes: ArrayBuffer,
  fileName: string,
  fileType: string,
  layoutHint: string | null,
  startedAt: number,
  manualSpeedMmS?: number | null,
  manualGainMmMv?: number | null
): Promise<{ resp: Response; attempts: number }> {
  const deadline = startedAt + BACKEND_DEADLINE_MS;
  const remaining = () => deadline - Date.now();
  let lastErr: unknown = null;
  let attempts = 0;

  for (let i = 0; i < 2; i++) {
    if (i > 0) {
      if (remaining() - RETRY_GAP_MS < MIN_ATTEMPT_MS) break;
      await new Promise((r) => setTimeout(r, RETRY_GAP_MS));
    }
    const budget = Math.min(i === 0 ? FIRST_ATTEMPT_MS : RETRY_ATTEMPT_MS, remaining());
    if (budget < MIN_ATTEMPT_MS) break;

    attempts = i + 1;
    try {
      const outForm = new FormData();
      const blob = new Blob([fileBytes], { type: fileType || "image/png" });
      outForm.append("file", blob, fileName);
      if (layoutHint) outForm.append("layout_hint", layoutHint);
      if (manualSpeedMmS != null) outForm.append("manual_speed_mm_s", String(manualSpeedMmS));
      if (manualGainMmMv != null) outForm.append("manual_gain_mm_mv", String(manualGainMmMv));

      const resp = await fetch(`${DENSENET_BACKEND_URL}/analyze-ecg`, {
        method: "POST",
        body: outForm,
        signal: AbortSignal.timeout(budget),
      });

      // A client error is the backend's verdict on this file: return it without a retry.
      if (resp.ok || (resp.status >= 400 && resp.status < 500)) {
        return { resp, attempts };
      }
      if (resp.status === 502 || resp.status === 503 || resp.status === 504) {
        lastErr = new Error(`Analysis backend answered ${resp.status}`);
        continue;
      }
      return { resp, attempts };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Analysis backend did not answer inside the route budget");
}

async function refundDailyQuotaOnce(
  admin: ReturnType<typeof getSupabaseAdmin>,
  userId: string,
  usageDateUtc: string,
  state: { refunded: boolean }
) {
  if (!admin || state.refunded) return;
  state.refunded = true;
  try {
    const { data: rowsUpdated, error: rpcErr } = await admin.rpc("refund_daily_usage", {
      p_user_id: userId,
      p_feature: "ecg",
      p_usage_date: usageDateUtc,
    });
    if (!rpcErr) {
      if (Number(rowsUpdated ?? 0) === 0) {
        console.warn(JSON.stringify({ event: "ecg_quota_refund_noop", user: userId.slice(0, 8), usageDateUtc }));
      }
      return;
    }
    const { data } = await admin
      .from("ai_usage_daily")
      .select("usage_count")
      .eq("user_id", userId)
      .eq("feature", "ecg")
      .eq("usage_date", usageDateUtc)
      .maybeSingle();
    if (data && Number(data.usage_count) > 0) {
      await admin
        .from("ai_usage_daily")
        .update({ usage_count: Math.max(0, Number(data.usage_count) - 1) })
        .eq("user_id", userId)
        .eq("feature", "ecg")
        .eq("usage_date", usageDateUtc);
    }
  } catch (e) {
    console.error(JSON.stringify({ event: "ecg_quota_refund_err", user: userId.slice(0, 8), msg: e instanceof Error ? e.message : "err" }));
  }
}

/** Free Cloud Run cold-start pre-warmer: called silently when the ECG studio mounts. */
export async function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.get("warmup") !== "1") {
    return NextResponse.json({ ok: true, service: "ecg-analyze" });
  }
  try {
    const resp = await fetch(`${DENSENET_BACKEND_URL}/health`, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    return NextResponse.json({ ok: true, warmed: resp.ok, status: resp.status });
  } catch {
    return NextResponse.json({ ok: true, warmed: false });
  }
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  let quotaConsumedForUser: string | null = null;
  let acquiredSlot: AcquiredEcgSlot | null = null;
  const usageDateUtc = new Date().toISOString().slice(0, 10);
  const refundState = { refunded: false };
  try {
    const authUser = await verifyBearerUser(req.headers.get("authorization"));
    if (!authUser) {
      return NextResponse.json(
        {
          ok: false,
          auth_required: true,
          error: "Please sign in to analyze ECG images.",
          error_ar: "يرجى تسجيل الدخول أولاً لتحليل صور رسم القلب.",
        },
        { status: 401 }
      );
    }

    // Direct-to-OVH Finalize Mode: browser already uploaded compressed image directly to OVH
    // and kept ~5 MB gradcam_data_url in browser memory, sending only ~15 KB raw_backend_data here.
    const ct = (req.headers.get("content-type") || "").toLowerCase();
    if (ct.includes("application/json")) {
      const admin = getSupabaseAdmin();
      const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
      const data = (body?.raw_backend_data && typeof body.raw_backend_data === "object"
        ? { ...(body.raw_backend_data as Record<string, unknown>) }
        : null) as Record<string, any> | null;
      if (!data) {
        return NextResponse.json({ ok: false, error: "Missing raw_backend_data payload." }, { status: 400 });
      }
      const cardMode: CardMode = req.nextUrl.searchParams.get("cards") === "legacy" ? "legacy" : "scoped";
      const { cards: cardsParsed, ignored: ignoredCardTokens } = parseCardsFromForm(
        typeof body?.cards === "string" ? body.cards : null
      );
      const quotaInfo =
        body?.quota && typeof body.quota === "object"
          ? (body.quota as { is_pro: boolean; daily_limit: number; used: number; remaining: number })
          : null;
      const jobId = typeof body?.job_id === "string" ? body.job_id : "";
      const bodyUsageDate = typeof body?.usage_date === "string" ? body.usage_date : usageDateUtc;

      if (quotaInfo) data.quota = quotaInfo;
      data.card_mode = cardMode;
      data.cards_received = cardsParsed;
      data.ignored_card_tokens = ignoredCardTokens;
      const hdrDemo = (data.demographics || {}) as { age?: number | null; age_band?: string | null; sex?: string | null };
      const winAge = cardsParsed.age ?? hdrDemo.age ?? null;
      const winBand =
        cardsParsed.age_band ??
        (winAge != null
          ? winAge < 13
            ? "age_paed"
            : winAge <= 17
              ? "age_adolescent"
              : winAge <= 39
                ? "age_18_39"
                : winAge <= 64
                  ? "age_40_64"
                  : "age_65_plus"
          : hdrDemo.age_band ?? null);
      const winSex = cardsParsed.sex ?? (hdrDemo.sex === "male" || hdrDemo.sex === "female" ? hdrDemo.sex : "unknown");
      data.demographics = {
        age: winAge,
        age_band: winBand,
        sex: winSex,
        sources: {
          age: cardsParsed.age != null || cardsParsed.age_band != null ? "card" : hdrDemo.age != null ? "printed_header" : null,
          sex: cardsParsed.sex != null ? "card" : hdrDemo.sex === "male" || hdrDemo.sex === "female" ? "printed_header" : null,
        },
      };

      const serverHybrid = buildServerHybridDiagnosis(data, cardsParsed, cardMode);
      if (serverHybrid) {
        data.hybrid_diagnosis = serverHybrid;
        data.measurement_provenance = serverHybrid.measurement_provenance;
        data.header_bridge = serverHybrid.header_bridge;
        data.paper_scale = serverHybrid.paper_scale;
        if (data.waveform && typeof data.waveform === "object") {
          const wfObj = data.waveform as Record<string, unknown>;
          if (wfObj.sokolow_lyon_mm != null) data.sokolow_lyon_mm = wfObj.sokolow_lyon_mm;
          if (wfObj.cornell_mm != null) data.cornell_mm = wfObj.cornell_mm;
          if (wfObj.chest_voltage_mm && typeof wfObj.chest_voltage_mm === "object" && Object.keys(wfObj.chest_voltage_mm as Record<string, unknown>).length > 0) {
            data.chest_voltage_mm = wfObj.chest_voltage_mm;
          }
          if (Array.isArray(wfObj.rr_series) && wfObj.rr_series.length > 0) {
            data.rr_series = wfObj.rr_series;
          }
          if (typeof wfObj.rr_cv === "number" && Number.isFinite(wfObj.rr_cv)) {
            data.rr_cv = wfObj.rr_cv;
          }
          if (typeof wfObj.max_rr_ratio === "number" && Number.isFinite(wfObj.max_rr_ratio)) {
            data.max_rr_ratio = wfObj.max_rr_ratio;
          }
          if (wfObj.ectopy_pattern != null) {
            data.ectopy_pattern = wfObj.ectopy_pattern;
            if (typeof wfObj.premature_beats_wide === "boolean") data.premature_beats_wide = wfObj.premature_beats_wide;
          }
        }
        if (serverHybrid.resolved_st) {
          data.st_measurable = serverHybrid.resolved_st.st_measurable;
          if (serverHybrid.v4_sync?.ruledOutAcuteStemi) {
            data.st_elevation_mm = {};
            data.st_elevation_leads = [];
            const stripCodes = new Set(["STEMI", "POSTERIOR_STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "ACUTE_STEMI"]);
            if (Array.isArray(data.top_diagnoses)) data.top_diagnoses = data.top_diagnoses.filter((d: { code?: string }) => !stripCodes.has(String(d?.code ?? "")));
            if (Array.isArray(data.ai_predictions)) data.ai_predictions = data.ai_predictions.filter((d: { code?: string }) => !stripCodes.has(String(d?.code ?? "")));
            if (data.v3_unified && Array.isArray(data.v3_unified.fired_classes)) {
              data.v3_unified.fired_classes = data.v3_unified.fired_classes.filter((c: string) => !stripCodes.has(String(c)));
            }
            if (Array.isArray(data.st_depression_leads)) {
              data.st_depression_leads = data.st_depression_leads.filter((ld: string) => ld !== "V1" && ld !== "V2" && ld !== "V3");
            }
          } else if (serverHybrid.resolved_st.st_elevation_mm && Object.keys(serverHybrid.resolved_st.st_elevation_mm).length > 0) {
            data.st_elevation_mm = serverHybrid.resolved_st.st_elevation_mm;
            const resolvedSteLeads = Array.isArray(serverHybrid.resolved_st.st_elevation_leads) && serverHybrid.resolved_st.st_elevation_leads.length > 0
              ? serverHybrid.resolved_st.st_elevation_leads
              : stLeadLists(serverHybrid.resolved_st.st_elevation_mm).elevationLeads;
            if (resolvedSteLeads.length > 0) {
              data.st_elevation_leads = resolvedSteLeads;
            }
          }
          if (!serverHybrid.v4_sync?.ruledOutAcuteStemi && (!Array.isArray(data.st_elevation_leads) || data.st_elevation_leads.length === 0) && data.st_elevation_mm && typeof data.st_elevation_mm === "object" && Object.keys(data.st_elevation_mm).length > 0) {
            data.st_elevation_leads = stLeadLists(data.st_elevation_mm as Record<string, number>).elevationLeads;
          }
          if (!serverHybrid.v4_sync?.ruledOutAcuteStemi && serverHybrid.resolved_st.st_depression_leads.length > 0) {
            data.st_depression_leads = serverHybrid.resolved_st.st_depression_leads;
          }
          if (serverHybrid.resolved_st.t_wave_inversion_leads.length > 0) {
            data.t_wave_inversion_leads = serverHybrid.resolved_st.t_wave_inversion_leads;
          }
        }
        if (serverHybrid.v4_sync?.suppressWaveformAvb) {
          if (data.waveform?.av_block && typeof data.waveform.av_block === "object") {
            data.waveform.av_block.p_qrs_ratio = null;
            data.waveform.av_block.nonconducted_p_waves = 0;
          }
          if (data.v3_unified && Array.isArray(data.v3_unified.fired_classes)) {
            data.v3_unified.fired_classes = data.v3_unified.fired_classes.filter((c: string) => c !== "HIGH_GRADE_AV_BLOCK");
          }
        }
        const stUninterpCodes = new Set(["LBBB", "PACEMAKER_RHYTHM", "PACED_RHYTHM", "WPW_PATTERN", "RBBB", "DEXTROCARDIA_LEAD_REVERSAL"]);
        const stUninterpHit = serverHybrid.primaryFindings?.find((f) => stUninterpCodes.has(f.code));
        if (stUninterpHit) {
          data.st_uninterpretable_reason = stUninterpHit.code;
          if (serverHybrid.resolved_st?.st_measurable !== true) data.st_measurable = false;
        }
        if (serverHybrid.rules_qtc && data.effective_measurements && typeof data.effective_measurements === "object") {
          const em = data.effective_measurements as Record<string, unknown>;
          const emSrc = (em.sources && typeof em.sources === "object" ? em.sources : {}) as Record<string, unknown>;
          if (emSrc.qt_ms !== "printed_header" && serverHybrid.rules_qtc.qt_ms_in != null) {
            em.qt_ms = Math.round(serverHybrid.rules_qtc.qt_ms_in);
            em.qtc_ms = serverHybrid.rules_qtc.primary_ms != null ? Math.round(serverHybrid.rules_qtc.primary_ms) : null;
            em.sources = {
              ...emSrc,
              qt_ms: serverHybrid.rules_qtc.source ?? emSrc.qt_ms,
              qtc_ms: serverHybrid.rules_qtc.primary_ms != null ? (serverHybrid.rules_qtc.source ?? "v4_qt_specialist") : "withheld",
            };
          }
        }
      } else if (data.invalid_ecg_image) {
        data.standaloneWarnings = [{
          code: "INVALID_OR_UNREADABLE_ECG",
          text_en: "Image is not a readable 12-lead ECG — cannot evaluate intervals or ST segments.",
          text_ar: "الصورة ليست تخطيط ECG مقروءاً — لا يمكن تقييم الفترات أو شريحة ST.",
        }];
      }

      const isLowConfResp = Boolean(data.low_confidence) || Boolean(data.invalid_ecg_image);
      if (!authUser.isAdmin && !Boolean(quotaInfo?.is_pro) && isLowConfResp) {
        await refundDailyQuotaOnce(admin, authUser.id, bodyUsageDate, refundState);
      }
      if (jobId) {
        await releaseEcgSlot(
          admin,
          { jobId, userId: authUser.id, slotPosition: 1, etaSec: 15, released: false },
          !isLowConfResp
        );
      }
      return safeJsonResponse(data);
    }

    if (!authUser.isAdmin) {
      const rate = checkBurstLimit(authUser.id);
      if (!rate.allowed) {
        return NextResponse.json(
          {
            ok: false,
            rate_limited: true,
            error: `Too many requests. Please wait ${rate.retryAfterSec}s before analyzing another ECG.`,
            error_ar: `طلبات متكررة سريعة. يرجى الانتظار ${rate.retryAfterSec} ثانية قبل التحليل التالي.`,
          },
          { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
        );
      }
    }

    const form = await req.formData();
    const file = form.get("file");
    if (!file || !(file instanceof Blob)) {
      return NextResponse.json({ ok: false, error: "Missing ECG image or PDF file." }, { status: 400 });
    }

    if (file.size === 0 || file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        {
          ok: false,
          error: "File exceeds 15 MB. Please compress the PDF or upload a photo/screenshot of the ECG tracing.",
          error_ar: "حجم الملف أكبر من 15 ميجابايت. يرجى ضغط ملف الـ PDF أو رفع صورة/لقطة شاشة لتخطيط القلب.",
        },
        { status: 413 }
      );
    }

    const fileName = (file as File).name || "ecg.png";
    const declaredType = (file.type || "").toLowerCase();
    const fileBuf = await file.arrayBuffer();
    const headerBytes = new Uint8Array(fileBuf.slice(0, 16));

    if ((declaredType && !ALLOWED_MIME.has(declaredType)) || !hasValidMagicBytes(headerBytes)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Unsupported or corrupted file format. Please upload a valid ECG image (JPG, PNG, WebP, HEIC, BMP, TIFF) or PDF.",
          error_ar: "صيغة الملف غير مدعومة أو الملف تالف. ارفع صورة رسم قلب سليمة (JPG/PNG/WebP/HEIC/BMP/TIFF) أو ملف PDF.",
        },
        { status: 415 }
      );
    }

    const admin = getSupabaseAdmin();
    let quotaInfo: { is_pro: boolean; daily_limit: number; used: number; remaining: number } | null = null;

    if (!authUser.isAdmin) {
      const nowMs = Date.now();
      // 2) Free-tier 24h first-attempt window & 1h low-confidence recovery gate
      const fw = freeWindowByUser.get(authUser.id);
      if (fw) {
        const windowEnd = fw.firstAttemptAt + FREE_WINDOW_MS;
        if (nowMs >= windowEnd) {
          freeWindowByUser.delete(authUser.id);
        } else if (fw.lastWasLowConf && fw.attemptsUsed === 1 && fw.retryAvailableAt && nowMs < fw.retryAvailableAt) {
          const waitSec = Math.ceil((fw.retryAvailableAt - nowMs) / 1000);
          return NextResponse.json(
            {
              ok: false,
              rate_limited: true,
              free_recovery_waiting: true,
              retry_after_sec: waitSec,
              retry_available_at: new Date(fw.retryAvailableAt).toISOString(),
              window_reset_at: new Date(windowEnd).toISOString(),
              error: `Your first photo had low clarity. One recovery retry unlocks in ${formatWaitEn(waitSec)} (your 24-hour window remains anchored to your first attempt).`,
              error_ar: `محاولتك الأولى كانت غير واضحة (Low Confidence). سيتم فتح محاولة تعويضية واحدة خلال ${formatWaitAr(waitSec)} (وتُحسب فترة الـ24 ساعة من وقت المحاولة الأولى).`,
            },
            { status: 429, headers: { "Retry-After": String(waitSec) } }
          );
        } else if (fw.attemptsUsed >= 2) {
          const waitSec = Math.ceil((windowEnd - nowMs) / 1000);
          return NextResponse.json(
            {
              ok: false,
              quota_exceeded: true,
              retry_after_sec: waitSec,
              window_reset_at: new Date(windowEnd).toISOString(),
              error: `Your free 24-hour limit (including recovery retry) has been used. Next free analysis unlocks in ${formatWaitEn(waitSec)} (counted from your first attempt).`,
              error_ar: `انتهت محاولاتك المجانية (بما فيها المحاولة التعويضية). تتجدد المحاولة المجانية خلال ${formatWaitAr(waitSec)} (محسوبة من وقت أول محاولة).`,
            },
            { status: 429, headers: { "Retry-After": String(waitSec) } }
          );
        }
      }
    }

    if (admin && !authUser.isAdmin) {
      const { data: rpcData, error: rpcErr } = await admin.rpc("check_and_increment_usage", {
        p_user_id: authUser.id,
        p_feature: "ecg",
        p_free_limit: 1,
        p_pro_limit: 20,
      });

      if (rpcErr) {
        console.error(JSON.stringify({ event: "ecg_quota_rpc_error", user: authUser.id.slice(0, 8), msg: rpcErr.message }));
        return NextResponse.json(
          {
            ok: false,
            error: "Unable to verify daily subscription quota. Please try again.",
            error_ar: "تعذر التحقق من رصيدك اليومي مؤقتًا. يرجى المحاولة مجددًا.",
          },
          { status: 503 }
        );
      }

      if (rpcData) {
        quotaInfo = {
          is_pro: Boolean(rpcData.is_pro),
          daily_limit: Number(rpcData.daily_limit ?? 1),
          used: Number(rpcData.used ?? 0),
          remaining: Number(rpcData.remaining ?? 0),
        };
        if (rpcData.allowed) quotaConsumedForUser = authUser.id;
        if (!rpcData.allowed) {
          return NextResponse.json(
            {
              ok: false,
              quota_exceeded: true,
              quota: quotaInfo,
              error: rpcData.is_pro
                ? "Daily Pro limit reached (20 analyses/day). Resets at midnight UTC."
                : "Daily free limit reached (1 ECG analysis/day). Upgrade to Pro for 20 analyses/day.",
              error_ar: rpcData.is_pro
                ? "وصلت للحد اليومي لباقة Pro (20 تحليلًا يوميًا). يتجدد تلقائيًا غدًا."
                : "انتهى التحليل المجاني اليومي (تحليل واحد يوميًا). اشترك في Pro للحصول على 20 تحليلًا يوميًا.",
            },
            { status: 429 }
          );
        }
      }
    }

    const layoutHintRaw = form.get("layout_hint");
    const layoutHint = typeof layoutHintRaw === "string" && layoutHintRaw ? layoutHintRaw : null;
    const rawManSpd = Number(form.get("manual_speed_mm_s"));
    const manualSpeedMmS: number | null = rawManSpd === 12.5 || rawManSpd === 25 || rawManSpd === 50 ? rawManSpd : null;
    const rawManGain = Number(form.get("manual_gain_mm_mv"));
    const manualGainMmMv: number | null = rawManGain === 5 || rawManGain === 10 || rawManGain === 20 ? rawManGain : null;
    const cardMode: CardMode = req.nextUrl.searchParams.get("cards") === "legacy" ? "legacy" : "scoped";
    const { cards: cardsParsed, ignored: ignoredCardTokens } = parseCardsFromForm(form.get("cards"));

    // Atomic 2-slot server concurrency gate (1 running ~15s + 1 waiting ~30s; 3rd gets 503 SERVER_BUSY with zero quota loss)
    const slotRes = await acquireEcgSlot(
      admin,
      authUser.id,
      quotaInfo?.daily_limit ?? (authUser.isAdmin ? 999999 : 20),
      authUser.isAdmin
    );
    if (!slotRes.ok) {
      if (quotaConsumedForUser) await refundDailyQuotaOnce(admin, quotaConsumedForUser, usageDateUtc, refundState);
      return slotRes.response;
    }
    acquiredSlot = slotRes.slot;

    const { resp, attempts } = await callModalWithRetry(fileBuf, fileName, declaredType, layoutHint, startedAt, manualSpeedMmS, manualGainMmMv);
    const elapsedMs = Date.now() - startedAt;

    if (!resp.ok) {
      await releaseEcgSlot(admin, acquiredSlot, false);
      if (quotaConsumedForUser) await refundDailyQuotaOnce(admin, quotaConsumedForUser, usageDateUtc, refundState);
      const errTxt = (await resp.text()).slice(0, 240);
      console.error(
        JSON.stringify({ event: "ecg_modal_error", user: authUser.id.slice(0, 8), status: resp.status, attempts, ms: elapsedMs })
      );
      const isClientBadFile = resp.status >= 400 && resp.status < 500 && resp.status !== 402 && resp.status !== 429;
      return NextResponse.json(
        {
          ok: false,
          error: isClientBadFile
            ? "The uploaded file is corrupted or unreadable as an ECG image/PDF. Please upload a clear JPG, PNG, WebP, or PDF."
            : "The analysis engine is experiencing high traffic right now. Please try again in 2 minutes — this attempt was not deducted from your quota.",
          error_ar: isClientBadFile
            ? "الملف المرفوع تالف أو غير صالح كصورة رسم قلب. يرجى رفع صورة واضحة (JPG/PNG/WebP) أو ملف PDF سليم."
            : "المحرك يشهد ضغطاً مرتفعاً حالياً. يُرجى المحاولة مرة أخرى بعد دقيقتين — لم يتم خصم هذه المحاولة من رصيدك.",
          detail: errTxt,
        },
        { status: isClientBadFile ? 400 : 502 }
      );
    }

    const data = await resp.json();
    if (quotaInfo) data.quota = quotaInfo;
    data.card_mode = cardMode;
    data.cards_received = cardsParsed;
    data.ignored_card_tokens = ignoredCardTokens;
    const hdrDemo = (data.demographics || {}) as { age?: number | null; age_band?: string | null; sex?: string | null; sources?: Record<string, string | null> };
    const winAge = cardsParsed.age ?? hdrDemo.age ?? null;
    const winBand = cardsParsed.age_band ?? (winAge != null ? (winAge < 13 ? "age_paed" : winAge <= 17 ? "age_adolescent" : winAge <= 39 ? "age_18_39" : winAge <= 64 ? "age_40_64" : "age_65_plus") : hdrDemo.age_band ?? null);
    const winSex = cardsParsed.sex ?? (hdrDemo.sex === "male" || hdrDemo.sex === "female" ? hdrDemo.sex : "unknown");
    data.demographics = {
      age: winAge,
      age_band: winBand,
      sex: winSex,
      sources: {
        age: (cardsParsed.age != null || cardsParsed.age_band != null) ? "card" : (hdrDemo.age != null ? "printed_header" : null),
        sex: cardsParsed.sex != null ? "card" : ((hdrDemo.sex === "male" || hdrDemo.sex === "female") ? "printed_header" : null),
      },
    };
    const serverHybrid = buildServerHybridDiagnosis(data, cardsParsed, cardMode);
    if (serverHybrid) {
      data.hybrid_diagnosis = serverHybrid;
      data.measurement_provenance = serverHybrid.measurement_provenance;
      data.header_bridge = serverHybrid.header_bridge;
      data.paper_scale = serverHybrid.paper_scale;
        if (data.waveform && typeof data.waveform === "object") {
          const wfObj = data.waveform as Record<string, unknown>;
          if (wfObj.sokolow_lyon_mm != null) data.sokolow_lyon_mm = wfObj.sokolow_lyon_mm;
          if (wfObj.cornell_mm != null) data.cornell_mm = wfObj.cornell_mm;
          if (wfObj.chest_voltage_mm && typeof wfObj.chest_voltage_mm === "object" && Object.keys(wfObj.chest_voltage_mm as Record<string, unknown>).length > 0) {
            data.chest_voltage_mm = wfObj.chest_voltage_mm;
          }
          if (Array.isArray(wfObj.rr_series) && wfObj.rr_series.length > 0) {
            data.rr_series = wfObj.rr_series;
          }
          if (typeof wfObj.rr_cv === "number" && Number.isFinite(wfObj.rr_cv)) {
            data.rr_cv = wfObj.rr_cv;
          }
          if (typeof wfObj.max_rr_ratio === "number" && Number.isFinite(wfObj.max_rr_ratio)) {
            data.max_rr_ratio = wfObj.max_rr_ratio;
          }
          if (wfObj.ectopy_pattern != null) {
            data.ectopy_pattern = wfObj.ectopy_pattern;
            if (typeof wfObj.premature_beats_wide === "boolean") data.premature_beats_wide = wfObj.premature_beats_wide;
          }
        }
      if (serverHybrid.resolved_st) {
        data.st_measurable = serverHybrid.resolved_st.st_measurable;
        if (serverHybrid.v4_sync?.ruledOutAcuteStemi) {
          data.st_elevation_mm = {};
          data.st_elevation_leads = [];
          const stripCodes = new Set(["STEMI", "POSTERIOR_STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "ACUTE_STEMI"]);
          if (Array.isArray(data.top_diagnoses)) data.top_diagnoses = data.top_diagnoses.filter((d: { code?: string }) => !stripCodes.has(String(d?.code ?? "")));
          if (Array.isArray(data.ai_predictions)) data.ai_predictions = data.ai_predictions.filter((d: { code?: string }) => !stripCodes.has(String(d?.code ?? "")));
          if (data.v3_unified && Array.isArray(data.v3_unified.fired_classes)) {
            data.v3_unified.fired_classes = data.v3_unified.fired_classes.filter((c: string) => !stripCodes.has(String(c)));
          }
          if (Array.isArray(data.st_depression_leads)) {
            data.st_depression_leads = data.st_depression_leads.filter((ld: string) => ld !== "V1" && ld !== "V2" && ld !== "V3");
          }
        } else if (serverHybrid.resolved_st.st_elevation_mm && Object.keys(serverHybrid.resolved_st.st_elevation_mm).length > 0) {
          data.st_elevation_mm = serverHybrid.resolved_st.st_elevation_mm;
          const resolvedSteLeads = Array.isArray(serverHybrid.resolved_st.st_elevation_leads) && serverHybrid.resolved_st.st_elevation_leads.length > 0
            ? serverHybrid.resolved_st.st_elevation_leads
            : stLeadLists(serverHybrid.resolved_st.st_elevation_mm).elevationLeads;
          if (resolvedSteLeads.length > 0) {
            data.st_elevation_leads = resolvedSteLeads;
          }
        }
        if (!serverHybrid.v4_sync?.ruledOutAcuteStemi && (!Array.isArray(data.st_elevation_leads) || data.st_elevation_leads.length === 0) && data.st_elevation_mm && typeof data.st_elevation_mm === "object" && Object.keys(data.st_elevation_mm).length > 0) {
          data.st_elevation_leads = stLeadLists(data.st_elevation_mm as Record<string, number>).elevationLeads;
        }
        if (!serverHybrid.v4_sync?.ruledOutAcuteStemi && serverHybrid.resolved_st.st_depression_leads.length > 0) {
          data.st_depression_leads = serverHybrid.resolved_st.st_depression_leads;
        }
        if (serverHybrid.resolved_st.t_wave_inversion_leads.length > 0) {
          data.t_wave_inversion_leads = serverHybrid.resolved_st.t_wave_inversion_leads;
        }
      }
      if (serverHybrid.v4_sync?.suppressWaveformAvb) {
        if (data.waveform?.av_block && typeof data.waveform.av_block === "object") {
          data.waveform.av_block.p_qrs_ratio = null;
          data.waveform.av_block.nonconducted_p_waves = 0;
        }
        if (data.v3_unified && Array.isArray(data.v3_unified.fired_classes)) {
          data.v3_unified.fired_classes = data.v3_unified.fired_classes.filter((c: string) => c !== "HIGH_GRADE_AV_BLOCK");
        }
      }
      const stUninterpCodes = new Set(["LBBB", "PACEMAKER_RHYTHM", "PACED_RHYTHM", "WPW_PATTERN", "RBBB", "DEXTROCARDIA_LEAD_REVERSAL"]);
      const stUninterpHit = serverHybrid.primaryFindings?.find((f) => stUninterpCodes.has(f.code));
      if (stUninterpHit) {
        data.st_uninterpretable_reason = stUninterpHit.code;
        if (serverHybrid.resolved_st?.st_measurable !== true) {
          data.st_measurable = false;
        }
      }
      // Unify effective_measurements.qtc_ms / qt_ms with rules_qtc (coupled v4_qt_specialist tuple)
      // whenever QT was not printed in the header, so the response never carries two conflicting QTc values.
      if (serverHybrid.rules_qtc && data.effective_measurements && typeof data.effective_measurements === "object") {
        const em = data.effective_measurements as Record<string, unknown>;
        const emSrc = (em.sources && typeof em.sources === "object" ? em.sources : {}) as Record<string, unknown>;
        if (emSrc.qt_ms !== "printed_header" && serverHybrid.rules_qtc.qt_ms_in != null) {
          em.qt_ms = Math.round(serverHybrid.rules_qtc.qt_ms_in);
          em.qtc_ms = serverHybrid.rules_qtc.primary_ms != null ? Math.round(serverHybrid.rules_qtc.primary_ms) : null;
          em.sources = {
            ...emSrc,
            qt_ms: serverHybrid.rules_qtc.source ?? emSrc.qt_ms,
            qtc_ms: serverHybrid.rules_qtc.primary_ms != null ? (serverHybrid.rules_qtc.source ?? "v4_qt_specialist") : "withheld",
          };
        }
      }
    } else if (data.invalid_ecg_image) {
      data.standaloneWarnings = [{
        code: "INVALID_OR_UNREADABLE_ECG",
        text_en: "Image is not a readable 12-lead ECG — cannot evaluate intervals or ST segments.",
        text_ar: "الصورة ليست تخطيط ECG مقروءاً — لا يمكن تقييم الفترات أو شريحة ST.",
      }];
    }

    console.info(
      JSON.stringify({
        event: "ecg_analyze_ok",
        user: authUser.id.slice(0, 8),
        is_pro: quotaInfo?.is_pro ?? authUser.isAdmin,
        card_mode: cardMode,
        cards_count: Object.keys(cardsParsed).length,
        attempts,
        bytes: file.size,
        ms: elapsedMs,
      })
    );
    if (!authUser.isAdmin) {
      const nowMs = Date.now();
      const isProUser = Boolean(quotaInfo?.is_pro);
      const isLowConfResp = Boolean(data.low_confidence) || Boolean(data.invalid_ecg_image);

      if (isProUser) {
        // Zero 5-minute cooldown once result appears; concurrency is enforced by atomic 2-slot gate
        proCooldownUntil.delete(authUser.id);
      } else {
        const prev = freeWindowByUser.get(authUser.id);
        const firstAt = prev && nowMs < prev.firstAttemptAt + FREE_WINDOW_MS ? prev.firstAttemptAt : nowMs;
        const windowResetAt = firstAt + FREE_WINDOW_MS;
        const attemptNum = prev && nowMs < prev.firstAttemptAt + FREE_WINDOW_MS ? prev.attemptsUsed + 1 : 1;

        if (isLowConfResp && attemptNum === 1) {
          // Refund Supabase daily usage ONCE so the user can take 1 recovery retry after 1 hour
          if (quotaConsumedForUser) {
            await refundDailyQuotaOnce(admin, quotaConsumedForUser, usageDateUtc, refundState);
          }
          const retryAt = nowMs + FREE_LOW_CONF_RETRY_WAIT_MS;
          freeWindowByUser.set(authUser.id, {
            firstAttemptAt: firstAt,
            attemptsUsed: 1,
            retryAvailableAt: retryAt,
            lastWasLowConf: true,
          });
          data.free_low_conf_recovery = {
            eligible: true,
            retry_after_sec: Math.round(FREE_LOW_CONF_RETRY_WAIT_MS / 1000),
            retry_available_at: new Date(retryAt).toISOString(),
            window_reset_at: new Date(windowResetAt).toISOString(),
            message_en: "Your photo was not clear enough — your free attempt was NOT deducted. You can retake and upload a clearer photo immediately.",
            message_ar: "الصورة لم تكن واضحة بما يكفي — لم يتم خصم محاولتك المجانية، يمكنك إعادة التصوير بوضوح والمحاولة مرة أخرى فورًا.",
          };
        } else {
          freeWindowByUser.set(authUser.id, {
            firstAttemptAt: firstAt,
            attemptsUsed: Math.max(2, attemptNum),
            retryAvailableAt: null,
            lastWasLowConf: isLowConfResp,
          });
          if (isLowConfResp && attemptNum >= 2) {
            data.free_low_conf_recovery = {
              eligible: false,
              retry_after_sec: Math.ceil((windowResetAt - nowMs) / 1000),
              window_reset_at: new Date(windowResetAt).toISOString(),
              message_en: "Your recovery retry was also unclear. Your next free scan unlocks 24 hours from your first attempt.",
              message_ar: "المحاولة التعويضية أيضاً كانت غير واضحة. ستُفتح محاولتك المجانية القادمة بعد مرور 24 ساعة من وقت أول محاولة.",
            };
          }
        }
      }
    }

    const slotSucceeded = !(Boolean(data.low_confidence) || Boolean(data.invalid_ecg_image));
    await releaseEcgSlot(admin, acquiredSlot, slotSucceeded);
    return safeJsonResponse(data);
  } catch (err) {
    await releaseEcgSlot(getSupabaseAdmin(), acquiredSlot, false);
    if (quotaConsumedForUser) await refundDailyQuotaOnce(getSupabaseAdmin(), quotaConsumedForUser, usageDateUtc, refundState);
    const isTimeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    const backendState = isTimeout ? await probeBackendState() : "unknown";
    const elapsedMs = Date.now() - startedAt;
    console.error(
      JSON.stringify({
        event: "ecg_analyze_exception",
        isTimeout,
        backend_state: backendState,
        ms: elapsedMs,
        msg: err instanceof Error ? err.message : "unknown",
      })
    );
    const coldStart = isTimeout && backendState === "cold";
    const slowBackend = isTimeout && backendState === "warm";
    return NextResponse.json(
      {
        ok: false,
        timeout: isTimeout,
        backend_state: backendState,
        error: isTimeout
          ? "The diagnostic engine is under heavy load right now (timeout). Please retry in 2 minutes — this attempt was NOT deducted from your quota."
          : err instanceof Error
          ? err.message
          : "Could not reach the ECG analysis engine. Please retry in 2 minutes.",
        error_ar: isTimeout
          ? "المحرك يشهد ضغطاً مرتفعاً حالياً وانتهت مهلة الانتظار (Timeout). يُرجى المحاولة مرة أخرى بعد دقيقتين — لم يتم خصم هذه المحاولة من رصيدك."
          : "تعذر الاتصال بمحرك تحليل رسم القلب حالياً. يُرجى المحاولة مرة أخرى بعد دقيقتين.",
      },
      { status: isTimeout ? 504 : 502 }
    );
  }
}
