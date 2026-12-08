/**
 * Atrioventricular block measurement: P waves, PR interval, non-conducted P waves, AV dissociation.
 *
 * Mirror of hf_ecg_space/av_block_detector.py, kept numerically identical so the browser and the server
 * report the same numbers. The rules in ecgRules.ts grade AV block from the P-to-QRS relationship, never
 * from the printed PR: the scorecard's second-degree record measured PR 210 ms while a first-degree record
 * measured 230 ms, so a PR threshold cannot separate the grades.
 *
 * Why it is built this way (each choice came from a failure on real PTB-XL recordings):
 *   - R peaks from squared slope energy. Raw slope energy marked every P wave as a beat; 5-15 Hz energy
 *     preferred the wide T waves to the very narrow QRS of these traces.
 *   - The noise floor is measured above 40 Hz. A MAD over a band-passed trace is dominated by the QRS and
 *     T waves (58-64 uV) and buries P waves of 20-150 uV.
 *   - PR comes from the median beat, where averaging drops the noise by sqrt(N).
 *   - Non-conducted P waves are counted only outside every QRS-T window, and only when they form a regular
 *     train, never from a single bump.
 */

/** A P wave is 0.05-0.25 mV and 60-110 ms wide; below 0.03 mV it is indistinguishable from baseline noise. */
export const P_MIN_MV = 0.03;
export const P_MIN_WIDTH_MS = 40;
export const P_MAX_WIDTH_MS = 130;
export const P_SEARCH_BACK_MS = 320;
export const P_SEARCH_MARGIN_MS = 45;
export const QT_GUARD_PRE_MS = 60;
export const QT_GUARD_POST_MS = 420;

export interface PBump {
  /** index of the bump peak */
  peak: number;
  /** index where the bump crosses half its amplitude on the way up */
  onset: number;
  /** index where it crosses half its amplitude on the way down */
  offset: number;
  /** amplitude in mV above the local baseline */
  amp: number;
}

export interface AvBlockMetrics {
  nBeats: number;
  measurable: boolean;
  pPresent: boolean | null;
  pInTemplate: boolean | null;
  pAmpMv: number | null;
  pBumps: number;
  pRateBpm: number | null;
  ppS: number | null;
  trainF1: number | null;
  qrsRateBpm: number | null;
  pQrsRatio: number | null;
  prMedianMs: number | null;
  prSdMs: number | null;
  prBeats: number;
  avDissociation: boolean | null;
  phaseSpread: number | null;
  rrCv: number | null;
  rrPatternRatio: number | null;
  noiseMv: number | null;
  grade: "1AVB" | "2AVB" | "3AVB" | null;
  confidence: number;
  note: string;
  /** lead the measurement came from, when a whole 12-lead was measured */
  lead?: string;
  rateLead?: string | null;
  prLead?: string | null;
  nLeadsUsable?: number;
}

function smooth(x: number[], win: number): number[] {
  if (win <= 1) return x.slice();
  const out = new Array<number>(x.length).fill(0);
  const half = Math.floor(win / 2);
  let sum = 0;
  const buf: number[] = [];
  for (let i = 0; i < x.length; i++) {
    buf.push(x[i]!);
    sum += x[i]!;
    if (buf.length > win) sum -= buf.shift()!;
    out[i] = sum / buf.length;
  }
  // centred smoothing for the interior, edge-replicated near the borders
  const res = new Array<number>(x.length).fill(0);
  for (let i = 0; i < x.length; i++) {
    let acc = 0;
    let n = 0;
    for (let j = i - half; j <= i + half; j++) {
      if (j >= 0 && j < x.length) {
        acc += x[j]!;
        n++;
      }
    }
    res[i] = n ? acc / n : 0;
  }
  return res;
}

export function traceNoiseMv(sig: number[], fs: number): number {
  if (sig.length < 8) return 0;
  const slow = smooth(sig, Math.max(1, Math.round(fs / 40)));
  const hf = sig.map((v, i) => v - slow[i]!);
  const med = median(hf);
  const dev = hf.map((v) => Math.abs(v - med));
  return median(dev) * 1.4826;
}

function corrected(x: number[], fs: number): number[] {
  const lp = smooth(x, Math.max(1, Math.round(fs / 18)));
  const base = smooth(lp, Math.max(3, Math.round(0.5 * fs)));
  return lp.map((v, i) => v - base[i]!);
}

export function findRPeaks(sig: number[], fs: number): number[] {
  if (sig.length < 8) return [];
  const d1 = sig.map((v, i) => (i === 0 ? 0 : v - sig[i - 1]!));
  const sq = d1.map((v) => v * v);
  const win = Math.max(2, Math.round(0.1 * fs));
  const integ = smooth(sq, win);
  const p99 = percentile(integ, 99);
  if (p99 <= 0) return [];
  const thr = 0.25 * p99;
  const minRr = Math.max(4, Math.round(0.24 * fs));
  const reach = Math.round(0.05 * fs);
  const peaks: number[] = [];
  let i = 1;
  while (i < integ.length - 1) {
    if (integ[i]! >= thr && integ[i]! >= integ[i - 1]! && integ[i]! >= integ[i + 1]!) {
      const lo = Math.max(0, i - reach);
      const hi = Math.min(sig.length, i + reach + 1);
      let j = lo;
      let best = -1;
      for (let k = lo; k < hi; k++) {
        const v = Math.abs(d1[k]!);
        if (v > best) {
          best = v;
          j = k;
        }
      }
      const lo2 = Math.max(0, j - Math.round(0.03 * fs));
      const hi2 = Math.min(sig.length, j + Math.round(0.07 * fs));
      const b0 = Math.max(0, j - Math.round(0.25 * fs));
      const b1 = Math.min(sig.length, j + Math.round(0.25 * fs));
      const base = median(sig.slice(b0, b1));
      let jj = j;
      let bestAmp = -1;
      for (let k = lo2; k < hi2; k++) {
        const v = Math.abs(sig[k]! - base);
        if (v > bestAmp) {
          bestAmp = v;
          jj = k;
        }
      }
      j = jj;
      const last = peaks.length ? peaks[peaks.length - 1]! : -Infinity;
      if (peaks.length && j - last < minRr) {
        const cmp = integ[Math.min(last, integ.length - 1)]!;
        if (integ[i]! > cmp) peaks[peaks.length - 1] = j;
      } else {
        peaks.push(j);
      }
      i = Math.max(i + 1, j + Math.floor(minRr / 2));
      continue;
    }
    i++;
  }
  return peaks;
}

export function qrsOnsets(sig: number[], peaks: number[], fs: number): number[] {
  const d1 = sig.map((v, i) => (i === 0 ? 0 : Math.abs(v - sig[i - 1]!)));
  const win = Math.max(2, Math.round(0.008 * fs));
  const env = smooth(d1, win);
  const noise = median(env) * 1.4826;
  const back = Math.round(0.09 * fs);
  const ahead = Math.round(0.03 * fs);
  return peaks.map((p) => {
    const lo = Math.max(0, p - back);
    const hi = Math.min(env.length - 1, p + ahead);
    let pm = lo;
    let best = -Infinity;
    for (let k = lo; k <= hi; k++) {
      if (env[k]! > best) {
        best = env[k]!;
        pm = k;
      }
    }
    const thr = Math.max(env[pm]! * 0.12, noise * 4);
    let idx = pm;
    while (idx > lo && env[idx]! > thr) idx--;
    return idx;
  });
}

function bumps(y: number[], fs: number, thrMv: number): PBump[] {
  const out: PBump[] = [];
  const n = y.length;
  if (n < 3) return out;
  let i = 1;
  while (i < n - 1) {
    if (y[i]! >= thrMv && y[i]! >= y[i - 1]! && y[i]! >= y[i + 1]!) {
      const half = y[i]! / 2;
      let left = i;
      while (left > 0 && y[left]! > half) left--;
      let right = i;
      while (right < n - 1 && y[right]! > half) right++;
      const widthMs = ((right - left) / fs) * 1000;
      if (widthMs >= P_MIN_WIDTH_MS && widthMs <= P_MAX_WIDTH_MS) {
        out.push({ peak: i, onset: left, offset: right, amp: y[i]! });
        i = right + 1;
        continue;
      }
    }
    i++;
  }
  return out;
}

export function collectTpBumps(
  x: number[],
  peaks: number[],
  onsets: number[],
  fs: number,
  noise: number
): PBump[] {
  const y = corrected(x, fs);
  const mask = new Array<boolean>(y.length).fill(false);
  let rrMed = 1;
  if (peaks.length >= 2) {
    const diffs: number[] = [];
    for (let i = 1; i < peaks.length; i++) diffs.push((peaks[i]! - peaks[i - 1]!) / fs);
    rrMed = median(diffs);
  }
  const postMs = Math.min(QT_GUARD_POST_MS, Math.max(200, 600 * rrMed));
  for (let i = 0; i < peaks.length; i++) {
    const lo = Math.max(0, onsets[i]! - Math.round((QT_GUARD_PRE_MS / 1000) * fs));
    const hi = Math.min(y.length, peaks[i]! + Math.round((postMs / 1000) * fs));
    for (let k = lo; k < hi; k++) mask[k] = true;
  }
  const edge = Math.round(0.2 * fs);
  for (let k = 0; k < Math.min(edge, y.length); k++) mask[k] = true;
  for (let k = Math.max(0, y.length - edge); k < y.length; k++) mask[k] = true;
  const thr = Math.max(P_MIN_MV, noise * 3);
  return bumps(y, fs, thr).filter((b) => !mask[b.peak]);
}

export interface AtrialTrain {
  ppS: number | null;
  phaseS: number | null;
  rateBpm: number | null;
  inliers: number;
  precision: number;
  coverage: number;
  f1: number;
  ampRatio: number;
  dense: boolean;
  predicted: number[];
}

export function fitAtrialTrain(bumpsIn: PBump[], fs: number): AtrialTrain {
  const out: AtrialTrain = {
    ppS: null,
    phaseS: null,
    rateBpm: null,
    inliers: 0,
    precision: 0,
    coverage: 0,
    f1: 0,
    ampRatio: 1,
    dense: false,
    predicted: [],
  };
  if (bumpsIn.length < 3) return out;
  const pos = bumpsIn.map((b) => b.peak / fs);
  const amps = bumpsIn.map((b) => b.amp);
  const tol = 0.07;
  const span = Math.max(...pos) - Math.min(...pos);
  const cands: Array<{
    f1: number;
    pp: number;
    phase: number;
    inliers: number;
    precision: number;
    coverage: number;
    ampRatio: number;
  }> = [];
  for (let pp = 0.2; pp <= 1.6001; pp += 0.01) {
    const nLat = Math.floor(span / pp) + 1;
    if (nLat < 3) continue;
    const resid = pos.map((p) => ((p % pp) + pp) % pp);
    const nBins = Math.max(3, Math.round(pp / 0.02));
    const counts = new Array<number>(nBins).fill(0);
    for (const r of resid) {
      let k = Math.floor(r / (pp / nBins));
      if (k >= nBins) k = nBins - 1;
      counts[k]!++;
    }
    let k = 0;
    for (let b = 1; b < nBins; b++) if (counts[b]! > counts[k]!) k = b;
    const phase = ((k + 0.5) * (pp / nBins)) % pp;
    let inliers = 0;
    for (const r of resid) {
      const d = Math.abs((((r - phase + pp / 2) % pp) + pp) % pp - pp / 2);
      if (d <= tol) inliers++;
    }
    if (inliers < 3) continue;
    const precision = inliers / pos.length;
    const coverage = Math.min(1, inliers / nLat);
    const f1 = precision + coverage > 0 ? (2 * precision * coverage) / (precision + coverage) : 0;
    const idx = pos.map((p) => Math.round((p - phase) / pp));
    const ga = amps.filter((_, i) => ((idx[i]! % 2) + 2) % 2 === 0);
    const gb = amps.filter((_, i) => ((idx[i]! % 2) + 2) % 2 === 1);
    let ampRatio = 1;
    if (ga.length >= 2 && gb.length >= 2) {
      const ma = median(ga);
      const mb = median(gb);
      const mx = Math.max(ma, mb);
      ampRatio = mx > 0 ? Math.min(ma, mb) / mx : 0;
    }
    cands.push({ f1, pp, phase, inliers, precision, coverage, ampRatio });
  }
  if (!cands.length) return out;
  const good = cands.filter((c) => c.precision >= 0.85 && c.coverage >= 0.65 && c.inliers >= 4 && c.ampRatio >= 0.6);
  let best;
  if (good.length) {
    best = good.reduce((a, b) => (b.pp < a.pp || (b.pp === a.pp && b.f1 > a.f1) ? b : a));
  } else {
    best = cands.reduce((a, b) => (b.f1 > a.f1 ? b : a));
  }
  const k0 = Math.floor((Math.min(...pos) - best.phase) / best.pp);
  const k1 = Math.ceil((Math.max(...pos) - best.phase) / best.pp);
  const predicted: number[] = [];
  for (let kk = k0; kk <= k1; kk++) predicted.push(best.phase + kk * best.pp);
  return {
    ppS: round3(best.pp),
    phaseS: round3(best.phase),
    rateBpm: round1(60 / best.pp),
    inliers: best.inliers,
    precision: round3(best.precision),
    coverage: round3(best.coverage),
    f1: round3(best.f1),
    ampRatio: round3(best.ampRatio),
    dense: best.coverage >= 0.65,
    predicted,
  };
}

export function phaseSpread(onsets: number[], ppS: number, phaseS: number, fs: number): number | null {
  if (!ppS || ppS <= 0 || onsets.length < 3) return null;
  let sc = 0;
  let ss = 0;
  for (const on of onsets) {
    const off = ((((on / fs - phaseS) % ppS) + ppS) % ppS) / ppS;
    const ang = 2 * Math.PI * off;
    sc += Math.cos(ang);
    ss += Math.sin(ang);
  }
  const rbar = Math.hypot(sc / onsets.length, ss / onsets.length);
  if (rbar <= 1e-6) return 0.5;
  return Math.sqrt(-2 * Math.log(Math.max(rbar, 1e-9))) / (2 * Math.PI);
}

function medianBeat(x: number[], peaks: number[], fs: number, preS = 0.45, postS = 0.55) {
  const pre = Math.round(preS * fs);
  const post = Math.round(postS * fs);
  const segs: number[][] = [];
  for (const p of peaks) {
    if (p - pre >= 0 && p + post < x.length) segs.push(x.slice(p - pre, p + post + 1));
  }
  if (segs.length < 3) return { tmpl: null as number[] | null, pre, n: 0 };
  const tmpl: number[] = [];
  for (let i = 0; i < segs[0]!.length; i++) {
    const col = segs.map((s) => s[i]!);
    tmpl.push(median(col));
  }
  return { tmpl, pre, n: segs.length };
}

export function analyzeAvConduction(sigMv: number[], fs: number): AvBlockMetrics {
  const x = sigMv;
  const out: AvBlockMetrics = {
    nBeats: 0,
    measurable: false,
    pPresent: null,
    pInTemplate: null,
    pAmpMv: null,
    pBumps: 0,
    pRateBpm: null,
    ppS: null,
    trainF1: null,
    qrsRateBpm: null,
    pQrsRatio: null,
    prMedianMs: null,
    prSdMs: null,
    prBeats: 0,
    avDissociation: null,
    phaseSpread: null,
    rrCv: null,
    rrPatternRatio: null,
    noiseMv: null,
    grade: null,
    confidence: 0,
    note: "",
  };
  if (x.length < Math.round(0.5 * fs) || fs <= 0) {
    out.note = "trace too short";
    return out;
  }
  const noise = traceNoiseMv(x, fs);
  out.noiseMv = round4(noise);
  const peaks = findRPeaks(x, fs);
  out.nBeats = peaks.length;
  if (peaks.length < 3) {
    out.note = "too few QRS complexes";
    return out;
  }
  const onsets = qrsOnsets(x, peaks, fs);
  const rr: number[] = [];
  for (let i = 1; i < peaks.length; i++) rr.push((peaks[i]! - peaks[i - 1]!) / fs);
  const rrOk = rr.filter((v) => v >= 0.3 && v <= 3.0);
  if (rrOk.length >= 2) {
    const mean = rrOk.reduce((a, b) => a + b, 0) / rrOk.length;
    out.rrCv = round3(std(rrOk) / mean);
    out.qrsRateBpm = round1(60 / median(rrOk));
    const base = percentile(rrOk, 25);
    if (base > 0) {
      const near = rrOk.map((v) => v / base).filter((v) => v > 1.6 && v < 2.4);
      out.rrPatternRatio = near.length ? round2(median(near)) : null;
    }
  }

  const { tmpl, pre, n } = medianBeat(x, peaks, fs);
  let prTemplate: number | null = null;
  if (tmpl) {
    const y = corrected(tmpl, fs);
    const thr = Math.max(0.02, (noise * 3) / Math.sqrt(Math.max(n, 1)));
    const cand = bumps(y, fs, thr);
    const lo = Math.round((0.45 - 0.36) * fs);
    const hi = Math.round((0.45 - 0.05) * fs);
    const inWin = cand.filter((b) => b.peak >= lo && b.peak <= hi);
    if (inWin.length) {
      const amax = Math.max(...inWin.map((b) => b.amp));
      const good = inWin.filter((b) => b.amp >= 0.5 * amax);
      const p = good.reduce((a, b) => (b.peak > a.peak ? b : a));
      const tmplOnset = qrsOnsets(tmpl, [pre], fs)[0]!;
      const prCand = ((tmplOnset - p.onset) / fs) * 1000;
      if (prCand >= 80 && prCand <= 400) {
        prTemplate = prCand;
        out.pInTemplate = true;
        out.pAmpMv = round4(p.amp);
        out.prMedianMs = round1(prTemplate);
      } else out.pInTemplate = false;
    } else out.pInTemplate = false;
  }

  const tpBumps = collectTpBumps(x, peaks, onsets, fs, noise);
  out.pBumps = tpBumps.length;
  const train = fitAtrialTrain(tpBumps, fs);
  out.trainF1 = train.f1;
  out.ppS = train.ppS;
  out.pRateBpm = train.rateBpm;

  const y = corrected(x, fs);
  const thr = Math.max(P_MIN_MV, noise * 3);
  const prs: number[] = [];
  if (train.predicted.length) {
    const backIdx = Math.round((P_SEARCH_BACK_MS / 1000) * fs);
    const marginIdx = Math.round((P_SEARCH_MARGIN_MS / 1000) * fs);
    for (const on of onsets) {
      let centre: number | null = null;
      for (const tp of train.predicted) {
        const idx = Math.round(tp * fs);
        if (idx >= 0 && idx < y.length && idx >= on - backIdx && idx <= on - marginIdx) {
          if (centre == null || idx > centre) centre = idx;
        }
      }
      if (centre == null) continue;
      const lo = Math.max(0, centre - Math.round(0.04 * fs));
      const hi = Math.min(y.length - 1, centre + Math.round(0.04 * fs));
      if (hi - lo < 3) continue;
      let k = lo;
      let best = -Infinity;
      for (let i2 = lo; i2 <= hi; i2++) {
        if (y[i2]! > best) {
          best = y[i2]!;
          k = i2;
        }
      }
      if (y[k]! < thr) continue;
      let left = k;
      while (left > 0 && y[left]! > y[k]! / 2) left--;
      const pr = ((on - left) / fs) * 1000;
      if (pr >= 70 && pr <= 450) prs.push(pr);
    }
  }
  if (prs.length >= 3) {
    out.prBeats = prs.length;
    out.prMedianMs = round1(median(prs));
    out.prSdMs = round1(std(prs));
  } else if (prTemplate != null) {
    out.prBeats = 1;
  }

  if (out.pRateBpm != null && out.qrsRateBpm != null && out.qrsRateBpm > 0) {
    out.pQrsRatio = round2(out.pRateBpm / out.qrsRateBpm);
  }
  out.pPresent = Boolean(out.pInTemplate) || train.f1 >= 0.6;
  out.measurable = Boolean(out.pInTemplate) || train.f1 >= 0.6;

  if (train.ppS != null && train.phaseS != null) {
    const spread = phaseSpread(onsets, train.ppS, train.phaseS, fs);
    out.phaseSpread = spread == null ? null : round3(spread);
  }
  if (out.pQrsRatio != null && out.pQrsRatio >= 1.25 && out.measurable) {
    const byPhase = out.phaseSpread != null && out.phaseSpread >= 0.1;
    const byPr = out.prSdMs != null && out.prSdMs >= 35;
    out.avDissociation = byPhase || byPr;
  } else if (out.pQrsRatio != null) {
    out.avDissociation = false;
  }
  return out;
}

export function gradeAvBlock(m: AvBlockMetrics): AvBlockMetrics {
  const out = { ...m };
  if (!m.measurable) {
    out.grade = null;
    out.note = "P waves not measurable in this lead";
    return out;
  }
  if (m.pQrsRatio != null && m.pQrsRatio >= 1.3 && m.trainF1 != null && m.trainF1 >= 0.6) {
    out.grade = m.avDissociation === true ? "3AVB" : "2AVB";
    out.confidence = Math.min(1, 0.45 + 0.3 * (m.pQrsRatio - 1));
    return out;
  }
  if (m.prMedianMs != null && m.prMedianMs > 210 && m.prMedianMs <= 400 && (m.prSdMs == null || m.prSdMs < 40)) {
    if (m.rrPatternRatio != null && m.rrPatternRatio >= 1.6) {
      out.grade = null;
      out.note = "long PR with pauses at a multiple of the basic cycle; blocked P not measurable";
      return out;
    }
    out.grade = "1AVB";
    out.confidence = Math.min(1, 0.45 + (m.prMedianMs - 210) / 200);
    return out;
  }
  out.grade = null;
  out.note = "P:QRS relationship normal";
  return out;
}

export interface AvBlockLeadDetail {
  lead: string;
  measurable: boolean;
  pRateBpm: number | null;
  trainF1: number | null;
  pQrsRatio: number | null;
  prMedianMs: number | null;
  prSdMs: number | null;
  phaseSpread: number | null;
  avDissociation: boolean | null;
}

export interface AvBlockMultiLead extends AvBlockMetrics {
  perLead: AvBlockLeadDetail[];
  nLeadsUsable: number;
  leadsUsed: string[];
  leadCount: number;
}

/**
 * Aggregate across the leads of a 12-lead.
 *
 * Two questions need two different leads: the PR interval is measured on lead II, where the P wave is
 * conventionally largest, and the atrial rate on whichever lead explains its P waves best, because a
 * blocked P wave that hides on a T wave in one lead shows as a notch in another.
 */
export function analyzeAvMultilead(
  sigMv: number[][],
  fs: number,
  leads?: string[]
): AvBlockMultiLead {
  const nLeads = sigMv[0]?.length ?? 0;
  const names = leads ?? Array.from({ length: nLeads }, (_, i) => `L${i}`);
  const traces: number[][] = [];
  for (let j = 0; j < nLeads; j++) traces.push(sigMv.map((row) => row[j]!));
  const perLead: Array<AvBlockMetrics & { lead: string }> = traces.map((t, j) => ({
    ...analyzeAvConduction(t, fs),
    lead: names[j] ?? `L${j}`,
  }));
  const f1Of = (m: AvBlockMetrics) => (m.trainF1 == null ? 0 : m.trainF1);
  const usable = perLead.filter((m) => f1Of(m) >= 0.6 && m.pRateBpm != null);
  // The atrial rate is the fastest rate at least two leads agree on: the single best-fitting lead prefers
  // the sparsest explanation, so a lead where the blocked P fell below the noise floor would hide a 2:1
  // block behind a perfect one-P-per-QRS fit.
  let rateLead: (AvBlockMetrics & { lead: string }) | null = null;
  if (usable.length) {
    let bestRate: number | null = null;
    let bestSupport: Array<AvBlockMetrics & { lead: string }> = [];
    for (const m of usable) {
      const r = m.pRateBpm!;
      const sup = usable.filter((o) => Math.abs(o.pRateBpm! - r) <= 0.12 * r);
      if (sup.length > bestSupport.length || (sup.length === bestSupport.length && bestRate != null && r > bestRate)) {
        bestRate = r;
        bestSupport = sup;
      }
    }
    // Two leads agreeing is the normal path. A single lead is accepted only when its train is dense and
    // almost perfectly explained, which is what a clean 2:1 strip looks like on one lead.
    const singleOk = bestSupport.length === 1 && f1Of(bestSupport[0]!) >= 0.85;
    const need = usable.length >= 2 ? 2 : 1;
    if (bestSupport.length >= need || singleOk) {
      const lead = bestSupport.reduce((a, b) => (f1Of(b) > f1Of(a) ? b : a));
      const outRate = median(bestSupport.map((o) => o.pRateBpm!));
      const qrsRates = bestSupport.map((o) => o.qrsRateBpm).filter((v): v is number => v != null);
      const spreads = bestSupport.map((o) => o.phaseSpread).filter((v): v is number => v != null);
      rateLead = {
        ...lead,
        pRateBpm: round1(outRate),
        pQrsRatio: qrsRates.length ? round2(outRate / median(qrsRates)) : lead.pQrsRatio,
        phaseSpread: spreads.length ? round3(median(spreads)) : lead.phaseSpread,
      };
    }
  }
  let prLead = perLead.find((m) => (m.lead || "").toUpperCase() === "II") ?? null;
  if (!prLead || !prLead.pInTemplate) {
    const cands = perLead.filter((m) => m.pInTemplate);
    if (cands.length) prLead = cands.reduce((a, b) => ((b.pAmpMv ?? 0) > (a.pAmpMv ?? 0) ? b : a));
  }
  const base = rateLead ?? perLead[0]!;
  const out: AvBlockMultiLead = {
    ...base,
    prMedianMs: prLead ? prLead.prMedianMs : null,
    prSdMs: prLead ? prLead.prSdMs : null,
    prBeats: prLead ? prLead.prBeats : 0,
    pAmpMv: prLead ? prLead.pAmpMv : null,
    pInTemplate: prLead ? prLead.pInTemplate : null,
    prLead: prLead ? prLead.lead : null,
    rateLead: rateLead ? rateLead.lead : null,
    nLeadsUsable: usable.length,
    leadsUsed: usable.map((m) => m.lead),
    leadCount: nLeads,
    perLead: perLead.map((m) => ({
      lead: m.lead,
      measurable: m.measurable,
      pRateBpm: m.pRateBpm,
      trainF1: m.trainF1,
      pQrsRatio: m.pQrsRatio,
      prMedianMs: m.prMedianMs,
      prSdMs: m.prSdMs,
      phaseSpread: m.phaseSpread,
      avDissociation: m.avDissociation,
    })),
  };
  if (rateLead) {
    out.measurable = true;
    out.pPresent = true;
    if (out.pQrsRatio != null && out.pQrsRatio >= 1.25) {
      const byPhase = out.phaseSpread != null && out.phaseSpread >= 0.1;
      const byPr = out.prSdMs != null && out.prSdMs >= 35;
      out.avDissociation = byPhase || byPr;
    } else {
      out.avDissociation = false;
    }
  }
  out.measurable = Boolean(rateLead || out.pInTemplate);
  return out;
}

/* ------------------------------- helpers ------------------------------- */

export function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1]! + s[mid]!) / 2 : s[mid]!;
}

export function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.max(0, Math.round((p / 100) * (s.length - 1))));
  return s[idx]!;
}

function std(values: number[]): number {
  if (values.length < 2) return 0;
  const m = values.reduce((a, b) => a + b, 0) / values.length;
  const v = values.reduce((a, b) => a + (b - m) * (b - m), 0) / values.length;
  return Math.sqrt(v);
}

const round1 = (v: number) => Math.round(v * 10) / 10;
const round2 = (v: number) => Math.round(v * 100) / 100;
const round3 = (v: number) => Math.round(v * 1000) / 1000;
const round4 = (v: number) => Math.round(v * 10000) / 10000;
