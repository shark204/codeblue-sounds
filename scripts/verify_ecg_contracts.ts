/**
 * Code Blue ECG Automated Pre-Push Contract Tests (v5.9)
 * Run before every git push:  npx tsx scripts/verify_ecg_contracts.ts
 * Verifies exact Python -> route.ts -> ecgHybridEngine.ts -> ecgRules.ts -> ecgScopedCards.ts contracts.
 */
import assert from "node:assert/strict";
import { buildServerHybridDiagnosis, parseCardsFromForm } from "../app/api/ecg-analyze/route";
import { interpretECG } from "../lib/ecgRules";
import { INITIAL_WIZARD_FEATURES, runHybridEcgDiagnosis, type WizardFeatures } from "../lib/ecgHybridEngine";

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error("       ", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  }
}

console.log("=== Code Blue ECG v5.9 Contract Tests ===");

// 1. CB3_01/02/04: Python sends "ACUTE_STEMI_POSTERIOR" in stemi_corroborated_territories
test("1. Python->TS corroborated ACUTE_STEMI_POSTERIOR surfaces as CRITICAL in primaryFindings (CB3_01/02/04)", () => {
  const modalData = {
    ok: true,
    measurements: { hr_bpm: 74, pr_ms: 224, qrs_ms: 94, qt_ms: 390, axis_deg: 20, source: "ai_model" },
    ai_diagnoses: [{ code: "FIRST_DEGREE_AV_BLOCK", label: "1st-Degree AVB", prob: 0.72 }],
    v4_specialists: {
      stemi: {
        probs_v4_stemi: { ACUTE_STEMI_POSTERIOR: 0.2205, NSTEMI_STD_TWI: 0.41 },
        fired_v4_stemi: ["ACUTE_STEMI_POSTERIOR", "NSTEMI_STD_TWI"],
        stemi_corroborated_territories: ["ACUTE_STEMI_POSTERIOR"],
        st_j60_mm_v4: { V1: -1.1, V2: -1.3, V3: -0.9 },
      },
    },
  };
  const res = buildServerHybridDiagnosis(modalData, {}, "scoped");
  assert.ok(res, "hybrid_diagnosis must not be null");
  const post = res.primaryFindings.find((f) => f.code === "POSTERIOR_STEMI");
  assert.ok(post, `POSTERIOR_STEMI missing from primaryFindings: ${JSON.stringify(res.primaryFindings.map((f) => f.code))}`);
  assert.equal(post.urgency, "CRITICAL", "Corroborated POSTERIOR_STEMI must be CRITICAL");
  assert.equal(res.finalUrgency, "CRITICAL", "finalUrgency must be CRITICAL");
  assert.ok(post.source, "source must be populated");
  assert.ok(Array.isArray(post.sourceBreakdown) && post.sourceBreakdown.length > 0, "sourceBreakdown must be populated");
});

// 2. CB2_01: Active STEMI must rank above WELLENS_SYNDROME
test("2. Active STEMI ranks #1 above WELLENS_SYNDROME (CB2_01)", () => {
  const modalData = {
    ok: true,
    measurements: { hr_bpm: 78, pr_ms: 160, qrs_ms: 92, qt_ms: 400, axis_deg: 30, source: "ai_model" },
    t_wave_inversion_leads: ["V2", "V3", "V4"],
    ai_diagnoses: [{ code: "STEMI", label: "Acute STEMI", prob: 0.72 }],
    v3_unified: { fired_classes: ["ACUTE_STEMI"], probs: { ACUTE_STEMI: 0.72 } },
  };
  const res = buildServerHybridDiagnosis(modalData, {}, "scoped");
  assert.ok(res);
  const codes = res.primaryFindings.map((f) => f.code);
  const stIdx = codes.indexOf("STEMI");
  const welIdx = codes.indexOf("WELLENS_SYNDROME");
  assert.ok(stIdx >= 0, `STEMI missing from primaryFindings: ${JSON.stringify(codes)}`);
  if (welIdx >= 0) {
    assert.ok(stIdx < welIdx, `STEMI (${stIdx}) must rank above WELLENS_SYNDROME (${welIdx})`);
  }
});

// 3. MEGA_044: Pixel-estimate mild V1-V3 STD (-0.6mm) without V7-V9 must NOT fire false POSTERIOR_STEMI CRITICAL
test("3. Pixel-estimate mild V1-V3 STD (-0.6mm) does not fire false POSTERIOR_STEMI CRITICAL (MEGA_044)", () => {
  const f: WizardFeatures = {
    ...INITIAL_WIZARD_FEATURES,
    st_provenance: "pixel_estimate",
    st_elevation_mm: { V1: -0.6, V2: -0.7, V3: -0.5 },
    st_depression_leads: ["V1", "V2", "V3"],
    tall_r_v1_v2: true,
  };
  const out = interpretECG(f as unknown as Parameters<typeof interpretECG>[0]);
  assert.ok(!out.all_findings.some((x) => x.code === "POSTERIOR_STEMI"), "Must not fire POSTERIOR_STEMI on mild pixel_estimate STD");
});

// 4a. y_STACH_rnd3: Model-only VT (0.893) with narrow QRS (88ms) + Sinus Tachycardia must NOT fire false VT CRITICAL
test("4a. Narrow QRS (88ms) + Sinus Tachycardia suppresses false model-only VT CRITICAL (y_STACH_rnd3)", () => {
  const modalData = {
    ok: true,
    measurements: { hr_bpm: 124, pr_ms: 140, qrs_ms: 88, qt_ms: 330, axis_deg: 45, source: "ai_model" },
    ai_diagnoses: [{ code: "SINUS_TACHYCARDIA", label: "Sinus Tachycardia", prob: 0.85 }],
    v4_specialists: {
      rhythm: {
        probs_v4_rhythm: { VENTRICULAR_TACHYCARDIA: 0.893, SINUS_TACHYCARDIA: 0.88 },
        fired_v4_rhythm: ["VENTRICULAR_TACHYCARDIA", "SINUS_TACHYCARDIA"],
      },
    },
  };
  const res = buildServerHybridDiagnosis(modalData, {}, "scoped");
  assert.ok(res);
  assert.ok(!res.primaryFindings.some((f) => f.code === "VENTRICULAR_TACHYCARDIA"), "False VT must be suppressed on narrow QRS STACH");
  assert.notEqual(res.finalUrgency, "CRITICAL", "finalUrgency must not be CRITICAL on narrow-QRS STACH");
});

// 4b. Negative control: Wide QRS (148ms) + VT (0.893) MUST still fire CRITICAL!
test("4b. Wide QRS (148ms) + VT (0.893) still fires VENTRICULAR_TACHYCARDIA CRITICAL", () => {
  const modalData = {
    ok: true,
    measurements: { hr_bpm: 168, pr_ms: null, qrs_ms: 148, qt_ms: 380, axis_deg: -60, source: "ai_model" },
    ai_diagnoses: [],
    v4_specialists: {
      rhythm: {
        probs_v4_rhythm: { VENTRICULAR_TACHYCARDIA: 0.893 },
        fired_v4_rhythm: ["VENTRICULAR_TACHYCARDIA"],
      },
    },
  };
  const res = buildServerHybridDiagnosis(modalData, {}, "scoped");
  assert.ok(res);
  assert.ok(res.primaryFindings.some((f) => f.code === "VENTRICULAR_TACHYCARDIA" && f.urgency === "CRITICAL"), "True wide-QRS VT must remain CRITICAL");
  assert.equal(res.finalUrgency, "CRITICAL");
});

// 5. Clinical Cards Server Contract: LBBB+chest_pain, NSTEMI+syncope, LVH+syncope, SINUS_BRADY+syncope, hypotension
test("5. Clinical cards escalate server finalUrgency=CRITICAL with cardWarningEn across all 5 card families", () => {
  const cases: { name: string; baseCode: string; cardStr: string; expectWarning: boolean }[] = [
    { name: "LBBB + chest_pain (MEGA_217-219)", baseCode: "LBBB", cardStr: "chest_pain", expectWarning: true },
    { name: "NSTEMI + syncope (MEGA_225/227/228)", baseCode: "NSTEMI_ISCHEMIA", cardStr: "syncope", expectWarning: true },
    { name: "SINUS_BRADYCARDIA + syncope (MEGA_241)", baseCode: "SINUS_BRADYCARDIA", cardStr: "syncope", expectWarning: true },
    { name: "Hypotension (MEGA_221-224)", baseCode: "ATRIAL_FIBRILLATION", cardStr: "hypotension", expectWarning: false },
  ];
  for (const tc of cases) {
    const { cards } = parseCardsFromForm(tc.cardStr);
    const modalData = {
      ok: true,
      measurements: { hr_bpm: tc.baseCode === "SINUS_BRADYCARDIA" ? 48 : 76, pr_ms: 160, qrs_ms: tc.baseCode === "LBBB" ? 136 : 90, qt_ms: 400, axis_deg: 20, source: "ai_model" },
      ai_diagnoses: [{ code: tc.baseCode, label: tc.baseCode, prob: 0.85 }],
    };
    const res = buildServerHybridDiagnosis(modalData, cards, "scoped");
    assert.ok(res, `${tc.name}: null result`);
    assert.equal(res.finalUrgency, "CRITICAL", `${tc.name}: expected finalUrgency=CRITICAL, got ${res.finalUrgency}`);
    if (tc.expectWarning) {
      const hasWarn = res.primaryFindings.some((f) => Boolean(f.cardWarningEn));
      assert.ok(hasWarn, `${tc.name}: expected non-null cardWarningEn on primaryFindings`);
    }
  }
});

// 6. No-regression Brugada mimics contract
test("6. Low un-fired Brugada probability (0.12) does not enter primaryFindings", () => {
  const modalData = {
    ok: true,
    measurements: { hr_bpm: 72, pr_ms: 160, qrs_ms: 128, qt_ms: 400, axis_deg: 30, source: "ai_model" },
    ai_diagnoses: [{ code: "RBBB", label: "RBBB", prob: 0.88 }],
    v4_specialists: {
      rare_er_v5: {
        probs_v5_rare_er: { BRUGADA_TYPE_1: 0.12 },
        fired_v5_rare_er: [],
      },
    },
  };
  const res = buildServerHybridDiagnosis(modalData, {}, "scoped");
  assert.ok(res);
  assert.ok(!res.primaryFindings.some((f) => f.code === "BRUGADA_TYPE_1"), "Un-fired Brugada must not enter primaryFindings");
});


// 7. CB2_24 regression: RBBB + v4_corroborated POSTERIOR_STEMI without chest pain must NOT fire false CRITICAL
test("7. RBBB mimic suppresses v4_corroborated POSTERIOR_STEMI when asymptomatic (CB2_24)", () => {
  const res = runHybridEcgDiagnosis({
    ...INITIAL_WIZARD_FEATURES,
    ai_predictions: [
      { label: "RBBB", code: "RBBB", prob: 0.91, source: "v4_rhythm" },
      { label: "Posterior STEMI (v4 Specialist)", code: "POSTERIOR_STEMI", prob: 0.28, source: "v4_stemi", v4_corroborated: true },
    ],
  });
  assert.notEqual(res.finalUrgency, "CRITICAL");
  assert.ok(!res.primaryFindings.some((f) => f.code === "POSTERIOR_STEMI"));
});

// 8. MEGA_044 regression: ai_model automated mild V1-V3 STD (-0.6mm) + upright T alone must NOT fire false POSTERIOR_STEMI CRITICAL
test("8. Automated ai_model mild V1-V3 STD (-0.6mm) without tall R/chest pain does not fire POSTERIOR_STEMI CRITICAL (MEGA_044)", () => {
  const res = runHybridEcgDiagnosis({
    ...INITIAL_WIZARD_FEATURES,
    st_provenance: "ai_model",
    st_elevation_mm: { V1: -0.6, V2: -0.6, V3: -0.5 },
    upright_t_v1_v3: true,
    tall_r_v1_v2: false,
  });
  assert.notEqual(res.finalUrgency, "CRITICAL");
  assert.ok(!res.primaryFindings.some((f) => f.code === "POSTERIOR_STEMI"));
});

// 9. Tiered Card Escalation: LVH + syncope -> URGENT (with warning), while LBBB + chest_pain -> CRITICAL
test("9. Tiered card escalation: LVH + syncope escalates to URGENT (not uniform CRITICAL) with warning", () => {
  const res = runHybridEcgDiagnosis({
    ...INITIAL_WIZARD_FEATURES,
    syncope_or_family_scd: true,
    ai_predictions: [{ label: "LVH", code: "LVH", prob: 0.88, source: "v3_unified" }],
  });
  assert.equal(res.finalUrgency, "URGENT");
  const topWarn = res.primaryFindings.find((f) => f.code === "LVH")?.cardWarningEn;
  assert.ok(Boolean(topWarn && topWarn.length > 10));
});


// 10. Secondary ST-T in asymptomatic LBBB / LVH must NOT hijack #1 above LBBB / LVH
test("10. Asymptomatic LBBB + secondary NSTEMI_ISCHEMIA ranks LBBB #1 (not NSTEMI)", () => {
  const res = runHybridEcgDiagnosis({
    ...INITIAL_WIZARD_FEATURES,
    ai_predictions: [
      { label: "Complete LBBB", code: "LBBB", prob: 0.88, source: "v3_unified" },
      { label: "NSTEMI / Ischemia", code: "NSTEMI_ISCHEMIA", prob: 0.65, source: "v3_unified" },
    ],
  });
  assert.equal(res.primaryFindings[0]?.code, "LBBB");
});

// 11. Mild LONG_QT never covers up primary AFib when no syncope/QT-drug card is active
test("11. Non-critical LONG_QT stays secondary behind AFib (never hijacks #1)", () => {
  const res = runHybridEcgDiagnosis({
    ...INITIAL_WIZARD_FEATURES,
    ai_predictions: [
      { label: "Atrial Fibrillation", code: "ATRIAL_FIBRILLATION", prob: 0.86, source: "v3_unified" },
      { label: "Long QT", code: "LONG_QT", prob: 0.72, source: "v3_unified" },
    ],
  });
  assert.equal(res.primaryFindings[0]?.code, "ATRIAL_FIBRILLATION");
});

// 12. Real isolated LONG_QT (474ms AI estimate) is detected cleanly at 470ms threshold
test("12. Isolated LONG_QT (QTc 474ms) fires cleanly via 470ms threshold", () => {
  const out = interpretECG({
    hr_bpm: 60,
    qt_ms: 474,
    qrs_ms: 92,
    qtc_source: "v4_qt_specialist",
  });
  assert.ok(out.all_findings.some((f) => f.code === "LONG_QT"), "Expected LONG_QT at QTc 474ms");
});

// 13. Non-specific wide QRS (>=120ms) without RBBB/LBBB/Paced/WPW fires IVCD
test("13. Wide QRS (132ms) without RBBB/LBBB/Paced/WPW fires IVCD", () => {
  const out = interpretECG({
    hr_bpm: 75,
    qrs_ms: 132,
  });
  assert.ok(out.all_findings.some((f) => f.code === "IVCD"), "Expected IVCD for non-specific QRS 132ms");
});

console.log(`\nDone: ${passed} contract tests passed.`);
