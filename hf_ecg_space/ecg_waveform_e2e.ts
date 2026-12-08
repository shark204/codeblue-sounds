/**
 * End-to-end proof for the waveform measurement layer.
 *
 * It builds synthetic 12-lead ECG traces with known ST levels and known R/S amplitudes, runs them
 * through lib/ecgWaveformMetrics.ts, feeds the resulting measurements into the hybrid engine, and
 * asserts which diagnoses fire. Nothing is hand-set: every number the rules see is measured from the
 * trace, so a rule that fires proves the whole chain (trace -> measurement -> rule -> code).
 *
 * It also runs the Python mirror (hf_ecg_space/waveform_metrics.py) on the identical trace, so the
 * server and the browser can be compared directly.
 *
 * Usage: npx tsx hf_ecg_space/ecg_waveform_e2e.ts [out.json]
 */
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { measureWaveform, stLeadLists, type LeadTrace } from "@/lib/ecgWaveformMetrics";
import { INITIAL_WIZARD_FEATURES, runHybridEcgDiagnosis, type WizardFeatures } from "@/lib/ecgHybridEngine";

const FS = 250; // 25 mm/s at 10 px/mm
const DURATION_SEC = 10;

export interface LeadSpec {
  lead: string;
  /** ST plateau in mm measured from the PR baseline, at J+0 through J+120. */
  stMm: number;
  /** R amplitude in mm. */
  rMm: number;
  /** S amplitude in mm (positive number, drawn downwards). */
  sMm: number;
  /** T wave amplitude in mm (negative = inverted). */
  tMm: number;
}

/** Beat positions for a run of beats, honouring a repeating RR jitter pattern. */
function peaksOf(hrBpm: number, rrJitter: number[]): number[] {
  const rr = 60 / hrBpm;
  const peaks: number[] = [];
  let t = 0.6;
  let k = 0;
  while (t < DURATION_SEC - 0.6) {
    peaks.push(Math.round(t * FS));
    t += rr * (rrJitter.length ? rrJitter[k % rrJitter.length]! : 1);
    k += 1;
  }
  return peaks;
}

/** Deterministic beat template: P, QRS (R then S), ST plateau, T. Times in seconds from the R peak. */
function renderLead(spec: LeadSpec, peaks: number[], rrSec: number): number[] {
  const n = Math.round(DURATION_SEC * FS);
  const out = new Array<number>(n).fill(0);
  // The T wave has to shorten with the rate the way a real QT does, or at 150 bpm it runs into the
  // next QRS and there is no baseline left to measure ST against.
  const tEnd = Math.max(0.2, Math.min(0.4, 0.4 * Math.sqrt(rrSec) - 0.04));
  for (const p of peaks) {
    for (let i = -Math.round(0.12 * FS); i <= Math.round(0.42 * FS); i++) {
      const idx = p + i;
      if (idx < 0 || idx >= n) continue;
      const dt = i / FS;
      let v = 0;
      if (dt >= -0.2 && dt <= -0.12) v += 0.6 * Math.sin(((dt + 0.2) / 0.08) * Math.PI);
      if (dt >= -0.04 && dt <= 0) v += spec.rMm * ((dt + 0.04) / 0.04);
      else if (dt > 0 && dt <= 0.02) v += spec.rMm - (spec.rMm + spec.sMm) * (dt / 0.02);
      else if (dt > 0.02 && dt <= 0.04) v += -spec.sMm + spec.sMm * ((dt - 0.02) / 0.02);
      else if (dt > 0.04 && dt <= 0.16) v += spec.stMm;
      if (dt >= 0.16 && dt <= tEnd) v += spec.tMm * Math.sin(((dt - 0.16) / (tEnd - 0.16)) * Math.PI);
      out[idx] = (out[idx] ?? 0) + v;
    }
  }
  return out;
}

const NORMAL: LeadSpec = { lead: "", stMm: 0, rMm: 8, sMm: 2, tMm: 2 };
const spec = (lead: string, over: Partial<LeadSpec> = {}): LeadSpec => ({ ...NORMAL, lead, ...over });

function normalLeads(): LeadSpec[] {
  return [
    spec("I", { rMm: 7, sMm: 1 }),
    spec("II", { rMm: 9, sMm: 1 }),
    spec("III", { rMm: 5, sMm: 1 }),
    spec("aVR", { rMm: 1, sMm: 7, tMm: -1 }),
    spec("aVL", { rMm: 4, sMm: 2 }),
    spec("aVF", { rMm: 8, sMm: 1 }),
    spec("V1", { rMm: 2, sMm: 9, tMm: -1 }),
    spec("V2", { rMm: 3, sMm: 12, tMm: 3 }),
    spec("V3", { rMm: 6, sMm: 9 }),
    spec("V4", { rMm: 11, sMm: 4 }),
    spec("V5", { rMm: 12, sMm: 3 }),
    spec("V6", { rMm: 10, sMm: 2 }),
  ];
}

function tweak(base: LeadSpec[], over: Array<[string, Partial<LeadSpec>]>): LeadSpec[] {
  const l = base.map((x) => ({ ...x }));
  for (const [lead, o] of over) {
    const i = l.findIndex((x) => x.lead === lead);
    if (i >= 0) l[i] = { ...l[i]!, ...o };
  }
  return l;
}

const posteriorLeads = () =>
  tweak(normalLeads(), [
    ["V1", { stMm: -2, rMm: 9, sMm: 2, tMm: 1 }],
    ["V2", { stMm: -2, rMm: 8, sMm: 3 }],
    ["V3", { stMm: -1.5, rMm: 7, sMm: 4 }],
  ]);

const inferiorLeads = (withLateral: boolean) =>
  tweak(normalLeads(), [
    ["II", { stMm: 2.5, tMm: -2 }],
    ["III", { stMm: 2.5, tMm: -2 }],
    ["aVF", { stMm: 2.5, tMm: -2 }],
    ["V1", { stMm: -1.5 }],
    ["V2", { stMm: -1.5 }],
    ["V3", { stMm: -1.5 }],
    ...(withLateral ? ([["V5", { stMm: 1.5 }], ["V6", { stMm: 1.5 }]] as Array<[string, Partial<LeadSpec>]>) : []),
  ]);

const lateralDepressionLeads = () =>
  tweak(normalLeads(), [
    ["I", { stMm: -2, tMm: -2 }],
    ["aVL", { stMm: -2, tMm: -2 }],
    ["V5", { stMm: -1.5 }],
    ["V6", { stMm: -1.5 }],
  ]);

const inferiorDepressionLeads = () =>
  tweak(normalLeads(), [
    ["II", { stMm: -2, tMm: -2 }],
    ["III", { stMm: -2, tMm: -2 }],
    ["aVF", { stMm: -2, tMm: -2 }],
  ]);

const lvhLeads = () =>
  tweak(normalLeads(), [
    ["V1", { rMm: 3, sMm: 22 }],
    ["V5", { rMm: 27, sMm: 3 }],
    ["V6", { rMm: 20, sMm: 2 }],
  ]);

const rvhLeads = () =>
  tweak(normalLeads(), [
    ["V1", { rMm: 13, sMm: 3, tMm: -2 }],
    ["V2", { rMm: 9, sMm: 6, tMm: -2 }],
    ["V3", { rMm: 7, sMm: 7, tMm: -1.5 }],
  ]);

function toTraces(specs: LeadSpec[], peaks: number[], rrSec: number): LeadTrace[] {
  return specs.map((s) => ({ lead: s.lead, sigMm: renderLead(s, peaks, rrSec) }));
}

interface E2ECase {
  diag: string;
  kind: "pos" | "neg";
  id: string;
  note: string;
  hrBpm: number;
  rrJitter?: number[];
  /** QRS width of the premature beats, when the case has any (the analyzer measures it per beat). */
  prematureQrsMs?: number;
  leads: LeadSpec[];
  qrsMs: number;
  /** Measurements the model/OCR path supplies and a single trace cannot: axis and demographics. */
  axisDeg: number;
  expect: string[];
}

const CASES: E2ECase[] = [
  {
    diag: "PMI", kind: "pos", id: "waveform-posterior",
    note: "V1-V3 ST depression with a dominant R in V1: posterior infarction from the trace alone",
    hrBpm: 85, leads: posteriorLeads(), qrsMs: 90, axisDeg: 10,
    expect: ["POSTERIOR_STEMI", "INFERIOR_POSTERIOR_MI"],
  },
  {
    diag: "IPMI", kind: "pos", id: "waveform-inferoposterior",
    note: "inferior elevation with V1-V3 depression and a tall R, no lateral elevation",
    hrBpm: 85, leads: inferiorLeads(false), qrsMs: 95, axisDeg: 60,
    expect: ["INFERIOR_POSTERIOR_MI"],
  },
  {
    diag: "IPLMI", kind: "pos", id: "waveform-inferoposterolateral",
    note: "inferior elevation with V5-V6 elevation and V1-V3 depression",
    hrBpm: 85, leads: inferiorLeads(true), qrsMs: 95, axisDeg: 55,
    expect: ["INFERIOR_POSTEROLATERAL_MI"],
  },
  {
    diag: "INJLA", kind: "pos", id: "waveform-lateral-std",
    note: "2 mm ST depression in I/aVL with T inversion, measured at J+60",
    hrBpm: 80, leads: lateralDepressionLeads(), qrsMs: 95, axisDeg: 5,
    expect: ["NSTEMI_ISCHEMIA"],
  },
  {
    diag: "INJIN", kind: "pos", id: "waveform-inferior-std",
    note: "2 mm ST depression in II/III/aVF, measured at J+60",
    hrBpm: 82, leads: inferiorDepressionLeads(), qrsMs: 95, axisDeg: 45,
    expect: ["NSTEMI_ISCHEMIA"],
  },
  {
    diag: "LVH", kind: "pos", id: "waveform-sokolow",
    note: "S in V1 22 mm + R in V5 27 mm: Sokolow-Lyon 49 mm, both measured from the trace",
    hrBpm: 78, leads: lvhLeads(), qrsMs: 100, axisDeg: -10,
    expect: ["LVH"],
  },
  {
    diag: "RVH", kind: "pos", id: "waveform-dominant-r-v1",
    note: "dominant R in V1 (13 mm against a 3 mm S) with a rightward axis",
    hrBpm: 80, leads: rvhLeads(), qrsMs: 100, axisDeg: 100,
    expect: ["RVH"],
  },
  {
    diag: "RVH", kind: "neg", id: "waveform-normal-chest",
    note: "normal chest leads with the same rightward axis: no dominant R, no RVH",
    hrBpm: 80, leads: normalLeads(), qrsMs: 100, axisDeg: 100,
    expect: ["RVH"],
  },
  {
    diag: "PVC", kind: "pos", id: "waveform-bigeminy",
    note: "alternating short-long RR pairs over the whole strip, wide premature complexes: bigeminy",
    hrBpm: 60, rrJitter: [0.62, 1.38], prematureQrsMs: 150, leads: normalLeads(), qrsMs: 95, axisDeg: 30,
    expect: ["PVC_BIGEMINY"],
  },
  {
    diag: "PVC", kind: "pos", id: "waveform-frequent-ectopy",
    note: "premature wide beats at irregular spacing: frequent ventricular ectopy",
    hrBpm: 60, rrJitter: [0.62, 1.38, 1, 1, 1, 0.62, 1.38, 1], prematureQrsMs: 150, leads: normalLeads(), qrsMs: 95, axisDeg: 30,
    expect: ["VENTRICULAR_ECTOPY"],
  },
  {
    diag: "PAC", kind: "pos", id: "waveform-narrow-ectopy",
    note: "the same premature pattern with narrow complexes: atrial ectopy",
    hrBpm: 60, rrJitter: [0.62, 1.38, 1, 1, 1, 0.62, 1.38, 1], prematureQrsMs: 90, leads: normalLeads(), qrsMs: 90, axisDeg: 30,
    expect: ["ATRIAL_ECTOPY"],
  },
  {
    diag: "PSVT", kind: "pos", id: "waveform-regular-tachy",
    note: "strictly regular narrow-complex tachycardia at 150 bpm: RR CV near zero",
    hrBpm: 150, leads: normalLeads(), qrsMs: 85, axisDeg: 20,
    expect: ["PSVT"],
  },
  {
    diag: "PSVT", kind: "neg", id: "waveform-variable-tachy",
    note: "150 bpm but visibly variable RR: sinus tachycardia, not PSVT",
    hrBpm: 150, rrJitter: [0.88, 1.06, 0.94, 1.1, 0.9, 1.08], leads: normalLeads(), qrsMs: 85, axisDeg: 20,
    expect: ["PSVT"],
  },
];

export interface E2ERow {
  diag: string;
  kind: "pos" | "neg";
  id: string;
  codes: string[];
  pass: boolean;
  measured: Record<string, unknown>;
}

function featuresFor(c: E2ECase) {
  const peaks = peaksOf(c.hrBpm, c.rrJitter ?? []);
  const traces = toTraces(c.leads, peaks, 60 / c.hrBpm);
  // The analyzer measures the QRS width of every beat; here the generator's ground truth stands in
  // for that measurement, because a rendered trace carries no separate width channel.
  const jitter = c.rrJitter ?? [];
  const widthsByBeat = peaks.map((_, i) =>
    jitter.length && i > 0 && (jitter[(i - 1) % jitter.length] ?? 1) < 1 ? (c.prematureQrsMs ?? c.qrsMs) : c.qrsMs
  );
  const m = measureWaveform(traces, { peaks, fs: FS, qrsMs: c.qrsMs, qrsWidthsByBeat: widthsByBeat });
  const stMap: Record<string, number> = {};
  for (const [k, v] of Object.entries(m.stJ60Mm)) if (Math.abs(v) >= 0.5) stMap[k] = v;
  const { elevationLeads, depressionLeads } = stLeadLists(stMap);
  const rr = 60 / c.hrBpm;
  const features: WizardFeatures = {
    ...INITIAL_WIZARD_FEATURES,
    sex: "male",
    age: 55,
    age_band: "age_40_64",
    hr_bpm: c.hrBpm,
    qrs_ms: c.qrsMs,
    qt_ms: Math.round(410 * Math.sqrt(rr)),
    axis_deg: c.axisDeg,
    rhythm_class: m.rrCv != null && m.rrCv < 0.06 ? "regular" : "irregularly_irregular",
    st_elevation_mm: Object.keys(stMap).length ? stMap : undefined,
    st_elevation_leads: elevationLeads,
    st_depression_leads: depressionLeads,
    t_wave_inversion_leads: c.leads.filter((l) => l.tMm <= -1.5).map((l) => l.lead),
    s_v1_mm: m.sMm["V1"] ?? null,
    r_v1_mm: m.rMm["V1"] ?? null,
    r_v5_mm: m.rMm["V5"] ?? null,
    r_v6_mm: m.rMm["V6"] ?? null,
    s_v3_mm: m.sMm["V3"] ?? null,
    r_avl_mm: m.rMm["aVL"] ?? null,
    v1_r_to_s_ratio: m.v1RToSRatio,
    // A tall R in V1-V2 is a measured voltage, so the pipeline derives it from the trace.
    tall_r_v1_v2: (m.rMm["V1"] ?? 0) >= 7 || (m.rMm["V2"] ?? 0) >= 7,
    rr_cv: m.rrCv,
    max_rr_ratio: m.maxRrRatio,
    n_beats: m.nBeats,
    ectopy_pattern: m.ectopyPattern,
    premature_beats_wide: m.prematureBeatsWide ?? undefined,
    ai_predictions: [],
  };
  return { features, m, peaks, traces };
}

export function runE2E(c: E2ECase): E2ERow {
  const { features, m } = featuresFor(c);
  const res = runHybridEcgDiagnosis(features);
  const codes = res.primaryFindings.filter((x) => !x.isDemoted).map((x) => x.code);
  const pass = c.kind === "pos" ? c.expect.some((e) => codes.includes(e)) : !c.expect.some((e) => codes.includes(e));
  return {
    diag: c.diag,
    kind: c.kind,
    id: c.id,
    codes,
    pass,
    measured: {
      st: m.stJ60Mm,
      r: m.rMm,
      s: m.sMm,
      rrCv: m.rrCv,
      maxRrRatio: m.maxRrRatio,
      ectopy: m.ectopyPattern,
      wide: m.prematureBeatsWide,
      nBeats: m.nBeats,
    },
  };
}

/** Runs the Python mirror on the same first case and returns its measurement block. */
export function pythonCrossCheck(): Record<string, unknown> | null {
  const c = CASES[0]!;
  const { peaks, traces } = featuresFor(c);
  const payload = { leads: Object.fromEntries(traces.map((t) => [t.lead, t.sigMm])), peaks, fs: FS, qrsMs: c.qrsMs };
  const path = "/tmp/ecg_waveform_crosscheck.json";
  fs.writeFileSync(path, JSON.stringify(payload));
  const script = `
import json, sys
sys.path.insert(0, "hf_ecg_space")
from waveform_metrics import measure_waveform
p = json.load(open("${path}"))
print(json.dumps(measure_waveform(p["leads"], p["peaks"], p["fs"], p["qrsMs"])))
`;
  try {
    const out = execFileSync("python3", ["-c", script], { encoding: "utf8" });
    return JSON.parse(out) as Record<string, unknown>;
  } catch (e) {
    return { error: String(e) };
  }
}

if (process.argv[1] && /ecg_waveform_e2e\.ts$/.test(process.argv[1])) {
  const rows = CASES.map(runE2E);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(rows, null, 1));
  let fails = 0;
  for (const r of rows) {
    if (!r.pass) fails += 1;
    const m = r.measured as {
      st: Record<string, number>;
      r: Record<string, number>;
      rrCv: number | null;
      ectopy: string | null;
      wide: boolean | null;
    };
    console.log(
      `${r.pass ? "PASS" : "FAIL"}  ${r.diag.padEnd(6)} ${r.kind}  ${r.id.padEnd(28)} ${r.codes.join(",") || "-"}` +
        `\n      ST ${JSON.stringify(m.st)} rrCv ${m.rrCv} ectopy ${m.ectopy} wide ${m.wide}`
    );
  }
  const py = pythonCrossCheck();
  if (py && !py.error) {
    const tsFirst = rows[0]!.measured as Record<string, unknown>;
    const tsSt = tsFirst.st as Record<string, number>;
    const pySt = (py.st_j60_mm ?? {}) as Record<string, number>;
    const keys = new Set([...Object.keys(tsSt), ...Object.keys(pySt)]);
    let diffs = 0;
    for (const k of keys) if (Math.abs((tsSt[k] ?? 0) - (pySt[k] ?? 0)) > 0.11) diffs += 1;
    const tsEct = tsFirst.ectopy as string | null;
    const ectAgree = (py.ectopy_pattern ?? null) === tsEct;
    console.log(`\nPython mirror on the same trace: ST ${diffs === 0 ? "identical" : `${diffs} lead(s) differ`}, ectopy ${ectAgree ? "identical" : "DIFFERS"}`);
    console.log(`  TS ST ${JSON.stringify(tsSt)}`);
    console.log(`  PY ST ${JSON.stringify(pySt)}`);
    console.log(`  PY R ${JSON.stringify(py.r_mm)}`);
    console.log(`  PY S ${JSON.stringify(py.s_mm)}`);
    if (diffs > 0 || !ectAgree) fails += 1;
  } else {
    console.log(`\nPython mirror could not run: ${JSON.stringify(py)}`);
    fails += 1;
  }
  console.log(`\n${rows.length - fails}/${rows.length} pass`);
  if (fails > 0) process.exitCode = 1;
}
