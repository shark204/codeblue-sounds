import assert from "node:assert/strict";
import { getHeartRhythmForEcgCode } from "../lib/ecgSoundMap";
import { analyzeGrayscalePixels } from "../lib/ecgImageQuality";
import { computeSerialEcgDelta } from "../lib/ecgSerialDelta";
import { buildClinicalHandoffText, buildSerialDeltaHandoffText } from "../lib/ecgReportSlide";
import { INITIAL_WIZARD_FEATURES, runHybridEcgDiagnosis, type HybridDiagnosisResult } from "../lib/ecgHybridEngine";

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    throw err;
  }
}

function makeMockResult(
  urgency: HybridDiagnosisResult["finalUrgency"],
  findings: { code: string; name_en: string; name_ar: string; urgency: string }[],
  cardWarningEn?: string,
): HybridDiagnosisResult {
  return {
    finalUrgency: urgency,
    rulesResult: { measurements: { qtc_primary_ms: 492 } },
    primaryFindings: findings.map((f, idx) => ({
      ...f,
      explanation_en: "",
      explanation_ar: "",
      immediate_action_en: "",
      immediate_action_ar: "",
      source: "ai_model",
      fusionConfidence: 0.9,
      concordanceLevel: "strong",
      isConfirmed: true,
      ...(idx === 0 && cardWarningEn ? { cardWarningEn } : {}),
    })) as unknown as HybridDiagnosisResult["primaryFindings"],
  } as unknown as HybridDiagnosisResult;
}

console.log("=== Code Blue ECG v5.10 Feature Tests ===");

// 1. ECG -> Heart Sound 1-to-1 Mapper
test("1. ecgSoundMap maps exact rhythms (primary & secondary) and excludes non-rhythm findings", () => {
  assert.equal(getHeartRhythmForEcgCode("ATRIAL_FIBRILLATION")?.rhythmId, "atrial_fibrillation");
  assert.equal(getHeartRhythmForEcgCode("COMPLETE_HEART_BLOCK")?.rhythmId, "av_block_3");
  assert.equal(getHeartRhythmForEcgCode("VENTRICULAR_TACHYCARDIA")?.rhythmId, "ventricular_tachycardia");
  assert.equal(getHeartRhythmForEcgCode("PVC_BIGEMINY")?.rhythmId, "premature_ventricular");
  assert.equal(getHeartRhythmForEcgCode("SINUS_TACHYCARDIA")?.rhythmId, "sinus_tachycardia");
  assert.equal(getHeartRhythmForEcgCode("STEMI"), null);
  assert.equal(getHeartRhythmForEcgCode("LVH"), null);
  assert.equal(getHeartRhythmForEcgCode("BRUGADA_TYPE_1"), null);
});

// 2. Client-Side Image Quality Gate
test("2a. Quality Gate hard-blocks tiny unreadable images (<250px)", () => {
  const flat = new Uint8Array(64 * 64).fill(128);
  const rep = analyzeGrayscalePixels(flat, 64, 64, 200, 180);
  assert.equal(rep.hardBlocked, true);
  assert.ok(rep.warnings.some((w) => w.code === "TOO_SMALL_HARD_BLOCK"));
});

test("2b. Quality Gate issues soft warnings (not hard block) for blurry or glared photos", () => {
  const flatBright = new Uint8Array(100 * 100).fill(252);
  const rep = analyzeGrayscalePixels(flatBright, 100, 100, 1200, 900);
  assert.equal(rep.hardBlocked, false);
  assert.equal(rep.ok, false);
  assert.ok(rep.warnings.some((w) => w.code === "BLURRY"));
  assert.ok(rep.warnings.some((w) => w.code === "GLARE_OVEREXPOSED"));
});

test("2c. Quality Gate passes crisp high-res ECG grid image cleanly", () => {
  const w = 100;
  const h = 80;
  const sharp = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Simulate sharp ECG grid + dark waveform lines on light paper
      sharp[y * w + x] = x % 5 === 0 || y % 5 === 0 ? 180 : (x + y) % 13 === 0 ? 40 : 230;
    }
  }
  const rep = analyzeGrayscalePixels(sharp, w, h, 1400, 1000);
  assert.equal(rep.hardBlocked, false);
  assert.equal(rep.ok, true);
  assert.equal(rep.warnings.length, 0);
});

// 3. Export Result Handoff Text
test("3. buildClinicalHandoffText reflects escalated finalUrgency, cardWarning, and provenance", () => {
  const res = makeMockResult(
    "CRITICAL",
    [
      { code: "LBBB", name_en: "Left Bundle Branch Block", name_ar: "إحصار الحزمة اليسرى", urgency: "URGENT" },
      { code: "SINUS_TACHYCARDIA", name_en: "Sinus Tachycardia", name_ar: "تسارع جيبي", urgency: "ABNORMAL" },
    ],
    "New LBBB with chest pain is a STEMI equivalent — activate cath lab evaluation.",
  );
  const txt = buildClinicalHandoffText({
    result: res,
    isAr: false,
    aiIntervals: { hr_bpm: 112, pr_ms: 168, qrs_ms: 142, qt_ms: 360, axis_deg: -15 },
    measurementProvenance: { hr_bpm: { value: 112, source: "device_ocr" } },
    qtcSource: "printed_header",
  });
  assert.ok(txt.includes("*CRITICAL*"));
  assert.ok(txt.includes("STEMI equivalent"));
  assert.ok(txt.includes("Left Bundle Branch Block"));
  assert.ok(txt.includes("Sinus Tachycardia"));
  assert.ok(txt.includes("Printed/Hybrid"));
});

// 4. Serial ECG Delta Engine
test("4a. Serial Delta detects CRITICAL_EVOLUTION on NSR -> Anterior STEMI", () => {
  const base = {
    result: makeMockResult("NORMAL", [{ code: "NORMAL_SINUS_RHYTHM", name_en: "Normal Sinus Rhythm", name_ar: "طبيعي", urgency: "NORMAL" }]),
    measurements: { hr_bpm: 74, pr_ms: 160, qrs_ms: 88, qt_ms: 380, qtc_ms: 422, axis_deg: 45, st_provenance: "ai_model", per_lead_st_mm: { V2: 0.2, V3: 0.3 } },
  };
  const fup = {
    result: makeMockResult("CRITICAL", [{ code: "STEMI", name_en: "Acute Anterior STEMI", name_ar: "جلطة أمامية حادة", urgency: "CRITICAL" }]),
    measurements: { hr_bpm: 106, pr_ms: 162, qrs_ms: 92, qt_ms: 360, qtc_ms: 478, axis_deg: 42, st_provenance: "ai_model", per_lead_st_mm: { V2: 2.1, V3: 2.4 } },
  };
  const delta = computeSerialEcgDelta(base, fup);
  assert.equal(delta.verdict, "CRITICAL_EVOLUTION");
  assert.equal(delta.urgencyShift, "ESCALATED_CRITICAL");
  assert.equal(delta.stDeltaReliable, true);
  assert.ok(delta.clinicalAlerts.some((a) => a.code === "NEW_ACUTE_ISCHEMIA"));
  assert.ok(delta.clinicalAlerts.some((a) => a.code === "DYNAMIC_ST_ELEVATION_DELTA"));
  const handoff = buildSerialDeltaHandoffText(delta, "10:00", "10:25", false);
  assert.ok(handoff.includes("NORMAL -> CRITICAL"));
});

test("4b. Serial Delta detects CRITICAL_EVOLUTION on QTc crossing >= 500ms & disables ΔST on pixel_estimate", () => {
  const base = {
    result: makeMockResult("ABNORMAL", [{ code: "SINUS_BRADYCARDIA", name_en: "Sinus Bradycardia", name_ar: "بطء جيبي", urgency: "ABNORMAL" }]),
    measurements: { hr_bpm: 56, pr_ms: 170, qrs_ms: 90, qt_ms: 455, qtc_ms: 440, axis_deg: 30, st_provenance: "pixel_estimate", per_lead_st_mm: { V2: 0.1 } },
  };
  const fup = {
    result: makeMockResult("URGENT", [{ code: "LONG_QT", name_en: "Prolonged QTc", name_ar: "إطالة QTc", urgency: "URGENT" }]),
    measurements: { hr_bpm: 54, pr_ms: 172, qrs_ms: 92, qt_ms: 540, qtc_ms: 512, axis_deg: 30, st_provenance: "pixel_estimate", per_lead_st_mm: { V2: 1.5 } },
  };
  const delta = computeSerialEcgDelta(base, fup);
  assert.equal(delta.verdict, "CRITICAL_EVOLUTION");
  assert.equal(delta.stDeltaReliable, false);
  assert.equal(delta.significantLeadStDeltas.length, 0);
  assert.ok(delta.clinicalAlerts.some((a) => a.code === "QTC_PROLONGATION_SHIFT"));
});

test("4c. Serial Delta detects IMPROVEMENT on STEMI resolution", () => {
  const base = {
    result: makeMockResult("CRITICAL", [{ code: "STEMI", name_en: "Acute STEMI", name_ar: "جلطة حادة", urgency: "CRITICAL" }]),
    measurements: { hr_bpm: 98, pr_ms: 160, qrs_ms: 90, qt_ms: 360, qtc_ms: 460, axis_deg: 40 },
  };
  const fup = {
    result: makeMockResult("NORMAL", [{ code: "NORMAL_SINUS_RHYTHM", name_en: "Normal Sinus Rhythm", name_ar: "طبيعي", urgency: "NORMAL" }]),
    measurements: { hr_bpm: 78, pr_ms: 160, qrs_ms: 90, qt_ms: 380, qtc_ms: 433, axis_deg: 40 },
  };
  const delta = computeSerialEcgDelta(base, fup);
  assert.equal(delta.verdict, "IMPROVEMENT");
  assert.equal(delta.urgencyShift, "DEESCALATED");
  assert.ok(delta.clinicalAlerts.some((a) => a.code === "ISCHEMIA_RESOLUTION"));
});


// 5. Clinical Pitfalls root-cause regression: AFib + RBBB must NEVER show athlete nocturnal pacemaker trap
test("5. Clinical Pitfalls never leaks athlete nocturnal pacemaker trap on AFib + RBBB", () => {
  const res = runHybridEcgDiagnosis({
    ...INITIAL_WIZARD_FEATURES,
    ai_predictions: [
      { label: "Atrial Fibrillation", code: "ATRIAL_FIBRILLATION", prob: 0.92, source: "v3_unified" },
      { label: "Right Bundle Branch Block", code: "RBBB", prob: 0.85, source: "v3_unified" },
    ],
  });
  const traps = (res.aggregatedPitfalls || []).map((p) => `${p.trap} ${p.why_it_misleads}`).join(" ");
  assert.ok(!/nocturnal|athlete/i.test(traps), `Unexpected athlete/nocturnal trap leaked: ${traps}`);
});

// 6. Single-lead strip (1100x180) must NOT be hard-blocked by Client-Side Quality Gate
test("6. Quality Gate accepts wide/short single-lead rhythm strips (1100x180) without hard block", () => {
  const w = 160;
  const h = 40;
  const sharp = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      sharp[y * w + x] = (x % 8 === 0 || y % 8 === 0) ? 40 : 210;
    }
  }
  const rep = analyzeGrayscalePixels(sharp, w, h, 1100, 180, "single_lead");
  assert.equal(rep.hardBlocked, false);
  assert.ok(!rep.warnings.some((x) => x.code === "TOO_SMALL_HARD_BLOCK" || x.code === "EXTREME_ASPECT"));
});

console.log(`\nDone: ${passed} v5.10 feature tests passed.`);
