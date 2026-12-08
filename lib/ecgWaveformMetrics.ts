/**
 * Waveform measurements the rule layer needs but the classifier cannot supply.
 *
 * The rules in lib/ecgRules.ts decide posterior infarction, per-lead ischemia, Sokolow-Lyon
 * hypertrophy and ectopy from measurements that only the waveform carries: the ST level in each
 * lead at J+60, the R and S amplitudes in the chest leads, the RR series, and the premature-beat
 * pattern. This module computes them from a digitised lead trace and nothing else, so the same
 * numbers can be produced by the client-side image engine and by the server-side analyzer.
 *
 * Every function is pure: same trace in, same numbers out, no state and no DOM. All amplitudes are
 * in millimetres of standard calibration (10 mm/mV), all times in seconds unless named _ms.
 */

/**
 * Split a signed per-lead ST map into the two lead lists the rules read.
 *
 * The rules decide elevation territory from the elevation list and the ischemia mirror from the
 * depression list, so a signed map handed over with every lead in the elevation list makes every
 * depression look like an infarct. That exact mistake turned ST depression into STEMI in the first
 * end-to-end run, which is why the split lives here and not in each caller.
 */
export function stLeadLists(stMm: Record<string, number>, depressionCutoffMm = -1): {
  elevationLeads: string[];
  depressionLeads: string[];
} {
  const elevationLeads: string[] = [];
  const depressionLeads: string[] = [];
  for (const [lead, v] of Object.entries(stMm)) {
    if (!Number.isFinite(v)) continue;
    if (v >= 0.5) elevationLeads.push(lead);
    else if (v <= depressionCutoffMm) depressionLeads.push(lead);
  }
  return { elevationLeads, depressionLeads };
}

export interface LeadTrace {
  /** Lead name exactly as the rules spell it: I, II, III, aVR, aVL, aVF, V1..V6. */
  lead: string;
  /** Trace samples in millimetres, baseline-corrected or not; the functions remove the baseline. */
  sigMm: number[];
  /**
   * R peaks for this lead's own trace. A 12-lead grid draws each column on its own time origin, so a
   * column cannot borrow the rhythm strip's peak positions; when absent the primary peaks are used.
   */
  peaks?: number[];
  /** Samples per second for this lead's trace, when it differs from the primary trace. */
  fs?: number;
}

export interface BeatAmplitudes {
  rMm: number;
  sMm: number;
}

export interface RrMetrics {
  rrCv: number | null;
  maxRrRatio: number | null;
  nBeats: number;
  rrSeries: number[];
}

export interface EctopyResult {
  pattern: "bigeminy" | "trigeminy" | "frequent" | null;
  prematureBeatsWide: boolean | null;
  prematureFraction: number;
}

export interface WaveformMetrics {
  /** Signed ST level in millimetres at J+60 for every lead that could be measured. */
  stJ60Mm: Record<string, number>;
  /** R and S amplitude in millimetres for every lead that could be measured. */
  rMm: Record<string, number>;
  sMm: Record<string, number>;
  v1RToSRatio: number | null;
  rrCv: number | null;
  maxRrRatio: number | null;
  nBeats: number;
  ectopyPattern: "bigeminy" | "trigeminy" | "frequent" | null;
  prematureBeatsWide: boolean | null;
  prematureFraction: number;
  /** Leads the scan could measure, for the provenance line. */
  leadsMeasured: string[];
}

/** Default QRS width used to place the J point when the width itself was not measured. */
const DEFAULT_QRS_MS = 90;

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1]! + s[mid]!) / 2 : s[mid]!;
}

function usableQrsMs(qrsMs: number | null | undefined): number {
  return typeof qrsMs === "number" && Number.isFinite(qrsMs) && qrsMs > 40 && qrsMs < 240
    ? qrsMs
    : DEFAULT_QRS_MS;
}

/**
 * Baseline for one beat: the flattest 60 ms window before the QRS.
 *
 * A fixed 140-to-55 ms window is the PR segment at normal rates, but at 140 bpm and above that window
 * sits on the preceding T wave and every ST level comes out falsely depressed. Searching the whole
 * interval since the previous R for the flattest window lands on the PR segment at normal rates and
 * on the T-P junction at tachycardia, which is where the true baseline is in both cases.
 */
function baselineBefore(sigMm: number[], peak: number, prevPeak: number | null, fs: number): number | null {
  const from =
    prevPeak != null && prevPeak < peak - 4
      ? prevPeak + Math.round(0.14 * fs)
      : peak - Math.round(0.14 * fs);
  const to = peak - Math.round(0.02 * fs);
  if (to - from < 4 || to > sigMm.length) return null;
  const win = Math.max(3, Math.round(0.06 * fs));
  let best: { range: number; med: number } | null = null;
  for (let s = from; s + win <= to; s++) {
    let mn = Infinity;
    let mx = -Infinity;
    for (let i = s; i < s + win; i++) {
      const v = sigMm[i]!;
      if (v < mn) mn = v;
      if (v > mx) mx = v;
    }
    const range = mx - mn;
    if (!best || range < best.range) best = { range, med: median(sigMm.slice(s, s + win)) };
  }
  if (best) return best.med;
  const b0 = Math.max(0, Math.floor(peak - 0.14 * fs));
  const b1 = Math.max(b0 + 1, Math.floor(peak - 0.055 * fs));
  return b1 > b0 ? median(sigMm.slice(b0, b1)) : null;
}

/**
 * ST level at J+60 ms, the measurement the ischemia rules are written against.
 *
 * The J point is taken as QRS onset + the measured QRS width, and with the R peak at the middle of
 * the QRS that puts it half a QRS width after the peak. The sample window is J+50 to J+70 ms and the
 * value is the median across beats, so one noisy complex cannot move the lead.
 */
export function stAtJ60(
  sigMm: number[],
  peaks: number[],
  fs: number,
  qrsMs: number | null | undefined
): number | null {
  if (!sigMm || sigMm.length < 8 || !peaks || peaks.length < 2 || !Number.isFinite(fs) || fs <= 0) return null;
  const qrs = usableQrsMs(qrsMs);
  const jOffset = (qrs / 2 / 1000) * fs;
  const w0 = Math.round(jOffset + 0.05 * fs);
  const w1 = Math.round(jOffset + 0.07 * fs);
  const vals: number[] = [];
  for (let bi = 0; bi < peaks.length; bi++) {
    const p = peaks[bi]!;
    const base = baselineBefore(sigMm, p, bi > 0 ? peaks[bi - 1]! : null, fs);
    if (base == null) continue;
    const s0 = p + w0;
    const s1 = p + w1;
    if (s0 < 0 || s1 >= sigMm.length || s1 - s0 < 1) continue;
    vals.push(median(sigMm.slice(s0, s1 + 1)) - base);
  }
  return vals.length >= 2 ? round1(median(vals)) : null;
}

/** R and S amplitude in millimetres, measured from the PR baseline over the QRS window. */
export function beatAmplitudes(
  sigMm: number[],
  peaks: number[],
  fs: number,
  qrsMs: number | null | undefined
): BeatAmplitudes | null {
  if (!sigMm || sigMm.length < 8 || !peaks || peaks.length < 1 || !Number.isFinite(fs) || fs <= 0) return null;
  const qrs = usableQrsMs(qrsMs);
  const pre = Math.max(1, Math.round(0.045 * fs));
  const post = Math.max(2, Math.round((qrs / 1000 + 0.03) * fs));
  const rs: number[] = [];
  const ss: number[] = [];
  for (let bi = 0; bi < peaks.length; bi++) {
    const p = peaks[bi]!;
    const base = baselineBefore(sigMm, p, bi > 0 ? peaks[bi - 1]! : null, fs);
    if (base == null) continue;
    const a = Math.max(0, p - pre);
    const b = Math.min(sigMm.length - 1, p + post);
    if (b - a < 3) continue;
    let max = -Infinity;
    let min = Infinity;
    for (let i = a; i <= b; i++) {
      const v = sigMm[i]! - base;
      if (v > max) max = v;
      if (v < min) min = v;
    }
    if (!Number.isFinite(max) || !Number.isFinite(min)) continue;
    rs.push(max);
    ss.push(-min);
  }
  if (rs.length === 0) return null;
  return { rMm: round1(median(rs)), sMm: round1(median(ss)) };
}

/** RR statistics: coefficient of variation, longest RR over the median, and the beat count. */
export function rrMetrics(peaks: number[], fs: number): RrMetrics {
  if (!peaks || peaks.length < 2 || !Number.isFinite(fs) || fs <= 0) {
    return { rrCv: null, maxRrRatio: null, nBeats: peaks ? peaks.length : 0, rrSeries: [] };
  }
  const rrs: number[] = [];
  for (let i = 1; i < peaks.length; i++) rrs.push((peaks[i]! - peaks[i - 1]!) / fs);
  // Physiological filter: 25 to 240 bpm. A missed beat (double RR) is kept, it is a finding.
  const ok = rrs.filter((v) => Number.isFinite(v) && v >= 0.25 && v <= 2.4);
  if (ok.length < 3) {
    return { rrCv: null, maxRrRatio: null, nBeats: peaks.length, rrSeries: ok };
  }
  const mean = ok.reduce((a, b) => a + b, 0) / ok.length;
  const sd = Math.sqrt(ok.reduce((a, b) => a + (b - mean) * (b - mean), 0) / ok.length);
  const med = median(ok);
  return {
    rrCv: mean > 0 ? round3(sd / mean) : null,
    maxRrRatio: med > 0 ? round2(Math.max(...ok) / med) : null,
    nBeats: peaks.length,
    rrSeries: ok,
  };
}

/**
 * Premature-beat pattern from the RR series alone.
 *
 * A premature beat shortens one RR and lengthens the next (the compensatory pause), so the pair
 * sums to about two basic cycles. Requiring both halves keeps a sinus arrhythmia or a single
 * dropped beat from being read as ectopy. Wide versus narrow comes from the caller's per-beat QRS
 * widths when it has them: a wide premature complex is ventricular, a narrow one is atrial.
 */
export function ectopyFromRr(rrSeries: number[], wideFlags?: Array<boolean | null>): EctopyResult {
  const none: EctopyResult = { pattern: null, prematureBeatsWide: null, prematureFraction: 0 };
  if (!rrSeries || rrSeries.length < 3) return none;
  // The basic cycle cannot be the median of the whole series: in bigeminy half the intervals are
  // coupling intervals, so the median IS the short one. Each short-long pair carries its own cycle
  // (they sum to two cycles), and the pair is judged against that.
  const pairIdx: number[] = [];
  const pairCycle: number[] = [];
  for (let i = 0; i < rrSeries.length - 1; i++) {
    const pre = rrSeries[i]!;
    const post = rrSeries[i + 1]!;
    if (!(post >= 1.22 * pre)) continue;
    const cycle = (pre + post) / 2;
    if (pre <= 0.85 * cycle && post >= 1.15 * cycle) {
      pairIdx.push(i);
      pairCycle.push(cycle);
    }
  }
  if (pairIdx.length === 0) return none;
  // One short-long pair is ectopy only when the surrounding intervals belong to the same cycle;
  // otherwise it is a sinus pause or a blocked beat, which the AV-block rules own.
  let prematureIdx = pairIdx;
  if (pairIdx.length === 1) {
    const i = pairIdx[0]!;
    const cycle = pairCycle[0]!;
    const near = (v: number | undefined) => typeof v === "number" && Math.abs(v - cycle) <= 0.15 * cycle;
    if (!(near(rrSeries[i - 1]) || near(rrSeries[i + 2]))) prematureIdx = [];
  }
  if (prematureIdx.length === 0) return none;
  const beats = rrSeries.length + 1;
  const fraction = prematureIdx.length / beats;
  const everyOther = prematureIdx.length >= 2 && prematureIdx.every((v, i) => i === 0 || v - prematureIdx[i - 1]! === 2);
  const everyThird = prematureIdx.length >= 2 && prematureIdx.every((v, i) => i === 0 || v - prematureIdx[i - 1]! === 3);
  const pattern: EctopyResult["pattern"] =
    everyOther && fraction >= 0.3 ? "bigeminy" : everyThird ? "trigeminy" : prematureIdx.length >= 2 ? "frequent" : null;
  if (pattern == null) return none;
  let prematureBeatsWide: boolean | null = null;
  if (wideFlags && wideFlags.length > 0) {
    // rr[i] is the interval that ends at beat i+1, so the premature beat itself is beat i+1.
    const flags = prematureIdx.map((i) => wideFlags[i + 1]).filter((v): v is boolean => typeof v === "boolean");
    if (flags.length > 0) {
      const wide = flags.filter(Boolean).length;
      prematureBeatsWide = wide * 2 >= flags.length;
    }
  }
  return { pattern, prematureBeatsWide, prematureFraction: round2(fraction) };
}

/**
 * Full measurement pass over a digitised 12-lead ECG.
 *
 * `primary` is the rhythm strip (lead II or the longest trace): its R peaks drive the RR series and
 * the ectopy pattern, because a 2.5 second column of a 12-lead grid is too short to characterise a
 * rhythm. Each entry in `leads` supplies its own per-lead ST and amplitudes.
 */
export function measureWaveform(
  leads: LeadTrace[],
  primary: { peaks: number[]; fs: number; qrsMs?: number | null; qrsWidthsByBeat?: Array<number | null> },
  qrsMsFallback?: number | null
): WaveformMetrics {
  const qrsMs = primary.qrsMs ?? qrsMsFallback ?? null;
  const stJ60Mm: Record<string, number> = {};
  const rMm: Record<string, number> = {};
  const sMm: Record<string, number> = {};
  const leadsMeasured: string[] = [];
  for (const l of leads) {
    if (!l || !l.lead || !Array.isArray(l.sigMm) || l.sigMm.length < 8) continue;
    const peaks = l.peaks && l.peaks.length >= 2 ? l.peaks : primary.peaks;
    const fs = typeof l.fs === "number" && l.fs > 0 ? l.fs : primary.fs;
    const st = stAtJ60(l.sigMm, peaks, fs, qrsMs);
    const amp = beatAmplitudes(l.sigMm, peaks, fs, qrsMs);
    if (st != null) stJ60Mm[l.lead] = st;
    if (amp) {
      rMm[l.lead] = amp.rMm;
      sMm[l.lead] = amp.sMm;
    }
    if (st != null || amp) leadsMeasured.push(l.lead);
  }
  const v1R = rMm["V1"];
  const v1S = sMm["V1"];
  const v1RToSRatio = typeof v1R === "number" && typeof v1S === "number" && v1S > 0.2 ? round2(v1R / v1S) : null;

  const rr = rrMetrics(primary.peaks, primary.fs);
  const wideFlags = (primary.qrsWidthsByBeat ?? []).map((w) => (typeof w === "number" ? w > 120 : null));
  const ectopy = ectopyFromRr(rr.rrSeries, wideFlags.length ? wideFlags : undefined);

  return {
    stJ60Mm,
    rMm,
    sMm,
    v1RToSRatio,
    rrCv: rr.rrCv,
    maxRrRatio: rr.maxRrRatio,
    nBeats: rr.nBeats,
    ectopyPattern: ectopy.pattern,
    prematureBeatsWide: ectopy.prematureBeatsWide,
    prematureFraction: ectopy.prematureFraction,
    leadsMeasured,
  };
}
