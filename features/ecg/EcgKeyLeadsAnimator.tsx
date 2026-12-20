"use client";

import React, { useMemo } from "react";
import { Activity } from "lucide-react";

export interface KeyLeadAnnotation {
  x: number; // 0..320 SVG coordinate
  y: number; // 0..100 SVG coordinate
  targetX: number;
  targetY: number;
  label: string;
  tone?: "rose" | "amber" | "sky" | "slate";
}

export interface KeyLeadPanelSpec {
  lead: string;
  findingEn: string;
  findingAr: string;
  metricBadge: string;
  /** Single-cycle SVG path normalized to baseline y=62, width=106 (repeated seamlessly for live sweep) */
  cyclePath: string;
  /** Optional pacing spikes X offsets within a 106px cycle */
  spikeOffsets?: number[];
  /** Irregularity multiplier per beat for AFib/PVCs (optional custom 320px full static path) */
  fullPath?: string;
  annotations: KeyLeadAnnotation[];
}

export interface DiagnosisAnimationProfile {
  key: string;
  titleEn: string;
  titleAr: string;
  cycleMs: number;
  leads: [KeyLeadPanelSpec, KeyLeadPanelSpec, KeyLeadPanelSpec];
}

// Reusable realistic single-cycle ECG wave fragments (baseline y=62, cycle width=106)
const CYCLE_NSR =
  "l 8 0 q 5 -7 10 0 l 9 0 l 3 5 l 5 -36 l 5 42 l 4 -11 l 10 0 q 12 -14 24 0 l 28 0";
const CYCLE_BRADY =
  "l 10 0 q 5 -7 10 0 l 10 0 l 3 5 l 5 -35 l 5 41 l 4 -11 l 12 0 q 13 -13 24 0 l 24 0";
const CYCLE_TACHY =
  "l 4 0 q 4 -6 8 0 l 5 0 l 2 4 l 4 -34 l 4 40 l 3 -10 l 6 0 q 9 -11 17 0 l 10 0 q 4 -6 8 0 l 5 0 l 2 4 l 4 -34 l 4 40 l 3 -10 l 6 0 q 6 -10 11 0";
const CYCLE_PACED_LBBB =
  "l 8 0 q 4 -6 8 0 l 12 0 l 2 8 l 5 -40 l 9 48 l 7 -16 l 7 6 q 14 14 28 0 l 20 0";
const CYCLE_PACED_V1 =
  "l 8 0 q 4 -6 8 0 l 12 0 l 3 2 l 7 34 l 9 -26 l 8 -10 l 6 -8 q 14 -14 28 0 l 17 0";
const CYCLE_STEMI_TOMBSTONE =
  "l 8 0 q 5 -6 10 0 l 8 0 l 3 4 l 5 -36 l 5 18 c 8 -14 22 -14 32 4 l 5 10 l 30 0";
const CYCLE_STEMI_RECIPROCAL =
  "l 8 0 q 5 -6 10 0 l 8 0 l 3 4 l 5 -30 l 5 36 l 4 -2 c 8 10 20 12 30 -8 l 33 0";
const CYCLE_AFIB =
  "q 3 -3 6 0 q 3 3 6 0 q 3 -2 6 0 l 3 4 l 4 -34 l 4 39 l 3 -9 q 4 2 8 0 q 10 -12 20 0 q 3 -3 6 0 q 3 3 6 0 q 3 -2 6 0 q 4 2 8 0 l 20 0";
const CYCLE_FLUTTER =
  "l 0 0 l 8 -10 l 6 10 l 8 -10 l 6 10 l 8 -10 l 4 14 l 4 -34 l 4 38 l 4 -8 l 8 -10 l 6 10 l 8 -10 l 6 10 l 8 -10 l 6 10 l 12 0";
const CYCLE_VT =
  "l 2 0 c 6 -36 16 -36 22 0 c 6 24 14 24 20 0 c 6 -36 16 -36 22 0 c 6 24 14 24 20 0 l 20 0";
const CYCLE_RBBB_V1 =
  "l 8 0 q 5 -6 10 0 l 8 0 l 3 -14 l 4 22 l 6 -34 l 6 26 l 6 4 q 12 12 24 0 l 31 0";
const CYCLE_RBBB_SLURRED_S =
  "l 8 0 q 5 -6 10 0 l 8 0 l 3 4 l 5 -32 l 6 42 c 6 4 12 0 15 -14 l 8 0 q 11 -11 22 0 l 21 0";
const CYCLE_LBBB_V6 =
  "l 8 0 q 5 -6 10 0 l 8 0 l 5 -32 l 7 -4 l 7 36 l 6 5 q 12 14 26 0 l 29 0";
const CYCLE_HYPERK_PEAKED_T =
  "l 10 0 q 6 -3 12 0 l 12 0 l 4 6 l 6 -32 l 7 38 l 5 -12 l 6 0 l 7 -34 l 7 34 l 30 0";
const CYCLE_HYPOK_UWAVE =
  "l 8 0 q 5 -6 10 0 l 8 0 l 3 4 l 5 -32 l 5 36 l 4 -6 c 6 6 14 6 20 -2 q 8 -11 16 0 l 27 0";
const CYCLE_BRUGADA_COVED =
  "l 8 0 q 5 -6 10 0 l 8 0 l 3 -28 l 5 8 c 6 -8 16 -6 24 22 l 6 8 q 6 -4 12 -10 l 24 0";
const CYCLE_WPW_DELTA =
  "l 8 0 q 5 -6 10 0 l 2 0 c 7 -6 11 -16 14 -34 l 6 40 l 5 -6 l 8 4 q 12 10 24 0 l 29 0";
const CYCLE_LONG_QT =
  "l 6 0 q 5 -6 10 0 l 8 0 l 3 4 l 5 -34 l 5 39 l 4 -9 l 22 0 q 14 -15 28 0 l 15 0";
const CYCLE_PERICARDITIS =
  "l 6 0 q 5 -6 10 0 l 8 4 l 3 2 l 5 -34 l 5 32 c 8 2 18 -14 28 -4 l 6 4 l 35 0";
const CYCLE_WELLENS =
  "l 8 0 q 5 -6 10 0 l 8 0 l 3 4 l 5 -34 l 5 38 l 4 -8 l 8 0 q 6 -10 12 0 q 10 22 20 0 l 23 0";
const CYCLE_LVH_TALL_R =
  "l 8 0 q 5 -6 10 0 l 8 0 l 3 4 l 5 -48 l 5 52 l 4 -4 c 6 8 16 14 26 -4 l 37 0";
const CYCLE_LVH_DEEP_S =
  "l 8 0 q 5 -6 10 0 l 8 0 l 3 -8 l 5 46 l 6 -38 l 8 -4 q 12 -14 24 0 l 34 0";
const CYCLE_AVB_1ST =
  "l 4 0 q 5 -6 10 0 l 26 0 l 3 4 l 5 -34 l 5 39 l 4 -9 l 8 0 q 12 -13 24 0 l 17 0";
const CYCLE_CHB =
  "l 4 0 q 4 -6 8 0 l 14 0 q 4 -6 8 0 l 10 0 l 4 6 l 7 -32 l 8 38 l 6 -12 q 10 10 20 0 l 6 0 q 4 -6 8 0 l 3 0";

const DIAGNOSIS_ANIMATION_PROFILES: Record<string, DiagnosisAnimationProfile> = {
  PACEMAKER_RHYTHM: {
    key: "PACEMAKER_RHYTHM",
    titleEn: "Ventricular Paced Rhythm — Key Lead Signatures",
    titleAr: "النبض المنظّم بـ Pacemaker — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 2200,
    leads: [
      {
        lead: "Lead II",
        findingEn: "Crisp pacing spike before wide QRS (128 ms) with discordant T wave",
        findingAr: "Pacing spike واضحة قبل wide QRS (128 ms) مع discordant T wave متوقعة",
        metricBadge: "Spike + QRS ≥120 ms",
        cyclePath: CYCLE_PACED_LBBB,
        spikeOffsets: [28],
        annotations: [
          { x: 54, y: 18, targetX: 48, targetY: 56, label: "V-Spike", tone: "rose" },
          { x: 146, y: 18, targetX: 156, targetY: 32, label: "Wide Paced QRS", tone: "amber" },
          { x: 256, y: 20, targetX: 266, targetY: 74, label: "Discordant T", tone: "sky" },
        ],
      },
      {
        lead: "V1",
        findingEn: "LBBB-like deep negative QS complex typical of RV apical pacing",
        findingAr: "شكل LBBB-like بـ deep negative QS مميز لـ RV apical pacing",
        metricBadge: "RV Apical Pattern",
        cyclePath: CYCLE_PACED_V1,
        spikeOffsets: [28],
        annotations: [
          { x: 64, y: 18, targetX: 52, targetY: 58, label: "Spike", tone: "rose" },
          { x: 162, y: 20, targetX: 158, targetY: 88, label: "Deep Paced QS", tone: "amber" },
          { x: 258, y: 18, targetX: 262, targetY: 44, label: "Concordant/Discordant ST", tone: "sky" },
        ],
      },
      {
        lead: "V5",
        findingEn: "Broad monophasic R wave; apply Modified Sgarbossa only if ischemic",
        findingAr: "Broad R wave؛ نطبّق Modified Sgarbossa بس لو فيه اشتباه ischemia",
        metricBadge: "Sgarbossa Check",
        cyclePath: CYCLE_PACED_LBBB,
        spikeOffsets: [28],
        annotations: [
          { x: 112, y: 18, targetX: 136, targetY: 30, label: "Paced R Wave", tone: "rose" },
          { x: 238, y: 18, targetX: 250, targetY: 74, label: "Expected ST-T", tone: "slate" },
        ],
      },
    ],
  },
  STEMI_INFERIOR: {
    key: "STEMI_INFERIOR",
    titleEn: "Inferior STEMI — Key Lead Signatures",
    titleAr: "Inferior STEMI — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 1700,
    leads: [
      {
        lead: "Lead II",
        findingEn: "Convex (tombstone) ST elevation ≥1 mm in inferior territory",
        findingAr: "Convex ST elevation ≥1 mm واضح في الـ inferior territory",
        metricBadge: "STE ≥1 mm",
        cyclePath: CYCLE_STEMI_TOMBSTONE,
        annotations: [
          { x: 148, y: 16, targetX: 155, targetY: 42, label: "Convex STE", tone: "rose" },
          { x: 256, y: 18, targetX: 262, targetY: 44, label: "Hyperacute T", tone: "amber" },
        ],
      },
      {
        lead: "Lead III",
        findingEn: "STE III > II strongly points to proximal RCA occlusion",
        findingAr: "ارتفاع ST في III أكبر من II يرجّح RCA occlusion (راجع V4R)",
        metricBadge: "STE III > II",
        cyclePath: CYCLE_STEMI_TOMBSTONE,
        annotations: [
          { x: 154, y: 16, targetX: 158, targetY: 40, label: "Max STE (RCA)", tone: "rose" },
        ],
      },
      {
        lead: "aVL",
        findingEn: "Reciprocal ST depression — earliest & most specific mirror sign",
        findingAr: "Reciprocal ST depression في aVL — أدق علامة مرآة تؤكد Inferior MI",
        metricBadge: "Reciprocal STD",
        cyclePath: CYCLE_STEMI_RECIPROCAL,
        annotations: [
          { x: 158, y: 18, targetX: 162, targetY: 74, label: "Reciprocal STD", tone: "sky" },
        ],
      },
    ],
  },
  STEMI_ANTERIOR: {
    key: "STEMI_ANTERIOR",
    titleEn: "Anterior / Septal STEMI — Key Lead Signatures",
    titleAr: "Anterior STEMI — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 1650,
    leads: [
      {
        lead: "V2",
        findingEn: "Marked anterior ST elevation ≥2 mm (LAD territory)",
        findingAr: "ST elevation واضح ≥2 mm في V2 (LAD territory)",
        metricBadge: "STE ≥2 mm",
        cyclePath: CYCLE_STEMI_TOMBSTONE,
        annotations: [
          { x: 150, y: 16, targetX: 156, targetY: 42, label: "Anterior STE", tone: "rose" },
        ],
      },
      {
        lead: "V3",
        findingEn: "Convex ST elevation with loss of normal R-wave progression",
        findingAr: "Convex STE مع فقدان الـ R-wave progression الطبيعي",
        metricBadge: "LAD Territory",
        cyclePath: CYCLE_STEMI_TOMBSTONE,
        annotations: [
          { x: 154, y: 16, targetX: 158, targetY: 40, label: "Tombstone STE", tone: "rose" },
        ],
      },
      {
        lead: "Lead III",
        findingEn: "Inferior reciprocal ST depression confirms proximal LAD occlusion",
        findingAr: "Reciprocal ST depression في III يؤكد Proximal LAD occlusion",
        metricBadge: "Reciprocal STD",
        cyclePath: CYCLE_STEMI_RECIPROCAL,
        annotations: [
          { x: 156, y: 18, targetX: 160, targetY: 74, label: "Reciprocal STD", tone: "sky" },
        ],
      },
    ],
  },
  ATRIAL_FIBRILLATION: {
    key: "ATRIAL_FIBRILLATION",
    titleEn: "Atrial Fibrillation — Key Lead Signatures",
    titleAr: "Atrial Fibrillation — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 1450,
    leads: [
      {
        lead: "Lead II",
        findingEn: "Irregularly irregular RR intervals with complete absence of P waves",
        findingAr: "Irregularly irregular RR مع غياب كامل للـ P waves",
        metricBadge: "Irregular RR",
        cyclePath: CYCLE_AFIB,
        annotations: [
          { x: 74, y: 18, targetX: 60, targetY: 60, label: "No P Wave", tone: "rose" },
          { x: 196, y: 18, targetX: 196, targetY: 36, label: "Variable R-R", tone: "amber" },
        ],
      },
      {
        lead: "V1",
        findingEn: "Coarse or fine fibrillatory (f) baseline waves best seen in V1",
        findingAr: "Fibrillatory (f) waves أوضح ما تكون في V1",
        metricBadge: "f-Waves (V1)",
        cyclePath: CYCLE_AFIB,
        annotations: [
          { x: 142, y: 18, targetX: 120, targetY: 60, label: "f-Waves", tone: "sky" },
        ],
      },
      {
        lead: "V5",
        findingEn: "Narrow QRS (unless aberrant/BBB); assess ventricular rate control",
        findingAr: "Narrow QRS (إلا لو معاه BBB)؛ قيّم الـ ventricular rate",
        metricBadge: "Rate Control",
        cyclePath: CYCLE_AFIB,
        annotations: [
          { x: 160, y: 18, targetX: 148, targetY: 32, label: "Narrow QRS", tone: "slate" },
        ],
      },
    ],
  },
  ATRIAL_FLUTTER: {
    key: "ATRIAL_FLUTTER",
    titleEn: "Atrial Flutter — Key Lead Signatures",
    titleAr: "Atrial Flutter — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 1500,
    leads: [
      {
        lead: "Lead II",
        findingEn: "Classic negative sawtooth flutter (F) waves at ~300 bpm",
        findingAr: "Sawtooth flutter (F) waves منتظمة بمعدل ~300 bpm بدون خط مستوي",
        metricBadge: "Sawtooth ~300/m",
        cyclePath: CYCLE_FLUTTER,
        annotations: [
          { x: 88, y: 18, targetX: 74, targetY: 56, label: "Sawtooth F-Waves", tone: "rose" },
          { x: 214, y: 18, targetX: 204, targetY: 32, label: "2:1 / 4:1 QRS", tone: "amber" },
        ],
      },
      {
        lead: "Lead III",
        findingEn: "Continuous undulating baseline without an isoelectric shelf",
        findingAr: "موجات متواصلة في III بدون isoelectric baseline",
        metricBadge: "Inferior F-Waves",
        cyclePath: CYCLE_FLUTTER,
        annotations: [
          { x: 154, y: 18, targetX: 148, targetY: 56, label: "No Isoelectric Line", tone: "sky" },
        ],
      },
      {
        lead: "V1",
        findingEn: "Positive discrete atrial deflections mimicking P waves at ~300 bpm",
        findingAr: "موجات أذينية إيجابية متقاربة في V1 بمعدل ~300/دقيقة",
        metricBadge: "V1 Positive F",
        cyclePath: CYCLE_FLUTTER,
        annotations: [
          { x: 156, y: 18, targetX: 152, targetY: 54, label: "Atrial Rate 300", tone: "amber" },
        ],
      },
    ],
  },
  VENTRICULAR_TACHYCARDIA: {
    key: "VENTRICULAR_TACHYCARDIA",
    titleEn: "Ventricular Tachycardia — Key Lead Signatures",
    titleAr: "Ventricular Tachycardia — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 1100,
    leads: [
      {
        lead: "Lead II",
        findingEn: "Regular wide-complex tachycardia (QRS ≥120 ms, HR >120 bpm)",
        findingAr: "Wide-complex tachycardia منتظمة (QRS ≥120 ms) — تعامل كـ VT حتى يثبت العكس",
        metricBadge: "Wide QRS >120 ms",
        cyclePath: CYCLE_VT,
        annotations: [
          { x: 138, y: 16, targetX: 132, targetY: 34, label: "Broad Monomorphic VT", tone: "rose" },
        ],
      },
      {
        lead: "aVR",
        findingEn: "Dominant initial R wave in aVR (Vereckei criterion for VT)",
        findingAr: "Initial R wave واضحة في aVR (معيار Vereckei يؤكد VT)",
        metricBadge: "Vereckei +",
        cyclePath: CYCLE_VT,
        annotations: [
          { x: 152, y: 16, targetX: 146, targetY: 36, label: "Initial R in aVR", tone: "amber" },
        ],
      },
      {
        lead: "V1",
        findingEn: "Precordial concordance or prolonged RS >100 ms (Brugada criteria)",
        findingAr: "Precordial concordance أو RS >100 ms (معايير Brugada)",
        metricBadge: "Brugada +",
        cyclePath: CYCLE_VT,
        annotations: [
          { x: 154, y: 16, targetX: 150, targetY: 42, label: "Concordance", tone: "rose" },
        ],
      },
    ],
  },
  LBBB: {
    key: "LBBB",
    titleEn: "Left Bundle Branch Block (LBBB) — Key Lead Signatures",
    titleAr: "LBBB — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 1800,
    leads: [
      {
        lead: "V1",
        findingEn: "Broad deep QS or rS complex with discordant ST elevation",
        findingAr: "Deep broad QS في V1 مع discordant ST elevation متوقعة",
        metricBadge: "Deep QS (V1)",
        cyclePath: CYCLE_PACED_V1,
        annotations: [
          { x: 152, y: 18, targetX: 146, targetY: 86, label: "Broad QS ≥120 ms", tone: "amber" },
        ],
      },
      {
        lead: "V6",
        findingEn: "Broad notched monophasic R wave with absent Q wave & discordant TWI",
        findingAr: "Broad notched R wave بدون Q wave مع discordant TWI",
        metricBadge: "Notched R (V6)",
        cyclePath: CYCLE_LBBB_V6,
        annotations: [
          { x: 142, y: 16, targetX: 140, targetY: 32, label: "Notched R", tone: "rose" },
          { x: 242, y: 18, targetX: 248, targetY: 74, label: "Discordant T", tone: "sky" },
        ],
      },
      {
        lead: "Lead I",
        findingEn: "Monophasic wide R wave; use Modified Sgarbossa if chest pain",
        findingAr: "Monophasic wide R في Lead I؛ طبّق Sgarbossa لو فيه ألم صدر",
        metricBadge: "Lateral Broad R",
        cyclePath: CYCLE_LBBB_V6,
        annotations: [
          { x: 150, y: 16, targetX: 146, targetY: 32, label: "No Septal Q", tone: "slate" },
        ],
      },
    ],
  },
  RBBB: {
    key: "RBBB",
    titleEn: "Right Bundle Branch Block (RBBB) — Key Lead Signatures",
    titleAr: "RBBB — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 1800,
    leads: [
      {
        lead: "V1",
        findingEn: "Classic rSR' ('rabbit ears') with QRS ≥120 ms & secondary TWI",
        findingAr: "شكل rSR' (rabbit ears) في V1 مع QRS ≥120 ms وsecondary TWI",
        metricBadge: "rSR' Pattern",
        cyclePath: CYCLE_RBBB_V1,
        annotations: [
          { x: 144, y: 16, targetX: 142, targetY: 32, label: "rSR' Rabbit Ears", tone: "rose" },
        ],
      },
      {
        lead: "Lead I",
        findingEn: "Wide slurred terminal S wave (>40 ms) from delayed RV activation",
        findingAr: "Wide slurred S wave في Lead I نتيجة تأخر تنشيط الـ RV",
        metricBadge: "Slurred S",
        cyclePath: CYCLE_RBBB_SLURRED_S,
        annotations: [
          { x: 156, y: 18, targetX: 152, targetY: 78, label: "Slurred S Wave", tone: "amber" },
        ],
      },
      {
        lead: "V6",
        findingEn: "Deep slurred terminal S wave mirroring V1 R' delay",
        findingAr: "Slurred terminal S wave في V6 مكملة لـ rSR' في V1",
        metricBadge: "V6 Slurred S",
        cyclePath: CYCLE_RBBB_SLURRED_S,
        annotations: [
          { x: 156, y: 18, targetX: 152, targetY: 78, label: "Terminal S Delay", tone: "sky" },
        ],
      },
    ],
  },
  HYPERKALEMIA: {
    key: "HYPERKALEMIA",
    titleEn: "Hyperkalemia — Key Lead Signatures",
    titleAr: "Hyperkalemia — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 1850,
    leads: [
      {
        lead: "V2",
        findingEn: "Tall, narrow-based symmetric peaked ('tented') T waves",
        findingAr: "Peaked tented T waves حادة وضيقة القاعدة في V2–V4",
        metricBadge: "Peaked T Waves",
        cyclePath: CYCLE_HYPERK_PEAKED_T,
        annotations: [
          { x: 172, y: 16, targetX: 176, targetY: 30, label: "Tented Peaked T", tone: "rose" },
        ],
      },
      {
        lead: "V3",
        findingEn: "Flattened/absent P wave & PR prolongation as K+ rises >6.5",
        findingAr: "تسطّح أو اختفاء الـ P wave مع إطالة PR عند ارتفاع K+",
        metricBadge: "Flat P / Wide QRS",
        cyclePath: CYCLE_HYPERK_PEAKED_T,
        annotations: [
          { x: 74, y: 18, targetX: 66, targetY: 60, label: "Flattened P", tone: "amber" },
          { x: 174, y: 16, targetX: 176, targetY: 30, label: "Peaked T", tone: "rose" },
        ],
      },
      {
        lead: "Lead II",
        findingEn: "Progressive QRS widening warns of imminent sine-wave arrest",
        findingAr: "اتساع الـ QRS علامة خطر تستدعي IV Calcium Gluconate فوراً",
        metricBadge: "Check K+ Stat",
        cyclePath: CYCLE_HYPERK_PEAKED_T,
        annotations: [
          { x: 146, y: 18, targetX: 148, targetY: 44, label: "Widening QRS", tone: "rose" },
        ],
      },
    ],
  },
  HYPOKALEMIA: {
    key: "HYPOKALEMIA",
    titleEn: "Hypokalemia — Key Lead Signatures",
    titleAr: "Hypokalemia — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 1850,
    leads: [
      {
        lead: "V2",
        findingEn: "Flattened T wave followed by prominent U wave ('camel hump')",
        findingAr: "تسطّح الـ T wave وظهور prominent U wave بعدها مباشرة",
        metricBadge: "Prominent U Wave",
        cyclePath: CYCLE_HYPOK_UWAVE,
        annotations: [
          { x: 174, y: 18, targetX: 178, targetY: 54, label: "Prominent U Wave", tone: "amber" },
        ],
      },
      {
        lead: "V3",
        findingEn: "Apparent QU prolongation increases risk of Torsades de Pointes",
        findingAr: "إطالة QU الظاهرية ترفع خطر Torsades de Pointes",
        metricBadge: "Long QU Risk",
        cyclePath: CYCLE_HYPOK_UWAVE,
        annotations: [
          { x: 158, y: 18, targetX: 162, targetY: 66, label: "ST-T Sag + U", tone: "rose" },
        ],
      },
      {
        lead: "Lead II",
        findingEn: "Mild diffuse ST sagging with flattened T; replete K+ & Mg2+",
        findingAr: "ST depression خفيف مع T مسطحة؛ عوّض K+ و Mg2+ معاً",
        metricBadge: "Replete K+ & Mg2+",
        cyclePath: CYCLE_HYPOK_UWAVE,
        annotations: [
          { x: 154, y: 18, targetX: 156, targetY: 68, label: "ST Sagging", tone: "sky" },
        ],
      },
    ],
  },
  BRUGADA_TYPE_1: {
    key: "BRUGADA_TYPE_1",
    titleEn: "Brugada Pattern — Key Lead Signatures",
    titleAr: "Brugada Pattern — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 1800,
    leads: [
      {
        lead: "V1",
        findingEn: "Coved ST elevation ≥2 mm descending into a negative T wave",
        findingAr: "Coved ST elevation ≥2 mm نازلة في negative T wave",
        metricBadge: "Coved STE ≥2 mm",
        cyclePath: CYCLE_BRUGADA_COVED,
        annotations: [
          { x: 150, y: 16, targetX: 146, targetY: 42, label: "Coved Type 1 STE", tone: "rose" },
          { x: 244, y: 18, targetX: 246, targetY: 72, label: "Inverted T", tone: "amber" },
        ],
      },
      {
        lead: "V2",
        findingEn: "High take-off J-point with coved/saddleback morphology (check 2nd ICS)",
        findingAr: "High take-off J-point في V2 (تأكد من 2nd/3rd ICS لو مشتبه)",
        metricBadge: "High J-Point",
        cyclePath: CYCLE_BRUGADA_COVED,
        annotations: [
          { x: 154, y: 16, targetX: 148, targetY: 42, label: "J-Point ≥2 mm", tone: "rose" },
        ],
      },
      {
        lead: "V5",
        findingEn: "Normal lateral leads — absence of reciprocal STD separates from STEMI",
        findingAr: "الـ lateral leads طبيعية بدون reciprocal STD (يفرّقها عن STEMI)",
        metricBadge: "No Reciprocal STD",
        cyclePath: CYCLE_NSR,
        annotations: [
          { x: 160, y: 18, targetX: 156, targetY: 62, label: "Isoelectric ST", tone: "slate" },
        ],
      },
    ],
  },
  WPW_PATTERN: {
    key: "WPW_PATTERN",
    titleEn: "WPW Pre-Excitation — Key Lead Signatures",
    titleAr: "WPW Pre-Excitation — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 1750,
    leads: [
      {
        lead: "Lead II",
        findingEn: "Short PR (<120 ms) with slurred upstroke (Delta wave) widening QRS",
        findingAr: "Short PR (<120 ms) مع slurred upstroke (Delta wave) بتوسّع QRS",
        metricBadge: "PR <120 ms + Delta",
        cyclePath: CYCLE_WPW_DELTA,
        annotations: [
          { x: 112, y: 16, targetX: 132, targetY: 50, label: "Delta Wave", tone: "rose" },
          { x: 224, y: 18, targetX: 228, targetY: 60, label: "Short PR", tone: "amber" },
        ],
      },
      {
        lead: "V4",
        findingEn: "Prominent positive delta wave with secondary discordant ST-T changes",
        findingAr: "Delta wave واضحة في V4 مع discordant ST-T (مش ischemia)",
        metricBadge: "Accessory Pathway",
        cyclePath: CYCLE_WPW_DELTA,
        annotations: [
          { x: 124, y: 16, targetX: 134, targetY: 48, label: "Slurred Upstroke", tone: "rose" },
        ],
      },
      {
        lead: "V5",
        findingEn: "Avoid AV-nodal blockers if pre-excited AFib develops",
        findingAr: "ممنوع AV-nodal blockers لو ظهر Pre-excited AFib",
        metricBadge: "No AV Blockers in AF",
        cyclePath: CYCLE_WPW_DELTA,
        annotations: [
          { x: 162, y: 18, targetX: 166, targetY: 72, label: "Discordant T", tone: "sky" },
        ],
      },
    ],
  },
  LONG_QT: {
    key: "LONG_QT",
    titleEn: "Prolonged QT / QTc — Key Lead Signatures",
    titleAr: "Prolonged QT / QTc — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 1900,
    leads: [
      {
        lead: "Lead II",
        findingEn: "QT spans more than half the R-R interval — high Torsades risk if >500 ms",
        findingAr: "الـ QT واخد أكتر من نص مسافة R-R — خطر Torsades لو QTc >500 ms",
        metricBadge: "QT > ½ R-R",
        cyclePath: CYCLE_LONG_QT,
        annotations: [
          { x: 164, y: 16, targetX: 168, targetY: 54, label: "Prolonged QT", tone: "rose" },
        ],
      },
      {
        lead: "V5",
        findingEn: "Preferred precordial lead for manual tangent QT measurement",
        findingAr: "أفضل precordial lead لقياس QT اليدوي بطريقة المماس",
        metricBadge: "Measure in V5",
        cyclePath: CYCLE_LONG_QT,
        annotations: [
          { x: 170, y: 16, targetX: 176, targetY: 52, label: "Delayed T End", tone: "amber" },
        ],
      },
      {
        lead: "V3",
        findingEn: "Watch for notched T waves or T-wave alternans preceding TdP",
        findingAr: "راقب أي T-wave alternans أو R-on-T PVCs قبل Torsades",
        metricBadge: "Check K+/Mg2+/Drugs",
        cyclePath: CYCLE_LONG_QT,
        annotations: [
          { x: 168, y: 18, targetX: 174, targetY: 52, label: "Late Repolarization", tone: "sky" },
        ],
      },
    ],
  },
  ACUTE_PERICARDITIS: {
    key: "ACUTE_PERICARDITIS",
    titleEn: "Acute Pericarditis — Key Lead Signatures",
    titleAr: "Acute Pericarditis — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 1700,
    leads: [
      {
        lead: "Lead II",
        findingEn: "Diffuse concave-upward ('saddle') ST elevation with PR depression",
        findingAr: "Concave ST elevation منتشرة مع PR depression في Lead II",
        metricBadge: "Concave STE + PR Dep",
        cyclePath: CYCLE_PERICARDITIS,
        annotations: [
          { x: 112, y: 18, targetX: 128, targetY: 66, label: "PR Depression", tone: "amber" },
          { x: 248, y: 16, targetX: 256, targetY: 54, label: "Concave STE", tone: "rose" },
        ],
      },
      {
        lead: "V5",
        findingEn: "Concave STE across multiple territories; ST/T ratio in V6 >0.25",
        findingAr: "Concave STE في أكتر من territory بدون reciprocal STD",
        metricBadge: "ST/T V6 >0.25",
        cyclePath: CYCLE_PERICARDITIS,
        annotations: [
          { x: 158, y: 16, targetX: 162, targetY: 54, label: "Diffuse STE", tone: "rose" },
        ],
      },
      {
        lead: "aVR",
        findingEn: "PR elevation & ST depression in aVR ('knuckle sign')",
        findingAr: "PR elevation مع ST depression في aVR علامة كلاسيكية للـ Pericarditis",
        metricBadge: "aVR PR Elevation",
        cyclePath: CYCLE_STEMI_RECIPROCAL,
        annotations: [
          { x: 156, y: 18, targetX: 160, targetY: 72, label: "aVR STD / PR Elev", tone: "sky" },
        ],
      },
    ],
  },
  WELLENS_SYNDROME: {
    key: "WELLENS_SYNDROME",
    titleEn: "Wellens Syndrome (Critical LAD) — Key Lead Signatures",
    titleAr: "Wellens Syndrome — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 1800,
    leads: [
      {
        lead: "V2",
        findingEn: "Biphasic (Type A) or deep symmetric TWI (Type B) in pain-free state",
        findingAr: "Biphasic أو deep symmetric TWI في V2–V3 — مؤشر ضيق حرج في الـ LAD",
        metricBadge: "Critical LAD",
        cyclePath: CYCLE_WELLENS,
        annotations: [
          { x: 166, y: 16, targetX: 174, targetY: 78, label: "Biphasic / Deep TWI", tone: "rose" },
        ],
      },
      {
        lead: "V3",
        findingEn: "Preserved R waves without pathologic Q waves; DO NOT stress test",
        findingAr: "R waves سليمة بدون Q waves — ممنوع stress test نهائياً",
        metricBadge: "No Stress Test",
        cyclePath: CYCLE_WELLENS,
        annotations: [
          { x: 168, y: 16, targetX: 176, targetY: 78, label: "Wellens TWI", tone: "rose" },
        ],
      },
      {
        lead: "V4",
        findingEn: "Deep symmetric T-wave inversion extending to mid-precordial leads",
        findingAr: "امتداد الـ TWI المتماثل العميق في V4 يستدعي استشارة قسطرة عاجلة",
        metricBadge: "Urgent Cath Consult",
        cyclePath: CYCLE_WELLENS,
        annotations: [
          { x: 166, y: 18, targetX: 174, targetY: 78, label: "Deep TWI", tone: "amber" },
        ],
      },
    ],
  },
  LVH: {
    key: "LVH",
    titleEn: "Left Ventricular Hypertrophy (LVH) — Key Lead Signatures",
    titleAr: "LVH — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 1850,
    leads: [
      {
        lead: "V1",
        findingEn: "Deep S wave in V1 (Sokolow-Lyon: S in V1 + R in V5/V6 ≥35 mm)",
        findingAr: "Deep S wave في V1 (معيار Sokolow-Lyon: S V1 + R V5/V6 ≥35 mm)",
        metricBadge: "Deep S (V1)",
        cyclePath: CYCLE_LVH_DEEP_S,
        annotations: [
          { x: 148, y: 18, targetX: 142, targetY: 92, label: "Deep S Wave", tone: "amber" },
        ],
      },
      {
        lead: "V5",
        findingEn: "Tall R wave with asymmetric downsloping ST-T ('LV strain')",
        findingAr: "Tall R wave مع asymmetric ST-T depression (LV strain)",
        metricBadge: "Tall R + Strain",
        cyclePath: CYCLE_LVH_TALL_R,
        annotations: [
          { x: 132, y: 16, targetX: 138, targetY: 22, label: "Tall R Voltage", tone: "rose" },
          { x: 246, y: 18, targetX: 252, targetY: 74, label: "LV Strain", tone: "sky" },
        ],
      },
      {
        lead: "aVL",
        findingEn: "Tall R in aVL ≥11 mm (Cornell voltage criterion support)",
        findingAr: "Tall R في aVL ≥11 mm يدعم تشخيص LVH مع Cornell criteria",
        metricBadge: "R aVL ≥11 mm",
        cyclePath: CYCLE_LVH_TALL_R,
        annotations: [
          { x: 140, y: 16, targetX: 138, targetY: 22, label: "R ≥11 mm", tone: "amber" },
        ],
      },
    ],
  },
  COMPLETE_HEART_BLOCK: {
    key: "COMPLETE_HEART_BLOCK",
    titleEn: "Complete Heart Block (3rd-Degree AVB) — Key Lead Signatures",
    titleAr: "Complete Heart Block — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 2400,
    leads: [
      {
        lead: "Lead II",
        findingEn: "Complete AV dissociation: P waves march independently of slow QRS",
        findingAr: "AV dissociation كامل: الـ P waves ماشية لوحدها والـ QRS بطيء ومنتظم لوحده",
        metricBadge: "AV Dissociation",
        cyclePath: CYCLE_CHB,
        annotations: [
          { x: 54, y: 18, targetX: 46, targetY: 56, label: "Independent P", tone: "sky" },
          { x: 162, y: 16, targetX: 162, targetY: 34, label: "Slow Escape QRS", tone: "rose" },
        ],
      },
      {
        lead: "V1",
        findingEn: "Check escape QRS width: narrow (junctional) vs wide (ventricular)",
        findingAr: "عرض الـ escape QRS يحدد مكانه: ضيق (junctional) ولا عريض (ventricular)",
        metricBadge: "Escape Width",
        cyclePath: CYCLE_CHB,
        annotations: [
          { x: 160, y: 16, targetX: 162, targetY: 36, label: "Escape Rhythm", tone: "amber" },
        ],
      },
      {
        lead: "Lead III",
        findingEn: "Constant P-P & R-R intervals with totally variable PR intervals",
        findingAr: "مسافات P-P و R-R ثابتة لكن الـ PR متغير عشوائياً — جهّز pacing",
        metricBadge: "Prepare Pacing",
        cyclePath: CYCLE_CHB,
        annotations: [
          { x: 110, y: 18, targetX: 108, targetY: 56, label: "Variable PR", tone: "rose" },
        ],
      },
    ],
  },
  FIRST_DEGREE_AV_BLOCK: {
    key: "FIRST_DEGREE_AV_BLOCK",
    titleEn: "First-Degree AV Block — Key Lead Signatures",
    titleAr: "First-Degree AV Block — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 1900,
    leads: [
      {
        lead: "Lead II",
        findingEn: "Constant prolonged PR interval >200 ms; every P wave conducts",
        findingAr: "PR interval ثابت وأطول من 200 ms وكل P wave وراها QRS",
        metricBadge: "PR >200 ms",
        cyclePath: CYCLE_AVB_1ST,
        annotations: [
          { x: 132, y: 16, targetX: 134, targetY: 60, label: "PR >200 ms (Fixed)", tone: "amber" },
        ],
      },
      {
        lead: "V1",
        findingEn: "Verify no hidden non-conducted P wave inside T wave (rule out 2:1)",
        findingAr: "تأكد مفيش P wave مستخبية جوه الـ T wave لاستبعاد 2:1 AV block",
        metricBadge: "1:1 Conduction",
        cyclePath: CYCLE_AVB_1ST,
        annotations: [
          { x: 134, y: 18, targetX: 136, targetY: 60, label: "1:1 P-to-QRS", tone: "sky" },
        ],
      },
      {
        lead: "V5",
        findingEn: "Normal narrow QRS unless coexisting bundle branch block",
        findingAr: "QRS طبيعي وضيق؛ راجع أدوية الـ AV node لو PR >300 ms",
        metricBadge: "Check AV Drugs",
        cyclePath: CYCLE_AVB_1ST,
        annotations: [
          { x: 158, y: 18, targetX: 154, targetY: 32, label: "Narrow QRS", tone: "slate" },
        ],
      },
    ],
  },
  SINUS_BRADYCARDIA: {
    key: "SINUS_BRADYCARDIA",
    titleEn: "Sinus Bradycardia — Key Lead Signatures",
    titleAr: "Sinus Bradycardia — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 2300,
    leads: [
      {
        lead: "Lead II",
        findingEn: "Upright sinus P wave before every narrow QRS; HR <60 bpm",
        findingAr: "Sinus P wave إيجابية قبل كل QRS مع معدل أقل من 60 bpm",
        metricBadge: "HR <60 bpm",
        cyclePath: CYCLE_BRADY,
        annotations: [
          { x: 122, y: 18, targetX: 122, targetY: 56, label: "Sinus P", tone: "sky" },
          { x: 244, y: 18, targetX: 244, targetY: 36, label: "Wide R-R (>5 boxes)", tone: "amber" },
        ],
      },
      {
        lead: "aVR",
        findingEn: "Inverted P wave in aVR confirms true sinus node origin",
        findingAr: "P wave مقلوبة في aVR تؤكد إن النبض طالع من الـ SA node",
        metricBadge: "Sinus Origin",
        cyclePath: CYCLE_BRADY,
        annotations: [
          { x: 146, y: 18, targetX: 146, targetY: 58, label: "Sinus Polarity", tone: "slate" },
        ],
      },
      {
        lead: "V5",
        findingEn: "Check for beta-blockers, hypothyroidism, vagal tone, or ischemia",
        findingAr: "راجع beta-blockers، الغدة الدرقية، أو أعراض هبوط الضغط",
        metricBadge: "Assess Symptoms",
        cyclePath: CYCLE_BRADY,
        annotations: [
          { x: 156, y: 18, targetX: 150, targetY: 34, label: "Normal QRS", tone: "slate" },
        ],
      },
    ],
  },
  SINUS_TACHYCARDIA: {
    key: "SINUS_TACHYCARDIA",
    titleEn: "Sinus Tachycardia — Key Lead Signatures",
    titleAr: "Sinus Tachycardia — التغيرات المميزة في أهم 3 Leads",
    cycleMs: 1150,
    leads: [
      {
        lead: "Lead II",
        findingEn: "Regular narrow QRS at HR >100 bpm with upright P before each QRS",
        findingAr: "نبض منتظم >100 bpm مع P wave إيجابية قبل كل QRS",
        metricBadge: "HR >100 bpm",
        cyclePath: CYCLE_TACHY,
        annotations: [
          { x: 118, y: 18, targetX: 118, targetY: 56, label: "Sinus P", tone: "sky" },
          { x: 224, y: 18, targetX: 224, targetY: 34, label: "Short R-R (<3 boxes)", tone: "amber" },
        ],
      },
      {
        lead: "V1",
        findingEn: "Rule out hidden flutter waves (rate ~150 bpm) or SVT",
        findingAr: "تأكد مفيش Flutter مستخبية لو النبض ثابت عند ~150 bpm",
        metricBadge: "Rule Out 2:1 Flutter",
        cyclePath: CYCLE_TACHY,
        annotations: [
          { x: 152, y: 18, targetX: 152, targetY: 56, label: "1:1 Sinus P", tone: "slate" },
        ],
      },
      {
        lead: "V5",
        findingEn: "Treat the underlying driver (fever, sepsis, hypoxia, pain, PE, anemia)",
        findingAr: "عالج السبب الأساسي (sepsis، حمى، ألم، PE، dehydration، anemia)",
        metricBadge: "Treat Underlying Cause",
        cyclePath: CYCLE_TACHY,
        annotations: [
          { x: 156, y: 18, targetX: 156, targetY: 34, label: "Narrow QRS", tone: "slate" },
        ],
      },
    ],
  },
  NORMAL_SINUS_RHYTHM: {
    key: "NORMAL_SINUS_RHYTHM",
    titleEn: "Normal Sinus Rhythm — Key Lead Reference",
    titleAr: "Normal Sinus Rhythm — المرجع الطبيعي في أهم 3 Leads",
    cycleMs: 1750,
    leads: [
      {
        lead: "Lead II",
        findingEn: "Upright P before every narrow QRS; PR 120–200 ms; HR 60–100 bpm",
        findingAr: "P wave إيجابية قبل كل QRS، وPR بين 120–200 ms، ونبض 60–100 bpm",
        metricBadge: "PR 120–200 ms",
        cyclePath: CYCLE_NSR,
        annotations: [
          { x: 118, y: 18, targetX: 120, targetY: 56, label: "Normal P", tone: "sky" },
          { x: 162, y: 16, targetX: 146, targetY: 30, label: "Narrow QRS", tone: "slate" },
          { x: 256, y: 18, targetX: 258, targetY: 50, label: "Upright T", tone: "slate" },
        ],
      },
      {
        lead: "V1",
        findingEn: "Normal rS complex with isoelectric ST segment",
        findingAr: "شكل rS طبيعي في V1 مع isoelectric ST segment",
        metricBadge: "Isoelectric ST",
        cyclePath: CYCLE_NSR,
        annotations: [
          { x: 154, y: 18, targetX: 154, targetY: 62, label: "Isoelectric ST", tone: "slate" },
        ],
      },
      {
        lead: "V5",
        findingEn: "Normal R-wave progression and upright concordant T wave",
        findingAr: "R-wave progression طبيعي مع T wave إيجابية منتظمة",
        metricBadge: "Normal Repol",
        cyclePath: CYCLE_NSR,
        annotations: [
          { x: 160, y: 18, targetX: 166, targetY: 50, label: "Normal ST-T", tone: "slate" },
        ],
      },
    ],
  },
};

function resolveProfile(primaryCode?: string | null): DiagnosisAnimationProfile {
  const c = (primaryCode || "NORMAL_SINUS_RHYTHM").toUpperCase();
  if (c.includes("PACEMAKER") || c.includes("PACED")) return DIAGNOSIS_ANIMATION_PROFILES.PACEMAKER_RHYTHM!;
  if (c.includes("INFERIOR") || c.includes("POSTERIOR") || c.includes("RV_STEMI")) return DIAGNOSIS_ANIMATION_PROFILES.STEMI_INFERIOR!;
  if (c.includes("ANTERIOR") || c.includes("LATERAL") || c.includes("STEMI") || c.includes("DE_WINTER") || c.includes("LMCA")) return DIAGNOSIS_ANIMATION_PROFILES.STEMI_ANTERIOR!;
  if (c.includes("WELLENS")) return DIAGNOSIS_ANIMATION_PROFILES.WELLENS_SYNDROME!;
  if (c.includes("ATRIAL_FIBRILLATION") || c.includes("AFIB")) return DIAGNOSIS_ANIMATION_PROFILES.ATRIAL_FIBRILLATION!;
  if (c.includes("FLUTTER")) return DIAGNOSIS_ANIMATION_PROFILES.ATRIAL_FLUTTER!;
  if (c.includes("VENTRICULAR_TACHYCARDIA") || c.includes("VT_") || c.includes("TORSADES")) return DIAGNOSIS_ANIMATION_PROFILES.VENTRICULAR_TACHYCARDIA!;
  if (c.includes("LBBB")) return DIAGNOSIS_ANIMATION_PROFILES.LBBB!;
  if (c.includes("RBBB")) return DIAGNOSIS_ANIMATION_PROFILES.RBBB!;
  if (c.includes("HYPERKALEMIA")) return DIAGNOSIS_ANIMATION_PROFILES.HYPERKALEMIA!;
  if (c.includes("HYPOKALEMIA")) return DIAGNOSIS_ANIMATION_PROFILES.HYPOKALEMIA!;
  if (c.includes("BRUGADA")) return DIAGNOSIS_ANIMATION_PROFILES.BRUGADA_TYPE_1!;
  if (c.includes("WPW") || c.includes("PREEXCIT") || c.includes("PRE_EXCIT")) return DIAGNOSIS_ANIMATION_PROFILES.WPW_PATTERN!;
  if (c.includes("LONG_QT")) return DIAGNOSIS_ANIMATION_PROFILES.LONG_QT!;
  if (c.includes("PERICARDITIS")) return DIAGNOSIS_ANIMATION_PROFILES.ACUTE_PERICARDITIS!;
  if (c.includes("LVH") || c.includes("HCM")) return DIAGNOSIS_ANIMATION_PROFILES.LVH!;
  if (c.includes("COMPLETE_HEART_BLOCK") || c.includes("THIRD_DEGREE") || c.includes("HIGH_GRADE") || c.includes("MOBITZ")) return DIAGNOSIS_ANIMATION_PROFILES.COMPLETE_HEART_BLOCK!;
  if (c.includes("FIRST_DEGREE_AV")) return DIAGNOSIS_ANIMATION_PROFILES.FIRST_DEGREE_AV_BLOCK!;
  if (c.includes("BRADY")) return DIAGNOSIS_ANIMATION_PROFILES.SINUS_BRADYCARDIA!;
  if (c.includes("TACHY") || c.includes("SVT") || c.includes("PSVT")) return DIAGNOSIS_ANIMATION_PROFILES.SINUS_TACHYCARDIA!;
  return DIAGNOSIS_ANIMATION_PROFILES.NORMAL_SINUS_RHYTHM!;
}

// High-contrast annotation pills tuned for authentic hospital orange-pink ECG thermal paper
const TONE_STYLES: Record<string, { bg: string; stroke: string; text: string }> = {
  rose: { bg: "rgba(190,18,60,0.92)", stroke: "#9f1239", text: "#ffffff" },
  amber: { bg: "rgba(180,83,9,0.92)", stroke: "#92400e", text: "#ffffff" },
  sky: { bg: "rgba(3,105,161,0.92)", stroke: "#075985", text: "#ffffff" },
  slate: { bg: "rgba(15,23,42,0.90)", stroke: "#334155", text: "#f8fafc" },
};

export function EcgKeyLeadsAnimator({
  primaryCode,
  isAr,
  isLight,
}: {
  primaryCode?: string | null;
  isAr: boolean;
  isLight: boolean;
}) {
  const profile = useMemo(() => resolveProfile(primaryCode), [primaryCode]);

  return (
    <div
      className={`rounded-2xl border p-2.5 sm:p-3 shadow-sm ${
        isLight
          ? "bg-white border-slate-200 text-slate-900"
          : "bg-[#111827] border-[#1f2b44] text-slate-100"
      }`}
    >
      {/* Clean Static Header */}
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-500/20">
        <div className="flex items-center gap-1.5 min-w-0">
          <Activity className="w-3.5 h-3.5 text-rose-500 shrink-0" />
          <h4 className="text-[11px] sm:text-xs font-bold truncate">
            {isAr ? profile.titleAr : profile.titleEn}
          </h4>
        </div>
        <span
          className={`rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-semibold shrink-0 ${
            isLight
              ? "bg-slate-100 border-slate-300 text-slate-600"
              : "bg-slate-900 border-slate-700 text-slate-300"
          }`}
        >
          {isAr ? "أهم 3 Leads" : "Top 3 Leads"}
        </span>
      </div>

      {/* 3 Panels Always Side-by-Side (Desktop + Mobile full width) */}
      <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
        {profile.leads.map((panel) => {
          // Exactly 3 complete waves (3 * 106 = 318px inside 320px viewBox)
          const threeWavesPath = `M 1 62 ${panel.cyclePath} ${panel.cyclePath} ${panel.cyclePath}`;
          const spikes: number[] = [];
          if (panel.spikeOffsets && panel.spikeOffsets.length > 0) {
            for (let c = 0; c < 3; c++) {
              for (const off of panel.spikeOffsets) {
                spikes.push(1 + c * 106 + off);
              }
            }
          }
          return (
            <div
              key={panel.lead}
              className={`rounded-xl border p-1.5 sm:p-2 flex flex-col ${
                isLight
                  ? "bg-slate-50 border-slate-200"
                  : "bg-[#0d1424] border-slate-800/90"
              }`}
            >
              {/* Top row: Lead + Metric */}
              <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                <span className="rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-rose-500 dark:text-rose-200 leading-none">
                  {panel.lead}
                </span>
                <span
                  className={`rounded border px-1 py-0.5 font-mono text-[8px] sm:text-[8.5px] font-semibold leading-none truncate max-w-full ${
                    isLight
                      ? "bg-white border-slate-300 text-slate-700"
                      : "bg-slate-900/90 border-slate-700 text-slate-300"
                  }`}
                >
                  {panel.metricBadge}
                </span>
              </div>

              {/* Authentic Hospital Orange-Pink Thermal ECG Paper + Crisp Black Ink (3 Static Waves) */}
              <div
                className="relative overflow-hidden rounded-lg border border-orange-300/75 shadow-inner"
                style={{
                  backgroundColor: "#fff1e8",
                  backgroundImage:
                    "linear-gradient(to right, rgba(224,88,48,0.34) 1px, transparent 1px), linear-gradient(to bottom, rgba(224,88,48,0.34) 1px, transparent 1px), linear-gradient(to right, rgba(224,88,48,0.13) 1px, transparent 1px), linear-gradient(to bottom, rgba(224,88,48,0.13) 1px, transparent 1px)",
                  backgroundSize: "30px 30px, 30px 30px, 6px 6px, 6px 6px",
                }}
              >
                <svg
                  viewBox="0 0 320 96"
                  className="w-full h-[64px] sm:h-[78px] block select-none"
                  aria-label={`${panel.lead} 3-wave ECG signature`}
                >
                  <path
                    d={threeWavesPath}
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {spikes.map((sx, idx) => (
                    <line
                      key={idx}
                      x1={sx}
                      y1={42}
                      x2={sx}
                      y2={76}
                      stroke="#b91c1c"
                      strokeWidth="1.5"
                      strokeDasharray="2,1"
                    />
                  ))}

                  {/* Static Annotations Always Visible */}
                  {panel.annotations.map((a, idx) => {
                    const st = TONE_STYLES[a.tone || "slate"]!;
                    const boxW = Math.max(52, a.label.length * 5.8 + 14);
                    const clampedX = Math.max(boxW / 2 + 4, Math.min(316 - boxW / 2, a.x));
                    return (
                      <g key={idx}>
                        <line
                          x1={clampedX}
                          y1={a.y + 8}
                          x2={a.targetX}
                          y2={a.targetY}
                          stroke={st.stroke}
                          strokeWidth="1.1"
                          strokeDasharray="2,2"
                        />
                        <circle
                          cx={a.targetX}
                          cy={a.targetY}
                          r="2.6"
                          fill={st.stroke}
                          stroke="#ffffff"
                          strokeWidth="0.9"
                        />
                        <rect
                          x={clampedX - boxW / 2}
                          y={a.y - 8}
                          width={boxW}
                          height={16}
                          rx="4"
                          fill={st.bg}
                          stroke={st.stroke}
                          strokeWidth="0.9"
                        />
                        <text
                          x={clampedX}
                          y={a.y + 3}
                          fill={st.text}
                          fontSize="8.8"
                          fontWeight="700"
                          textAnchor="middle"
                        >
                          {a.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Concise bedside explanation below each trace */}
              <p
                dir={isAr ? "rtl" : "ltr"}
                className={`mt-1.5 text-[9.5px] sm:text-[10.5px] leading-snug ${
                  isLight ? "text-slate-700" : "text-slate-300"
                }`}
              >
                {isAr ? panel.findingAr : panel.findingEn}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
