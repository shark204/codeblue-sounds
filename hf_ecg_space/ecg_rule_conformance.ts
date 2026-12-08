/**
 * Rule conformance suite for the diagnoses the live scorecard failed on for rule reasons.
 *
 * Each case supplies the evidence a diagnosis needs and states which codes must appear (positives)
 * or must not appear (negatives). Where the scorecard publishes the record's numbers, the case uses
 * those exact numbers (HR/PR/QRS/QTc/axis) and is labelled with the record id; the morphology the
 * scorecard does not publish (per-lead ST values, T-wave inversions, ectopy pattern, AI class
 * probabilities) is supplied by the case, because the scorecard carries only the five numbers.
 *
 * Usage:
 *   npx tsx hf_ecg_space/ecg_rule_conformance.ts [out.json]
 */
import fs from "node:fs";
import { INITIAL_WIZARD_FEATURES, runHybridEcgDiagnosis, type WizardFeatures } from "@/lib/ecgHybridEngine";
import { qtFromQtc } from "./scorecard_replay";

export interface ConformanceCase {
  diag: string;
  kind: "pos" | "neg";
  id: string;
  note: string;
  /** Codes that must be present (pos) or absent (neg). */
  expect: string[];
  features: Partial<WizardFeatures>;
}

const f = (o: Partial<WizardFeatures>): WizardFeatures => ({ ...INITIAL_WIZARD_FEATURES, sex: "unknown", ...o });

/** Scorecard record -> features, using the scorecard's own numbers. */
const rec = (
  hr: number | null,
  pr: number | null,
  qrs: number | null,
  qtc: number | null,
  axis: number | null,
  extra: Partial<WizardFeatures> = {}
): Partial<WizardFeatures> => ({
  hr_bpm: hr,
  pr_ms: pr,
  qrs_ms: qrs,
  qt_ms: qtc != null && hr != null ? qtFromQtc(qtc, hr, qrs) : null,
  qtc_hr_bpm: hr,
  qtc_qrs_ms: qrs,
  qtc_source: "ai_intervals",
  qtc_ai_unreliable: qrs != null && qrs >= 120,
  axis_deg: axis,
  ...extra,
});

const FLUTTER_280 = { sawtooth_flutter: true };

export const CASES: ConformanceCase[] = [
  // ---------------- 1. BIGU ----------------
  {
    diag: "BIGU", kind: "pos", id: "bigeminy-pattern",
    note: "Rhythm strip reports bigeminy with wide ectopic beats",
    expect: ["PVC_BIGEMINY"],
    features: rec(78, 160, 100, 420, 30, { ectopy_pattern: "bigeminy", premature_beats_wide: true }),
  },
  {
    diag: "BIGU", kind: "neg", id: "00018",
    note: "scorecard negative: atrial flutter 136 bpm, no ectopy reported",
    expect: ["PVC_BIGEMINY", "VENTRICULAR_ECTOPY", "ATRIAL_ECTOPY"],
    features: rec(136, 290, 100, 467, -30, FLUTTER_280),
  },
  {
    diag: "BIGU", kind: "neg", id: "00030",
    note: "scorecard negative: LVH, 64 bpm, no ectopy reported",
    expect: ["PVC_BIGEMINY", "VENTRICULAR_ECTOPY", "ATRIAL_ECTOPY"],
    features: rec(64, 160, 130, 423, 22),
  },
  {
    diag: "BIGU", kind: "neg", id: "00034",
    note: "scorecard negative: atrial flutter 133 bpm, no ectopy reported",
    expect: ["PVC_BIGEMINY", "VENTRICULAR_ECTOPY", "ATRIAL_ECTOPY"],
    features: rec(133, null, 90, 492, -23, FLUTTER_280),
  },

  // ---------------- 2. RVH ----------------
  {
    diag: "RVH", kind: "pos", id: "rvh-rad-strain",
    note: "Right axis 118 with T-wave inversion in V1-V3 (right ventricular strain)",
    expect: ["RVH"],
    features: rec(80, 160, 95, 430, 118, { t_wave_inversion_leads: ["V1", "V2", "V3"] }),
  },
  {
    diag: "RVH", kind: "pos", id: "rvh-dominant-r-v1",
    note: "Dominant R in V1 (R/S 1.4) with right axis 105",
    expect: ["RVH"],
    features: rec(78, 170, 95, 425, 105, { v1_r_to_s_ratio: 1.4, r_v1_mm: 9 }),
  },
  {
    diag: "RVH", kind: "neg", id: "01299",
    note: "scorecard negative: PSVT 143 bpm, right axis 114, no right precordial strain",
    expect: ["RVH"],
    features: rec(143, 210, 80, 478, 114),
  },
  {
    diag: "RVH", kind: "neg", id: "03925",
    note: "scorecard negative: LVH/LPFB, axis 107, no right precordial strain",
    expect: ["RVH"],
    features: rec(97, 180, 90, 419, 107, { t_wave_inversion_leads: ["I", "aVL", "V5", "V6"] }),
  },
  {
    diag: "RVH", kind: "neg", id: "04117",
    note: "scorecard negative: atrial fibrillation 136 bpm, axis 90",
    expect: ["RVH"],
    features: rec(136, null, 80, 422, 90, { fibrillatory_waves: true }),
  },

  // ---------------- 3. 2AVB ----------------
  {
    diag: "2AVB", kind: "pos", id: "pr-284-2to1",
    note: "PR 284 ms with a P:QRS ratio of 2:1 (a dropped QRS every second P wave)",
    expect: ["HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "SECOND_DEGREE_AV_BLOCK", "MOBITZ_I_AV_BLOCK", "MOBITZ_II_AV_BLOCK"],
    features: rec(62, 284, 95, 430, 20, { p_qrs_ratio: 2 }),
  },
  {
    diag: "2AVB", kind: "pos", id: "pr-210-mobitz2",
    note: "PR 210 ms with constant PR before a non-conducted P wave (Mobitz II)",
    expect: ["MOBITZ_II_AV_BLOCK", "SECOND_DEGREE_AV_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "MOBITZ_I_AV_BLOCK"],
    features: rec(58, 210, 90, 440, 10, { nonconducted_p_waves: true, pr_constant_before_drop: true, max_rr_ratio: 2.0 }),
  },
  {
    diag: "2AVB", kind: "neg", id: "00018",
    note: "scorecard negative: atrial flutter 136 bpm with PR 290 (pauses belong to the flutter)",
    expect: ["SECOND_DEGREE_AV_BLOCK", "MOBITZ_I_AV_BLOCK", "MOBITZ_II_AV_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK"],
    features: rec(136, 290, 100, 467, -30, { ...FLUTTER_280, max_rr_ratio: 2.0 }),
  },
  {
    diag: "2AVB", kind: "neg", id: "00186",
    note: "scorecard negative: PR 200 ms, sinus 48 bpm, no dropped beat",
    expect: ["SECOND_DEGREE_AV_BLOCK", "MOBITZ_I_AV_BLOCK", "MOBITZ_II_AV_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK"],
    features: rec(48, 200, 90, 419, 13),
  },
  {
    diag: "2AVB", kind: "neg", id: "00320",
    note: "scorecard negative: PR 200 ms, 55 bpm, no dropped beat",
    expect: ["SECOND_DEGREE_AV_BLOCK", "MOBITZ_I_AV_BLOCK", "MOBITZ_II_AV_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK"],
    features: rec(55, 200, 100, 457, -30),
  },

  // ---------------- 4. 3AVB ----------------
  {
    diag: "3AVB", kind: "pos", id: "pr-309-dissociation",
    note: "PR 309 ms, atrial rate 84 with a regular ventricular escape at 42 (AV dissociation)",
    expect: ["COMPLETE_HEART_BLOCK"],
    features: rec(42, 309, 100, 470, 15, { av_dissociation: true, atrial_rate_bpm: 84, rr_cv: 0.03 }),
  },
  {
    diag: "3AVB", kind: "pos", id: "pr-210-dissociation-72",
    note: "PR 210 ms with AV dissociation and a junctional escape at 72 bpm (complete block above 60 bpm)",
    expect: ["COMPLETE_HEART_BLOCK"],
    features: rec(72, 210, 95, 450, 20, { av_dissociation: true, atrial_rate_bpm: 96, rr_cv: 0.04 }),
  },
  {
    diag: "3AVB", kind: "neg", id: "00018",
    note: "scorecard negative: atrial flutter, atria and ventricles not independent",
    expect: ["COMPLETE_HEART_BLOCK"],
    features: rec(136, 290, 100, 467, -30, FLUTTER_280),
  },
  {
    diag: "3AVB", kind: "neg", id: "00186",
    note: "scorecard negative: sinus 48 bpm with PR 200",
    expect: ["COMPLETE_HEART_BLOCK"],
    features: rec(48, 200, 90, 419, 13),
  },
  {
    diag: "3AVB", kind: "neg", id: "00320",
    note: "scorecard negative: 55 bpm with PR 200",
    expect: ["COMPLETE_HEART_BLOCK"],
    features: rec(55, 200, 100, 457, -30),
  },

  // ---------------- 5. IPLMI ----------------
  {
    diag: "IPLMI", kind: "pos", id: "inferoposterolateral",
    note: "STE II/III/aVF + V5/V6 with mirror STD in V1-V3",
    expect: ["INFERIOR_POSTEROLATERAL_MI", "INFERIOR_POSTERIOR_MI"],
    features: rec(88, 170, 95, 440, 30, {
      st_elevation_mm: { II: 2, III: 3, aVF: 2, V5: 1.5, V6: 1.5 },
      st_depression_leads: ["V1", "V2", "V3"],
    }),
  },
  {
    diag: "IPLMI", kind: "neg", id: "00102",
    note: "scorecard negative: anterolateral ischemia pattern, no inferior elevation",
    expect: ["INFERIOR_POSTEROLATERAL_MI", "INFERIOR_POSTERIOR_MI"],
    features: rec(82, 230, 90, 421, 14, {
      st_depression_leads: ["I", "aVL", "V5", "V6"],
      st_elevation_mm: { I: -2, aVL: -2, V5: -2, V6: -2 },
    }),
  },
  {
    diag: "IPLMI", kind: "neg", id: "00186",
    note: "scorecard negative: 48 bpm, no ST data",
    expect: ["INFERIOR_POSTEROLATERAL_MI", "INFERIOR_POSTERIOR_MI"],
    features: rec(48, 200, 90, 419, 13),
  },
  {
    diag: "IPLMI", kind: "neg", id: "01445",
    note: "scorecard negative: 65 bpm, no ST data",
    expect: ["INFERIOR_POSTEROLATERAL_MI", "INFERIOR_POSTERIOR_MI"],
    features: rec(65, 170, 100, 416, 9),
  },

  // ---------------- 6. IPMI ----------------
  {
    diag: "IPMI", kind: "pos", id: "inferoposterior",
    note: "STE II/III/aVF with mirror STD in V1-V2",
    expect: ["INFERIOR_POSTERIOR_MI", "INFERIOR_POSTEROLATERAL_MI"],
    features: rec(90, 170, 95, 440, 40, {
      st_elevation_mm: { II: 2, III: 2.5, aVF: 2 },
      st_depression_leads: ["V1", "V2"],
    }),
  },
  {
    diag: "IPMI", kind: "neg", id: "00102",
    note: "scorecard negative: anterolateral ischemia, no inferior elevation",
    expect: ["INFERIOR_POSTERIOR_MI", "INFERIOR_POSTEROLATERAL_MI"],
    features: rec(82, 230, 90, 421, 14, {
      st_depression_leads: ["I", "aVL", "V5", "V6"],
      st_elevation_mm: { I: -2, aVL: -2, V5: -2, V6: -2 },
    }),
  },
  {
    diag: "IPMI", kind: "neg", id: "00186",
    note: "scorecard negative: 48 bpm, no ST data",
    expect: ["INFERIOR_POSTERIOR_MI", "INFERIOR_POSTEROLATERAL_MI"],
    features: rec(48, 200, 90, 419, 13),
  },
  {
    diag: "IPMI", kind: "neg", id: "01445",
    note: "scorecard negative: 65 bpm, no ST data",
    expect: ["INFERIOR_POSTERIOR_MI", "INFERIOR_POSTEROLATERAL_MI"],
    features: rec(65, 170, 100, 416, 9),
  },

  // ---------------- 7. PMI ----------------
  {
    diag: "PMI", kind: "pos", id: "posterior-mirror",
    note: "STD 2 mm in V1-V3 with a tall R in V1 (posterior mirror), no inferior elevation",
    expect: ["POSTERIOR_STEMI"],
    features: rec(85, 170, 95, 440, 10, {
      st_elevation_mm: { V1: -2, V2: -2, V3: -1.5 },
      tall_r_v1_v2: true,
    }),
  },
  {
    diag: "PMI", kind: "neg", id: "00102",
    note: "scorecard negative: lateral ischemia, no posterior mirror",
    expect: ["POSTERIOR_STEMI"],
    features: rec(82, 230, 90, 421, 14, {
      st_depression_leads: ["I", "aVL", "V5", "V6"],
      st_elevation_mm: { I: -2, aVL: -2, V5: -2, V6: -2 },
    }),
  },
  {
    diag: "PMI", kind: "neg", id: "00186",
    note: "scorecard negative: 48 bpm, no ST data",
    expect: ["POSTERIOR_STEMI"],
    features: rec(48, 200, 90, 419, 13),
  },
  {
    diag: "PMI", kind: "neg", id: "01445",
    note: "scorecard negative: 65 bpm, no ST data",
    expect: ["POSTERIOR_STEMI"],
    features: rec(65, 170, 100, 416, 9),
  },

  // ---------------- 8. LVH ----------------
  {
    diag: "LVH", kind: "pos", id: "qrs-130-combined-class",
    note: "QRS 130 with the combined hypertrophy class and no right-sided evidence",
    expect: ["LVH", "LVH_RVH", "LVH_VOLTAGE"],
    features: rec(64, 160, 130, 423, 22, { ai_predictions: [{ label: "LVH_RVH", code: "LVH_RVH", prob: 0.42, uncertainty: 0.1 }] }),
  },
  {
    diag: "LVH", kind: "pos", id: "voltage-sokolow",
    note: "Sokolow-Lyon 38 mm supplied by the voltage extractor",
    expect: ["LVH"],
    features: rec(70, 170, 95, 430, 15, { s_v1_mm: 20, r_v5_mm: 18 }),
  },
  {
    diag: "LVH", kind: "pos", id: "qrs-80-lateral-strain",
    note: "Lateral strain with the combined class, QRS 80",
    expect: ["LVH", "LVH_RVH"],
    features: rec(66, 170, 80, 430, 10, {
      ai_predictions: [{ label: "LVH_RVH", code: "LVH_RVH", prob: 0.35, uncertainty: 0.1 }],
      t_wave_inversion_leads: ["I", "aVL", "V5", "V6"],
    }),
  },
  {
    diag: "LVH", kind: "neg", id: "05179",
    note: "scorecard negative: QRS 90, axis 49, no hypertrophy class, no voltage",
    expect: ["LVH", "LVH_RVH", "LVH_VOLTAGE"],
    features: rec(85, 170, 90, 451, 49),
  },
  {
    diag: "LVH", kind: "neg", id: "07572",
    note: "scorecard negative: QRS 100, axis -13, no hypertrophy class",
    expect: ["LVH", "LVH_RVH", "LVH_VOLTAGE"],
    features: rec(57, 170, 100, 359, -13),
  },

  // ---------------- 9. PAC ----------------
  {
    diag: "PAC", kind: "pos", id: "frequent-narrow-ectopy",
    note: "Frequent premature beats with narrow QRS (atrial origin)",
    expect: ["ATRIAL_ECTOPY"],
    features: rec(74, 160, 90, 430, 20, { ectopy_pattern: "frequent", premature_beats_wide: false }),
  },
  {
    diag: "PAC", kind: "neg", id: "04478",
    note: "scorecard negative: no ectopy reported",
    expect: ["ATRIAL_ECTOPY"],
    features: rec(75, 161, 90, 414, -22),
  },
  {
    diag: "PAC", kind: "neg", id: "03500",
    note: "scorecard negative: no ectopy reported",
    expect: ["ATRIAL_ECTOPY"],
    features: rec(74, 130, 90, 432, 34),
  },

  // ---------------- 10. PVC ----------------
  {
    diag: "PVC", kind: "pos", id: "frequent-wide-ectopy",
    note: "Frequent premature beats with wide QRS (ventricular origin)",
    expect: ["VENTRICULAR_ECTOPY", "PVC_BIGEMINY"],
    features: rec(75, 160, 90, 430, 20, { ectopy_pattern: "frequent", premature_beats_wide: true }),
  },
  {
    diag: "PVC", kind: "neg", id: "04478",
    note: "scorecard negative: no ectopy reported",
    expect: ["VENTRICULAR_ECTOPY", "PVC_BIGEMINY"],
    features: rec(75, 161, 90, 414, -22),
  },
  {
    diag: "PVC", kind: "neg", id: "04595",
    note: "scorecard negative: no ectopy reported",
    expect: ["VENTRICULAR_ECTOPY", "PVC_BIGEMINY"],
    features: rec(79, 193, 90, 447, 18),
  },

  // ---------------- 11-15. INJ* ----------------
  {
    diag: "INJAL", kind: "pos", id: "anterolateral-ischemia",
    note: "Marked STD in I/aVL/V5/V6 with T-wave inversion",
    expect: ["NSTEMI_ISCHEMIA"],
    features: rec(88, 170, 95, 440, 10, {
      st_elevation_mm: { I: -2, aVL: -2, V5: -2, V6: -2 },
      t_wave_inversion_leads: ["V5", "V6"],
    }),
  },
  {
    diag: "INJAS", kind: "pos", id: "anteroseptal-ischemia",
    note: "Marked STD in V2-V4 with T-wave inversion in V4-V5",
    expect: ["NSTEMI_ISCHEMIA"],
    features: rec(86, 170, 95, 440, 20, {
      st_elevation_mm: { V2: -2, V3: -2, V4: -2 },
      t_wave_inversion_leads: ["V4", "V5"],
    }),
  },
  {
    diag: "INJIL", kind: "pos", id: "inferolateral-ischemia",
    note: "Marked STD in II/III/aVF/V5/V6 with T-wave inversion",
    expect: ["NSTEMI_ISCHEMIA"],
    features: rec(84, 170, 95, 440, 30, {
      st_elevation_mm: { II: -2, III: -2, aVF: -2, V5: -1.5, V6: -1.5 },
      t_wave_inversion_leads: ["III", "aVF"],
    }),
  },
  {
    diag: "INJIN", kind: "pos", id: "inferior-ischemia",
    note: "Marked STD in II/III/aVF with T-wave inversion",
    expect: ["NSTEMI_ISCHEMIA"],
    features: rec(82, 170, 95, 440, 45, {
      st_elevation_mm: { II: -2, III: -2, aVF: -2 },
      t_wave_inversion_leads: ["II", "III"],
    }),
  },
  {
    diag: "INJLA", kind: "pos", id: "lateral-ischemia",
    note: "Marked STD in I/aVL/V5/V6 with T-wave inversion in I/aVL",
    expect: ["NSTEMI_ISCHEMIA"],
    features: rec(80, 170, 95, 440, 5, {
      st_elevation_mm: { I: -2, aVL: -2, V5: -1.5, V6: -1.5 },
      t_wave_inversion_leads: ["I", "aVL"],
    }),
  },

  // ---------------- 16. PSVT (Gemini item; HR threshold checked against the scorecard numbers) ----------------
  {
    diag: "PSVT", kind: "pos", id: "01299",
    note: "scorecard PSVT positive: HR 143, QRS 80; regularity is supplied (the scorecard publishes only the five numbers)",
    expect: ["PSVT"],
    features: rec(143, 210, 80, 478, 114, { rhythm_class: "regular" }),
  },
  {
    diag: "PSVT", kind: "pos", id: "01299-rrcv",
    note: "the same record reaching the rule through a measured RR coefficient of variation instead",
    expect: ["PSVT"],
    features: rec(143, 210, 80, 478, 114, { rr_cv: 0.03 }),
  },
  {
    diag: "PSVT", kind: "neg", id: "fast-sinus-variable",
    note: "150 bpm but RR variability 0.09: sinus tachycardia, not a re-entrant rhythm",
    expect: ["PSVT"],
    features: rec(150, 130, 80, 460, 30, { rr_cv: 0.09 }),
  },
  {
    diag: "PSVT", kind: "neg", id: "04408",
    note: "scorecard PSVT negative: sinus tachycardia 128 bpm, below the 140 threshold",
    expect: ["PSVT"],
    features: rec(128, 110, 80, 438, -166),
  },
  {
    diag: "PSVT", kind: "neg", id: "10826",
    note: "scorecard PSVT negative: sinus tachycardia 117 bpm, QRS 110",
    expect: ["PSVT"],
    features: rec(117, 290, 110, 500, -47),
  },
  {
    diag: "PSVT", kind: "neg", id: "11251",
    note: "scorecard PSVT negative: sinus tachycardia 114 bpm",
    expect: ["PSVT"],
    features: rec(114, 154, 90, 483, -31),
  },

  // ---------------- 17. LPFB (fusion-level specificity guard) ----------------
  {
    diag: "LPFB", kind: "neg", id: "04713-rvh-competes",
    note: "scorecard LPFB negative (RVH/IRBBB, axis 119): a model LPFB call must not survive a competing RVH call",
    expect: ["LPFB"],
    features: rec(63, 110, 110, 451, 119, {
      ai_predictions: [
        { label: "LPFB", code: "LPFB", prob: 0.62 },
        { label: "RVH", code: "RVH", prob: 0.71 },
        { label: "IRBBB", code: "IRBBB", prob: 0.55 },
      ],
    }),
  },
  {
    diag: "LPFB", kind: "pos", id: "04713-control-lpfb-alone",
    note: "control for the guard: the same LPFB call with no competing RVH call does surface",
    expect: ["LPFB"],
    features: rec(63, 110, 110, 451, 119, {
      ai_predictions: [{ label: "LPFB", code: "LPFB", prob: 0.62 }],
    }),
  },

  // ---------------- 19. LPFB guard is RVH-only; LAFB with AFIB must be untouched ----------------
  {
    diag: "LAFB", kind: "pos", id: "02153",
    note: "scorecard LAFB positive with AFIB (axis -68): a fascicular block is defined by axis and morphology, not by sinus rhythm",
    expect: ["LAFB"],
    features: rec(74, 197, 110, 400, -68, {
      fibrillatory_waves: true,
      ai_predictions: [{ label: "FASCICULAR_BLOCK", code: "FASCICULAR_BLOCK", prob: 0.6 }],
    }),
  },

  // ---------------- 20. RVH mimicker exclusions ----------------
  {
    diag: "RVH", kind: "neg", id: "rbbb-mimic",
    note: "RBBB with a dominant R in V1 and axis 100: the R in V1 belongs to the block, not to hypertrophy",
    expect: ["RVH"],
    features: rec(80, 160, 130, 450, 100, { qrs_morphology: "rbbb", r_v1_mm: 12 }),
  },
  {
    diag: "RVH", kind: "neg", id: "wpw-type-a-mimic",
    note: "WPW type A (delta wave, short PR) with a dominant R in V1 and axis 100",
    expect: ["RVH"],
    features: rec(80, 100, 130, 450, 100, { delta_wave: true, r_v1_mm: 12 }),
  },
  {
    diag: "RVH", kind: "neg", id: "posterior-mimic",
    note: "posterior infarct: the tall R in V1 is the mirror of posterior Q waves",
    expect: ["RVH"],
    features: rec(85, 170, 95, 440, 100, {
      st_elevation_mm: { V1: -2, V2: -2, V3: -1.5 },
      tall_r_v1_v2: true,
      r_v1_mm: 12,
    }),
  },

  // ---------------- 21. 3AVB rate floor in atrial arrhythmia ----------------
  {
    diag: "3AVB", kind: "neg", id: "af-57-rate-controlled",
    note: "atrial fibrillation at 57 bpm on rate control with a dissociation flag: not complete block",
    expect: ["COMPLETE_HEART_BLOCK"],
    features: rec(57, null, 95, 440, 10, { fibrillatory_waves: true, av_dissociation: true, rr_cv: 0.06 }),
  },
  {
    diag: "3AVB", kind: "neg", id: "flutter-4to1-60",
    note: "fixed 4:1 flutter at 60 bpm with a regular ventricular rate: not complete block",
    expect: ["COMPLETE_HEART_BLOCK"],
    features: rec(60, null, 95, 440, 10, { ...FLUTTER_280, av_dissociation: true, rr_cv: 0.02 }),
  },
  {
    diag: "3AVB", kind: "pos", id: "af-48-dissociation",
    note: "atrial fibrillation at 48 bpm with dissociation: a slow escape rhythm, so complete block",
    expect: ["COMPLETE_HEART_BLOCK"],
    features: rec(48, null, 95, 440, 10, { fibrillatory_waves: true, av_dissociation: true, rr_cv: 0.08 }),
  },
  {
    diag: "3AVB", kind: "pos", id: "af-54-regular-escape",
    note: "atrial fibrillation at 54 bpm with a regular escape (RR CV 0.02): complete block",
    expect: ["COMPLETE_HEART_BLOCK"],
    features: rec(54, null, 95, 440, 10, { fibrillatory_waves: true, av_dissociation: true, rr_cv: 0.02 }),
  },

  // ---------------- 18. 3AVB with atrial fibrillation ----------------
  {
    diag: "3AVB", kind: "neg", id: "01012-afib-no-escape",
    note: "atrial fibrillation at 97 bpm: AF explains the pauses, so a dissociation flag alone is not complete block",
    expect: ["COMPLETE_HEART_BLOCK"],
    features: rec(97, null, 110, 406, -27, { fibrillatory_waves: true, av_dissociation: true }),
  },
];

/** The scorecard's only INJ* false positive: atrial flutter at 133 bpm with mild ST depression. */
export const INJ_NEGATIVE: ConformanceCase = {
  diag: "INJ*", kind: "neg", id: "00034",
  note: "scorecard negative (the one INJ* false positive): atrial flutter 133 bpm, 1 mm STD in V4-V5",
  expect: ["NSTEMI_ISCHEMIA", "STEMI", "POSTERIOR_STEMI", "INFERIOR_POSTERIOR_MI", "INFERIOR_POSTEROLATERAL_MI"],
  features: rec(133, null, 90, 492, -23, { ...FLUTTER_280, st_depression_leads: ["V4", "V5"], st_elevation_mm: { V4: -1, V5: -1 } }),
};
export const INJ_NEGATIVE_PER_DIAG = ["INJAL", "INJAS", "INJIL", "INJIN", "INJLA"].map((d) => ({ ...INJ_NEGATIVE, diag: d }));

export function runCase(c: ConformanceCase): { codes: string[]; pass: boolean } {
  const res = runHybridEcgDiagnosis(f(c.features));
  const codes = res.primaryFindings.filter((x) => !x.isDemoted).map((x) => x.code);
  const pass = c.kind === "pos" ? c.expect.some((e) => codes.includes(e)) : !c.expect.some((e) => codes.includes(e));
  return { codes, pass };
}

if (process.argv[1] && /ecg_rule_conformance\.ts$/.test(process.argv[1])) {
  const all = [...CASES, ...INJ_NEGATIVE_PER_DIAG];
  const rows = all.map((c) => ({ ...runCase(c), diag: c.diag, kind: c.kind, id: c.id, note: c.note }));
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(rows, null, 1));
  let fails = 0;
  for (const r of rows) {
    if (!r.pass) fails += 1;
    console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.diag.padEnd(6)} ${r.kind}  ${r.id.padEnd(24)} ${r.codes.join(",") || "-"}`);
  }
  console.log(`\n${rows.length - fails}/${rows.length} pass`);
}
