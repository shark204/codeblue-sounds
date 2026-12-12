/**
 * ecgGuards.ts — Canonical clinical guardrails for Code Blue ECG Engine.
 * Principles:
 *   (1a) Contextual ST elevation (Sgarbossa for LBBB/Paced, RBBB V1-V3 exclusion, LVH secondary check)
 *   (1b) Single source of truth for urgency (visible cards === UI badge === JSON finalUrgency)
 *   (2)  AV conduction classification (measured atrial rate only, most-severe first, no silent downgrade)
 *   (3)  Conjunctive (t-norm AND) composite criteria (Pre-Excited AFib requires BOTH irregular RR AND wide QRS)
 *   (4)  Polarity-agnostic slope-energy beat detection + cluster consensus heart rate
 */

export type Urgency = "CRITICAL" | "URGENT" | "ABNORMAL" | "NORMAL";
const RANK: Record<Urgency, number> = { CRITICAL: 3, URGENT: 2, ABNORMAL: 1, NORMAL: 0 };

const median = (a: number[]): number => {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/* =============== (1a) Contextual ST Elevation =============== */
export interface StContext {
  lbbb?: boolean;
  paced?: boolean;
  lvh?: boolean;
  rbbb?: boolean;
}

export interface StFeatures {
  elevMm: Record<string, number>;
  depMm: Record<string, number>;
  qrsPolarity?: Record<string, "pos" | "neg">;
  sDepthMm?: Record<string, number>;
}

export type StLevel = "STEMI" | "STEMI_POSSIBLE_VERIFY" | "SECONDARY_EXPECTED" | "NONE";

const TERRITORIES: string[][] = [
  ["V1", "V2"],
  ["V3", "V4"],
  ["V5", "V6"],
  ["I", "aVL"],
  ["II", "III", "aVF"],
];
const STE_THR = (lead: string) => (lead === "V2" || lead === "V3" ? 2 : 1);

export function classifyStElevation(
  f: StFeatures,
  ctx: StContext
): { level: StLevel; reasons: string[] } {
  const reasons: string[] = [];
  const pol = f.qrsPolarity ?? {};

  // LBBB or Pacemaker: Modified Sgarbossa criteria instead of standard STE thresholds
  if (ctx.lbbb || ctx.paced) {
    const concSTE = Object.entries(f.elevMm).some(([l, v]) => v >= 1 && pol[l] === "pos");
    const concSTD = ["V1", "V2", "V3"].some((l) => (f.depMm[l] ?? 0) >= 1 && pol[l] === "neg");
    const disc5 = Object.entries(f.elevMm).some(([l, v]) => v >= 5 && pol[l] === "neg");
    const excessive = Object.entries(f.elevMm).some(([l, v]) => {
      const s = f.sDepthMm?.[l];
      return pol[l] === "neg" && s != null && s > 0 && v / s >= 0.25;
    });
    const score = (concSTE ? 5 : 0) + (concSTD ? 3 : 0) + (disc5 ? 2 : 0);
    if (score >= 3 || excessive) {
      reasons.push(`Sgarbossa positive (score ${score}${excessive ? ", excessive discordance" : ""})`);
      return { level: "STEMI", reasons };
    }
    if (Object.keys(f.elevMm).length || Object.keys(f.depMm).length) {
      reasons.push("ST-T changes expected with LBBB/pacing; Sgarbossa criteria not met");
      return { level: "SECONDARY_EXPECTED", reasons };
    }
    return { level: "NONE", reasons };
  }

  // RBBB: V1-V3 ST-T changes are secondary; evaluate remaining leads only
  const used = (l: string) => !(ctx.rbbb && ["V1", "V2", "V3"].includes(l));
  const elevated = Object.entries(f.elevMm)
    .filter(([l, v]) => used(l) && v >= STE_THR(l))
    .map(([l]) => l);
  const hasTerritory = TERRITORIES.some((t) => t.filter((l) => elevated.includes(l)).length >= 2);
  const reciprocal = Object.keys(f.depMm).some((l) => (f.depMm[l] ?? 0) >= 0.5);

  if (!hasTerritory) {
    if (ctx.rbbb && Object.keys(f.elevMm).some((l) => ["V1", "V2", "V3"].includes(l))) {
      reasons.push("V1-V3 ST-T changes are expected with RBBB");
      return { level: "SECONDARY_EXPECTED", reasons };
    }
    return { level: "NONE", reasons };
  }

  // LVH: STE confined to V1-V3 without reciprocal depression is likely secondary
  if (ctx.lvh && elevated.every((l) => ["V1", "V2", "V3"].includes(l)) && !reciprocal) {
    reasons.push("STE confined to V1-V3 in LVH without reciprocal depression: verify (likely secondary)");
    return { level: "STEMI_POSSIBLE_VERIFY", reasons };
  }

  reasons.push(`STE in contiguous leads (${elevated.join(", ")})${reciprocal ? " with reciprocal depression" : ""}`);
  return { level: "STEMI", reasons };
}

/* =============== (1b) Single Source of Truth for Urgency =============== */
export interface Dx {
  code: string;
  urgency: Urgency;
}

export interface Rewrite {
  code: string;
  reason: string;
  action: "suppress" | "demote";
  demoteTo?: Urgency;
  newCode?: string;
}

export interface ViewModel {
  visible: Dx[];
  suppressed: { dx: Dx; reason: string }[];
  finalUrgency: Urgency;
}

export function buildViewModel(all: Dx[], rewrites: Rewrite[]): ViewModel {
  const visible: Dx[] = [];
  const suppressed: { dx: Dx; reason: string }[] = [];
  for (const d of all) {
    const r = rewrites.find((x) => x.code === d.code);
    if (!r) {
      visible.push(d);
      continue;
    }
    if (r.action === "suppress") {
      suppressed.push({ dx: d, reason: r.reason });
    } else {
      visible.push({ code: r.newCode ?? d.code, urgency: r.demoteTo ?? d.urgency });
    }
  }
  const finalUrgency = visible.reduce<Urgency>(
    (m, d) => (RANK[d.urgency] > RANK[m] ? d.urgency : m),
    "NORMAL"
  );
  return { visible, suppressed, finalUrgency };
}

export function maxUrgencyOf(items: Array<{ urgency: Urgency }>): Urgency {
  return items.reduce<Urgency>((m, d) => (RANK[d.urgency] > RANK[m] ? d.urgency : m), "NORMAL");
}

export function assertConsistent(vm: ViewModel, uiBadge: Urgency, jsonUrgency: Urgency): void {
  const max = maxUrgencyOf(vm.visible);
  if (vm.finalUrgency !== max || uiBadge !== max || jsonUrgency !== max) {
    throw new Error(`urgency mismatch: vm=${vm.finalUrgency} max=${max} badge=${uiBadge} json=${jsonUrgency}`);
  }
}

/* =============== (2) AV Conduction Classification =============== */
export interface AvFeatures {
  atrialRate?: number | null;
  ventRate?: number | null;
  ppCv?: number | null;
  rrCv?: number | null;
  prCv?: number | null;
  atrialSource: "measured" | "ai_estimate" | "unknown";
}

export type AvLabel =
  | "ATRIAL_TACHYARRHYTHMIA"
  | "NO_BLOCK_1_TO_1"
  | "TWO_TO_ONE_AVB"
  | "COMPLETE_HEART_BLOCK"
  | "HIGH_GRADE_AVB_POSSIBLE"
  | "INDETERMINATE";

export function classifyAv(f: AvFeatures): { label: AvLabel; severity: Urgency; why: string } {
  if (f.atrialSource !== "measured" || f.atrialRate == null || f.ventRate == null || f.ventRate <= 0) {
    return {
      label: "INDETERMINATE",
      severity: "ABNORMAL",
      why: "atrial rate not measured: no AV-block degree may be asserted",
    };
  }
  const { atrialRate: A, ventRate: V } = f;
  const r = A / V;
  const ppCv = f.ppCv ?? 1;
  const rrCv = f.rrCv ?? 1;
  const prCv = f.prCv ?? NaN;

  if (A >= 230) {
    return {
      label: "ATRIAL_TACHYARRHYTHMIA",
      severity: "URGENT",
      why: "atrial rate >= 230/min: flutter/fib physiology, not AV block labeling",
    };
  }
  if (Math.abs(r - 1) <= 0.1) {
    return { label: "NO_BLOCK_1_TO_1", severity: "NORMAL", why: "A:V ≈ 1:1" };
  }

  // Most severe first: Complete Heart Block (AV dissociation)
  const complete = V <= 60 && ppCv <= 0.15 && rrCv <= 0.2 && prCv >= 0.25 && A > 1.2 * V;
  const two1 = Math.abs(r - 2) <= 0.12 && ppCv <= 0.12 && rrCv <= 0.12 && prCv <= 0.1 && A >= 50 && A <= 140;
  if (complete) {
    return {
      label: "COMPLETE_HEART_BLOCK",
      severity: "CRITICAL",
      why: `A:V=${r.toFixed(2)}, PR varies (CV ${prCv.toFixed(2)}): AV dissociation`,
    };
  }
  if (two1) {
    return {
      label: "TWO_TO_ONE_AVB",
      severity: "URGENT",
      why: `A:V≈2, PR constant (CV ${prCv.toFixed(2)})`,
    };
  }
  if (A > 1.2 * V && V <= 60) {
    return {
      label: "HIGH_GRADE_AVB_POSSIBLE",
      severity: "CRITICAL",
      why: "more P than QRS with slow ventricular rate but criteria ambiguous: treat as possible high-grade block",
    };
  }
  return { label: "INDETERMINATE", severity: "ABNORMAL", why: "criteria not met" };
}

/* =============== (3) Conjunctive (AND / t-norm) Composite Guard =============== */
export interface Part {
  name: string;
  c: number | null;
  necessary: boolean;
}

export type CompositeStatus = "confirmed" | "unverified" | "vetoed";
const VETO_BELOW = 0.2;

export function conjunctive(
  parts: Part[],
  confirmAt = 0.5
): { status: CompositeStatus; confidence: number; reason: string } {
  for (const p of parts) {
    if (p.necessary && p.c != null && p.c < VETO_BELOW) {
      return { status: "vetoed", confidence: 0, reason: `necessary feature absent: ${p.name}` };
    }
  }
  if (parts.some((p) => p.necessary && p.c == null)) {
    return { status: "unverified", confidence: 0, reason: "a necessary feature was not measured" };
  }
  const known = parts.filter((p) => p.c != null).map((p) => p.c as number);
  const conf = known.reduce((a, b) => a * b, 1);
  return {
    status: conf >= confirmAt ? "confirmed" : "unverified",
    confidence: conf,
    reason: "all necessary features present",
  };
}

export interface PreAfFeatures {
  rrCv?: number | null;
  qrsMs?: number | null;
  deltaEvidence?: number | null;
  shortestRrMs?: number | null;
}

export function preExcitedAf(f: PreAfFeatures) {
  const irregular = f.rrCv == null ? null : Math.min(1, Math.max(0, (f.rrCv - 0.08) / 0.12));
  const wide = f.qrsMs == null ? null : Math.min(1, Math.max(0, (f.qrsMs - 100) / 30));
  const fast = f.shortestRrMs == null ? null : f.shortestRrMs <= 300 ? 1 : 0.5;
  return conjunctive([
    { name: "irregularly irregular RR", c: irregular, necessary: true },
    { name: "wide QRS", c: wide, necessary: true },
    { name: "accessory pathway evidence (delta/varying morphology)", c: f.deltaEvidence ?? null, necessary: false },
    { name: "very short RR", c: fast, necessary: false },
  ]);
}

/* =============== (4) Polarity-Agnostic Slope-Energy Beat & Consensus HR =============== */
export interface LeadSignal {
  name: string;
  x: number[];
  fs: number;
}

const movingAvg = (x: number[], w: number): number[] => {
  const n = x.length;
  const pre = new Float64Array(n + 1);
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) pre[i + 1] = pre[i]! + x[i]!;
  const h = Math.floor(w / 2);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - h);
    const b = Math.min(n - 1, i + h);
    out[i] = (pre[b + 1]! - pre[a]!) / (b - a + 1);
  }
  return out;
};

export function slopeEnergyBeats(x: number[], fs: number): number[] {
  const n = x.length;
  const d = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i++) d[i] = ((x[i + 1]! - x[i - 1]!) * fs) / 2;
  const es = movingAvg(
    d.map((v) => v * v),
    Math.max(1, Math.round(0.08 * fs))
  );
  const sorted = [...es].sort((a, b) => a - b);
  const thr = 0.3 * sorted[Math.floor(0.99 * (n - 1))]!;
  const refr = Math.round(0.25 * fs);
  const pk: number[] = [];
  for (let i = 1; i < n - 1; i++) {
    if (es[i]! >= thr && es[i]! >= es[i - 1]! && es[i]! >= es[i + 1]!) {
      const last = pk[pk.length - 1];
      if (last === undefined || i - last >= refr) pk.push(i);
      else if (es[i]! > es[last]!) pk[pk.length - 1] = i;
    }
  }
  return pk;
}

export function rateFromPeaks(pk: number[], fs: number): number | null {
  if (pk.length < 4) return null;
  const rr = pk.slice(1).map((p, i) => (p - pk[i]!) / fs);
  return 60 / median(rr);
}

export interface RateConsensus {
  bpm: number | null;
  quality: "high" | "medium" | "low" | "none";
  agreeing: string[];
  flagged: { name: string; issue: "double_count" | "missed_beats" | "outlier" }[];
}

export function consensusRate(per: { name: string; bpm: number | null }[]): RateConsensus {
  const v = per.filter((p): p is { name: string; bpm: number } => p.bpm != null && p.bpm > 0);
  if (v.length < 2) return { bpm: null, quality: "none", agreeing: [], flagged: [] };
  let best: typeof v = [];
  for (const c of v) {
    const grp = v.filter((p) => Math.abs(Math.log(p.bpm / c.bpm)) <= 0.1);
    if (grp.length > best.length) best = grp;
  }
  const ref = median(best.map((p) => p.bpm));
  const flagged: RateConsensus["flagged"] = [];
  for (const p of v) {
    if (best.includes(p)) continue;
    const lr = Math.log(p.bpm / ref);
    if (Math.abs(lr - Math.LN2) <= 0.12) flagged.push({ name: p.name, issue: "double_count" });
    else if (Math.abs(lr + Math.LN2) <= 0.12) flagged.push({ name: p.name, issue: "missed_beats" });
    else flagged.push({ name: p.name, issue: "outlier" });
  }
  const quality =
    best.length >= Math.max(3, Math.ceil(0.5 * v.length))
      ? "high"
      : best.length >= 2
        ? "medium"
        : "low";
  return {
    bpm: best.length >= 2 ? Math.round(ref * 10) / 10 : null,
    quality,
    agreeing: best.map((p) => p.name),
    flagged,
  };
}

export function robustHeartRate(leads: LeadSignal[]): RateConsensus {
  return consensusRate(leads.map((l) => ({ name: l.name, bpm: rateFromPeaks(slopeEnergyBeats(l.x, l.fs), l.fs) })));
}
