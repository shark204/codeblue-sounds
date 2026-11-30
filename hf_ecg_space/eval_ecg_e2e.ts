/**
 * Code Blue ECG — Independent End-to-End Baseline & Delta Evaluation Harness (No LLM in Loop)
 *
 * IMPORTANT LEAKAGE STATEMENT:
 * Images evaluated by this script MUST be strictly independent and NOT used in any
 * training, Platt/Isotonic calibration, or threshold tuning (neither PTB-XL Folds 1-9
 * nor LITFL Odd-Train). Every image is fingerprinted with SHA-256 to prevent duplicates.
 *
 * Usage inside F:\codeblue-sounds:
 *   1) Step 0 & 1 — Verify live Modal deployment version & health:
 *      npx tsx hf_ecg_space/eval_ecg_e2e.ts --check-only
 *
 *   2) Step 2 & 3 — Run full Stage A (Image-Only) & Stage B (Image + Clinical Cards) E2E:
 *      npx tsx hf_ecg_space/eval_ecg_e2e.ts --manifest hf_ecg_space/eval_manifest.json --out hf_ecg_space/raw_results_v20_baseline.json
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  INITIAL_WIZARD_FEATURES,
  runHybridEcgDiagnosis,
  type WizardFeatures,
} from "../lib/ecgHybridEngine";
import type { MeasurementProvenanceMap } from "../lib/ecgMeasurementUncertainty";

const DEFAULT_MODAL_URL = (
  process.env.ECG_BACKEND_URL ||
  process.env.NEXT_PUBLIC_ECG_BACKEND_URL ||
  "https://mohama2468d--codeblue-ecg-ai-fastapi-app.modal.run"
).replace(/\/+$/, "");

// ============================================================================
// Types & Manifest Schema
// ============================================================================
interface GroundTruthSpec {
  primary: string;
  acceptable_codes?: string[];
  source: string; // e.g., "Cath Lab LAD 100%", "Lab K+ 7.4", "LITFL Case #..."
  verified_by: string;
}

interface ManifestCase {
  case_id: string;
  cohort: "CRITICAL" | "NORMAL";
  image_path: string;
  ground_truth: GroundTruthSpec;
  /** Stage B clinical cards ONLY (vitals / symptoms / history — NO waveform descriptions) */
  clinical_cards?: Partial<
    Pick<
      WizardFeatures,
      | "bp_status"
      | "spo2_status"
      | "temp_status"
      | "glucose_status"
      | "hemodynamic_unstable"
      | "chest_pain_or_shock"
      | "syncope_or_family_scd"
      | "dka_ckd_or_high_k"
      | "fever_or_cocaine_or_sodium_blocker"
      | "is_competitive_athlete"
      | "asymptomatic_nocturnal"
      | "has_pacemaker"
      | "pleuritic_or_dehydration_or_bleed"
      | "post_emotional_stress"
      | "symptom_onset"
    >
  >;
}

interface EvalManifest {
  dataset_name: string;
  leakage_attestation: string;
  cases: ManifestCase[];
}

interface ModalDiagnosis {
  label: string;
  raw_class?: string;
  code: string | null;
  prob: number;
  raw_prob?: number;
  threshold_used?: number;
  uncertainty_std?: number;
  uncertainty?: number;
}

interface ModalResponse {
  ok: boolean;
  engine?: string;
  elapsed_sec?: number;
  detected_speed_mm_s?: number;
  detected_gain_mm_mv?: number;
  low_confidence?: boolean;
  invalid_ecg_image?: boolean;
  invalid_reason?: string;
  measurements?: {
    hr_bpm: number | null;
    pr_ms: number | null;
    qrs_ms: number | null;
    qt_ms: number | null;
    qtc_ms: number | null;
    axis_deg: number | null;
  };
  ai_intervals?: {
    hr_bpm: number | null;
    pr_ms: number | null;
    qrs_ms: number | null;
    qt_ms: number | null;
    qtc_ms: number | null;
    axis_deg: number | null;
  } | null;
  ai_diagnoses?: ModalDiagnosis[];
  lead_reversal_prob?: number;
  lead_reversal_alert?: boolean;
}

type MissedReason =
  | null
  | "ood_rejected"
  | "not_in_any_tier"
  | "in_tier2_not_tier1"
  | "below_certainty_gate";

interface StageOutcome {
  tier1_dx: string[];
  tier2_dx: string[];
  unverified_dx: string[];
  top1_code: string | null;
  top3_codes: string[];
  top1_confidence: number;
  raw_ai_top1_prob: number | null;
  top1_correct: boolean;
  top3_correct: boolean;
  was_critical_missed: boolean;
  missed_reason: MissedReason;
  false_critical_on_normal: boolean;
}

interface CaseRawResult {
  case_id: string;
  cohort: "CRITICAL" | "NORMAL";
  image_hash: string;
  ground_truth: GroundTruthSpec;
  model_version: string;
  model_desc: string;
  ood_accepted: boolean;
  invalid_reason: string | null;
  elapsed_sec: number | null;
  lead_reversal_alert: boolean;
  ocr_measurements: ModalResponse["measurements"] | null;
  ai_intervals: ModalResponse["ai_intervals"] | null;
  raw_modal_diagnoses: ModalDiagnosis[];
  stage_a: StageOutcome;
  stage_b: StageOutcome;
}

// ============================================================================
// Statistics Helpers (Wilson 95% CI + 15-bin Weighted ECE)
// ============================================================================
function wilsonCI(k: number, n: number, z = 1.95996): [number, number] {
  if (n <= 0) return [0, 0];
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) / d;
  return [
    Number((Math.max(0, c - h) * 100).toFixed(1)),
    Number((Math.min(1, c + h) * 100).toFixed(1)),
  ];
}

function fmtRate(k: number, n: number): string {
  if (n <= 0) return "N/A (0/0)";
  const pct = ((k / n) * 100).toFixed(1);
  const [lo, hi] = wilsonCI(k, n);
  return `${pct}% (${k}/${n}, 95% CI [${lo}%, ${hi}%])`;
}

/** 15-bin weighted ECE on (predicted_confidence, is_correct) pairs */
function computeWeightedECE(
  pairs: { conf: number; correct: boolean }[],
  nBins = 15
): number | null {
  if (pairs.length === 0) return null;
  let ece = 0;
  for (let b = 0; b < nBins; b++) {
    const lo = b / nBins;
    const hi = (b + 1) / nBins;
    const sel = pairs.filter((x) =>
      b === nBins - 1 ? x.conf >= lo && x.conf <= hi : x.conf >= lo && x.conf < hi
    );
    if (sel.length === 0) continue;
    const acc = sel.filter((x) => x.correct).length / sel.length;
    const avgConf = sel.reduce((s, x) => s + x.conf, 0) / sel.length;
    ece += (sel.length / pairs.length) * Math.abs(acc - avgConf);
  }
  return Number(ece.toFixed(4));
}

// ============================================================================
// Code Normalization & Stage Evaluation
// ============================================================================
function canonicalize(code: string): string {
  return code.trim().toUpperCase();
}

function matchesTruth(code: string, gt: GroundTruthSpec): boolean {
  const norm = canonicalize(code);
  const allowed = new Set<string>([
    canonicalize(gt.primary),
    ...(gt.acceptable_codes || []).map(canonicalize),
  ]);
  if (allowed.has(norm)) return true;
  // Allow STEMI sub-territory equivalence when primary is generic STEMI or vice versa
  const stemiGroup = new Set([
    "STEMI",
    "ANTERIOR_SEPTAL_MI",
    "INFERIOR_POSTERIOR_MI",
    "LATERAL_MI",
    "STEMI_ANTERIOR",
    "STEMI_INFERIOR",
    "POSTERIOR_STEMI",
    "RV_STEMI",
  ]);
  if (stemiGroup.has(norm) && [...allowed].some((a) => stemiGroup.has(a))) return true;
  return false;
}

function buildStageFeatures(
  modalResp: ModalResponse,
  clinicalCards?: ManifestCase["clinical_cards"]
): WizardFeatures {
  const ocr = modalResp.measurements;
  const aiInt = modalResp.ai_intervals;
  const prov: Partial<MeasurementProvenanceMap> = {};

  const pickMeasure = (
    key: "hr_bpm" | "pr_ms" | "qrs_ms" | "qt_ms" | "axis_deg"
  ): number | null => {
    const oVal = ocr?.[key] ?? null;
    if (oVal !== null && Number.isFinite(oVal)) {
      prov[key] = { source: "device_ocr", value: oVal, uncertainty_band: "high" } as any;
      return oVal;
    }
    const aVal = aiInt?.[key] ?? null;
    if (aVal !== null && Number.isFinite(aVal)) {
      prov[key] = { source: "auto_waveform", value: aVal, uncertainty_band: "moderate" } as any;
      return aVal;
    }
    return null;
  };

  const base: WizardFeatures = {
    ...INITIAL_WIZARD_FEATURES,
    // Stage A: Strictly Image-Only (vitals neutral, symptoms false, context false)
    hr_bpm: pickMeasure("hr_bpm"),
    pr_ms: pickMeasure("pr_ms"),
    qrs_ms: pickMeasure("qrs_ms"),
    qt_ms: pickMeasure("qt_ms"),
    axis_deg: pickMeasure("axis_deg"),
    paper_speed_mm_s: modalResp.detected_speed_mm_s === 50 ? 50 : 25,
    gain_mm_mv: modalResp.detected_gain_mm_mv === 5 ? 5 : 10,
    lead_reversal_alert: Boolean(modalResp.lead_reversal_alert),
    measurement_provenance: prov,
    ai_predictions: (modalResp.ai_diagnoses || []).map((d) => ({
      label: d.raw_class || d.label,
      code: d.code,
      prob: d.prob,
      uncertainty: d.uncertainty,
    })),
  };

  if (clinicalCards) {
    return { ...base, ...clinicalCards };
  }
  return base;
}

function evaluateStage(
  mc: ManifestCase,
  modalResp: ModalResponse,
  includeClinicalCards: boolean
): StageOutcome {
  const oodAccepted = !modalResp.invalid_ecg_image;
  if (!oodAccepted) {
    return {
      tier1_dx: [],
      tier2_dx: [],
      unverified_dx: [],
      top1_code: null,
      top3_codes: [],
      top1_confidence: 0,
      raw_ai_top1_prob: null,
      top1_correct: false,
      top3_correct: false,
      was_critical_missed: mc.cohort === "CRITICAL",
      missed_reason: mc.cohort === "CRITICAL" ? "ood_rejected" : null,
      false_critical_on_normal: false,
    };
  }

  const features = buildStageFeatures(
    modalResp,
    includeClinicalCards ? mc.clinical_cards : undefined
  );
  const res = runHybridEcgDiagnosis(features);
  const primaryList = res.primaryFindings || [];
  const unverifiedList = ((res as any).unverifiedSignals || []) as typeof primaryList;

  const confirmed = primaryList.filter((f) => !f.isDemoted && f.code !== "INSUFFICIENT_DATA");
  const unverified = unverifiedList.filter((f) => !f.isDemoted && f.code !== "INSUFFICIENT_DATA");
  const tier1 = confirmed.filter((f) => f.tier === 1 || f.urgency === "CRITICAL");
  const tier2 = confirmed.filter((f) => f.tier === 2 && f.urgency !== "CRITICAL");

  const activeOrdered = [...tier1, ...tier2];
  const top1 = activeOrdered[0] || null;
  const top3 = activeOrdered.slice(0, 3).map((f) => f.code);

  const top1Correct = top1 ? matchesTruth(top1.code, mc.ground_truth) : false;
  const top3Correct = top3.some((c) => matchesTruth(c, mc.ground_truth));

  let wasCritMissed = false;
  let missedReason: MissedReason = null;
  if (mc.cohort === "CRITICAL") {
    const inTier1 = tier1.some((f) => matchesTruth(f.code, mc.ground_truth));
    const inTier2 = tier2.some((f) => matchesTruth(f.code, mc.ground_truth));
    const inUnverified = unverified.some((f) => matchesTruth(f.code, mc.ground_truth));
    if (!inTier1) {
      wasCritMissed = true;
      if (inTier2) missedReason = "in_tier2_not_tier1";
      else if (inUnverified) missedReason = "below_certainty_gate";
      else missedReason = "not_in_any_tier";
    }
  }

  const falseCriticalOnNormal = mc.cohort === "NORMAL" && tier1.length > 0;
  const rawAiTop1Prob =
    modalResp.ai_diagnoses && modalResp.ai_diagnoses.length > 0
      ? modalResp.ai_diagnoses[0].raw_prob ?? modalResp.ai_diagnoses[0].prob
      : null;

  return {
    tier1_dx: tier1.map((f) => f.code),
    tier2_dx: tier2.map((f) => f.code),
    unverified_dx: unverified.map((f) => f.code),
    top1_code: top1 ? top1.code : null,
    top3_codes: top3,
    top1_confidence: top1 ? top1.fusionConfidence : 0,
    raw_ai_top1_prob: rawAiTop1Prob,
    top1_correct: top1Correct,
    top3_correct: top3Correct,
    was_critical_missed: wasCritMissed,
    missed_reason: missedReason,
    false_critical_on_normal: falseCriticalOnNormal,
  };
}

// ============================================================================
// Modal Client (Step 0 Health Check + /analyze-ecg)
// ============================================================================
async function checkModalHealth(baseUrl: string) {
  const resp = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(25000) });
  if (!resp.ok) {
    throw new Error(`Modal /health failed with HTTP ${resp.status}`);
  }
  return (await resp.json()) as Record<string, unknown>;
}

async function callModalAnalyze(baseUrl: string, imagePath: string): Promise<ModalResponse> {
  const buf = fs.readFileSync(imagePath);
  const ext = path.extname(imagePath).toLowerCase();
  const mime =
    ext === ".pdf"
      ? "application/pdf"
      : ext === ".png"
        ? "image/png"
        : ext === ".webp"
          ? "image/webp"
          : "image/jpeg";
  const form = new FormData();
  form.append("file", new Blob([buf], { type: mime }), path.basename(imagePath));

  const resp = await fetch(`${baseUrl}/analyze-ecg`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(60000),
  });
  if (!resp.ok) {
    const txt = (await resp.text()).slice(0, 250);
    throw new Error(`Modal /analyze-ecg HTTP ${resp.status}: ${txt}`);
  }
  return (await resp.json()) as ModalResponse;
}

// ============================================================================
// Summary Reporting
// ============================================================================
function summarizeStage(results: CaseRawResult[], stageKey: "stage_a" | "stage_b") {
  const critAll = results.filter((r) => r.cohort === "CRITICAL");
  const critOodOk = critAll.filter((r) => r.ood_accepted);
  const critOodRej = critAll.length - critOodOk.length;
  const normAll = results.filter((r) => r.cohort === "NORMAL");

  const critHitAll = critAll.filter((r) => !r[stageKey].was_critical_missed).length;
  const critHitOodOk = critOodOk.filter((r) => !r[stageKey].was_critical_missed).length;
  const top1Hits = results.filter((r) => r[stageKey].top1_correct).length;
  const top3Hits = results.filter((r) => r[stageKey].top3_correct).length;
  const falseCrit = normAll.filter((r) => r[stageKey].false_critical_on_normal).length;

  const missReasons: Record<string, number> = {
    ood_rejected: 0,
    not_in_any_tier: 0,
    in_tier2_not_tier1: 0,
    below_certainty_gate: 0,
  };
  for (const r of critAll) {
    const mr = r[stageKey].missed_reason;
    if (mr) missReasons[mr] = (missReasons[mr] || 0) + 1;
  }

  // Per-class Critical Sensitivity (flagging N < 5 as insufficient N)
  const byClass: Record<string, { n: number; hit: number; label: string }> = {};
  for (const r of critAll) {
    const cls = canonicalize(r.ground_truth.primary);
    if (!byClass[cls]) byClass[cls] = { n: 0, hit: 0, label: "" };
    byClass[cls].n += 1;
    if (!r[stageKey].was_critical_missed) byClass[cls].hit += 1;
  }
  for (const cls of Object.keys(byClass)) {
    const { hit, n } = byClass[cls];
    byClass[cls].label = n < 5 ? `insufficient N (${hit}/${n})` : fmtRate(hit, n);
  }

  // Explicit 15-bin weighted ECE on Top-1 fusionConfidence (answered cases only)
  const ecePairs = results
    .filter((r) => r.ood_accepted && r[stageKey].top1_code !== null)
    .map((r) => ({ conf: r[stageKey].top1_confidence, correct: r[stageKey].top1_correct }));
  const eceTop1Fusion = computeWeightedECE(ecePairs, 15);

  const rawAiPairs = results
    .filter((r) => r.ood_accepted && r[stageKey].raw_ai_top1_prob !== null)
    .map((r) => ({ conf: r[stageKey].raw_ai_top1_prob as number, correct: r[stageKey].top1_correct }));
  const eceTop1RawAi = computeWeightedECE(rawAiPairs, 15);

  return {
    n_total: results.length,
    n_critical: critAll.length,
    n_normal: normAll.length,
    ood_reject_rate_on_critical: fmtRate(critOodRej, critAll.length),
    critical_sensitivity_tier1_overall: fmtRate(critHitAll, critAll.length),
    critical_sensitivity_given_ood_accepted: fmtRate(critHitOodOk, critOodOk.length),
    critical_miss_rate_tier1: fmtRate(critAll.length - critHitAll, critAll.length),
    missed_critical_breakdown: missReasons,
    false_critical_rate_on_normal: fmtRate(falseCrit, normAll.length),
    top1_accuracy: fmtRate(top1Hits, results.length),
    top3_accuracy: fmtRate(top3Hits, results.length),
    ece_15bin_weighted_top1_fusion_conf: eceTop1Fusion,
    ece_15bin_weighted_top1_raw_ai_prob: eceTop1RawAi,
    ece_definition: "15-bin weighted ECE on top-1 predicted confidence vs top-1 correctness (OOD-accepted answered cases)",
    miss_crit_definition: "CRITICAL case whose ground truth did NOT appear in confirmed Tier-1 (broken down into ood_rejected, not_in_any_tier, in_tier2_not_tier1, below_certainty_gate)",
    per_class_critical_sensitivity: byClass,
  };
}

// ============================================================================
// CLI Entrypoint
// ============================================================================
function getArg(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : null;
}

async function main() {
  const baseUrl = (getArg("--url") || DEFAULT_MODAL_URL).replace(/\/+$/, "");
  const checkOnly = process.argv.includes("--check-only");
  const allowAnyVersion = process.argv.includes("--allow-any-version");
  const manifestPath = getArg("--manifest") || "hf_ecg_space/eval_manifest.json";
  const outPath = getArg("--out") || "hf_ecg_space/raw_results_e2e.json";
  const replayPath = getArg("--replay");

  let health: Record<string, unknown>;
  const replayById = new Map<string, ModalResponse>();
  if (replayPath) {
    const prev = JSON.parse(fs.readFileSync(replayPath, "utf-8"));
    health = prev.modal_health || { status: "ok", version: "replayed" };
    for (const c of prev.cases || []) {
      replayById.set(c.case_id, {
        ok: true,
        invalid_ecg_image: !c.ood_accepted,
        invalid_reason: c.invalid_reason || undefined,
        elapsed_sec: c.elapsed_sec ?? undefined,
        lead_reversal_alert: Boolean(c.lead_reversal_alert),
        measurements: c.ocr_measurements || undefined,
        ai_intervals: c.ai_intervals || null,
        ai_diagnoses: c.raw_modal_diagnoses || [],
      });
    }
    console.log(`\n=== OFFLINE REPLAY MODE (${replayById.size} cached Modal v20.1 responses from ${replayPath}) ===`);
  } else {
    console.log(`\n=== STEP 0: Verifying Live Modal Deployment ===`);
    console.log(`Endpoint: ${baseUrl}/health`);
    health = await checkModalHealth(baseUrl);
    console.log(JSON.stringify(health, null, 2));
  }

  const versionStr = String(health.version || "unknown");
  const modelDesc = String(health.model || "unknown");
  if (!versionStr.includes("v20") && !allowAnyVersion) {
    console.error(
      `\n[ABORT] Live Modal version is "${versionStr}", NOT v20! Deploy v20 first or pass --allow-any-version.`
    );
    process.exit(1);
  }
  if (checkOnly) {
    console.log(`\n[OK] Step 0 health verification passed (${versionStr}).`);
    return;
  }

  if (!fs.existsSync(manifestPath)) {
    console.error(`\n[ERROR] Manifest not found: ${manifestPath}`);
    console.error(`Copy hf_ecg_space/eval_manifest.template.json -> ${manifestPath} and add your independent images.`);
    process.exit(1);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8")) as EvalManifest;
  const manifestDir = path.dirname(path.resolve(manifestPath));
  const seenHashes = new Map<string, string>();
  const results: CaseRawResult[] = [];

  console.log(`\n=== Running Independent E2E Benchmark (${manifest.cases.length} cases, No LLM) ===`);
  console.log(`Stage A = Image-Only (vitals=neutral, symptoms=false, context=false)`);
  console.log(`Stage B = Image + Clinical Cards (vitals/symptoms from manifest, zero waveform text)\n`);

  for (let i = 0; i < manifest.cases.length; i++) {
    const mc = manifest.cases[i];
    const absImg = path.isAbsolute(mc.image_path)
      ? mc.image_path
      : path.resolve(manifestDir, mc.image_path);
    if (!fs.existsSync(absImg)) {
      throw new Error(`Image not found for ${mc.case_id}: ${absImg}`);
    }
    const sha256 = crypto.createHash("sha256").update(fs.readFileSync(absImg)).digest("hex");
    if (seenHashes.has(sha256)) {
      console.warn(`[WARN] Duplicate image SHA-256: ${mc.case_id} matches ${seenHashes.get(sha256)}`);
    } else {
      seenHashes.set(sha256, mc.case_id);
    }

    const modalResp = replayById.get(mc.case_id) ?? (await callModalAnalyze(baseUrl, absImg));
    const stageA = evaluateStage(mc, modalResp, false);
    const stageB = evaluateStage(mc, modalResp, true);

    results.push({
      case_id: mc.case_id,
      cohort: mc.cohort,
      image_hash: `sha256:${sha256}`,
      ground_truth: mc.ground_truth,
      model_version: versionStr,
      model_desc: modelDesc,
      ood_accepted: !modalResp.invalid_ecg_image,
      invalid_reason: modalResp.invalid_reason || null,
      elapsed_sec: modalResp.elapsed_sec ?? null,
      lead_reversal_alert: Boolean(modalResp.lead_reversal_alert),
      ocr_measurements: modalResp.measurements || null,
      ai_intervals: modalResp.ai_intervals || null,
      raw_modal_diagnoses: modalResp.ai_diagnoses || [],
      stage_a: stageA,
      stage_b: stageB,
    });

    const aTag = mc.cohort === "CRITICAL" ? (stageA.was_critical_missed ? `MISS(${stageA.missed_reason})` : "HIT") : (stageA.false_critical_on_normal ? "FALSE_CRIT" : "OK");
    const bTag = mc.cohort === "CRITICAL" ? (stageB.was_critical_missed ? `MISS(${stageB.missed_reason})` : "HIT") : (stageB.false_critical_on_normal ? "FALSE_CRIT" : "OK");
    console.log(
      `[${i + 1}/${manifest.cases.length}] ${mc.case_id} (${mc.cohort} | ${mc.ground_truth.primary}) -> StageA: ${stageA.top1_code ?? "NONE"} [${aTag}] | StageB: ${stageB.top1_code ?? "NONE"} [${bTag}]`
    );
  }

  const summaryA = summarizeStage(results, "stage_a");
  const summaryB = summarizeStage(results, "stage_b");

  const payload = {
    generated_at: new Date().toISOString(),
    modal_endpoint: baseUrl,
    modal_health: health,
    dataset_name: manifest.dataset_name,
    leakage_attestation: manifest.leakage_attestation,
    stage_definitions: {
      stage_a: "Image-Only: Modal /analyze-ecg (AI + OCR + AI intervals) -> runHybridEcgDiagnosis with neutral vitals and all symptom/context flags false",
      stage_b: "Image + Clinical Cards: Same Modal output + manifest clinical_cards (vitals/symptoms/history only, no waveform text)",
    },
    summary_stage_a_image_only: summaryA,
    summary_stage_b_hybrid_cards: summaryB,
    cases: results,
  };

  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), "utf-8");

  console.log(`\n=== SUMMARY: STAGE A (IMAGE-ONLY) ===`);
  console.log(JSON.stringify(summaryA, null, 2));
  console.log(`\n=== SUMMARY: STAGE B (IMAGE + CLINICAL CARDS) ===`);
  console.log(JSON.stringify(summaryB, null, 2));
  console.log(`\nSaved raw per-case JSON & summaries to: ${outPath}`);
}

main().catch((err) => {
  console.error("[FATAL]", err);
  process.exit(1);
});
