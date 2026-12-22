"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Activity, ChevronLeft, ChevronRight, HelpCircle, Layers, Maximize2, Sparkles, X } from "lucide-react";

export interface KeyLeadAnnotation {
  x: number; // 0..300 SVG coordinate
  y: number; // 0..84 SVG coordinate (pill center Y)
  targetX: number;
  targetY: number;
  label: string;
  tone?: "rose" | "amber" | "sky" | "slate";
  /** Optional horizontal caliper bracket spanning two (or three) R-peaks to visually show interval length/irregularity */
  span?: { x1: number; x2: number; x3?: number; y: number };
}

function annToneStyle(tone?: KeyLeadAnnotation["tone"]) {
  // Always high-contrast dark ink on crisp white pill (ECG paper is always light peach)
  switch (tone) {
    case "amber":
      return {
        bg: "#ffffff",
        stroke: "#9f1239",
        text: "#881337",
        line: "#9f1239",
        dot: "#be123c",
      };
    case "sky":
      return {
        bg: "#ffffff",
        stroke: "#0369a1",
        text: "#0f172a",
        line: "#0284c7",
        dot: "#0284c7",
      };
    case "slate":
      return {
        bg: "#ffffff",
        stroke: "#475569",
        text: "#0f172a",
        line: "#475569",
        dot: "#334155",
      };
    case "rose":
    default:
      return {
        bg: "#ffffff",
        stroke: "#9f1239",
        text: "#881337",
        line: "#9f1239",
        dot: "#be123c",
      };
  }
}

export interface KeyLeadPanelSpec {
  lead: string;
  findingEn: string;
  findingAr: string;
  metricBadge: string;
  /** Optional metric key to inject live patient value if available */
  metricKey?: "hr" | "pr" | "qrs" | "qtc" | "axis";
  /** Single-cycle relative path starting at baseline y=54, width=100 (repeated 3x to fill 0..300) */
  cyclePath?: string;
  /** Custom full 3-beat absolute path from x=0..300 (for irregular rhythms like AFib, PVCs, Mobitz, CHB) */
  fullPath?: string;
  /** Optional pacing spike X positions (0..300) */
  spikeXs?: number[];
  annotations: KeyLeadAnnotation[];
}

export interface DiagnosisReferenceProfile {
  key: string;
  titleEn: string;
  titleAr: string;
  guidelineTag?: string;
  omiPearlEn?: string;
  omiPearlAr?: string;
  /** Strictly 1, 2, or 3 clinically essential leads — never padded */
  leads: KeyLeadPanelSpec[];
}

export interface KeyLeadsMeasurements {
  hr_bpm?: number | null;
  pr_ms?: number | null;
  qrs_ms?: number | null;
  qtc_ms?: number | null;
  axis_deg?: number | null;
}

// ============================================================================
// Realistic Thin-Line Single-Cycle Waveforms (baseline y=54, exact width=100)
// Every cycle starts at baseline (dy=0) and ends at baseline (dy=0) with exact dx=100
// ============================================================================
const W_NSR =
  "l 8 0 q 5 -6 10 0 l 8 0 l 2 4 l 4 -30 l 4 35 l 3 -9 l 10 0 q 11 -11 22 0 l 29 0";
const W_BRADY =
  "l 10 0 q 5 -6 10 0 l 9 0 l 2 4 l 4 -30 l 4 35 l 3 -9 l 11 0 q 12 -11 22 0 l 25 0";
const W_TACHY =
  "l 3 0 q 4 -5 8 0 l 5 0 l 2 3 l 3 -28 l 3 32 l 2 -7 l 5 0 q 8 -9 15 0 l 4 0 " +
  "l 3 0 q 4 -5 8 0 l 5 0 l 2 3 l 3 -28 l 3 32 l 2 -7 l 5 0 q 8 -9 15 0 l 4 0";
const W_SVT =
  "l 4 0 l 2 3 l 3 -29 l 3 33 l 2 -7 l 5 0 q 7 -8 14 0 l 17 0 " +
  "l 4 0 l 2 3 l 3 -29 l 3 33 l 2 -7 l 5 0 q 7 -8 14 0 l 17 0";
const W_JUNCTIONAL =
  "l 18 0 l 2 4 l 4 -29 l 4 34 l 3 -9 l 11 0 q 11 -10 22 0 l 36 0";
const W_STEMI_STE =
  "l 7 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -31 l 3 13 c 7 -15 21 -15 30 5 c 3 6 5 10 8 10 l 29 0";
const W_RECIP_STD =
  "l 7 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -25 l 4 30 l 3 -1 c 8 9 19 10 28 -7 l 35 0";
const W_NSTEMI_STD =
  "l 7 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -26 l 4 31 l 3 -4 l 14 2 q 10 -6 18 -6 l 31 0";
const W_DEEP_TWI =
  "l 7 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -28 l 4 33 l 3 -8 l 8 0 q 12 18 24 0 l 31 0";
const W_WELLENS_BIPHASIC =
  "l 7 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -28 l 4 33 l 3 -8 l 6 0 q 6 -8 12 0 q 8 15 16 0 l 29 0";
const W_DE_WINTER =
  "l 7 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -24 l 4 29 l 3 -4 l 4 3 c 7 -22 16 -24 24 -7 l 35 0";
const W_PACED_II =
  "l 8 0 q 4 -5 8 0 l 10 0 l 2 6 l 4 -32 l 8 38 l 6 -12 l 7 5 q 12 11 24 -5 l 23 0";
const W_PACED_V1 =
  "l 8 0 q 4 -5 8 0 l 10 0 l 3 2 l 6 26 l 8 -20 l 7 -8 l 6 -6 q 12 -11 24 6 l 20 0";
const W_LBBB_V1 =
  "l 7 0 q 5 -5 10 0 l 7 0 l 3 -3 l 5 29 l 8 -20 l 6 -6 l 6 -5 q 12 -10 24 5 l 24 0";
const W_LBBB_V6 =
  "l 7 0 q 5 -5 10 0 l 7 0 l 4 -27 c 3 -1 4 6 7 6 c 3 0 4 -8 7 -7 l 4 28 c 5 8 13 11 22 4 c 5 -4 8 -4 11 -4 l 21 0";
const W_RBBB_V1 =
  "l 7 0 q 5 -5 10 0 l 7 0 l 3 -13 l 3 21 l 5 -33 l 5 25 c 4 5 8 10 16 10 c 8 0 12 -6 16 -10 l 28 0";
const W_RBBB_V6 =
  "l 7 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -28 l 4 35 l 10 -3 l 4 -7 l 9 0 q 11 -10 22 0 l 21 0";
const W_LVH_V1 =
  "l 7 0 q 5 -5 10 0 l 7 0 l 2 -5 l 5 35 l 5 -30 l 9 0 q 11 -11 22 0 l 33 0";
const W_LVH_V5 =
  "l 7 0 q 5 -5 10 0 l 7 0 l 2 3 l 5 -38 l 5 39 l 3 -1 c 8 9 18 11 26 -3 l 35 0";
const W_RVH_V1 =
  "l 7 0 q 5 -5 10 0 l 7 0 l 4 -33 l 4 36 l 3 -3 c 7 8 16 10 24 0 l 41 0";
const W_WPW =
  "l 7 0 q 5 -5 10 0 l 2 0 c 5 -4 8 -14 11 -27 l 4 32 l 4 -5 l 10 0 q 11 -10 22 0 l 30 0";
const W_LONG_QT =
  "l 5 0 q 4 -5 8 0 l 6 0 l 2 3 l 4 -29 l 4 34 l 3 -8 l 24 0 q 14 -12 26 0 l 18 0";
const W_SHORT_QT =
  "l 8 0 q 5 -5 10 0 l 8 0 l 2 3 l 4 -29 l 4 34 l 3 -8 l 2 0 q 8 -13 16 0 l 43 0";
const W_FIRST_AVB =
  "l 4 0 q 5 -5 10 0 l 24 0 l 2 3 l 4 -29 l 4 34 l 3 -8 l 9 0 q 10 -10 20 0 l 20 0";
const W_HYPERK_T =
  "l 8 0 q 6 -1.5 12 0 l 9 0 l 3 4 l 5 -26 l 6 31 l 4 -9 l 5 0 c 4 -2 6 -28 9 -32 c 3 4 5 30 9 32 l 30 0";
const W_HYPOK_U =
  "l 6 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -28 l 4 33 l 3 -8 l 7 2 q 8 -3 16 -2 q 9 -9 18 0 l 23 0";
const W_BRUGADA1 =
  "l 7 0 q 5 -5 10 0 l 7 0 l 3 -26 l 4 12 c 6 -8 12 -2 18 14 q 7 7 14 0 l 37 0";
const W_BRUGADA2 =
  "l 7 0 q 5 -5 10 0 l 7 0 l 3 -25 l 4 14 c 6 -5 10 1 16 -4 q 8 -4 14 15 l 39 0";
const W_PERICARD_II =
  "l 7 0 q 5 -5 10 0 l 7 3 l 2 2 l 4 -29 l 4 27 l 3 -10 c 8 5 18 3 26 -7 l 6 14 l 31 0";
const W_PERICARD_AVR =
  "l 7 0 q 5 5 10 0 l 7 -3 l 2 -2 l 4 26 l 4 -24 l 3 8 c 8 -4 18 -3 26 5 l 6 -10 l 31 0";
const W_BER =
  "l 7 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -30 l 4 28 l 2 -7 l 2 3 l 3 -6 c 8 2 16 1 24 -7 l 6 16 l 29 0";
const W_OSBORN =
  "l 10 0 q 5 -5 10 0 l 9 0 l 2 3 l 4 -28 l 4 29 l 2 -13 l 4 10 l 3 -1 l 10 0 q 11 -10 22 0 l 20 0";
const W_DIGOXIN =
  "l 7 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -28 l 4 34 l 3 -4 c 9 9 19 8 27 -5 l 36 0";
const W_PE_S1 =
  "l 7 0 q 5 -5 10 0 l 7 0 l 4 -22 l 5 35 l 5 -13 l 10 0 q 10 -9 20 0 l 32 0";
const W_PE_Q3T3 =
  "l 7 0 q 5 -5 10 0 l 7 0 l 4 14 l 5 -32 l 4 18 l 9 0 q 11 14 22 0 l 32 0";
const W_LOW_VOLT =
  "l 8 0 q 4 -2 8 0 l 8 0 l 2 2 l 3 -9 l 3 11 l 2 -4 l 10 0 q 9 -4 18 0 l 38 0";
const W_TCA_AVR =
  "l 6 0 q 4 4 8 0 l 6 0 l 4 20 l 7 -36 l 6 16 l 8 0 q 10 8 20 0 l 35 0";
const W_VT =
  "c 5 -32 13 -32 18 0 c 4 19 10 19 15 0 c 5 -32 13 -32 18 0 c 4 19 10 19 15 0 c 5 -32 13 -32 19 0 c 4 19 10 19 15 0";
const W_FLUTTER_II =
  "c 5 1 8 10 11 10 l 3 -10 c 5 1 8 10 11 10 l 3 -10 c 5 1 8 9 10 9 l 2 3 l 3 -30 l 4 33 l 3 -6 c 5 1 8 10 11 10 l 3 -10 c 5 1 8 10 11 10 l 3 -10 c 5 1 8 10 11 10 l 3 -10 l 10 0";
const W_FLUTTER_V1 =
  "l 6 0 c 2 0 2.2 -7.5 4 -7.5 c 1.8 0 2 7.5 4 7.5 l 6 0 c 2 0 2.2 -7.5 4 -7.5 c 1.8 0 2 7.5 4 7.5 l 5 0 l 3 -18 l 4 22 l 3 -4 l 6 0 c 2 0 2.2 -7.5 4 -7.5 c 1.8 0 2 7.5 4 7.5 l 6 0 c 2 0 2.2 -7.5 4 -7.5 c 1.8 0 2 7.5 4 7.5 l 29 0";
const W_LAFB_II =
  "l 7 0 q 5 -5 10 0 l 7 0 l 3 -10 l 5 30 l 5 -20 l 10 0 q 11 -9 22 0 l 31 0";
const W_LEAD_REV_I =
  "l 7 0 q 5 5 10 0 l 7 0 l 2 -3 l 4 28 l 4 -33 l 3 8 l 10 0 q 11 10 22 0 l 31 0";
const W_LEAD_REV_AVR =
  "l 7 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -28 l 4 33 l 3 -8 l 10 0 q 11 -10 22 0 l 31 0";
const W_SGARBOSSA_CONC =
  "l 7 0 q 5 -5 10 0 l 7 0 l 4 -25 l 6 5 l 6 -6 l 5 14 c 8 -6 16 -4 25 12 l 30 0";
const W_IVCD =
  "l 7 0 q 5 -5 10 0 l 7 0 l 3 4 l 6 -27 l 6 33 l 5 -10 l 8 0 q 11 -9 22 0 l 26 0";

// ============================================================================
// Full 300px Custom Paths for Irregular / Ectopic / Dropped-Beat Rhythms
// ============================================================================
// 1) Isolated PVC with premature wide bizarre QRS + discordant T + full compensatory pause
const FULL_PVC =
  "M 0 54 " +
  // Beat 1: Normal Sinus (x=0..85)
  "l 8 0 q 5 -6 10 0 l 8 0 l 2 4 l 4 -29 l 4 34 l 3 -9 l 10 0 q 10 -10 20 0 l 16 0 " +
  // Beat 2: Premature Wide Bizarre PVC (no P wave, wide discordant QRS-T) (x=85..158)
  "l 4 0 l 6 -33 l 10 46 l 9 -18 c 8 12 18 14 28 -3 l 16 6 " +
  // Compensatory pause (flat baseline x=158..212)
  "L 212 54 " +
  // Beat 3: Post-pause Normal Sinus (x=212..300)
  "l 6 0 q 5 -6 10 0 l 8 0 l 2 4 l 4 -29 l 4 34 l 3 -9 l 10 0 q 10 -10 20 0 L 300 54";

// 2) PVC Bigeminy: Sinus -> PVC -> Sinus -> PVC
const FULL_PVC_BIGEMINY =
  "M 0 54 " +
  "l 5 0 q 4 -5 8 0 l 6 0 l 2 3 l 3 -27 l 3 31 l 2 -7 l 8 0 q 8 -9 16 0 l 6 0 " +
  "l 5 -31 l 9 43 l 8 -17 c 7 10 15 11 23 -2 l 14 7 " +
  "L 152 54 " +
  "l 5 0 q 4 -5 8 0 l 6 0 l 2 3 l 3 -27 l 3 31 l 2 -7 l 8 0 q 8 -9 16 0 l 6 0 " +
  "l 5 -31 l 9 43 l 8 -17 c 7 10 15 11 23 -2 L 300 54";

// 3) PAC: Normal -> Premature abnormal P' + Narrow QRS -> Incomplete pause -> Normal
const FULL_PAC =
  "M 0 54 " +
  "l 8 0 q 5 -6 10 0 l 8 0 l 2 4 l 4 -29 l 4 34 l 3 -9 l 10 0 q 10 -10 20 0 l 10 0 " +
  // Premature PAC with notched/peaked P' wave
  "q 4 -8 8 0 l 7 0 l 2 3 l 4 -28 l 4 33 l 3 -8 l 9 0 q 10 -10 20 0 l 32 0 " +
  // Beat 3: Normal Sinus
  "l 6 0 q 5 -6 10 0 l 8 0 l 2 4 l 4 -29 l 4 34 l 3 -9 l 10 0 q 10 -10 20 0 L 300 54";

// 4) AFib: Irregularly irregular R-R intervals, absent P waves, fibrillatory baseline
const FULL_AFIB =
  "M 0 54 " +
  "q 3 -2 6 0 q 3 2 6 0 q 3 -2 6 0 l 2 3 l 4 -29 l 4 33 l 3 -7 q 4 1 8 0 q 9 -10 18 0 " +
  "q 3 -2 6 0 q 3 2 6 0 q 3 -1 6 0 l 2 3 l 4 -28 l 4 32 l 3 -7 q 4 1 7 0 q 9 -10 18 0 " +
  "q 3 -2 6 0 q 3 2 6 0 q 3 -2 6 0 q 3 2 6 0 q 3 -2 6 0 q 3 2 6 0 q 3 -2 6 0 q 3 2 6 0 " +
  "l 2 3 l 4 -29 l 4 33 l 3 -7 q 4 1 8 0 q 9 -10 18 0 q 3 -2 6 0 q 3 2 6 0 L 300 54";

// 5) Mobitz I (Wenckebach): Progressive PR prolongation -> Dropped QRS
const FULL_MOBITZ1 =
  "M 0 54 " +
  // Beat 1: Normal PR (160ms)
  "l 4 0 q 4 -5 8 0 l 7 0 l 2 3 l 3 -28 l 3 32 l 2 -7 l 7 0 q 9 -9 18 0 l 14 0 " +
  // Beat 2: Longer PR (240ms)
  "q 4 -5 8 0 l 16 0 l 2 3 l 3 -28 l 3 32 l 2 -7 l 7 0 q 9 -9 18 0 l 12 0 " +
  // Beat 3: Very Long PR (320ms)
  "q 4 -5 8 0 l 24 0 l 2 3 l 3 -28 l 3 32 l 2 -7 l 7 0 q 9 -9 18 0 l 12 0 " +
  // Non-conducted P wave (dropped QRS)
  "q 4 -5 8 0 L 300 54";

// 6) Mobitz II: Constant PR -> Sudden Dropped QRS
const FULL_MOBITZ2 =
  "M 0 54 " +
  "l 6 0 q 4 -5 8 0 l 8 0 l 2 3 l 3 -28 l 3 32 l 2 -7 l 8 0 q 9 -9 18 0 l 18 0 " +
  "q 4 -5 8 0 l 8 0 l 2 3 l 3 -28 l 3 32 l 2 -7 l 8 0 q 9 -9 18 0 l 18 0 " +
  // Dropped beat (P wave with no QRS)
  "q 4 -5 8 0 l 44 0 " +
  // Resumed conducted beat with same constant PR
  "q 4 -5 8 0 l 8 0 l 2 3 l 3 -28 l 3 32 l 2 -7 l 8 0 q 9 -9 18 0 L 300 54";

// 7) Complete Heart Block (CHB): Independent regular P waves + slow wide escape QRS
const FULL_CHB =
  "M 0 54 " +
  "l 8 0 q 4 -5 8 0 l 14 0 l 4 -24 l 7 32 l 5 -8 l 8 0 q 10 -9 20 0 l 6 0 " +
  "q 4 -5 8 0 l 56 0 " +
  "q 4 -5 8 0 l 24 0 l 4 -24 l 7 32 l 5 -8 l 8 0 q 10 -9 20 0 l 4 0 " +
  "q 4 -5 8 0 L 300 54";

// 8) Torsades de Pointes: Twisting amplitude around baseline
const FULL_TDP =
  "M 0 54 " +
  "c 4 -10 8 -10 12 0 c 4 12 8 12 12 0 c 5 -22 10 -22 15 0 c 5 24 10 24 15 0 " +
  "c 5 -28 11 -28 16 0 c 5 20 10 20 15 0 c 4 -10 8 -10 12 0 c 4 8 8 8 12 0 " +
  "c 4 -8 8 -8 12 0 c 5 18 10 18 15 0 c 5 -26 11 -26 16 0 c 5 28 11 28 16 0 " +
  "c 5 -22 10 -22 15 0 c 4 14 8 14 12 0 c 4 -10 8 -10 12 0 c 4 10 8 10 12 0 " +
  "c 5 -22 10 -22 15 0 c 5 24 10 24 15 0 c 5 -24 10 -24 15 0 L 300 54";

// 9) VF: Chaotic irregular undulations
const FULL_VF =
  "M 0 54 " +
  "c 5 -18 10 16 15 -4 c 5 -16 9 20 15 2 c 6 -22 11 18 17 -6 c 5 -12 10 18 15 4 " +
  "c 6 -20 10 14 16 -2 c 5 -18 11 22 16 4 c 5 -15 9 12 15 -5 c 6 -22 11 18 17 2 " +
  "c 5 -14 10 16 15 -4 c 6 -20 10 20 16 2 c 5 -18 10 14 15 -3 c 6 -16 11 18 17 0 " +
  "c 5 -20 10 16 15 -2 c 6 -14 10 18 16 0 c 5 -18 10 16 15 -3 c 6 -15 11 14 17 2 " +
  "c 5 -16 10 16 15 -2 L 300 54";

// 10) Electrical Alternans (Tamponade): Tall -> Short -> Tall QRS
const FULL_ALTERNANS =
  "M 0 54 " +
  "l 6 0 q 4 -4 8 0 l 6 0 l 2 3 l 3 -26 l 3 29 l 2 -6 l 8 0 q 8 -7 16 0 l 20 0 " +
  "l 6 0 q 4 -3 8 0 l 6 0 l 2 2 l 3 -12 l 3 14 l 2 -4 l 8 0 q 8 -4 16 0 l 20 0 " +
  "l 6 0 q 4 -4 8 0 l 6 0 l 2 3 l 3 -26 l 3 29 l 2 -6 l 8 0 q 8 -7 16 0 l 20 0 " +
  "l 6 0 q 4 -3 8 0 l 6 0 l 2 2 l 3 -12 l 3 14 l 2 -4 l 8 0 q 8 -4 16 0 L 300 54";

// ============================================================================
// Comprehensive Smart Profile Catalog (1, 2, or 3 Leads MAX — Clinically Scoped)
// ============================================================================
const PROFILES: Record<string, DiagnosisReferenceProfile> = {
  // --- PVCs & Ventricular Ectopy (1 Lead) ---
  PVC_VENTRICULAR_ECTOPY: {
    key: "PVC_VENTRICULAR_ECTOPY",
    titleEn: "Premature Ventricular Contractions (PVCs) — Key Rhythm Strip",
    titleAr: "الضربات البطينية المبكرة (PVCs) — الشريط التشخيصي",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Premature wide bizarre QRS (>120 ms) with no preceding P wave, discordant T wave, and full compensatory pause",
        findingAr: "موجة QRS مبكرة عريضة (>120ms) بدون موجة P قبلها، مع موجة T معكوسة وفترة توقف تعويضية كاملة",
        metricBadge: "Wide Ectopic Beat",
        metricKey: "qrs",
        fullPath: FULL_PVC,
        annotations: [
          { x: 42, y: 14, targetX: 32, targetY: 25, label: "Sinus Beat", tone: "slate" },
          { x: 118, y: 14, targetX: 95, targetY: 21, label: "Wide PVC", tone: "rose" },
          { x: 196, y: 14, targetX: 185, targetY: 54, label: "Compensatory Pause", tone: "amber" },
        ],
      },
    ],
  },

  PVC_BIGEMINY: {
    key: "PVC_BIGEMINY",
    titleEn: "Ventricular Bigeminy — Key Rhythm Strip",
    titleAr: "ثنائية الضربات البطينية (Bigeminy) — الشريط التشخيصي",
    leads: [
      {
        lead: "Lead II",
        findingEn: "1:1 alternating pattern of normal sinus beats followed immediately by premature wide bizarre PVCs",
        findingAr: "تناوب منتظم 1:1 بين ضربة جيبية طبيعية تليها مباشرة ضربة بطينية مبكرة عريضة (PVC)",
        metricBadge: "1:1 Sinus–PVC",
        metricKey: "hr",
        fullPath: FULL_PVC_BIGEMINY,
        annotations: [
          { x: 40, y: 14, targetX: 24, targetY: 27, label: "Sinus", tone: "slate" },
          { x: 96, y: 14, targetX: 64, targetY: 23, label: "PVC #1", tone: "rose" },
          { x: 224, y: 14, targetX: 216, targetY: 23, label: "PVC #2", tone: "rose" },
        ],
      },
    ],
  },

  PAC_ATRIAL_ECTOPY: {
    key: "PAC_ATRIAL_ECTOPY",
    titleEn: "Premature Atrial Contractions (PACs) — Key Rhythm Strip",
    titleAr: "الضربات الأذينية المبكرة (PACs) — الشريط التشخيصي",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Early abnormal P' wave followed by a narrow QRS (<120 ms) and a non-compensatory pause",
        findingAr: "موجة P' مبكرة مختلفة الشكل يليها QRS ضيق (<120ms) مع فترة توقف غير تعويضية",
        metricBadge: "Early P' + Narrow QRS",
        metricKey: "hr",
        fullPath: FULL_PAC,
        annotations: [
          { x: 96, y: 14, targetX: 83, targetY: 46, label: "Early P'", tone: "amber" },
          { x: 168, y: 14, targetX: 158, targetY: 54, label: "Short Pause", tone: "sky" },
        ],
      },
    ],
  },

  // --- Sinus Rhythms (1 Lead) ---
  NORMAL_SINUS_RHYTHM: {
    key: "NORMAL_SINUS_RHYTHM",
    titleEn: "Normal Sinus Rhythm — Key Lead Reference",
    titleAr: "النظم الجيبي الطبيعي — الشريط المرجعي",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Regular upright P wave before every narrow QRS; normal PR (120–200 ms) and HR (60–100 bpm)",
        findingAr: "موجة P موجبة منتظمة قبل كل QRS ضيق؛ مسافة PR طبيعية (120–200ms) ونبض 60–100",
        metricBadge: "HR 60–100 bpm",
        metricKey: "hr",
        cyclePath: W_NSR,
        annotations: [
          { x: 52, y: 14, targetX: 13, targetY: 48, label: "Upright P", tone: "sky" },
          { x: 148, y: 14, targetX: 132, targetY: 24, label: "Narrow QRS", tone: "slate" },
          { x: 246, y: 14, targetX: 260, targetY: 44, label: "Upright T", tone: "slate" },
        ],
      },
    ],
  },

  SINUS_BRADYCARDIA: {
    key: "SINUS_BRADYCARDIA",
    titleEn: "Sinus Bradycardia — Key Rhythm Strip",
    titleAr: "بطء النبض الجيبي — الشريط التشخيصي",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Regular sinus rhythm with upright P waves before every narrow QRS at ventricular rate < 60 bpm",
        findingAr: "نظم جيبي منتظم بموجات P موجبة قبل كل QRS ضيق وبمعدل نبض أقل من 60/دقيقة",
        metricBadge: "HR < 60 bpm",
        metricKey: "hr",
        cyclePath: W_BRADY,
        annotations: [
          { x: 76, y: 14, targetX: 15, targetY: 48, label: "Sinus P", tone: "sky" },
          { x: 196, y: 14, targetX: 185, targetY: 54, label: "Wide R–R (<60 bpm)", tone: "amber" },
        ],
      },
    ],
  },

  SINUS_TACHYCARDIA: {
    key: "SINUS_TACHYCARDIA",
    titleEn: "Sinus Tachycardia — Key Rhythm Strip",
    titleAr: "تسارع النبض الجيبي — الشريط التشخيصي",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Regular narrow-complex rhythm > 100 bpm with distinct upright sinus P waves before every QRS",
        findingAr: "نظم منتظم سريع (>100/دقيقة) بموجة P جيبية واضحة قبل كل QRS ضيق",
        metricBadge: "HR > 100 bpm",
        metricKey: "hr",
        cyclePath: W_TACHY,
        annotations: [
          { x: 78, y: 14, targetX: 57, targetY: 49, label: "Upright P", tone: "sky" },
          { x: 196, y: 14, targetX: 171, targetY: 26, label: "Short R–R (>100)", tone: "amber" },
        ],
      },
    ],
  },

  // --- Supraventricular & Ventricular Arrhythmias ---
  ATRIAL_FIBRILLATION: {
    key: "ATRIAL_FIBRILLATION",
    titleEn: "Atrial Fibrillation — Key Rhythm Strip",
    titleAr: "الرجفان الأذيني (AFib) — الشريط التشخيصي",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Irregularly irregular R–R intervals with absent P waves and fine undulating fibrillatory baseline",
        findingAr: "مسافات R–R غير منتظمة تماماً مع اختفاء موجات P وخط أساس مرتجف (f-waves)",
        metricBadge: "Irregular R–R",
        metricKey: "hr",
        fullPath: FULL_AFIB,
        annotations: [
          {
            x: 95,
            y: 11,
            targetX: 81,
            targetY: 27,
            label: "Irregular R–R (R–R₁ ≠ R–R₂)",
            tone: "rose",
            span: { x1: 24, x2: 81, x3: 167, y: 24 },
          },
          { x: 224, y: 14, targetX: 140, targetY: 54, label: "No P-wave (f-waves)", tone: "amber" },
        ],
      },
    ],
  },

  ATRIAL_FLUTTER: {
    key: "ATRIAL_FLUTTER",
    titleEn: "Atrial Flutter — Key Diagnostic Leads",
    titleAr: "الرفرفة الأذينية — الوصلات التشخيصية",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Classic negative sawtooth flutter waves (~300/min) with no flat isoelectric baseline",
        findingAr: "موجات رفرفة تشبه أسنان المنشار (~300/دقيقة) بدون خط أساس مستوٍ",
        metricBadge: "Sawtooth ~300/m",
        cyclePath: W_FLUTTER_II,
        annotations: [
          { x: 82, y: 14, targetX: 22, targetY: 46, label: "Sawtooth F", tone: "rose" },
          { x: 204, y: 14, targetX: 143, targetY: 26, label: "AV Conduction", tone: "amber" },
        ],
      },
      {
        lead: "V1",
        findingEn: "Discrete upright atrial deflections resembling rapid P waves in V1",
        findingAr: "موجات أذينية موجبة ومنفصلة بوضوح في V1",
        metricBadge: "Upright F in V1",
        cyclePath: W_FLUTTER_V1,
        annotations: [
          { x: 148, y: 14, targetX: 110, targetY: 47, label: "Positive F-wave", tone: "amber" },
        ],
      },
    ],
  },

  SVT_TACHYCARDIA: {
    key: "SVT_TACHYCARDIA",
    titleEn: "Supraventricular Tachycardia (SVT) — Key Rhythm Strip",
    titleAr: "تسارع فوق البطينين (SVT) — الشريط التشخيصي",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Very rapid regular narrow-complex tachycardia (150–250 bpm) with hidden or retrograde P waves",
        findingAr: "تسارع منتظم وسريع جداً بمركبات QRS ضيقة (150–250/دقيقة) مع اختفاء موجات P",
        metricBadge: "Narrow >150 bpm",
        metricKey: "hr",
        cyclePath: W_SVT,
        annotations: [
          { x: 96, y: 14, targetX: 59, targetY: 25, label: "Rapid Narrow QRS", tone: "rose" },
          { x: 214, y: 14, targetX: 185, targetY: 54, label: "No Sinus P", tone: "amber" },
        ],
      },
    ],
  },

  JUNCTIONAL_RHYTHM: {
    key: "JUNCTIONAL_RHYTHM",
    titleEn: "Junctional Escape Rhythm — Key Rhythm Strip",
    titleAr: "النظم الوصلي (Junctional) — الشريط التشخيصي",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Regular narrow QRS at 40–60 bpm with absent or retrograde inverted P waves",
        findingAr: "مركبات QRS ضيقة منتظمة بمعدل 40–60/دقيقة مع غياب موجة P أو انعكاسها",
        metricBadge: "Escape 40–60 bpm",
        metricKey: "hr",
        cyclePath: W_JUNCTIONAL,
        annotations: [
          { x: 96, y: 14, targetX: 110, targetY: 54, label: "Absent P", tone: "amber" },
          { x: 214, y: 14, targetX: 224, targetY: 25, label: "Narrow Escape", tone: "sky" },
        ],
      },
    ],
  },

  VENTRICULAR_TACHYCARDIA: {
    key: "VENTRICULAR_TACHYCARDIA",
    titleEn: "Ventricular Tachycardia (VT) — Key Diagnostic Leads",
    titleAr: "تسرع القلب البطيني (VT) — الوصلات التشخيصية",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Rapid regular broad-complex tachycardia (QRS >120–140 ms) with AV dissociation",
        findingAr: "تسارع منتظم بمركبات QRS عريضة جداً (>140ms) مع انفصال أذيني بطيني",
        metricBadge: "Wide Complex VT",
        metricKey: "qrs",
        cyclePath: W_VT,
        annotations: [
          { x: 94, y: 14, targetX: 52, targetY: 24, label: "Broad QRS", tone: "rose" },
          { x: 216, y: 14, targetX: 152, targetY: 24, label: "Monomorphic VT", tone: "rose" },
        ],
      },
      {
        lead: "V1",
        findingEn: "Precordial concordance or wide atypical bundle morphology supporting ventricular origin",
        findingAr: "توافق قطبي في الوصلات الصدرية يدعم المنشأ البطيني للتسارع",
        metricBadge: "Check Brugada Criteria",
        cyclePath: W_VT,
        annotations: [
          { x: 148, y: 14, targetX: 112, targetY: 24, label: "Concordant Broad", tone: "rose" },
        ],
      },
    ],
  },

  TORSADES_DE_POINTES: {
    key: "TORSADES_DE_POINTES",
    titleEn: "Torsades de Pointes — Key Rhythm Strip",
    titleAr: "تورساد دي بوانت (TdP) — الشريط التشخيصي",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Polymorphic VT with QRS complexes progressively twisting in amplitude around the isoelectric line",
        findingAr: "تسرع بطيني متعدد الأشكال تلتف فيه قمم QRS حول خط الأساس بانتظام",
        metricBadge: "Twisting Polymorphic",
        fullPath: FULL_TDP,
        annotations: [
          { x: 92, y: 14, targetX: 60, targetY: 26, label: "Twisting Axis", tone: "rose" },
          { x: 212, y: 14, targetX: 168, targetY: 28, label: "Polymorphic VT", tone: "rose" },
        ],
      },
    ],
  },

  VF_OR_POLYMORPHIC_VT: {
    key: "VF_OR_POLYMORPHIC_VT",
    titleEn: "Ventricular Fibrillation — Key Rhythm Strip",
    titleAr: "الرجفان البطيني (VF) — الشريط التشخيصي",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Completely chaotic, irregular undulations with no identifiable P waves, QRS complexes, or T waves",
        findingAr: "تموجات عشوائية تماماً بدون أي موجات P أو QRS أو T واضحة — يتطلب صدمة كهربائية فورية",
        metricBadge: "DEFIBRILLATE STAT",
        fullPath: FULL_VF,
        annotations: [
          { x: 150, y: 14, targetX: 130, targetY: 36, label: "Chaotic VF — No QRS", tone: "rose" },
        ],
      },
    ],
  },

  // --- Pacemaker (2 Leads) ---
  PACEMAKER_RHYTHM: {
    key: "PACEMAKER_RHYTHM",
    titleEn: "Ventricular Paced Rhythm — Key Diagnostic Leads",
    titleAr: "نظم منظم ضربات القلب (Pacemaker) — الوصلات التشخيصية",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Sharp vertical pacing spike preceding wide QRS with expected discordant ST–T segment",
        findingAr: "شوكة تنبيه عمودية حادة تسبق QRS عريض مع انعكاس ST–T متوقع مع الـ Pacing",
        metricBadge: "V-Paced Spike",
        metricKey: "qrs",
        cyclePath: W_PACED_II,
        spikeXs: [26, 126, 226],
        annotations: [
          { x: 86, y: 14, targetX: 126, targetY: 32, label: "Pacing Spike", tone: "amber" },
          { x: 212, y: 14, targetX: 256, targetY: 64, label: "Discordant T", tone: "sky" },
        ],
      },
      {
        lead: "V1",
        findingEn: "LBBB-like negative QRS from RV apical pacing; evaluate ischemia with Modified Sgarbossa only",
        findingAr: "شكل يشبه LBBB في V1 متوقع مع تنبيه البطين الأيمن؛ قيّم الجلطة بمعايير Sgarbossa فقط",
        metricBadge: "RV Apical Pattern",
        cyclePath: W_PACED_V1,
        spikeXs: [26, 126, 226],
        annotations: [
          { x: 150, y: 14, targetX: 135, targetY: 80, label: "Deep Paced S", tone: "amber" },
        ],
      },
    ],
  },

  // --- AV Blocks (1 Lead Each) ---
  FIRST_DEGREE_AV_BLOCK: {
    key: "FIRST_DEGREE_AV_BLOCK",
    titleEn: "First-Degree AV Block — Key Rhythm Strip",
    titleAr: "إحصار أذيني بطيني درجة أولى — الشريط التشخيصي",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Constant prolonged PR interval > 200 ms with 1:1 AV conduction (no dropped beats)",
        findingAr: "إطالة ثابتة في مسافة PR (>200ms) مع توصيل كامل 1:1 بدون أي ضربات ساقطة",
        metricBadge: "PR > 200 ms",
        metricKey: "pr",
        cyclePath: W_FIRST_AVB,
        annotations: [
          { x: 118, y: 14, targetX: 124, targetY: 54, label: "Prolonged PR >200ms", tone: "amber" },
        ],
      },
    ],
  },

  MOBITZ_I_AV_BLOCK: {
    key: "MOBITZ_I_AV_BLOCK",
    titleEn: "Mobitz Type I (Wenckebach) — Key Rhythm Strip",
    titleAr: "إحصار درجة ثانية (Mobitz I / Wenckebach) — الشريط التشخيصي",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Progressive PR prolongation across consecutive beats culminating in a non-conducted P wave",
        findingAr: "إطالة تدريجية لمسافة PR مع كل ضربة حتى تسقط موجة QRS بعد موجة P غير موصّلة",
        metricBadge: "Progressive PR",
        fullPath: FULL_MOBITZ1,
        annotations: [
          { x: 84, y: 14, targetX: 86, targetY: 54, label: "PR Lengthens", tone: "amber" },
          { x: 248, y: 14, targetX: 266, targetY: 49, label: "Dropped QRS", tone: "rose" },
        ],
      },
    ],
  },

  MOBITZ_II_AV_BLOCK: {
    key: "MOBITZ_II_AV_BLOCK",
    titleEn: "Mobitz Type II AV Block — Key Rhythm Strip",
    titleAr: "إحصار درجة ثانية (Mobitz II) — الشريط التشخيصي",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Constant PR interval on conducted beats with sudden, unexpected dropped QRS complexes",
        findingAr: "مسافة PR ثابتة تماماً يليها سقوط مفاجئ وغير متوقع لمركب QRS — خطر التطور لإحصار كامل",
        metricBadge: "Constant PR + Drop",
        fullPath: FULL_MOBITZ2,
        annotations: [
          { x: 82, y: 14, targetX: 90, targetY: 54, label: "Constant PR", tone: "sky" },
          { x: 186, y: 14, targetX: 162, targetY: 49, label: "Sudden Drop", tone: "rose" },
        ],
      },
    ],
  },

  COMPLETE_HEART_BLOCK: {
    key: "COMPLETE_HEART_BLOCK",
    titleEn: "Complete Heart Block (3rd-Degree AVB) — Key Rhythm Strip",
    titleAr: "الإحصار القلبي الكامل (CHB) — الشريط التشخيصي",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Complete AV dissociation: regular P waves march through independently of a slow escape QRS",
        findingAr: "انفصال أذيني بطيني كامل: موجات P منتظمة ومستقلة تماماً عن النظم الهروبي البطيني البطيء",
        metricBadge: "AV Dissociation",
        metricKey: "hr",
        fullPath: FULL_CHB,
        annotations: [
          { x: 88, y: 14, targetX: 88, targetY: 49, label: "Independent P", tone: "amber" },
          { x: 204, y: 14, targetX: 182, targetY: 30, label: "Slow Escape QRS", tone: "rose" },
        ],
      },
    ],
  },

  // --- STEMI & Acute Coronary Syndromes (2–3 Leads) ---
  ANTERIOR_SEPTAL_MI: {
    key: "ANTERIOR_SEPTAL_MI",
    titleEn: "Anterior STEMI — Key Territory & Reciprocal Leads",
    titleAr: "جلطة أمامية حادة (Anterior STEMI) — الوصلات التشخيصية",
    leads: [
      {
        lead: "V2",
        findingEn: "Convex tombstone ST elevation ≥2 mm in anterior precordial territory (LAD)",
        findingAr: "ارتفاع محدب لقطعة ST ≥2 مم في الوصلات الأمامية (الشريان الأمامي النازل LAD)",
        metricBadge: "STE ≥ 2 mm",
        cyclePath: W_STEMI_STE,
        annotations: [
          { x: 154, y: 14, targetX: 145, targetY: 34, label: "Tombstone STE", tone: "rose" },
        ],
      },
      {
        lead: "V3",
        findingEn: "Contiguous anterior ST elevation merging into hyperacute T wave",
        findingAr: "ارتفاع متجاور في ST يندمج مع موجة T حادة جداً",
        metricBadge: "Contiguous STE",
        cyclePath: W_STEMI_STE,
        annotations: [
          { x: 154, y: 14, targetX: 148, targetY: 34, label: "Coved STE", tone: "rose" },
        ],
      },
      {
        lead: "Lead III",
        findingEn: "Reciprocal inferior ST depression confirming transmural occlusion",
        findingAr: "انخفاض ST عكسي في الوصلات السفلية يؤكد الانسداد الشرياني الحاد",
        metricBadge: "Reciprocal STD",
        cyclePath: W_RECIP_STD,
        annotations: [
          { x: 154, y: 14, targetX: 150, targetY: 64, label: "Reciprocal STD", tone: "amber" },
        ],
      },
    ],
  },

  INFERIOR_POSTERIOR_MI: {
    key: "INFERIOR_POSTERIOR_MI",
    titleEn: "Inferior STEMI — Key Territory & Reciprocal Leads",
    titleAr: "جلطة سفلية حادة (Inferior STEMI) — الوصلات التشخيصية",
    leads: [
      {
        lead: "Lead III",
        findingEn: "Pronounced convex ST elevation (III > II strongly suggests RCA occlusion)",
        findingAr: "ارتفاع واضح في ST (ارتفاع III أكبر من II يرجّح انسداد الشريان التاجي الأيمن RCA)",
        metricBadge: "STE III > II",
        cyclePath: W_STEMI_STE,
        annotations: [
          { x: 152, y: 14, targetX: 145, targetY: 34, label: "Inferior STE", tone: "rose" },
        ],
      },
      {
        lead: "Lead II",
        findingEn: "Contiguous inferior ST elevation with hyperacute T-wave morphology",
        findingAr: "ارتفاع متجاور لقطعة ST في الوصلة السفلية الثانية",
        metricBadge: "Contiguous STE",
        cyclePath: W_STEMI_STE,
        annotations: [
          { x: 152, y: 14, targetX: 145, targetY: 34, label: "Lead II STE", tone: "rose" },
        ],
      },
      {
        lead: "aVL",
        findingEn: "Earliest and most sensitive reciprocal ST depression in inferior STEMI",
        findingAr: "أبكر وأدق انخفاض عكسي لقطعة ST يؤكد الجلطة السفلية الحادة",
        metricBadge: "Reciprocal STD",
        cyclePath: W_RECIP_STD,
        annotations: [
          { x: 152, y: 14, targetX: 150, targetY: 64, label: "aVL Reciprocal", tone: "amber" },
        ],
      },
    ],
  },

  LATERAL_MI: {
    key: "LATERAL_MI",
    titleEn: "Lateral STEMI — Key Territory & Reciprocal Leads",
    titleAr: "جلطة جانبية حادة (Lateral STEMI) — الوصلات التشخيصية",
    leads: [
      {
        lead: "aVL",
        findingEn: "High-lateral ST elevation (LCx or first diagonal branch occlusion)",
        findingAr: "ارتفاع ST في الوصلات الجانبية العليا (انسداد LCx أو الفرع القطري)",
        metricBadge: "High Lateral STE",
        cyclePath: W_STEMI_STE,
        annotations: [
          { x: 152, y: 14, targetX: 145, targetY: 34, label: "aVL STE", tone: "rose" },
        ],
      },
      {
        lead: "Lead I",
        findingEn: "Contiguous lateral ST elevation pairing with aVL / V5–V6",
        findingAr: "ارتفاع متجاور في ST بالوصلة الأولى يؤكد الامتداد الجانبي",
        metricBadge: "Contiguous STE",
        cyclePath: W_STEMI_STE,
        annotations: [
          { x: 152, y: 14, targetX: 145, targetY: 34, label: "Lead I STE", tone: "rose" },
        ],
      },
      {
        lead: "Lead III",
        findingEn: "Reciprocal inferior ST depression mirroring high-lateral injury",
        findingAr: "انخفاض ST عكسي في الوصلة الثالثة مقابل الجلطة الجانبية",
        metricBadge: "Reciprocal STD",
        cyclePath: W_RECIP_STD,
        annotations: [
          { x: 152, y: 14, targetX: 150, targetY: 64, label: "Reciprocal STD", tone: "amber" },
        ],
      },
    ],
  },

  POSTERIOR_STEMI: {
    key: "POSTERIOR_STEMI",
    titleEn: "Posterior STEMI — Mirror-Image Precordial Leads",
    titleAr: "جلطة خلفية حادة (Posterior STEMI) — الوصلات التشخيصية",
    leads: [
      {
        lead: "V2",
        findingEn: "Horizontal ST depression with tall broad R wave and upright T wave (mirror of posterior STE)",
        findingAr: "انخفاض أفقي في ST مع موجة R طويلة وعريضة وموجة T موجبة (انعكاس للجلطة الخلفية)",
        metricBadge: "Horizontal STD + Tall R",
        cyclePath: W_NSTEMI_STD,
        annotations: [
          { x: 152, y: 14, targetX: 146, targetY: 59, label: "Posterior Mirror STD", tone: "rose" },
        ],
      },
      {
        lead: "V3",
        findingEn: "Contiguous anteroseptal ST depression — confirm with posterior leads V7–V9",
        findingAr: "انخفاض متجاور في ST — يُنصح بتأكيده بوصلات خلفية V7–V9",
        metricBadge: "Check V7–V9",
        cyclePath: W_NSTEMI_STD,
        annotations: [
          { x: 152, y: 14, targetX: 146, targetY: 59, label: "Flat STD", tone: "amber" },
        ],
      },
    ],
  },

  RV_STEMI: {
    key: "RV_STEMI",
    titleEn: "Right Ventricular STEMI — Key Diagnostic Leads",
    titleAr: "جلطة البطين الأيمن (RV STEMI) — الوصلات التشخيصية",
    leads: [
      {
        lead: "V1",
        findingEn: "ST elevation in V1 (and V4R) during inferior MI signals proximal RCA / RV infarction — avoid nitrates",
        findingAr: "ارتفاع ST في V1 مع الجلطة السفلية يعني إصابة البطين الأيمن — تجنب النيترات",
        metricBadge: "RV STE (Check V4R)",
        cyclePath: W_STEMI_STE,
        annotations: [
          { x: 152, y: 14, targetX: 145, targetY: 34, label: "V1 STE", tone: "rose" },
        ],
      },
      {
        lead: "Lead III",
        findingEn: "Inferior ST elevation greater in Lead III than Lead II",
        findingAr: "ارتفاع ST سفلي في Lead III أكبر من Lead II",
        metricBadge: "III > II STE",
        cyclePath: W_STEMI_STE,
        annotations: [
          { x: 152, y: 14, targetX: 145, targetY: 34, label: "Inferior STE", tone: "rose" },
        ],
      },
    ],
  },

  LMCA_OCCLUSION: {
    key: "LMCA_OCCLUSION",
    titleEn: "Left Main / Multivessel Ischemia — Key Leads",
    titleAr: "انسداد الشريان التاجي الرئيسي الأيسر (LMCA) — الوصلات التشخيصية",
    leads: [
      {
        lead: "aVR",
        findingEn: "ST elevation ≥1 mm in aVR (typically aVR > V1) with widespread subendocardial ischemia",
        findingAr: "ارتفاع ST ≥1 مم في aVR مع نقص تروية واسع في باقي الوصلات",
        metricBadge: "aVR STE ≥ 1 mm",
        cyclePath: W_STEMI_STE,
        annotations: [
          { x: 152, y: 14, targetX: 145, targetY: 34, label: "aVR STE", tone: "rose" },
        ],
      },
      {
        lead: "V4–V6",
        findingEn: "Diffuse horizontal/downsloping ST depression across ≥6 precordial & limb leads",
        findingAr: "انخفاض ST منتشر في 6 وصلات أو أكثر يدل على خطورة عالية",
        metricBadge: "Diffuse STD",
        cyclePath: W_NSTEMI_STD,
        annotations: [
          { x: 152, y: 14, targetX: 146, targetY: 59, label: "Diffuse STD", tone: "rose" },
        ],
      },
    ],
  },

  NSTEMI_ISCHEMIA: {
    key: "NSTEMI_ISCHEMIA",
    titleEn: "NSTEMI / Myocardial Ischemia — Key Diagnostic Leads",
    titleAr: "نقص التروية القلبية / NSTEMI — الوصلات التشخيصية",
    leads: [
      {
        lead: "V4",
        findingEn: "Horizontal or downsloping ST-segment depression ≥0.5 mm indicating subendocardial ischemia",
        findingAr: "انخفاض أفقي أو مائل لأسفل في قطعة ST ≥0.5 مم يدل على نقص تروية",
        metricBadge: "Horizontal STD",
        cyclePath: W_NSTEMI_STD,
        annotations: [
          { x: 152, y: 14, targetX: 146, targetY: 59, label: "ST Depression", tone: "rose" },
        ],
      },
      {
        lead: "V5",
        findingEn: "Dynamic symmetric T-wave inversion in contiguous ischemic territory",
        findingAr: "انعكاس متماثل لموجة T في الوصلات المجاورة المصابة",
        metricBadge: "Symmetric TWI",
        cyclePath: W_DEEP_TWI,
        annotations: [
          { x: 154, y: 14, targetX: 155, targetY: 70, label: "Ischemic TWI", tone: "amber" },
        ],
      },
    ],
  },

  DE_WINTER_T_WAVES: {
    key: "DE_WINTER_T_WAVES",
    titleEn: "De Winter Pattern (LAD Occlusion Equivalent) — Key Leads",
    titleAr: "نمط دي وينتر (مكافئ لانسداد LAD) — الوصلات التشخيصية",
    leads: [
      {
        lead: "V2",
        findingEn: "Upsloping J-point ST depression (1–3 mm) transitioning directly into tall symmetric hyperacute T waves",
        findingAr: "انخفاض J-point مائل لأعلى (1–3 مم) يندمج مباشرة في موجة T عالية متماثلة",
        metricBadge: "Upsloping STD + Tall T",
        cyclePath: W_DE_WINTER,
        annotations: [
          { x: 152, y: 14, targetX: 154, targetY: 36, label: "De Winter T", tone: "rose" },
        ],
      },
      {
        lead: "V3",
        findingEn: "Persistent De Winter morphology across V2–V4 — treat as anterior STEMI equivalent",
        findingAr: "استمرار النمط في V2–V4 يُعامل كجلطة أمامية حادة تستلزم قسطرة فورية",
        metricBadge: "STEMI Equivalent",
        cyclePath: W_DE_WINTER,
        annotations: [
          { x: 152, y: 14, targetX: 138, targetY: 57, label: "J-Point STD", tone: "amber" },
        ],
      },
    ],
  },

  WELLENS_SYNDROME: {
    key: "WELLENS_SYNDROME",
    titleEn: "Wellens Syndrome (Critical LAD Stenosis) — Key Leads",
    titleAr: "متلازمة ويلينز (تضيق حرج بـ LAD) — الوصلات التشخيصية",
    leads: [
      {
        lead: "V2",
        findingEn: "Type A: Biphasic T wave (initial positive deflection followed by steep terminal negativity)",
        findingAr: "النوع A: موجة T ثنائية الطور (موجبة بالبداية ثم انعكاس حاد للأسفل)",
        metricBadge: "Type A Biphasic",
        cyclePath: W_WELLENS_BIPHASIC,
        annotations: [
          { x: 152, y: 14, targetX: 154, targetY: 66, label: "Biphasic T", tone: "rose" },
        ],
      },
      {
        lead: "V3",
        findingEn: "Type B: Deep, symmetric T-wave inversion in pain-free state — do NOT stress test",
        findingAr: "النوع B: انعكاس عميق ومتماثل في موجة T — ممنوع عمل اختبار مجهود",
        metricBadge: "Type B Deep TWI",
        cyclePath: W_DEEP_TWI,
        annotations: [
          { x: 152, y: 14, targetX: 155, targetY: 70, label: "Deep Sym TWI", tone: "rose" },
        ],
      },
    ],
  },

  SGARBOSSA_POSITIVE: {
    key: "SGARBOSSA_POSITIVE",
    titleEn: "Modified Sgarbossa Positive (LBBB / Paced MI) — Key Leads",
    titleAr: "معايير Sgarbossa الإيجابية (جلطة مع LBBB/Pacemaker)",
    leads: [
      {
        lead: "V5",
        findingEn: "Concordant ST elevation ≥1 mm in a lead with a positive QRS (5 points — highly specific for MI)",
        findingAr: "ارتفاع ST متوافق ≥1 مم في وصلة بها QRS موجب — علامة نوعية جداً للجلطة الحادة",
        metricBadge: "Concordant STE",
        cyclePath: W_SGARBOSSA_CONC,
        annotations: [
          { x: 152, y: 14, targetX: 148, targetY: 36, label: "Concordant STE", tone: "rose" },
        ],
      },
      {
        lead: "V2",
        findingEn: "Excessive discordant ST elevation (ST/S ratio ≤ −0.25) exceeding normal LBBB/paced repolarization",
        findingAr: "ارتفاع ST غير متوافق مبالغ فيه (نسبة ST/S ≤ -0.25) يتجاوز التغير المتوقع",
        metricBadge: "ST/S ≤ −0.25",
        cyclePath: W_LBBB_V1,
        annotations: [
          { x: 152, y: 14, targetX: 156, targetY: 44, label: "Excess Discordance", tone: "amber" },
        ],
      },
    ],
  },

  // --- Bundle Branch & Conduction Delays (2 Leads) ---
  LBBB: {
    key: "LBBB",
    titleEn: "Left Bundle Branch Block (LBBB) — Key Diagnostic Leads",
    titleAr: "إحصار الحزمة اليسرى (LBBB) — الوصلات التشخيصية",
    leads: [
      {
        lead: "V1",
        findingEn: "Broad deep dominant S wave (rS or QS) with QRS ≥120 ms and discordant upright T",
        findingAr: "موجة S عميقة وعريضة (rS أو QS) مع QRS ≥120ms وموجة T موجبة معاكسة",
        metricBadge: "Broad QS/rS",
        metricKey: "qrs",
        cyclePath: W_LBBB_V1,
        annotations: [
          { x: 150, y: 14, targetX: 132, targetY: 80, label: "Deep Broad S", tone: "amber" },
        ],
      },
      {
        lead: "V6",
        findingEn: "Broad notched monophasic R wave (no septal Q) with discordant ST–T inversion",
        findingAr: "موجة R عريضة ومشقوقة بدون موجة Q مع انعكاس ثانوي متوقع في ST–T",
        metricBadge: "Notched Broad R",
        cyclePath: W_LBBB_V6,
        annotations: [
          { x: 150, y: 14, targetX: 134, targetY: 28, label: "Notched R", tone: "amber" },
        ],
      },
    ],
  },

  RBBB: {
    key: "RBBB",
    titleEn: "Right Bundle Branch Block (RBBB) — Key Diagnostic Leads",
    titleAr: "إحصار الحزمة اليمنى (RBBB) — الوصلات التشخيصية",
    leads: [
      {
        lead: "V1",
        findingEn: "Classic rsR' ('rabbit ears') with QRS ≥120 ms and secondary T-wave inversion",
        findingAr: "شكل rsR' الكلاسيكي (أذني الأرنب) مع QRS ≥120ms وانعكاس ثانوي لموجة T",
        metricBadge: "rsR' Pattern",
        metricKey: "qrs",
        cyclePath: W_RBBB_V1,
        annotations: [
          { x: 150, y: 14, targetX: 135, targetY: 32, label: "rsR' Rabbit Ears", tone: "amber" },
        ],
      },
      {
        lead: "V6",
        findingEn: "Wide, slurred terminal S wave (>40 ms) in lateral leads I and V6",
        findingAr: "موجة S عريضة وممطوطة في نهاية QRS في الوصلات الجانبية I و V6",
        metricBadge: "Slurred S",
        cyclePath: W_RBBB_V6,
        annotations: [
          { x: 154, y: 14, targetX: 140, targetY: 62, label: "Wide Slurred S", tone: "sky" },
        ],
      },
    ],
  },

  LAFB: {
    key: "LAFB",
    titleEn: "Left Anterior Fascicular Block (LAFB) — Key Diagnostic Leads",
    titleAr: "إحصار الحزمة الأمامية اليسرى (LAFB) — الوصلات التشخيصية",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Marked left axis deviation (−45° to −90°) with deep rS complexes in II, III, and aVF",
        findingAr: "انحراف شديد للمحور لليسار (-45° إلى -90°) مع موجة S عميقة في الوصلات السفلية",
        metricBadge: "Axis < −45°",
        metricKey: "axis",
        cyclePath: W_LAFB_II,
        annotations: [
          { x: 150, y: 14, targetX: 132, targetY: 74, label: "Deep Inferior S", tone: "amber" },
        ],
      },
      {
        lead: "aVL",
        findingEn: "Small qR complex in I and aVL with QRS duration <120 ms",
        findingAr: "شكل qR صغير في I و aVL مع عرض QRS أقل من 120ms",
        metricBadge: "qR in aVL",
        cyclePath: W_NSR,
        annotations: [
          { x: 150, y: 14, targetX: 132, targetY: 24, label: "Tall R in aVL", tone: "sky" },
        ],
      },
    ],
  },

  IVCD: {
    key: "IVCD",
    titleEn: "Intraventricular Conduction Delay (IVCD) — Key Leads",
    titleAr: "تأخر التوصيل داخل البطين (IVCD) — الوصلات التشخيصية",
    leads: [
      {
        lead: "V5",
        findingEn: "Broadened QRS (≥110–120 ms) without classic LBBB or RBBB morphology",
        findingAr: "اتساع في عرض QRS (≥110–120ms) لا يطابق الشكل الكلاسيكي لـ LBBB أو RBBB",
        metricBadge: "Non-Specific Wide QRS",
        metricKey: "qrs",
        cyclePath: W_IVCD,
        annotations: [
          { x: 150, y: 14, targetX: 135, targetY: 28, label: "Wide QRS", tone: "amber" },
        ],
      },
    ],
  },

  // --- Hypertrophy (2 Leads) ---
  LVH: {
    key: "LVH",
    titleEn: "Left Ventricular Hypertrophy (LVH) — Key Diagnostic Leads",
    titleAr: "تضخم البطين الأيسر (LVH) — الوصلات التشخيصية",
    leads: [
      {
        lead: "V1",
        findingEn: "Deep S wave in V1 contributing to Sokolow-Lyon voltage (S_V1 + R_V5/V6 ≥35 mm)",
        findingAr: "موجة S عميقة في V1 تحقق معيار الجهد الكهربائي (S في V1 + R في V5/V6 ≥35 مم)",
        metricBadge: "Deep S in V1",
        cyclePath: W_LVH_V1,
        annotations: [
          { x: 150, y: 14, targetX: 131, targetY: 82, label: "Deep S_V1", tone: "amber" },
        ],
      },
      {
        lead: "V5",
        findingEn: "Tall R wave with asymmetric downsloping ST depression & T inversion (LV strain)",
        findingAr: "موجة R عالية جداً مع انخفاض ST مائل وانعكاس T غير متماثل (إجهاد البطين الأيسر)",
        metricBadge: "Tall R + Strain",
        cyclePath: W_LVH_V5,
        annotations: [
          { x: 148, y: 14, targetX: 131, targetY: 16, label: "Tall R_V5", tone: "rose" },
        ],
      },
    ],
  },

  RVH: {
    key: "RVH",
    titleEn: "Right Ventricular Hypertrophy (RVH) — Key Diagnostic Leads",
    titleAr: "تضخم البطين الأيمن (RVH) — الوصلات التشخيصية",
    leads: [
      {
        lead: "V1",
        findingEn: "Dominant tall R wave in V1 (R/S > 1) with right precordial strain ST–T inversion",
        findingAr: "موجة R عالية سائدة في V1 (نسبة R/S أكبر من 1) مع انعكاس ST–T إجهادي",
        metricBadge: "R/S > 1 in V1",
        cyclePath: W_RVH_V1,
        annotations: [
          { x: 150, y: 14, targetX: 128, targetY: 21, label: "Dominant R_V1", tone: "amber" },
        ],
      },
      {
        lead: "V6",
        findingEn: "Persistent deep S wave in V5–V6 with right axis deviation (> +90°)",
        findingAr: "استمرار موجة S عميقة في V5–V6 مع انحراف المحور لليمين (> +90°)",
        metricBadge: "RAD + Deep S_V6",
        metricKey: "axis",
        cyclePath: W_PE_S1,
        annotations: [
          { x: 150, y: 14, targetX: 133, targetY: 67, label: "Deep S_V6", tone: "sky" },
        ],
      },
    ],
  },

  // --- Pre-excitation, QT & Channelopathies ---
  WPW_PATTERN: {
    key: "WPW_PATTERN",
    titleEn: "WPW Pre-Excitation Pattern — Key Diagnostic Lead",
    titleAr: "متلازمة وولف باركنسون وايت (WPW) — الشريط التشخيصي",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Short PR interval (<120 ms), slurred QRS upstroke (Delta wave), and widened QRS (>110 ms)",
        findingAr: "قصر مسافة PR (<120ms) مع صعود مائل في بداية QRS (موجة دلتا) واتساع QRS",
        metricBadge: "Short PR + Delta",
        metricKey: "pr",
        cyclePath: W_WPW,
        annotations: [
          { x: 96, y: 14, targetX: 122, targetY: 44, label: "Delta Wave", tone: "rose" },
          { x: 212, y: 14, targetX: 218, targetY: 54, label: "Short PR <120", tone: "amber" },
        ],
      },
    ],
  },

  LONG_QT: {
    key: "LONG_QT",
    titleEn: "Prolonged QT Interval — Key Diagnostic Lead",
    titleAr: "إطالة فترة QT — الشريط التشخيصي",
    leads: [
      {
        lead: "V5",
        findingEn: "Prolonged QT/QTc exceeding half the R–R interval; elevated risk of Torsades de Pointes if QTc >500 ms",
        findingAr: "إطالة واضحة في فترة QT/QTc تتجاوز نصف مسافة R–R؛ خطر TdP يرتفع عند QTc >500ms",
        metricBadge: "QTc Prolonged",
        metricKey: "qtc",
        cyclePath: W_LONG_QT,
        annotations: [
          { x: 154, y: 14, targetX: 152, targetY: 54, label: "Prolonged QT Segment", tone: "rose" },
        ],
      },
    ],
  },

  SHORT_QT: {
    key: "SHORT_QT",
    titleEn: "Short QT Interval — Key Diagnostic Lead",
    titleAr: "قصر فترة QT — الشريط التشخيصي",
    leads: [
      {
        lead: "V5",
        findingEn: "Shortened QT/QTc (<340–360 ms) with minimal ST segment and tall narrow peaked T wave",
        findingAr: "قصر شديد في فترة QT (<340–360ms) مع اختفاء شبه تام لقطعة ST وموجة T ضيقة وحادة",
        metricBadge: "Short QTc",
        metricKey: "qtc",
        cyclePath: W_SHORT_QT,
        annotations: [
          { x: 152, y: 14, targetX: 146, targetY: 42, label: "Short QT + Peaked T", tone: "amber" },
        ],
      },
    ],
  },

  BRUGADA_TYPE_1: {
    key: "BRUGADA_TYPE_1",
    titleEn: "Brugada Type 1 Pattern — Key Right Precordial Leads",
    titleAr: "نمط بروجادا النوع الأول — الوصلات الصدرية اليمنى",
    leads: [
      {
        lead: "V1",
        findingEn: "Diagnostic coved ST elevation ≥2 mm descending into a negative T wave",
        findingAr: "ارتفاع مقوس (Coved) في ST ≥2 مم ينحدر مباشرة لموجة T مقلوبة",
        metricBadge: "Coved STE ≥2mm",
        cyclePath: W_BRUGADA1,
        annotations: [
          { x: 152, y: 14, targetX: 138, targetY: 38, label: "Coved Type 1", tone: "rose" },
        ],
      },
      {
        lead: "V2",
        findingEn: "High-takeoff coved ST elevation in V2 — evaluate syncope history & avoid sodium-channel blockers",
        findingAr: "ارتفاع عالٍ مقوس في V2 — قيّم تاريخ الإغماء وتجنب حاصرات قنوات الصوديوم",
        metricBadge: "High-Takeoff V2",
        cyclePath: W_BRUGADA1,
        annotations: [
          { x: 152, y: 14, targetX: 138, targetY: 38, label: "Brugada V2", tone: "rose" },
        ],
      },
    ],
  },

  BRUGADA_TYPE_2: {
    key: "BRUGADA_TYPE_2",
    titleEn: "Brugada Type 2 (Saddleback) — Key Right Precordial Leads",
    titleAr: "نمط بروجادا النوع الثاني (Saddleback) — الوصلات التشخيصية",
    leads: [
      {
        lead: "V2",
        findingEn: "Saddleback ST elevation ≥2 mm with positive or biphasic T wave (non-diagnostic alone)",
        findingAr: "ارتفاع ST بشكل السرج (Saddleback) ≥2 مم مع موجة T موجبة أو ثنائية الطور",
        metricBadge: "Saddleback STE",
        cyclePath: W_BRUGADA2,
        annotations: [
          { x: 152, y: 14, targetX: 142, targetY: 42, label: "Saddleback ST", tone: "amber" },
        ],
      },
    ],
  },

  // --- Pericarditis, BER, PE, Tamponade, Takotsubo ---
  ACUTE_PERICARDITIS: {
    key: "ACUTE_PERICARDITIS",
    titleEn: "Acute Pericarditis — Key Diagnostic Leads",
    titleAr: "التهاب التامور الحاد — الوصلات التشخيصية",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Diffuse concave ('smiley-face') ST elevation paired with PR-segment depression",
        findingAr: "ارتفاع ST مقعر منتشر مع انخفاض واضح في قطعة PR (PR depression)",
        metricBadge: "Concave STE + PR↓",
        cyclePath: W_PERICARD_II,
        annotations: [
          { x: 112, y: 14, targetX: 121, targetY: 57, label: "PR Depression", tone: "amber" },
          { x: 222, y: 14, targetX: 252, targetY: 46, label: "Concave STE", tone: "sky" },
        ],
      },
      {
        lead: "aVR",
        findingEn: "Classic reciprocal PR-segment elevation with mild ST depression in aVR",
        findingAr: "علامة عكسية مميزة: ارتفاع قطعة PR مع انخفاض طفيف في ST في aVR",
        metricBadge: "aVR PR↑ + STD",
        cyclePath: W_PERICARD_AVR,
        annotations: [
          { x: 152, y: 14, targetX: 121, targetY: 51, label: "PR Elevation", tone: "amber" },
        ],
      },
    ],
  },

  EARLY_REPOLARIZATION: {
    key: "EARLY_REPOLARIZATION",
    titleEn: "Benign Early Repolarization — Key Precordial Leads",
    titleAr: "الاستقطاب المبكر الحميد (BER) — الوصلات التشخيصية",
    leads: [
      {
        lead: "V3",
        findingEn: "Concave J-point ST elevation with classic fish-hook notching and tall concordant T wave",
        findingAr: "ارتفاع ST مقعر مع ثلمة مميزة عند نقطة J (Fish-hook) وموجة T عالية متوافقة",
        metricBadge: "J-Point Notch",
        cyclePath: W_BER,
        annotations: [
          { x: 152, y: 14, targetX: 139, targetY: 48, label: "Fish-Hook J-Notch", tone: "sky" },
        ],
      },
    ],
  },

  PULMONARY_EMBOLISM: {
    key: "PULMONARY_EMBOLISM",
    titleEn: "Pulmonary Embolism / RV Strain — Key Diagnostic Leads",
    titleAr: "الجلطة الرئوية / إجهاد البطين الأيمن — الوصلات التشخيصية",
    leads: [
      {
        lead: "Lead I",
        findingEn: "Prominent S wave in Lead I (S1) reflecting acute rightward shift",
        findingAr: "موجة S عميقة في Lead I (علامة S1) تعكس انحرافاً حاداً لليمين",
        metricBadge: "S1 Wave",
        cyclePath: W_PE_S1,
        annotations: [
          { x: 150, y: 14, targetX: 133, targetY: 67, label: "Deep S1", tone: "amber" },
        ],
      },
      {
        lead: "Lead III",
        findingEn: "New Q wave and inverted T wave in Lead III (Q3T3)",
        findingAr: "موجة Q جديدة مع انعكاس موجة T في Lead III (علامة Q3T3)",
        metricBadge: "Q3 + T3",
        cyclePath: W_PE_Q3T3,
        annotations: [
          { x: 152, y: 14, targetX: 155, targetY: 66, label: "Q3T3 Strain", tone: "rose" },
        ],
      },
      {
        lead: "V2",
        findingEn: "Anterior T-wave inversions (V1–V4) — most specific ECG sign of acute RV strain",
        findingAr: "انعكاس موجات T في V1–V4 — أدق علامة لإجهاد البطين الأيمن الحاد",
        metricBadge: "RV Strain TWI",
        cyclePath: W_DEEP_TWI,
        annotations: [
          { x: 152, y: 14, targetX: 155, targetY: 70, label: "Anterior TWI", tone: "rose" },
        ],
      },
    ],
  },

  CARDIAC_TAMPONADE_SUSPECTED: {
    key: "CARDIAC_TAMPONADE_SUSPECTED",
    titleEn: "Suspected Cardiac Tamponade — Key Diagnostic Leads",
    titleAr: "اشتباه انصباب تاموري ضاغط — الوصلات التشخيصية",
    leads: [
      {
        lead: "Lead II",
        findingEn: "Electrical alternans: beat-to-beat alternating QRS amplitude as the heart swings in fluid",
        findingAr: "تناوب كهربائي في ارتفاع موجات QRS بين ضربة وأخرى نتيجة تأرجح القلب داخل السائل",
        metricBadge: "Electrical Alternans",
        fullPath: FULL_ALTERNANS,
        annotations: [
          { x: 86, y: 14, targetX: 25, targetY: 28, label: "Tall Beat", tone: "rose" },
          { x: 186, y: 14, targetX: 99, targetY: 42, label: "Short Beat", tone: "amber" },
        ],
      },
      {
        lead: "V2",
        findingEn: "Low QRS voltage (<5 mm limb / <10 mm precordial) accompanying sinus tachycardia",
        findingAr: "انخفاض جهد QRS مع تسارع النبض الجيبي",
        metricBadge: "Low Voltage",
        cyclePath: W_LOW_VOLT,
        annotations: [
          { x: 152, y: 14, targetX: 129, targetY: 45, label: "Low Voltage QRS", tone: "amber" },
        ],
      },
    ],
  },

  TAKOTSUBO_CARDIOMYOPATHY: {
    key: "TAKOTSUBO_CARDIOMYOPATHY",
    titleEn: "Takotsubo Cardiomyopathy — Key Precordial Leads",
    titleAr: "اعتلال تاكوتسوبو القلبي — الوصلات التشخيصية",
    leads: [
      {
        lead: "V3",
        findingEn: "Deep, diffuse symmetric T-wave inversions across precordial leads (often with QTc prolongation)",
        findingAr: "انعكاس عميق ومتماثل لموجات T في الوصلات الصدرية (غالباً مع إطالة QTc)",
        metricBadge: "Deep Diffuse TWI",
        metricKey: "qtc",
        cyclePath: W_DEEP_TWI,
        annotations: [
          { x: 152, y: 14, targetX: 155, targetY: 70, label: "Deep Sym TWI", tone: "rose" },
        ],
      },
    ],
  },

  // --- Electrolytes, Toxins, Temperature & Technical ---
  HYPERKALEMIA: {
    key: "HYPERKALEMIA",
    titleEn: "Hyperkalemia — Key Diagnostic Leads",
    titleAr: "ارتفاع البوتاسيوم (Hyperkalemia) — الوصلات التشخيصية",
    leads: [
      {
        lead: "V3",
        findingEn: "Tall, narrow-based, symmetric peaked ('tented') T waves with flattened P and widening QRS",
        findingAr: "موجات T عالية ومستدقة القمة بقاعدة ضيقة مع تسطح موجة P واتساع QRS",
        metricBadge: "Peaked T + Wide QRS",
        metricKey: "qrs",
        cyclePath: W_HYPERK_T,
        annotations: [
          { x: 156, y: 14, targetX: 161, targetY: 24, label: "Tented Peaked T", tone: "rose" },
        ],
      },
    ],
  },

  HYPOKALEMIA: {
    key: "HYPOKALEMIA",
    titleEn: "Hypokalemia — Key Diagnostic Lead",
    titleAr: "نقص البوتاسيوم (Hypokalemia) — الشريط التشخيصي",
    leads: [
      {
        lead: "V3",
        findingEn: "Flattened T wave, mild ST depression, and prominent U wave mimicking QT prolongation (QU interval)",
        findingAr: "تسطح موجة T مع ظهور موجة U بارزة بعدها تعطي انطباعاً كاذباً بإطالة QT",
        metricBadge: "Flat T + U Wave",
        cyclePath: W_HYPOK_U,
        annotations: [
          { x: 156, y: 14, targetX: 168, targetY: 45, label: "Prominent U Wave", tone: "amber" },
        ],
      },
    ],
  },

  HYPOTHERMIA_OSBORN: {
    key: "HYPOTHERMIA_OSBORN",
    titleEn: "Hypothermia (Osborn J-Wave) — Key Diagnostic Lead",
    titleAr: "انخفاض الحرارة (موجة أوزبورن J) — الشريط التشخيصي",
    leads: [
      {
        lead: "V4",
        findingEn: "Distinct positive deflection at the J-point (Osborn wave) accompanied by bradycardia",
        findingAr: "نتوء موجب مميز عند نقطة J (موجة Osborn) مصحوب ببطء في ضربات القلب",
        metricBadge: "Osborn J-Wave",
        metricKey: "hr",
        cyclePath: W_OSBORN,
        annotations: [
          { x: 152, y: 14, targetX: 141, targetY: 41, label: "Osborn J-Wave", tone: "sky" },
        ],
      },
    ],
  },

  TCA_SODIUM_BLOCKADE: {
    key: "TCA_SODIUM_BLOCKADE",
    titleEn: "Sodium-Channel Blocker / TCA Toxicity — Key Leads",
    titleAr: "تسمم حاصرات الصوديوم / TCA — الوصلات التشخيصية",
    leads: [
      {
        lead: "aVR",
        findingEn: "Prominent terminal R wave in aVR (>3 mm; R/S >0.7) predicting seizures & ventricular arrhythmias",
        findingAr: "موجة R نهائية بارزة في aVR (>3 مم) تنذر بخطر التشنجات واضطراب النظم البطيني",
        metricBadge: "aVR R > 3 mm",
        cyclePath: W_TCA_AVR,
        annotations: [
          { x: 150, y: 14, targetX: 131, targetY: 38, label: "Terminal R_aVR", tone: "rose" },
        ],
      },
      {
        lead: "Lead II",
        findingEn: "Widened QRS (>100 ms) with sinus tachycardia — give IV sodium bicarbonate if QRS >100 ms",
        findingAr: "اتساع QRS (>100ms) مع تسارع جيبي — مؤشر لإعطاء بيكربونات الصوديوم الوريدية",
        metricBadge: "QRS > 100 ms",
        metricKey: "qrs",
        cyclePath: W_IVCD,
        annotations: [
          { x: 150, y: 14, targetX: 135, targetY: 28, label: "Wide QRS", tone: "rose" },
        ],
      },
    ],
  },

  DIGITALIS_EFFECT: {
    key: "DIGITALIS_EFFECT",
    titleEn: "Digitalis Effect — Key Diagnostic Lead",
    titleAr: "تأثير الديجوكسين (Digitalis Effect) — الشريط التشخيصي",
    leads: [
      {
        lead: "V5",
        findingEn: "Scooped downsloping ('Salvador Dali') ST depression with shortened QT — reflects digoxin use, not necessarily toxicity",
        findingAr: "انخفاض ST مقعر بشكل الملعقة مع قصر QT — يعكس استخدام الديجوكسين ولا يعني وحده تسمماً",
        metricBadge: "Scooped ST",
        cyclePath: W_DIGOXIN,
        annotations: [
          { x: 154, y: 14, targetX: 152, targetY: 62, label: "Scooped ST", tone: "sky" },
        ],
      },
    ],
  },

  DEXTROCARDIA_LEAD_REVERSAL: {
    key: "DEXTROCARDIA_LEAD_REVERSAL",
    titleEn: "RA–LA Limb Lead Reversal vs Dextrocardia — Key Leads",
    titleAr: "تبديل وصلات الأطراف مقابل انعكاس القلب — الوصلات التشخيصية",
    leads: [
      {
        lead: "Lead I",
        findingEn: "Globally inverted P, QRS, and T waves in Lead I — repeat ECG after verifying limb electrodes",
        findingAr: "انعكاس كامل لموجات P و QRS و T في Lead I — أعد التخطيط بعد التأكد من أماكن الوصلات",
        metricBadge: "Inverted Lead I",
        cyclePath: W_LEAD_REV_I,
        annotations: [
          { x: 150, y: 14, targetX: 132, targetY: 80, label: "Inverted P–QRS–T", tone: "amber" },
        ],
      },
      {
        lead: "aVR",
        findingEn: "Unexpectedly upright P, QRS, and T waves in aVR (mirror image of Lead I)",
        findingAr: "موجات P و QRS و T موجبة بشكل غير طبيعي في aVR",
        metricBadge: "Upright aVR",
        cyclePath: W_LEAD_REV_AVR,
        annotations: [
          { x: 150, y: 14, targetX: 132, targetY: 26, label: "Upright aVR", tone: "amber" },
        ],
      },
    ],
  },
  HYPERACUTE_T_WAVES: {
    key: "HYPERACUTE_T_WAVES",
    titleEn: "Hyperacute T-Waves (Earliest OMI Phase)",
    titleAr: "موجات T فائقة الحدة (أبكر مرحلة لانسداد الشريان التاجي OMI)",
    guidelineTag: "2022 ACC STEMI Equivalent",
    omiPearlEn: "Broad, bulky, symmetrical T-waves disproportionately large vs QRS signal maximum salvageable myocardium (high Anderson-Wilkins acuity) BEFORE classic ST elevation appears. Initial hs-TnI is negative in 14.4% of OMI (26.4% if <2h) — repeat serial ECGs every 10–15 min.",
    omiPearlAr: "موجات T عريضة وضخمة ومتماثلة مقارنة بـ QRS تعني أعلى نسبة عضلة قلب قابلة للإنقاذ قبل ظهور ارتفاع ST التقليدي. التروبونين الأولي يكون سلبياً في 14.4% من حالات OMI (و26.4% خلال أول ساعتين) — لا تؤخر القسطرة وأعد التخطيط كل 10–15 دقيقة.",
    leads: [
      {
        lead: "V2 / V3",
        findingEn: "Broad-based, tall, symmetrical 'bulky' T-waves exceeding QRS area with straight/convex ST takeoff — earliest sign of acute LAD occlusion (OMI).",
        findingAr: "موجات T عريضة القاعدة وعالية ومتماثلة أكبر من مساحة QRS مع صعود مستقيم لقطعة ST — أبكر علامة لانسداد شريان LAD الحاد.",
        metricBadge: "Bulky Sym. T > QRS",
        cyclePath: "l 7 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -22 l 4 24 l 3 -5 c 8 -2 14 -34 26 -34 c 12 0 16 34 24 34 l 13 0",
        annotations: [
          { x: 64, y: 12, targetX: 63, targetY: 20, label: "Bulky Hyperacute T", tone: "rose" },
          { x: 164, y: 12, targetX: 163, targetY: 20, label: "High Acuity OMI", tone: "amber" },
        ],
      },
      {
        lead: "III / aVF",
        findingEn: "Subtle reciprocal ST depression or flattened/inverted T-waves in opposite territory often confirm true OMI over benign early repolarization.",
        findingAr: "انخفاض ST انعكاسي بسيط أو تسطّح T في الجدار المقابل يؤكد انسداد الشريان ويفرّقه عن إعادة الاستقطاب المبكر الحميد.",
        metricBadge: "Reciprocal STD",
        cyclePath: "l 8 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -24 l 4 28 l 3 5 l 14 2 q 10 7 20 -7 l 28 0",
        annotations: [
          { x: 58, y: 74, targetX: 46, targetY: 61, label: "Reciprocal STD", tone: "amber" },
        ],
      },
    ],
  },
  SOUTH_AFRICAN_FLAG: {
    key: "SOUTH_AFRICAN_FLAG",
    titleEn: "South African Flag Sign (High Lateral / D1 OMI)",
    titleAr: "علامة علم جنوب أفريقيا (انسداد الشريان القطري D1 / الجانبي العلوي)",
    guidelineTag: "2022 ACC OMI Pattern",
    omiPearlEn: "Classic occlusion of the first diagonal branch (D1) of the LAD: STE in I, aVL, and V2 with deep reciprocal STD in Lead III. Often missed because I/aVL and V2 are non-contiguous on standard 12-lead paper!",
    omiPearlAr: "انسداد كلاسيكي للفرع القطري الأول (D1) من LAD: ارتفاع ST في I و aVL و V2 مع انخفاض انعكاسي عميق في III. كثيراً ما يفوت الأطباء لأن الليدات غير متجاورة على الورقة!",
    leads: [
      {
        lead: "aVL / I",
        findingEn: "Subtle or prominent ST elevation in high lateral leads (aVL & I) — even 0.5–1.0 mm STE in aVL with reciprocal STD in III signals acute D1/LCx occlusion.",
        findingAr: "ارتفاع ST في القطبين الجانبيين العلويين (aVL و I) — حتى 0.5–1 ملم مع انخفاض III يعني انسداد حاد في D1 أو LCx.",
        metricBadge: "STE aVL + I",
        cyclePath: "l 7 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -26 l 3 16 c 8 -6 18 -14 28 -4 q 6 8 11 11 l 28 0",
        annotations: [
          { x: 56, y: 14, targetX: 48, targetY: 36, label: "High Lateral STE", tone: "rose" },
        ],
      },
      {
        lead: "V2",
        findingEn: "Concomitant ST elevation / hyperacute T-wave in V2 (often spared in V3–V6), completing the 'South African Flag' diagonal pattern.",
        findingAr: "ارتفاع ST أو موجة T حادة في V2 (مع سلامة V3–V6 غالباً)، وهو ما يكمل نمط علم جنوب أفريقيا.",
        metricBadge: "Isolated V2 STE",
        cyclePath: "l 7 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -24 l 3 14 c 8 -7 18 -16 28 -5 q 6 9 11 12 l 28 0",
        annotations: [
          { x: 155, y: 14, targetX: 148, targetY: 35, label: "V2 STE (D1 Branch)", tone: "rose" },
        ],
      },
      {
        lead: "III",
        findingEn: "Marked reciprocal ST depression in Lead III — the mirror-image anchor confirming true high lateral OMI.",
        findingAr: "انخفاض ST انعكاسي واضح في القطب III — الدليل المرآتي القاطع على انسداد الجدار الجانبي العلوي.",
        metricBadge: "Reciprocal STD III",
        cyclePath: "l 8 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -20 l 4 28 l 3 6 l 15 2 q 10 8 20 -11 l 27 0",
        annotations: [
          { x: 56, y: 74, targetX: 46, targetY: 65, label: "Reciprocal STD", tone: "amber" },
        ],
      },
    ],
  },
  ASLANGER_PATTERN: {
    key: "ASLANGER_PATTERN",
    titleEn: "Aslanger Pattern (Inferior OMI + Multivessel CAD)",
    titleAr: "نمط أسلانجر (احتشاء سفلي OMI مع ضيق متعدد الشرايين)",
    guidelineTag: "High-Risk OMI Equivalent",
    omiPearlEn: "Aslanger's Pattern: (1) STE isolated to Lead III only (not II/aVF), (2) STD in V4–V6 with positive terminal T-wave, and (3) ST in V1 > ST in V2. Identifies acute inferior OMI superimposed on severe multivessel disease with high mortality!",
    omiPearlAr: "نمط أسلانجر: (1) ارتفاع ST في III فقط، (2) انخفاض ST في V4–V6 مع T موجبة، (3) ارتفاع ST في V1 أكبر من V2. يشخص احتشاء سفلي حاد فوق ضيق متعدد الشرايين بمعدل وفيات مرتفع!",
    leads: [
      {
        lead: "III",
        findingEn: "Isolated ST elevation in Lead III ONLY (Leads II & aVF pulled down by concomitant subendocardial ischemia).",
        findingAr: "ارتفاع ST معزول في القطب III فقط (بينما ينسحب II و aVF للأسفل بسبب نقص التروية المتزامن).",
        metricBadge: "Isolated STE III",
        cyclePath: "l 7 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -24 l 3 15 c 8 -6 17 -13 27 -4 q 6 7 11 10 l 29 0",
        annotations: [
          { x: 56, y: 14, targetX: 48, targetY: 38, label: "Isolated STE (III)", tone: "rose" },
        ],
      },
      {
        lead: "V4–V6",
        findingEn: "Concomitant ST depression in V4–V6 with positive/upright terminal T-wave (diffuse subendocardial ischemia).",
        findingAr: "انخفاض ST متزامن في V4–V6 مع نهاية موجة T موجبة (نقص تروية تحت الشغاف متعدد الشرايين).",
        metricBadge: "STD V4-V6 + Pos T",
        cyclePath: "l 8 0 q 5 -5 10 0 l 7 0 l 2 3 l 4 -26 l 4 32 l 3 6 l 12 0 q 10 -15 22 -6 l 28 0",
        annotations: [
          { x: 56, y: 74, targetX: 44, targetY: 64, label: "STD + Pos T", tone: "amber" },
        ],
      },
    ],
  },
  RBBB_LAFB_PROXIMAL_LAD_OMI: {
    key: "RBBB_LAFB_PROXIMAL_LAD_OMI",
    titleEn: "Acute RBBB + LAFB in Proximal LAD / LMCA OMI",
    titleAr: "حصار غصن أيمن حاد + LAFB (انسداد LAD القريب / الشريان الرئيسي)",
    guidelineTag: "Widimsky High-Risk OMI",
    omiPearlEn: "Widimsky et al. (Eur Heart J): Acute RBBB + LAFB in AMI carries 18.8% in-hospital mortality and highest VF/cardiogenic shock risk. RBBB hides the J-point — look for concordant anterior STE in V1–V4 and activate cath lab emergently!",
    omiPearlAr: "دراسة Widimsky: ظهور RBBB + LAFB حاد مع ألم الصدر يحمل معدل وفيات 18.8% وخطورة قصوى للرجفان البطيني والصدمة القلبية. الـ RBBB يخفي نقطة J — ابحث عن ارتفاع ST أمامي وفعّل القسطرة فوراً!",
    leads: [
      {
        lead: "V1 / V2",
        findingEn: "Wide rsR' (RBBB) with abnormal concordant ST elevation masking the J-point in V1–V3 — proximal LAD occlusion before the first septal perforator.",
        findingAr: "مركب rsR' عريض (RBBB) مع ارتفاع ST أمامي يخفي نقطة J في V1–V3 — انسداد LAD قبل الفرع الحاجزي الأول.",
        metricBadge: "RBBB + Anterior STE",
        cyclePath: "l 6 0 q 5 -5 10 0 l 6 0 l 3 -14 l 4 18 l 5 -30 l 5 16 c 8 -6 16 -12 24 -2 q 6 8 10 12 l 27 0",
        annotations: [
          { x: 54, y: 12, targetX: 46, targetY: 32, label: "STE Masked by RBBB", tone: "rose" },
        ],
      },
      {
        lead: "II / aVF",
        findingEn: "Deep S-waves (Left Axis Deviation < -45° = LAFB) paired with RBBB = acute bifascicular block from massive septal ischemia.",
        findingAr: "موجات S عميقة (انحراف محور أيسر = LAFB) مع RBBB تعني حصار ثنائي الحزمة حاد بسبب احتشاء حاجزي واسع.",
        metricBadge: "LAFB (LAD < -45°)",
        cyclePath: "l 8 0 q 5 -5 10 0 l 7 0 l 3 -10 l 5 34 l 4 -24 l 12 0 q 10 -8 20 0 l 31 0",
        annotations: [
          { x: 54, y: 74, targetX: 33, targetY: 74, label: "Deep S (LAFB)", tone: "amber" },
        ],
      },
    ],
  },
  LIMB_LA_RA_REVERSAL: {
    key: "LIMB_LA_RA_REVERSAL",
    titleEn: "LA–RA Limb Lead Reversal vs True Dextrocardia",
    titleAr: "تبديل أقطاب الذراعين (LA–RA) مقارنة بالديكستروكارديا الحقيقية",
    guidelineTag: "Lead Placement Guard",
    omiPearlEn: "Golden differentiation rule: Both LA–RA arm swap and Dextrocardia show inverted Lead I + positive aVR. Check V5–V6: normal upright R-wave in V5–V6 = LA–RA arm swap (repeat ECG); diminishing/negative V5–V6 = True Dextrocardia (repeat with V3R–V6R)!",
    omiPearlAr: "القاعدة الذهبية للتفريق: كلاهما يُظهر انقلاب القطب I وإيجابية aVR. افحص V5–V6: إذا كانت موجبة طبيعية = تبديل أقطاب الذراعين (أعد التخطيط)؛ وإذا كانت سالبة متناقصة = ديكستروكارديا حقيقية (أعد التخطيط بـ V3R–V6R)!",
    leads: [
      {
        lead: "Lead I",
        findingEn: "Globally inverted P, QRS, and T waves in Lead I (mirror image) — red flag for LA–RA arm electrode reversal.",
        findingAr: "انقلاب كامل لموجات P و QRS و T في القطب I — علامة تحذير لتبديل قطبي الذراع اليمنى واليسرى.",
        metricBadge: "Inverted I (Swap)",
        cyclePath: "l 8 0 q 5 6 10 0 l 8 0 l 2 -4 l 4 28 l 4 -32 l 3 8 l 10 0 q 11 10 22 0 l 29 0",
        annotations: [
          { x: 52, y: 74, targetX: 32, targetY: 74, label: "Global Inverted I", tone: "rose" },
        ],
      },
      {
        lead: "V5 / V6",
        findingEn: "Preserved normal upright R-wave progression in V5–V6 proves LA–RA arm swap (and rules out true Dextrocardia!).",
        findingAr: "بقاء موجات R موجبة طبيعية في V5–V6 يثبت تبديل أقطاب الذراعين وينفي الديكستروكارديا الحقيقية.",
        metricBadge: "Normal Upright V6",
        cyclePath: "l 8 0 q 5 -6 10 0 l 8 0 l 2 4 l 4 -30 l 4 35 l 3 -9 l 10 0 q 11 -11 22 0 l 29 0",
        annotations: [
          { x: 56, y: 14, targetX: 32, targetY: 26, label: "Upright V6 = Arm Swap", tone: "sky" },
        ],
      },
    ],
  },
};

// ============================================================================
// Smart Canonical Code Resolver (Covers ALL 84 Engine & View Codes)
// ============================================================================
function resolveProfile(
  primaryCode?: string | null,
  primaryLabel?: string | null,
  measurements?: KeyLeadsMeasurements | null
): DiagnosisReferenceProfile | null {
  const c = (primaryCode || "").trim().toUpperCase();
  if (!c || c === "INSUFFICIENT_DATA" || c === "ARTIFACT_LEAD_FAULT") return null;

  // Direct match
  if (PROFILES[c]) return PROFILES[c];

  // Explicit alias map covering every code in FULL_MED_TITLES & ecgHybridEngine
  const ALIAS: Record<string, string> = {
    NO_ABNORMALITY_IN_ASSESSED_PARAMETERS: "NORMAL_SINUS_RHYTHM",
    NSR: "NORMAL_SINUS_RHYTHM",
    VENTRICULAR_ECTOPY: "PVC_VENTRICULAR_ECTOPY",
    PVC: "PVC_VENTRICULAR_ECTOPY",
    PVCS: "PVC_VENTRICULAR_ECTOPY",
    PVC_ECTOPY: "PVC_VENTRICULAR_ECTOPY",
    ATRIAL_ECTOPY: "PAC_ATRIAL_ECTOPY",
    PAC: "PAC_ATRIAL_ECTOPY",
    PAC_ECTOPY: "PAC_ATRIAL_ECTOPY",
    BRADYCARDIA: "SINUS_BRADYCARDIA",
    MARKED_BRADYCARDIA: "SINUS_BRADYCARDIA",
    TACHYCARDIA_UNSPECIFIED: "SINUS_TACHYCARDIA",
    SVT_NARROW: "SVT_TACHYCARDIA",
    SVT: "SVT_TACHYCARDIA",
    MAT: "SINUS_TACHYCARDIA",
    AFIB: "ATRIAL_FIBRILLATION",
    AFLUTTER: "ATRIAL_FLUTTER",
    VT_MONOMORPHIC: "VENTRICULAR_TACHYCARDIA",
    VF_OR_ASYSTOLE: "VF_OR_POLYMORPHIC_VT",
    STEMI: "ANTERIOR_SEPTAL_MI",
    STEMI_ANTERIOR: "ANTERIOR_SEPTAL_MI",
    STEMI_INFERIOR: "INFERIOR_POSTERIOR_MI",
    STEMI_LATERAL: "LATERAL_MI",
    POSTERIOR_MI: "POSTERIOR_STEMI",
    OLD_MI: "NSTEMI_ISCHEMIA",
    PACEMAKER_DEMAND_INHIBITION: "PACEMAKER_RHYTHM",
    MOBITZ_TYPE_1_WENCKEBACH: "MOBITZ_I_AV_BLOCK",
    VAGAL_AV_BLOCK_BENIGN: "MOBITZ_I_AV_BLOCK",
    MOBITZ_TYPE_2_AV_BLOCK: "MOBITZ_II_AV_BLOCK",
    HIGH_GRADE_AV_BLOCK: "MOBITZ_II_AV_BLOCK",
    HIGH_GRADE_OR_2_TO_1_AV_BLOCK: "MOBITZ_II_AV_BLOCK",
    THIRD_DEGREE_COMPLETE_AV_BLOCK: "COMPLETE_HEART_BLOCK",
    ILBBB: "LBBB",
    IRBBB: "RBBB",
    FASCICULAR_BLOCK: "LAFB",
    LPFB: "LAFB",
    BIFASCICULAR_BLOCK: "RBBB",
    TRIFASCICULAR_BLOCK_PATTERN: "RBBB",
    LVH_STRAIN: "LVH",
    HCM_PATTERN: "LVH",
    PRE_EXCITED_AFIB: "WPW_PATTERN",
    PREEXCITED_AF: "WPW_PATTERN",
    LONG_QT_CRITICAL: "LONG_QT",
    BRUGADA_PATTERN_DRUG_INDUCED: "BRUGADA_TYPE_1",
    PULMONARY_EMBOLISM_S1Q3T3: "PULMONARY_EMBOLISM",
    HYPERKALEMIA_SEVERE: "HYPERKALEMIA",
    TCA_TOXICITY: "TCA_SODIUM_BLOCKADE",
    LEAD_REVERSAL_RA_LA: "LIMB_LA_RA_REVERSAL",
    LIMB_LA_RA_REVERSAL: "LIMB_LA_RA_REVERSAL",
    LIMB_RA_LL_REVERSAL: "LIMB_LA_RA_REVERSAL",
    HYPERACUTE_T_WAVES: "HYPERACUTE_T_WAVES",
    SUBTLE_OMI: "HYPERACUTE_T_WAVES",
    SOUTH_AFRICAN_FLAG: "SOUTH_AFRICAN_FLAG",
    HIGH_LATERAL_OMI: "SOUTH_AFRICAN_FLAG",
    ASLANGER_PATTERN: "ASLANGER_PATTERN",
    RBBB_LAFB_PROXIMAL_LAD_OMI: "RBBB_LAFB_PROXIMAL_LAD_OMI",
    RBBB_LAFB_OMI: "RBBB_LAFB_PROXIMAL_LAD_OMI",
  };
  if (ALIAS[c] && PROFILES[ALIAS[c]]) return PROFILES[ALIAS[c]];

  // Smart substring heuristics so newly added backend codes still match accurately
  if (c.includes("BIGEMINY")) return PROFILES.PVC_BIGEMINY;
  if (c.includes("PVC") || c.includes("VENTRICULAR_ECTOP")) return PROFILES.PVC_VENTRICULAR_ECTOPY;
  if (c.includes("PAC") || c.includes("ATRIAL_ECTOP")) return PROFILES.PAC_ATRIAL_ECTOPY;
  if (c.includes("PACED") || c.includes("PACEMAKER")) return PROFILES.PACEMAKER_RHYTHM;
  if (c.includes("INFERIOR")) return PROFILES.INFERIOR_POSTERIOR_MI;
  if (c.includes("LATERAL")) return PROFILES.LATERAL_MI;
  if (c.includes("POSTERIOR")) return PROFILES.POSTERIOR_STEMI;
  if (c.includes("STEMI") || c.includes("ANTERIOR")) return PROFILES.ANTERIOR_SEPTAL_MI;
  if (c.includes("NSTEMI") || c.includes("ISCHEM")) return PROFILES.NSTEMI_ISCHEMIA;
  if (c.includes("WELLENS")) return PROFILES.WELLENS_SYNDROME;
  if (c.includes("WINTER")) return PROFILES.DE_WINTER_T_WAVES;
  if (c.includes("SGARBOSSA")) return PROFILES.SGARBOSSA_POSITIVE;
  if (c.includes("VF_OR_POLYMORPHIC") || c.includes("VENTRICULAR_FIBRILLATION") || c === "VFIB" || c === "VF" || c === "TORSADES_OR_VF") return PROFILES.VF_OR_POLYMORPHIC_VT;
  if (c.includes("ASYSTOLE") || c.includes("SINUS_ARREST")) return PROFILES.ASYSTOLE_OR_SINUS_ARREST;
  if (c.includes("AFIB") || c.includes("ATRIAL_FIBRILLATION") || c.includes("FIBRILLATION")) return PROFILES.ATRIAL_FIBRILLATION;
  if (c.includes("FLUTTER")) return PROFILES.ATRIAL_FLUTTER;
  if (c.includes("TORSADES")) return PROFILES.TORSADES_DE_POINTES;
  if (c.includes("VENTRICULAR_TACH") || c.startsWith("VT")) return PROFILES.VENTRICULAR_TACHYCARDIA;
  if (c.includes("SVT")) return PROFILES.SVT_TACHYCARDIA;
  if (c.includes("COMPLETE") || c.includes("THIRD_DEGREE")) return PROFILES.COMPLETE_HEART_BLOCK;
  if (c.includes("MOBITZ_II") || c.includes("MOBITZ_TYPE_2")) return PROFILES.MOBITZ_II_AV_BLOCK;
  if (c.includes("MOBITZ") || c.includes("WENCKEBACH")) return PROFILES.MOBITZ_I_AV_BLOCK;
  if (c.includes("FIRST_DEGREE")) return PROFILES.FIRST_DEGREE_AV_BLOCK;
  if (c.includes("LBBB")) return PROFILES.LBBB;
  if (c.includes("RBBB")) return PROFILES.RBBB;
  if (c.includes("LAFB") || c.includes("LPFB") || c.includes("FASCICULAR")) return PROFILES.LAFB;
  if (c.includes("IVCD")) return PROFILES.IVCD;
  if (c.includes("LVH") || c.includes("HCM")) return PROFILES.LVH;
  if (c.includes("RVH")) return PROFILES.RVH;
  if (c.includes("WPW") || c.includes("PRE_EXCIT")) return PROFILES.WPW_PATTERN;
  if (c.includes("LONG_QT") || c.includes("QT_PROLONG")) return PROFILES.LONG_QT;
  if (c.includes("SHORT_QT")) return PROFILES.SHORT_QT;
  if (c.includes("BRUGADA")) return PROFILES.BRUGADA_TYPE_1;
  if (c.includes("PERICARD")) return PROFILES.ACUTE_PERICARDITIS;
  if (c.includes("HYPERK")) return PROFILES.HYPERKALEMIA;
  if (c.includes("HYPOK")) return PROFILES.HYPOKALEMIA;
  if (c.includes("EMBOLISM") || c.includes("S1Q3T3")) return PROFILES.PULMONARY_EMBOLISM;
  if (c.includes("TAMPONADE") || c.includes("LOW_VOLT")) return PROFILES.CARDIAC_TAMPONADE_SUSPECTED;
  if (c.includes("BRADY")) return PROFILES.SINUS_BRADYCARDIA;
  if (c.includes("TACHY")) return PROFILES.SINUS_TACHYCARDIA;

  // NEVER fall back to "Normal Sinus Rhythm" for an unrecognized abnormal code!
  const hr = measurements?.hr_bpm;
  const qrs = measurements?.qrs_ms;
  const wide = typeof qrs === "number" && qrs >= 120;
  const label = primaryLabel || primaryCode || "ECG Finding";
  return {
    key: c,
    titleEn: `${label} — Key Rhythm Reference`,
    titleAr: `${label} — الشريط المرجعي للحالة`,
    leads: [
      {
        lead: "Lead II",
        findingEn: `Correlate rhythm morphology and intervals directly against the 12-lead ECG${
          typeof hr === "number" ? ` (measured HR ${Math.round(hr)} bpm)` : ""
        }`,
        findingAr: `قارن شكل الموجات والمسافات مباشرة مع التخطيط الأصلي${
          typeof hr === "number" ? ` (النبض المقاس ${Math.round(hr)}/دقيقة)` : ""
        }`,
        metricBadge: wide ? `QRS ${Math.round(qrs!)} ms` : typeof hr === "number" ? `HR ${Math.round(hr)} bpm` : "12-Lead Review",
        cyclePath: wide ? W_IVCD : typeof hr === "number" && hr < 60 ? W_BRADY : typeof hr === "number" && hr > 100 ? W_TACHY : W_NSR,
        annotations: [
          {
            x: 150,
            y: 14,
            targetX: 132,
            targetY: 26,
            label: wide ? "Wide QRS" : "Verify Morphology",
            tone: "amber",
          },
        ],
      },
    ],
  };
}

function formatSmartBadge(panel: KeyLeadPanelSpec, m?: KeyLeadsMeasurements | null): string {
  if (!m || !panel.metricKey) return panel.metricBadge;
  if (panel.metricKey === "hr" && typeof m.hr_bpm === "number" && m.hr_bpm > 0) {
    return `HR ${Math.round(m.hr_bpm)} bpm`;
  }
  if (panel.metricKey === "pr" && typeof m.pr_ms === "number" && m.pr_ms > 0) {
    return `PR ${Math.round(m.pr_ms)} ms`;
  }
  if (panel.metricKey === "qrs" && typeof m.qrs_ms === "number" && m.qrs_ms > 0) {
    return `QRS ${Math.round(m.qrs_ms)} ms`;
  }
  if (panel.metricKey === "qtc" && typeof m.qtc_ms === "number" && m.qtc_ms > 0) {
    return `QTc ${Math.round(m.qtc_ms)} ms`;
  }
  if (panel.metricKey === "axis" && typeof m.axis_deg === "number") {
    return `Axis ${m.axis_deg > 0 ? `+${Math.round(m.axis_deg)}` : Math.round(m.axis_deg)}°`;
  }
  return panel.metricBadge;
}

/** Anti-collision placement for annotation pills so labels never overlap */
function layoutAnnotations(annotations: KeyLeadAnnotation[]) {
  const placed = annotations
    .slice(0, 3)
    .map((a) => {
      const boxW = Math.max(46, a.label.length * 4.9 + 12);
      const cx = Math.max(boxW / 2 + 3, Math.min(297 - boxW / 2, a.x));
      return { ...a, boxW, cx };
    })
    .sort((a, b) => a.cx - b.cx);

  for (let i = 1; i < placed.length; i++) {
    const prev = placed[i - 1];
    const curr = placed[i];
    const minGap = (prev.boxW + curr.boxW) / 2 + 6;
    if (curr.cx - prev.cx < minGap) {
      curr.cx = Math.min(297 - curr.boxW / 2, prev.cx + minGap);
    }
  }
  return placed;
}

const TONE_STYLES: Record<string, { bg: string; stroke: string; text: string }> = {
  rose: { bg: "#9f1239", stroke: "#f43f5e", text: "#fff1f2" },
  amber: { bg: "#92400e", stroke: "#f59e0b", text: "#fef3c7" },
  sky: { bg: "#075985", stroke: "#0ea5e9", text: "#e0f2fe" },
  slate: { bg: "#1e293b", stroke: "#475569", text: "#f8fafc" },
};

function urgencyContainerStyle(urgency: string | null | undefined, isLight: boolean) {
  const u = (urgency || "").toUpperCase();
  if (u === "CRITICAL") {
    return isLight
      ? {
          outer: "bg-rose-50/80 border-rose-300/80 text-slate-900",
          panel: "bg-white/95 border-rose-200/80",
          accent: "text-rose-600",
        }
      : {
          outer: "bg-[#1c0c10]/92 border-rose-500/35 text-slate-100",
          panel: "bg-[#261116]/90 border-rose-500/22",
          accent: "text-sky-400",
        };
  }
  if (u === "URGENT") {
    return isLight
      ? {
          outer: "bg-orange-50/80 border-orange-300/80 text-slate-900",
          panel: "bg-white/95 border-orange-200/80",
          accent: "text-orange-600",
        }
      : {
          outer: "bg-[#1c130a]/92 border-orange-400/35 text-slate-100",
          panel: "bg-[#261a0e]/90 border-orange-400/22",
          accent: "text-orange-400",
        };
  }
  if (u === "ABNORMAL") {
    return isLight
      ? {
          outer: "bg-yellow-50/80 border-yellow-300/80 text-slate-900",
          panel: "bg-white/95 border-yellow-200/80",
          accent: "text-yellow-700",
        }
      : {
          outer: "bg-[#19160b]/92 border-yellow-400/35 text-slate-100",
          panel: "bg-[#221e0f]/90 border-yellow-400/22",
          accent: "text-yellow-300",
        };
  }
  if (u === "NORMAL") {
    return isLight
      ? {
          outer: "bg-emerald-50/80 border-emerald-300/80 text-slate-900",
          panel: "bg-white/95 border-emerald-200/80",
          accent: "text-emerald-600",
        }
      : {
          outer: "bg-[#0b1815]/92 border-emerald-500/30 text-slate-100",
          panel: "bg-[#0f211c]/90 border-emerald-500/20",
          accent: "text-emerald-400",
        };
  }
  return isLight
    ? {
        outer: "bg-slate-50/90 border-slate-200 text-slate-900",
        panel: "bg-white border-slate-200",
        accent: "text-sky-600",
      }
    : {
        outer: "bg-[#0e1525]/92 border-slate-800/90 text-slate-100",
        panel: "bg-[#121a2d]/90 border-slate-800/80",
        accent: "text-sky-400",
      };
}

interface SingleLeadGuide {
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
}

function getSingleLeadExplanation(leadLabel: string): SingleLeadGuide {
  const s = (leadLabel || "").toUpperCase();
  if (/\bV1\b/.test(s) && /\bV2\b/.test(s)) {
    return {
      titleAr: "القطبان V1–V2 (الحاجز والجانب الأيمن)",
      titleEn: "Leads V1–V2 (Septal / Right Precordial)",
      descAr: "يقعان مباشرة فوق البطين الأيمن والأذين الأيمن والحاجز بين البطينين؛ وهما المرجع الأساسي لتقييم نشاط الأذينين، ومسار التوصيل في الحزم (RBBB/LBBB)، والقوى الكهربائية للجانب الأيمن.",
      descEn: "Positioned over the right ventricle, right atrium, and interventricular septum. Primary leads for evaluating atrial activity, bundle branch conduction, and right-sided electrical forces.",
    };
  }
  if (/\bV1\b/.test(s)) {
    return {
      titleAr: "القطب V1 (صدري أيمن / حاجزي)",
      titleEn: "Lead V1 (Right Precordial / Septal)",
      descAr: "يُوضع في الفراغ الوربي الرابع يمين عظمة القص مباشرة فوق الأذين الأيمن والبطين الأيمن؛ يتميز بإظهار موجات الأذين بوضوح (P / F) وشكل التوصيل بين البطينين وتدرّج موجة R.",
      descEn: "Placed at the 4th right intercostal space directly over the right atrium and right ventricle. Best views atrial deflections (P/F waves), septal depolarization, and bundle branch patterns.",
    };
  }
  if (/\bV2\b/.test(s)) {
    return {
      titleAr: "القطب V2 (حاجزي / أمامي)",
      titleEn: "Lead V2 (Septal / Anterior)",
      descAr: "يُوضع في الفراغ الوربي الرابع يسار عظمة القص فوق الحاجز البطيني ومخرج البطين الأيمن؛ يعكس استقطاب الحاجز والجدار الأمامي القريب وموجات إعادة الاستقطاب الصدرية اليمنى.",
      descEn: "Placed at the 4th left intercostal space over the interventricular septum and RV outflow tract. Reflects septal/anterior depolarization and right precordial ST–T morphology.",
    };
  }
  if (/\bV3\b/.test(s) && /\bV4\b/.test(s)) {
    return {
      titleAr: "القطبان V3–V4 (الجدار الأمامي)",
      titleEn: "Leads V3–V4 (Anterior Wall)",
      descAr: "يواجهان الجدار الأمامي للبطين الأيسر ويمثّلان المنطقة الانتقالية الطبيعية لتدرّج موجة R (R-wave transition) عبر الصدر وتقييم قطعة ST وموجة T الأمامية.",
      descEn: "Face the anterior wall of the left ventricle and mark the normal precordial R-wave transition zone as well as anterior ST–T repolarization.",
    };
  }
  if (/\bV3\b/.test(s)) {
    return {
      titleAr: "القطب V3 (أمامي)",
      titleEn: "Lead V3 (Anterior)",
      descAr: "يقع منتصف المسافة بين V2 و V4 فوق الجدار الأمامي للبطين الأيسر؛ يُستخدم لتقييم تدرّج موجة R الانتقالية وقطعة ST وموجة T الأمامية.",
      descEn: "Midway between V2 and V4 over the anterior left ventricular wall; tracks normal R-wave progression and anterior ST–T segments.",
    };
  }
  if (/\bV4\b/.test(s)) {
    return {
      titleAr: "القطب V4 (أمامي قمي)",
      titleEn: "Lead V4 (Anterior / Apical)",
      descAr: "يُوضع في الفراغ الوربي الخامس على خط منتصف الترقوة فوق قمة الجدار الأمامي للبطين الأيسر؛ يُظهر عادةً توازن R/S في المنطقة الانتقالية.",
      descEn: "Placed at the 5th intercostal space, mid-clavicular line over the anterior LV apex; typically shows transitional R-wave amplitude and anterior repolarization.",
    };
  }
  if (/\bV5\b/.test(s) && /\bV6\b/.test(s)) {
    return {
      titleAr: "القطبان V5–V6 (الجانبي السفلي)",
      titleEn: "Leads V5–V6 (Low Lateral)",
      descAr: "يُوضعان على الجانب الأيسر السفلي للصدر فوق الجدار الجانبي وقمة البطين الأيسر؛ يعكسان القوة الكهربائية الرئيسية لإزالة استقطاب البطين الأيسر.",
      descEn: "Positioned over the anterolateral and apical left ventricle, capturing the main left ventricular depolarization vector and lateral repolarization.",
    };
  }
  if (/\bV5\b/.test(s)) {
    return {
      titleAr: "القطب V5 (جانبي سفلي)",
      titleEn: "Lead V5 (Low Lateral)",
      descAr: "يُوضع على الخط الإبطي الأمامي بمستوى V4 فوق الجدار الجانبي للبطين الأيسر؛ يُظهر موجة R عالية واضحة ويعكس الجهد الكهربائي للبطين الأيسر.",
      descEn: "Placed at the anterior axillary line (level of V4) over the lateral LV wall; displays prominent R-waves reflecting left ventricular voltage and lateral ST–T.",
    };
  }
  if (/\bV6\b/.test(s)) {
    return {
      titleAr: "القطب V6 (جانبي سفلي)",
      titleEn: "Lead V6 (Low Lateral)",
      descAr: "يُوضع على الخط الإبطي الأوسط بمستوى V4؛ ينظر مباشرة إلى الجدار الجانبي الأيسر للبطين الأيسر ويُكمل تقييم المحور الجانبي والجهد البطيني.",
      descEn: "Placed at the mid-axillary line (level of V4); looks directly at the lateral left ventricular wall to assess lateral depolarization and LV forces.",
    };
  }
  if (/\bAVR\b/.test(s)) {
    return {
      titleAr: "القطب aVR (التجويف العلوي الأيمن)",
      titleEn: "Lead aVR (Right Upper Cavity)",
      descAr: "ينظر إلى القلب من ناحية الكتف الأيمن بزاوية معاكسة لمسار النبضة الطبيعي (-150°)، لذا تكون موجاته سالبة في الوضع الطبيعي ويعكس التوازن الكهربائي القاعدي.",
      descEn: "Views the heart from the right shoulder (-150°) opposite normal depolarization, so its waves are normally negative and reflect basal/global electrical balance.",
    };
  }
  if (/\bAVL\b/.test(s)) {
    return {
      titleAr: "القطب aVL (جانبي علوي)",
      titleEn: "Lead aVL (High Lateral)",
      descAr: "قطب طرفي معزز ينظر إلى الجدار الجانبي العلوي للبطين الأيسر من زاوية (-30°)، ويُستخدم لتقييم المحور الكهربائي والجدار الجانبي العلوي.",
      descEn: "Augmented limb lead viewing the high lateral wall of the left ventricle at -30°, useful for frontal axis and high lateral LV assessment.",
    };
  }
  if (/\bAVF\b/.test(s)) {
    return {
      titleAr: "القطب aVF (سفلي)",
      titleEn: "Lead aVF (Inferior)",
      descAr: "قطب طرفي معزز ينظر عمودياً من الأسفل (+90°) إلى السطح السفلي (الحجابي) للبطين الأيسر، ويُعد مرجعاً أساسياً مع القطب I لتحديد المحور الكهربائي.",
      descEn: "Augmented limb lead looking vertically (+90°) at the inferior (diaphragmatic) LV surface; paired with Lead I to determine the frontal QRS axis.",
    };
  }
  if (/\bIII\b/.test(s)) {
    return {
      titleAr: "القطب III (سفلي أيمن)",
      titleEn: "Lead III (Inferior)",
      descAr: "قطب طرفي ثنائي القطب ينظر للسطح السفلي للقلب بزاوية (+120°) نحو الجانب الأيمن، ويكشف النشاط الكهربائي السفلي والقوى اليمنى السفلية.",
      descEn: "Bipolar limb lead viewing the inferior cardiac surface at +120°, sensitive to inferior LV and right-sided inferior electrical forces.",
    };
  }
  if (/\bII\b/.test(s) || s.includes("RHYTHM")) {
    return {
      titleAr: "القطب II (سفلي وشريط الإيقاع)",
      titleEn: "Lead II (Inferior & Rhythm Lead)",
      descAr: "يتماشى محوره (+60°) مع المسار الطبيعي للنبضة من العقدة الجيبية إلى قمة القلب؛ لذا يُعد أفضل قطب عام لقراءة الإيقاع، وموجة P، وفترة PR، والجدار السفلي.",
      descEn: "Aligned (+60°) with the normal SA-to-apex electrical vector, making it the standard reference lead for rhythm, P-wave morphology, PR interval, and the inferior wall.",
    };
  }
  if (/\bI\b/.test(s)) {
    return {
      titleAr: "القطب I (جانبي علوي أفقي)",
      titleEn: "Lead I (High Lateral)",
      descAr: "قطب طرفي أفقي (0°) يقيس فرق الجهد بين الذراع اليمنى واليسرى؛ يعكس الجدار الجانبي العلوي للبطين الأيسر ويُستخدم مع aVF لتحديد محور القلب.",
      descEn: "Horizontal bipolar limb lead (0°) between the right and left arms; views the high lateral LV wall and pairs with aVF to assess the electrical axis.",
    };
  }
  return {
    titleAr: `القطب ${leadLabel}`,
    titleEn: `Lead ${leadLabel}`,
    descAr: "يعرض هذا القطب زاوية كهربائية محددة لعضلة القلب لتقييم شكل الموجات (P, QRS, ST, T) وانتظام الإيقاع الكهربائي.",
    descEn: "Captures a specific electrical view of the myocardium to evaluate waveform morphology (P, QRS, ST, T) and rhythm regularity.",
  };
}

function getOmiClinicalPearl(profile: DiagnosisReferenceProfile): { tag: string; en: string; ar: string } | null {
  if (profile.omiPearlEn && profile.omiPearlAr) {
    return {
      tag: profile.guidelineTag || "OMI Clinical Pearl",
      en: profile.omiPearlEn,
      ar: profile.omiPearlAr,
    };
  }
  const MAP: Record<string, { tag: string; en: string; ar: string }> = {
    ANTERIOR_SEPTAL_MI: {
      tag: "2022 ACC / Smith OMI",
      en: "30–60% of anterior OMIs lack inferior reciprocal STD; QR waves appear in 50% within Hour 1 (still high reperfusion benefit); initial hs-TnI is negative in 14.4% (26.4% if <2h) — never delay cath.",
      ar: "30–60% من احتشاءات الجدار الأمامي لا تُظهر انخفاضاً انعكاسياً سفلياً، وتظهر موجات QR في 50% خلال أول ساعة دون تقليل فائدة القسطرة، كما يكون التروبونين الأولي سلبياً في 14.4% — لا تؤخر القسطرة.",
    },
    INFERIOR_POSTERIOR_MI: {
      tag: "2022 ACC / Smith OMI",
      en: "Always check Lead aVL for early reciprocal STD (most sensitive sign of inferior OMI), check V4R for RV involvement (avoid nitrates), and V1–V3 STD for posterior extension.",
      ar: "افحص aVL دائماً للانخفاض الانعكاسي المبكر (أدق علامة للاحتشاء السفلي)، واطلب V4R للبطين الأيمن (تجنب النيترات)، وراقب انخفاض V1–V3 للامتداد الخلفي.",
    },
    POSTERIOR_STEMI: {
      tag: "2022 ACC STEMI Equivalent",
      en: "Horizontal STD in V1–V4 with tall R-waves represents acute posterior OMI (LCx/RCA) — missed by standard STEMI criteria in ~30% of NSTEMIs, carrying double 1-year mortality (18.1% vs 9.9%) if cath is delayed.",
      ar: "انخفاض ST الأفقي في V1–V4 مع موجات R عالية يعني احتشاء خلفي حاد (LCx/RCA) — يفوت في ~30% من حالات NSTEMI ويضاعف الوفيات السنوية إذا تأخرت القسطرة.",
    },
    DE_WINTER_T_WAVES: {
      tag: "2022 ACC STEMI Equivalent",
      en: "Upsloping J-point STD (1–3 mm) in V1–V4 with tall symmetrical T-waves + mild aVR STE = acute proximal LAD occlusion (~2% of anterior MIs). Treat identically to STEMI with immediate cath!",
      ar: "انخفاض صاعد لنقطة J في V1–V4 مع موجات T عالية ومتماثلة وارتفاع بسيط في aVR = انسداد LAD قريب حاد — يُعامل كـ STEMI بقسطرة فورية!",
    },
    WELLENS_SYNDROME: {
      tag: "2022 ACC High-Risk OMI",
      en: "Biphasic (Type A) or deep symmetric inverted (Type B) T-waves in V2–V3 in a pain-free patient indicate critical proximal LAD stenosis with reperfusion — NEVER perform a stress test (high risk of massive anterior MI/VF).",
      ar: "موجات T ثنائية الطور (النوع A) أو مقلوبة عميقة متماثلة (النوع B) في V2–V3 بعد زوال الألم تعني ضيقاً حرجاً في LAD القريب — ممنوع نهائياً عمل اختبار مجهود!",
    },
    SGARBOSSA_POSITIVE: {
      tag: "Smith-Modified Sgarbossa",
      en: "In LBBB or ventricular pacing: concordant STE >= 1 mm, concordant STD >= 1 mm in V1–V3, or discordant ST/S ratio <= -0.25 (or >= 5 mm) confirms acute OMI with ~98% specificity.",
      ar: "مع LBBB أو منظم القلب: ارتفاع ST متوافق >= 1 ملم، أو انخفاض متوافق في V1–V3، أو نسبة ST/S <= -0.25 يؤكد احتشاء حاد OMI بدقة نوعية ~98%.",
    },
    LMCA_OCCLUSION: {
      tag: "2022 ACC High-Risk Pattern",
      en: "Diffuse STD (>= 6 leads) + STE in aVR (>= 0.75–1.0 mm) signals LMCA/3-vessel subendocardial ischemia or proximal LAD occlusion. Confirm clinically & avoid premature P2Y12 loading if emergent CABG is likely.",
      ar: "انخفاض ST منتشر (>= 6 أقطاب) مع ارتفاع aVR (>= 0.75–1 ملم) يشير لضيق الشريان الرئيسي أو 3 شرايين — يُفضّل التقييم الجراحي قبل تحميل P2Y12 إذا كان CABG وارداً.",
    },
    DEXTROCARDIA_LEAD_REVERSAL: {
      tag: "Lead Placement Rule",
      en: "Inverted Lead I + upright aVR: check V5–V6! Normal upright V5–V6 = LA–RA arm swap (repeat ECG); progressively negative V5–V6 = True Dextrocardia (repeat with right-sided V3R–V6R).",
      ar: "انقلاب I مع إيجابية aVR: افحص V5–V6! إذا كانت موجبة طبيعية = تبديل أقطاب الذراعين؛ وإذا كانت سالبة متناقصة = ديكستروكارديا حقيقية (أعد التخطيط بـ V3R–V6R).",
    },
    LONG_QT: {
      tag: "Bogossian / Fridericia QTc",
      en: "Use Fridericia QTc for HR < 60 or > 100 bpm, and apply Bogossian correction (QTm = QT - 0.485 x QRS) in wide QRS (LBBB/Paced) to avoid false Long-QT alerts.",
      ar: "استخدم معادلة Fridericia عند نبض < 60 أو > 100، وطبق تصحيح Bogossian مع QRS العريض لتجنب إنذارات Long-QT الكاذبة.",
    },
  };
  return MAP[profile.key] || null;
}


const CANONICAL_LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"] as const;
const CANONICAL_LEAD_MAP: Record<string, string> = {
  i: "I", ii: "II", iii: "III", avr: "aVR", avl: "aVL", avf: "aVF",
  v1: "V1", v2: "V2", v3: "V3", v4: "V4", v5: "V5", v6: "V6",
};

/** Parse concrete 12-lead names (including ranges like V1–V3 or V4-V6) from gradcamFocusRegion text. */
function extractGradCamLeads(focusRegion?: string | null): string[] {
  if (!focusRegion) return [];
  const found: string[] = [];
  const pushUnique = (ld: string) => {
    const norm = CANONICAL_LEAD_MAP[ld.toLowerCase()];
    if (norm && !found.includes(norm)) found.push(norm);
  };

  // 1) Expand precordial ranges like V1–V3, V2-V5, V4–V6
  const vRangeRe = /\bV([1-6])\s*[–—-]\s*V?([1-6])\b/gi;
  let m: RegExpExecArray | null;
  while ((m = vRangeRe.exec(focusRegion)) !== null) {
    const a = parseInt(m[1], 10);
    const b = parseInt(m[2], 10);
    if (a <= b) {
      for (let k = a; k <= b; k++) pushUnique(`V${k}`);
    }
  }

  // 2) Expand limb ranges like I–III
  if (/\bI\s*[–—-]\s*III\b/.test(focusRegion)) {
    pushUnique("I"); pushUnique("II"); pushUnique("III");
  }

  // 3) Match individual lead tokens (aVR, aVL, aVF, V1..V6, III, II, I)
  const tokenRe = /\b(aVR|aVL|aVF|V[1-6]|III|II|I)\b/g;
  while ((m = tokenRe.exec(focusRegion)) !== null) {
    pushUnique(m[1]);
  }

  return found.slice(0, 3);
}

/**
 * Keep the Key Diagnostic Leads animator 100% synchronized with the exact leads glowing
 * on the Grad-CAM heatmap above (never showing V4/V5 when Grad-CAM highlights V2/V3/aVF).
 */
function syncProfileWithGradCam(
  base: DiagnosisProfile | null,
  gradcamFocusRegion?: string | null
): { profile: DiagnosisProfile | null; syncedWithGradCam: boolean } {
  if (!base || base.leads.length === 0) return { profile: base, syncedWithGradCam: false };
  if (base.key === "NORMAL_SINUS_RHYTHM" || base.key === "SINUS_TACHYCARDIA" || base.key === "SINUS_BRADYCARDIA") {
    return { profile: base, syncedWithGradCam: false };
  }
  const gcLeads = extractGradCamLeads(gradcamFocusRegion);
  if (gcLeads.length === 0) return { profile: base, syncedWithGradCam: false };

  const normalizeLeadKey = (s: string) => {
    const first = s.split(/[\s,/–—-]+/)[0] || "";
    return CANONICAL_LEAD_MAP[first.toLowerCase()] || s.trim().toUpperCase();
  };

  // Build up to 3 synced panels matching the exact Grad-CAM highlighted leads in order
  const syncedLeads: LeadPanelSpec[] = gcLeads.map((ld, idx) => {
    const exact = base.leads.find((p) => normalizeLeadKey(p.lead) === ld);
    if (exact) return exact;
    const template = base.leads[idx % base.leads.length];
    return {
      ...template,
      lead: ld,
    };
  });

  return {
    profile: { ...base, leads: syncedLeads },
    syncedWithGradCam: true,
  };
}

export function EcgKeyLeadsAnimator({
  primaryCode,
  primaryLabel,
  measurements,
  urgency,
  gradcamFocusRegion,
  isAr,
  isLight,
}: {
  primaryCode?: string | null;
  primaryLabel?: string | null;
  measurements?: KeyLeadsMeasurements | null;
  urgency?: string | null;
  gradcamFocusRegion?: string | null;
  isAr: boolean;
  isLight: boolean;
}) {
  const { profile, syncedWithGradCam } = useMemo(() => {
    const base = resolveProfile(primaryCode, primaryLabel, measurements);
    return syncProfileWithGradCam(base, gradcamFocusRegion);
  }, [primaryCode, primaryLabel, measurements, gradcamFocusRegion]);

  // ALL Hooks MUST be called unconditionally before any early return (fixes React Hook crash!)
  const [zoomedIdx, setZoomedIdx] = useState<number | null>(null);
  const [openLeadInfoIdx, setOpenLeadInfoIdx] = useState<number | null>(null);
  const [mounted, setMounted] = useState<boolean>(false);
  const [showNormalOverlay, setShowNormalOverlay] = useState<boolean>(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setZoomedIdx(null);
  }, [profile?.key]);

  useEffect(() => {
    if (zoomedIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomedIdx(null);
      if (profile && profile.leads.length > 1) {
        if (e.key === "ArrowRight") {
          setZoomedIdx((prev) => (prev === null ? 0 : (prev + 1) % profile.leads.length));
        } else if (e.key === "ArrowLeft") {
          setZoomedIdx((prev) => (prev === null ? 0 : (prev - 1 + profile.leads.length) % profile.leads.length));
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomedIdx, profile]);

  if (!profile || profile.leads.length === 0) return null;

  const theme = urgencyContainerStyle(urgency, isLight);
  const leadCount = profile.leads.length;
  const gridCls =
    leadCount === 1
      ? "grid-cols-1 max-w-lg"
      : leadCount === 2
        ? "grid-cols-2"
        : "grid-cols-3";

  const zPanel = zoomedIdx !== null ? profile.leads[zoomedIdx] : null;
  const sweepDuration = "3.80s";
  const cardSweepDuration = "4.20s";
  const omiPearl = getOmiClinicalPearl(profile);
  const normalGhostPath = `M 0 54 ${W_NSR} ${W_NSR} ${W_NSR}`;

  const zoomedModal =
    mounted && zPanel && zoomedIdx !== null
      ? (() => {
          const zTracePath = zPanel.fullPath
            ? zPanel.fullPath
            : `M 0 54 ${zPanel.cyclePath || W_NSR} ${zPanel.cyclePath || W_NSR} ${zPanel.cyclePath || W_NSR}`;
          const zSmartBadge = formatSmartBadge(zPanel, measurements);
          const zPlacedAnn = layoutAnnotations(zPanel.annotations);

          return createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`${zPanel.lead} zoomed ECG view`}
              onClick={() => setZoomedIdx(null)}
              className="fixed inset-0 z-[9999] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-[cbModalFade_180ms_ease-out]"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className={`relative w-full max-w-4xl rounded-2xl border p-4 sm:p-5 shadow-2xl space-y-3.5 max-h-[92vh] overflow-y-auto animate-[cbModalPop_220ms_cubic-bezier(0.16,1,0.3,1)] ${
                  isLight
                    ? "bg-white border-slate-200 text-slate-900"
                    : "bg-[#0d1526] border-slate-700/80 text-slate-100"
                }`}
              >
                {/* Modal Header + Lead Tabs + Prominent Close (X) Button */}
                <div className="flex items-start sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="px-2.5 py-1 rounded-md text-xs sm:text-sm font-mono font-extrabold bg-sky-500/15 text-sky-400 border border-sky-400/35 shrink-0">
                      {zPanel.lead}
                    </span>
                    <span className="text-xs sm:text-sm font-bold truncate">
                      {isAr ? profile.titleAr : profile.titleEn}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold border ${
                        isLight
                          ? "bg-slate-100 border-slate-200 text-slate-700"
                          : "bg-black/35 border-white/15 text-slate-200"
                      }`}
                    >
                      {zSmartBadge}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setZoomedIdx(null)}
                    aria-label={isAr ? "إغلاق التكبير" : "Close zoom"}
                    title={isAr ? "إغلاق التكبير (Esc)" : "Close zoom (Esc)"}
                    className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 cursor-pointer transition ${
                      isLight
                        ? "bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700"
                        : "bg-white/10 hover:bg-white/20 border-white/20 text-white"
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Lead Switcher (only when multiple key leads) */}
                {leadCount > 1 && (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {true && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setZoomedIdx((zoomedIdx - 1 + leadCount) % leadCount)}
                        aria-label="Previous lead"
                        className={`p-1 rounded-lg border cursor-pointer transition ${
                          isLight ? "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200" : "bg-white/5 border-white/15 text-slate-200 hover:bg-white/15"
                        }`}
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      {profile.leads.map((lp, idx) => (
                        <button
                          key={lp.lead}
                          type="button"
                          onClick={() => setZoomedIdx(idx)}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold border cursor-pointer transition ${
                            idx === zoomedIdx
                              ? "bg-sky-500 text-white border-sky-400"
                              : isLight
                                ? "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200"
                                : "bg-white/5 text-slate-300 border-white/15 hover:bg-white/15"
                          }`}
                        >
                          {lp.lead}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setZoomedIdx((zoomedIdx + 1) % leadCount)}
                        aria-label="Next lead"
                        className={`p-1 rounded-lg border cursor-pointer transition ${
                          isLight ? "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200" : "bg-white/5 border-white/15 text-slate-200 hover:bg-white/15"
                        }`}
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
                )}

                {/* Large High-Clarity Animated Hospital Thermal-Paper ECG Strip */}
                <div
                  className="relative w-full aspect-[320/96] max-h-[300px] rounded-xl overflow-hidden border border-[#f2c4aa] shadow-inner"
                  style={{ backgroundColor: "#fff1e8" }}
                >
                  {/* Base Layer: Thermal Paper Grid + Baseline + 1mV Calibration */}
                  <svg
                    viewBox="-16 -4 322 94"
                    preserveAspectRatio="xMidYMid meet"
                    className="w-full h-full block"
                    aria-hidden="true"
                  >
                    <defs>
                      <pattern
                        id={`sm-grid-zoom-${zoomedIdx}-${profile.key}`}
                        width="5"
                        height="5"
                        patternUnits="userSpaceOnUse"
                      >
                        <path d="M 5 0 L 0 0 0 5" fill="none" stroke="#f6c7b1" strokeWidth="0.4" />
                      </pattern>
                      <pattern
                        id={`lg-grid-zoom-${zoomedIdx}-${profile.key}`}
                        width="25"
                        height="25"
                        patternUnits="userSpaceOnUse"
                      >
                        <rect width="25" height="25" fill={`url(#sm-grid-zoom-${zoomedIdx}-${profile.key})`} />
                        <path d="M 25 0 L 0 0 0 25" fill="none" stroke="#e9a48a" strokeWidth="0.8" />
                      </pattern>
                    </defs>

                    <rect x="-16" y="-4" width="322" height="94" fill={`url(#lg-grid-zoom-${zoomedIdx}-${profile.key})`} />
                    <line x1="-16" y1="54" x2="306" y2="54" stroke="#d98b73" strokeWidth="0.4" strokeDasharray="2 3" opacity="0.55" />

                    {/* 1 mV Standard Calibration Pulse */}
                    <path
                      d="M -14 54 L -11 54 L -11 29 L -4 29 L -4 54 L -1 54"
                      fill="none"
                      stroke="#334155"
                      strokeWidth="0.95"
                      strokeLinejoin="miter"
                    />
                    <text x="-7.5" y="62.5" fill="#64748b" fontSize="4.6" fontWeight="700" textAnchor="middle">
                      1mV
                    </text>

                    <text x="298" y="86" fill="#9a6b5a" fontSize="4.6" fontWeight="600" textAnchor="end">
                      25 mm/s • 10 mm/mV
                    </text>
                  </svg>

                  {/* Unified Sweep-Revealed Layer: ECG Waveform + Callout Labels appear strictly together */}
                  <svg
                    viewBox="-16 -4 322 94"
                    preserveAspectRatio="xMidYMid meet"
                    className="absolute inset-0 w-full h-full block pointer-events-none"
                    aria-label={`${zPanel.lead} enlarged animated ECG reference strip`}
                    style={{ animation: `cbEcgClip ${sweepDuration} linear infinite` }}
                  >
                    {Array.isArray(zPanel.spikeXs) &&
                      zPanel.spikeXs.map((sx, sIdx) => (
                        <line
                          key={sIdx}
                          x1={sx}
                          y1="26"
                          x2={sx}
                          y2="68"
                          stroke="#0284c7"
                          strokeWidth="0.9"
                          strokeDasharray="1.6 1"
                        />
                      ))}

                    {showNormalOverlay && profile.key !== "NORMAL_SINUS_RHYTHM" && (
                      <path
                        d={normalGhostPath}
                        fill="none"
                        stroke="#0284c7"
                        strokeWidth="1.05"
                        strokeDasharray="3 2"
                        opacity="0.48"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    <path
                      d={zTracePath}
                      fill="none"
                      stroke="#0f172a"
                      strokeWidth="1.45"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {zPlacedAnn.map((a, aIdx) => {
                      const st = annToneStyle(a.tone);
                      return (
                        <g key={aIdx}>
                          {a.span ? (
                            <>
                              <line x1={a.span.x1} y1={a.span.y} x2={a.span.x2} y2={a.span.y} stroke={st.line} strokeWidth="1.05" />
                              <line x1={a.span.x1} y1={a.span.y - 2.5} x2={a.span.x1} y2={a.span.y + 4.5} stroke={st.line} strokeWidth="1.0" />
                              <line x1={a.span.x2} y1={a.span.y - 2.5} x2={a.span.x2} y2={a.span.y + 4.5} stroke={st.line} strokeWidth="1.0" />
                              {a.span.x3 != null && (
                                <>
                                  <line x1={a.span.x2} y1={a.span.y} x2={a.span.x3} y2={a.span.y} stroke={st.line} strokeWidth="1.05" strokeDasharray="3 1.5" />
                                  <line x1={a.span.x3} y1={a.span.y - 2.5} x2={a.span.x3} y2={a.span.y + 4.5} stroke={st.line} strokeWidth="1.0" />
                                </>
                              )}
                              <circle cx={a.span.x1} cy={a.span.y + 4} r="1.7" fill={st.dot} stroke="#fff" strokeWidth="0.5" />
                              <circle cx={a.span.x2} cy={a.span.y + 4} r="1.7" fill={st.dot} stroke="#fff" strokeWidth="0.5" />
                              {a.span.x3 != null && <circle cx={a.span.x3} cy={a.span.y + 4} r="1.7" fill={st.dot} stroke="#fff" strokeWidth="0.5" />}
                            </>
                          ) : (
                            <>
                              <line
                                x1={a.cx}
                                y1={a.y + 6.5}
                                x2={a.targetX}
                                y2={a.targetY}
                                stroke={st.line}
                                strokeWidth="0.75"
                                strokeDasharray="1.8 1.4"
                              />
                              <circle
                                cx={a.targetX}
                                cy={a.targetY}
                                r="3.6"
                                fill="none"
                                stroke={st.dot}
                                strokeWidth="0.75"
                                opacity="0.75"
                                style={{
                                  transformOrigin: `${a.targetX}px ${a.targetY}px`,
                                  animation: "cbPulseRing 2.2s ease-out infinite",
                                }}
                              />
                              <circle
                                cx={a.targetX}
                                cy={a.targetY}
                                r="2.0"
                                fill={st.dot}
                                stroke="#fff1e8"
                                strokeWidth="0.6"
                              />
                            </>
                          )}
                          <rect
                            x={a.cx - a.w / 2}
                            y={a.y - 6.5}
                            width={a.w}
                            height="13"
                            rx="3.2"
                            fill={st.bg}
                            stroke={st.stroke}
                            strokeWidth="0.7"
                          />
                          <text
                            x={a.cx}
                            y={a.y + 2.5}
                            fill={st.text}
                            fontSize="7.0"
                            fontWeight="700"
                            textAnchor="middle"
                          >
                            {a.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>

                  {/* Pixel-Locked Oscilloscope Sweep Beam */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-7"
                    style={{
                      marginLeft: "-28px",
                      background: "linear-gradient(90deg, rgba(2,132,199,0) 0%, rgba(14,165,233,0.18) 72%, rgba(2,132,199,0.62) 96%, rgba(190,18,60,0.85) 100%)",
                      animation: `cbBeamSlide ${sweepDuration} linear infinite`,
                                          }}
                  />
                </div>

                {/* Animated Clinical Explanation Box */}
                <div
                  dir={isAr ? "rtl" : "ltr"}
                  className={`rounded-xl border p-3 sm:p-3.5 transition ${
                    isLight
                      ? "bg-slate-50 border-slate-200 text-slate-700"
                      : "bg-slate-900/75 border-slate-700/70 text-slate-200"
                  }`}
                >
                  <p className="text-xs sm:text-sm leading-relaxed font-medium">
                    {isAr ? zPanel.findingAr : zPanel.findingEn}
                  </p>
                  {omiPearl && (
                    <div
                      className={`mt-2.5 pt-2.5 border-t flex items-start gap-2 ${
                        isLight ? "border-rose-200/80 text-rose-950" : "border-rose-400/25 text-rose-100"
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-500" />
                      <div className="text-[11px] sm:text-xs leading-relaxed">
                        <span className="inline-block font-extrabold uppercase tracking-wide text-[10px] px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 border border-rose-500/30 me-1.5">
                          {omiPearl.tag}
                        </span>
                        <span>{isAr ? omiPearl.ar : omiPearl.en}</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>,
            document.body
          );
        })()
      : null;

  return (
    <div className={`rounded-2xl border p-2.5 space-y-2 ${theme.outer}`}>
      {/* Inline Keyframes for Live Oscilloscope Sweep & Feature Spotlight */}
      <style>{`
        @keyframes cbEcgClip {
          0% { clip-path: inset(0 100% 0 0); -webkit-clip-path: inset(0 100% 0 0); }
          88% { clip-path: inset(0 0% 0 0); -webkit-clip-path: inset(0 0% 0 0); }
          100% { clip-path: inset(0 0% 0 0); -webkit-clip-path: inset(0 0% 0 0); }
        }
        @keyframes cbBeamSlide {
          0% { left: 0%; opacity: 0.9; }
          88% { left: 100%; opacity: 0.9; }
          100% { left: 100%; opacity: 0; }
        }
        @keyframes cbPulseRing {
          0% { transform: scale(0.75); opacity: 0.85; }
          70% { transform: scale(1.65); opacity: 0.05; }
          100% { transform: scale(1.75); opacity: 0; }
        }
        @keyframes cbModalFade {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes cbModalPop {
          from { opacity: 0; transform: scale(0.95) translateY(6px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
      `}</style>

      {/* Interactive Animation Studio Header: Title + OMI Badge + Play/Pause + Speed + Normal Ghost Overlay */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Activity className={`w-3.5 h-3.5 shrink-0 ${theme.accent}`} />
          <h4 className="text-[11px] sm:text-xs font-bold tracking-tight truncate">
            {isAr ? profile.titleAr : profile.titleEn}
          </h4>
          {omiPearl && (
            <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[8.5px] font-extrabold bg-rose-500/15 text-rose-400 border border-rose-500/30 shrink-0">
              <Sparkles className="w-2.5 h-2.5" />
              {omiPearl.tag}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {syncedWithGradCam && (
            <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded text-[8.5px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
              {isAr ? "متطابق مع Grad-CAM" : "Synced w/ Grad-CAM"}
            </span>
          )}
          {profile.key !== "NORMAL_SINUS_RHYTHM" && (
            <button
              type="button"
              onClick={() => setShowNormalOverlay((v) => !v)}
              title={isAr ? "إظهار موجة طبيعية شفافة للمقارنة" : "Toggle Normal Sinus Rhythm ghost overlay"}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-semibold border cursor-pointer transition ${
                showNormalOverlay
                  ? "bg-sky-500/20 border-sky-400/55 text-sky-300"
                  : isLight
                    ? "bg-white/90 border-slate-200 text-slate-600 hover:bg-slate-100"
                    : "bg-black/30 border-white/15 text-slate-300 hover:bg-white/10"
              }`}
            >
              <Layers className="w-2.5 h-2.5" />
              <span>{isAr ? "vs طبيعي" : "vs Normal"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Responsive Grid: 1–3 Compact Animated ECG Strips (Click to Zoom) */}
      <div className={`grid gap-2 ${gridCls}`}>
        {profile.leads.map((panel, pIdx) => {
          const tracePath = panel.fullPath
            ? panel.fullPath
            : `M 0 54 ${panel.cyclePath || W_NSR} ${panel.cyclePath || W_NSR} ${panel.cyclePath || W_NSR}`;
          const smartBadge = formatSmartBadge(panel, measurements);
          const placedAnn = layoutAnnotations(panel.annotations);

          return (
            <div
              key={`${profile.key}-${panel.lead}-${pIdx}`}
              role="button"
              tabIndex={0}
              onClick={() => setZoomedIdx(pIdx)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setZoomedIdx(pIdx);
                }
              }}
              title={isAr ? "اضغط للتكبير والتركيز التفاعلي" : "Click to zoom & interactive study"}
              className={`group rounded-xl border p-1.5 sm:p-2 flex flex-col justify-between min-w-0 cursor-zoom-in transition hover:ring-1 hover:ring-sky-400/50 ${theme.panel}`}
            >
              {/* Panel Top Strip: Lead + "!" Lead Guide Pop-Panel + Smart Measured Badge */}
              <div className="relative flex items-center justify-between gap-1 mb-1">
                <div className="flex items-center gap-1 shrink-0">
                  <span className="px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-mono font-bold bg-sky-500/15 text-sky-300 border border-sky-400/30 shrink-0">
                    {panel.lead}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenLeadInfoIdx((prev) => (prev === pIdx ? null : pIdx));
                    }}
                    aria-label={isAr ? `شرح عام للقطب ${panel.lead}` : `About ${panel.lead}`}
                    title={isAr ? `شرح عام للقطب ${panel.lead}` : `About ${panel.lead}`}
                    className={`inline-flex items-center justify-center w-4 h-4 rounded-full border cursor-pointer transition ${
                      openLeadInfoIdx === pIdx
                        ? isLight
                          ? "bg-[#881337] text-white border-[#881337]"
                          : "bg-rose-500/30 text-rose-100 border-rose-400/60"
                        : isLight
                          ? "bg-rose-50 text-[#881337] border-rose-200 hover:bg-rose-100"
                          : "bg-white/[0.06] text-rose-200 border-white/15 hover:bg-white/[0.15]"
                    }`}
                  >
                    <HelpCircle className="w-2.5 h-2.5" />
                  </button>
                </div>

                {openLeadInfoIdx === pIdx && (() => {
                  const lg = getSingleLeadExplanation(panel.lead);
                  return (
                    <div
                      dir={isAr ? "rtl" : "ltr"}
                      onClick={(e) => e.stopPropagation()}
                      className={`absolute bottom-full mb-1.5 start-0 z-40 w-60 sm:w-64 rounded-xl border p-2.5 shadow-2xl backdrop-blur-xl cursor-default ${
                        isLight
                          ? "bg-white/95 border-rose-200 text-slate-800"
                          : "bg-[#0d1527]/95 border-rose-400/40 text-slate-100"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 mb-1">
                        <span className={`text-[10.5px] font-black ${isLight ? "text-[#881337]" : "text-rose-200"}`}>
                          {isAr ? lg.titleAr : lg.titleEn}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenLeadInfoIdx(null);
                          }}
                          aria-label={isAr ? "إغلاق" : "Close"}
                          className={`p-0.5 rounded cursor-pointer ${isLight ? "hover:bg-slate-100 text-slate-500" : "hover:bg-white/10 text-slate-300"}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                      <p className={`text-[10.5px] leading-relaxed ${isLight ? "text-slate-600" : "text-slate-300"}`}>
                        {isAr ? lg.descAr : lg.descEn}
                      </p>
                    </div>
                  );
                })()}
                <div className="flex items-center gap-1 min-w-0">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[8.5px] sm:text-[9.5px] font-mono font-semibold border truncate ${
                      isLight
                        ? "bg-slate-100 border-slate-200 text-slate-700"
                        : "bg-black/30 border-white/10 text-slate-200"
                    }`}
                  >
                    {smartBadge}
                  </span>
                  <Maximize2 className="w-2.5 h-2.5 shrink-0 opacity-55 group-hover:opacity-100 text-sky-400 transition" />
                </div>
              </div>

              {/* Tightly Cropped Hospital Thermal-Paper ECG Strip with Unified Sweep Reveal */}
              <div
                className="relative w-full h-[64px] sm:h-[72px] rounded-lg overflow-hidden border border-[#f2c4aa]"
                style={{ backgroundColor: "#fff1e8" }}
              >
                {/* Base Layer: Thermal Paper Grid + Baseline */}
                <svg
                  viewBox="0 0 300 84"
                  preserveAspectRatio="xMidYMid meet"
                  className="w-full h-full block"
                  aria-hidden="true"
                >
                  <defs>
                    <pattern id={`sm-grid-${pIdx}-${profile.key}`} width="5" height="5" patternUnits="userSpaceOnUse">
                      <path d="M 5 0 L 0 0 0 5" fill="none" stroke="#f6c7b1" strokeWidth="0.45" />
                    </pattern>
                    <pattern id={`lg-grid-${pIdx}-${profile.key}`} width="25" height="25" patternUnits="userSpaceOnUse">
                      <rect width="25" height="25" fill={`url(#sm-grid-${pIdx}-${profile.key})`} />
                      <path d="M 25 0 L 0 0 0 25" fill="none" stroke="#e9a48a" strokeWidth="0.85" />
                    </pattern>
                  </defs>
                  <rect x="0" y="0" width="300" height="84" fill={`url(#lg-grid-${pIdx}-${profile.key})`} />
                  <line x1="0" y1="54" x2="300" y2="54" stroke="#d98b73" strokeWidth="0.4" strokeDasharray="2 3" opacity="0.55" />
                </svg>

                {/* Unified Sweep-Revealed Layer: ECG Waveform + Callout Labels appear strictly together */}
                <svg
                  viewBox="0 0 300 84"
                  preserveAspectRatio="xMidYMid meet"
                  className="absolute inset-0 w-full h-full block pointer-events-none"
                  aria-label={`${panel.lead} ECG reference strip`}
                  style={{ animation: `cbEcgClip ${cardSweepDuration} linear infinite` }}
                >
                  {Array.isArray(panel.spikeXs) &&
                    panel.spikeXs.map((sx, sIdx) => (
                      <line key={sIdx} x1={sx} y1="28" x2={sx} y2="68" stroke="#0284c7" strokeWidth="0.85" strokeDasharray="1.5 1" />
                    ))}

                  {showNormalOverlay && profile.key !== "NORMAL_SINUS_RHYTHM" && (
                    <path
                      d={normalGhostPath}
                      fill="none"
                      stroke="#0284c7"
                      strokeWidth="0.95"
                      strokeDasharray="2.5 1.8"
                      opacity="0.46"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  <path
                    d={tracePath}
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {placedAnn.map((a, aIdx) => {
                    const st = annToneStyle(a.tone);
                    return (
                      <g key={aIdx}>
                        {a.span ? (
                          <>
                            <line x1={a.span.x1} y1={a.span.y} x2={a.span.x2} y2={a.span.y} stroke={st.line} strokeWidth="1.0" />
                            <line x1={a.span.x1} y1={a.span.y - 2.2} x2={a.span.x1} y2={a.span.y + 4.2} stroke={st.line} strokeWidth="0.95" />
                            <line x1={a.span.x2} y1={a.span.y - 2.2} x2={a.span.x2} y2={a.span.y + 4.2} stroke={st.line} strokeWidth="0.95" />
                            {a.span.x3 != null && (
                              <>
                                <line x1={a.span.x2} y1={a.span.y} x2={a.span.x3} y2={a.span.y} stroke={st.line} strokeWidth="1.0" strokeDasharray="2.8 1.4" />
                                <line x1={a.span.x3} y1={a.span.y - 2.2} x2={a.span.x3} y2={a.span.y + 4.2} stroke={st.line} strokeWidth="0.95" />
                              </>
                            )}
                            <circle cx={a.span.x1} cy={a.span.y + 3.8} r="1.6" fill={st.dot} stroke="#fff" strokeWidth="0.45" />
                            <circle cx={a.span.x2} cy={a.span.y + 3.8} r="1.6" fill={st.dot} stroke="#fff" strokeWidth="0.45" />
                            {a.span.x3 != null && <circle cx={a.span.x3} cy={a.span.y + 3.8} r="1.6" fill={st.dot} stroke="#fff" strokeWidth="0.45" />}
                          </>
                        ) : (
                          <>
                            <line x1={a.cx} y1={a.y + 6.5} x2={a.targetX} y2={a.targetY} stroke={st.line} strokeWidth="0.7" strokeDasharray="1.8 1.4" />
                            <circle
                              cx={a.targetX}
                              cy={a.targetY}
                              r="3.2"
                              fill="none"
                              stroke={st.dot}
                              strokeWidth="0.65"
                              style={{
                                transformOrigin: `${a.targetX}px ${a.targetY}px`,
                                animation: "cbPulseRing 2.6s ease-out infinite",
                              }}
                            />
                            <circle cx={a.targetX} cy={a.targetY} r="1.9" fill={st.dot} stroke="#fff1e8" strokeWidth="0.55" />
                          </>
                        )}
                        <rect x={a.cx - a.w / 2} y={a.y - 6.5} width={a.w} height="13" rx="3" fill={st.bg} stroke={st.stroke} strokeWidth="0.65" />
                        <text x={a.cx} y={a.y + 2.5} fill={st.text} fontSize="7.0" fontWeight="700" textAnchor="middle">
                          {a.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {/* Pixel-Locked Sweep Beam */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 w-5"
                  style={{
                    marginLeft: "-20px",
                    background: "linear-gradient(90deg, rgba(2,132,199,0) 0%, rgba(14,165,233,0.22) 72%, rgba(2,132,199,0.55) 95%, rgba(190,18,60,0.8) 100%)",
                    animation: `cbBeamSlide ${cardSweepDuration} linear infinite`,
                                      }}
                />
              </div>

              {/* Concise Clinical Caption */}
              <p
                dir={isAr ? "rtl" : "ltr"}
                className={`mt-1 text-[10px] leading-snug line-clamp-2 ${
                  isLight ? "text-slate-600" : "text-slate-300"
                }`}
              >
                {isAr ? panel.findingAr : panel.findingEn}
              </p>
            </div>
          );
        })}
      </div>

      {omiPearl && (
        <div
          dir={isAr ? "rtl" : "ltr"}
          className={`rounded-xl border px-2.5 py-1.5 flex items-start gap-1.5 text-[10px] leading-snug ${
            isLight
              ? "bg-rose-50/80 border-rose-200/80 text-rose-950"
              : "bg-rose-500/[0.08] border-rose-400/25 text-rose-100"
          }`}
        >
          <Sparkles className="w-3 h-3 shrink-0 mt-0.5 text-rose-500" />
          <p className="line-clamp-2">
            <strong className="me-1">{omiPearl.tag}:</strong>
            {isAr ? omiPearl.ar : omiPearl.en}
          </p>
        </div>
      )}

      {zoomedModal}
    </div>
  );
}
