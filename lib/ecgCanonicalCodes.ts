/**
 * Single Canonical ECG Code Taxonomy (Phase 2 Root-Cause Architecture).
 *
 * Eliminates alias fragmentation across modal_app.py (V3 12-lead, SL single-lead,
 * v4/v5 specialists), ecg_analyze_route.ts, and ecgHybridEngine.ts.
 * Every raw AI prediction code is normalized once at the API boundary so all
 * clinical safety guards, pitfalls, and ACLS rules evaluate a single canonical key.
 */

export const CANONICAL_ECG_CODE_MAP: Record<string, string> = {
  // Ventricular Arrest & Lethal Tachyarrhythmias
  VFIB: "VF_OR_POLYMORPHIC_VT",
  VF: "VF_OR_POLYMORPHIC_VT",
  VENTRICULAR_FIBRILLATION: "VF_OR_POLYMORPHIC_VT",
  TORSADES_OR_VF: "VF_OR_POLYMORPHIC_VT",
  POLYMORPHIC_VT_TORSADES: "VF_OR_POLYMORPHIC_VT",
  TORSADES_DE_POINTES: "VF_OR_POLYMORPHIC_VT",
  VT_VF_TORSADES: "VT_MONOMORPHIC",
  VENTRICULAR_TACHYCARDIA: "VT_MONOMORPHIC",
  VT: "VT_MONOMORPHIC",
  ASYSTOLE: "ASYSTOLE_OR_SINUS_ARREST",
  SINUS_ARREST: "ASYSTOLE_OR_SINUS_ARREST",

  // Supraventricular & Atrial Rhythms
  AFIB: "ATRIAL_FIBRILLATION",
  AFLUTTER: "ATRIAL_FLUTTER",
  SVT_TACHYCARDIA: "SVT_NARROW",
  PSVT: "SVT_NARROW",
  SINUS_BRADYCARDIA: "BRADYCARDIA",

  // Conduction Blocks, Pacing & Pre-Excitation
  HIGH_GRADE_AV_BLOCK: "HIGH_GRADE_OR_2_TO_1_AV_BLOCK",
  THIRD_DEGREE_COMPLETE_AV_BLOCK: "COMPLETE_HEART_BLOCK",
  CHB: "COMPLETE_HEART_BLOCK",
  PACED_RHYTHM: "PACEMAKER_RHYTHM",
  WPW_PREEXCITATION: "WPW_PATTERN",
  WPW_OR_PVC_ECTOPY: "WPW_PATTERN",

  // Ischemia & Hypertrophy
  STEMI_ST_ELEVATION: "STEMI",
  ACUTE_STEMI: "STEMI",
  ISCHEMIA_ST_T_CHANGES: "NSTEMI_ISCHEMIA",
  LVH_RVH: "LVH",
  LONG_QT_SYNDROME: "LONG_QT",
};

/** Normalize any backend/specialist ECG code to its single canonical form. */
export function canonicalizeEcgCode(rawCode: string | null | undefined): string {
  if (!rawCode) return "";
  const key = String(rawCode).trim().toUpperCase();
  return CANONICAL_ECG_CODE_MAP[key] ?? key;
}

/** Normalize an array of backend ai_diagnoses objects in place (preserving original raw_class for audit). */
export function canonicalizeAiDiagnoses<T extends { code?: string | null; raw_class?: string | null }>(
  list: T[] | null | undefined
): T[] {
  if (!Array.isArray(list)) return [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    if (item.code) {
      item.code = canonicalizeEcgCode(item.code);
    } else if (item.raw_class) {
      item.code = canonicalizeEcgCode(item.raw_class);
    }
  }
  return list;
}
