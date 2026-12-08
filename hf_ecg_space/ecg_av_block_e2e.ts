/**
 * End-to-end proof for the AV-block measurement layer.
 *
 * It renders synthetic 12-lead traces with known P-wave timing (one P per QRS, two P per QRS, or P waves
 * that march through the QRS independently), measures them with lib/ecgAvBlock.ts, feeds the measurements
 * into the hybrid engine, and asserts which diagnoses fire. Nothing is hand-set: the P rate, the P:QRS
 * ratio, the PR interval and the dissociation flag the rules see are all measured from the trace, so a
 * diagnosis that fires proves the whole chain (trace -> measurement -> rule -> code).
 *
 * It also runs the Python mirror (hf_ecg_space/av_block_detector.py) on the identical trace, so the server
 * and the browser can be compared directly.
 *
 * Usage: npx tsx hf_ecg_space/ecg_av_block_e2e.ts [out.json]
 */
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { analyzeAvMultilead, gradeAvBlock } from "@/lib/ecgAvBlock";
import { INITIAL_WIZARD_FEATURES, runHybridEcgDiagnosis, type WizardFeatures } from "@/lib/ecgHybridEngine";

const FS = 250; // 25 mm/s at 10 px/mm
const DURATION_SEC = 10;
const LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];
/** P-wave amplitude per lead in mV: largest in II, then V1, small elsewhere, inverted in aVR. */
const P_AMP: Record<string, number> = {
  I: 0.09, II: 0.14, III: 0.07, aVR: -0.08, aVL: 0.05, aVF: 0.10,
  V1: 0.10, V2: 0.07, V3: 0.05, V4: 0.05, V5: 0.06, V6: 0.07,
};

/** Raised-cosine bump: a P wave, a T wave, or the R/S deflection. */
function bump(out: number[], fs: number, centreSec: number, widthSec: number, amp: number) {
  const half = Math.max(1, Math.round((widthSec / 2) * fs));
  const c = Math.round(centreSec * fs);
  for (let i = -half; i <= half; i++) {
    const idx = c + i;
    if (idx < 0 || idx >= out.length) continue;
    out[idx]! += amp * (0.5 + 0.5 * Math.cos((Math.PI * i) / half));
  }
}

/** Deterministic noise so every run measures the same trace. */
function noise(n: number, sd: number, seed: number): number[] {
  let s = seed >>> 0;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    s = (1664525 * s + 1013904223) >>> 0;
    const u1 = (s % 100000) / 100000;
    s = (1664525 * s + 1013904223) >>> 0;
    const u2 = (s % 100000) / 100000;
    out.push(Math.sqrt(-2 * Math.log(Math.max(u1, 1e-9))) * Math.cos(2 * Math.PI * u2) * sd);
  }
  return out;
}

export interface AvCase {
  diag: string;
  kind: "pos" | "neg";
  id: string;
  note: string;
  /** ventricular rate, i.e. the rate of the QRS complexes */
  qrsBpm: number;
  /** P-wave rate: equal to the ventricular rate in sinus rhythm */
  pBpm: number;
  /** PR interval in ms, for the conducted beats */
  prMs: number;
  /** when true every second P wave is not conducted (2:1 block) */
  twoToOne?: boolean;
  /** when true the P waves march independently of the QRS (complete block) */
  dissociated?: boolean;
  expect: string[];
}

const CASES: AvCase[] = [
  {
    diag: "1AVB", kind: "pos", id: "avblock-first-degree",
    note: "sinus at 70/min with a 260 ms PR: one P per QRS, no dropped beats",
    qrsBpm: 70, pBpm: 70, prMs: 260,
    expect: ["FIRST_DEGREE_AV_BLOCK"],
  },
  {
    diag: "1AVB", kind: "neg", id: "avblock-normal-pr",
    note: "sinus at 70/min with a 160 ms PR: no block",
    qrsBpm: 70, pBpm: 70, prMs: 160,
    expect: ["FIRST_DEGREE_AV_BLOCK", "SECOND_DEGREE_AV_BLOCK", "COMPLETE_HEART_BLOCK"],
  },
  {
    diag: "2AVB", kind: "pos", id: "avblock-2-to-1",
    // The blocked P wave has to fall in a T-P segment to be measurable: at a ventricular rate of 50 with a
    // 200 ms PR it lands 400 ms after the previous QRS, inside the T wave, and the detector abstains (that is
    // the limit the PTB-XL numbers show). 46/min puts it just clear of the T wave, the common geometry of
    // 2:1 block.
    note: "atrial 92/min, ventricular 46/min, every second P not conducted: 2:1 block",
    qrsBpm: 46, pBpm: 92, prMs: 200, twoToOne: true,
    expect: ["HIGH_GRADE_OR_2_TO_1_AV_BLOCK"],
  },
  {
    diag: "3AVB", kind: "pos", id: "avblock-complete",
    note: "atrial 100/min, ventricular 40/min, the P waves march through the QRS: complete block",
    qrsBpm: 40, pBpm: 100, prMs: 200, dissociated: true,
    expect: ["COMPLETE_HEART_BLOCK"],
  },
];

interface Rendered {
  traces: number[][];
  qrsTimes: number[];
  pTimes: number[];
}

function render(c: AvCase): Rendered {
  const n = Math.round(DURATION_SEC * FS);
  const rr = 60 / c.qrsBpm;
  const pp = 60 / c.pBpm;
  const qrsTimes: number[] = [];
  const pTimes: number[] = [];
  // A short warm-up so the first beat is not clipped, then the strip.
  let t = 0.7;
  while (t < DURATION_SEC - 0.3) {
    qrsTimes.push(t);
    t += rr;
  }
  // The P waves sit at a fixed offset before each QRS in sinus rhythm, at the P rate otherwise.
  if (c.dissociated) {
    let tp = 0.30;
    while (tp < DURATION_SEC - 0.3) {
      pTimes.push(tp);
      tp += pp;
    }
  } else if (c.twoToOne) {
    // Every second P wave is blocked, so the P rate is twice the ventricular rate and only the one at
    // PR before the QRS is conducted.
    for (const q of qrsTimes) {
      pTimes.push(q - c.prMs / 1000);
      pTimes.push(q - c.prMs / 1000 - pp);
    }
    pTimes.sort((a, b) => a - b);
  } else {
    for (const q of qrsTimes) pTimes.push(q - c.prMs / 1000);
  }

  const traces: number[][] = [];
  for (let j = 0; j < LEADS.length; j++) {
    const lead = LEADS[j]!;
    const out = new Array<number>(n).fill(0);
    for (const q of qrsTimes) {
      bump(out, FS, q, 0.05, 1.0); // R
      bump(out, FS, q + 0.045, 0.04, -0.18); // S
      bump(out, FS, q + 0.28, 0.20, lead === "V1" ? -0.1 : 0.22); // T
    }
    for (const p of pTimes) {
      if (p > 0.05 && p < DURATION_SEC - 0.05) bump(out, FS, p, 0.09, P_AMP[lead] ?? 0.06);
    }
    const nz = noise(n, 0.012, 12345 + j);
    for (let i = 0; i < n; i++) out[i]! += nz[i]!;
    traces.push(out);
  }
  // traces is lead-major; the detector wants samples x leads.
  const samples: number[][] = [];
  for (let i = 0; i < n; i++) samples.push(traces.map((tr) => tr[i]!));
  return { traces: samples, qrsTimes, pTimes };
}

export interface AvRow {
  diag: string;
  kind: "pos" | "neg";
  id: string;
  codes: string[];
  pass: boolean;
  measured: Record<string, unknown>;
}

function run(c: AvCase): AvRow {
  const { traces } = render(c);
  const av = analyzeAvMultilead(traces, FS, LEADS);
  const graded = gradeAvBlock(av);
  const features: WizardFeatures = {
    ...INITIAL_WIZARD_FEATURES,
    sex: "male",
    age: 55,
    age_band: "age_40_64",
    hr_bpm: c.qrsBpm,
    pr_ms: graded.prMedianMs,
    qrs_ms: 90,
    qt_ms: Math.round(400 * Math.sqrt(60 / c.qrsBpm)),
    axis_deg: 30,
    rhythm_class: "regular",
    rr_cv: av.rrCv ?? undefined,
    max_rr_ratio: av.rrPatternRatio ?? undefined,
    n_beats: av.nBeats,
    p_qrs_ratio: graded.pQrsRatio ?? undefined,
    atrial_rate_bpm: graded.pRateBpm ?? undefined,
    av_dissociation: graded.avDissociation === true,
    nonconducted_p_waves: (graded.pQrsRatio ?? 0) >= 1.25,
  };
  const res = runHybridEcgDiagnosis(features);
  const codes = res.primaryFindings.filter((x) => !x.isDemoted).map((x) => x.code);
  const hit = c.kind === "pos" ? c.expect.every((e) => codes.includes(e)) : c.expect.every((e) => !codes.includes(e));
  return {
    diag: c.diag,
    kind: c.kind,
    id: c.id,
    codes,
    pass: hit,
    measured: {
      nBeats: av.nBeats,
      qrsRate: av.qrsRateBpm,
      pRate: av.pRateBpm,
      ratio: av.pQrsRatio,
      pp: av.ppS,
      trainF1: av.trainF1,
      phaseSpread: av.phaseSpread,
      prMedian: av.prMedianMs,
      prSd: av.prSdMs,
      dissociated: av.avDissociation,
      rateLead: av.rateLead,
      nLeadsUsable: av.nLeadsUsable,
      grade: graded.grade,
      note: graded.note,
    },
  };
}

/** Run the Python mirror on the first case's trace and compare the headline numbers. */
function pythonCrossCheck() {
  const c = CASES[0]!;
  const { traces } = render(c);
  const payload = { fs: FS, leads: LEADS, sig: traces };
  const inPath = "/tmp/av_block_trace.json";
  fs.writeFileSync(inPath, JSON.stringify(payload));
  try {
    const out = execFileSync("python3", ["hf_ecg_space/av_block_detector.py", inPath], {
      encoding: "utf8",
      cwd: process.cwd(),
    });
    return JSON.parse(out) as Record<string, unknown>;
  } catch (e) {
    return { error: String(e) };
  }
}

function main() {
  const rows = CASES.map(run);
  let fails = 0;
  for (const r of rows) {
    if (!r.pass) fails += 1;
    const m = r.measured as Record<string, unknown>;
    console.log(
      `${r.pass ? "PASS" : "FAIL"}  ${r.diag.padEnd(5)} ${r.kind}  ${r.id.padEnd(24)} ${r.codes.join(",") || "-"}` +
        `\n      pRate ${m.pRate} qrsRate ${m.qrsRate} ratio ${m.ratio} pp ${m.pp} f1 ${m.trainF1}` +
        ` spread ${m.phaseSpread} PR ${m.prMedian}±${m.prSd} diss ${m.dissociated} grade ${m.grade} lead ${m.rateLead}`
    );
  }
  const py = pythonCrossCheck();
  if (py && !py.error) {
    const ts = rows[0]!.measured as Record<string, unknown>;
    const checks: Array<[string, unknown, unknown]> = [
      ["pRate", ts.pRate, py.p_rate_bpm],
      ["ratio", ts.ratio, py.p_qrs_ratio],
      ["PR", ts.prMedian, py.pr_median_ms],
      ["beats", ts.nBeats, py.n_beats],
    ];
    let diffs = 0;
    for (const [name, a, b] of checks) {
      const na = typeof a === "number" ? a : null;
      const nb = typeof b === "number" ? b : null;
      const ok = na == null && nb == null ? true : na != null && nb != null && Math.abs(na - nb) <= Math.max(2, Math.abs(na) * 0.02);
      if (!ok) diffs += 1;
      console.log(`  ${ok ? "ok  " : "DIFF"} ${name}: TS ${a} / PY ${b}`);
    }
    console.log(`\nPython mirror on the same trace: ${diffs === 0 ? "identical" : `${diffs} field(s) differ`}`);
    if (diffs > 0) fails += 1;
  } else {
    console.log(`\nPython mirror could not run: ${JSON.stringify(py)}`);
    fails += 1;
  }
  console.log(`\n${rows.length - fails + (fails ? 0 : 0)}/${rows.length} cases pass`);
  if (fails > 0) process.exitCode = 1;
}

main();
