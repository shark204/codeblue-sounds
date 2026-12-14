import type { RhythmId } from "@/features/viewer/rhythms";

export interface EcgSoundMatch {
  rhythmId: RhythmId;
  labelEn: string;
  labelAr: string;
}

/**
 * Exact 1-to-1 clinical mapping between ECG diagnostic engine finding codes
 * and the 11 rhythm/conduction definitions in `features/viewer/rhythms.ts`.
 * Non-rhythm structural/ischemic findings (e.g. STEMI, LVH, Brugada) intentionally
 * return null so the Listen button only appears for genuine rhythm matches.
 */
const EXACT_RHYTHM_MAP: Record<string, EcgSoundMatch> = {
  NORMAL_SINUS_RHYTHM: {
    rhythmId: "normal",
    labelEn: "Normal Sinus Rhythm",
    labelAr: "النظم الجيبي الطبيعي",
  },
  SINUS_TACHYCARDIA: {
    rhythmId: "sinus_tachycardia",
    labelEn: "Sinus Tachycardia",
    labelAr: "تسارع النظم الجيبي",
  },
  SINUS_BRADYCARDIA: {
    rhythmId: "sinus_bradycardia",
    labelEn: "Sinus Bradycardia",
    labelAr: "بطء النظم الجيبي",
  },
  BRADYCARDIA: {
    rhythmId: "sinus_bradycardia",
    labelEn: "Sinus Bradycardia",
    labelAr: "بطء النظم الجيبي",
  },
  MARKED_BRADYCARDIA: {
    rhythmId: "sinus_bradycardia",
    labelEn: "Sinus Bradycardia",
    labelAr: "بطء النظم الجيبي",
  },
  FIRST_DEGREE_AV_BLOCK: {
    rhythmId: "av_block_1",
    labelEn: "First-Degree AV Block",
    labelAr: "إحصار أذيني بطيني درجة أولى",
  },
  MOBITZ_TYPE_1_WENCKEBACH: {
    rhythmId: "mobitz_1",
    labelEn: "Mobitz Type I (Wenckebach)",
    labelAr: "إحصار موبيتز النوع الأول",
  },
  MOBITZ_TYPE_2_AV_BLOCK: {
    rhythmId: "mobitz_2",
    labelEn: "Mobitz Type II AV Block",
    labelAr: "إحصار موبيتز النوع الثاني",
  },
  THIRD_DEGREE_COMPLETE_AV_BLOCK: {
    rhythmId: "av_block_3",
    labelEn: "Complete (3rd-Degree) Heart Block",
    labelAr: "إحصار قلبي كامل (درجة ثالثة)",
  },
    MOBITZ_I_AV_BLOCK: {
    rhythmId: "mobitz_1",
    labelEn: "Mobitz Type I (Wenckebach)",
    labelAr: "إحصار موبيتز النوع الأول",
  },
  MOBITZ_II_AV_BLOCK: {
    rhythmId: "mobitz_2",
    labelEn: "Mobitz Type II AV Block",
    labelAr: "إحصار موبيتز النوع الثاني",
  },
  HIGH_GRADE_AV_BLOCK: {
    rhythmId: "mobitz_2",
    labelEn: "High-Grade / Mobitz II AV Block",
    labelAr: "إحصار أذيني بطيني عالي الدرجة",
  },
  HIGH_GRADE_OR_2_TO_1_AV_BLOCK: {
    rhythmId: "mobitz_2",
    labelEn: "High-Grade / 2:1 AV Block",
    labelAr: "إحصار أذيني بطيني 2:1",
  },
  COMPLETE_HEART_BLOCK: {
    rhythmId: "av_block_3",
    labelEn: "Complete (3rd-Degree) Heart Block",
    labelAr: "إحصار قلبي كامل (درجة ثالثة)",
  },
  ATRIAL_FIBRILLATION: {
    rhythmId: "atrial_fibrillation",
    labelEn: "Atrial Fibrillation",
    labelAr: "الرجفان الأذيني",
  },
  ATRIAL_FIBRILLATION_RVR: {
    rhythmId: "atrial_fibrillation",
    labelEn: "Atrial Fibrillation",
    labelAr: "الرجفان الأذيني",
  },
  SECONDARY_AFIB_RVR: {
    rhythmId: "atrial_fibrillation",
    labelEn: "Atrial Fibrillation",
    labelAr: "الرجفان الأذيني",
  },
  SECONDARY_AFIB_SEPSIS_FEVER: {
    rhythmId: "atrial_fibrillation",
    labelEn: "Atrial Fibrillation",
    labelAr: "الرجفان الأذيني",
  },
  ATRIAL_FLUTTER: {
    rhythmId: "atrial_flutter",
    labelEn: "Atrial Flutter (2:1)",
    labelAr: "الرفرفة الأذينية",
  },
  VENTRICULAR_ECTOPY: {
    rhythmId: "premature_ventricular",
    labelEn: "Premature Ventricular Contractions (PVCs)",
    labelAr: "ضربات بطينية مبكرة (PVCs)",
  },
  PVC_VENTRICULAR_ECTOPY: {
    rhythmId: "premature_ventricular",
    labelEn: "Premature Ventricular Contractions (PVCs)",
    labelAr: "ضربات بطينية مبكرة (PVCs)",
  },
  PVC_BIGEMINY: {
    rhythmId: "premature_ventricular",
    labelEn: "Premature Ventricular Beats",
    labelAr: "ضربات بطينية مبكرة",
  },
  VENTRICULAR_TACHYCARDIA: {
    rhythmId: "ventricular_tachycardia",
    labelEn: "Ventricular Tachycardia",
    labelAr: "تسارع بطيني (VT)",
  },
  VT_MONOMORPHIC: {
    rhythmId: "ventricular_tachycardia",
    labelEn: "Ventricular Tachycardia",
    labelAr: "تسارع بطيني (VT)",
  },
};

export function getHeartRhythmForEcgCode(code: string | null | undefined): EcgSoundMatch | null {
  if (!code) return null;
  const key = String(code).trim().toUpperCase();
  return EXACT_RHYTHM_MAP[key] ?? null;
}
