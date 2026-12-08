"""
Atrioventricular block measurement: P waves, PR interval, non-conducted P waves, AV dissociation.

The AV-block rules in lib/ecgRules.ts grade from the P-to-QRS relationship, never from the printed PR: a
second-degree record in the scorecard measured PR 210 ms while a first-degree record measured 230 ms, so
the header value cannot separate the grades. This module measures the relationship from the trace itself,
on one lead (lead II, where P waves are largest).

Why it is built this way, after three failed versions on real records:

  * The R peaks must come from squared slope energy. Raw slope energy marked every P wave as a beat, and
    5-15 Hz energy preferred the wide T waves to the very narrow QRS of these traces.
  * The noise floor must be measured above 40 Hz. A MAD over the band-passed trace is dominated by the QRS
    and T waves (58-64 uV on real records) and buries P waves of 20-150 uV.
  * The PR interval comes from the median beat, not from single beats: averaging N beats drops the noise
    by sqrt(N), which is the difference between a bump and a guess.
  * Non-conducted P waves are counted only in the T-P segments, where a T wave cannot be mistaken for a P
    wave, and only if the bumps form a regular train (an atrial rhythm), never from a single bump.

Numpy only, so it runs on the Modal CPU image and can be unit-tested without torch.
Mirror: lib/ecgAvBlock.ts (browser side), kept numerically identical.
"""
from __future__ import annotations

from typing import Dict, List, Optional, Sequence, Tuple

import numpy as np

# A P wave is 0.05-0.25 mV and 60-110 ms wide; below 0.03 mV it is indistinguishable from baseline noise.
P_MIN_MV = 0.030
P_MIN_WIDTH_MS = 40.0
P_MAX_WIDTH_MS = 130.0
# P search window before the QRS onset: 320 ms covers first-degree block, and 45 ms of margin keeps the
# QRS itself out of the window.
P_SEARCH_BACK_MS = 320.0
P_SEARCH_MARGIN_MS = 45.0
# QRS-T exclusion when hunting for P waves between beats: from just before the QRS to 420 ms after it.
QT_GUARD_PRE_MS = 60.0
QT_GUARD_POST_MS = 420.0
# An atrial train has to hold its rate: PP coefficient of variation above this is noise, not a rhythm.
PP_CV_MAX = 0.15


def _smooth(x: np.ndarray, win: int) -> np.ndarray:
    if win <= 1:
        return x
    k = np.ones(win, dtype=np.float64) / float(win)
    return np.convolve(x, k, mode="same")


def trace_noise_mv(sig: np.ndarray, fs: float) -> float:
    """Baseline noise in mV, measured above 40 Hz where almost nothing but noise lives."""
    if sig.size < 8:
        return 0.0
    hf = sig - _smooth(sig, max(1, int(round(fs / 40.0))))
    return float(np.median(np.abs(hf - np.median(hf)))) * 1.4826


def _corrected(x: np.ndarray, fs: float) -> np.ndarray:
    """18 Hz low-pass minus a 500 ms baseline: keeps P and T shape, removes wander and most noise."""
    lp = _smooth(x, max(1, int(round(fs / 18.0))))
    return lp - _smooth(lp, max(3, int(round(0.50 * fs))))


def find_r_peaks(sig: np.ndarray, fs: float) -> np.ndarray:
    """R peaks from squared slope energy, refined to the deflection itself."""
    if sig.size < 8:
        return np.array([], dtype=int)
    d1 = np.diff(sig, prepend=sig[0])
    sq = d1 * d1
    win = max(2, int(round(0.10 * fs)))
    integ = np.convolve(sq, np.ones(win) / win, mode="same")
    p99 = float(np.percentile(integ, 99.0))
    if p99 <= 0:
        return np.array([], dtype=int)
    thr = 0.25 * p99
    min_rr = max(4, int(round(0.24 * fs)))
    reach = int(round(0.05 * fs))
    peaks: List[int] = []
    n = integ.size - 1
    i = 1
    while i < n:
        if integ[i] >= thr and integ[i] >= integ[i - 1] and integ[i] >= integ[i + 1]:
            lo = max(0, i - reach)
            hi = min(sig.size, i + reach + 1)
            j = lo + int(np.argmax(np.abs(d1[lo:hi])))
            lo2 = max(0, j - int(round(0.03 * fs)))
            hi2 = min(sig.size, j + int(round(0.07 * fs)))
            base = float(np.median(sig[max(0, j - int(0.25 * fs)) : min(sig.size, j + int(0.25 * fs))]))
            seg = sig[lo2:hi2] - base
            if seg.size:
                j = lo2 + int(np.argmax(np.abs(seg)))
            if peaks and j - peaks[-1] < min_rr:
                if integ[i] > integ[min(peaks[-1], integ.size - 1)]:
                    peaks[-1] = j
            else:
                peaks.append(j)
            i = max(i + 1, j + min_rr // 2)
            continue
        i += 1
    return np.array(peaks, dtype=int)


def qrs_onsets(sig: np.ndarray, peaks: np.ndarray, fs: float) -> np.ndarray:
    """QRS onset: walk back from the local slope-energy maximum while the smoothed slope stays elevated."""
    d1 = np.abs(np.diff(sig, prepend=sig[0]))
    win = max(2, int(round(0.008 * fs)))
    env = np.convolve(d1, np.ones(win) / win, mode="same")
    noise = float(np.median(env)) * 1.4826
    back = int(round(0.09 * fs))
    ahead = int(round(0.03 * fs))
    onsets = np.zeros(peaks.size, dtype=int)
    for i, p in enumerate(peaks):
        lo = max(0, int(p) - back)
        hi = min(env.size - 1, int(p) + ahead)
        seg = env[lo : hi + 1]
        if seg.size == 0:
            onsets[i] = int(p)
            continue
        pm = lo + int(np.argmax(seg))
        thr = max(float(env[pm]) * 0.12, noise * 4.0)
        idx = pm
        while idx > lo and env[idx] > thr:
            idx -= 1
        onsets[i] = idx
    return onsets


def _bumps(y: np.ndarray, fs: float, thr_mv: float) -> List[Tuple[int, int, int, float]]:
    """P-shaped bumps on a baseline-corrected trace: (peak, onset, offset, amplitude)."""
    out: List[Tuple[int, int, int, float]] = []
    n = y.size
    if n < 3:
        return out
    i = 1
    while i < n - 1:
        if y[i] >= thr_mv and y[i] >= y[i - 1] and y[i] >= y[i + 1]:
            half = y[i] / 2.0
            left = i
            while left > 0 and y[left] > half:
                left -= 1
            right = i
            while right < n - 1 and y[right] > half:
                right += 1
            width_ms = (right - left) / fs * 1000.0
            if P_MIN_WIDTH_MS <= width_ms <= P_MAX_WIDTH_MS:
                out.append((i, left, right, float(y[i])))
                i = right + 1
                continue
        i += 1
    return out


def median_beat(x: np.ndarray, peaks: np.ndarray, fs: float, pre_s: float = 0.45, post_s: float = 0.55):
    """Median beat aligned on R: noise falls by sqrt(N) and a constant PR becomes a clean bump."""
    pre = int(round(pre_s * fs))
    post = int(round(post_s * fs))
    segs = []
    for p in peaks:
        if p - pre >= 0 and p + post < x.size:
            segs.append(x[p - pre : p + post + 1])
    if len(segs) < 3:
        return None, pre, 0
    return np.median(np.asarray(segs), axis=0), pre, len(segs)


def p_wave_in_template(tmpl: np.ndarray, pre: int, fs: float, noise: float, n_beats: int):
    """The conducted P wave as it appears in the median beat, or None if no bump clears the noise."""
    y = _corrected(tmpl, fs)
    thr = max(0.020, noise * 3.0 / np.sqrt(max(n_beats, 1)))
    bumps = _bumps(y, fs, thr)
    lo = int(round((0.45 - 0.36) * fs))
    hi = int(round((0.45 - 0.05) * fs))
    cand = [b for b in bumps if lo <= b[0] <= hi]
    if not cand:
        return None, thr, y
    amax = max(b[3] for b in cand)
    good = [b for b in cand if b[3] >= 0.5 * amax]
    return max(good, key=lambda b: b[0]), thr, y


def collect_tp_bumps(
    x: np.ndarray, peaks: np.ndarray, onsets: np.ndarray, fs: float, noise: float
) -> List[Tuple[int, int, int, float]]:
    """P-shaped bumps outside every QRS-T window, where a T wave cannot be mistaken for a P wave."""
    y = _corrected(x, fs)
    mask = np.zeros(y.size, dtype=bool)
    # The T wave has to be excluded, but at a ventricular rate of 150 there is no T-P segment left: shrink
    # the guard to 60% of the cycle so a fast rhythm still leaves somewhere to look.
    if peaks.size >= 2:
        rr_med = float(np.median(np.diff(peaks))) / fs
    else:
        rr_med = 1.0
    post_ms = min(QT_GUARD_POST_MS, max(200.0, 600.0 * rr_med))
    for on, p in zip(onsets, peaks):
        lo = max(0, int(on) - int(round(QT_GUARD_PRE_MS / 1000.0 * fs)))
        hi = min(y.size, int(p) + int(round(post_ms / 1000.0 * fs)))
        mask[lo:hi] = True
    edge = int(round(0.20 * fs))
    mask[:edge] = True
    mask[-edge:] = True
    thr = max(P_MIN_MV, noise * 3.0)
    return [b for b in _bumps(y, fs, thr) if not mask[b[0]]]


def fit_atrial_train(bumps: List[Tuple[int, int, int, float]], fs: float) -> Dict[str, object]:
    """Fit a regular train of P waves to the bump positions (a comb search over P-P interval).

    Consecutive-bump intervals are far too brittle: one missed P wave or one noise bump destroys the
    coefficient of variation, which is what happened on 11 of 16 third-degree records. A comb asks a
    better question: which P-P interval explains the bumps that were found, allowing for misses? The score
    rewards explaining the bumps and penalises lattice points with nothing on them, so a harmonic of the
    true interval cannot win.
    """
    out: Dict[str, object] = {
        "pp_s": None,
        "phase_s": None,
        "rate_bpm": None,
        "inliers": 0,
        "precision": 0.0,
        "coverage": 0.0,
        "f1": 0.0,
        "n_bumps": len(bumps),
        "predicted": [],
    }
    if len(bumps) < 3:
        return out
    pos = np.asarray([b[0] / fs for b in bumps], dtype=np.float64)
    tol = 0.07
    span = float(pos.max() - pos.min())
    cands: List[Tuple[float, float, float, int, float, float, float]] = []
    for pp in np.arange(0.20, 1.61, 0.01):
        n_lat = int(span / pp) + 1
        if n_lat < 3:
            continue
        resid = np.mod(pos, pp)
        # circular mode of the residuals: the phase that explains the most bumps
        bins = np.arange(0.0, pp + 1e-9, 0.02)
        if bins.size < 3:
            continue
        counts, edges = np.histogram(resid, bins=bins)
        k = int(np.argmax(counts))
        phase = float((edges[k] + edges[k + 1]) / 2.0)
        d = np.abs(np.mod(resid - phase + pp / 2.0, pp) - pp / 2.0)
        inliers = int(np.sum(d <= tol))
        if inliers < 3:
            continue
        precision = inliers / float(pos.size)
        coverage = min(1.0, inliers / float(n_lat))
        f1 = 2 * precision * coverage / (precision + coverage) if (precision + coverage) else 0.0
        # Morphological guard: if the lattice alternates between two bumps per cycle, the second bump has to
        # look like the first one. A U wave or a T-wave tail is periodic too, but it is much smaller than a
        # P wave, and this is what stops a normal sinus rhythm being read as 2:1 block.
        idx = np.round((pos - phase) / pp).astype(int)
        amps = np.asarray([b[3] for b in bumps], dtype=np.float64)
        ga = amps[idx % 2 == 0]
        gb = amps[idx % 2 == 1]
        if ga.size >= 2 and gb.size >= 2:
            ma, mb = float(np.median(ga)), float(np.median(gb))
            amp_ratio = min(ma, mb) / max(ma, mb) if max(ma, mb) > 0 else 0.0
        else:
            amp_ratio = 1.0
        cands.append((f1, float(pp), phase, inliers, precision, coverage, amp_ratio))
    if not cands:
        return out
    # Prefer the SHORTEST P-P interval that explains the bumps well. Taking the best F1 alone locks onto a
    # harmonic: when every other P wave is missed, doubling the P-P interval explains the same bumps with
    # fewer empty lattice points, and a third-degree record reads as a 1:1 sinus rhythm.
    # A real P-P interval keeps its lattice densely populated: every lattice point has a P wave on it, except
    # the ones hidden inside a QRS-T window. A subharmonic (P-P = RR/2 for a plain sinus rhythm) explains the
    # same bumps but leaves every second lattice point empty, which is what coverage measures.
    good = [c for c in cands if c[4] >= 0.85 and c[5] >= 0.65 and c[3] >= 4 and c[6] >= 0.6]
    if good:
        best = min(good, key=lambda c: (c[1], -c[0]))
    else:
        best = max(cands, key=lambda c: c[0])
    f1, pp, phase, inliers, precision, coverage, _amp_ratio = best
    # Predicted P wave positions on the lattice inside the observed span.
    k0 = int(np.floor((pos.min() - phase) / pp))
    k1 = int(np.ceil((pos.max() - phase) / pp))
    predicted = [phase + k * pp for k in range(k0, k1 + 1)]
    out.update(
        {
            "pp_s": round(float(pp), 3),
            "phase_s": round(float(phase), 3),
            "rate_bpm": round(60.0 / float(pp), 1),
            "inliers": inliers,
            "precision": round(float(precision), 3),
            "coverage": round(float(coverage), 3),
            "f1": round(float(f1), 3),
            "amp_ratio": round(float(_amp_ratio), 3),
            "dense": bool(coverage >= 0.65),
            "predicted": predicted,
        }
    )
    return out


def phase_spread(onsets: np.ndarray, pp_s: float, phase_s: float, fs: float) -> Optional[float]:
    """How much the P-to-QRS phase wanders, in fractions of a P-P interval (circular spread).

    This is the test that separates a fixed conduction ratio from AV dissociation without needing to
    measure a single P wave. With 2:1 block the ventricular rate is locked to the atrial rate, so every QRS
    sits at the same phase of the atrial cycle. In third-degree block the two rates are independent and the
    phase sweeps around the circle.
    """
    if not pp_s or pp_s <= 0 or onsets.size < 3:
        return None
    offs = np.mod(onsets / fs - phase_s, pp_s) / pp_s
    ang = 2.0 * np.pi * offs
    rbar = float(np.hypot(np.mean(np.cos(ang)), np.mean(np.sin(ang))))
    if rbar <= 1e-6:
        return 0.5
    return float(np.sqrt(-2.0 * np.log(max(rbar, 1e-9))) / (2.0 * np.pi))


def analyze_av_conduction(sig_mv: Sequence[float], fs: float) -> Dict[str, object]:
    """Measure the P-to-QRS relationship on one lead. Every number behind the grade is returned."""
    x = np.asarray(sig_mv, dtype=np.float64)
    out: Dict[str, object] = {
        "n_beats": 0,
        "measurable": False,
        "p_present": None,
        "p_in_template": None,
        "p_amp_mv": None,
        "p_bumps": 0,
        "p_rate_bpm": None,
        "pp_s": None,
        "train_f1": None,
        "train_coverage": None,
        "n_lattice": 0,
        "qrs_rate_bpm": None,
        "p_qrs_ratio": None,
        "pr_median_ms": None,
        "pr_sd_ms": None,
        "pr_beats": 0,
        "av_dissociation": None,
        "phase_spread": None,
        "rr_cv": None,
        "rr_pattern_ratio": None,
        "noise_mv": None,
        "grade": None,
        "confidence": 0.0,
        "note": "",
    }
    if x.size < int(0.5 * fs) or fs <= 0:
        out["note"] = "trace too short"
        return out
    noise = trace_noise_mv(x, fs)
    out["noise_mv"] = round(noise, 4)
    peaks = find_r_peaks(x, fs)
    out["n_beats"] = int(peaks.size)
    if peaks.size < 3:
        out["note"] = "too few QRS complexes"
        return out
    onsets = qrs_onsets(x, peaks, fs)
    rr = np.diff(peaks) / fs
    rr_ok = rr[(rr >= 0.30) & (rr <= 3.0)]
    if rr_ok.size >= 2:
        out["rr_cv"] = round(float(np.std(rr_ok) / np.mean(rr_ok)), 3)
        out["qrs_rate_bpm"] = round(60.0 / float(np.median(rr_ok)), 1)
        base = float(np.percentile(rr_ok, 25))
        if base > 0:
            ratios = rr_ok / base
            near = ratios[(ratios > 1.6) & (ratios < 2.4)]
            out["rr_pattern_ratio"] = round(float(np.median(near)), 2) if near.size else None

    # 1. PR interval from the median beat: averaging is what makes a 20-100 uV P wave measurable.
    tmpl, pre, n_used = median_beat(x, peaks, fs)
    pr_template = None
    if tmpl is not None:
        p, thr, _y = p_wave_in_template(tmpl, pre, fs, noise, n_used)
        if p is not None:
            tmpl_onsets = qrs_onsets(tmpl, np.array([pre]), fs)
            pr_cand = (int(tmpl_onsets[0]) - p[1]) / fs * 1000.0
            if 80.0 <= pr_cand <= 400.0:
                pr_template = pr_cand
                out["p_in_template"] = True
                out["p_amp_mv"] = round(float(p[3]), 4)
                out["pr_median_ms"] = round(pr_template, 1)
            else:
                out["p_in_template"] = False
        else:
            out["p_in_template"] = False

    # 2. P waves between beats, and the atrial train they form.
    bumps = collect_tp_bumps(x, peaks, onsets, fs, noise)
    out["p_bumps"] = len(bumps)
    train = fit_atrial_train(bumps, fs)
    out["train_f1"] = train["f1"]
    out["train_coverage"] = train["coverage"]
    out["n_lattice"] = train["inliers"]
    out["pp_s"] = train["pp_s"]
    out["p_rate_bpm"] = train["rate_bpm"]

    # 3. Per-beat PR where a P is expected before the QRS: the spread is the difference between a fixed
    #    block and dissociation.
    prs: List[float] = []
    y = _corrected(x, fs)
    thr = max(P_MIN_MV, noise * 3.0)
    if train["predicted"]:
        for on in onsets:
            centre = None
            for tp in train["predicted"]:
                idx = int(round(tp * fs))
                if 0 <= idx < y.size and (int(on) - int(round(P_SEARCH_BACK_MS / 1000.0 * fs)) <= idx <= int(on) - int(round(P_SEARCH_MARGIN_MS / 1000.0 * fs))):
                    if centre is None or idx > centre:
                        centre = idx
            if centre is None:
                continue
            lo = max(0, centre - int(round(0.04 * fs)))
            hi = min(y.size - 1, centre + int(round(0.04 * fs)))
            if hi - lo < 3:
                continue
            k = lo + int(np.argmax(y[lo : hi + 1]))
            if y[k] < thr:
                continue
            left = k
            while left > 0 and y[left] > y[k] / 2.0:
                left -= 1
            pr = (int(on) - left) / fs * 1000.0
            if 70.0 <= pr <= 450.0:
                prs.append(pr)
    if len(prs) >= 3:
        arr = np.asarray(prs)
        out["pr_beats"] = int(arr.size)
        out["pr_median_ms"] = round(float(np.median(arr)), 1)
        out["pr_sd_ms"] = round(float(np.std(arr)), 1)
    elif pr_template is not None:
        out["pr_beats"] = 1

    # 4. P:QRS ratio from rates.
    qrs_rate = out["qrs_rate_bpm"]
    p_rate = out["p_rate_bpm"]
    if isinstance(p_rate, float) and isinstance(qrs_rate, float) and qrs_rate > 0:
        out["p_qrs_ratio"] = round(p_rate / qrs_rate, 2)

    out["p_present"] = bool(out["p_in_template"]) or bool(train["f1"] >= 0.6)
    out["measurable"] = bool(
        out["p_in_template"] or (train["f1"] is not None and train["f1"] >= 0.6)
    )
    ratio = out["p_qrs_ratio"]
    spread = None
    if train["pp_s"] and train["phase_s"] is not None:
        spread = phase_spread(onsets, float(train["pp_s"]), float(train["phase_s"]), fs)
        out["phase_spread"] = round(spread, 3) if spread is not None else None
    if isinstance(ratio, float) and ratio >= 1.25 and out["measurable"]:
        # Dissociation: the P-to-QRS phase sweeps the atrial cycle, or the PR cannot be pinned down.
        pr_sd = out["pr_sd_ms"]
        by_phase = bool(isinstance(spread, float) and spread >= 0.10)
        by_pr = bool(isinstance(pr_sd, float) and pr_sd >= 35.0)
        out["av_dissociation"] = bool(by_phase or by_pr)
    elif isinstance(ratio, float):
        out["av_dissociation"] = False
    return out


def grade_av_block(metrics: Dict[str, object]) -> Dict[str, object]:
    """Turn the measurements into a grade, or abstain. Never grades on a measurement it does not have."""
    out = dict(metrics)
    ratio = metrics.get("p_qrs_ratio")
    pr = metrics.get("pr_median_ms")
    pr_sd = metrics.get("pr_sd_ms")
    diss = metrics.get("av_dissociation")
    f1 = metrics.get("train_f1")
    if not metrics.get("measurable"):
        out["grade"] = None
        out["note"] = "P waves not measurable in this lead"
        return out
    if isinstance(ratio, float) and ratio >= 1.30 and isinstance(f1, float) and f1 >= 0.6:
        out["grade"] = "3AVB" if diss is True else "2AVB"
        out["confidence"] = min(1.0, 0.45 + 0.30 * (ratio - 1.0))
        return out
    rr_pattern = metrics.get("rr_pattern_ratio")
    if isinstance(pr, float) and 210.0 < pr <= 400.0 and (not isinstance(pr_sd, float) or pr_sd < 40.0):
        if isinstance(rr_pattern, float) and rr_pattern >= 1.6:
            # A long PR plus pauses at twice the basic cycle is what a blocked beat looks like, and the
            # blocked P wave itself was not measurable. Calling this first-degree block would be a guess.
            out["grade"] = None
            out["note"] = "long PR with pauses at a multiple of the basic cycle; blocked P not measurable"
            return out
        out["grade"] = "1AVB"
        out["confidence"] = min(1.0, 0.45 + (pr - 210.0) / 200.0)
        return out
    out["grade"] = None
    out["note"] = "P:QRS relationship normal"
    return out


def analyze_av_multilead(
    sig_mv: Sequence[Sequence[float]], fs: float, leads: Optional[Sequence[str]] = None
) -> Dict[str, object]:
    """Aggregate the P-wave measurement across the leads of a 12-lead.

    Two different questions need two different leads. The PR interval is measured on lead II, where the P
    wave is conventionally largest and the measurement is comparable to the printed PR; the atrial rate is
    taken from whichever lead explains its P waves best, because a blocked P wave that hides on a T wave in
    one lead shows as a notch in another.
    """
    arr = np.asarray(sig_mv, dtype=np.float64)
    if arr.ndim != 2:
        raise ValueError("expected a 2-D array of samples x leads")
    n_leads = arr.shape[1]
    names = [str(x) for x in leads] if leads else [f"L{i}" for i in range(n_leads)]
    per_lead: List[Dict[str, object]] = []
    for j in range(n_leads):
        m = analyze_av_conduction(arr[:, j], fs)
        m["lead"] = names[j] if j < len(names) else f"L{j}"
        per_lead.append(m)

    def f1_of(m: Dict[str, object]) -> float:
        v = m.get("train_f1")
        return float(v) if isinstance(v, float) else 0.0

    usable = [
        m
        for m in per_lead
        if f1_of(m) >= 0.60
        and isinstance(m.get("p_rate_bpm"), float)
        and (m.get("n_lattice") or 0) >= 4
    ]
    # The atrial rate is the FASTEST rate that at least two leads agree on. Picking the single best-fitting
    # lead prefers the sparsest explanation: a lead where the blocked P wave fell below the noise floor
    # fits one P per QRS perfectly and would hide a 2:1 block. Two-lead agreement stops one noisy lead
    # from deciding, and the fastest agreed rate stops a harmonic from winning.
    rate_lead = None
    supporters: List[Dict[str, object]] = []
    if usable:
        best_rate = None
        best_support: List[Dict[str, object]] = []
        for m in usable:
            r = float(m["p_rate_bpm"])
            sup = [o for o in usable if abs(float(o["p_rate_bpm"]) - r) <= 0.12 * r]
            if len(sup) > len(best_support) or (
                len(sup) == len(best_support) and best_rate is not None and r > best_rate
            ):
                best_rate = r
                best_support = sup
        # Two leads agreeing is the normal path. A single lead is accepted only when its train is dense and
        # almost perfectly explained, which is what a clean 2:1 strip looks like on one lead.
        single_ok = (
            len(best_support) == 1
            and f1_of(best_support[0]) >= 0.85
            and float(best_support[0].get("train_coverage") or 0.0) >= 0.80
        )
        need = 2 if len(usable) >= 2 else 1
        if len(best_support) >= need or single_ok:
            supporters = best_support
            rate_lead = max(best_support, key=lambda m: f1_of(m))
            out_rate = float(np.median([float(o["p_rate_bpm"]) for o in best_support]))
            qrs_rates = [float(o["qrs_rate_bpm"]) for o in best_support if isinstance(o.get("qrs_rate_bpm"), float)]
            if qrs_rates:
                rate_lead = dict(rate_lead)
                rate_lead["p_rate_bpm"] = round(out_rate, 1)
                rate_lead["p_qrs_ratio"] = round(out_rate / float(np.median(qrs_rates)), 2)
                spreads = [float(o["phase_spread"]) for o in best_support if isinstance(o.get("phase_spread"), float)]
                if spreads:
                    rate_lead["phase_spread"] = round(float(np.median(spreads)), 3)

    # PR: lead II by name, else the lead with the largest P in its median beat.
    pr_lead = None
    for m in per_lead:
        if str(m.get("lead", "")).upper() in ("II", "LEAD II"):
            pr_lead = m
            break
    if pr_lead is None or not pr_lead.get("p_in_template"):
        cands = [m for m in per_lead if m.get("p_in_template")]
        if cands:
            pr_lead = max(cands, key=lambda m: float(m.get("p_amp_mv") or 0.0))

    out: Dict[str, object] = dict(rate_lead if rate_lead is not None else per_lead[0])
    for key in ("pr_median_ms", "pr_sd_ms", "pr_beats", "p_amp_mv", "p_in_template"):
        out[key] = pr_lead.get(key) if pr_lead is not None else None
    out["pr_lead"] = pr_lead.get("lead") if pr_lead is not None else None
    out["rate_lead"] = rate_lead.get("lead") if rate_lead is not None else None
    out["n_leads_usable"] = len(usable)
    out["leads_used"] = [m["lead"] for m in usable]

    if rate_lead is not None:
        out["measurable"] = True
        out["p_present"] = True
        ratio = out.get("p_qrs_ratio")
        spread = out.get("phase_spread")
        if isinstance(ratio, float) and ratio >= 1.25:
            pr_sd = out.get("pr_sd_ms")
            by_phase = bool(isinstance(spread, float) and spread >= 0.10)
            by_pr = bool(isinstance(pr_sd, float) and pr_sd >= 35.0)
            out["av_dissociation"] = bool(by_phase or by_pr)
        else:
            out["av_dissociation"] = False
    out["measurable"] = bool(rate_lead is not None or out.get("p_in_template"))
    out["lead_count"] = n_leads
    out["per_lead"] = [
        {
            "lead": m["lead"],
            "measurable": m["measurable"],
            "p_rate_bpm": m["p_rate_bpm"],
            "train_f1": m["train_f1"],
            "p_qrs_ratio": m["p_qrs_ratio"],
            "pr_median_ms": m["pr_median_ms"],
            "pr_sd_ms": m["pr_sd_ms"],
            "phase_spread": m["phase_spread"],
            "av_dissociation": m["av_dissociation"],
        }
        for m in per_lead
    ]
    return out


def _cli(path: str) -> int:
    """Measure a trace dumped as JSON: {"fs": 250, "leads": [...], "sig": [[...samples x leads...]]}.

    This is how hf_ecg_space/ecg_av_block_e2e.ts compares the browser and server mirrors on one trace.
    """
    import json
    import sys

    payload = json.load(open(path))
    sig = np.asarray(payload["sig"], dtype=np.float64)
    fs = float(payload["fs"])
    leads = payload.get("leads")
    m = analyze_av_multilead(sig, fs, leads)
    g = grade_av_block(m)
    slim = {k: v for k, v in g.items() if k != "per_lead"}
    print(json.dumps(slim))
    return 0


if __name__ == "__main__":
    import sys as _sys

    raise SystemExit(_cli(_sys.argv[1]))
