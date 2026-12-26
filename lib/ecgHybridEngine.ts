import { canonicalizeEcgCode } from "./ecgCanonicalCodes";
import { mergeCompositeFindings } from "@/lib/ecgCompositeRules";
import { maxUrgencyOf } from "@/lib/ecgGuards";
import { applyContext, collectStandaloneCardWarnings, CONTEXT_ONLY_CODES, ecgFindingsNeedClinicalCards, type CardMode, type ScopedFinding, type StandaloneCardWarning } from "@/lib/ecgScopedCards";
import rawCasesKb from "@/ecg_engine/ecg_cases_kb_v2.json";
import {
  ECGInput,
  ECGFinding,
  ECGInterpretationResult,
  UrgencyLevel,
  interpretECG,
} from "@/lib/ecgRules";
import { evaluateVitalsContext } from "@/lib/ecgVitalsRules";
import {
  MeasurementProvenanceMap,
  SourceConflictWarning,
  detectPixelRuleVsAiConflict,
  evaluateRuleWithProvenance,
} from "@/lib/ecgMeasurementUncertainty";
import { detectCompositeConductionSyndrome, lookupClinicalEntry } from "@/lib/ecgClinicalLibrary";
import {
  FUSION_CONSTANTS,
  FusionCandidate,
  FusedECGFinding,
  computeAiAvailability,
  computeContextAvailability,
  computeRuleAvailability,
  filterConfirmedDiagnoses,
  fuseHybridFindings,
} from "@/lib/ecgFusionEngine";
/**
 * The visual model's "normal" class can arrive without a rule-code mapping (`code: null`), in which case
 * the AI stream names it AI_NORMAL_SINUS_RHYTHM / AI_NO_ABNORMALITY_*. That is the same conclusion as the
 * rules' NORMAL_SINUS_RHYTHM, so it has to rank and filter as a normal finding, never as an abnormality.
 */
const isAiDerivedNormalCode = (code: string) => /^AI_(NORMAL|NO_ABNORMALITY)/.test(code);

export interface WizardFeatures {
  // Step 1: Rate & Rhythm
  rhythm_class: "regular" | "irregularly_irregular" | "pauses" | null;
  rate_class: "normal" | "bradycardia" | "tachycardia" | "marked_brady" | null;
  // Step 2: P Waves & PR
  p_wave_status: "present" | "absent" | "variable" | null;
  sawtooth_flutter: boolean;
  fibrillatory_waves: boolean;
  pr_class: "normal" | "prolonged" | "short" | "variable" | null;
  delta_wave: boolean;
  av_dissociation: boolean;
  // Step 3: QRS Width & Morphology
  qrs_width_class: "narrow" | "wide" | null;
  qrs_morphology: "normal" | "rbbb" | "lbbb" | "atypical_rbbb" | "bizarre_wide" | "paced" | null;
  pacing_spikes: boolean;
  low_voltage: boolean;
  lvh_voltage: boolean;
  // Step 4: ST Segment & J-Point
  st_elevation_leads: string[];
  st_elevation_mm?: Record<string, number>;
  st_provenance?: "pixel_estimate" | "ai_model" | "clinician";
  st_measurable?: boolean;
  st_depression_leads: string[];
  st_morphology_concave: boolean;
  pr_depression: boolean;
  early_repolarization: boolean;
  brugada_pattern: "type_1" | "type_2" | null;
  // Step 5: T Wave, Q Wave & QT
  t_wave_inversion_leads: string[];
  peaked_t_waves: boolean;
  q_wave_leads: string[];
  prolonged_qt_visual: boolean;
  prominent_u_waves: boolean;
  polymorphic_vt: boolean;
  // Step 6: Clinical Context Flags (1-tap chips)
  is_competitive_athlete: boolean;
  asymptomatic_nocturnal: boolean;
  age?: number | null;
  age_band?: "age_paed" | "age_adolescent" | "age_18_39" | "age_40_64" | "age_65_plus" | null;
  sex?: "male" | "female" | "unknown" | "" | null;
  pulse_absent?: boolean;
  palpitations?: boolean;
  pain_free_window?: boolean;
  chest_pain_or_shock: boolean;
  fever_or_cocaine_or_sodium_blocker: boolean;
  dka_ckd_or_high_k: boolean;
  on_digoxin: boolean;
  hypo_k_or_diuretics: boolean;
  tremor_or_nebulizer_or_loose_lead: boolean;
  has_pacemaker: boolean;
  syncope_or_family_scd: boolean;
  post_emotional_stress: boolean;
  // Vitals & Hemodynamic Stability (Card 1)
  bp_status: "normal" | "high" | "low";
  glucose_status: "normal" | "high" | "low";
  spo2_status: "normal" | "low";
  temp_status: "normal" | "fever" | "hypothermia";
  symptom_onset?: "acute" | "subacute" | "chronic";
  hemodynamic_unstable: boolean;
  pleuritic_or_dehydration_or_bleed: boolean;
  // Optional Printed Header Measurements & Paper Calibration
  hr_bpm: number | null;
  pr_ms: number | null;
  qrs_ms: number | null;
  qt_ms: number | null;
  qtc_hr_bpm?: number | null;
  qtc_qrs_ms?: number | null;
  qtc_source?: "printed_header" | "ai_intervals" | "manual" | null;
  qtc_ai_unreliable?: boolean;
  qtc_ai_suppressed_reason?: string | null;
  axis_deg: number | null;
  paper_speed_mm_s: 25 | 50;
  /** Paper gain in mm/mV as printed on the record: 5, 10 or 20. */
  gain_mm_mv: 5 | 10 | 20;
  early_repolarization_leads?: string[];
  av_block_type?: string | null;
  wellens_pattern?: string | null;
  osborn_j_waves?: boolean;
  s1q3t3?: boolean;
  rv_strain_twi_v1_v4?: boolean;
  lafb?: boolean;
  lpfb?: boolean;
  /** P waves per QRS (2 = 2:1) measured on the rhythm strip — the evidence that separates 2nd/3rd-degree AV block from 1st degree. */
  p_qrs_ratio?: number | null;
  /** Atrial (P-wave) rate on the rhythm strip, when it differs from the ventricular rate. */
  atrial_rate_bpm?: number | null;
  atrial_source?: "measured" | "ai_estimate" | "unknown";
  nonconducted_p_waves?: boolean;
  pr_constant_before_drop?: boolean;
  /** Longest RR / median RR and RR coefficient of variation, when the rhythm strip was measured. */
  max_rr_ratio?: number | null;
  rr_cv?: number | null;
  /** Beats the rhythm was measured over. Supplied by the waveform analyzer, not by the classifier. */
  n_beats?: number | null;
  ectopy_pattern?: "bigeminy" | "trigeminy" | "frequent" | null;
  premature_beats_wide?: boolean;
  /** Per-lead QRS voltages in mm, when the tracing or the interval extractor supplies them. */
  r_v1_mm?: number | null;
  s_v1_mm?: number | null;
  r_v5_mm?: number | null;
  r_v6_mm?: number | null;
  r_avl_mm?: number | null;
  s_v3_mm?: number | null;
  v1_r_to_s_ratio?: number | null;
  /** Posterior-injury morphology: tall R or upright T in V1-V2/V1-V3 (mirror of the posterior wall). */
  tall_r_v1_v2?: boolean;
  upright_t_v1_v3?: boolean;
  ai_predictions?: { label: string; code: string | null; prob: number; uncertainty?: number; source?: string; v3_uncorroborated?: boolean; v4_corroborated?: boolean }[]; lead_reversal_alert?: boolean; lead_reversal_prob?: number;
  measurement_provenance?: Partial<MeasurementProvenanceMap>;
}
export const INITIAL_WIZARD_FEATURES: WizardFeatures = {
  rhythm_class: null,
  rate_class: null,
  p_wave_status: null,
  sawtooth_flutter: false,
  fibrillatory_waves: false,
  pr_class: null,
  delta_wave: false,
  av_dissociation: false,
  qrs_width_class: null,
  qrs_morphology: null,
  pacing_spikes: false,
  low_voltage: false,
  lvh_voltage: false,
  st_elevation_leads: [],
  st_depression_leads: [],
  st_morphology_concave: false,
  pr_depression: false,
  early_repolarization: false,
  brugada_pattern: null,
  t_wave_inversion_leads: [],
  peaked_t_waves: false,
  q_wave_leads: [],
  prolonged_qt_visual: false,
  prominent_u_waves: false,
  polymorphic_vt: false,
  is_competitive_athlete: false,
  asymptomatic_nocturnal: false,
  age: null,
  age_band: null,
  sex: null,
  pulse_absent: false,
  palpitations: false,
  pain_free_window: false,
  chest_pain_or_shock: false,
  fever_or_cocaine_or_sodium_blocker: false,
  dka_ckd_or_high_k: false,
  on_digoxin: false,
  hypo_k_or_diuretics: false,
  tremor_or_nebulizer_or_loose_lead: false,
  has_pacemaker: false,
  syncope_or_family_scd: false,
  post_emotional_stress: false,
  bp_status: "normal",
  glucose_status: "normal",
  spo2_status: "normal",
  temp_status: "normal",
  symptom_onset: "acute",
  hemodynamic_unstable: false,
  pleuritic_or_dehydration_or_bleed: false,
  hr_bpm: null,
  pr_ms: null,
  qrs_ms: null,
  qt_ms: null,
  axis_deg: null,
  paper_speed_mm_s: 25,
  gain_mm_mv: 10,
  ai_predictions: [],
};

export interface CasePitfall {
  trap: string;
  why_it_misleads: string;
  how_to_avoid: string;
  mechanism_flag?: boolean;
}

/**
 * Comprehensive textbook-grounded Clinical Pitfalls & Traps dictionary
 * Grounded in Marriott's Practical Electrocardiography (13th Ed.), Goldberger's Clinical
 * Electrocardiography (9th Ed.), Pocket Cardiology, and ECG Masters' Collection.
 * Supplements KB_CASES so every active primary ECG diagnosis surfaces high-yield bedside traps.
 */
const DIAGNOSIS_CLINICAL_PITFALLS: Record<string, CasePitfall[]> = {
  STEMI: [
    {
      trap: "Missing STEMI mimics (Hyperkalemia, Pericarditis, Early Repolarization, LVH, Brugada)",
      why_it_misleads: "Several non-ischemic conditions produce prominent ST elevation without coronary occlusion.",
      how_to_avoid: "Check for reciprocal ST depression, convex morphology, serial evolution every 15 min, and stat K+ when QRS is wide or T waves are peaked.",
    },
  ],
  ANTERIOR_SEPTAL_MI: [
    {
      trap: "Dismissing subtle V1–V4 convex ST elevation as Benign Early Repolarization or LVH",
      why_it_misleads: "Early LAD occlusion may show only 1–2 mm ST elevation or hyperacute broad T waves before classic tombstoning.",
      how_to_avoid: "Inspect II/III/aVF for reciprocal depression, compare with prior ECGs, and repeat serial ECGs every 10–15 min.",
    },
  ],
  INFERIOR_POSTERIOR_MI: [
    {
      trap: "Giving Nitroglycerin or Morphine before ruling out Right Ventricular MI (V4R)",
      why_it_misleads: "30–50% of inferior STEMIs involve the RV; venodilation causes sudden, refractory hypotension.",
      how_to_avoid: "Always record V4R (especially when STE III > II or V1 is elevated) before administering nitrates.",
    },
  ],
  INFERIOR_POSTEROLATERAL_MI: [
    {
      trap: "Overlooking posterior wall extension (V1–V3 ST depression) and RV involvement",
      why_it_misleads: "Horizontal V1–V3 ST depression is often misread as anterior ischemia rather than reciprocal posterior STEMI.",
      how_to_avoid: "Obtain posterior leads (V7–V9) and right-sided V4R immediately while activating Cath Lab.",
    },
  ],
  LATERAL_MI: [
    {
      trap: "Missing isolated high-lateral STEMI (I & aVL) because ST elevation is subtle (<2 mm)",
      why_it_misleads: "Lead aVL has small QRS amplitude, so small ST elevations are easy to overlook while reciprocal depression in III/aVF dominates.",
      how_to_avoid: "Whenever you see unexplained ST depression in III & aVF, inspect I & aVL closely for subtle ST elevation.",
    },
  ],
  POSTERIOR_STEMI: [
    {
      trap: "Misdiagnosing Posterior STEMI as Anterior NSTEMI (treating with delay instead of immediate PCI)",
      why_it_misleads: "Standard 12-lead ECG shows ST depression in V1–V3, which is the mirror image of posterior ST elevation.",
      how_to_avoid: "Look for horizontal ST depression + tall R waves + upright T waves in V1–V3, and confirm with posterior leads V7–V9.",
    },
  ],
  RV_STEMI: [
    {
      trap: "Administering nitrates, morphine, or diuretics in preload-dependent RV infarction",
      why_it_misleads: "Reducing RV preload in RV STEMI precipitates abrupt cardiogenic shock.",
      how_to_avoid: "Hold nitrates, give cautious IV crystalloid boluses if hypotensive, and expedite primary PCI.",
    },
  ],
  LMCA_OCCLUSION: [
    {
      trap: "Overlooking ST elevation in aVR ('the forgotten lead') or missing severe secondary demand ischemia",
      why_it_misleads: "Diffuse ST depression with aVR STE can represent critical LMCA/3-vessel disease OR severe anemia/shock/tachycardia.",
      how_to_avoid: "Correlate immediately with vitals/Hb; if true ACS, avoid premature P2Y12 loading if emergent CABG may be needed.",
    },
  ],
  NSTEMI_ISCHEMIA: [
    {
      trap: "Assuming a single normal Troponin or non-ST-elevation ECG rules out high-risk coronary occlusion",
      why_it_misleads: "Up to 25% of acute LCx/posterior occlusions lack classic STEMI criteria, and initial Troponin may be negative early.",
      how_to_avoid: "Repeat serial ECGs every 15–30 min, obtain posterior leads (V7–V9), and trend hs-Troponin at 0h/1h or 0h/3h.",
    },
  ],
  WELLENS_SYNDROME: [
    {
      trap: "Ordering an exercise/pharmacologic stress test in a pain-free patient with Wellens T waves",
      why_it_misleads: "Because chest pain has resolved and Troponin is often normal/mildly elevated, clinicians mistakenly clear for stress testing — which can trigger massive anterior MI or VF.",
      how_to_avoid: "Recognize biphasic/deep symmetric V2–V3 T waves in recent chest pain and refer directly for urgent coronary angiography.",
    },
  ],
  DE_WINTER_T_WAVES: [
    {
      trap: "Misreading de Winter upsloping ST depression + tall T waves as NSTEMI or hyperkalemia",
      why_it_misleads: "Absence of classic ST elevation delays Cath Lab activation despite complete proximal LAD occlusion.",
      how_to_avoid: "Treat de Winter pattern as an immediate STEMI equivalent and activate primary PCI without delay.",
    },
  ],
  SGARBOSSA_POSITIVE: [
    {
      trap: "Assuming LBBB makes ECG interpretation impossible for acute myocardial infarction",
      why_it_misleads: "Dismissing ST shifts as 'expected LBBB discordance' misses acute coronary occlusion.",
      how_to_avoid: "Apply Smith-Modified Sgarbossa criteria: any concordant STE ≥1 mm, V1–V3 concordant STD ≥1 mm, or |ST/S| ≥0.25 indicates acute MI.",
    },
  ],
  TAKOTSUBO_CARDIOMYOPATHY: [
    {
      trap: "Diagnosing Takotsubo from ECG alone and withholding emergency angiography",
      why_it_misleads: "ECG changes in Takotsubo (anterior STE or deep diffuse T inversions) are indistinguishable from acute LAD STEMI.",
      how_to_avoid: "Takotsubo is a diagnosis of exclusion — rule out obstructive CAD via angiography and monitor QTc closely for Torsades.",
    },
  ],
  ATRIAL_FIBRILLATION: [
    {
      trap: "Aggressively rate-controlling or cardioverting Secondary AFib driven by sepsis, PE, GI bleed, or hypoxia",
      why_it_misleads: "Fast AFib is often a compensatory response to shock/hypoxia; AV nodal blockade can crash BP.",
      how_to_avoid: "Always treat the underlying trigger first; if >48h or unknown onset, never cardiovert without anticoagulation/TEE.",
    },
  ],
  ATRIAL_FLUTTER: [
    {
      trap: "Missing 2:1 Atrial Flutter when the ventricular rate sits right around 150 bpm",
      why_it_misleads: "The second flutter wave hides inside the T wave or QRS, mimicking Sinus Tachycardia or SVT.",
      how_to_avoid: "Any regular narrow-complex tachycardia at ~150 bpm is 2:1 Atrial Flutter until proven otherwise — inspect II, III, aVF, and V1 carefully.",
    },
    {
      trap: "Mistaking Coarse Ventricular Fibrillation / Ventricular Flutter for Atrial Flutter on a 12-lead ECG",
      why_it_misleads: "Coarse VF and ventricular flutter produce rapid undulating waves across all 12 leads without discrete QRS complexes, mimicking sawtooth flutter waves.",
      how_to_avoid: "Always confirm discrete, regular QRS complexes and check the patient's pulse immediately — if pulseless or chaotic without clear QRS, deliver immediate UNSYNCHRONIZED defibrillation + CPR rather than synchronized cardioversion.",
    },
  ],
  PSVT: [
    {
      trap: "Giving Adenosine before confirming QRS regularity and ruling out Pre-excited AFib or Atrial Flutter",
      why_it_misleads: "In irregular wide-complex pre-excited AFib, Adenosine can precipitate Ventricular Fibrillation.",
      how_to_avoid: "Confirm strictly regular narrow QRS before Adenosine, and always record a continuous 12-lead strip during administration.",
    },
  ],
  SVT_TACHYCARDIA: [
    {
      trap: "Confusing regular SVT (~150 bpm) with 2:1 Atrial Flutter or Sinus Tachycardia",
      why_it_misleads: "Sinus tachycardia will only transiently slow with Adenosine and requires treating the underlying stressor.",
      how_to_avoid: "Check for gradual vs abrupt onset, look for flutter waves in inferior leads/V1, and try Modified Valsalva first.",
    },
  ],
  MAT: [
    {
      trap: "Attempting electrical cardioversion or giving Digoxin/high-dose beta-blockers in MAT",
      why_it_misleads: "MAT is an automaticity disorder (not reentry), so cardioversion fails and beta-blockers can worsen COPD bronchospasm.",
      how_to_avoid: "Treat hypoxia, COPD exacerbation, and hypomagnesemia/hypokalemia first; use IV Magnesium or Verapamil if rate control is needed.",
    },
  ],
  ATRIAL_ECTOPY: [
    {
      trap: "Misdiagnosing blocked (non-conducted) PACs as Sinus Arrest or 2nd-degree AV Block",
      why_it_misleads: "A premature P wave buried in the preceding T wave resets the SA node and creates a sudden pause.",
      how_to_avoid: "Compare the T wave right before the pause with normal T waves — a notched or peaked deformity reveals a hidden PAC.",
    },
  ],
  PRE_EXCITED_AFIB: [
    {
      trap: "Administering AV nodal blockers (Adenosine, Verapamil, Diltiazem, Beta-blockers, Digoxin, Amiodarone)",
      why_it_misleads: "Blocking the AV node forces all rapid atrial impulses down the accessory pathway, triggering lethal Ventricular Fibrillation.",
      how_to_avoid: "Recognize FBI (Fast, Broad, Irregular) immediately — perform synchronized cardioversion (or IV Procainamide if stable).",
    },
  ],
  WPW_PATTERN: [
    {
      trap: "Mistaking WPW delta waves for Pathologic Q waves (pseudo-infarct), LVH, or Bundle Branch Block",
      why_it_misleads: "Negative delta waves in inferior leads mimic inferior MI, and tall R in V1 mimics RVH or posterior MI.",
      how_to_avoid: "Always measure PR interval (<120 ms) and inspect the QRS upstroke for slurred delta waves before calling MI or BBB.",
    },
  ],
  VENTRICULAR_TACHYCARDIA: [
    {
      trap: "Misdiagnosing VT as 'SVT with aberrancy' because the patient is hemodynamically stable",
      why_it_misleads: "Many VT patients are initially awake and normotensive; giving Verapamil/Diltiazem can cause lethal cardiovascular collapse.",
      how_to_avoid: "Treat every regular wide-complex tachycardia as VT until proven otherwise — never give calcium-channel blockers.",
    },
  ],
  VF_OR_ASYSTOLE: [
    {
      trap: "Failing to confirm Asystole in ≥2 leads or mistaking fine VF / loose lead for Asystole",
      why_it_misleads: "A disconnected electrode mimics flatline, while fine VF requires immediate defibrillation rather than non-shockable management.",
      how_to_avoid: "Check patient pulse immediately, verify lead attachment and gain in 2 orthogonal leads, and never delay high-quality CPR.",
    },
  ],
  TORSADES_DE_POINTES: [
    {
      trap: "Treating Torsades de Pointes with QT-prolonging antiarrhythmics (e.g., Amiodarone or Procainamide)",
      why_it_misleads: "Further QT prolongation worsens recurrent polymorphic VT and accelerates degeneration to VF.",
      how_to_avoid: "Give IV Magnesium Sulfate 2 g immediately (even if serum Mg2+ is normal), replete K+ >4.0 mEq/L, and overdrive pace if recurrent.",
    },
  ],
  VENTRICULAR_ECTOPY: [
    {
      trap: "Ignoring frequent multifocal PVCs or R-on-T phenomenon in acute ischemia or hypokalemia",
      why_it_misleads: "While isolated PVCs in healthy hearts are benign, R-on-T PVCs during acute MI or Long QT can trigger VF/Torsades.",
      how_to_avoid: "Check K+/Mg2+, evaluate QTc and ischemic ST-T shifts, and place on telemetry if high-risk features exist.",
    },
  ],
  PVC_BIGEMINY: [
    {
      trap: "Misreading apical-radial pulse deficit as Severe Bradycardia (halving the true heart rate)",
      why_it_misleads: "Premature PVCs generate weak stroke volume that fails to reach the radial pulse, making pulse oximetry read half the real rate.",
      how_to_avoid: "Always check the ECG rhythm strip and apical pulse rather than relying solely on radial pulse or SpO2 rate.",
    },
  ],
  VENTRICULAR_TRIGEMINY: [
    {
      trap: "Overlooking Digoxin toxicity or severe hypokalemia/hypomagnesemia driving persistent trigeminy",
      why_it_misleads: "Regularly recurring PVCs are a classic early warning sign of electrolyte depletion or cardiac glycoside toxicity.",
      how_to_avoid: "Check BMP (K+/Mg2+), review digoxin/stimulant exposure, and assess ischemic symptoms.",
    },
  ],
  FIRST_DEGREE_AV_BLOCK: [
    {
      trap: "Missing hidden non-conducted P waves (2:1 AV block) when PR is markedly prolonged (>300 ms)",
      why_it_misleads: "A buried P wave inside the preceding T wave can masquerade as simple 1st-degree AV block.",
      how_to_avoid: "March out P–P intervals carefully across a long strip and check for coexisting Bifascicular Block.",
    },
  ],
  SECOND_DEGREE_AV_BLOCK: [
    {
      trap: "Confusing Mobitz II with Mobitz I (Wenckebach) and discharging a high-risk infranodal block",
      why_it_misleads: "In Mobitz I the PR prolongs progressively; in Mobitz II PR is fixed and progression to sudden complete heart block is unpredictable.",
      how_to_avoid: "Measure PR immediately before AND after the dropped beat — if identical, treat as Mobitz II with pacing pads ready.",
    },
  ],
  MOBITZ_I_AV_BLOCK: [
    {
      trap: "Assuming Mobitz I with wide QRS or syncope is always benign",
      why_it_misleads: "While classic narrow-QRS Mobitz I is AV nodal, wide-QRS Wenckebach can occasionally be infranodal (His-Purkinje).",
      how_to_avoid: "Assess QRS width, symptoms, and reversible causes (inferior MI, beta-blockers, digoxin) before reassuring.",
    },
  ],
  MOBITZ_II_AV_BLOCK: [
    {
      trap: "Relying on Atropine alone in Mobitz II AV Block",
      why_it_misleads: "Mobitz II is infranodal; Atropine increases sinus rate without improving His-Purkinje conduction, which can paradoxically worsen the block ratio.",
      how_to_avoid: "Place transcutaneous pacing pads immediately and consult Cardiology for permanent pacemaker implantation.",
    },
  ],
  HIGH_GRADE_OR_2_TO_1_AV_BLOCK: [
    {
      trap: "Missing the non-conducted P wave in 2:1 AV block and calling it simple Sinus Bradycardia",
      why_it_misleads: "Every second P wave often sits inside or right after the T wave, hiding the true atrial rate.",
      how_to_avoid: "Whenever HR is 35–50 bpm, bisect the P–P interval to search for a hidden P wave inside the T wave.",
    },
  ],
  COMPLETE_HEART_BLOCK: [
    {
      trap: "Missing AV dissociation because P waves appear 'close' to QRS complexes by coincidence (isorhythmic dissociation)",
      why_it_misleads: "In a short strip, PR intervals may briefly look consistent before drifting apart.",
      how_to_avoid: "March out P–P and R–R intervals separately across a full 10-second strip and attach pacing pads immediately.",
    },
  ],
  BRADYCARDIA: [
    {
      trap: "Treating asymptomatic physiological bradycardia or missing occult hyperkalemia/hypothyroidism",
      why_it_misleads: "Over-treating stable athletic bradycardia causes iatrogenic harm, while missing K+ >6.5 mEq/L in a renal patient is fatal.",
      how_to_avoid: "Base acute intervention on perfusion/symptoms, and always check K+, medications, and hidden 2:1 AV block.",
    },
  ],
  MARKED_BRADYCARDIA: [
    {
      trap: "Delaying pacing pad placement or missing BRASH syndrome (Bradycardia, Renal failure, AV blockers, Shock, Hyperkalemia)",
      why_it_misleads: "Standard ACLS Atropine alone often fails in BRASH syndrome until hyperkalemia and renal perfusion are treated simultaneously.",
      how_to_avoid: "Attach pacing pads immediately, check stat K+/creatinine, and give IV Calcium if hyperkalemia is present.",
    },
  ],
  PAUSES_POSSIBLE_AV_BLOCK: [
    {
      trap: "Discharging a patient with awake pauses >3 seconds or unexplained syncope without telemetry",
      why_it_misleads: "Intermittent high-grade AV block or sick sinus pauses can abruptly progress to prolonged asystole.",
      how_to_avoid: "Rule out blocked PACs on the strip, hold AV-nodal blockers, and admit symptomatic patients on telemetry.",
    },
  ],
  LBBB: [
    {
      trap: "Calling discordant ST elevation in V1–V3 'Anterior STEMI' OR missing true acute MI hidden inside LBBB",
      why_it_misleads: "LBBB normally produces discordant ST-T shifts opposite the QRS, causing both false-positive and false-negative STEMI calls.",
      how_to_avoid: "Always apply Smith-Modified Sgarbossa criteria and compare with prior ECGs.",
    },
  ],
  RBBB: [
    {
      trap: "Missing Anterior STEMI or Brugada Type 1 because of RBBB in V1–V2",
      why_it_misleads: "Unlike LBBB, RBBB should NOT cause ST elevation in V1–V3 (it normally causes mild ST depression/T inversion); ST elevation in RBBB is pathologic.",
      how_to_avoid: "Treat concordant or new ST elevation in RBBB as acute ischemia/STEMI until proven otherwise, and check for LAFB (bifascicular block).",
    },
  ],
  LAFB: [
    {
      trap: "Missing an old Inferior MI (or misdiagnosing Inferior MI) when deep S waves appear in II, III, aVF",
      why_it_misleads: "LAFB produces rS complexes in inferior leads; if the initial tiny r wave is missed, it mimics inferior Q waves.",
      how_to_avoid: "Zoom in on II, III, aVF for an initial small r wave (rS = LAFB; deep QS/Qr = Inferior MI) and check V1 for RBBB.",
    },
  ],
  FASCICULAR_BLOCK: [
    {
      trap: "Overlooking Left Posterior Fascicular Block (LPFB) by failing to exclude RVH, PE, or lateral MI first",
      why_it_misleads: "LPFB is strictly a diagnosis of exclusion because right axis deviation is far more commonly caused by RVH, COPD, or PE.",
      how_to_avoid: "Verify no RVH/COPD/PE/lateral MI explains the RAD, and check for coexisting RBBB.",
    },
  ],
  BIFASCICULAR_BLOCK: [
    {
      trap: "Underestimating syncope in a patient with Bifascicular Block (RBBB + LAFB)",
      why_it_misleads: "Syncope with bifascicular block strongly predicts paroxysmal complete heart block (Stokes-Adams attacks).",
      how_to_avoid: "Admit for telemetry, avoid AV/His-Purkinje blocking drugs, and consult Electrophysiology.",
    },
  ],
  TRIFASCICULAR_BLOCK_PATTERN: [
    {
      trap: "Adding beta-blockers, diltiazem, or verapamil in a patient with RBBB + LAFB + 1st-degree AV block",
      why_it_misleads: "Further conduction suppression can tip the remaining fascicle into complete heart block.",
      how_to_avoid: "Review and minimize AV-blocking medications, and evaluate urgently for pacing if any presyncope/syncope occurs.",
    },
  ],
  IVCD: [
    {
      trap: "Dismissing non-specific wide QRS (IVCD) as chronic without checking K+ or sodium-channel blocker toxicity",
      why_it_misleads: "Hyperkalemia and TCA/flecainide toxicity both present as non-specific QRS widening before sudden cardiac arrest.",
      how_to_avoid: "Compare with prior ECGs, check stat K+, and inspect aVR for a tall terminal R wave (>3 mm).",
    },
  ],
  PACEMAKER_RHYTHM: [
    {
      trap: "Mistaking paced wide QRS complexes for PVCs/bigeminy or LBBB ischemia without Sgarbossa",
      why_it_misleads: "RV pacing inherently produces wide QRS (≥120 ms) and discordant ST-T changes that mimic ectopy or STEMI.",
      how_to_avoid: "Verify preceding pacing spikes to separate paced beats from true PVCs, and apply Smith-Modified Sgarbossa criteria (concordant STE/STD or |ST/S| ≥0.25) when evaluating ischemia.",
    },
    {
      trap: "Over-calling Long QT from standard Bazett QTc in a paced or wide-QRS rhythm",
      why_it_misleads: "Ventricular depolarization delay artificially inflates raw QT and Bazett QTc even when true repolarization is normal.",
      how_to_avoid: "Evaluate repolarization using the JT interval (QT − QRS; normal <340–360 ms) or the Bogossian paced-QT formula (QT − 0.485 × QRS).",
    },
    {
      trap: "Ambiguous PR and QRS attribution (native vs paced beats)",
      why_it_misleads: "Automated intervals may blend intrinsic AV conduction with programmed pacemaker AV delay or native vs paced QRS widths.",
      how_to_avoid: "Confirm whether the measured PR represents native conduction or sensed/paced AV delay, and verify capture/sensing thresholds via device interrogation.",
    },
  ],
  PACEMAKER_DEMAND_INHIBITION: [
    {
      trap: "Mistaking normal demand pacemaker inhibition (when intrinsic HR > lower rate limit) for pacemaker malfunction",
      why_it_misleads: "A properly functioning demand pacemaker stays silent when the patient's native rhythm is faster than the programmed rate.",
      how_to_avoid: "Verify whether the intrinsic rate exceeds the programmed lower rate limit; only diagnose failure to pace if pauses exceed the escape interval.",
    },
  ],
  BRUGADA_TYPE_1: [
    {
      trap: "Failing to aggressively treat fever or prescribing Class I antiarrhythmics/sodium-channel blockers",
      why_it_misleads: "Fever and sodium-channel blockers (flecainide, propafenone, TCAs, local anesthetics) precipitate lethal VF storm in Brugada.",
      how_to_avoid: "Give immediate antipyretics for any fever, consult Brugadadrugs.org before prescribing, and refer to EP.",
    },
  ],
  BRUGADA_TYPE_2: [
    {
      trap: "Dismissing Saddleback V1–V2 elevation without repeating with high precordial leads (2nd/3rd ICS)",
      why_it_misleads: "Standard V1–V2 placement often masks a true Type 1 coved pattern sitting one intercostal space higher.",
      how_to_avoid: "Repeat ECG with V1–V2 moved up to the 2nd and 3rd intercostal spaces and screen for syncope or family SCD.",
    },
  ],
  BRUGADA_PATTERN_DRUG_INDUCED: [
    {
      trap: "Continuing an offending sodium-channel blocker or failing to monitor until QRS/ST normalizes",
      why_it_misleads: "Drug-induced Brugada carries acute polymorphic VT/VF risk while the drug remains active.",
      how_to_avoid: "Discontinue the offending agent immediately, monitor on telemetry, and treat fever aggressively.",
    },
  ],
  LONG_QT: [
    {
      trap: "Relying blindly on automated Bazett QTc at heart rates >100 bpm (over-correction) or <50 bpm (under-correction)",
      why_it_misleads: "Bazett's formula artificially inflates QTc in tachycardia and misses dangerous QT prolongation in bradycardia.",
      how_to_avoid: "Verify QT manually using Fridericia/Framingham formulas, check K+/Mg2+, and stop QT-prolonging drugs (Ondansetron, Macrolides, Haloperidol).",
    },
  ],
  LONG_QT_CRITICAL: [
    {
      trap: "Waiting for serum Mg2+ results before giving IV Magnesium when QTc ≥500 ms with ectopy",
      why_it_misleads: "QTc ≥500 ms carries imminent risk of Torsades de Pointes even with normal serum magnesium.",
      how_to_avoid: "Give IV MgSO4 2 g prophylactically if ectopy/bradycardia is present, replete K+ >4.0 mEq/L, and stop all QT-prolonging meds.",
    },
  ],
  SHORT_QT: [
    {
      trap: "Missing severe hypercalcemia or Digoxin effect as reversible causes of Short QT (<340–360 ms)",
      why_it_misleads: "Primary Short QT Syndrome is rare; acquired hypercalcemia (e.g., malignancy, hyperparathyroidism) is far more common.",
      how_to_avoid: "Check ionized/corrected serum Calcium and Digoxin level before diagnosing congenital Short QT Syndrome.",
    },
  ],
  HYPERKALEMIA: [
    {
      trap: "Relying on ECG sensitivity to 'rule out' severe hyperkalemia or delaying IV Calcium until labs return",
      why_it_misleads: "Up to 50% of patients with K+ >6.5 mEq/L lack classic peaked T waves, yet can arrest abruptly once QRS widens.",
      how_to_avoid: "Give IV Calcium Gluconate immediately for any QRS widening/peaked T waves in high-risk (CKD/DKA) patients while shifting K+.",
    },
  ],
  HYPERKALEMIA_SEVERE: [
    {
      trap: "Giving Insulin/Dextrose or Sodium Bicarbonate BEFORE stabilizing the cardiac membrane with IV Calcium",
      why_it_misleads: "Potassium-shifting therapies take 15–30 min to work, whereas IV Calcium protects against VF/asystole within 1–3 minutes.",
      how_to_avoid: "Always administer IV Calcium Gluconate (or Calcium Chloride) FIRST, repeat if QRS remains wide, then shift and eliminate K+.",
    },
  ],
  HYPOKALEMIA: [
    {
      trap: "Measuring the U wave as part of the T wave and failing to replete Magnesium alongside Potassium",
      why_it_misleads: "Refractory hypokalemia cannot be corrected while hypomagnesemia persists, and both synergistically trigger Torsades.",
      how_to_avoid: "Recognize fused T-U waves in V2–V4 and always check/replete Mg2+ concurrently with K+.",
    },
  ],
  TCA_TOXICITY: [
    {
      trap: "Giving Class IA/IC antiarrhythmics or Amiodarone for wide-QRS tachycardia in TCA overdose",
      why_it_misleads: "Further sodium-channel blockade worsens QRS widening and refractory hypotension.",
      how_to_avoid: "Administer IV Sodium Bicarbonate boluses (1–2 mEq/kg) titrated to QRS narrowing <100 ms and arterial pH 7.50–7.55.",
    },
  ],
  HYPOTHERMIA_OSBORN: [
    {
      trap: "Misdiagnosing Osborn J-waves as Acute STEMI or attempting aggressive defibrillation before rewarming",
      why_it_misleads: "J-point elevation in hypothermia closely mimics STEMI, and a cold myocardium (<30°C) is often refractory to shocks and drugs.",
      how_to_avoid: "Check core temperature immediately, initiate active rewarming, and handle the patient gently to avoid triggering VF.",
    },
  ],
  EARLY_REPOLARIZATION: [
    {
      trap: "Calling Benign Early Repolarization in an older patient (>40–50y) with active chest pain",
      why_it_misleads: "Early anterior STEMI frequently presents with concave ST elevation that mimics BER.",
      how_to_avoid: "Compare with prior ECGs, check Smith's 4-variable formula if uncertain, and repeat serial ECGs every 15 min.",
    },
  ],
  LVH: [
    {
      trap: "Mistaking normal secondary LVH ST elevation in V1–V3 for Anterior STEMI",
      why_it_misleads: "Deep S waves in V1–V3 naturally produce proportional discordant ST elevation (typically <25% of S-wave depth).",
      how_to_avoid: "Check clinical symptoms, ST/S proportionality, and serial ECG evolution before activating Cath Lab.",
    },
  ],
  LVH_STRAIN: [
    {
      trap: "Dismissing new deep symmetric lateral T-wave inversions as 'chronic LVH strain' without a prior ECG",
      why_it_misleads: "True LVH strain shows asymmetric T inversions; symmetric or dynamically deepening T inversions indicate superimposed ACS.",
      how_to_avoid: "Always compare with a baseline ECG and order serial hs-Troponin if the patient has ischemic symptoms.",
    },
  ],
  RVH: [
    {
      trap: "Confusing a tall R wave in V1 from RVH with Posterior STEMI, RBBB, or Type A WPW",
      why_it_misleads: "All four conditions produce a dominant R wave (R/S >1) in lead V1.",
      how_to_avoid: "Check for acute chest pain + ST depression in V1–V3 (Posterior STEMI), short PR/delta wave (WPW), or QRS ≥120 ms (RBBB).",
    },
  ],
  HCM_PATTERN: [
    {
      trap: "Misdiagnosing HCM 'dagger' Q waves as Prior Myocardial Infarction or apical T inversions as NSTEMI",
      why_it_misleads: "Deep narrow Q waves and giant precordial T inversions in a young athlete often trigger unnecessary ACS pathways.",
      how_to_avoid: "Look for narrow (<40 ms) Q waves with extreme LVH voltages and confirm septal/apical hypertrophy on Echo.",
    },
  ],
  RIGHT_ATRIAL_ENLARGEMENT: [
    {
      trap: "Overlooking underlying pulmonary hypertension, severe COPD, or acute PE when P pulmonale is present",
      why_it_misleads: "Tall peaked P waves in Lead II are a key clue to chronic or acute right-heart pressure overload.",
      how_to_avoid: "Inspect for right axis deviation, RVH, low voltage (COPD), or RV strain T inversions in V1–V4.",
    },
  ],
  ACUTE_PERICARDITIS: [
    {
      trap: "Missing STEMI by labeling focal ST elevation with reciprocal depression as 'Pericarditis'",
      why_it_misleads: "STEMI is far more common and lethal; pericarditis should NEVER have reciprocal ST depression outside aVR/V1.",
      how_to_avoid: "Verify diffuse concave STE across multiple vascular territories, PR depression (PR elevation in aVR), and ST/T ratio >0.25 in V6.",
    },
  ],
  CARDIAC_TAMPONADE_SUSPECTED: [
    {
      trap: "Waiting for classic Electrical Alternans before suspecting Tamponade (present in <25% of cases)",
      why_it_misleads: "Most tamponade ECGs show only sinus tachycardia and low QRS voltage.",
      how_to_avoid: "Perform immediate bedside POCUS/Echo whenever hypotension/tachycardia coexists with low voltage or jugular venous distension.",
    },
  ],
  PULMONARY_EMBOLISM: [
    {
      trap: "Ruling out Pulmonary Embolism because S1Q3T3 is absent, or misreading V1–V4 T inversions as Anterior ACS",
      why_it_misleads: "S1Q3T3 is present in <20% of PEs; simultaneous T inversions in Lead III AND V1–V4 strongly favor PE over ACS.",
      how_to_avoid: "Assess Wells/PERC score, SpO2, and bedside RV dilation; remember sinus tachycardia is the #1 ECG sign of PE.",
    },
  ],
  LOW_QRS_VOLTAGE: [
    {
      trap: "Forgetting to check the calibration pulse (half-standard 5 mm/mV gain creates pseudo-low voltage)",
      why_it_misleads: "Machines auto-scale to 5 mm/mV on huge LVH tracings, making normal/large voltages look falsely tiny.",
      how_to_avoid: "Verify the 10 mm calibration box first; if true low voltage, evaluate for pericardial effusion, COPD, or cardiac amyloidosis.",
    },
  ],
  LEAD_REVERSAL_RA_LA: [
    {
      trap: "Diagnosing Lateral MI or Dextrocardia from an inverted Lead I without checking precordial V1–V6",
      why_it_misleads: "RA/LA arm-lead reversal flips P, QRS, and T in Lead I and makes aVR positive.",
      how_to_avoid: "If V1–V6 R-wave progression is normal, it is RA/LA cable reversal — swap the arm leads and repeat the ECG.",
    },
  ],
  DEXTROCARDIA_LEAD_REVERSAL: [
    {
      trap: "Failing to differentiate true Dextrocardia from RA/LA Lead Reversal",
      why_it_misleads: "Both invert Lead I and make aVR positive, but only true Dextrocardia shows diminishing R waves across V1–V6.",
      how_to_avoid: "Check V1–V6 progression: normal = lead reversal; reverse progression = Dextrocardia (repeat with right-sided precordial leads V1R–V6R).",
    },
  ],
  SINUS_BRADYCARDIA: [
    {
      trap: "Missing hidden 2:1 AV block or non-conducted PACs masquerading as simple Sinus Bradycardia",
      why_it_misleads: "Blocked P waves tucked into the T wave are easily overlooked without systematic inspection.",
      how_to_avoid: "Inspect every T wave for deformity and treat only if symptomatic/unstable or caused by reversible toxicity.",
    },
  ],
  SINUS_TACHYCARDIA: [
    {
      trap: "Trying to 'treat the heart rate' with beta-blockers instead of finding the underlying shock, PE, sepsis, or bleed",
      why_it_misleads: "Sinus tachycardia is a physiological sign, not a primary arrhythmia; blunting it in hypovolemia/sepsis causes collapse.",
      how_to_avoid: "Always hunt for fever, hypoxia, anemia, PE, pain, dehydration, or hyperthyroidism — and verify rate ~150 bpm is not 2:1 Flutter.",
    },
  ],
  TACHYCARDIA_UNSPECIFIED: [
    {
      trap: "Giving AV-nodal blockers before confirming QRS width and rhythm regularity",
      why_it_misleads: "Wide-complex tachycardia could be VT or Pre-excited AFib where AV nodal blockers can precipitate VF/collapse.",
      how_to_avoid: "Classify QRS width (<120 vs ≥120 ms) and regularity on a 12-lead ECG first; cardiovert immediately if unstable.",
    },
  ],
  IRREGULAR_RHYTHM_UNSPECIFIED: [
    {
      trap: "Assuming every irregular rhythm is Atrial Fibrillation without inspecting Lead II and V1 for P waves",
      why_it_misleads: "MAT, variable-block Flutter, and frequent PACs/PVCs are all irregular but have completely different treatments.",
      how_to_avoid: "Examine a 10-second Lead II/V1 strip for distinct P waves (MAT/PACs) or sawtooth waves (Flutter).",
    },
  ],
  VAGAL_AV_BLOCK_BENIGN: [
    {
      trap: "Assuming nocturnal/vagal AV block is benign if the patient has daytime syncope or wide QRS",
      why_it_misleads: "True benign vagal block occurs only during sleep/rest with narrow QRS and resolves immediately with exertion.",
      how_to_avoid: "Confirm complete absence of daytime presyncope/syncope and verify normal exercise chronotropic response.",
    },
  ],
  HIGH_GRADE_AV_BLOCK: [
    {
      trap: "Distinguishing 2:1 or high-grade AV block (infranodal vs nodal) — never assume benign Wenckebach",
      why_it_misleads: "With 2:1 AV block there is no progressive PR prolongation to inspect; wide QRS or no response to atropine signals infranodal His-Purkinje block at high risk of sudden asystole (Marriott's 13th Ed.; ACC/AHA/HRS 2018 Bradycardia Guideline).",
      how_to_avoid: "Check QRS width, search long rhythm strips for 3:2 conduction to reveal Mobitz I vs II, prepare transcutaneous pacing pads, and avoid atropine worsening infranodal block.",
    },
  ],
  PREEXCITED_AF: [
    {
      trap: "Giving AV nodal blockers (adenosine, diltiazem, verapamil, beta-blockers, digoxin, amiodarone) in pre-excited AF",
      why_it_misleads: "Irregular wide-complex tachycardia >200 bpm can be misread as AF with aberrancy or VT; blocking the AV node forces unopposed rapid conduction down the accessory pathway, precipitating ventricular fibrillation (Goldberger's 9th Ed.; ESC 2019 SVT Guideline).",
      how_to_avoid: "Look for beat-to-beat QRS width/morphology variation with very short R-R intervals (<250 ms); use synchronized DC cardioversion if unstable or IV procainamide/ibutilide if stable.",
    },
  ],
  PULMONARY_EMBOLISM_S1Q3T3: [
    {
      trap: "Ruling out PE because S1Q3T3 is absent, or assuming anterior T-wave inversions are purely ACS",
      why_it_misleads: "S1Q3T3 is insensitive (~10-20%) while sinus tachycardia is most common; simultaneous T-wave inversions in V1-V4 AND inferior leads (III/aVF) strongly favor acute RV strain/PE over isolated LAD ischemia (Marriott's 13th Ed.; Pocket Cardiology).",
      how_to_avoid: "Correlate with SpO2, tachypnea, D-dimer/Wells score, bedside RV strain on POCUS, and CT pulmonary angiography rather than relying on S1Q3T3 alone.",
    },
  ],
  TCA_SODIUM_BLOCKADE: [
    {
      trap: "Missing terminal R wave in aVR (>3 mm) and QRS widening (>100 ms) in sodium-channel blocker toxicity",
      why_it_misleads: "Early TCA/sodium-channel toxicity mimics simple sinus tachycardia or RBBB until sudden seizures, wide-complex VT, or cardiac arrest occur (Goldberger's 9th Ed.; Marriott's 13th Ed.).",
      how_to_avoid: "Measure QRS duration (>100 ms predicts seizures; >160 ms predicts VT) and R/S ratio in aVR (>0.7); give immediate IV sodium bicarbonate boluses targeting pH 7.45-7.55 and avoid Class Ia/Ic antiarrhythmics.",
    },
  ],
};


export interface MatchedCaseResult {
  case_id: string;
  similarity: number;
  matched_features: string[];
  final_diagnosis: string;
  diagnosis_codes: string[];
  urgency: string;
  presentation: string;
  age: number | null;
  sex: string | null;
  ecg_findings: string[];
  pitfalls: CasePitfall[];
  teaching_points: string[];
  next_steps: string[];
}

export interface ConditionalPitfallCheck {
  id: string;
  flagKey: keyof WizardFeatures;
  question_ar: string;
  question_en: string;
  why_ar: string;
  why_en: string;
  severity: "critical" | "warning" | "info";
}

export interface ContextAdjustment {
  code: string;
  urgency: UrgencyLevel;
  title_en: string;
  title_ar: string;
  reason_en: string;
  reason_ar: string;
  action_en: string;
  action_ar: string;
  demotesCodes?: string[];
  referenceCaseId?: string;
}

export interface HybridDiagnosisResult {
  rulesResult: ECGInterpretationResult;
  finalUrgency: UrgencyLevel;
  primaryFindings: FusedECGFinding[];
  unverifiedSignals?: FusedECGFinding[];
  suppressedFindings?: (FusedECGFinding & { suppressedReasonEn: string; suppressedReasonAr: string })[];
  stEstimatePrompt?: { en: string; ar: string } | null;
  contextAdjustments: ContextAdjustment[];
  conditionalChecks: ConditionalPitfallCheck[];
  matchedCases: MatchedCaseResult[];
  aggregatedPitfalls: (CasePitfall & { from_diagnosis: string })[];
  lookAlikeWarnings: { code: string; label_en: string; label_ar: string }[];
  sourceConflict?: SourceConflictWarning | null;
  cardMode?: CardMode;
  cardsAutoDisabled?: boolean;
  standaloneWarnings?: StandaloneCardWarning[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const KB_CASES: any[] = Array.isArray((rawCasesKb as any)?.cases) ? (rawCasesKb as any).cases : [];

const URGENCY_PRIORITY: Record<UrgencyLevel, number> = {
  CRITICAL: 1,
  URGENT: 2,
  ABNORMAL: 3,
  NORMAL: 4,
};

const URGENCY_LABELS: Record<UrgencyLevel, { en: string; ar: string }> = {
  CRITICAL: { en: "CRITICAL — Immediate Action", ar: "حرج — تدخل فوري" },
  URGENT: { en: "URGENT — Prompt Evaluation", ar: "عاجل — تقييم سريع" },
  ABNORMAL: { en: "ABNORMAL — Clinical Review", ar: "غير طبيعي — مراجعة سريرية" },
  NORMAL: { en: "ROUTINE / BENIGN PATTERN", ar: "نمط حميد / روتيني" },
};

function jaccard(a: string[], b: string[]): number {
  if (!a.length && !b.length) return 0;
  const setA = new Set(a.map((x) => x.toUpperCase()));
  const setB = new Set(b.map((x) => x.toUpperCase()));
  let inter = 0;
  setA.forEach((v) => {
    if (setB.has(v)) inter += 1;
  });
  const union = setA.size + setB.size - inter;
  return union === 0 ? 0 : inter / union;
}

/**
 * Build ECGInput for deterministic ecgRules.ts from WizardFeatures.
 * Applies paper-speed calibration correction if user recorded at 50 mm/s.
 */
export function buildEcgInputFromWizard(f: WizardFeatures): ECGInput {
  const speedScale = f.paper_speed_mm_s === 50 ? 0.5 : 1;

  const hr =
    f.hr_bpm != null
      ? Math.round(f.hr_bpm * (f.paper_speed_mm_s === 50 ? 2 : 1))
      : undefined;
  const pr = f.pr_ms != null ? Math.round(f.pr_ms * speedScale) : undefined;
  const qrs = f.qrs_ms != null ? Math.round(f.qrs_ms * speedScale) : undefined;
  const qt = f.qt_ms != null ? Math.round(f.qt_ms * speedScale) : undefined;

  const erLeads =
    f.early_repolarization_leads && f.early_repolarization_leads.length > 0
      ? f.early_repolarization_leads
      : f.early_repolarization && f.st_elevation_leads.length >= 3
        ? f.st_elevation_leads
        : undefined;

  return {
    hr_bpm: hr,
    pr_ms: pr,
    qrs_ms: qrs,
    qt_ms: qt,
    qtc_hr_bpm: f.qtc_hr_bpm ?? undefined,
    qtc_qrs_ms: f.qtc_qrs_ms ?? undefined,
    qtc_source: f.qtc_source ?? (
      ["model_fallback", "ai_regressor", "pixel_estimate", "auto_waveform"].includes(String(f.measurement_provenance?.qt_ms?.source ?? ""))
        ? "ai_intervals"
        : undefined
    ),
    qtc_ai_unreliable: f.qtc_ai_unreliable ?? undefined,
    age: f.age ?? undefined,
    age_band: f.age_band ?? undefined,
    sex: f.sex ?? undefined,
    axis_deg: f.axis_deg ?? undefined,
    rhythm_class: f.rhythm_class ?? undefined,
    rr_pattern: f.rhythm_class ?? undefined,
    p_wave_status: f.p_wave_status ?? undefined,
    pr_class: f.pr_class ?? undefined,
    qrs_width_class: f.qrs_width_class ?? undefined,
    fibrillatory_waves: f.fibrillatory_waves || undefined,
    sawtooth_flutter_waves: f.sawtooth_flutter || undefined,
    delta_wave: f.delta_wave || undefined,
    av_dissociation: f.av_dissociation || undefined,
    av_block_type: f.av_block_type ?? undefined,
    qrs_morphology:
      f.qrs_morphology === "rbbb"
        ? "RBBB"
        : f.qrs_morphology === "lbbb"
          ? "LBBB"
          : f.qrs_morphology === "atypical_rbbb"
            ? "atypical_RBBB"
            : undefined,
    pacing_spikes: f.pacing_spikes || f.qrs_morphology === "paced" ? true : undefined,
    low_voltage: f.low_voltage || undefined,
    lvh_voltage: f.lvh_voltage || undefined,
    lafb: f.lafb || undefined,
    lafb_corroborated:
      (f.ai_predictions || []).some(
        (p) => p && p.code === "FASCICULAR_BLOCK" && typeof p.prob === "number" && p.prob >= 0.20
      ) && typeof f.axis_deg === "number" && f.axis_deg <= -45
        ? true
        : undefined,
    lpfb: f.lpfb || undefined,
    p_qrs_ratio: f.p_qrs_ratio ?? undefined,
    atrial_rate_bpm: f.atrial_rate_bpm ?? undefined,
      atrial_source: f.atrial_source ?? undefined,
    nonconducted_p_waves: f.nonconducted_p_waves || undefined,
    pr_constant_before_drop: f.pr_constant_before_drop ?? undefined,
    max_rr_ratio: f.max_rr_ratio ?? undefined,
    rr_cv: f.rr_cv ?? undefined,
    n_beats: f.n_beats ?? undefined,
    ectopy_pattern: f.ectopy_pattern ?? undefined,
    premature_beats_wide: f.premature_beats_wide ?? undefined,
    r_v1_mm: f.r_v1_mm ?? undefined,
    s_v1_mm: f.s_v1_mm ?? undefined,
    r_v5_mm: f.r_v5_mm ?? undefined,
    r_v6_mm: f.r_v6_mm ?? undefined,
    r_avl_mm: f.r_avl_mm ?? undefined,
    s_v3_mm: f.s_v3_mm ?? undefined,
    v1_r_to_s_ratio: f.v1_r_to_s_ratio ?? undefined,
    tall_r_v1_v2: f.tall_r_v1_v2 || undefined,
    upright_t_v1_v3: f.upright_t_v1_v3 || undefined,
    // FIX 1: Pixel-extractor ST/T-wave values MUST NOT trigger ischemia/STEMI rules on their own without AI or clinician corroboration
    ...(() => {
      const isPixelSt = f.st_provenance === "pixel_estimate";
      const aiCorroboratesIschemia = (f.ai_predictions || []).some(
        (p) =>
          p &&
          typeof p.prob === "number" &&
          p.prob >= 0.25 &&
          ["STEMI", "NSTEMI_ISCHEMIA", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "POSTERIOR_STEMI", "WELLENS_SYNDROME", "LMCA_OCCLUSION"].includes(
            p.code || ""
          )
      );
      const allowSt = !isPixelSt || aiCorroboratesIschemia;
      return {
        st_elevation_leads: allowSt && f.st_elevation_leads.length ? f.st_elevation_leads : undefined,
        st_elevation_mm: allowSt && f.st_elevation_mm && Object.keys(f.st_elevation_mm).length ? f.st_elevation_mm : undefined,
        st_depression_leads: allowSt && f.st_depression_leads.length ? f.st_depression_leads : undefined,
        t_wave_inversion_leads: allowSt && f.t_wave_inversion_leads.length ? f.t_wave_inversion_leads : undefined,
        peaked_t_waves: allowSt && f.peaked_t_waves ? true : undefined,
        brugada_pattern: allowSt ? (f.brugada_pattern ?? undefined) : undefined,
      };
    })(),
    q_wave_leads: f.q_wave_leads.length ? f.q_wave_leads : undefined,
    early_repolarization_leads: erLeads,
    st_morphology_concave: f.st_morphology_concave || undefined,
    pr_depression: f.pr_depression || undefined,
    wellens_pattern: f.wellens_pattern ?? undefined,
    prominent_u_waves: f.prominent_u_waves || undefined,
    on_digoxin: f.on_digoxin || undefined,
    hypo_k_or_diuretics: f.hypo_k_or_diuretics || undefined,
    osborn_j_waves: f.osborn_j_waves || undefined,
    polymorphic_vt: f.polymorphic_vt || undefined,
    s1q3t3: f.s1q3t3 || undefined,
    rv_strain_twi_v1_v4: f.rv_strain_twi_v1_v4 || undefined,
  };
}

/**
 * The visual model exposes one combined LVH_RVH class, so a right ventricular diagnosis had no code
 * of its own and never reached the report. Split the class with the evidence the engine already
 * holds: which ventricle carries the strain pattern, the V1 R/S relationship when it was measured,
 * and the frontal axis. When none of that decides, the combined class is kept as it arrived.
 */
export function splitHypertrophyCode(f: WizardFeatures): "LVH" | "RVH" | "LVH_RVH" {
  const axis = typeof f.axis_deg === "number" && Number.isFinite(f.axis_deg) ? f.axis_deg : null;
  const twi = (f.t_wave_inversion_leads || []).map((l) => l.toUpperCase());
  const rightStrain = twi.filter((l) => ["V1", "V2", "V3"].includes(l)).length >= 2;
  const leftStrain = twi.filter((l) => ["I", "AVL", "V5", "V6"].includes(l)).length >= 2;
  const dominantRv1 = (f.v1_r_to_s_ratio != null && f.v1_r_to_s_ratio > 1) || (f.r_v1_mm != null && f.r_v1_mm >= 7);
  if (rightStrain && !leftStrain) return "RVH";
  if (dominantRv1 && axis != null && axis >= 90) return "RVH";
  if (leftStrain) return "LVH";
  if (axis != null && axis >= 110) return "RVH";
  // A known, non-rightward axis with no right-sided strain is left ventricular hypertrophy: it is
  // the far more common pattern, and calling it right-sided would need evidence that is not here.
  if (axis != null) return "LVH";
  return "LVH_RVH";
}

/**
 * Weighted Case-Based Reasoning matcher against ecg_cases_kb_v2.json (40 verified cases).
 * Never exposes textbook page numbers.
 */
export function matchCases(f: WizardFeatures, k = 3): MatchedCaseResult[] {
  const scored: MatchedCaseResult[] = [];

  for (const c of KB_CASES) {
    const inp = c.ecg_input || {};
    let score = 0;
    let maxPossible = 0;
    const matched: string[] = [];

    // Categorical ECG features (high weight)
    if (f.rhythm_class && inp.rhythm_class) {
      maxPossible += 2.0;
      if (f.rhythm_class === inp.rhythm_class) {
        score += 2.0;
        matched.push(`Rhythm: ${f.rhythm_class}`);
      }
    }
    if (f.qrs_width_class && inp.qrs_width_class) {
      maxPossible += 1.5;
      if (f.qrs_width_class === inp.qrs_width_class) {
        score += 1.5;
        matched.push(`QRS: ${f.qrs_width_class}`);
      }
    }
    if (f.pr_class && inp.pr_class) {
      maxPossible += 1.5;
      if (f.pr_class === inp.pr_class) {
        score += 1.5;
        matched.push(`PR: ${f.pr_class}`);
      }
    }
    if (f.p_wave_status && inp.p_wave_status) {
      maxPossible += 1.5;
      if (f.p_wave_status === inp.p_wave_status) {
        score += 1.5;
        matched.push(`P waves: ${f.p_wave_status}`);
      }
    }
    if (f.brugada_pattern || inp.brugada_pattern) {
      maxPossible += 3.0;
      if (f.brugada_pattern && inp.brugada_pattern === f.brugada_pattern) {
        score += 3.0;
        matched.push(`Brugada ${f.brugada_pattern}`);
      }
    }
    if (f.delta_wave || inp.delta_wave) {
      maxPossible += 2.5;
      if (f.delta_wave && inp.delta_wave) {
        score += 2.5;
        matched.push("Delta wave");
      }
    }
    if (f.pacing_spikes || inp.pacing_spikes) {
      maxPossible += 2.5;
      if (f.pacing_spikes && inp.pacing_spikes) {
        score += 2.5;
        matched.push("Pacing spikes");
      }
    }
    if (f.polymorphic_vt || inp.polymorphic_vt) {
      maxPossible += 3.0;
      if (f.polymorphic_vt && inp.polymorphic_vt) {
        score += 3.0;
        matched.push("Polymorphic VT / TdP");
      }
    }
    if (f.lvh_voltage || inp.lvh_voltage) {
      maxPossible += 2.0;
      if (f.lvh_voltage && inp.lvh_voltage) {
        score += 2.0;
        matched.push("LVH voltage");
      }
    }
    if (f.early_repolarization || (inp.early_repolarization_leads && inp.early_repolarization_leads.length)) {
      maxPossible += 2.5;
      if (f.early_repolarization && inp.early_repolarization_leads?.length) {
        score += 2.5;
        matched.push("Early repolarization");
      }
    }

    // Lead-set overlaps
    const caseSte = Array.isArray(inp.st_elevation_leads) ? inp.st_elevation_leads : [];
    if (f.st_elevation_leads.length || caseSte.length) {
      maxPossible += 2.5;
      const j = jaccard(f.st_elevation_leads, caseSte);
      if (j > 0) {
        score += 2.5 * j;
        matched.push(`ST↑ leads overlap`);
      }
    }
    const caseTwi = Array.isArray(inp.t_wave_inversion_leads) ? inp.t_wave_inversion_leads : [];
    if (f.t_wave_inversion_leads.length || caseTwi.length) {
      maxPossible += 2.0;
      const j = jaccard(f.t_wave_inversion_leads, caseTwi);
      if (j > 0) {
        score += 2.0 * j;
        matched.push(`TWI leads overlap`);
      }
    }
    const caseQ = Array.isArray(inp.q_wave_leads) ? inp.q_wave_leads : [];
    if (f.q_wave_leads.length || caseQ.length) {
      maxPossible += 1.5;
      const j = jaccard(f.q_wave_leads, caseQ);
      if (j > 0) {
        score += 1.5 * j;
        matched.push(`Q-wave leads overlap`);
      }
    }

    // Context-boost signals (crucial for mimics!)
    const codes: string[] = Array.isArray(c.diagnosis_codes) ? c.diagnosis_codes : [];
    if (f.is_competitive_athlete && (codes.includes("ATHLETE_HEART") || codes.includes("HCM_PATTERN") || codes.includes("VAGAL_AV_BLOCK_BENIGN"))) {
      score += 2.2;
      maxPossible += 2.2;
      matched.push("Competitive Athlete context");
    }
    if (f.is_competitive_athlete && f.asymptomatic_nocturnal && codes.includes("VAGAL_AV_BLOCK_BENIGN")) {
      score += 2.5;
      maxPossible += 2.5;
      matched.push("Nocturnal asymptomatic context");
    }
    if ((f.fever_or_cocaine_or_sodium_blocker || f.temp_status === "fever") && codes.includes("BRUGADA_PATTERN_DRUG_INDUCED")) {
      score += 2.5;
      maxPossible += 2.5;
      matched.push("Drug/Fever trigger");
    }
    if ((f.dka_ckd_or_high_k || f.glucose_status === "high") && (codes.includes("HYPERKALEMIA") || codes.includes("HYPERKALEMIA_SEVERE"))) {
      score += 2.5;
      maxPossible += 2.5;
      matched.push("Hyperkalemia / CKD / DKA context");
    }
    if (f.tremor_or_nebulizer_or_loose_lead && codes.includes("ARTIFACT_LEAD_FAULT")) {
      score += 3.0;
      maxPossible += 3.0;
      matched.push("Artifact / Lead fault context");
    }
    if (f.has_pacemaker && (codes.includes("PACEMAKER_DEMAND_INHIBITION") || codes.includes("PACEMAKER_RHYTHM"))) {
      score += 2.0;
      maxPossible += 2.0;
      matched.push("Pacemaker history");
    }
    if (f.post_emotional_stress && codes.includes("TAKOTSUBO_CARDIOMYOPATHY")) {
      score += 2.5;
      maxPossible += 2.5;
      matched.push("Emotional/Physical stress trigger");
    }

    const sim = maxPossible > 0 ? Math.min(1, score / maxPossible) : 0;
    if (sim >= 0.25 && matched.length > 0) {
      scored.push({
        case_id: c.case_id,
        similarity: Math.round(sim * 100) / 100,
        matched_features: matched,
        final_diagnosis: c.final_diagnosis,
        diagnosis_codes: codes,
        urgency: c.urgency || "unknown",
        presentation: c.clinical_context?.presentation || "",
        age: c.clinical_context?.age ?? null,
        sex: c.clinical_context?.sex ?? null,
        ecg_findings: Array.isArray(c.ecg_findings) ? c.ecg_findings : [],
        pitfalls: Array.isArray(c.pitfalls) ? c.pitfalls : [],
        teaching_points: Array.isArray(c.teaching_points) ? c.teaching_points : [],
        next_steps: Array.isArray(c.next_steps) ? c.next_steps : [],
      });
    }
  }

  return scored.sort((a, b) => b.similarity - a.similarity).slice(0, k);
}

/**
 * Conditional 1-tap pitfall checks that surface dynamically based on selected ECG pattern.
 */
function buildConditionalChecks(f: WizardFeatures, activePrimaryCodes: Set<string>): ConditionalPitfallCheck[] {
  const checks: ConditionalPitfallCheck[] = [];
  // Defect 4 (Round 4): Gate hyperkalemia pitfall strictly on confirmed STEMI/MI in primary list, never raw lead arrays
  const hasPrimaryStemi = Array.from(activePrimaryCodes).some((c) => c.includes("STEMI") || c.endsWith("_MI"));

  if (hasPrimaryStemi && !f.dka_ckd_or_high_k) {
    checks.push({
      id: "chk_hyperk",
      flagKey: "dka_ckd_or_high_k",
      question_ar: "فحص فخ سريري: هل المريض لديه فشل كلوي (CKD) أو DKA أو اشتباه ارتفاع بوتاسيوم؟",
      question_en: "Pitfall Check: Does the patient have CKD, DKA, or suspected hyperkalemia?",
      why_ar: "ارتفاع البوتاسيوم الشديد (K+ > 7) قد يحاكي جلطة STEMI تماماً ويحتاج كالسيوم وريدي فوراً.",
      why_en: "Severe hyperkalemia (K+ > 6.5 mmol/L) can mimic acute STEMI/OMI, de Winter, or Brugada patterns and requires immediate IV calcium.",
      severity: "critical",
    });
  }

  const hrForVagal = f.hr_bpm ?? null;
  if (
    (hrForVagal == null || hrForVagal <= 65) &&
    (activePrimaryCodes.has("COMPLETE_HEART_BLOCK") ||
      activePrimaryCodes.has("HIGH_GRADE_OR_2_TO_1_AV_BLOCK") ||
      activePrimaryCodes.has("PAUSES_POSSIBLE_AV_BLOCK")) &&
    !(f.is_competitive_athlete && f.asymptomatic_nocturnal)
  ) {
    checks.push({
      id: "chk_athlete_vagal",
      flagKey: "asymptomatic_nocturnal",
      question_ar: "فحص فخ سريري: هل حدث التوقف أثناء النوم بدون أعراض في رياضي محترف (تمرين شاق يومياً)؟",
      question_en: "Pitfall Check: Did pauses occur asymptomatically during sleep in a competitive athlete?",
      why_ar: "الإحصار العصبى الليلي الحميد لدى الرياضيين المحترفين قد يبدو كـ Complete Heart Block ولا يحتاج Pacemaker.",
      why_en: "Benign nocturnal vagal AV block in competitive athletes mimics CHB and does NOT need a pacemaker.",
      severity: "warning",
    });
  }

  if (f.brugada_pattern && !f.fever_or_cocaine_or_sodium_blocker) {
    checks.push({
      id: "chk_brugada_drug",
      flagKey: "fever_or_cocaine_or_sodium_blocker",
      question_ar: "فحص فخ سريري: هل توجد حمى أو تعاطي كوكايين أو دواء حاصر لقنوات الصوديوم؟",
      question_en: "Pitfall Check: Is there fever, cocaine use, or a sodium-channel blocker?",
      why_ar: "قد يكون نمط بروجادا مكتسباً وعابراً يزول بعلاج السبب أو خفض الحرارة.",
      why_en: "Transient acquired/drug-induced Brugada pattern resolves once fever or offending drug is treated.",
      severity: "warning",
    });
  }

  if (
    (f.sawtooth_flutter || f.rhythm_class === "irregularly_irregular" || f.polymorphic_vt) &&
    !f.tremor_or_nebulizer_or_loose_lead
  ) {
    checks.push({
      id: "chk_artifact",
      flagKey: "tremor_or_nebulizer_or_loose_lead",
      question_ar: "فحص فخ سريري: هل المريض يرتعش، يستخدم نيبولايزر، أو يوجد Lead واحد طبيعي تماماً؟",
      question_en: "Pitfall Check: Is there tremor, nebulizer use, or a completely normal single lead?",
      why_ar: "تشويش الأقطاب أو النيبولايزر قد يحاكي Flutter أو VT؛ تأكد من الكابلات قبل إعطاء أدوية.",
      why_en: "Electrode/nebulizer artifact mimics atrial flutter or VT; verify leads before antiarrhythmics.",
      severity: "info",
    });
  }

  // Defect 4 (Round 4): Gate HCM/athlete pitfall strictly on confirmed primary findings, never raw TWI lead arrays
  if (
    (activePrimaryCodes.has("NSTEMI_ISCHEMIA") || activePrimaryCodes.has("LVH_STRAIN") || activePrimaryCodes.has("WELLENS_SYNDROME")) &&
    !f.is_competitive_athlete &&
    !f.chest_pain_or_shock
  ) {
    checks.push({
      id: "chk_hcm_athlete",
      flagKey: "is_competitive_athlete",
      question_ar: "فحص فخ سريري: هل المريض شاب أو رياضي محترف (تمرين شاق يومياً) بدون ألم صدري؟",
      question_en: "Pitfall Check: Is the patient young or a competitive athlete without chest pain?",
      why_ar: "انقلاب موجة T العميق في الرياضي الشاب قد يعني اعتلال عضلة القلب الضخامي (HCM) وليس مجرد NSTEMI.",
      why_en: "Deep T-wave inversion in a young competitive athlete strongly suggests HCM rather than NSTEMI.",
      severity: "warning",
    });
  }

  return checks;
}

/**
 * Full Hybrid Diagnostic Fusion:
 * Combines deterministic ecgRules.ts + ecg_cases_kb_v2.json Case-Based Reasoning + Context Overrides.
 */
/**
 * Evidence-Based Cardiology Vitals x Clinical Course x Hemodynamics Engine (v6.1)
 * Strictly ECG-corroborated (0% false positives on Normal Sinus Rhythm).
 * Enhances urgency, ranking, immediate actions, and standalone safety warnings using:
 *   1) symptom_onset (acute <48h | subacute 2d-2w | chronic >2w)
 *   2) hemodynamic_unstable (ACLS unstable tachy/brady protocols)
 *   3) bp_status (high -> HTN LVH strain / dissection-fibrinolysis guard; low -> RVMI / Tamponade / Massive PE / ACLS shock)
 *   4) spo2_status (low <92% -> Hypoxemic PE/RV strain, COPD/MAT, Killip III/IV pulmonary edema, hypoxic bradycardia)
 */
function applyCardiologyCourseAndVitalsRules(
  findings: FusedECGFinding[],
  f: WizardFeatures,
  warnings: StandaloneCardWarning[]
): { findings: FusedECGFinding[]; warnings: StandaloneCardWarning[] } {
  if (!findings || findings.length === 0) return { findings, warnings };

  const outWarnings = [...warnings];
  const pushWarn = (code: string, text_en: string, text_ar: string) => {
    if (!outWarnings.some((w) => w.code === code)) {
      outWarnings.push({ code, text_en, text_ar });
    }
  };

  const onset = f.symptom_onset ?? "acute";
  const isUnstable = Boolean(f.hemodynamic_unstable || f.bp_status === "low");
  const isLowBp = f.bp_status === "low";
  const isHighBp = f.bp_status === "high";
  const isLowSpo2 = f.spo2_status === "low";

  const upgradeUrgency = (item: FusedECGFinding, target: UrgencyLevel): FusedECGFinding => {
    const order: Record<UrgencyLevel, number> = { CRITICAL: 4, URGENT: 3, ABNORMAL: 2, NORMAL: 1 };
    if ((order[target] ?? 0) <= (order[item.urgency] ?? 0)) return item;
    return {
      ...item,
      urgency: target,
      priority: URGENCY_PRIORITY[target],
      urgency_label_en: URGENCY_LABELS[target].en,
      urgency_label_ar: URGENCY_LABELS[target].ar,
    };
  };

  const prependAction = (item: FusedECGFinding, en: string, ar: string): FusedECGFinding => {
    const curEn = item.immediate_action_en || "";
    const curAr = item.immediate_action_ar || "";
    if (curEn.includes(en.slice(0, 28))) return item;
    return {
      ...item,
      immediate_action_en: curEn ? `${en} ${curEn}` : en,
      immediate_action_ar: curAr ? `${ar} ${curAr}` : ar,
    };
  };

  const appendExpl = (item: FusedECGFinding, en: string, ar: string): FusedECGFinding => {
    const curEn = item.explanation_en || "";
    const curAr = item.explanation_ar || "";
    if (curEn.includes(en.slice(0, 28))) return item;
    return {
      ...item,
      explanation_en: curEn ? `${curEn} ${en}` : en,
      explanation_ar: curAr ? `${curAr} ${ar}` : ar,
    };
  };

  const STEMI_CODES = new Set(["STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "POSTERIOR_MI", "DE_WINTER_T_WAVES", "WELLENS_SYNDROME"]);
  const AFIB_FLUTTER_CODES = new Set(["AFIB", "ATRIAL_FIBRILLATION", "AFIB_RVR", "ATRIAL_FLUTTER"]);
  const UNSTABLE_TACHY_CODES = new Set(["SVT", "AVNRT", "AFIB", "ATRIAL_FIBRILLATION", "AFIB_RVR", "ATRIAL_FLUTTER", "VENTRICULAR_TACHYCARDIA", "PRE_EXCITED_AFIB", "AT_ECTOPIC"]);
  const BRADY_BLOCK_CODES = new Set(["SINUS_BRADYCARDIA", "BRADYCARDIA", "JUNCTIONAL_RHYTHM", "HIGH_GRADE_AV_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "COMPLETE_HEART_BLOCK", "SECOND_DEGREE_AV_BLOCK_MOBITZ_II"]);
  const PE_STRAIN_CODES = new Set(["PULMONARY_EMBOLISM", "S1Q3T3", "RV_STRAIN", "ACUTE_COR_PULMONALE"]);
  const COPD_CODES = new Set(["MULTIFOCAL_ATRIAL_TACHYCARDIA", "MAT", "P_PULMONALE", "RIGHT_AXIS_DEVIATION", "COPD_PATTERN"]);
  const NORMAL_CODES = new Set(["NORMAL_SINUS_RHYTHM", "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS", "AI_NORMAL_SINUS_RHYTHM"]);

  const activeCodes = new Set(findings.map((x) => x.code));
  const hasStemi = findings.some((x) => STEMI_CODES.has(x.code));
  const isOnlyNormal = findings.every((x) => NORMAL_CODES.has(x.code));

  // Safety Guard: Normal ECG + Shock / Hypotension / Hypoxia -> NEVER invent a fake arrhythmia; emit vital instability warning
  if (isOnlyNormal) {
    if (isUnstable || isLowSpo2) {
      pushWarn(
        "NORMAL_ECG_WITH_VITAL_INSTABILITY",
        "ECG tracing appears normal, but the patient is hemodynamically unstable or hypoxic — do NOT reassure; evaluate for non-cardiac shock, sepsis, hemorrhage, early PE, tamponade, and repeat serial ECG in 10–15 min.",
        "تخطيط القلب يبدو طبيعياً، لكن المريض يعاني من عدم استقرار حيوي أو نقص أكسجين — لا تطمئن؛ قيّم فوراً أسباب الصدمة غير القلبية أو الجلطة الرئوية المبكرة أو الانصباب التاموري وأعد التخطيط خلال 10–15 دقيقة."
      );
    }
    return { findings, warnings: outWarnings };
  }

  let updated = findings.map((raw) => {
    let item = raw;
    const code = item.code;

    // === 1. CLINICAL COURSE (symptom_onset) ===
    // 1a. AFib / AFlutter <48h vs >48h (ESC/AHA Stroke & Cardioversion Safety Guard)
    if (AFIB_FLUTTER_CODES.has(code)) {
      if (onset === "subacute" || onset === "chronic") {
        item = prependAction(
          item,
          "DURATION >48h STROKE GUARD: Do NOT perform elective cardioversion without ≥3 weeks therapeutic anticoagulation or TEE excluding LA thrombus (unless hemodynamically unstable). Prioritize rate control & anticoagulation.",
          "تحذير جلطة دماغية (مدة >48 ساعة): يُمنع تقويم النظم الاختياري قبل 3 أسابيع من مضادات التجلط أو إيكو بالمنظار (TEE) لنفي جلطة الأذين الأيسر (إلا في عدم الاستقرار الحيوي). ركّز على ضبط السرعة والسيولة."
        );
        pushWarn(
          "AFIB_OVER_48H_ANTICOAG_GUARD",
          "AFib/Flutter >48h duration: TEE or ≥3 weeks anticoagulation required before cardioversion (unless unstable).",
          "رجفان/رفرفة أذينية لأكثر من 48 ساعة: يلزم TEE أو سيولة 3 أسابيع قبل تقويم النظم (إلا إذا كان المريض غير مستقر)."
        );
      } else if (onset === "acute" && !isUnstable) {
        item = appendExpl(
          item,
          "Acute onset (<48h) keeps the early rhythm-control / cardioversion window open alongside CHA₂DS₂-VASc anticoagulation assessment.",
          "البداية الحادة (<48 ساعة) تُبقي نافذة تقويم النظم المبكر متاحة مع تقييم السيولة حسب CHA₂DS₂-VASc."
        );
      }
    }

    // 1b. STEMI / Q-waves x Clinical Course (Chronic LV Aneurysm Guard vs Subacute Late Presenter vs Acute Reperfusion)
    if (STEMI_CODES.has(code)) {
      if (onset === "chronic" && !f.chest_pain_or_shock && !isUnstable) {
        item = appendExpl(
          item,
          "Chronic course (>2 weeks) without acute chest pain or shock raises suspicion for persistent ST elevation from Left Ventricular Aneurysm / Prior MI rather than hyperacute occlusion — compare with prior ECG and perform bedside Echo before fibrinolysis.",
          "المسار المزمن (>أسبوعين) بدون ألم صدري حاد أو صدمة يرجّح ارتفاع ST المستمر الناتج عن تمدد البطين الأيسر (LV Aneurysm) أو جلطة قديمة — قارن بتخطيط سابق واعمل إيكو بجانب السرير قبل أي مذيب للجلطة."
        );
        pushWarn(
          "CHRONIC_STE_LV_ANEURYSM_GUARD",
          "Persistent ST elevation with chronic (>2w) asymptomatic course: rule out LV aneurysm / prior MI via prior ECG & bedside Echo before fibrinolysis.",
          "ارتفاع ST مع مسار مزمن (>أسبوعين) بدون ألم حاد: استبعد تمدد البطين الأيسر / جلطة قديمة بمقارنة تخطيط سابق وإيكو قبل إعطاء مذيب للجلطة."
        );
      } else if (onset === "subacute") {
        item = appendExpl(
          item,
          "Subacute course (2d–2w) suggests a late-presenting / evolving MI — evaluate for ongoing ischemia, heart failure, or mechanical complications (papillary rupture, VSD, Dressler pericarditis).",
          "المسار تحت الحاد (يومين–أسبوعين) يشير لجلطة متأخرة/متطورة — قيّم وجود إقفار مستمر أو فشل قلب أو مضاعفات ميكانيكية."
        );
      } else if (onset === "acute") {
        item = { ...item, rankScore: Math.min(1, (item.rankScore ?? 0.85) + 0.04) };
      }
    }

    // 1c. Acute LBBB + Ischemic Symptoms -> Modified Sgarbossa & CRITICAL Escalation
    if (code === "LBBB" && onset === "acute" && (f.chest_pain_or_shock || isUnstable)) {
      item = upgradeUrgency(item, "CRITICAL");
      item = prependAction(
        item,
        "ACUTE / PRESUMED-NEW LBBB WITH ISCHEMIC SYMPTOMS: Apply Modified Sgarbossa Criteria immediately, check serial ECGs/troponin, and evaluate for emergent Cath Lab activation.",
        "إحصار غصن أيسر حاد مع أعراض إقفار: طبّق معايير Sgarbossa المعدّلة فوراً وتابع التخطيط والتروبونين مع تقييم القسطرة العاجلة."
      );
    }

    // 1d. Acute High-Grade / Complete Heart Block -> Reversible Causes First
    if ((code === "COMPLETE_HEART_BLOCK" || code === "HIGH_GRADE_AV_BLOCK" || code === "HIGH_GRADE_OR_2_TO_1_AV_BLOCK") && onset === "acute") {
      item = appendExpl(
        item,
        "Acute onset (<48h) mandates immediate screening for reversible causes (Inferior STEMI / RCA occlusion, Hyperkalemia, Digoxin/Beta-blocker/CCB toxicity) before permanent pacing.",
        "البداية الحادة (<48 ساعة) تستلزم استبعاد الأسباب القابلة للعكس فوراً (جلطة سفلية، فرط بوتاسيوم، تسمم دوائي) قبل منظم الضربات الدائم."
      );
    }

    // 1e. Chronic Pericarditis / Low Voltage -> Effusion / Constrictive Workup
    if ((code === "ACUTE_PERICARDITIS" || code === "LOW_QRS_VOLTAGE") && onset === "chronic") {
      item = appendExpl(
        item,
        "Chronic course (>2w) warrants transthoracic Echo to evaluate for chronic pericardial effusion or constrictive pericarditis.",
        "المسار المزمن (>أسبوعين) يستدعي عمل إيكو لتقييم الانصباب التاموري المزمن أو التهاب التامور العاصر."
      );
    }

    // === 2. BLOOD PRESSURE (bp_status: high | low) ===
    // 2a. Severe Hypertension + STEMI / NSTEMI + Chest Pain -> Fibrinolysis Contraindication & Aortic Dissection Guard
    if (isHighBp && (STEMI_CODES.has(code) || code === "NSTEMI_ISCHEMIA") && f.chest_pain_or_shock) {
      item = prependAction(
        item,
        "HIGH BP SAFETY GUARD: Screen for Acute Aortic Dissection (bilateral arm BP, tearing back pain) and confirm BP <180/110 before any fibrinolysis.",
        "تحذير ضغط مرتفع: استبعد تسلخ الأورطى الحاد (قِس الضغط بالذراعين) وتأكد من خفض الضغط تحت 180/110 قبل أي مذيب للجلطة."
      );
      pushWarn(
        "HTN_DISSECTION_FIBRINOLYSIS_GUARD",
        "High BP with acute ischemic chest pain: rule out Acute Aortic Dissection and verify BP <180/110 before thrombolysis.",
        "ضغط مرتفع مع ألم صدري إقفاري حاد: استبعد تسلخ الأورطى الحاد وتأكد أن الضغط أقل من 180/110 قبل إذابة الجلطة."
      );
    }

    // 2b. High BP + LVH / LVH_STRAIN (without STEMI) -> Hypertensive Strain / Demand Ischemia (Type 2 MI)
    if (isHighBp && !hasStemi && (code === "LVH" || code === "LVH_STRAIN")) {
      item = upgradeUrgency(item, "URGENT");
      item = { ...item, rankScore: Math.min(1, (item.rankScore ?? 0.65) + 0.08) };
      item = appendExpl(
        item,
        "Elevated blood pressure strongly correlates with Hypertensive LVH Strain / Type 2 demand ischemia — evaluate for hypertensive emergency and end-organ damage.",
        "ارتفاع ضغط الدم يرتبط بقوة بإجهاد تضخم البطين الأيسر (LVH Strain) ونقص التروية الثانوي — قيّم وجود طوارئ ضغط وتأثر الأعضاء المستهدفة."
      );
    }

    // 2c. Low BP + Inferior STEMI -> RV Infarction Guard (NO Nitrates/Morphine + Get V4R!)
    if (isLowBp && (code === "INFERIOR_POSTERIOR_MI" || code === "STEMI")) {
      item = upgradeUrgency(item, "CRITICAL");
      item = prependAction(
        item,
        "HYPOTENSION + STEMI (RV INFARCTION GUARD): Obtain right-sided V4R immediately; AVOID nitrates & morphine until RV infarction is excluded; give cautious IV fluid bolus if lungs clear.",
        "هبوط ضغط مع جلطة (تحذير جلطة البطين الأيمن): اطلب وصلة V4R فوراً، وامنع النيترات والمورفين حتى استبعاد جلطة البطين الأيمن، مع سوائل وريدية بحذر."
      );
      pushWarn(
        "LOW_BP_RV_INFARCTION_GUARD",
        "Hypotension in STEMI: Suspect Right Ventricular Infarction — obtain V4R and AVOID nitrates/morphine.",
        "هبوط الضغط مع جلطة STEMI: اشتبه في جلطة البطين الأيمن — اعمل V4R وتجنب النيترات والمورفين."
      );
    }

    // 2d. Low BP + Pericarditis / Low Voltage / Electrical Alternans -> Obstructive Shock / Cardiac Tamponade!
    if (isLowBp && (code === "ACUTE_PERICARDITIS" || code === "LOW_QRS_VOLTAGE" || code === "ELECTRICAL_ALTERNANS")) {
      item = upgradeUrgency(item, "CRITICAL");
      item = { ...item, rankScore: Math.min(1, (item.rankScore ?? 0.75) + 0.14) };
      item = prependAction(
        item,
        "CRITICAL — SUSPECTED CARDIAC TAMPONADE: Hypotension with pericarditis/low voltage indicates obstructive shock — perform immediate bedside Echo and prepare urgent pericardiocentesis.",
        "حرج — اشتباه اندحاس قلبي (Cardiac Tamponade): هبوط الضغط مع التهاب التامور أو انخفاض الجهد يشير لصدمة انسدادية — اعمل إيكو فوري وجهّز لبزل التامور العاجل."
      );
      pushWarn(
        "CARDIAC_TAMPONADE_CRITICAL",
        "Hypotension + Pericarditis / Low QRS Voltage: Suspect Cardiac Tamponade — emergent bedside Echo required.",
        "هبوط الضغط مع التهاب التامور أو انخفاض الجهد: اشتبه فوراً في الاندحاس القلبي (Cardiac Tamponade) واطلب إيكو طارئ."
      );
    }

    // 2e. Low BP + PE / S1Q3T3 / RV Strain -> Massive (High-Risk) Pulmonary Embolism!
    if (isLowBp && PE_STRAIN_CODES.has(code)) {
      item = upgradeUrgency(item, "CRITICAL");
      item = { ...item, rankScore: Math.min(1, (item.rankScore ?? 0.78) + 0.14) };
      item = prependAction(
        item,
        "CRITICAL — MASSIVE (HIGH-RISK) PULMONARY EMBOLISM: Hypotension + RV strain requires immediate PERT activation, bedside Echo, and consideration of systemic thrombolysis.",
        "حرج — جلطة رئوية جسيمة (Massive PE): هبوط الضغط مع إجهاد البطين الأيمن يستلزم تقييم مذيب الجلطة الجهازي وإيكو فوري."
      );
    }

    // === 3. OXYGEN (spo2_status === "low", <92%) ===
    // 3a. Low SpO2 + PE / S1Q3T3 / RV Strain / Sinus Tach with Pleuritic or Low BP
    if (isLowSpo2 && (PE_STRAIN_CODES.has(code) || (code === "SINUS_TACHYCARDIA" && (f.pleuritic_or_dehydration_or_bleed || isLowBp)))) {
      item = upgradeUrgency(item, isUnstable ? "CRITICAL" : "URGENT");
      item = { ...item, rankScore: Math.min(1, (item.rankScore ?? 0.72) + (isUnstable ? 0.14 : 0.08)) };
      item = prependAction(
        item,
        "HYPOXEMIA (SpO₂ <92%) + RIGHT HEART STRAIN / TACHYCARDIA: High suspicion for Acute Pulmonary Embolism — start O₂, calculate Wells score, and arrange urgent CTPA / bedside Echo.",
        "نقص أكسجين (<92%) مع تسارع/إجهاد البطين الأيمن: اشتباه قوي بجلطة رئوية حادة (PE) — ابدأ أكسجين واطلب CTPA أو إيكو عاجل."
      );
      pushWarn(
        "HYPOXIA_PE_ESCALATION",
        "SpO₂ <92% with tachycardia/RV strain: strongly evaluate for Acute Pulmonary Embolism (CTPA / bedside Echo).",
        "نقص الأكسجين (<92%) مع تسارع القلب أو إجهاد البطين الأيمن: اشتباه قوي بجلطة رئوية حادة — قيّم فوراً بـ CTPA/إيكو."
      );
    }

    // 3b. Low SpO2 + MAT / P-Pulmonale / RAD -> Acute COPD Exacerbation / Hypoxemic Cor Pulmonale
    if (isLowSpo2 && COPD_CODES.has(code)) {
      item = upgradeUrgency(item, "URGENT");
      item = prependAction(
        item,
        "HYPOXEMIC COPD / COR PULMONALE: Correct hypoxemia, bronchodilate, and check ABG/K+/Mg2+ FIRST — avoid routine cardioversion or non-selective beta-blockers in MAT.",
        "تفاقم COPD مع نقص أكسجين: عالج نقص الأكسجين والشعب الهوائية وتابع ABG والبوتاسيوم أولاً — تجنب تقويم النظم أو حاصرات بيتا غير الانتقائية في MAT."
      );
    }

    // 3c. Low SpO2 + STEMI / NSTEMI -> Acute Cardiogenic Pulmonary Edema (Killip III/IV)
    if (isLowSpo2 && (STEMI_CODES.has(code) || code === "NSTEMI_ISCHEMIA")) {
      item = upgradeUrgency(item, "CRITICAL");
      item = prependAction(
        item,
        "HYPOXEMIA IN ACS (SUSPECTED ACUTE PULMONARY EDEMA / KILLIP III-IV): Administer supplemental O₂ (target SpO₂ 92–96%), consider NIV/CPAP, and expedite emergent reperfusion.",
        "نقص أكسجين مع جلطة قلبية (اشتباه ارتشاح رئوي حاد): أعطِ أكسجين فوراً (الهدف 92–96%) وفكّر في CPAP/NIV مع تسريع القسطرة العاجلة."
      );
    }

    // 3d. Low SpO2 + Bradycardia / AV Block -> Hypoxia-Driven Bradycardia (Reversible H's & T's)
    if (isLowSpo2 && BRADY_BLOCK_CODES.has(code)) {
      item = upgradeUrgency(item, "CRITICAL");
      item = prependAction(
        item,
        "HYPOXIA-DRIVEN BRADYCARDIA (REVERSIBLE CAUSE): Secure airway and restore oxygenation IMMEDIATELY alongside ACLS bradycardia protocol.",
        "بطء قلب مصاحب لنقص الأكسجين (سبب قابل للعكس): أمّن مجرى الهواء والأكسجين فوراً بالتوازي مع بروتوكول بطء القلب."
      );
    }

    // === 4. HEMODYNAMIC INSTABILITY (ACLS Unstable Tachy/Brady Protocols) ===
    if (isUnstable && UNSTABLE_TACHY_CODES.has(code)) {
      item = upgradeUrgency(item, "CRITICAL");
      item = { ...item, rankScore: Math.min(1, (item.rankScore ?? 0.80) + 0.10) };
      item = prependAction(
        item,
        "ACLS UNSTABLE TACHYARRHYTHMIA: Immediate Synchronized Cardioversion indicated (prepare sedation if conscious; do NOT delay for rate-control drugs).",
        "بروتوكول ACLS (تسارع غير مستقر): تقويم نظم كهربائي متزامن فوري (Synchronized Cardioversion) — لا تؤخره بأدوية ضبط السرعة."
      );
    }
    if (isUnstable && BRADY_BLOCK_CODES.has(code)) {
      item = upgradeUrgency(item, "CRITICAL");
      item = { ...item, rankScore: Math.min(1, (item.rankScore ?? 0.78) + 0.10) };
      item = prependAction(
        item,
        "ACLS UNSTABLE BRADYCARDIA: Give Atropine 1 mg IV (may repeat q3–5 min up to 3 mg); if ineffective or Mobitz II / 3rd-degree block, initiate Transcutaneous Pacing or Dopamine/Epinephrine infusion immediately.",
        "بروتوكول ACLS (بطء قلب غير مستقر): أتروبين 1 مجم وريدياً (وإذا لم يستجب أو في إحصار من الدرجة الثانية/الثالثة ابدأ التنظيم الكهربائي الخارجي Transcutaneous Pacing أو دوبامين/أدرينالين فوراً)."
      );
    }

    return item;
  });

  // Also ensure that if Acute Pericarditis is present alongside acute/subacute course & pleuritic/fever, it stays >= URGENT
  if (
    (onset === "acute" || onset === "subacute") &&
    (f.pleuritic_or_dehydration_or_bleed || f.temp_status === "fever") &&
    activeCodes.has("ACUTE_PERICARDITIS")
  ) {
    updated = updated.map((x) =>
      x.code === "ACUTE_PERICARDITIS"
        ? upgradeUrgency({ ...x, rankScore: Math.min(1, (x.rankScore ?? 0.75) + 0.08) }, isLowBp ? "CRITICAL" : "URGENT")
        : x
    );
  }

  return { findings: updated, warnings: outWarnings };
}

export function runHybridEcgDiagnosis(rawF: WizardFeatures, options?: { cardMode?: CardMode; emergencyMode?: boolean }): HybridDiagnosisResult {
  const cardMode: CardMode = options?.cardMode === "legacy" ? "legacy" : "scoped";
  const emergencyMode: boolean = Boolean(options?.emergencyMode);
  // Strict isolation: Emergency Mode is 100% card-free — strip any prior 12-Lead clinical card selections
  const f: WizardFeatures = emergencyMode
    ? {
        ...rawF,
        age: null,
        age_band: null,
        sex: null,
        bp_status: "normal",
        glucose_status: "normal",
        spo2_status: "normal",
        temp_status: "normal",
        symptom_onset: undefined,
        chest_pain_or_shock: false,
        pleuritic_or_dehydration_or_bleed: false,
        palpitations: false,
        pain_free_window: false,
        hemodynamic_unstable: false,
        pulse_absent: false,
        dka_ckd_or_high_k: false,
        on_digoxin: false,
        hypo_k_or_diuretics: false,
        fever_or_cocaine_or_sodium_blocker: false,
        has_pacemaker: false,
        tremor_or_nebulizer_or_loose_lead: false,
        syncope_or_family_scd: false,
        post_emotional_stress: false,
        is_competitive_athlete: false,
        asymptomatic_nocturnal: false,
      }
    : rawF;
  const ecgInput = buildEcgInputFromWizard(f);
  const rulesResult = interpretECG(ecgInput);
  const matchedCases = matchCases(f, 3);

  const ruleCodes = new Set(rulesResult.all_findings.map((x) => x.code));
  const adjustments: ContextAdjustment[] = [];
  const demotedCodes = new Set<string>();

  // Build AI code set BEFORE context rules (Stage 1 Bug #3 fix: all 8 context rules read both ruleCodes & aiCodes)
  const aiPreds = Array.isArray(f.ai_predictions) ? f.ai_predictions : [];
  const aiCodes = new Set<string>(
    aiPreds
      .filter((p) => p && typeof p.prob === "number" && p.prob >= FUSION_CONSTANTS.MIN_AI_PROB && p.code)
      .map((p) => canonicalizeEcgCode(String(p.code)))
  );
  const hasAnyCode = (...codes: string[]) => codes.some((c) => ruleCodes.has(c) || aiCodes.has(c));

  // Hard clinical safety guard: never demote potentially lethal arrhythmias when syncope/shock/instability is present
  const hasDangerousSymptomsOrInstability =
    f.syncope_or_family_scd || f.chest_pain_or_shock || f.hemodynamic_unstable || f.bp_status === "low";

  // 1. Benign Nocturnal Vagal AV Block in Competitive Athlete (v2_case_2_2) — WITH syncope/instability safety guard
  if (
    f.is_competitive_athlete &&
    f.asymptomatic_nocturnal &&
    !hasDangerousSymptomsOrInstability &&
    (f.rhythm_class === "pauses" ||
      hasAnyCode("COMPLETE_HEART_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "HIGH_GRADE_AV_BLOCK", "PAUSES_POSSIBLE_AV_BLOCK", "BRADYCARDIA", "SINUS_BRADYCARDIA"))
  ) {
    demotedCodes.add("COMPLETE_HEART_BLOCK");
    demotedCodes.add("HIGH_GRADE_OR_2_TO_1_AV_BLOCK");
    demotedCodes.add("HIGH_GRADE_AV_BLOCK");
    demotedCodes.add("PAUSES_POSSIBLE_AV_BLOCK");
    adjustments.push({
      code: "VAGAL_AV_BLOCK_BENIGN",
      urgency: "NORMAL",
      title_en: "Benign Nocturnal Vagal AV Block (Competitive Athlete)",
      title_ar: "إحصار أذيني بطيني ليلي حميد (فرط العصب الحائر لدى رياضي محترف)",
      reason_en:
        "High-grade AV block or pauses occurring asymptomatically at night in a competitive athlete (with no syncope or hemodynamic instability) reflect high vagal tone rather than structural conduction disease.",
      reason_ar:
        "حدوث الإحصار أو التوقف أثناء النوم بدون أعراض أو إغماء في رياضي محترف يعكس ارتفاع نشاط العصب الحائر وليس مرضاً عضوياً في التوصيل.",
      action_en: "Reassure; confirm normal conduction during wakefulness/exercise. Permanent pacemaker is NOT indicated.",
      action_ar: "طمأنة المريض والتأكد من انتظام التوصيل أثناء اليقظة والمجهود؛ لا حاجة لتركيب Pacemaker.",
      demotesCodes: ["COMPLETE_HEART_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "HIGH_GRADE_AV_BLOCK"],
      referenceCaseId: "v2_case_2_2",
    });
  }

  // 2. Drug / Fever-Induced Brugada Pattern (v2_case_7_2) — legacy mode only (in scoped mode, ecgScopedCards escalates BRUGADA_TYPE_1 to CRITICAL)
  if (
    cardMode !== "scoped" &&
    (f.brugada_pattern === "type_1" || hasAnyCode("BRUGADA_TYPE_1")) &&
    (f.fever_or_cocaine_or_sodium_blocker || f.temp_status === "fever")
  ) {
    demotedCodes.add("BRUGADA_TYPE_1");
    adjustments.push({
      code: "BRUGADA_PATTERN_DRUG_INDUCED",
      urgency: "URGENT",
      title_en: "Acquired / Drug- or Fever-Induced Type 1 Brugada Pattern",
      title_ar: "Brugada Pattern من النوع الأول مُحفَّز بالأدوية أو الكوكايين أو الحمى",
      reason_en:
        "Type 1 coved ST elevation in V1–V2 occurred with a reversible trigger (fever, cocaine, or sodium-channel blocker) rather than purely baseline congenital Brugada.",
      reason_ar:
        "ارتفاع ST المقوس في V1–V2 ارتبط بمحفّز قابل للعكس (حمى، كوكايين، أو حاصر قنوات صوديوم) وليس مجرد بروجادا خلقي ثابت.",
      action_en: "Treat fever aggressively / stop offending agent, monitor telemetry, avoid Class I antiarrhythmics, and repeat ECG after clearance.",
      action_ar: "علاج الحمى فوراً وإيقاف المادة المسببة، مراقبة التخطيط، تجنب مضادات اضطراب النظم Class I، وإعادة ECG بعد التعافي.",
      demotesCodes: ["BRUGADA_TYPE_1"],
      referenceCaseId: "v2_case_7_2",
    });
  }

  // 3. Severe Hyperkalemia Mimicking STEMI (v1_case_11_1) — reads both ruleCodes & aiCodes
  if (
    (f.dka_ckd_or_high_k || f.glucose_status === "high") &&
    (f.st_elevation_leads.length > 0 ||
      f.peaked_t_waves ||
      f.qrs_width_class === "wide" ||
      (f.qrs_ms != null && f.qrs_ms >= 120) ||
      hasAnyCode("STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "POSTERIOR_STEMI", "LMCA_OCCLUSION", "LBBB", "RBBB", "HIGH_GRADE_AV_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "COMPLETE_HEART_BLOCK"))
  ) {
    adjustments.push({
      code: "HYPERKALEMIA_SEVERE",
      urgency: "CRITICAL",
      title_en: "Severe Hyperkalemia Mimicking Acute STEMI (Pseudo-STEMI)",
      title_ar: "ارتفاع بوتاسيوم شديد يحاكي جلطة STEMI (فخ سريري حرج)",
      reason_en:
        "In CKD, DKA, or suspected hyperkalemia, dramatic ST elevation or conduction widening can represent severe hyperkalemia rather than coronary occlusion.",
      reason_ar:
        "في حالات الفشل الكلوي أو DKA، ارتفاع ST أو اتساع QRS قد يكون ارتفاع بوتاسيوم حاد يحاكي الجلطة تماماً.",
      action_en: "Check stat serum K+/VBG immediately; if hyperkalemia confirmed or suspected with QRS widening, give IV Calcium Gluconate BEFORE fibrinolysis.",
      action_ar: "قياس البوتاسيوم فوراً (VBG/Labs) وإعطاء كالسيوم جلوكونات وريدياً فوراً لحماية القلب قبل أي مذيب للجلطة.",
      referenceCaseId: "v1_case_11_1",
    });
  }

  // 4. Artifact / Lead Fault (v2_case_16_1) — WITH hemodynamic instability safety guard
  if (f.tremor_or_nebulizer_or_loose_lead) {
    if (!hasDangerousSymptomsOrInstability) {
      demotedCodes.add("ATRIAL_FLUTTER");
      demotedCodes.add("VENTRICULAR_TACHYCARDIA");
      demotedCodes.add("INSUFFICIENT_DATA");
    }
    adjustments.push({
      code: "ARTIFACT_LEAD_FAULT",
      urgency: hasDangerousSymptomsOrInstability ? "URGENT" : "NORMAL",
      title_en: "Suspected ECG Artifact / Disconnected Lead Fault",
      title_ar: "اشتباه تشويش بالتخطيط أو انفصال أحد الأقطاب (Artifact)",
      reason_en: hasDangerousSymptomsOrInstability
        ? "Tremor or loose lead reported, but because the patient has shock/syncope/instability, life-threatening arrhythmias were NOT demoted — verify pulse and repeat ECG immediately."
        : "Tremor, nebulizer vibration, or a loose limb electrode can mimic atrial flutter, VT, or flatline while sparing an uninvolved lead.",
      reason_ar: hasDangerousSymptomsOrInstability
        ? "تم الإبلاغ عن رعشة أو ارتخاء قطب، لكن لوجود عدم استقرار أو إغماء لم يتم استبعاد اضطرابات النظم الخطيرة — افحص النبض وأعد التخطيط فوراً."
        : "الرعشة أو النيبولايزر أو ارتخاء قطب طرفي قد يحاكي الرفرفة الأذينية أو تسارع البطين بينما يظهر Lead آخر طبيعياً تماماً.",
      action_en: "Inspect skin-electrode contact, check patient pulse, and repeat 12-lead ECG before initiating antiarrhythmics or cardioversion.",
      action_ar: "افحص النبض وتثبيت الأقطاب والكابلات وأعد التخطيط قبل إعطاء أي أدوية أو صدمات كهربائية.",
      referenceCaseId: "v2_case_16_1",
    });
  }

  // 5. HCM Pattern in Competitive Athlete (v2_case_15_11) — reads both ruleCodes & aiCodes
  // Exclude secondary T-wave discordance confounders (RBBB, LBBB, Paced, VT, WPW) and require lateral/inferolateral TWI or LVH
  const hcmConfounderPresent = hasAnyCode(
    "RBBB", "LBBB", "PACEMAKER_RHYTHM", "PACED_RHYTHM", "VENTRICULAR_TACHYCARDIA", "WPW_PATTERN", "PRE_EXCITED_AFIB"
  );
  const lateralInferolateralTwi = (f.t_wave_inversion_leads || []).filter((ld) =>
    ["I", "aVL", "V4", "V5", "V6", "II", "aVF"].includes(ld)
  );
  if (
    f.is_competitive_athlete &&
    !hcmConfounderPresent &&
    (lateralInferolateralTwi.length >= 2 || f.lvh_voltage || hasAnyCode("LVH_STRAIN", "LVH_VOLTAGE", "LVH"))
  ) {
    adjustments.push({
      code: "HCM_PATTERN",
      urgency: "URGENT",
      title_en: "Hypertrophic Cardiomyopathy (HCM) Pattern in Athlete",
      title_ar: "نمط اعتلال عضلة القلب الضخامي (HCM) لدى رياضي محترف",
      reason_en:
        "Deep lateral/inferolateral T-wave inversions or marked LVH/strain in a competitive athlete are pathological (HCM) — not benign athlete's heart and often mislabeled as NSTEMI by pure rules.",
      reason_ar:
        "انقلاب موجات T العميق أو التضخم البطيني الواضح لدى رياضي محترف علامة مرضية تشير لـ HCM وليست تغيراً طبيعياً للرياضي.",
      action_en: "Restrict competitive sports immediately and arrange urgent transthoracic echocardiography / cardiac MRI.",
      action_ar: "إيقاف التمرين التنافسي مؤقتاً وطلب إيكو قلب (Echocardiography) وتقييم قلب عاجل.",
      referenceCaseId: "v2_case_15_11",
    });
  }

  // 6. Early Repolarization (v2_case_5_1 / v2_case_5_2)
  if (f.early_repolarization) {
    demotedCodes.add("INSUFFICIENT_DATA");
    const malignant = f.syncope_or_family_scd;
    adjustments.push({
      code: "EARLY_REPOLARIZATION",
      urgency: malignant ? "URGENT" : "NORMAL",
      title_en: malignant
        ? "Malignant Early Repolarization Syndrome (High-Risk)"
        : "Benign Early Repolarization (BER) Pattern",
      title_ar: malignant
        ? "متلازمة إعادة الاستقطاب المبكر الخبيثة (خطورة عالية)"
        : "نمط إعادة الاستقطاب المبكر الحميد (BER)",
      reason_en: malignant
        ? "J-point elevation/notching combined with syncope or family history of SCD carries risk of idiopathic VF."
        : "Concave J-point elevation/notching without ischemic chest pain or reciprocal ST depression fits benign early repolarization.",
      reason_ar: malignant
        ? "ارتفاع نقطة J مع تاريخ إغماء أو موت مفاجئ عائلي يرفع خطر الرجفان البطيني."
        : "ارتفاع نقطة J المقعّر بدون ألم صدري أو انخفاض ST مقابل يتماشى مع إعادة الاستقطاب المبكر الحميد.",
      action_en: malignant
        ? "Urgent cardiology/EP evaluation and telemetry monitoring."
        : "Compare with prior ECGs; no acute reperfusion needed if asymptomatic.",
      action_ar: malignant
        ? "تقييم عاجل لكهرباء القلب ومراقبة مستمرة."
        : "مقارنة بتخطيطات سابقة؛ لا حاجة لتدخل قسطرة طالما لا توجد أعراض جلطة.",
      referenceCaseId: malignant ? "v2_case_5_2" : "v2_case_5_1",
    });
  }

  // 7. Pacemaker Normal Demand Inhibition (v2_case_12_7) — checks aiCodes too
  if (f.has_pacemaker && !f.pacing_spikes && !hasAnyCode("PACEMAKER_RHYTHM", "PACED_RHYTHM") && (f.hr_bpm == null || f.hr_bpm >= 65)) {
    adjustments.push({
      code: "PACEMAKER_DEMAND_INHIBITION",
      urgency: "NORMAL",
      title_en: "Normal Pacemaker Demand Inhibition (Not Malfunction)",
      title_ar: "تثبيط طبيعي لـ Pacemaker Rhythm عند الطلب (وليس عطلاً)",
      reason_en:
        "Absence of pacing spikes when the patient's intrinsic heart rate exceeds the programmed lower rate limit represents normal demand sensing.",
      reason_ar:
        "غياب إشارات المنظم (Spikes) عندما يكون نبض المريض الذاتي أسرع من الحد المضبوط هو عمل طبيعي تماماً وليس عطلاً.",
      action_en: "Verify programmed lower rate limit; do not diagnose pacemaker failure based on absent spikes alone.",
      action_ar: "تأكد من الحد الأدنى المضبوط للمنظم ولا تشخّص عطلاً لمجرد عدم رؤية Spikes.",
      referenceCaseId: "v2_case_12_7",
    });
  }

  // 8. Takotsubo Cardiomyopathy (v1_case_13e_1) — reads both ruleCodes & aiCodes
  if (
    f.post_emotional_stress &&
    (f.st_elevation_leads.length > 0 ||
      f.t_wave_inversion_leads.length >= 2 ||
      hasAnyCode("STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "NSTEMI_ISCHEMIA"))
  ) {
    adjustments.push({
      code: "TAKOTSUBO_CARDIOMYOPATHY",
      urgency: "URGENT",
      title_en: "Takotsubo (Stress) Cardiomyopathy Differential",
      title_ar: "اعتلال عضلة القلب الإجهادي (تاكوتسوبو) ضمن التشخيص التفريقي",
      reason_en:
        "Acute ST elevation or deep diffuse T-wave inversions with QT prolongation following severe emotional/physical stress can represent Takotsubo cardiomyopathy.",
      reason_ar:
        "ارتفاع ST أو انقلاب T العميق بعد صدمة عاطفية أو ضغط حاد قد يمثل متلازمة تاكوتسوبو التي تحاكي الجلطة.",
      action_en: "Manage initially as ACS until obstructive CAD is excluded by angiography/echocardiography.",
      action_ar: "تعامل معها مبدئياً كمتلازمة شريان تاجي حادة حتى استبعاد الانسداد بالقسطرة والإيكو.",
      referenceCaseId: "v1_case_13e_1",
    });
  }

  // Shared non-normal ECG corroboration gate for drug/electrolyte cards (never invents on a purely normal ECG)
  const NORMAL_ONLY_ECG_CODES = new Set([
    "NORMAL_SINUS_RHYTHM",
    "NSR",
    "SINUS_RHYTHM",
    "INSUFFICIENT_DATA",
    "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS",
  ]);
  const hasNonNormalEcgSignal =
    Array.from(ruleCodes).some((c) => !NORMAL_ONLY_ECG_CODES.has(c)) ||
    Array.from(aiCodes).some((c) => !NORMAL_ONLY_ECG_CODES.has(c)) ||
    aiPreds.some((p) => p && typeof p.prob === "number" && p.prob >= 0.15 && p.code && !NORMAL_ONLY_ECG_CODES.has(String(p.code))) ||
    f.st_depression_leads.length >= 1 ||
    f.t_wave_inversion_leads.length >= 1 ||
    (f.pr_ms != null && f.pr_ms > 200) ||
    (f.hr_bpm != null && (f.hr_bpm < 60 || f.hr_bpm > 100)) ||
    (rulesResult.measurements.qtc_primary_ms != null && rulesResult.measurements.qtc_primary_ms >= 450);

  // 8a-1. Digitalis Effect / Toxicity (gated on non-normal ECG corroboration — never invents on a normal ECG)
  if (f.on_digoxin && hasNonNormalEcgSignal) {
    const digToxicSigns =
      f.hemodynamic_unstable ||
      (f.hr_bpm != null && f.hr_bpm < 50) ||
      hasAnyCode("HIGH_GRADE_AV_BLOCK", "VENTRICULAR_ECTOPY", "BIGEMINY", "VENTRICULAR_TACHYCARDIA");
    const digActiveEcgChange =
      digToxicSigns ||
      f.st_depression_leads.length >= 1 ||
      f.t_wave_inversion_leads.length >= 2 ||
      hasAnyCode("NSTEMI_ISCHEMIA", "ATRIAL_FIBRILLATION", "AFIB", "ATRIAL_FLUTTER", "FIRST_DEGREE_AV_BLOCK", "LVH", "LVH_STRAIN");
    adjustments.push({
      code: "DIGITALIS_EFFECT",
      urgency: digActiveEcgChange ? "URGENT" : "ABNORMAL",
      title_en: digToxicSigns
        ? "Digitalis Effect / Suspected Digoxin Toxicity"
        : "Digitalis Effect (Digoxin-Associated ST/T & Conduction Changes)",
      title_ar: digToxicSigns
        ? "تأثير الديجوكسين / اشتباه تسمم بالديجوكسين (Digoxin Toxicity)"
        : "تأثير الديجوكسين (تغيرات ST/T والتوصيل المصاحبة للديجوكسين)",
      reason_en: digToxicSigns
        ? "In a patient taking digoxin, AV block, severe bradycardia, or frequent ventricular ectopy/bigeminy raises concern for digoxin toxicity rather than isolated ischemia."
        : "In a patient taking digoxin, downsloping/scooped ST depression, T-wave flattening, PR prolongation, or slow AFib commonly reflects digitalis effect rather than acute NSTEMI.",
      reason_ar: digToxicSigns
        ? "في مريض يتناول ديجوكسين، وجود إحصار أذيني بطيني أو بطء قلب شديد أو انقباضات بطينية متكررة يثير اشتباه تسمم الديجوكسين."
        : "في مريض يتناول ديجوكسين، انخفاض ST المقعّر أو تسطح T أو طول PR غالباً ما يمثل تأثير الديجوكسين وليس بالضرورة قصوراً حاداً بالشريان التاجي.",
      action_en: digToxicSigns
        ? "Hold digoxin, check serum digoxin level, K+, Mg2+, and renal function urgently; consider Digoxin-specific Fab if life-threatening toxicity."
        : "Correlate with ischemic symptoms and troponin; check serum K+, Mg2+, creatinine, and digoxin level if toxicity symptoms (nausea, visual halos) exist.",
      action_ar: digToxicSigns
        ? "إيقاف الديجوكسين مؤقتاً وطلب مستوى الديجوكسين والبوتاسيوم والماغنسيوم ووظائف الكلى عاجلاً."
        : "الربط بالأعراض الإقفارية والتروبونين، ومتابعة البوتاسيوم والماغنسيوم ووظائف الكلى ومستوى الديجوكسين عند وجود أعراض تسمم.",
    });
  }

  // 8a-2. Hypokalemia (gated on non-normal ECG corroboration — never invents on a normal ECG)
  if (
    f.hypo_k_or_diuretics &&
    (f.prominent_u_waves || f.prolonged_qt_visual || hasNonNormalEcgSignal)
  ) {
    const severeHypoK =
      f.hemodynamic_unstable ||
      hasAnyCode("LONG_QT_CRITICAL", "POLYMORPHIC_VT_TORSADES", "TORSADES_DE_POINTES", "VENTRICULAR_TACHYCARDIA");
    adjustments.push({
      code: "HYPOKALEMIA",
      urgency: severeHypoK ? "CRITICAL" : "URGENT",
      title_en: severeHypoK
        ? "Severe Hypokalemia Risk (High Torsades / Arrhythmia Risk)"
        : "Suspected Hypokalemia (Electrolyte-Induced Repolarization Changes)",
      title_ar: severeHypoK
        ? "اشتباه نقص بوتاسيوم شديد (خطر مرتفع لاضطرابات النظم وTorsades)"
        : "اشتباه نقص البوتاسيوم (تغيرات إعادة الاستقطاب المرتبطة بالأملاح)",
      reason_en:
        "Diuretic use or severe GI losses (vomiting/diarrhea) with ST depression, T-wave flattening/inversion, apparent QT prolongation (QU fusion), prominent U waves, or ectopy strongly points to hypokalemia.",
      reason_ar:
        "استخدام مدرات البول أو فقدان السوائل (قيء/إسهال شديد) مع انخفاض ST أو تسطح T أو استطالة QT الظاهرية أو موجات U أو انقباضات هاجرة يشير بقوة لنقص البوتاسيوم.",
      action_en:
        "Check stat serum K+ and Mg2+ immediately; place on telemetry and replete potassium (and magnesium) promptly while avoiding QT-prolonging drugs.",
      action_ar:
        "قياس البوتاسيوم والماغنسيوم فوراً، مراقبة القلب المستمرة، وتعويض البوتاسيوم والماغنسيوم مع تجنب الأدوية المطيلة لـ QT.",
    });
  }

  // 8b. Composite Conduction Syndromes (Bifascicular & "Trifascicular" Block Pattern per AHA/ACCF/HRS)
  const comp = detectCompositeConductionSyndrome({
    hasRbbb: hasAnyCode("RBBB", "COMPLETE_RBBB") || f.qrs_morphology === "rbbb",
    hasFascicular: hasAnyCode("FASCICULAR_BLOCK", "LAFB", "LPFB") || Boolean(f.lafb || f.lpfb),
    hasFirstDegAvb: hasAnyCode("FIRST_DEGREE_AV_BLOCK", "PR_PROLONGATION") || (f.pr_ms != null && f.pr_ms > 200),
    syncopeOrUnstable: f.syncope_or_family_scd || f.hemodynamic_unstable,
    chestPainOrShock: f.chest_pain_or_shock,
  });
  if (comp) {
    adjustments.push({
      code: comp.code, urgency: comp.urgency,
      title_en: comp.entry.title_en, title_ar: comp.entry.title_ar,
      reason_en: comp.entry.explanation_en, reason_ar: comp.entry.explanation_ar,
      action_en: comp.entry.action_en, action_ar: comp.entry.action_ar,
    });
  }

  // 9. Exhaustive Vitals x ECG Clinical Matrix (Zero Dropped Combinations)
  for (const vAdj of evaluateVitalsContext(f, ruleCodes, aiCodes)) {
    if (!adjustments.some((x) => x.code === vAdj.code)) {
      adjustments.push(vAdj);
    }
  }

  // === STAGES 1, 2 & 3: UNIFIED NOISY-OR HIERARCHICAL FUSION ===
  // All 4 source streams feed into fuseHybridFindings() — zero duplicate skipping!
  const candidates: FusionCandidate[] = [];
  const ctxAvailability = computeContextAvailability(f);

  // Stream A: Patient Vitals & Clinical Context Adjustments.
  // In scoped mode, allow ONLY ECG-corroborated clinical trap overrides (each already gated on matching ECG findings,
  // so they can never invent a diagnosis on a normal ECG) plus composite conduction syndromes.
  const SCOPED_ALLOWED_OVERRIDES = new Set([
    "BIFASCICULAR_BLOCK",
    "TRIFASCICULAR_BLOCK_PATTERN",
    "HYPERKALEMIA_SEVERE",
    "VAGAL_AV_BLOCK_BENIGN",
    "BRUGADA_PATTERN_DRUG_INDUCED",
    "ARTIFACT_LEAD_FAULT",
    "PACEMAKER_DEMAND_INHIBITION",
    "HCM_PATTERN",
    "TAKOTSUBO_CARDIOMYOPATHY",
    "DIGITALIS_EFFECT",
    "HYPOKALEMIA",
  ]);
  const streamAAdjustments = cardMode === "legacy"
    ? adjustments
    : adjustments.filter((a) => SCOPED_ALLOWED_OVERRIDES.has(a.code));
  for (const adj of streamAAdjustments) {
    const urgMeta = URGENCY_LABELS[adj.urgency]; const ctxStrength = adj.urgency === "CRITICAL" ? 0.85 : adj.urgency === "URGENT" ? 0.72 : 0.65;
    candidates.push({
      code: adj.code,
      urgency: adj.urgency,
      priority: URGENCY_PRIORITY[adj.urgency],
      urgency_label_en: urgMeta.en,
      urgency_label_ar: urgMeta.ar,
      name_en: adj.title_en,
      name_ar: adj.title_ar,
      evidence: [adj.referenceCaseId ? `Matched Clinical Pattern (${adj.referenceCaseId})` : "Context-Aware Clinical Rule"],
      explanation_en: adj.reason_en,
      explanation_ar: adj.reason_ar,
      immediate_action_en: adj.action_en,
      immediate_action_ar: adj.action_ar,
      source: "context_override",
      strength: ctxStrength,
      availability: ctxAvailability,
    });
  }

  // Stream B: Deterministic ECG Rules Engine (ecgRules.ts) with per-diagnosis OCR Availability Mask
  const hasRealOtherSignal =
    adjustments.length > 0 ||
    aiPreds.some((p) => p && typeof p.prob === "number" && p.prob >= FUSION_CONSTANTS.MIN_AI_PROB) ||
    false;

  const prov = f.measurement_provenance || {};
  const pixelRuleFindings: { code: string; name_en: string; name_ar: string }[] = [];

  for (const rf of rulesResult.all_findings) {
    if (
      (rf.code === "INSUFFICIENT_DATA" || rf.code === "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS") &&
      hasRealOtherSignal
    ) {
      continue;
    }
    let adjUrgency: UrgencyLevel = rf.urgency;
    let adjStrength = rf.confidence === "high" ? 0.85 : rf.confidence === "moderate" ? 0.65 : 0.45;
    let adjNameEn = rf.name_en;
    let adjNameAr = rf.name_ar;
    let adjExpEn = rf.explanation_en;
    let adjExpAr = rf.explanation_ar;

    const { uRes, usedPixelEstimate } = evaluateRuleWithProvenance(rf.code, prov, f);
    if (usedPixelEstimate) pixelRuleFindings.push({ code: rf.code, name_en: rf.name_en, name_ar: rf.name_ar });

    if (uRes && uRes.status === "possible") {
      adjUrgency = uRes.unverifiedUrgent ? "URGENT" : "ABNORMAL";
      adjStrength = uRes.unverifiedUrgent ? 0.50 : 0.35;
      adjNameEn = uRes.unverifiedUrgent ? `Possible ${rf.name_en} (Unverified Urgent)` : `Possible ${rf.name_en}`;
      adjNameAr = uRes.unverifiedUrgent ? `احتمال طارئ غير مؤكد: ${rf.name_ar}` : `محتمل: ${rf.name_ar}`;
      if (uRes.note_en) adjExpEn = `${rf.explanation_en} [${uRes.note_en}]`;
      if (uRes.note_ar) adjExpAr = `${rf.explanation_ar} [${uRes.note_ar}]`;
    } else if (usedPixelEstimate) {
      // Even if (value - P95) crosses a threshold, a pixel_estimate alone is never verified clinical truth:
      // cap strength at 0.42 (Preliminary Finding) and cap urgency at URGENT (never red CRITICAL without manual/OCR/AI)
      if (adjUrgency === "CRITICAL") adjUrgency = "URGENT";
      adjStrength = Math.min(adjStrength, 0.42);
      adjNameEn = `${rf.name_en} (Auto Estimate — Verify)`;
      adjNameAr = `${rf.name_ar} (تقدير آلي — يُراجع)`;
      if (uRes?.note_en) adjExpEn = `${rf.explanation_en} [${uRes.note_en}]`;
      if (uRes?.note_ar) adjExpAr = `${rf.explanation_ar} [${uRes.note_ar}]`;
    } else if (uRes && uRes.note_en) {
      adjExpEn = `${rf.explanation_en} [${uRes.note_en}]`;
      adjExpAr = `${rf.explanation_ar} [${uRes.note_ar}]`;
    }

    const urgMeta = URGENCY_LABELS[adjUrgency];
    const ruleAvailability = computeRuleAvailability(rf.code, f);
    candidates.push({
      code: rf.code,
      urgency: adjUrgency,
      priority: URGENCY_PRIORITY[adjUrgency],
      urgency_label_en: urgMeta.en,
      urgency_label_ar: urgMeta.ar,
      name_en: adjNameEn,
      name_ar: adjNameAr,
      evidence: rf.evidence,
      explanation_en: adjExpEn,
      explanation_ar: adjExpAr,
      immediate_action_en: rf.immediate_action_en,
      immediate_action_ar: rf.immediate_action_ar,
      source: "rules",
      strength: adjStrength,
      availability: ruleAvailability,
      isUncertainEstimate: Boolean((uRes && uRes.status === "possible") || usedPixelEstimate),
    });
  }

  // Stream C: DenseNet121 v2 Visual AI Predictions with MC Dropout Availability (A_ai = 1 - u)
  const criticalAiCodes = new Set(["STEMI", "POSTERIOR_STEMI", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "VENTRICULAR_TACHYCARDIA", "VT_MONOMORPHIC", "VENTRICULAR_FIBRILLATION", "VF_OR_POLYMORPHIC_VT", "ASYSTOLE_OR_SINUS_ARREST", "COMPLETE_HEART_BLOCK", "HIGH_GRADE_AV_BLOCK", "HYPERKALEMIA", "HYPERKALEMIA_SEVERE", "HYPERACUTE_T_WAVES", "LMCA_OCCLUSION", "SGARBOSSA_POSITIVE", "TORSADES_DE_POINTES", "WELLENS_SYNDROME", "DE_WINTER_T_WAVES"]);
  const urgentAiCodes = new Set(["NSTEMI_ISCHEMIA", "ATRIAL_FIBRILLATION", "ATRIAL_FLUTTER", "SVT_TACHYCARDIA", "SVT_NARROW", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "MOBITZ_I_AV_BLOCK", "BRUGADA_TYPE_1", "ACUTE_PERICARDITIS", "WPW_PATTERN"]);
  const normalAiCodes = new Set(["NORMAL_SINUS_RHYTHM"]);

  for (const pred of aiPreds) {
    const isAiMiCode =
      pred?.code === "STEMI" ||
      pred?.code === "POSTERIOR_STEMI" ||
      pred?.code === "ANTERIOR_SEPTAL_MI" ||
      pred?.code === "INFERIOR_POSTERIOR_MI" ||
      pred?.code === "LATERAL_MI";
    const isAiNstemi = pred?.code === "NSTEMI_ISCHEMIA";
    const isAiSvt = pred?.code === "SVT_NARROW" || pred?.code === "SVT_TACHYCARDIA";
    const isHypertrophyClass = pred?.code === "LVH" || pred?.code === "LVH_RVH";
    const hasStOrPainSupport =
      Boolean(f.chest_pain_or_shock) ||
      (f.st_provenance !== "pixel_estimate" && Object.keys(f.st_elevation_mm || {}).length > 0);
    const hasIschemiaSupport =
      hasStOrPainSupport ||
      (f.st_provenance !== "pixel_estimate" &&
        ((f.st_depression_leads?.length ?? 0) > 0 || (f.t_wave_inversion_leads?.length ?? 0) > 0));
    // Physiological HR guard for AI-only SVT: SVT cannot be diagnosed when measured HR < 110 bpm
    const hrForSvt = rulesResult.measurements.hr_bpm ?? f.hr_bpm;
    if (isAiSvt && hrForSvt != null && hrForSvt < 110) {
      continue;
    }
    // v5.5: Respect calibrated v4_stemi_specialist NSTEMI detections; only suppress uncorroborated generic NSTEMI against overwhelming NSR.
    const isV4StemiSpecialist = (pred as { source?: string }).source === "v4_stemi_specialist";
    if (
      isAiNstemi &&
      !isV4StemiSpecialist &&
      !hasIschemiaSupport &&
      pred.prob < 0.62 &&
      aiPreds.some((p) => p?.code === "NORMAL_SINUS_RHYTHM" && typeof p.prob === "number" && p.prob >= 0.80 && p.prob - pred.prob >= 0.15)
    ) {
      continue;
    }
    const isV4CorroboratedStemi = Boolean(isAiMiCode && pred?.v4_corroborated);
    const minAiProb = isHypertrophyClass
      ? 0.40
      : isAiMiCode
        ? (isV4CorroboratedStemi ? 0.20 : (hasStOrPainSupport ? 0.30 : 0.48))
        : isAiNstemi
          ? (hasIschemiaSupport ? 0.30 : (isV4StemiSpecialist ? 0.40 : 0.52))
          : FUSION_CONSTANTS.MIN_AI_PROB;
    if (!pred || typeof pred.prob !== "number" || pred.prob < minAiProb) continue;
    // If legacy v1 STEMI is NOT corroborated by Code Blue v3 Unified ONNX, AND there is no chest pain
    // and no measured ST elevation, suppress it from entering the active fusion pool (prevents false
    // STEMI CRITICAL hijacking non-MI rhythms like Sinus Tachycardia or AV Block).
    if (isAiMiCode && pred.v3_uncorroborated && !hasStOrPainSupport) {
      continue;
    }
    // SHORT_QT from the visual model is fail-closed: at HR > 150 a short QTc is rate-related, and with
    // no known HR the claim cannot be checked at all. Never assert it without a known HR <= 150.
    // Normalised code first: the model may return the class in `label` only, in which case the code below
    // becomes AI_SHORT_QT and a guard keyed on pred.code alone would miss it.
    const rawAiCode = pred.code || `AI_${(pred.label || "").replace(/[^A-Z0-9]+/gi, "_").toUpperCase()}`;
    // The model's single combined hypertrophy class becomes LVH or RVH according to the axis and
    // the strain territory, so a right ventricular diagnosis carries its own code and its own entry.
    const code = rawAiCode === "LVH_RVH" ? splitHypertrophyCode(f) : rawAiCode;
    if (code === "SHORT_QT" || code === "AI_SHORT_QT") {
      const hrForShortQt =
        typeof f.qtc_hr_bpm === "number" && Number.isFinite(f.qtc_hr_bpm) && f.qtc_hr_bpm > 20
          ? f.qtc_hr_bpm
          : typeof f.hr_bpm === "number" && Number.isFinite(f.hr_bpm) && f.hr_bpm > 20
            ? f.hr_bpm
            : null;
      if (hrForShortQt == null || hrForShortQt > 150) continue;
    }
    const pct = Math.round(pred.prob * 100);
    // Uncorroborated AI-only MI/STEMI signals (no chest pain/shock AND no measured per-lead ST elevation)
    // stay URGENT (Tier 2) — never red CRITICAL — so an unverified visual MI pattern cannot falsely hijack
    // CRITICAL ahead of non-MI rhythms, AV block, or asymptomatic athlete tracings.
    const predSrcStr = String((pred as { source?: string }).source || "");
    const predLblStr = String(pred.label || "");
    const isCalibratedAcuteOmiSpecialist =
      isAiMiCode &&
      !pred.v3_uncorroborated &&
      (
        predLblStr.includes("v4 Specialist") ||
        predLblStr.includes("v5.3 Specialist") ||
        predLblStr.includes("v5.2 Specialist") ||
        predSrcStr === "subtle_omi_camera_v53" ||
        predSrcStr === "subtle_omi_camera_v52" ||
        predSrcStr === "v5_rare_er_specialist"
      ) &&
      (pred.prob >= 0.76 || Boolean(pred.v4_corroborated));
    const isPosteriorWithIschemia = (code === "POSTERIOR_STEMI" || code === "POSTERIOR_OMI") && hasIschemiaSupport;
    const aiCriticalAllowed = !isAiMiCode || hasStOrPainSupport || isPosteriorWithIschemia || isCalibratedAcuteOmiSpecialist;
    // Uncorroborated AI-only NSTEMI_ISCHEMIA (no chest pain AND no measured ST depression/TWI)
    // stays ABNORMAL so a weak visual ST-T signal never hijacks URGENT ahead of NSR, RBBB, LVH, AFLT, LAFB, or PVCs.
    const aiUrgentAllowed = !isAiNstemi || hasIschemiaSupport;
    const urg: UrgencyLevel = (criticalAiCodes.has(code) && aiCriticalAllowed)
      ? "CRITICAL"
      : ((criticalAiCodes.has(code) || (urgentAiCodes.has(code) && aiUrgentAllowed)))
        ? "URGENT"
        : normalAiCodes.has(code) || isAiDerivedNormalCode(code)
          ? "NORMAL"
          : "ABNORMAL";
    const urgMeta = URGENCY_LABELS[urg];
    const aiAvailability = computeAiAvailability(pred.uncertainty);
    const lib = lookupClinicalEntry(code, pred.label);
    candidates.push({
      code,
      urgency: urg,
      priority: URGENCY_PRIORITY[urg],
      urgency_label_en: urgMeta.en,
      urgency_label_ar: urgMeta.ar,
      name_en: lib ? lib.title_en : pred.label,
      name_ar: lib ? lib.title_ar : pred.label,
      evidence: [],
      explanation_en: lib
        ? lib.explanation_en
        : `Waveform morphology matches ${pred.label} (${pct}% visual confidence).`,
      explanation_ar: lib
        ? lib.explanation_ar
        : `تتوافق مورفولوجية التخطيط مع ${pred.label} (ثقة بصرية ${pct}%).`,
      immediate_action_en: lib
        ? lib.action_en
        : urg === "CRITICAL"
          ? "Verify immediately on full 12-lead ECG and assess patient hemodynamics."
          : "Correlate with patient symptoms, vitals, and serial ECGs.",
      immediate_action_ar: lib
        ? lib.action_ar
        : urg === "CRITICAL"
          ? "تحقق فوراً من التخطيط الكامل 12-lead وقيّم استقرار المريض الحركي."
          : "اربط النتيجة بأعراض المريض والعلامات الحيوية وأعد التخطيط للمتابعة.",
      source: "ai_model",
      strength: isV4CorroboratedStemi ? Math.max(pred.prob, 0.58) : pred.prob,
      availability: aiAvailability,
    });
  }

  // KB excluded from Noisy-OR (anti-double-counting); surfaced strictly in matchedCases & pitfalls.

  // Fallback if all streams empty
  if (candidates.length === 0) {
    for (const rf of rulesResult.all_findings) {
      candidates.push({
        ...rf,
        source: "rules",
        strength: 0.5,
        availability: computeRuleAvailability(rf.code, f),
      });
    }
  }

  const combined = fuseHybridFindings(candidates, demotedCodes);
  const { primaryFindings: gatedFindings, unverifiedSignals, suppressedFindings } = filterConfirmedDiagnoses(combined);

  // FIX 1: Neutral prompt when pixel extractor saw ST deviations without AI/clinician corroboration
  const hasPixelStRaw =
    f.st_provenance === "pixel_estimate" &&
    ((f.st_elevation_mm && Object.keys(f.st_elevation_mm).length > 0) ||
      f.st_elevation_leads.length > 0 ||
      f.st_depression_leads.length > 0);
  const aiCorroboratesIschemiaNow = aiPreds.some(
    (p) =>
      p &&
      typeof p.prob === "number" &&
      p.prob >= 0.25 &&
      ["STEMI", "NSTEMI_ISCHEMIA", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "POSTERIOR_STEMI", "WELLENS_SYNDROME", "LMCA_OCCLUSION"].includes(
        p.code || ""
      )
  );
  const stEstimatePrompt =
    hasPixelStRaw && !aiCorroboratesIschemiaNow
      ? {
          en: "ST values from image estimate — verify ST segments manually before diagnosing ischemia.",
          ar: "قيم ST تقديرية من الصورة — يرجى التحقق من قطعة ST يدوياً قبل تشخيص Ischemia.",
        }
      : null;

  // Look-alike warnings from demoted findings (Tier 3)
  const lookAlikeWarnings: { code: string; label_en: string; label_ar: string }[] = [];
  for (const item of combined) {
    if (item.isDemoted) {
      lookAlikeWarnings.push({
        code: item.code,
        label_en: `Look-alike ruled down by context (Tier 3): ${item.name_en}`,
        label_ar: `تشخيص مشابه تم استبعاده بالسياق السريري (Tier 3): ${item.name_ar}`,
      });
    }
  }

  // v6.3 Zombie-Composite Guard: exclude physiologically falsified AI-only WPW (normal/long PR >= 140 ms + narrow QRS < 110 ms,
  // or PR >= 130 ms with RBBB/LBBB) before composite rules evaluate so suppressed WPW never spawns a zombie PRE_EXCITED_AFIB.
  const prePrVal = rulesResult.measurements.pr_ms ?? f.pr_ms;
  const preQrsVal = rulesResult.measurements.qrs_ms ?? f.qrs_ms;
  const preActiveCodes = new Set(gatedFindings.filter((x) => !x.isDemoted).map((x) => x.code));
  const preHasBbb = preActiveCodes.has("RBBB") || preActiveCodes.has("LBBB");
  const compositeConfirmedCodes = gatedFindings
    .filter((x) => {
      if (x.isDemoted || x.code === "INSUFFICIENT_DATA") return false;
      if (
        x.source === "ai_model" &&
        (x.code === "WPW_PATTERN" || x.code === "WPW_PREEXCITATION") &&
        prePrVal != null &&
        ((prePrVal >= 140 && preQrsVal != null && preQrsVal < 110) || (prePrVal >= 130 && preHasBbb))
      ) {
        return false;
      }
      return true;
    })
    .map((x) => x.code);
  const mergedFindings = mergeCompositeFindings(gatedFindings, { confirmedCodes: compositeConfirmedCodes, hrBpm: rulesResult.measurements.hr_bpm, prMs: rulesResult.measurements.pr_ms, qrsMs: rulesResult.measurements.qrs_ms, qtMs: rulesResult.measurements.qt_ms, axisDeg: rulesResult.measurements.axis_deg, spo2Low: f.spo2_status === "low", pleuriticOrDyspnea: Boolean(f.pleuritic_or_dehydration_or_bleed), sodiumBlockerOrTca: Boolean(f.fever_or_cocaine_or_sodium_blocker), syncopeOrScd: Boolean(f.syncope_or_family_scd), leadReversalDetected: Boolean(f.lead_reversal_alert), wideQrsSuspected: f.qrs_width_class === "wide", rrCv: f.rr_cv ?? null, measurementSource: (f.measurement_provenance?.qt_ms?.source === "device_ocr" || f.measurement_provenance?.pr_ms?.source === "device_ocr") ? "device_ocr" : null, qtcSource: f.qtc_source ?? null, qtcHrBpm: typeof f.qtc_hr_bpm === "number" ? f.qtc_hr_bpm : null });

  // Duplicate normal finding: a visual-model "normal" class that carries no rule-code mapping arrives
  // as AI_NORMAL_SINUS_RHYTHM. It is the same conclusion as the rules' NORMAL_SINUS_RHYTHM /
  // NO_ABNORMALITY_IN_ASSESSED_PARAMETERS, so when a canonical normal finding is present the AI copy is
  // dropped instead of being listed as a separate diagnosis while the canonical one is set aside.
  const isAiDerivedNormal = isAiDerivedNormalCode;
  const isCanonicalNormal = (code: string) =>
    code === "NORMAL_SINUS_RHYTHM" || code === "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS";
  const hasCanonicalNormal = mergedFindings.some((x) => isCanonicalNormal(x.code));
  const rankedSource = hasCanonicalNormal ? mergedFindings.filter((x) => !isAiDerivedNormal(x.code)) : mergedFindings;
  // When the canonical normal finding was already set aside upstream and only the AI copy is on screen,
  // keep the normal conclusion visible once: it stays in the diagnosis list and leaves the set-aside list.
  const aiNormalIsDisplayed = !hasCanonicalNormal && rankedSource.some((x) => !x.isDemoted && isAiDerivedNormal(x.code));

  // Defect 4: One single ranking — suppress NORMAL_SINUS_RHYTHM whenever ANY confirmed abnormal finding exists
  // (including post-composite additions like DEXTROCARDIA_LEAD_REVERSAL), then sort active findings by urgency descending
  // so headline (active[0]) and badge (finalUrgency) ALWAYS agree.
  const urgRank: Record<string, number> = { CRITICAL: 4, URGENT: 3, ABNORMAL: 2, MODERATE: 2, NORMAL: 1 };
  const activeMerged = rankedSource.filter((x) => !x.isDemoted);
  const demotedMerged = rankedSource.filter((x) => x.isDemoted);
  const abnormalActive = activeMerged.filter(
    (x) =>
      x.code !== "NORMAL_SINUS_RHYTHM" &&
      x.code !== "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS" &&
      x.code !== "INSUFFICIENT_DATA" &&
      !isAiDerivedNormal(x.code)
  );
  const postSuppressed = aiNormalIsDisplayed
    ? suppressedFindings.filter((x) => !isCanonicalNormal(x.code))
    : [...suppressedFindings];
  let rankedActive = activeMerged;
  // Suppress rules-only NSTEMI_ISCHEMIA when ST-T changes are expected secondary repolarization (LBBB, Paced, WPW, RBBB V1-V3) or superseded by STEMI
  const aiCalledNstemi = aiPreds.some((p) => p && p.code === "NSTEMI_ISCHEMIA");
  const activeCodeSet = new Set(abnormalActive.map((x) => x.code));
  const hasSecondaryStConfounder =
    activeCodeSet.has("PACEMAKER_RHYTHM") ||
    activeCodeSet.has("PACED_RHYTHM") ||
    activeCodeSet.has("LBBB") ||
    activeCodeSet.has("WPW_PATTERN") ||
    activeCodeSet.has("PRE_EXCITED_AFIB") ||
    activeCodeSet.has("STEMI") ||
    activeCodeSet.has("ANTERIOR_SEPTAL_MI") ||
    activeCodeSet.has("INFERIOR_POSTERIOR_MI") ||
    activeCodeSet.has("LATERAL_MI") ||
    activeCodeSet.has("POSTERIOR_STEMI") ||
    activeCodeSet.has("LMCA_OCCLUSION");
  const rightPrec = new Set(["V1", "V2", "V3"]);
  const nonRightDep = (f.st_depression_leads || []).filter((l) => !rightPrec.has(l.toUpperCase()));
  const hasRbbbSecondaryOnly = activeCodeSet.has("RBBB") && nonRightDep.length < 2;
  const hasSpecificBrady =
    activeCodeSet.has("SINUS_BRADYCARDIA") ||
    activeCodeSet.has("MARKED_BRADYCARDIA") ||
    activeCodeSet.has("JUNCTIONAL_RHYTHM") ||
    activeCodeSet.has("HIGH_GRADE_OR_2_TO_1_AV_BLOCK") ||
    activeCodeSet.has("HIGH_GRADE_AV_BLOCK") ||
    activeCodeSet.has("COMPLETE_HEART_BLOCK") ||
    activeCodeSet.has("THIRD_DEGREE_COMPLETE_AV_BLOCK") ||
    activeCodeSet.has("VAGAL_AV_BLOCK_BENIGN");
  const hasSpecificTachy =
    activeCodeSet.has("SINUS_TACHYCARDIA") ||
    activeCodeSet.has("SVT_NARROW") ||
    activeCodeSet.has("SVT_TACHYCARDIA") ||
    activeCodeSet.has("ATRIAL_FIBRILLATION") ||
    activeCodeSet.has("ATRIAL_FLUTTER") ||
    activeCodeSet.has("VT_MONOMORPHIC") ||
    activeCodeSet.has("VENTRICULAR_TACHYCARDIA") ||
    activeCodeSet.has("PRE_EXCITED_AFIB");
  const prVal = rulesResult.measurements.pr_ms ?? f.pr_ms;
  const qrsVal = rulesResult.measurements.qrs_ms ?? f.qrs_ms;
  const hrVal = rulesResult.measurements.hr_bpm ?? f.hr_bpm;
  const axisVal = rulesResult.measurements.axis_deg ?? f.axis_deg;
  const nsrAiProb = aiPreds
    .filter((p) => p?.code === "NORMAL_SINUS_RHYTHM" && typeof p.prob === "number")
    .reduce((m, p) => Math.max(m, p.prob), 0);
  const nstemiAiProb = aiPreds
    .filter((p) => p?.code === "NSTEMI_ISCHEMIA" && typeof p.prob === "number")
    .reduce((m, p) => Math.max(m, p.prob), 0);
  const lvhAiProb = aiPreds
    .filter((p) => p?.code === "LVH" && typeof p.prob === "number")
    .reduce((m, p) => Math.max(m, p.prob), 0);
  const hasActiveNormal = activeMerged.some((x) => isCanonicalNormal(x.code) || isAiDerivedNormal(x.code));
  const hasNormalSignal =
    hasActiveNormal ||
    mergedFindings.some((x) => isCanonicalNormal(x.code) || isAiDerivedNormal(x.code)) ||
    nsrAiProb >= 0.55;
  const hasDominantNsr = nsrAiProb >= 0.55 && nsrAiProb >= nstemiAiProb;
  const hasNoManualSt = f.st_provenance !== "manual" && f.st_provenance !== "printed_header";
  const hasWaveformLvh =
    ((f.s_v1_mm ?? 0) + Math.max(f.r_v5_mm ?? 0, f.r_v6_mm ?? 0) >= 35) ||
    ((f.r_avl_mm ?? 0) + (f.s_v3_mm ?? 0) >= 28);
  const hasRuleConfirmedWpw = abnormalActive.some((x) => x.code === "WPW_PATTERN" && x.source !== "ai_model") || (prVal != null && prVal < 120);
  const hasPrimaryMiActive =
    activeCodeSet.has("STEMI") ||
    activeCodeSet.has("ANTERIOR_SEPTAL_MI") ||
    activeCodeSet.has("INFERIOR_POSTERIOR_MI") ||
    activeCodeSet.has("LATERAL_MI") ||
    activeCodeSet.has("POSTERIOR_STEMI");
  const hasBbbPresent =
    activeCodeSet.has("RBBB") ||
    activeCodeSet.has("LBBB") ||
    activeCodeSet.has("IVCD") ||
    mergedFindings.some((m) => m.code === "RBBB" || m.code === "LBBB" || m.code === "IVCD");
  let suppressedSvtForSinusTachy = false;
  let suppressedWpwForBbb = false;

  // v6.4 Physiological AVB Guard: true sinus 2:1 AVB yields ventricular HR ~30-50 bpm;
  // regular ventricular HR >= 85 bpm is physiologically atypical AFL/ATach with 2:1 conduction, NEVER sinus 2:1 AVB.
  const isSuppressedAi2to1 = (x: FusedECGFinding) =>
    (x.code === "HIGH_GRADE_OR_2_TO_1_AV_BLOCK" || x.code === "HIGH_GRADE_AV_BLOCK") &&
    x.source === "ai_model" &&
    f.atrial_source !== "measured" &&
    !f.nonconducted_p_waves &&
    !f.av_dissociation &&
    ((hrVal != null && hrVal >= 85) ||
      (hrVal != null && hrVal >= 38 && (x.fusionConfidence ?? 0) < 0.90) ||
      (hrVal == null && (x.fusionConfidence ?? 0) < 0.85));
  const survivingAbnormalCodes = new Set(
    abnormalActive.filter((x) => !isSuppressedAi2to1(x)).map((x) => x.code)
  );
  const hasRealSpecificBrady =
    survivingAbnormalCodes.has("SINUS_BRADYCARDIA") ||
    survivingAbnormalCodes.has("MARKED_BRADYCARDIA") ||
    survivingAbnormalCodes.has("JUNCTIONAL_RHYTHM") ||
    survivingAbnormalCodes.has("HIGH_GRADE_OR_2_TO_1_AV_BLOCK") ||
    survivingAbnormalCodes.has("HIGH_GRADE_AV_BLOCK") ||
    survivingAbnormalCodes.has("COMPLETE_HEART_BLOCK") ||
    survivingAbnormalCodes.has("THIRD_DEGREE_COMPLETE_AV_BLOCK") ||
    survivingAbnormalCodes.has("VAGAL_AV_BLOCK_BENIGN");
  const hasHighGradeAvBlock =
    survivingAbnormalCodes.has("HIGH_GRADE_OR_2_TO_1_AV_BLOCK") ||
    survivingAbnormalCodes.has("HIGH_GRADE_AV_BLOCK") ||
    survivingAbnormalCodes.has("COMPLETE_HEART_BLOCK") ||
    survivingAbnormalCodes.has("THIRD_DEGREE_COMPLETE_AV_BLOCK") ||
    survivingAbnormalCodes.has("MOBITZ_II_AV_BLOCK") ||
    survivingAbnormalCodes.has("MOBITZ_TYPE_2_AV_BLOCK");
  let suppressedVtForNarrowQrs = false;
  const filteredAbnormalActive = abnormalActive.filter((x) => {
    if (isSuppressedAi2to1(x)) return false;
    if (x.code === "BRADYCARDIA" && hasRealSpecificBrady) return false;
    if ((x.code === "SINUS_BRADYCARDIA" || x.code === "MARKED_BRADYCARDIA") && hasHighGradeAvBlock) return false;
    if (x.code === "FIRST_DEGREE_AV_BLOCK" && activeCodeSet.has("VAGAL_AV_BLOCK_BENIGN")) return false;
    // v6.4 Guard C: AFib / Atrial Flutter has no sinus P waves — suppress contradictory 1st-degree AV block & Sinus rhythm labels.
    // In AFib specifically (no discrete P waves), Mobitz I/II and unmeasured AI 2:1 AVB are physiologically impossible,
    // while COMPLETE_HEART_BLOCK is strictly PRESERVED to protect AFib + Regularized Slow CHB Escape (Digoxin toxicity).
    const hasAfibActive =
      activeCodeSet.has("ATRIAL_FIBRILLATION") ||
      activeCodeSet.has("ATRIAL_FIBRILLATION_RVR") ||
      f.rhythm_class === "irregularly_irregular";
    const hasAfibOrFlutterActive =
      hasAfibActive || activeCodeSet.has("ATRIAL_FLUTTER") || Boolean(f.sawtooth_flutter);
    if (
      hasAfibOrFlutterActive &&
      (x.code === "FIRST_DEGREE_AV_BLOCK" ||
        x.code === "SINUS_BRADYCARDIA" ||
        x.code === "SINUS_TACHYCARDIA" ||
        x.code === "NORMAL_SINUS_RHYTHM")
    ) {
      return false;
    }
    if (
      hasAfibActive &&
      (x.code === "MOBITZ_I_AV_BLOCK" ||
        x.code === "MOBITZ_II_AV_BLOCK" ||
        x.code === "MOBITZ_TYPE_2_AV_BLOCK" ||
        x.code === "SECOND_DEGREE_AV_BLOCK_MOBITZ_II" ||
        ((x.code === "HIGH_GRADE_OR_2_TO_1_AV_BLOCK" || x.code === "HIGH_GRADE_AV_BLOCK") &&
          x.source === "ai_model" &&
          !f.av_dissociation))
    ) {
      return false;
    }
    // v6.4 Guard D: Complete Heart Block (AV dissociation) precludes all lower-grade / 2:1 AV block labels
    const hasChbActive =
      activeCodeSet.has("COMPLETE_HEART_BLOCK") ||
      activeCodeSet.has("THIRD_DEGREE_COMPLETE_AV_BLOCK");
    if (
      hasChbActive &&
      (x.code === "FIRST_DEGREE_AV_BLOCK" ||
        x.code === "MOBITZ_I_AV_BLOCK" ||
        x.code === "MOBITZ_II_AV_BLOCK" ||
        x.code === "MOBITZ_TYPE_2_AV_BLOCK" ||
        x.code === "SECOND_DEGREE_AV_BLOCK_MOBITZ_II" ||
        x.code === "HIGH_GRADE_OR_2_TO_1_AV_BLOCK" ||
        x.code === "HIGH_GRADE_AV_BLOCK")
    ) {
      return false;
    }
    // v6.2 Guard E: Confirmed CRITICAL Cardiac Arrest (VF / PMVT or Asystole) precludes
    // physiologically contradictory non-arrest rhythm/conduction noise labels (sinus, 1st-deg AVB,
    // AFlutter/AFib, SVT, illusory Long QT) while PRESERVING underlying arrest etiologies
    // (STEMI, Hyperkalemia, Torsades, Brugada) for immediate post-ROSC / reversible-cause care.
    const arrestGuardBlockedByArtifact =
      Boolean(f.tremor_or_nebulizer_or_loose_lead) && !Boolean(f.pulse_absent) && !Boolean(f.hemodynamic_unstable);
    const hasConfirmedArrestActive =
      !arrestGuardBlockedByArtifact &&
      abnormalActive.some(
        (a) =>
          !isSuppressedAi2to1(a) &&
          a.urgency === "CRITICAL" &&
          !("isDemoted" in a && a.isDemoted) &&
          !("isConfirmed" in a && a.isConfirmed === false) &&
          (a.code === "VF_OR_POLYMORPHIC_VT" ||
            a.code === "ASYSTOLE_OR_SINUS_ARREST" ||
            a.code === "VENTRICULAR_FIBRILLATION" ||
            a.code === "ASYSTOLE")
      );
    if (
      hasConfirmedArrestActive &&
      (x.code === "NORMAL_SINUS_RHYTHM" ||
        x.code === "SINUS_TACHYCARDIA" ||
        x.code === "SINUS_BRADYCARDIA" ||
        x.code === "FIRST_DEGREE_AV_BLOCK" ||
        x.code === "ATRIAL_FLUTTER" ||
        x.code === "ATRIAL_FIBRILLATION" ||
        x.code === "ATRIAL_FIBRILLATION_RVR" ||
        x.code === "SVT_NARROW" ||
        x.code === "SVT_TACHYCARDIA" ||
        x.code === "LONG_QT" ||
        x.code === "LONG_QT_CRITICAL")
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: "Suppressed contradictory rhythm/interval label during confirmed cardiac arrest (VF / Asystole) — prioritize immediate ACLS resuscitation; underlying causes such as STEMI or Hyperkalemia remain visible",
          suppressedReasonAr: "تم كتم تشخيص إيقاع/فترة متعارض أثناء توقف القلب المؤكد (VF / Asystole) — الأولوية القصوى للإنعاش القلبي الفوري؛ مع إبقاء الأسباب الجذرية كـ STEMI أو فرط البوتاسيوم ظاهرة",
        });
      }
      return false;
    }
    // v6.5 Guard A & E: Ventricular Pacemaker naturally produces wide LBBB-like QRS & discordant ST-T —
    // BUT deep V1-V5 LBBB complexes without pacing spikes also mimic RV pacing in AI models.
    // Only let Pacemaker suppress LBBB when spikes/history exist or Pacemaker clearly dominates (>=0.88 & >LBBB+0.06).
    const pacemakerItem = abnormalActive.find((a) => a.code === "PACEMAKER_RHYTHM" || a.code === "PACED_RHYTHM");
    const lbbbItem = abnormalActive.find((a) => a.code === "LBBB");
    const pacemakerConf = pacemakerItem?.fusionConfidence ?? 0;
    const lbbbConf = lbbbItem?.fusionConfidence ?? 0;
    // v6.7 Guard P1: Ventricular pacing produces wide QRS (>=120 ms). Verified narrow QRS (<100 ms)
    // without pacing spikes or pacemaker history physiologically excludes ventricular pacing (prevents LVH-voltage false pacemaker).
    const isNarrowQrsExcludesVentricularPacing =
      !f.pacing_spikes &&
      !f.has_pacemaker &&
      typeof qrsVal === "number" &&
      qrsVal > 40 &&
      qrsVal < 100;
    const hasPacemakerActive =
      Boolean(pacemakerItem) &&
      !isNarrowQrsExcludesVentricularPacing &&
      (Boolean(f.pacing_spikes) ||
        Boolean(f.has_pacemaker) ||
        !lbbbItem ||
        (pacemakerConf >= 0.88 && pacemakerConf > lbbbConf + 0.06));
    if (
      Boolean(pacemakerItem) &&
      !hasPacemakerActive &&
      (x.code === "PACEMAKER_RHYTHM" || x.code === "PACED_RHYTHM")
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: isNarrowQrsExcludesVentricularPacing
            ? `Verified narrow QRS (${Math.round(qrsVal!)} ms < 100 ms) without pacing spikes excludes ventricular pacing — evaluate for LVH voltage or narrow-QRS rhythm`
            : "Deep V1-V5 LBBB complexes without pacing spikes mimic RV pacing — native LBBB retained",
          suppressedReasonAr: isNarrowQrsExcludesVentricularPacing
            ? `مركب QRS ضيق مؤكد (${Math.round(qrsVal!)} مللي ثانية < 100) بدون Pacing Spikes يستبعد الـ Ventricular Pacemaker — قيّم لوجود LVH أو إيقاع ضيق QRS`
            : "موجات LBBB العميقة في V1–V5 بدون Pacing Spikes تشبه الـ Pacemaker — تم الإبقاء على LBBB الأصلي",
        });
      }
      return false;
    }
    if (
      x.code === "LAFB_LPFB" &&
      (activeCodeSet.has("LAFB") || activeCodeSet.has("LPFB"))
    ) {
      return false;
    }
    if (
      hasPacemakerActive &&
      (x.code === "LBBB" ||
        x.code === "ILBBB" ||
        x.code === "IVCD" ||
        ((x.code === "PVC_BIGEMINY" || x.code === "BIGEMINY" || x.code === "VENTRICULAR_TRIGEMINY") &&
          f.ectopy_pattern !== "bigeminy"))
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: "Ventricular paced rhythm accounts for wide QRS complexes and discordant ST-T — not misclassified as bigeminy or native LBBB/IVCD",
          suppressedReasonAr: "النبض المنظم بالـ Pacemaker يفسّر عرض مركب QRS وتغيرات ST-T التبعية — لا يُصنف كـ Bigeminy أو LBBB/IVCD مستقل",
        });
      }
      return false;
    }
    // v6.1 Guard B: Standard Bazett QTc overestimates repolarization in Ventricular Pacing / LBBB / RBBB / Wide QRS (>=120 ms).
    // Compute JT interval (QT - QRS) and Bogossian paced-QTc before allowing automated LONG_QT alarm.
    const hasWideQrsForQtc =
      hasPacemakerActive ||
      activeCodeSet.has("LBBB") ||
      activeCodeSet.has("RBBB") ||
      (typeof f.qrs_ms === "number" && f.qrs_ms >= 120);
    if (x.code === "LONG_QT" && hasWideQrsForQtc && f.qtc_source !== "manual") {
      const qtVal = typeof f.qt_ms === "number" ? f.qt_ms : null;
      const qrsVal = typeof f.qrs_ms === "number" ? f.qrs_ms : null;
      const hrVal = typeof f.hr_bpm === "number" && f.hr_bpm > 25 ? f.hr_bpm : null;
      const jtMs = qtVal != null && qrsVal != null ? Math.round(qtVal - qrsVal) : null;
      const bogossianQtc =
        qtVal != null && qrsVal != null && hrVal != null
          ? Math.round((qtVal - 0.485 * qrsVal) / Math.sqrt(60 / hrVal))
          : null;
      const repolReassuring =
        (bogossianQtc != null && bogossianQtc < 470) ||
        (jtMs != null && jtMs < 360) ||
        hasPacemakerActive;
      if (repolReassuring) {
        if (!postSuppressed.some((s) => s.code === x.code)) {
          postSuppressed.push({
            ...x,
            suppressedReasonEn: `Standard Bazett QTc is unreliable in paced/wide-QRS rhythm${jtMs != null ? ` (JT ${jtMs} ms` : ""}${bogossianQtc != null ? `, Bogossian est. ~${bogossianQtc} ms)` : jtMs != null ? ")" : ""} — evaluate repolarization via JT or Bogossian formula`,
            suppressedReasonAr: `معادلة Bazett غير دقيقة لحساب QTc في وجود Pacemaker أو Wide QRS${jtMs != null ? ` (JT ${jtMs} ms` : ""}${bogossianQtc != null ? `، تقدير Bogossian ~${bogossianQtc} ms)` : jtMs != null ? ")" : ""} — قيّم الـ repolarization بـ JT أو معادلة Bogossian`,
          });
        }
        return false;
      }
    }
    if (x.code === "TACHYCARDIA_UNSPECIFIED" && hasSpecificTachy) return false;
    if (x.code === "LONG_QT" && activeCodeSet.has("LONG_QT_CRITICAL")) return false;
    // v6.6 Guard W: Wellens syndrome requires absence of secondary repolarization confounders (LVH strain, LBBB, RBBB,
    // Ventricular Pacemaker, WPW, RVH). Also closes the hybrid-fusion loophole where generic AI NSTEMI_ISCHEMIA merges
    // with rules-only TWI into source="hybrid" even when the Wellens AI specialist did NOT fire (omi_fired=[]).
    const hasAiWellens = aiPreds.some(
      (p) =>
        p &&
        (p.code === "WELLENS_SYNDROME" || p.code === "WELLENS_TYPE_A" || p.code === "WELLENS_TYPE_B") &&
        typeof p.prob === "number" &&
        p.prob >= 0.50
    );
    const hasAfibOrFlutterBaseline = hasAfibOrFlutterActive;
    const hasWellensRepolConfounder =
      hasAfibOrFlutterBaseline ||
      activeCodeSet.has("LVH") ||
      activeCodeSet.has("LVH_STRAIN") ||
      activeCodeSet.has("RBBB") ||
      activeCodeSet.has("LBBB") ||
      activeCodeSet.has("PACEMAKER_RHYTHM") ||
      activeCodeSet.has("PACED_RHYTHM") ||
      activeCodeSet.has("WPW_PATTERN") ||
      activeCodeSet.has("RVH");
    const wellensSingleSource = (x.nStrongSources ?? 1) <= 1;
    if (
      x.code === "WELLENS_SYNDROME" &&
      !f.chest_pain_or_shock &&
      !f.pain_free_window &&
      hasWellensRepolConfounder &&
      (!hasAiWellens ||
        (x.fusionConfidence ?? 0) < 0.84 ||
        (wellensSingleSource && (x.fusionConfidence ?? 0) < 0.94))
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: hasAfibOrFlutterBaseline
            ? "Fibrillatory/flutter baseline waves in AFib/AFlutter distort V1-V3 ST-T segments and mimic biphasic Wellens T-waves — correlate with angina history and serial ECGs/troponin"
            : "Secondary T-wave inversions from LVH strain or conduction block (LBBB/RBBB/paced/WPW) mimic Wellens syndrome — correlate with angina history and serial troponin",
          suppressedReasonAr: hasAfibOrFlutterBaseline
            ? "موجات الرجفان/الرفرفة الأذينية (AFib/AFlutter) تشوّه خط ST-T في V1–V3 وتقلّد موجات Wellens ثنائية الطور — قارن بتاريخ ألم الصدر والتروبونين المتتابع"
            : "انقلاب موجات T التبعي مع LVH strain أو إحصار التوصيل (LBBB/RBBB/Pacemaker/WPW) يشبه متلازمة Wellens — قارن بتاريخ ألم الصدر والتروبونين المتتابع",
        });
      }
      return false;
    }
    // v6.6 Guard F: Secondary discordant T-waves in LBBB, RV pacing, LVH, WPW, or wide QRS (>=120 ms)
    // mimic hyperkalemic peaked T-waves in single-source morphology auditors (e.g., morph1_hyperk_peaked_t).
    // Suppress uncorroborated single-source HYPERKALEMIA (<0.84) when discordant repolarization confounder is present
    // and no clinical CKD/dialysis/high-K+ context exists (preserves real multi-source or severe Hyperkalemia).
    const hasDiscordantTConfounder =
      hasPacemakerActive ||
      activeCodeSet.has("LBBB") ||
      activeCodeSet.has("LVH") ||
      activeCodeSet.has("WPW_PATTERN") ||
      (typeof f.qrs_ms === "number" && f.qrs_ms >= 120 && !activeCodeSet.has("HYPERKALEMIA_SEVERE"));
    if (
      x.code === "HYPERKALEMIA" &&
      !f.dka_ckd_or_high_k &&
      (x.nStrongSources ?? 1) <= 1 &&
      (x.fusionConfidence ?? 0) < 0.90 &&
      hasDiscordantTConfounder
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: "Tall discordant T-waves in LBBB / paced / wide-QRS or LVH mimic peaked T-waves — uncorroborated single-source Hyperkalemia suppressed; verify serum K+ if clinically suspected",
          suppressedReasonAr: "موجات T المرتفعة التبعية في LBBB أو الـ Pacemaker أو Wide QRS/LVH تشبه موجات فرط البوتاسيوم — تم كتم إنذار Hyperkalemia أحادي المصدر؛ تحقّق من البوتاسيوم معمليًا عند الاشتباه السريري",
        });
      }
      return false;
    }
    // v6.6 Guard F2: Extend secondary-repolarization mimic protection to other single-source uncorroborated
    // ST/T/QRS mimics when LBBB, Ventricular Pacemaker, WPW, or LVH is active without matching clinical context.
    // Never applies to cardiac arrest, VT/Torsades/CHB, HYPERKALEMIA_SEVERE, SGARBOSSA_OMI_IN_LBBB, or multi-source (>=2) findings.
    const hasConductionRepolConfounder =
      hasPacemakerActive ||
      activeCodeSet.has("LBBB") ||
      activeCodeSet.has("WPW_PATTERN");
    const isSingleSource = (x.nStrongSources ?? 1) <= 1;
    const conf = x.fusionConfidence ?? 0;
    const hasMeasuredStElevPre = f.st_provenance !== "pixel_estimate" && Object.keys(f.st_elevation_mm || {}).length > 0;
    if (
      x.code === "ACUTE_PERICARDITIS" &&
      !f.pleuritic_or_dehydration_or_bleed &&
      isSingleSource &&
      conf < 0.90 &&
      (hasConductionRepolConfounder || hasAfibOrFlutterActive)
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: "Secondary ST-T or fibrillatory baseline changes in LBBB / paced / WPW / AFib-AFlutter mimic acute pericarditis — uncorroborated single-source alert suppressed",
          suppressedReasonAr: "تغيّرات ST-T التبعية أو موجات الرجفان/الرفرفة في LBBB أو الـ Pacemaker أو WPW أو AFib/AFlutter تشبه التهاب التامور الحاد — تم كتم التنبيه أحادي المصدر",
        });
      }
      return false;
    }
    if (
      (x.code === "DE_WINTER_T_WAVES" || x.code === "DE_WINTER_STEMI") &&
      !f.chest_pain_or_shock &&
      isSingleSource &&
      conf < 0.90 &&
      (hasConductionRepolConfounder || hasAfibOrFlutterActive)
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: "Discordant anterior T-waves or fibrillatory baseline in LBBB / paced / WPW / AFib-AFlutter mimic de Winter T-waves — uncorroborated single-source alert suppressed without ischemic chest pain",
          suppressedReasonAr: "موجات T التبعية أو خط الأساس في LBBB أو الـ Pacemaker أو WPW أو AFib/AFlutter تشبه نمط de Winter — تم كتم التنبيه أحادي المصدر في غياب ألم الصدر",
        });
      }
      return false;
    }
    if (
      (x.code === "HYPERACUTE_T_WAVES" || x.code === "LMCA_OCCLUSION") &&
      !f.chest_pain_or_shock &&
      !hasMeasuredStElevPre &&
      isSingleSource &&
      conf < 0.90 &&
      (hasConductionRepolConfounder || activeCodeSet.has("LVH") || hasAfibOrFlutterActive)
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: "Secondary repolarization or fibrillatory baseline in LBBB / paced / LVH / WPW / AFib-AFlutter mimics hyperacute T-waves or LMCA pattern — uncorroborated single-source alert suppressed without ischemic chest pain",
          suppressedReasonAr: "تغيّرات الاستقطاب التبعية أو موجات AFib/AFlutter في وجود LBBB أو Pacemaker أو LVH أو WPW تقلّد موجات T الحادة أو LMCA — تم كتم التنبيه أحادي المصدر في غياب ألم الصدر",
        });
      }
      return false;
    }
    if (
      (x.code === "BRUGADA_TYPE_1" || x.code === "BRUGADA" || x.code === "BRUGADA_PATTERN_DRUG_INDUCED") &&
      !f.syncope_or_family_scd &&
      !f.fever_or_cocaine_or_sodium_blocker &&
      isSingleSource &&
      conf < 0.90 &&
      hasConductionRepolConfounder
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: "Discordant V1-V2 ST elevation in LBBB / paced / WPW mimics Brugada pattern — uncorroborated single-source alert suppressed",
          suppressedReasonAr: "ارتفاع ST التبعي في V1–V2 مع LBBB أو الـ Pacemaker أو WPW يشبه نمط Brugada — تم كتم التنبيه أحادي المصدر",
        });
      }
      return false;
    }
    if (
      x.code === "HYPOKALEMIA" &&
      !f.hypo_k_or_diuretics &&
      isSingleSource &&
      conf < 0.90 &&
      (hasConductionRepolConfounder || activeCodeSet.has("LVH") || hasAfibOrFlutterActive)
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: "Secondary ST depression / T-wave flattening or fibrillatory/flutter waves in LBBB / paced / LVH / WPW / AFib-AFlutter mimic hypokalemia — verify serum K+ if clinically suspected",
          suppressedReasonAr: "انخفاض ST وتسطّح T التبعي أو موجات AFib/AFlutter مع LBBB أو Pacemaker أو LVH strain تشبه نقص البوتاسيوم — تحقّق من البوتاسيوم معمليًا عند الاشتباه",
        });
      }
      return false;
    }
    if (
      (x.code === "ARVD_EPSILON" || x.code === "ARVD") &&
      !f.syncope_or_family_scd &&
      isSingleSource &&
      conf < 0.90 &&
      (hasPacemakerActive || activeCodeSet.has("LBBB"))
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: "Notched wide QRS in paced rhythm or LBBB mimics right-precordial epsilon waves — uncorroborated single-source ARVD alert suppressed",
          suppressedReasonAr: "تعرّج مركب QRS العريض في الـ Pacemaker أو LBBB يشبه موجات Epsilon — تم كتم تنبيه ARVD أحادي المصدر",
        });
      }
      return false;
    }
    if (
      (x.code === "EARLY_REPOLARIZATION" || x.code === "BENIGN_EARLY_REPOLARIZATION") &&
      hasConductionRepolConfounder
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: "Secondary ST elevation in LBBB / paced / WPW cannot be classified as Benign Early Repolarization",
          suppressedReasonAr: "ارتفاع ST التبعي مع LBBB أو الـ Pacemaker أو WPW لا يُصنّف كـ Early Repolarization حميد",
        });
      }
      return false;
    }
    // v6.7 Guard P2: Complete LBBB / RBBB physiologically require wide QRS (>=120 ms; <100 ms excludes complete BBB).
    if (
      (x.code === "LBBB" || x.code === "RBBB") &&
      x.source === "ai_model" &&
      typeof qrsVal === "number" &&
      qrsVal > 40 &&
      qrsVal < 100
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: `Verified narrow QRS (${Math.round(qrsVal)} ms < 100 ms) physiologically excludes complete ${x.code} (requires QRS >= 120 ms)`,
          suppressedReasonAr: `مركب QRS ضيق مؤكد (${Math.round(qrsVal)} مللي ثانية < 100) يستبعد فسيولوجيًا ${x.code} الكامل (يتطلب QRS >= 120 ms)`,
        });
      }
      return false;
    }
    // v6.7 Guard P3: Rate-physics guard — prevent AI-only tachycardia/AFib-RVR at slow/normal HR (<88 bpm) or bradycardia at normal/fast HR (>70 bpm).
    if (
      (x.code === "SINUS_TACHYCARDIA" || x.code === "SVT_NARROW" || x.code === "SVT_TACHYCARDIA" || x.code === "ATRIAL_FIBRILLATION_RVR") &&
      x.source === "ai_model" &&
      typeof hrVal === "number" &&
      hrVal > 25 &&
      hrVal < 88
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: `Measured heart rate (${Math.round(hrVal)} bpm < 88 bpm) physiologically excludes tachycardia / RVR`,
          suppressedReasonAr: `معدل النبض المقاس (${Math.round(hrVal)} نبضة/د < 88) يستبعد التسارع / RVR فسيولوجيًا`,
        });
      }
      return false;
    }
    if (
      (x.code === "SINUS_BRADYCARDIA" || x.code === "MARKED_BRADYCARDIA") &&
      x.source === "ai_model" &&
      typeof hrVal === "number" &&
      hrVal > 70
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: `Measured heart rate (${Math.round(hrVal)} bpm > 70 bpm) physiologically excludes bradycardia`,
          suppressedReasonAr: `معدل النبض المقاس (${Math.round(hrVal)} نبضة/د > 70) يستبعد بطء القلب فسيولوجيًا`,
        });
      }
      return false;
    }
    // v6.8 Guard P7: Rate-physics guard for AI-only Complete Heart Block — escape rate in CHB is typically 25–55 bpm (>80 bpm without AV dissociation excludes AI-only CHB).
    if (
      (x.code === "COMPLETE_HEART_BLOCK" || x.code === "THIRD_DEGREE_COMPLETE_AV_BLOCK") &&
      x.source === "ai_model" &&
      !f.av_dissociation &&
      !f.hemodynamic_unstable &&
      !f.syncope_or_family_scd &&
      typeof hrVal === "number" &&
      hrVal > 80
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: `Measured ventricular rate (${Math.round(hrVal)} bpm > 80 bpm) without AV dissociation excludes AI-only Complete Heart Block`,
          suppressedReasonAr: `معدل النبض البطيني المقاس (${Math.round(hrVal)} نبضة/د > 80) بدون تفارق أذيني-بطيني (AV dissociation) يستبعد الإحصار القلبي الكامل أحادي المصدر`,
        });
      }
      return false;
    }
    // v6.7 Guard P4: PR-physics guard — First-Degree AV Block requires PR > 200 ms (<180 ms excludes it).
    if (
      x.code === "FIRST_DEGREE_AV_BLOCK" &&
      x.source === "ai_model" &&
      typeof prVal === "number" &&
      prVal > 60 &&
      prVal < 180
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: `Normal PR interval (${Math.round(prVal)} ms < 180 ms) physiologically excludes First-Degree AV Block (requires PR > 200 ms)`,
          suppressedReasonAr: `فترة PR طبيعية (${Math.round(prVal)} مللي ثانية < 180) تستبعد إحصار AV من الدرجة الأولى (يتطلب PR > 200 ms)`,
        });
      }
      return false;
    }
    // v6.7 Guard P5: Axis-physics guard — LAFB requires LAD (axis <= -45; >-20 excludes), LPFB requires RAD (axis >= +90; <+65 excludes).
    if (
      x.code === "LAFB" &&
      x.source === "ai_model" &&
      typeof axisVal === "number" &&
      axisVal > -20 &&
      axisVal <= 180
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: `Frontal axis (${Math.round(axisVal)}° > -20°) physiologically excludes Left Anterior Fascicular Block (requires LAD <= -45°)`,
          suppressedReasonAr: `محور القلب (${Math.round(axisVal)}° > -20°) يستبعد LAFB فسيولوجيًا (يتطلب انحرافًا أيسر <= -45°)`,
        });
      }
      return false;
    }
    if (
      x.code === "LPFB" &&
      x.source === "ai_model" &&
      typeof axisVal === "number" &&
      axisVal > -90 &&
      axisVal < 65
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: `Frontal axis (${Math.round(axisVal)}° < +65°) physiologically excludes Left Posterior Fascicular Block (requires RAD >= +90°)`,
          suppressedReasonAr: `محور القلب (${Math.round(axisVal)}° < +65°) يستبعد LPFB فسيولوجيًا (يتطلب انحرافًا أيمن >= +90°)`,
        });
      }
      return false;
    }
    // v6.7 Guard P6: Complete LBBB subsumes both left fascicles — suppress redundant LAFB / LPFB / LAFB_LPFB when LBBB is active.
    if (
      (x.code === "LAFB" || x.code === "LPFB" || x.code === "LAFB_LPFB") &&
      activeCodeSet.has("LBBB") &&
      !hasPacemakerActive
    ) {
      return false;
    }
    if (x.code === "IVCD" && x.source === "rules" && (activeCodeSet.has("LBBB") || activeCodeSet.has("RBBB") || activeCodeSet.has("PACEMAKER_RHYTHM") || activeCodeSet.has("PACED_RHYTHM") || activeCodeSet.has("WPW_PATTERN") || activeCodeSet.has("VENTRICULAR_TACHYCARDIA"))) return false;
    // v6.4 + v6.8 physiological VT guard: monomorphic VT requires wide QRS (>=120 ms; <105 ms excludes) AND tachycardia (>=100 bpm; <88 bpm excludes on LBBB/paced wide-QRS traces).
    if (
      (x.code === "VENTRICULAR_TACHYCARDIA" || x.code === "VT_MONOMORPHIC") &&
      x.source === "ai_model" &&
      !f.hemodynamic_unstable &&
      !f.pulse_absent
    ) {
      const vtNarrowQrs =
        typeof qrsVal === "number" &&
        qrsVal > 40 &&
        qrsVal < 105 &&
        !activeCodeSet.has("LBBB") &&
        !activeCodeSet.has("RBBB");
      const vtTooSlow = typeof hrVal === "number" && hrVal > 25 && hrVal < 88;
      if (vtNarrowQrs || vtTooSlow) {
        if (!postSuppressed.some((s) => s.code === x.code)) {
          postSuppressed.push({
            ...x,
            suppressedReasonEn: vtNarrowQrs
              ? `Verified narrow QRS (${Math.round(qrsVal!)} ms < 105 ms) — monomorphic VT physiologically excluded; evaluate for SVT / Sinus Tachycardia`
              : `Measured heart rate (${Math.round(hrVal!)} bpm < 88 bpm) physiologically excludes Ventricular Tachycardia — evaluate for LBBB / paced rhythm / AIVR`,
            suppressedReasonAr: vtNarrowQrs
              ? `مركب QRS ضيق مؤكد (${Math.round(qrsVal!)} مللي ثانية < 105) — تسارع البطين أحادي الشكل مستبعد فسيولوجياً؛ قيّم لـ SVT أو التسارع الجيبي`
              : `معدل النبض المقاس (${Math.round(hrVal!)} نبضة/د < 88) يستبعد تسارع البطين (VT) فسيولوجياً — قيّم لـ LBBB أو Pacemaker أو AIVR`,
          });
        }
        if (vtNarrowQrs) suppressedVtForNarrowQrs = true;
        return false;
      }
    }
    // v6.8 Guard P8: Rate & QRS physics guard for AI-only Torsades de Pointes — polymorphic wide-QRS tachycardia (>=160 bpm);
    // slow/normal rate (<90 bpm) or narrow QRS (<105 ms without critical Long QT) excludes AI-only Torsades.
    if (
      x.code === "TORSADES_DE_POINTES" &&
      x.source === "ai_model" &&
      !f.hemodynamic_unstable &&
      !f.pulse_absent
    ) {
      const tdpTooSlow = typeof hrVal === "number" && hrVal > 25 && hrVal < 90;
      const tdpNarrowQrs =
        typeof qrsVal === "number" &&
        qrsVal > 40 &&
        qrsVal < 105 &&
        !activeCodeSet.has("LONG_QT_CRITICAL");
      if (tdpTooSlow || tdpNarrowQrs) {
        if (!postSuppressed.some((s) => s.code === x.code)) {
          postSuppressed.push({
            ...x,
            suppressedReasonEn: tdpTooSlow
              ? `Measured heart rate (${Math.round(hrVal!)} bpm < 90 bpm) physiologically excludes AI-only Torsades de Pointes`
              : `Verified narrow QRS (${Math.round(qrsVal!)} ms < 105 ms) without critical Long QT excludes AI-only Torsades de Pointes`,
            suppressedReasonAr: tdpTooSlow
              ? `معدل النبض المقاس (${Math.round(hrVal!)} نبضة/د < 90) يستبعد فسيولوجياً Torsades de Pointes أحادي المصدر`
              : `مركب QRS ضيق مؤكد (${Math.round(qrsVal!)} مللي ثانية < 105) بدون تطاول QT حرج يستبعد Torsades de Pointes أحادي المصدر`,
          });
        }
        return false;
      }
    }
    if (x.code === "DEXTROCARDIA_LEAD_REVERSAL" && (activeCodeSet.has("PACEMAKER_RHYTHM") || activeCodeSet.has("PACED_RHYTHM"))) return false;
    // Suppress uncorroborated STEMI/MI mimic (capped below CRITICAL or AI-only without measured ST elevation)
    // when LBBB, confirmed WPW, Pacemaker, AFib/AFLT, or benign vagal pattern explains secondary ST changes
    const hasMeasuredStElev = f.st_provenance !== "pixel_estimate" && Object.keys(f.st_elevation_mm || {}).length > 0;
    const isStemiFamily = x.code === "STEMI" || x.code === "POSTERIOR_STEMI" || x.code === "LMCA_OCCLUSION" || x.code === "ASLANGER_PATTERN" || x.code === "SOUTH_AFRICAN_FLAG" || x.code === "HYPERACUTE_T_WAVES" || x.code === "ANTERIOR_SEPTAL_MI" || x.code === "INFERIOR_POSTERIOR_MI" || x.code === "LATERAL_MI" || x.code === "STEMI_ANTERIOR" || x.code === "STEMI_INFERIOR" || x.code === "STEMI_LATERAL" || x.code === "STEMI_POSTERIOR" || x.code === "DE_WINTER_STEMI" || x.code === "RV_STEMI";
    const hasWideConductionMimic = activeCodeSet.has("LBBB") || activeCodeSet.has("PACEMAKER_RHYTHM") || activeCodeSet.has("PACED_RHYTHM");
    const hasRbbbOrLvhMimic = activeCodeSet.has("RBBB") || activeCodeSet.has("LVH");
    const hasSgarbossaPositive = activeCodeSet.has("SGARBOSSA_POSITIVE");
    const isV4CorroboratedFinding = Boolean(
      isStemiFamily &&
      (f.ai_predictions ?? []).some((p) => p?.code === x.code && Boolean(p.v4_corroborated))
    );
    const isMimicSecondaryPosterior =
      x.code === "POSTERIOR_STEMI" &&
      (hasWideConductionMimic || activeCodeSet.has("RBBB") || activeCodeSet.has("ATRIAL_FLUTTER"));
    const isPacedActive = activeCodeSet.has("PACEMAKER_RHYTHM") || activeCodeSet.has("PACED_RHYTHM");
    const isUncorroboratedStemi =
      isStemiFamily &&
      (!isV4CorroboratedFinding || isMimicSecondaryPosterior || isPacedActive) &&
      !f.chest_pain_or_shock &&
      !hasSgarbossaPositive &&
      !(x.source === "hybrid" && hasMeasuredStElev && !hasWideConductionMimic) &&
      (hasWideConductionMimic ||
        isMimicSecondaryPosterior ||
        (x.source === "ai_model" && !hasMeasuredStElev && (
          hasWideConductionMimic ||
          (activeCodeSet.has("RBBB") && (x.code === "POSTERIOR_STEMI" || (x.fusionConfidence ?? 0) < 0.85)) ||
          (activeCodeSet.has("LVH") && (x.fusionConfidence ?? 0) < 0.65) ||
          (activeCodeSet.has("ATRIAL_FLUTTER") && x.code === "POSTERIOR_STEMI") ||
          (x.fusionConfidence ?? 0) < 0.78 ||
          activeCodeSet.has("VAGAL_AV_BLOCK_BENIGN")
        )));
    const hasPrimaryStemiMimic =
      hasWideConductionMimic ||
      hasRbbbOrLvhMimic ||
      (activeCodeSet.has("WPW_PATTERN") && hasRuleConfirmedWpw) ||
      activeCodeSet.has("ATRIAL_FIBRILLATION") ||
      activeCodeSet.has("ATRIAL_FIBRILLATION_RVR") ||
      activeCodeSet.has("ATRIAL_FLUTTER") ||
      activeCodeSet.has("VAGAL_AV_BLOCK_BENIGN");
    if (isUncorroboratedStemi && hasPrimaryStemiMimic) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: "Secondary ST-T repolarization mimic expected with primary rhythm/conduction pattern — verify ST elevation & Sgarbossa criteria before diagnosing acute STEMI",
          suppressedReasonAr: "تغيّرات ST ثانوية متوقّعة مع الإيقاع/التوصيل الأساسي — راجع ارتفاع ST ومعايير Sgarbossa قبل تشخيص STEMI حاد",
        });
      }
      return false;
    }
    // Suppress physiologically conflicting AI-only SVT when Pacemaker, AV Block / Vagal AVB, or rate < 140 bpm (Sinus Tachycardia range)
    const isLowRateForSvt = hrVal != null && (hrVal < 140 || (hrVal < 150 && (activeCodeSet.has("SINUS_TACHYCARDIA") || mergedFindings.some((m) => m.code === "SINUS_TACHYCARDIA"))));
    if (
      x.source === "ai_model" &&
      (x.code === "SVT_NARROW" || x.code === "SVT_TACHYCARDIA") &&
      (activeCodeSet.has("PACEMAKER_RHYTHM") ||
        activeCodeSet.has("PACED_RHYTHM") ||
        activeCodeSet.has("VAGAL_AV_BLOCK_BENIGN") ||
        activeCodeSet.has("COMPLETE_HEART_BLOCK") ||
        activeCodeSet.has("HIGH_GRADE_OR_2_TO_1_AV_BLOCK") ||
        activeCodeSet.has("SECOND_DEGREE_AV_BLOCK") ||
        isLowRateForSvt)
    ) {
      if (isLowRateForSvt && hrVal != null && hrVal > 100) suppressedSvtForSinusTachy = true;
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: "Suppressed conflicting AI-only SVT signal in the presence of pacemaker, AV block, or sinus tachycardia (<140–150 bpm)",
          suppressedReasonAr: "تم كتم إشارة SVT المتعارضة في وجود ناظم قلب أو إحصار أذيني بطيني أو تسرّع جيبي (<140–150)",
        });
      }
      return false;
    }
    // Suppress conflicting AI-only Atrial Flutter when benign nocturnal/athlete Vagal AV Block is active without rapid atrial flutter rate
    if (
      x.source === "ai_model" &&
      x.code === "ATRIAL_FLUTTER" &&
      activeCodeSet.has("VAGAL_AV_BLOCK_BENIGN") &&
      (f.atrial_rate_bpm == null || f.atrial_rate_bpm < 240)
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: "Suppressed conflicting AI-only Atrial Flutter signal in benign asymptomatic vagal AV block",
          suppressedReasonAr: "تم كتم إشارة الرفرفة الأذينية المتعارضة في وجود إحصار ودي حميد بدون أعراض",
        });
      }
      return false;
    }
    // Suppress uncorroborated AI-only WPW when PR is clearly not short (>= 130 ms) or null (<0.92) AND an active RBBB/LBBB or primary MI explains QRS morphology (preserves A11 WPW where delta wave widens QRS/IVCD)
    const hasActiveTrueBbb = activeCodeSet.has("RBBB") || activeCodeSet.has("LBBB");
    const prExcludesWpw = prVal != null && prVal >= 130;
    if (
      x.source === "ai_model" &&
      x.code === "WPW_PATTERN" &&
      (prExcludesWpw || (prVal == null && (x.fusionConfidence ?? 0) < 0.92)) &&
      (hasActiveTrueBbb ||
        hasPrimaryMiActive ||
        (prVal != null && prVal >= 140 && qrsVal != null && qrsVal < 110))
    ) {
      if (hasActiveTrueBbb) suppressedWpwForBbb = true;
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: "Uncorroborated AI-only WPW suppressed: no short PR (<120 ms) and primary conduction/MI pattern explains QRS morphology",
          suppressedReasonAr: "تم كتم إشارة WPW غير المؤكدة: لا توجد مسافة PR قصيرة (<120 ms) والنمط الأساسي يفسّر شكل QRS",
        });
      }
      return false;
    }
    // Suppress weak AI-only LVH on overwhelmingly normal sinus rhythm without waveform voltage criteria (protects D4, preserves A9)
    if (
      x.source === "ai_model" &&
      x.code === "LVH" &&
      !hasWaveformLvh &&
      nsrAiProb >= 0.65 &&
      lvhAiProb < 0.45
    ) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: "Borderline AI-only LVH signal without voltage criteria suppressed on dominant Normal Sinus Rhythm",
          suppressedReasonAr: "تم كتم إشارة LVH ضعيفة بدون معايير فولتية في وجود نظم جيبي طبيعي سائد",
        });
      }
      return false;
    }
    // Suppress uncorroborated AI-only NSTEMI_ISCHEMIA when dominant Normal Sinus Rhythm or primary non-ischemic rhythm/conduction is established
    const hasMeasuredIschemia =
      f.st_provenance !== "pixel_estimate" &&
      ((f.st_depression_leads?.length ?? 0) > 0 || (f.t_wave_inversion_leads?.length ?? 0) > 0 || Object.keys(f.st_elevation_mm || {}).length > 0);
    const hasFastAtrialTachy =
      (activeCodeSet.has("ATRIAL_FLUTTER") || activeCodeSet.has("ATRIAL_FIBRILLATION") || activeCodeSet.has("ATRIAL_FIBRILLATION_RVR")) &&
      (hrVal == null || hrVal >= 110);
    const hasNonIschemicPrimary =
      hasNormalSignal ||
      activeCodeSet.has("RBBB") ||
      activeCodeSet.has("LAFB") ||
      activeCodeSet.has("LPFB") ||
      activeCodeSet.has("IVCD") ||
      activeCodeSet.has("LVH") ||
      activeCodeSet.has("VENTRICULAR_ECTOPY") ||
      activeCodeSet.has("PVC_VENTRICULAR_ECTOPY") ||
      activeCodeSet.has("ATRIAL_ECTOPY") ||
      activeCodeSet.has("PAC_ATRIAL_ECTOPY") ||
      activeCodeSet.has("ATRIAL_FLUTTER") ||
      activeCodeSet.has("ATRIAL_FIBRILLATION") ||
      activeCodeSet.has("ATRIAL_FIBRILLATION_RVR") ||
      activeCodeSet.has("PACEMAKER_RHYTHM");
    const suppressNstemiAsymptomatic =
      !f.chest_pain_or_shock &&
      ((hasDominantNsr && !hasMeasuredStElev && hasNoManualSt) ||
        (x.source === "ai_model" && !hasMeasuredIschemia && (x.fusionConfidence ?? 0) < 0.78 && hasNonIschemicPrimary) ||
        (hasFastAtrialTachy && (x.source === "ai_model" || f.st_provenance === "ai_model" || !hasMeasuredIschemia)));
    const suppressNstemiChestPainOnNormal =
      Boolean(f.chest_pain_or_shock) &&
      nsrAiProb >= 0.60 &&
      nsrAiProb > nstemiAiProb &&
      x.source === "ai_model" &&
      !hasMeasuredStElev &&
      !hasMeasuredIschemia;
    if (x.code === "NSTEMI_ISCHEMIA" && (suppressNstemiAsymptomatic || suppressNstemiChestPainOnNormal)) {
      if (!postSuppressed.some((s) => s.code === x.code)) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: "Uncorroborated AI-only ST-T / NSTEMI signal — verify ST-T segments manually and repeat ECG if symptoms persist",
          suppressedReasonAr: "إشارة NSTEMI من الموديل بدون تأكيد مقاس — تحقّق من شريحة ST-T يدوياً وأعد التخطيط إذا استمرت الأعراض",
        });
      }
      return false;
    }
    if (x.code === "NSTEMI_ISCHEMIA" && x.source === "rules" && !aiCalledNstemi && (hasSecondaryStConfounder || hasRbbbSecondaryOnly)) {
      if (!postSuppressed.some((s) => s.code === "NSTEMI_ISCHEMIA")) {
        postSuppressed.push({
          ...x,
          suppressedReasonEn: "Secondary ST-T repolarization change expected with LBBB / Paced Rhythm / WPW / RBBB (or superseded by STEMI) — not primary NSTEMI",
          suppressedReasonAr: "تغيّرات ST-T ثانوية متوقّعة مع LBBB أو Pacemaker Rhythm أو WPW أو RBBB (أو مغطّاة بـ STEMI) وليست NSTEMI أولي",
        });
      }
      return false;
    }
    return true;
  });
  if ((suppressedSvtForSinusTachy || suppressedVtForNarrowQrs) && !filteredAbnormalActive.some((x) => x.code === "SINUS_TACHYCARDIA")) {
    const rescuedSt =
      mergedFindings.find((x) => x.code === "SINUS_TACHYCARDIA") ??
      postSuppressed.find((x) => x.code === "SINUS_TACHYCARDIA");
    if (rescuedSt) {
      filteredAbnormalActive.push({ ...rescuedSt, isDemoted: false, demotionReason: undefined, suppressedReasonEn: undefined, suppressedReasonAr: undefined });
      const dIdx = demotedMerged.findIndex((d) => d.code === "SINUS_TACHYCARDIA");
      if (dIdx >= 0) demotedMerged.splice(dIdx, 1);
      const sIdx = postSuppressed.findIndex((s) => s.code === "SINUS_TACHYCARDIA");
      if (sIdx >= 0) postSuppressed.splice(sIdx, 1);
    }
  }
  if (suppressedWpwForBbb && !filteredAbnormalActive.some((x) => x.code === "RBBB" || x.code === "LBBB" || x.code === "IVCD")) {
    const rescuedBbb = mergedFindings.find((x) => x.code === "RBBB" || x.code === "LBBB" || x.code === "IVCD");
    if (rescuedBbb) {
      filteredAbnormalActive.push({ ...rescuedBbb, isDemoted: false, demotionReason: undefined });
      const idx = demotedMerged.findIndex((d) => d.code === rescuedBbb.code);
      if (idx >= 0) demotedMerged.splice(idx, 1);
    }
  }
  // v6.3 Post-Suppression Zombie Composite Guard: never allow PRE_EXCITED_AFIB on non-rapid (<110) or narrow (<120 ms) traces
  // or when its constituent WPW_PATTERN was suppressed; also drop UNCLASSIFIED_QT_ECTOPY if LONG_QT_OR_ECTOPY was suppressed.
  const suppressedCodeSet = new Set(postSuppressed.map((s) => s.code));
  const hasToxicMetabolicWctMimic =
    activeCodeSet.has("HYPERKALEMIA_SEVERE") ||
    activeCodeSet.has("TCA_SODIUM_BLOCKADE") ||
    Boolean(f.dka_ckd_or_high_k && qrsVal != null && qrsVal >= 120);
  const preExcitedPhysiologicallyInvalid =
    (hrVal != null && hrVal < 110) ||
    (qrsVal != null && qrsVal < 120) ||
    suppressedCodeSet.has("WPW_PATTERN") ||
    hasToxicMetabolicWctMimic;
  for (let i = filteredAbnormalActive.length - 1; i >= 0; i--) {
    const item = filteredAbnormalActive[i]!;
    if (item.code === "PRE_EXCITED_AFIB" && preExcitedPhysiologicallyInvalid) {
      if (!postSuppressed.some((s) => s.code === item.code)) {
        postSuppressed.push({
          ...item,
          suppressedReasonEn: "Suppressed PRE_EXCITED_AFIB: physiological FBI criteria (HR >= 110 bpm and wide QRS >= 120 ms with valid WPW) not met",
          suppressedReasonAr: "تم كتم PRE_EXCITED_AFIB: لم تتحقق المعايير الفسيولوجية لـ FBI (نبض >= 110 و QRS عريض >= 120 ms مع WPW مؤكد)",
        });
      }
      filteredAbnormalActive.splice(i, 1);
    } else if (item.code === "UNCLASSIFIED_QT_ECTOPY" && suppressedCodeSet.has("LONG_QT_OR_ECTOPY")) {
      filteredAbnormalActive.splice(i, 1);
    }
  }
  if (filteredAbnormalActive.length > 0) {
    for (const x of activeMerged) {
      if (x.code === "NORMAL_SINUS_RHYTHM" || x.code === "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS") {
        if (!postSuppressed.some((s) => s.code === x.code)) {
          postSuppressed.push({
            ...x,
            suppressedReasonEn: "Set aside because a higher-priority confirmed finding is present",
            suppressedReasonAr: "مُستبعد لوجود تشخيص مؤكد أعلى أولوية",
          });
        }
      }
    }
    rankedActive = filteredAbnormalActive;
  } else if (hasNormalSignal) {
    const activeNorm = activeMerged.filter((x) => isCanonicalNormal(x.code) || isAiDerivedNormal(x.code));
    if (activeNorm.length > 0) {
      rankedActive = activeNorm;
    } else {
      const rescued =
        mergedFindings.find((x) => isCanonicalNormal(x.code) || isAiDerivedNormal(x.code)) ??
        suppressedFindings.find((x) => isCanonicalNormal(x.code) || isAiDerivedNormal(x.code));
      if (rescued) {
        rankedActive = [{ ...rescued, code: "NORMAL_SINUS_RHYTHM", urgency: "NORMAL", isDemoted: false, demotionReason: undefined }];
        const idx = demotedMerged.findIndex((d) => d.code === rescued.code);
        if (idx >= 0) demotedMerged.splice(idx, 1);
      } else {
        rankedActive = [{
          code: "NORMAL_SINUS_RHYTHM",
          urgency: "NORMAL",
          priority: URGENCY_PRIORITY.NORMAL,
          urgency_label_en: URGENCY_LABELS.NORMAL.en,
          urgency_label_ar: URGENCY_LABELS.NORMAL.ar,
          name_en: "Normal Sinus Rhythm",
          name_ar: "نظم جيبي طبيعي (Normal Sinus Rhythm)",
          evidence: ["Normal sinus rhythm — no corroborated acute abnormality"],
          explanation_en: "Sinus rhythm with normal rate and intervals; no corroborated ischemic or conduction abnormality.",
          explanation_ar: "نظم جيبي بمعدل ومسافات طبيعية دون دليل مؤكد على نقص تروية أو اضطراب توصيل.",
          immediate_action_en: "Correlate clinically; repeat ECG if symptoms develop or persist.",
          immediate_action_ar: "اربط النتيجة بالحالة السريرية وأعد التخطيط إذا ظهرت أو استمرت أعراض.",
          confidence: "moderate",
          source: "rules",
          sourceLabel: "Clinical Rules",
          canonicalParent: "NORMAL",
          fusionConfidence: 0.75,
          rankScore: 0.75,
          tier: 2,
          nStrongSources: 1,
          isDemoted: false,
          concordanceLevel: "moderate",
          concordanceLabelEn: "Moderate",
          concordanceLabelAr: "متوسط",
          isConfirmed: true,
          certaintyTier: "confirmed",
          sourceBreakdown: [],
        } as unknown as FusedECGFinding];
      }
    }
  }
  // Explicit Sinus Bradycardia / Sinus Tachycardia guarantee on clear non-borderline rates
  const nonSinusBradyBlocker = rankedActive.some((x) =>
    ["COMPLETE_HEART_BLOCK", "THIRD_DEGREE_COMPLETE_AV_BLOCK", "HIGH_GRADE_AV_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "MOBITZ_II_AV_BLOCK", "MOBITZ_TYPE_2_AV_BLOCK", "JUNCTIONAL_RHYTHM", "PACEMAKER_RHYTHM", "PACED_RHYTHM", "ATRIAL_FIBRILLATION", "ATRIAL_FLUTTER", "VAGAL_AV_BLOCK_BENIGN"].includes(x.code)
  );
  if (hrVal != null && hrVal > 20 && hrVal < 55 && !nonSinusBradyBlocker) {
    const genericIdx = rankedActive.findIndex((x) => x.code === "BRADYCARDIA");
    if (genericIdx >= 0 && !rankedActive.some((x) => x.code === "SINUS_BRADYCARDIA")) {
      rankedActive[genericIdx] = {
        ...rankedActive[genericIdx]!,
        code: "SINUS_BRADYCARDIA",
        name_en: "Sinus Bradycardia",
        name_ar: "بطء النظم الجيبي (Sinus Bradycardia)",
      };
    } else if (!rankedActive.some((x) => x.code === "SINUS_BRADYCARDIA" || x.code === "MARKED_BRADYCARDIA")) {
      rankedActive = rankedActive.filter((x) => x.code !== "NORMAL_SINUS_RHYTHM" && x.code !== "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS");
      const hasOtherPrimaryAbn = rankedActive.length > 0;
      const bradyRank = (!hasOtherPrimaryAbn || hrVal < 50) ? 0.82 : 0.52;
      rankedActive.push({
        code: "SINUS_BRADYCARDIA",
        urgency: "ABNORMAL",
        priority: URGENCY_PRIORITY.ABNORMAL,
        urgency_label_en: URGENCY_LABELS.ABNORMAL.en,
        urgency_label_ar: URGENCY_LABELS.ABNORMAL.ar,
        name_en: "Sinus Bradycardia",
        name_ar: "بطء النظم الجيبي (Sinus Bradycardia)",
        evidence: [`Measured heart rate ${Math.round(hrVal)} bpm (< 60 bpm) without high-grade AV block`],
        explanation_en: `Sinus rhythm with ventricular rate ${Math.round(hrVal)} bpm (< 60 bpm).`,
        explanation_ar: `نظم جيبي بمعدل بطيني ${Math.round(hrVal)} نبضة/دقيقة (أقل من 60).`,
        immediate_action_en: "Assess symptoms (dizziness, syncope, hypotension) and review beta-blockers/CCBs/digoxin.",
        immediate_action_ar: "قيّم الأعراض (دوخة، إغماء، هبوط ضغط) وراجع أدوية إبطاء النبض.",
        confidence: "moderate",
        source: "rules",
        sourceLabel: "Clinical Rules",
        canonicalParent: "BRADYCARDIA",
        fusionConfidence: 0.75,
        rankScore: bradyRank,
        tier: 2,
        nStrongSources: 1,
        isDemoted: false,
        concordanceLevel: "moderate",
        concordanceLabelEn: "Moderate",
        concordanceLabelAr: "متوسط",
        isConfirmed: true,
        certaintyTier: "confirmed",
        sourceBreakdown: [],
      } as unknown as FusedECGFinding);
    }
  }
  const nonSinusTachyBlocker = rankedActive.some((x) =>
    ["ATRIAL_FIBRILLATION", "ATRIAL_FIBRILLATION_RVR", "ATRIAL_FLUTTER", "SVT_NARROW", "SVT_TACHYCARDIA", "VT_MONOMORPHIC", "VENTRICULAR_TACHYCARDIA", "PRE_EXCITED_AFIB", "PACEMAKER_RHYTHM", "PACED_RHYTHM"].includes(x.code)
  );
  if (hrVal != null && hrVal > 105 && hrVal < 155 && !nonSinusTachyBlocker) {
    const genericTachyIdx = rankedActive.findIndex((x) => x.code === "TACHYCARDIA_UNSPECIFIED");
    if (genericTachyIdx >= 0 && !rankedActive.some((x) => x.code === "SINUS_TACHYCARDIA")) {
      rankedActive[genericTachyIdx] = {
        ...rankedActive[genericTachyIdx]!,
        code: "SINUS_TACHYCARDIA",
        name_en: "Sinus Tachycardia",
        name_ar: "تسرّع النظم الجيبي (Sinus Tachycardia)",
      };
    }
  }
  // v6.9 Guard R1: AFib vs Atrial Flutter Disambiguation via R-R Regularity (rr_cv / rhythm_class), Sawtooth/Atrial Rate, & Co-Detection.
  // Coarse AFib frequently co-fires Atrial Flutter in visual AI models (creating a sidebar "AFib · Irregular" vs headline "Atrial Flutter" mismatch).
  // Preserves true fixed-block AFlutter (rr_cv < 0.06, classic 2:1 ~150 bpm, sawtooth, or atrial_rate >= 240) and AFib + CHB escape.
  {
    const rrCvVal = typeof f.rr_cv === "number" && Number.isFinite(f.rr_cv) ? f.rr_cv : null;
    const isIrregularlyIrregular =
      f.rhythm_class === "irregularly_irregular" ||
      (rrCvVal != null && rrCvVal >= 0.10);
    const isStrictlyRegular =
      f.rhythm_class === "regular" ||
      (rrCvVal != null && rrCvVal > 0 && rrCvVal < 0.06);
    const isClassic2to1FlutterRate =
      typeof hrVal === "number" &&
      hrVal >= 138 &&
      hrVal <= 162 &&
      (rrCvVal == null || rrCvVal < 0.08);
    const hasFlutterEvidence =
      Boolean(f.sawtooth_flutter) ||
      (!isIrregularlyIrregular &&
        typeof f.atrial_rate_bpm === "number" &&
        Number.isFinite(f.atrial_rate_bpm) &&
        f.atrial_rate_bpm >= 240 &&
        f.atrial_rate_bpm <= 340);
    const afibItem = rankedActive.find(
      (x) => x.code === "ATRIAL_FIBRILLATION" || x.code === "ATRIAL_FIBRILLATION_RVR"
    );
    const flutterItem = rankedActive.find((x) => x.code === "ATRIAL_FLUTTER");
    const hasAfibInRanked = Boolean(afibItem);
    const hasFlutterInRanked = Boolean(flutterItem);
    const hasChbInRanked = rankedActive.some(
      (x) => x.code === "COMPLETE_HEART_BLOCK" || x.code === "THIRD_DEGREE_COMPLETE_AV_BLOCK"
    );

    if (hasFlutterInRanked && hasAfibInRanked) {
      if ((hasFlutterEvidence || isStrictlyRegular || isClassic2to1FlutterRate) && !hasChbInRanked) {
        // True fixed-block / sawtooth / 2:1 Atrial Flutter -> suppress AI-only AFib so AFlutter leads cleanly
        rankedActive = rankedActive.filter((x) => {
          if ((x.code === "ATRIAL_FIBRILLATION" || x.code === "ATRIAL_FIBRILLATION_RVR") && x.source === "ai_model") {
            if (!postSuppressed.some((s) => s.code === x.code)) {
              postSuppressed.push({
                ...x,
                suppressedReasonEn: "Regular R-R intervals or sawtooth/2:1 flutter physiology without complete heart block favor Atrial Flutter over Atrial Fibrillation",
                suppressedReasonAr: "انتظام مسافات R-R أو وجود خصائص الرفرفة الأذينية (Sawtooth / 2:1) بدون إحصار قلبي كامل يرجّح الرفرفة الأذينية على الرجفان الأذيني",
              });
            }
            return false;
          }
          return true;
        });
      } else if (isIrregularlyIrregular) {
        // Confirmed irregular R-R without sawtooth/flutter rate -> suppress AI-only AFlutter so AFib leads cleanly
        rankedActive = rankedActive.filter((x) => {
          if (x.code === "ATRIAL_FLUTTER" && x.source === "ai_model") {
            if (!postSuppressed.some((s) => s.code === x.code)) {
              postSuppressed.push({
                ...x,
                suppressedReasonEn: "Irregularly irregular R-R intervals without sawtooth flutter waves favor Atrial Fibrillation over Atrial Flutter",
                suppressedReasonAr: "عدم انتظام مسافات R-R بشكل عشوائي بدون موجات منشارية (Sawtooth) يرجّح الرجفان الأذيني (AFib) على الرفرفة الأذينية",
              });
            }
            return false;
          }
          return true;
        });
      } else {
        // Both AFib and AFlutter co-fired with unmeasured/indeterminate RR variability and no sawtooth/2:1/regular flutter evidence:
        // Promote AFib above AFlutter (keeping AFlutter visible as secondary differential) so headline agrees with AFib rhythm display.
        const flutterRank = flutterItem?.rankScore ?? flutterItem?.fusionConfidence ?? 0.85;
        const afibConf = afibItem?.fusionConfidence ?? 0;
        if (afibConf >= 0.45) {
          const targetUrg: UrgencyLevel =
            (urgRank[afibItem?.urgency ?? "ABNORMAL"] ?? 0) >= (urgRank[flutterItem?.urgency ?? "URGENT"] ?? 0)
              ? (afibItem?.urgency ?? "URGENT")
              : (flutterItem?.urgency ?? "URGENT");
          rankedActive = rankedActive.map((x) =>
            x.code === "ATRIAL_FIBRILLATION" || x.code === "ATRIAL_FIBRILLATION_RVR"
              ? {
                  ...x,
                  urgency: targetUrg,
                  priority: URGENCY_PRIORITY[targetUrg],
                  urgency_label_en: URGENCY_LABELS[targetUrg].en,
                  urgency_label_ar: URGENCY_LABELS[targetUrg].ar,
                  rankScore: Math.max(x.rankScore ?? 0, flutterRank + 0.05),
                }
              : x
          );
        }
      }
    } else if (hasFlutterInRanked && !hasAfibInRanked && isIrregularlyIrregular && !hasFlutterEvidence) {
      // Only single-source AI-only AFlutter fired on a confirmed irregularly irregular trace -> reclassify cleanly to Atrial Fibrillation
      const afibLib = lookupClinicalEntry("ATRIAL_FIBRILLATION", "Atrial Fibrillation");
      const rrNote = rrCvVal != null ? ` (RR CV ${(rrCvVal * 100).toFixed(0)}%)` : "";
      rankedActive = rankedActive.map((x) => {
        if (x.code === "ATRIAL_FLUTTER" && x.source === "ai_model" && (x.nStrongSources ?? 1) <= 1) {
          return {
            ...x,
            code: "ATRIAL_FIBRILLATION",
            name_en: afibLib ? afibLib.title_en : "Atrial Fibrillation (AFib)",
            name_ar: afibLib ? afibLib.title_ar : "الرجفان الأذيني (Atrial Fibrillation)",
            explanation_en: afibLib
              ? afibLib.explanation_en
              : `Irregularly irregular rhythm${rrNote} without discrete P waves or sawtooth flutter waves favors Atrial Fibrillation (coarse AFib can visually mimic variable-block Atrial Flutter).`,
            explanation_ar: afibLib
              ? afibLib.explanation_ar
              : `إيقاع غير منتظم عشوائياً${rrNote} بدون موجات P واضحة أو موجات منشارية يرجّح الرجفان الأذيني (الرجفان الخشن قد يشبه الرفرفة الأذينية بصرياً).`,
            immediate_action_en: afibLib ? afibLib.action_en : x.immediate_action_en,
            immediate_action_ar: afibLib ? afibLib.action_ar : x.immediate_action_ar,
            evidence: [
              ...(x.evidence || []),
              `Irregularly irregular R-R intervals${rrNote} without sawtooth flutter waves favor Atrial Fibrillation (coarse AFib vs variable-block AFlutter)`,
            ],
          };
        }
        return x;
      });
    }
  }
  const isPvcCode = (c: string) => c === "VENTRICULAR_ECTOPY" || c === "PVC_VENTRICULAR_ECTOPY";
  const isStemiRankCode = (c: string) =>
    c === "STEMI" || c === "LMCA_OCCLUSION" || c === "ASLANGER_PATTERN" || c === "SOUTH_AFRICAN_FLAG" || c === "HYPERACUTE_T_WAVES" || c === "ANTERIOR_SEPTAL_MI" || c === "INFERIOR_POSTERIOR_MI" || c === "LATERAL_MI" || c === "POSTERIOR_STEMI" || c === "RV_STEMI" ||
    c === "STEMI_ANTERIOR" || c === "STEMI_INFERIOR" || c === "STEMI_LATERAL" || c === "STEMI_POSTERIOR" || c === "INFERIOR_POSTEROLATERAL_MI" || c === "DE_WINTER_STEMI" || c === "DE_WINTER_T_WAVES" || c === "CARDIOGENIC_SHOCK_RV_MI" || c === "SGARBOSSA_POSITIVE";
  const isPacedCode = (c: string) => c === "PACEMAKER_RHYTHM" || c === "PACED_RHYTHM";
  // Safe Pacemaker allow-list: Paced rhythm ONLY outranks pacing-induced mimics & secondary findings,
  // NEVER overriding emergencies (STEMI, Sgarbossa, VT, VF, Torsades, CHB, Hyperkalemia, AFib RVR, SVT, Long QT Critical, Pericarditis).
  const PACED_SECONDARY_MIMICS = new Set([
    "LBBB", "COMPLETE_LBBB", "ILBBB", "RBBB", "IRBBB", "IVCD", "LAFB", "LPFB",
    "LVH", "LVH_VOLTAGE", "LVH_STRAIN", "RVH", "LOW_QRS_VOLTAGE", "RIGHT_ATRIAL_ENLARGEMENT", "LEFT_ATRIAL_ENLARGEMENT",
    "FIRST_DEGREE_AV_BLOCK", "SINUS_TACHYCARDIA", "SINUS_BRADYCARDIA",
    "NSTEMI_ISCHEMIA", "NON_SPECIFIC_ST_T", "EARLY_REPOLARIZATION",
  ]);
  const pacedOutranks = (pacedCandidateCode: string, otherCode: string, acsCardActive: boolean) =>
    isPacedCode(pacedCandidateCode) &&
    PACED_SECONDARY_MIMICS.has(otherCode) &&
    !(otherCode === "NSTEMI_ISCHEMIA" && acsCardActive);
  // v5.11 Freeze: Root-cause ranking precedence
  // 1) Primary rhythm/conduction disorders outrank secondary structural/voltage findings (LVH, RVH, RAE, LOW_QRS_VOLTAGE)
  // 2) Blind image-only NSTEMI_ISCHEMIA (without chest pain or verified ST depression) does not steal Rank 1 from primary rhythm/conduction disorders
  // 3) Confirmed STEMI ALWAYS outranks NSTEMI_ISCHEMIA (checked BEFORE urgency tie-break)
  // 4) BRUGADA_TYPE_1 never hijacks competing STEMI / LBBB / Paced / Hyperkalemia unless explicitly selected by clinician
  const NON_ISCHEMIC_RHYTHM_OR_CONDUCTION_PRIMARIES = new Set([
    "ATRIAL_FIBRILLATION", "ATRIAL_FIBRILLATION_RVR", "ATRIAL_FLUTTER", "SVT_NARROW", "SVT_TACHYCARDIA",
    "PACEMAKER_RHYTHM", "PACED_RHYTHM", "LBBB", "ILBBB", "RBBB", "IRBBB", "IVCD", "LAFB", "LPFB", "WPW_PATTERN",
    "FIRST_DEGREE_AV_BLOCK", "MOBITZ_I_AV_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "HIGH_GRADE_AV_BLOCK", "COMPLETE_HEART_BLOCK",
    "TRIFASCICULAR_BLOCK_PATTERN", "BIFASCICULAR_BLOCK",
    "SINUS_BRADYCARDIA", "SINUS_TACHYCARDIA", "PVC_BIGEMINY", "VENTRICULAR_TRIGEMINY",
    "VENTRICULAR_ECTOPY", "PVC_VENTRICULAR_ECTOPY", "ATRIAL_ECTOPY",
  ]);
  const SECONDARY_STRUCTURAL_OR_VOLTAGE_CODES = new Set([
    "LVH", "RVH", "RIGHT_ATRIAL_ENLARGEMENT", "LEFT_ATRIAL_ENLARGEMENT", "LOW_QRS_VOLTAGE",
  ]);
  const SECONDARY_ST_CONFOUNDER_PRIMARIES = new Set(["LBBB", "PACEMAKER_RHYTHM", "PACED_RHYTHM", "WPW_PATTERN"]);
  const hasSecondaryStConfounderPrimary =
    rankedActive.some((x) => SECONDARY_ST_CONFOUNDER_PRIMARIES.has(x.code)) &&
    !rankedActive.some((x) => x.code === "SGARBOSSA_POSITIVE");
  const hasCompetingNonIschemicPrimary = rankedActive.some((x) => NON_ISCHEMIC_RHYTHM_OR_CONDUCTION_PRIMARIES.has(x.code));
  const hasAnyStemiInActive = rankedActive.some((x) => isStemiRankCode(x.code));
  const hasNonStemiBrugadaConfounder =
    hasSecondaryStConfounderPrimary ||
    rankedActive.some((x) => x.code === "HYPERKALEMIA" || x.code === "HYPERKALEMIA_SEVERE");
  const hasHighConfBrugadaSpecialist = aiPreds.some(
    (p) => p?.code === "BRUGADA_TYPE_1" && typeof p.prob === "number" && p.prob >= 0.80
  );
  const hasBrugadaHijackConfounder =
    hasNonStemiBrugadaConfounder ||
    (hasAnyStemiInActive && (Boolean(f.chest_pain_or_shock) || !hasHighConfBrugadaSpecialist));
  if (hasBrugadaHijackConfounder && f.brugada_pattern !== "type_1") {
    rankedActive = rankedActive.filter((x) => x.code !== "BRUGADA_TYPE_1");
  }
  const nstemiCandidate = rankedActive.find((x) => x.code === "NSTEMI_ISCHEMIA");
  const hasVerifiedStDep =
    (f.st_depression_leads?.length ?? 0) > 0 &&
    (f.st_provenance === "manual" || f.st_provenance === "printed_header");
  const hasStrongLvhConfounder = rankedActive.some((x) => (x.code === "LVH" || x.code === "LVH_STRAIN") && (hasWaveformLvh || x.source !== "ai_model" || (x.fusionConfidence ?? 0) >= 0.80));
  const hasLongQtPrimary = rankedActive.some((x) => x.code === "LONG_QT" || x.code === "LONG_QT_CRITICAL");
  const hasDigitalisPrimary = rankedActive.some((x) => x.code === "DIGITALIS_EFFECT");
  const hasAcsClinicalCardPre = Boolean(f.chest_pain_or_shock || f.pain_free_window || f.hemodynamic_unstable);
  const isStrongNstemi =
    !hasSecondaryStConfounderPrimary &&
    !hasDigitalisPrimary &&
    Boolean(
      nstemiCandidate &&
      (hasVerifiedStDep ||
        Boolean(f.chest_pain_or_shock) ||
        (!hasCompetingNonIschemicPrimary &&
          !hasStrongLvhConfounder &&
          !hasLongQtPrimary &&
          ((f.st_depression_leads?.length ?? 0) >= 2 ||
            (nstemiCandidate.fusionConfidence ?? 0) >= 0.88)))
    );
  const isSecondaryBlindNstemi =
    hasSecondaryStConfounderPrimary ||
    (!hasAcsClinicalCardPre &&
      !hasAnyStemiInActive &&
      !isStrongNstemi &&
      (hasCompetingNonIschemicPrimary || hasStrongLvhConfounder || hasLongQtPrimary || hasDigitalisPrimary) &&
      f.st_provenance !== "manual" &&
      f.st_provenance !== "printed_header");
  if (isSecondaryBlindNstemi) {
    rankedActive = rankedActive.map((x) =>
      x.code === "NSTEMI_ISCHEMIA" && x.urgency === "URGENT"
        ? { ...x, urgency: "ABNORMAL" as UrgencyLevel, priority: URGENCY_PRIORITY.ABNORMAL, urgency_label_en: URGENCY_LABELS.ABNORMAL.en, urgency_label_ar: URGENCY_LABELS.ABNORMAL.ar }
        : x
    );
  }
  // If STEMI and NSTEMI_ISCHEMIA coexist without confounder, ensure STEMI urgency is at least CRITICAL
  if (hasAnyStemiInActive && nstemiCandidate && !hasSecondaryStConfounderPrimary) {
    rankedActive = rankedActive.map((x) =>
      isStemiRankCode(x.code) && x.urgency !== "CRITICAL"
        ? { ...x, urgency: "CRITICAL" as UrgencyLevel, priority: URGENCY_PRIORITY.CRITICAL, urgency_label_en: URGENCY_LABELS.CRITICAL.en, urgency_label_ar: URGENCY_LABELS.CRITICAL.ar }
        : x
    );
  }
  // ACLS Tier-0 Immediate Cardiac Arrest Precedence (strictly safety-gated):
  // Confirmed CRITICAL VF / Polymorphic VT (Torsades) and Asystole / Ventricular Standstill
  // (plus Monomorphic VT ONLY when pulse_absent or hemodynamic_unstable is explicitly flagged)
  // MUST rank #1 above STEMI and all other diagnoses so immediate Defibrillation/CPR precedes
  // Aspirin/Cath Lab — while keeping co-existing STEMI visible right underneath as #2 for post-ROSC care.
  // Safety guards:
  //   1) Never fires for demoted, unconfirmed, or non-CRITICAL arrest candidates.
  //   2) Yields if clinician explicitly flagged Tremor / Nebulizer / Loose-Lead artifact WITHOUT pulse_absent/unstable.
  const arrestArtifactOverrideBlocked =
    Boolean(f.tremor_or_nebulizer_or_loose_lead) && !Boolean(f.pulse_absent) && !Boolean(f.hemodynamic_unstable);
  const isConfirmedCardiacArrestTier0 = (item: (typeof rankedActive)[number]) => {
    if (arrestArtifactOverrideBlocked) return false;
    if (item.urgency !== "CRITICAL") return false;
    if ("isDemoted" in item && item.isDemoted) return false;
    if ("isConfirmed" in item && item.isConfirmed === false) return false;
    const c = item.code;
    if (
      c === "VF_OR_POLYMORPHIC_VT" ||
      c === "ASYSTOLE_OR_SINUS_ARREST" ||
      c === "VENTRICULAR_FIBRILLATION" ||
      c === "TORSADES_DE_POINTES" ||
      c === "TORSADES_OR_VF" ||
      c === "ASYSTOLE"
    ) {
      return true;
    }
    if ((c === "VENTRICULAR_TACHYCARDIA" || c === "VT_MONOMORPHIC") && (Boolean(f.pulse_absent) || Boolean(f.hemodynamic_unstable))) {
      return true;
    }
    return false;
  };
  const isHighGradeAvbCode = (c: string) =>
    c === "HIGH_GRADE_OR_2_TO_1_AV_BLOCK" ||
    c === "HIGH_GRADE_AV_BLOCK" ||
    c === "COMPLETE_HEART_BLOCK" ||
    c === "THIRD_DEGREE_COMPLETE_AV_BLOCK" ||
    c === "MOBITZ_II_AV_BLOCK" ||
    c === "MOBITZ_TYPE_2_AV_BLOCK";
  const isGenericBradyCode = (c: string) =>
    c === "BRADYCARDIA" || c === "SINUS_BRADYCARDIA" || c === "MARKED_BRADYCARDIA";
  rankedActive = [...rankedActive].sort((a, b) => {
    if (isConfirmedCardiacArrestTier0(a) && !isConfirmedCardiacArrestTier0(b)) return -1;
    if (isConfirmedCardiacArrestTier0(b) && !isConfirmedCardiacArrestTier0(a)) return 1;
    if (isStemiRankCode(a.code) && b.code === "WELLENS_SYNDROME") return -1;
    if (isStemiRankCode(b.code) && a.code === "WELLENS_SYNDROME") return 1;
    // Root-cause fix #1: Confirmed STEMI ALWAYS outranks NSTEMI_ISCHEMIA regardless of urgency tie-break
    if (isStemiRankCode(a.code) && b.code === "NSTEMI_ISCHEMIA") return -1;
    if (isStemiRankCode(b.code) && a.code === "NSTEMI_ISCHEMIA") return 1;
    // Root-cause fix #6 (Safe Pacemaker precedence): outranks ONLY pacing-induced mimics, never emergencies
    if (pacedOutranks(a.code, b.code, hasAcsClinicalCardPre)) return -1;
    if (pacedOutranks(b.code, a.code, hasAcsClinicalCardPre)) return 1;
    const uDiff = (urgRank[b.urgency] ?? 0) - (urgRank[a.urgency] ?? 0);
    if (uDiff !== 0) return uDiff;
    if (isHighGradeAvbCode(a.code) && isGenericBradyCode(b.code)) return -1;
    if (isHighGradeAvbCode(b.code) && isGenericBradyCode(a.code)) return 1;
    // Root-cause fix #2 & #5: Blind NSTEMI_ISCHEMIA yields to primary rhythm/conduction disorders, LVH strain, Long QT, and Digitalis effect
    if (isSecondaryBlindNstemi) {
      const yieldsTo = (c: string) =>
        NON_ISCHEMIC_RHYTHM_OR_CONDUCTION_PRIMARIES.has(c) ||
        ((c === "LVH" || c === "LVH_STRAIN") && hasStrongLvhConfounder) ||
        c === "LONG_QT" || c === "LONG_QT_CRITICAL" || c === "DIGITALIS_EFFECT";
      if (a.code === "NSTEMI_ISCHEMIA" && yieldsTo(b.code)) return 1;
      if (b.code === "NSTEMI_ISCHEMIA" && yieldsTo(a.code)) return -1;
    }
    // Root-cause fix #3: Secondary structural/voltage findings (LVH, RAE, LOW_QRS_VOLTAGE) yield to active primary rhythm/conduction disorders
    const aIsStruct = SECONDARY_STRUCTURAL_OR_VOLTAGE_CODES.has(a.code);
    const bIsStruct = SECONDARY_STRUCTURAL_OR_VOLTAGE_CODES.has(b.code);
    const aIsPrimRhy = NON_ISCHEMIC_RHYTHM_OR_CONDUCTION_PRIMARIES.has(a.code) && (a.fusionConfidence ?? 0.5) >= 0.45;
    const bIsPrimRhy = NON_ISCHEMIC_RHYTHM_OR_CONDUCTION_PRIMARIES.has(b.code) && (b.fusionConfidence ?? 0.5) >= 0.45;
    if (aIsStruct && bIsPrimRhy) return 1;
    if (bIsStruct && aIsPrimRhy) return -1;
    const scoreA = (a.rankScore ?? 0) + (isPvcCode(a.code) && (a.fusionConfidence ?? 0) >= 0.60 ? 0.12 : 0);
    const scoreB = (b.rankScore ?? 0) + (isPvcCode(b.code) && (b.fusionConfidence ?? 0) >= 0.60 ? 0.12 : 0);
    return scoreB - scoreA;
  });
  let scopedStandaloneWarnings: StandaloneCardWarning[] = [];
  let cardsAutoDisabled = false;
  if (cardMode === "scoped") {
    rankedActive = rankedActive.filter((x) => !CONTEXT_ONLY_CODES.has(x.code));
    const activeFindingsPreCards = rankedActive.filter((x) => x.code !== "INSUFFICIENT_DATA");
    const activeCodesPreCards = activeFindingsPreCards.map((x) => x.code);
    const topCodePreCards = activeFindingsPreCards[0]?.code;
    const hasUrgentOrCriticalCardNeed = activeFindingsPreCards.some(
      (x) => (x.urgency === "CRITICAL" || x.urgency === "URGENT") && ecgFindingsNeedClinicalCards([x.code])
    );
    cardsAutoDisabled =
      activeCodesPreCards.length > 0 &&
      !ecgFindingsNeedClinicalCards(activeCodesPreCards);
    if (cardsAutoDisabled) {
      scopedStandaloneWarnings = [{
        code: "CLINICAL_CARDS_AUTO_DISABLED",
        text_en: "Self-contained ECG diagnosis: this finding does not require clinical cards — any clinical card selections were automatically disabled.",
        text_ar: "تشخيص مكتمل من التخطيط وحده: هذه النتيجة لا تحتاج بطاقات سريرية — تم تعطيل أثر اختيارات البطاقات تلقائياً.",
      }];
    } else {
      // Type-only: applyContext is generic over ScopedFinding, which declares an index signature that
      // FusedECGFinding does not. The intersection satisfies both; applyContext maps the same objects.
      rankedActive = applyContext(rankedActive as (FusedECGFinding & ScopedFinding)[], f);
      // v5.1: Early Repolarization + pleuritic/positional chest pain favors Acute Pericarditis (URGENT)
      if (
        f.pleuritic_or_dehydration_or_bleed &&
        !f.athlete_young_baseline &&
        rankedActive.some((x) => x.code === "EARLY_REPOLARIZATION") &&
        !rankedActive.some((x) => x.code === "ACUTE_PERICARDITIS")
      ) {
        const erBase = rankedActive.find((x) => x.code === "EARLY_REPOLARIZATION")!;
        rankedActive = [
          {
            ...erBase,
            code: "ACUTE_PERICARDITIS",
            urgency: "URGENT" as UrgencyLevel,
            priority: URGENCY_PRIORITY.URGENT,
            urgency_label_en: URGENCY_LABELS.URGENT.en,
            urgency_label_ar: URGENCY_LABELS.URGENT.ar,
            name_en: "Acute Pericarditis",
            name_ar: "التهاب التامور الحاد (Acute Pericarditis)",
            explanation_en:
              "Diffuse ST elevation / early repolarization morphology combined with pleuritic or positional chest pain strongly favors Acute Pericarditis — evaluate for PR depression, friction rub, and NSAID + colchicine therapy.",
            explanation_ar:
              "ارتفاع ST المنتشر (الذي يشبه الاستقطاب المبكر) مع ألم صدري جنبي/وضعي يرجّح التهاب التامور الحاد بقوة — راجع انخفاض PR وعالج بـ NSAID + colchicine.",
            rankScore: Math.max((erBase.rankScore ?? 0.65) + 0.15, 0.80),
          },
          ...rankedActive,
        ];
      }
      rankedActive = [...rankedActive].sort((a, b) => {
        if (isConfirmedCardiacArrestTier0(a) && !isConfirmedCardiacArrestTier0(b)) return -1;
        if (isConfirmedCardiacArrestTier0(b) && !isConfirmedCardiacArrestTier0(a)) return 1;
        if (isStemiRankCode(a.code) && b.code === "WELLENS_SYNDROME") return -1;
        if (isStemiRankCode(b.code) && a.code === "WELLENS_SYNDROME") return 1;
        if (isStemiRankCode(a.code) && b.code === "NSTEMI_ISCHEMIA") return -1;
        if (isStemiRankCode(b.code) && a.code === "NSTEMI_ISCHEMIA") return 1;
        if (pacedOutranks(a.code, b.code, hasAcsClinicalCardPre)) return -1;
        if (pacedOutranks(b.code, a.code, hasAcsClinicalCardPre)) return 1;
        const uDiff = (urgRank[b.urgency] ?? 0) - (urgRank[a.urgency] ?? 0);
        if (uDiff !== 0) return uDiff;
        if (isHighGradeAvbCode(a.code) && isGenericBradyCode(b.code)) return -1;
        if (isHighGradeAvbCode(b.code) && isGenericBradyCode(a.code)) return 1;
        if (isSecondaryBlindNstemi) {
          const yieldsTo = (c: string) =>
            NON_ISCHEMIC_RHYTHM_OR_CONDUCTION_PRIMARIES.has(c) ||
            ((c === "LVH" || c === "LVH_STRAIN") && hasStrongLvhConfounder) ||
            c === "LONG_QT" || c === "LONG_QT_CRITICAL" || c === "DIGITALIS_EFFECT";
          if (a.code === "NSTEMI_ISCHEMIA" && yieldsTo(b.code)) return 1;
          if (b.code === "NSTEMI_ISCHEMIA" && yieldsTo(a.code)) return -1;
        }
        const aIsStruct = SECONDARY_STRUCTURAL_OR_VOLTAGE_CODES.has(a.code);
        const bIsStruct = SECONDARY_STRUCTURAL_OR_VOLTAGE_CODES.has(b.code);
        const aIsPrimRhy = NON_ISCHEMIC_RHYTHM_OR_CONDUCTION_PRIMARIES.has(a.code) && (a.fusionConfidence ?? 0.5) >= 0.45;
        const bIsPrimRhy = NON_ISCHEMIC_RHYTHM_OR_CONDUCTION_PRIMARIES.has(b.code) && (b.fusionConfidence ?? 0.5) >= 0.45;
        if (aIsStruct && bIsPrimRhy) return 1;
        if (bIsStruct && aIsPrimRhy) return -1;
        return (b.rankScore ?? 0) - (a.rankScore ?? 0);
      });
      scopedStandaloneWarnings = collectStandaloneCardWarnings(
        f,
        rankedActive.filter((x) => x.code !== "INSUFFICIENT_DATA").map((x) => x.code)
      );
    }
    // v6.1: Always apply Evidence-Based Cardiology Vitals x Clinical Course x Hemodynamics Rules
    // (runs even when cardsAutoDisabled is true so AFib >48h, STEMI + Low/High BP, Hypoxemic PE, and Unstable ACLS always fire)
    {
      const vitalsPass = applyCardiologyCourseAndVitalsRules(rankedActive, f, scopedStandaloneWarnings);
      rankedActive = vitalsPass.findings;
      scopedStandaloneWarnings = vitalsPass.warnings;
      // Re-sort after urgency upgrades while strictly preserving ACLS Tier-0 Arrest precedence
      rankedActive = [...rankedActive].sort((a, b) => {
        if (isConfirmedCardiacArrestTier0(a) && !isConfirmedCardiacArrestTier0(b)) return -1;
        if (isConfirmedCardiacArrestTier0(b) && !isConfirmedCardiacArrestTier0(a)) return 1;
        if (isStemiRankCode(a.code) && b.code === "WELLENS_SYNDROME") return -1;
        if (isStemiRankCode(b.code) && a.code === "WELLENS_SYNDROME") return 1;
        if (isStemiRankCode(a.code) && b.code === "NSTEMI_ISCHEMIA") return -1;
        if (isStemiRankCode(b.code) && a.code === "NSTEMI_ISCHEMIA") return 1;
        if (pacedOutranks(a.code, b.code, hasAcsClinicalCardPre)) return -1;
        if (pacedOutranks(b.code, a.code, hasAcsClinicalCardPre)) return 1;
        const uDiff = (urgRank[b.urgency] ?? 0) - (urgRank[a.urgency] ?? 0);
        if (uDiff !== 0) return uDiff;
        if (isHighGradeAvbCode(a.code) && isGenericBradyCode(b.code)) return -1;
        if (isHighGradeAvbCode(b.code) && isGenericBradyCode(a.code)) return 1;
        if (isSecondaryBlindNstemi) {
          const yieldsTo = (c: string) =>
            NON_ISCHEMIC_RHYTHM_OR_CONDUCTION_PRIMARIES.has(c) ||
            ((c === "LVH" || c === "LVH_STRAIN") && hasStrongLvhConfounder) ||
            c === "LONG_QT" || c === "LONG_QT_CRITICAL" || c === "DIGITALIS_EFFECT";
          if (a.code === "NSTEMI_ISCHEMIA" && yieldsTo(b.code)) return 1;
          if (b.code === "NSTEMI_ISCHEMIA" && yieldsTo(a.code)) return -1;
        }
        const aIsStruct = SECONDARY_STRUCTURAL_OR_VOLTAGE_CODES.has(a.code);
        const bIsStruct = SECONDARY_STRUCTURAL_OR_VOLTAGE_CODES.has(b.code);
        const aIsPrimRhy = NON_ISCHEMIC_RHYTHM_OR_CONDUCTION_PRIMARIES.has(a.code) && (a.fusionConfidence ?? 0.5) >= 0.45;
        const bIsPrimRhy = NON_ISCHEMIC_RHYTHM_OR_CONDUCTION_PRIMARIES.has(b.code) && (b.fusionConfidence ?? 0.5) >= 0.45;
        if (aIsStruct && bIsPrimRhy) return 1;
        if (bIsStruct && aIsPrimRhy) return -1;
        return (b.rankScore ?? 0) - (a.rankScore ?? 0);
      });
    }
    if (f.qtc_ai_unreliable && rulesResult.measurements.qtc_primary_ms != null) {
      const qVal = rulesResult.measurements.qtc_primary_ms;
      const why = f.qtc_ai_suppressed_reason || "wide QRS or HR mismatch";
      scopedStandaloneWarnings.push({
        code: "AI_QTC_ALERT_SUPPRESSED",
        text_en: `QTc ${qVal} ms estimated from ai_intervals — Long-QT alert suppressed (${why}); verify QT manually.`,
        text_ar: `قيمة QTc = ${qVal} ms مقدّرة من الموديل — تم كتم إنذار تطاول QT (${why})؛ تحقق من QT يدوياً.`,
      });
    }
  }
  // Batch A #1: Unmeasurable ST / missing core signal MUST NOT clear as NORMAL_SINUS_RHYTHM
  const hasHighConfNormal = !f.low_confidence && rankedActive.some((x) => x.code === "NORMAL_SINUS_RHYTHM" && (x.fusionConfidence ?? 0) >= 0.80);
  if (f.st_measurable === false && !hasHighConfNormal && rankedActive.length > 0 && rankedActive.every((x) => x.code === "NORMAL_SINUS_RHYTHM" || x.code === "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS")) {
    rankedActive = [{
      ...rankedActive[0]!,
      code: "INSUFFICIENT_DATA",
      urgency: "ABNORMAL",
      priority: URGENCY_PRIORITY.ABNORMAL,
      urgency_label_en: URGENCY_LABELS.ABNORMAL.en,
      urgency_label_ar: URGENCY_LABELS.ABNORMAL.ar,
      name_en: "Insufficient ECG Data (ST/Intervals Not Measurable — Verify Manually)",
      name_ar: "Insufficient ECG Data, ST Segment and Intervals Not Measurable",
      explanation_en: "Per-lead ST segments could not be reliably measured from this image; cannot clear as Normal Sinus Rhythm without manual verification.",
      explanation_ar: "تعذّر قياس شريحة ST بدقة من هذه الصورة؛ لا يمكن اعتماد التخطيط كطبيعي بدون مراجعة يدوية.",
    }];
    if (!scopedStandaloneWarnings.some((w) => w.code === "ECG_ST_NOT_MEASURABLE_CANNOT_CLEAR_NORMAL")) {
      scopedStandaloneWarnings.push({
        code: "ECG_ST_NOT_MEASURABLE_CANNOT_CLEAR_NORMAL",
        text_en: "ST segments were not measurable from this tracing — normal verdict blocked; verify ECG manually.",
        text_ar: "تعذّر قياس شريحة ST في هذا التخطيط — تم منع الحكم الطبيعي؛ راجع التخطيط يدوياً.",
      });
    }
  }
  // An estimated rate is allowed to be off by 5 bpm. The numbers only have to be good enough to make the right
  // call, not perfect. What an estimate may not do is carry a diagnosis across a threshold, and two thresholds
  // sit close enough to matter: the 100/60 rate limits, and the QTc limit at 450 ms, where 5 bpm of rate moves a
  // Bazett QTc by about 29 ms.
  const hrEstSource = f.measurement_provenance?.hr_bpm?.source ?? null;
  const hrEstimated = hrEstSource !== "device_ocr";
  const hrNow = rulesResult.measurements.hr_bpm;
  const nearTachy = hrEstimated && hrNow != null && hrNow >= 95 && hrNow <= 105;
  const nearBrady = hrEstimated && hrNow != null && hrNow >= 55 && hrNow <= 65;
  if (nearTachy || nearBrady) {
    const limit = nearTachy ? 100 : 60;
    const call = nearTachy ? "tachycardia" : "bradycardia";
    // Every rate-based call, whatever its exact code (SINUS_TACHYCARDIA, TACHYCARDIA_UNSPECIFIED, BRADYCARDIA,
    // ...): the call a 5 bpm error can flip is the one that names the rate itself, not the rhythm.
    const isRateThresholdCall = (code: string) => /TACHYCARDIA|BRADYCARDIA/.test(code);
    const movedRate = rankedActive.filter((x) => isRateThresholdCall(x.code));
    if (movedRate.length > 0) {
      rankedActive = rankedActive.filter((x) => !isRateThresholdCall(x.code));
      demotedMerged.push(
        ...movedRate.map((x) => ({
          ...x,
          isDemoted: true,
          tier: 3 as const,
          demotionReason: `the rate is estimated at ${Math.round(hrNow!)} bpm, within 5 bpm of the ${limit} threshold, so the ${call} call is withheld until the printed rate is read`,
        }))
      );
    }
    if (!scopedStandaloneWarnings.some((w) => w.code.startsWith("HR_NEAR_"))) {
      scopedStandaloneWarnings.push({
        code: nearTachy ? "HR_NEAR_TACHY_THRESHOLD_ESTIMATED" : "HR_NEAR_BRADY_THRESHOLD_ESTIMATED",
        text_en: `The rate is estimated at ${Math.round(hrNow!)} bpm, within 5 bpm of the ${limit} threshold, so this record is neither called ${call} nor cleared of it. Read the rate printed on the record.`,
        text_ar: `النبض مقدّر ${Math.round(hrNow!)} نبضة، على بُعد 5 نبضات من حد ${limit}، فالسجل ده مش بيتقال عليه ${nearTachy ? "تسارع" : "بطء"} ومش بيتم تطمينه. اقرأ النبض المطبوع على الورق.`,
      });
    }
  }
  // A QTc built on an estimated rate and landing within 15 ms of the 450 ms limit is shown, with a note. The
  // allowed error on the rate moves it across the limit in both directions, so the reader has to know the
  // number sits on the line: withdrawing it would be worse than the problem, hiding a real long QT as well as
  // a false one.
  const qtcComputed = rulesResult.measurements.qtc_primary_ms ?? null;
  if (hrEstimated && qtcComputed != null && qtcComputed >= 435 && qtcComputed <= 465) {
    rulesResult.measurements.qtc_near_threshold = true;
    rulesResult.measurements.qtc_near_threshold_note_en =
      "QTc near the threshold - the rate is estimated, so this could read either side of 450.";
    rulesResult.measurements.qtc_near_threshold_note_ar =
      "QTc على الحد — النبض مقدّر، فالرقم ممكن يقع على أي ناحية من 450.";
  }
  if (rankedActive.length === 0 && (nearBrady || nearTachy) && demotedMerged.some((d) => /TACHYCARDIA|BRADYCARDIA/.test(d.code))) {
    rankedActive = [{
      code: "NORMAL_SINUS_RHYTHM",
      urgency: "NORMAL",
      priority: URGENCY_PRIORITY.NORMAL,
      urgency_label_en: URGENCY_LABELS.NORMAL.en,
      urgency_label_ar: URGENCY_LABELS.NORMAL.ar,
      name_en: "Normal Sinus Rhythm (Borderline Rate — Verify Printed HR)",
      name_ar: "نظم جيبي طبيعي (النبض على الحد — تحقق من النبض المطبوع)",
      evidence: ["No corroborated acute abnormality; borderline rate call withheld pending printed HR"],
      explanation_en: "No acute ischemic or conduction abnormality; estimated rate is near the bradycardia/tachycardia cutoff — verify the printed heart rate.",
      explanation_ar: "لا يوجد دليل مؤكد على نقص تروية أو اضطراب توصيل؛ النبض المقدّر قريب من حد البطء/التسارع — تحقّق من النبض المطبوع.",
      immediate_action_en: "Verify printed HR on the tracing and correlate clinically.",
      immediate_action_ar: "تحقّق من النبض المطبوع على الورقة واربطه بالحالة السريرية.",
      confidence: "moderate",
      source: "rules",
      sourceLabel: "Clinical Rules",
      canonicalParent: "NORMAL",
      fusionConfidence: 0.75,
      rankScore: 0.75,
      tier: 2,
      nStrongSources: 1,
      isDemoted: false,
      concordanceLevel: "moderate",
      concordanceLabelEn: "Moderate",
      concordanceLabelAr: "متوسط",
      isConfirmed: true,
      certaintyTier: "confirmed",
      sourceBreakdown: [],
    } as unknown as FusedECGFinding];
  }
  if (rankedActive.length === 0 && demotedMerged.length > 0) {
    rankedActive = [{
      code: "NORMAL_SINUS_RHYTHM",
      urgency: "NORMAL",
      priority: URGENCY_PRIORITY.NORMAL,
      urgency_label_en: URGENCY_LABELS.NORMAL.en,
      urgency_label_ar: URGENCY_LABELS.NORMAL.ar,
      name_en: "Normal Sinus Rhythm (Borderline Finding Withheld — Verify Manually)",
      name_ar: "نظم جيبي طبيعي (تم حجب إشارة حدّية — تحقق يدوياً)",
      evidence: ["No confirmed acute abnormality; borderline signal withheld for manual verification"],
      explanation_en: "No confirmed acute abnormality on this tracing; a borderline rate or interval signal was withheld pending manual verification.",
      explanation_ar: "لا يوجد تشخيص حاد مؤكد؛ تم حجب إشارة حدّية لحين التحقق اليدوي من القياسات المطبوعة.",
      immediate_action_en: "Verify printed rate/intervals and correlate clinically.",
      immediate_action_ar: "تحقّق من القياسات المطبوعة واربطها بالحالة السريرية.",
      confidence: "moderate",
      source: "rules",
      sourceLabel: "Clinical Rules",
      canonicalParent: "NORMAL",
      fusionConfidence: 0.72,
      rankScore: 0.72,
      tier: 2,
      nStrongSources: 1,
      isDemoted: false,
      concordanceLevel: "moderate",
      concordanceLabelEn: "Moderate",
      concordanceLabelAr: "متوسط",
      isConfirmed: true,
      certaintyTier: "confirmed",
      sourceBreakdown: [],
    } as unknown as FusedECGFinding];
  }
  // v5.10.5 Clinical Precedence & Secondary Repolarization Ordering (AHA/ACC/ESC textbook law):
  // 1) In asymptomatic LBBB / Pacemaker / LVH-Strain / AFib / RBBB / Sinus Bradycardia, secondary
  //    ST-T repolarization changes (NSTEMI_ISCHEMIA) must NOT hijack #1 above the primary rhythm/structural diagnosis.
  // 2) Non-critical LONG_QT (without syncope/QT-drug card) must NOT cover up primary diagnoses — stays #1 only when isolated.
  const hasAcsClinicalCard = Boolean(f.chest_pain_or_shock || f.pain_free_window || f.hemodynamic_unstable);
  const hasLongQtRiskCard = Boolean(f.syncope_or_family_scd || f.fever_or_cocaine_or_sodium_blocker || f.hypo_k_or_diuretics);
  if (rankedActive.length > 1) {
    const hasSecondaryRepolAnchor = rankedActive.some((x) =>
      ["LBBB", "PACEMAKER_RHYTHM", "PACED_RHYTHM", "LVH", "LVH_STRAIN", "LONG_QT", "LONG_QT_CRITICAL", "DIGITALIS_EFFECT"].includes(x.code)
    );
    const hasPrimaryRhythmAnchor = rankedActive.some((x) =>
      [
        "ATRIAL_FIBRILLATION",
        "ATRIAL_FIBRILLATION_RVR",
        "ATRIAL_FLUTTER",
        "RBBB",
        "SINUS_BRADYCARDIA",
        ...(f.palpitations
          ? [
              "WPW_PATTERN",
              "SVT_NARROW",
              "SVT_TACHYCARDIA",
              "VENTRICULAR_ECTOPY",
              "PVC_VENTRICULAR_ECTOPY",
              "PVC_BIGEMINY",
              "BIGEMINY",
              "ATRIAL_ECTOPY",
              "PAC_ATRIAL_ECTOPY",
              "SINUS_TACHYCARDIA",
            ]
          : []),
      ].includes(x.code)
    );
    if (!hasAcsClinicalCard && (hasSecondaryRepolAnchor || hasPrimaryRhythmAnchor)) {
      rankedActive = rankedActive.map((x) => {
        if (x.code !== "NSTEMI_ISCHEMIA") return x;
        const isLbbbOrPaced = rankedActive.some((a) => ["LBBB", "PACEMAKER_RHYTHM", "PACED_RHYTHM"].includes(a.code));
        const isLvh = rankedActive.some((a) => ["LVH", "LVH_STRAIN"].includes(a.code));
        const isLongQtOrDig = rankedActive.some((a) => ["LONG_QT", "LONG_QT_CRITICAL", "DIGITALIS_EFFECT"].includes(a.code));
        const hasManualStDep = f.st_provenance === "manual" || f.st_provenance === "printed_header";
        const shouldDemoteSecondarySt =
          isLbbbOrPaced ||
          (isLvh && !hasManualStDep) ||
          (isLongQtOrDig && !hasManualStDep) ||
          (hasPrimaryRhythmAnchor && x.fusionConfidence < 0.72);
        if (!shouldDemoteSecondarySt) return x;
        return {
          ...x,
          urgency: "ABNORMAL" as UrgencyLevel,
          priority: URGENCY_PRIORITY.ABNORMAL,
          urgency_label_en: URGENCY_LABELS.ABNORMAL.en,
          urgency_label_ar: URGENCY_LABELS.ABNORMAL.ar,
          rankScore: Math.min(x.rankScore, 0.42),
        };
      });
    }
    if (!hasLongQtRiskCard) {
      // Do NOT let blind NSTEMI_ISCHEMIA (or minor structural/voltage findings) demote LONG_QT
      const nonDemotingForQt = new Set([
        "LONG_QT", "LONG_QT_CRITICAL", "NORMAL_SINUS_RHYTHM",
        "LVH", "LVH_VOLTAGE", "LOW_QRS_VOLTAGE", "RIGHT_ATRIAL_ENLARGEMENT", "FIRST_DEGREE_AV_BLOCK",
        ...(!hasAcsClinicalCard ? ["NSTEMI_ISCHEMIA"] : []),
      ]);
      const hasNonQtPrimary = rankedActive.some((x) => !nonDemotingForQt.has(x.code));
      if (hasNonQtPrimary) {
        rankedActive = rankedActive.map((x) =>
          x.code === "LONG_QT"
            ? {
                ...x,
                urgency: "ABNORMAL" as UrgencyLevel,
                priority: URGENCY_PRIORITY.ABNORMAL,
                urgency_label_en: URGENCY_LABELS.ABNORMAL.en,
                urgency_label_ar: URGENCY_LABELS.ABNORMAL.ar,
                rankScore: Math.min(x.rankScore, 0.38),
              }
            : x
        );
      }
    }
    // Re-sort rankedActive cleanly after precedence adjustment
    rankedActive.sort((a, b) => {
      if (isConfirmedCardiacArrestTier0(a) && !isConfirmedCardiacArrestTier0(b)) return -1;
      if (isConfirmedCardiacArrestTier0(b) && !isConfirmedCardiacArrestTier0(a)) return 1;
      if (isStemiRankCode(a.code) && b.code === "WELLENS_SYNDROME") return -1;
      if (isStemiRankCode(b.code) && a.code === "WELLENS_SYNDROME") return 1;
      if (isStemiRankCode(a.code) && b.code === "NSTEMI_ISCHEMIA") return -1;
      if (isStemiRankCode(b.code) && a.code === "NSTEMI_ISCHEMIA") return 1;
      if (pacedOutranks(a.code, b.code, hasAcsClinicalCard)) return -1;
      if (pacedOutranks(b.code, a.code, hasAcsClinicalCard)) return 1;
      const pa = URGENCY_PRIORITY[a.urgency] ?? 9;
      const pb = URGENCY_PRIORITY[b.urgency] ?? 9;
      if (pa !== pb) return pa - pb;
      if (isHighGradeAvbCode(a.code) && isGenericBradyCode(b.code)) return -1;
      if (isHighGradeAvbCode(b.code) && isGenericBradyCode(a.code)) return 1;
      if (isSecondaryBlindNstemi) {
        const yieldsTo = (c: string) =>
          NON_ISCHEMIC_RHYTHM_OR_CONDUCTION_PRIMARIES.has(c) ||
          ((c === "LVH" || c === "LVH_STRAIN") && hasStrongLvhConfounder) ||
          c === "LONG_QT" || c === "LONG_QT_CRITICAL" || c === "DIGITALIS_EFFECT";
        if (a.code === "NSTEMI_ISCHEMIA" && yieldsTo(b.code)) return 1;
        if (b.code === "NSTEMI_ISCHEMIA" && yieldsTo(a.code)) return -1;
      }
      const aIsStruct = SECONDARY_STRUCTURAL_OR_VOLTAGE_CODES.has(a.code);
      const bIsStruct = SECONDARY_STRUCTURAL_OR_VOLTAGE_CODES.has(b.code);
      const aIsPrimRhy = NON_ISCHEMIC_RHYTHM_OR_CONDUCTION_PRIMARIES.has(a.code) && (a.fusionConfidence ?? 0.5) >= 0.45;
      const bIsPrimRhy = NON_ISCHEMIC_RHYTHM_OR_CONDUCTION_PRIMARIES.has(b.code) && (b.fusionConfidence ?? 0.5) >= 0.45;
      if (aIsStruct && bIsPrimRhy) return 1;
      if (bIsStruct && aIsPrimRhy) return -1;
      return (b.rankScore ?? 0) - (a.rankScore ?? 0);
    });
  }
  // Batch 3 (#8): Refine Complete RBBB/LBBB -> Incomplete RBBB (IRBBB) / Incomplete LBBB (ILBBB)
  // when measured QRS duration is reliably < 120 ms (standard AHA/ACC cutoff: complete BBB requires QRS >= 120 ms).
  const measuredQrsForBbb = typeof f.qrs_ms === "number" && Number.isFinite(f.qrs_ms) && f.qrs_ms >= 60 && f.qrs_ms <= 260 ? f.qrs_ms : null;
  if (measuredQrsForBbb != null && measuredQrsForBbb < 118) {
    rankedActive = rankedActive.map((x) => {
      if (x.code === "RBBB" && measuredQrsForBbb >= 90) {
        return {
          ...x,
          code: "IRBBB",
          canonicalParent: "IRBBB",
          name_en: "Incomplete Right Bundle Branch Block (IRBBB)",
          name_ar: "إحصار الغصن الأيمن غير الكامل (IRBBB)",
          evidence: [...(x.evidence ?? []), `QRS = ${Math.round(measuredQrsForBbb)} ms (< 120 ms → Incomplete RBBB)`],
        };
      }
      if (x.code === "LBBB" && measuredQrsForBbb >= 98) {
        return {
          ...x,
          code: "ILBBB",
          canonicalParent: "ILBBB",
          name_en: "Incomplete Left Bundle Branch Block (ILBBB)",
          name_ar: "إحصار الغصن الأيسر غير الكامل (ILBBB)",
          evidence: [...(x.evidence ?? []), `QRS = ${Math.round(measuredQrsForBbb)} ms (< 120 ms → Incomplete LBBB)`],
        };
      }
      return x;
    });
  }
  // v6.2 Emergency Rapid-ER Mode (card-free, razor-sharp focus on time-critical ER killers)
  if (emergencyMode) {
    const EMERGENCY_CRITICAL_CODES = new Set([
      "VFIB_PMVT", "VENTRICULAR_FIBRILLATION", "POLYMORPHIC_VT_TORSADES", "TORSADES_DE_POINTES",
      "ASYSTOLE", "ASYSTOLE_OR_SINUS_ARREST", "VENTRICULAR_TACHYCARDIA", "VT_MONOMORPHIC",
      "STEMI", "LMCA_OCCLUSION", "ASLANGER_PATTERN", "SOUTH_AFRICAN_FLAG", "ANTERIOR_SEPTAL_MI", "INFERIOR_POSTERIOR_MI", "LATERAL_MI", "POSTERIOR_MI", "POSTERIOR_STEMI",
      "DE_WINTER_T_WAVES", "WELLENS_SYNDROME", "SGARBOSSA_POSITIVE", "HYPERACUTE_T_WAVES", "NSTEMI_ISCHEMIA",
      "COMPLETE_HEART_BLOCK", "THIRD_DEGREE_COMPLETE_AV_BLOCK", "HIGH_GRADE_AV_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK",
      "MOBITZ_II_AV_BLOCK", "MOBITZ_TYPE_2_AV_BLOCK", "SECOND_DEGREE_AV_BLOCK_MOBITZ_II", "TRIFASCICULAR_BLOCK_PATTERN", "MARKED_BRADYCARDIA",
      "PRE_EXCITED_AFIB", "WPW_PATTERN", "WPW_PREEXCITATION", "SVT", "SVT_TACHYCARDIA", "AVNRT", "AFIB_RVR", "ATRIAL_FLUTTER",
      "BRUGADA_TYPE_1", "LONG_QT_CRITICAL",
      "HYPERKALEMIA", "HYPERKALEMIA_SEVERE", "PULMONARY_EMBOLISM", "ACUTE_PERICARDITIS", "ELECTRICAL_ALTERNANS",
      "PACEMAKER_MALFUNCTION", "PACEMAKER_DEMAND_INHIBITION",
    ]);
    const isErKiller = (x: FusedECGFinding) =>
      EMERGENCY_CRITICAL_CODES.has(x.code) || x.urgency === "CRITICAL" || isConfirmedCardiacArrestTier0(x);
    const erKillers = rankedActive.filter(isErKiller);
    const nonErFindings = rankedActive.filter((x) => !isErKiller(x));
    if (erKillers.length > 0) {
      // Focus 100% on ER killers at top; move incidental non-emergency findings to demotedMerged
      rankedActive = [...erKillers].sort((a, b) => {
        if (isConfirmedCardiacArrestTier0(a) && !isConfirmedCardiacArrestTier0(b)) return -1;
        if (isConfirmedCardiacArrestTier0(b) && !isConfirmedCardiacArrestTier0(a)) return 1;
        if (isStemiRankCode(a.code) && b.code === "WELLENS_SYNDROME") return -1;
        if (isStemiRankCode(b.code) && a.code === "WELLENS_SYNDROME") return 1;
        if (isStemiRankCode(a.code) && b.code === "NSTEMI_ISCHEMIA") return -1;
        if (isStemiRankCode(b.code) && a.code === "NSTEMI_ISCHEMIA") return 1;
        const uDiff = (urgRank[b.urgency] ?? 0) - (urgRank[a.urgency] ?? 0);
        if (uDiff !== 0) return uDiff;
        if (isHighGradeAvbCode(a.code) && !isHighGradeAvbCode(b.code)) return -1;
        if (isHighGradeAvbCode(b.code) && !isHighGradeAvbCode(a.code)) return 1;
        return (b.rankScore ?? 0) - (a.rankScore ?? 0);
      });
      demotedMerged.push(...nonErFindings.map((x) => ({ ...x, isDemoted: true, tier: 3 as const })));
    } else {
      const qrsMsGuard = Number(f.qrs_ms ?? rulesResult?.measurements?.qrs_ms ?? 0);
      const wideQrsOrConductionRisk =
        (Number.isFinite(qrsMsGuard) && qrsMsGuard >= 140) ||
        nonErFindings.some((x) =>
          ["LBBB", "IVCD", "RBBB", "ATRIAL_FIBRILLATION", "HIGH_GRADE_AV_BLOCK", "HIGH_GRADE_OR_2_TO_1_AV_BLOCK", "COMPLETE_HEART_BLOCK"].includes(String(x.code)) &&
          Number.isFinite(qrsMsGuard) && qrsMsGuard >= 135
        );
      scopedStandaloneWarnings = [
        ...scopedStandaloneWarnings,
        wideQrsOrConductionRisk
          ? {
              code: "WIDE_QRS_HYPERK_GUARD",
              text_en: `Emergency Rapid-ER Caution (Wide QRS ${Math.round(qrsMsGuard)} ms): Wide-complex conduction delay can mask severe Hyperkalemia, sodium-channel toxicity, or acute OMI — never rule out Hyperkalemia on ECG alone; check STAT VBG/K+ and correlate clinically.`,
              text_ar: `تنبيه طوارئ (QRS عريض ${Math.round(qrsMsGuard)} ms): اتساع مركب QRS قد يخفي فرط بوتاسيوم شديد أو تسمم قنوات الصوديوم أو OMI حاد — لا تستبعد فرط البوتاسيوم من التخطيط وحده واطلب تحليل بوتاسيوم/VBG فوري.`,
            }
          : {
              code: "EMERGENCY_SCREEN_CLEAR",
              text_en: "Emergency Rapid-ER Screen: No immediate life-threatening ECG emergency (VF/VT, STEMI/OMI, High-Grade/Mobitz II AV Block, Hyperkalemia, Brugada) detected on this tracing — correlate clinically or switch to 12-Lead mode for full clinical cards.",
              text_ar: "فحص الطوارئ السريع (Emergency Mode): لا توجد علامة طوارئ فورية حرجة (VF/VT، STEMI/OMI، إحصار قلب متقدم/Mobitz II، فرط بوتاسيوم، بروجادا) على هذا التخطيط — اربط بالحالة السريرية أو انتقل لوضع 12-Lead للبطاقات الكاملة.",
            },
      ];
    }
  }
  const finalFindings = [...rankedActive, ...demotedMerged];
  const baseFinalUrgency: UrgencyLevel = rankedActive.length > 0 ? maxUrgencyOf(rankedActive) : "NORMAL";
  const hasCriticalDkaHyperK =
    !cardsAutoDisabled &&
    Boolean(f.dka_ckd_or_high_k || f.glucose_status === "high") &&
    rankedActive.some((x) => x.code === "HYPERKALEMIA" || x.code === "HYPERKALEMIA_SEVERE");
  const computedFinalUrgency: UrgencyLevel =
    (!cardsAutoDisabled && (f.hemodynamic_unstable || f.bp_status === "low")) || hasCriticalDkaHyperK
      ? "CRITICAL"
      : baseFinalUrgency;

  // Defect 5: Conditional pitfall checks strictly read the finalized primary findings
  const activePrimaryCodes = new Set(rankedActive.filter((x) => x.code !== "INSUFFICIENT_DATA").map((x) => x.code));
  const conditionalChecks = buildConditionalChecks(f, activePrimaryCodes);

  // FIX 8: Strict word-boundary pitfall attachment ONLY for non-normal active displayed diagnoses (never match 'MI' inside 'HYPERKALEMIA')
  // v6.3: Build Case-Specific Clinical Pitfalls strictly from the FINALIZED rankedActive findings
  // (after composite merging, physiological suppression, vitals rules, and Emergency Mode sorting)
  // so the Pitfalls header and traps ALWAYS match the displayed primary diagnosis.
  const nonNormalPrimary = rankedActive.filter(
    (x) =>
      !x.isDemoted &&
      x.code !== "INSUFFICIENT_DATA" &&
      x.code !== "NORMAL_SINUS_RHYTHM" &&
      x.code !== "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS" &&
      !isAiDerivedNormal(x.code)
  );
  // Root-cause fix (v5.10.3): match Clinical Pitfalls directly against KB_CASES using EXACT confirmed
  // diagnosis_codes (primary first, then up to 2 co-existing), never loose words like "BLOCK" or stale
  // pre-AI matchedCases. Gate athlete/nocturnal traps strictly to athlete/nocturnal/vagal-block cases.
  const aggregatedPitfalls: (CasePitfall & { from_diagnosis: string })[] = [];
  const seenTraps = new Set<string>();
  const topActiveForPitfalls = nonNormalPrimary.slice(0, 3);
  const pitfallCodeSet = new Set<string>(
    topActiveForPitfalls.flatMap((x) => {
      const c = x.code.toUpperCase();
      const out = [c];
      if (c.includes("STEMI")) out.push("STEMI");
      if (c.includes("ATRIAL_FIBRILLATION") || c.includes("AFIB")) out.push("ATRIAL_FIBRILLATION");
      if (c.includes("BRUGADA")) out.push("BRUGADA_TYPE_1");
      if (c.includes("WPW") || c.includes("PREEXCIT")) out.push("WPW_PATTERN");
      if (c.includes("VENTRICULAR_TACHYCARDIA") || c === "VT_MONOMORPHIC") out.push("VENTRICULAR_TACHYCARDIA");
      if (c === "VF_OR_POLYMORPHIC_VT" || c === "ASYSTOLE_OR_SINUS_ARREST") out.push("VF_OR_ASYSTOLE");
      if (c.includes("PACEMAKER") || c.includes("PACED")) out.push("PACEMAKER_RHYTHM");
      return out;
    })
  );
  const allowAthleteTrap = Boolean(
    f.is_competitive_athlete ||
      pitfallCodeSet.has("VAGAL_AV_BLOCK_BENIGN") ||
      pitfallCodeSet.has("ATHLETE_HEART")
  );
  if (topActiveForPitfalls.length > 0 && pitfallCodeSet.size > 0) {
    // v6.1 Clinical Pitfall Precision Fix:
    // 1) Surface exact diagnosis-specific pitfalls from DIAGNOSIS_CLINICAL_PITFALLS FIRST (primary -> secondary)
    //    so secondary rhythms like Sinus Bradycardia never leak unrelated Mobitz II / 2:1 AV Block traps onto Pacemaker cases.
    const hasAvBlockActive = [...pitfallCodeSet].some((c) => /AV_BLOCK|MOBITZ|COMPLETE_HEART_BLOCK/.test(c));
    const hasAfibActive = [...pitfallCodeSet].some((c) => /ATRIAL_FIBRILLATION|AFIB|FLUTTER/.test(c));
    const hasWpwActive = [...pitfallCodeSet].some((c) => /WPW|PREEXCIT|PRE_EXCIT/.test(c));
    const isUnrelatedTrap = (pf: CasePitfall): boolean => {
      const txt = `${pf.trap || ""} ${pf.why_it_misleads || ""}`;
      if (!allowAthleteTrap && /athlete|nocturnal/i.test(txt)) return true;
      if (!hasAvBlockActive && /\b(mobitz|wenckebach|2:1\s*av\s*block|complete\s*heart\s*block|blocked\s*p\s*waves)\b/i.test(txt)) return true;
      if (!hasAfibActive && /\b(atrial\s*fibrillation|afib|flutter)\b/i.test(txt)) return true;
      if (!hasWpwActive && /\b(wpw|pre-?excit|delta\s*wave)\b/i.test(txt)) return true;
      return false;
    };

    for (const item of topActiveForPitfalls) {
      if (aggregatedPitfalls.length >= 3) break;
      const codeKey = item.code.toUpperCase();
      const normalizedKey =
        DIAGNOSIS_CLINICAL_PITFALLS[codeKey]
          ? codeKey
          : codeKey.includes("PACEMAKER") || codeKey.includes("PACED")
            ? "PACEMAKER_RHYTHM"
            : codeKey.includes("STEMI")
              ? "STEMI"
              : codeKey.includes("ATRIAL_FIBRILLATION") || codeKey.includes("AFIB")
                ? "ATRIAL_FIBRILLATION"
                : codeKey.includes("BRUGADA")
                  ? "BRUGADA_TYPE_1"
                  : codeKey.includes("WPW") || codeKey.includes("PREEXCIT")
                    ? "WPW_PATTERN"
                    : codeKey;
      const directPitfalls = DIAGNOSIS_CLINICAL_PITFALLS[normalizedKey] || [];
      for (const pf of directPitfalls) {
        if (aggregatedPitfalls.length >= 3) break;
        if (!pf?.trap || seenTraps.has(pf.trap) || isUnrelatedTrap(pf)) continue;
        seenTraps.add(pf.trap);
        aggregatedPitfalls.push({ ...pf, from_diagnosis: item.name_en || codeKey });
      }
    }

    // 2) Only fall back to KB_CASES when direct diagnosis pitfalls are < 2, and require primary-code match
    if (aggregatedPitfalls.length < 2) {
      const primaryCode = topActiveForPitfalls[0].code.toUpperCase();
      const rankedKb = [...KB_CASES]
        .map((c) => {
          const codes: string[] = Array.isArray(c.diagnosis_codes)
            ? c.diagnosis_codes.map((z: string) => String(z).toUpperCase())
            : [];
          const isAthleteCase = codes.includes("ATHLETE_HEART") || codes.includes("VAGAL_AV_BLOCK_BENIGN");
          if (isAthleteCase && !allowAthleteTrap) return { c, hits: 0, primaryHit: false };
          const hits = codes.filter((z) => pitfallCodeSet.has(z)).length;
          const primaryHit =
            codes.includes(primaryCode) ||
            (primaryCode.includes("STEMI") && codes.includes("STEMI")) ||
            (primaryCode.includes("ATRIAL_FIBRILLATION") && codes.includes("ATRIAL_FIBRILLATION")) ||
            (primaryCode.includes("BRUGADA") && codes.includes("BRUGADA_TYPE_1")) ||
            ((primaryCode.includes("PACEMAKER") || primaryCode.includes("PACED")) && codes.includes("PACEMAKER_RHYTHM"));
          return { c, hits, primaryHit };
        })
        .filter((x) => x.primaryHit && x.hits > 0)
        .sort((a, b) => b.hits - a.hits);

      for (const { c } of rankedKb) {
        if (aggregatedPitfalls.length >= 3) break;
        const casePitfalls: CasePitfall[] = Array.isArray(c.pitfalls) ? c.pitfalls : [];
        for (const pf of casePitfalls) {
          if (aggregatedPitfalls.length >= 3) break;
          if (!pf?.trap || seenTraps.has(pf.trap) || isUnrelatedTrap(pf)) continue;
          seenTraps.add(pf.trap);
          aggregatedPitfalls.push({ ...pf, from_diagnosis: c.final_diagnosis || "" });
        }
      }
    }

    // Legacy fallback guard (kept if still < 2)
    if (aggregatedPitfalls.length < 2) {
      for (const item of topActiveForPitfalls) {
        if (aggregatedPitfalls.length >= 3) break;
        const codeKey = item.code.toUpperCase();
        const textbookList =
          DIAGNOSIS_CLINICAL_PITFALLS[codeKey] ||
          (codeKey.includes("STEMI") ? DIAGNOSIS_CLINICAL_PITFALLS.STEMI : undefined) ||
          (codeKey.includes("AFIB") || codeKey.includes("ATRIAL_FIBRILLATION") ? DIAGNOSIS_CLINICAL_PITFALLS.ATRIAL_FIBRILLATION : undefined);
        if (!textbookList) continue;
        for (const pf of textbookList) {
          if (aggregatedPitfalls.length >= 3) break;
          if (!pf?.trap || seenTraps.has(pf.trap) || isUnrelatedTrap(pf)) continue;
          seenTraps.add(pf.trap);
          aggregatedPitfalls.push({ ...pf, from_diagnosis: item.name_en || codeKey });
        }
      }
    }
  }


  // ACLS Safety Guard: 12-lead classifiers lack a dedicated VFIB class and can map coarse VF / V-Flutter
  // onto ATRIAL_FLUTTER with a wide QRS estimate (>= 120 ms). Never recommend synchronized cardioversion
  // alone when unstable + wide/undulating QRS — mandate immediate pulse check & unsynchronized defibrillation if pulseless.
  const hasAtrialTachyLabel =
    activePrimaryCodes.has("ATRIAL_FLUTTER") ||
    activePrimaryCodes.has("ATRIAL_FIBRILLATION") ||
    activePrimaryCodes.has("ATRIAL_FIBRILLATION_RVR") ||
    activePrimaryCodes.has("SVT_NARROW") ||
    activePrimaryCodes.has("SVT_TACHYCARDIA");
  const effectiveQrsMs =
    typeof f.qrs_ms === "number" && Number.isFinite(f.qrs_ms)
      ? f.qrs_ms
      : typeof rulesResult.measurements?.qrs_ms === "number"
        ? rulesResult.measurements.qrs_ms
        : null;
  if (
    f.hemodynamic_unstable &&
    hasAtrialTachyLabel &&
    effectiveQrsMs != null &&
    effectiveQrsMs >= 120 &&
    !activePrimaryCodes.has("VF_OR_POLYMORPHIC_VT")
  ) {
    adjustments.unshift({
      code: "WIDE_UNSTABLE_RULE_OUT_VF_VT",
      urgency: "CRITICAL",
      title_en: "ACLS Safety Guard — Rule Out Coarse VF / Polymorphic VT Before Synchronized Cardioversion",
      title_ar: "تنبيه أمان ACLS — استبعد الرجفان البطيني (VF) / VT قبل الصدمة المتزامنة",
      reason_en:
        "Coarse Ventricular Fibrillation or Ventricular Flutter on a 12-lead ECG can mimic rapid Atrial Flutter waves while producing a wide/undulating QRS estimate (>= 120 ms). Attempting synchronized cardioversion on chaotic VF fails to sync and delays defibrillation.",
      reason_ar:
        "الرجفان البطيني الخشن (Coarse VF) أو الرفرفة البطينية على تخطيط 12-lead قد يشبه موجات الـ Atrial Flutter السريعة مع تقدير QRS عريض (>= 120 ms). محاولة الصدمة المتزامنة على VF تفشل وتؤخر إزالة الرجفان.",
      action_en:
        "CHECK PULSE IMMEDIATELY: If pulseless or no discrete regular QRS complexes (chaotic VF / polymorphic VT), perform immediate UNSYNCHRONIZED defibrillation + high-quality CPR. If pulse is present with discrete wide QRS, proceed with immediate synchronized cardioversion (treat as VT until proven otherwise).",
      action_ar:
        "افحص النبض فوراً: لو مفيش نبض أو مفيش مركبات QRS واضحة ومنتظمة (VF / Polymorphic VT)، ابدأ فوراً بصدمة غير متزامنة (Unsynchronized Defibrillation) + إنعاش قلبي رئوي (CPR). ولو فيه نبض مع QRS عريض واضح، قم بصدمة متزامنة فورية وتعامل معها كـ VT حتى يثبت العكس.",
    });
  }

  // Defect 3 (Round 5): Explicit first-class "ST not measurable" state whenever per-lead ST map is empty on a 12-lead
  const hasMeasuredSt = (f.st_elevation_mm && Object.keys(f.st_elevation_mm).length > 0) || f.st_elevation_leads.length > 0;
  const finalStPrompt =
    !hasMeasuredSt
      ? {
          en: "Per-lead ST amplitudes were not automatically measurable from this image — verify ST segments per lead manually.",
          ar: "لم يتم قياس سعة ST لكل ليد آلياً من هذه الصورة — يرجى التحقق من قطعة ST يدوياً في كل ليد.",
        }
      : stEstimatePrompt;

  const sourceConflict = detectPixelRuleVsAiConflict(
    pixelRuleFindings,
    aiPreds.filter((p) => p && typeof p.prob === "number" && p.code).map((p) => ({ code: String(p.code), label: p.label, prob: p.prob }))
  );
  return {
    rulesResult,
    finalUrgency: computedFinalUrgency,
    primaryFindings: finalFindings,
    unverifiedSignals,
    suppressedFindings: postSuppressed,
    stEstimatePrompt: finalStPrompt,
    contextAdjustments: adjustments,
    conditionalChecks,
    matchedCases,
    aggregatedPitfalls: aggregatedPitfalls.slice(0, 5),
    lookAlikeWarnings,
    sourceConflict,
    cardMode,
    cardsAutoDisabled,
    standaloneWarnings: scopedStandaloneWarnings,
  };
}
