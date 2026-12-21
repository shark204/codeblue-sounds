"""
Waveform measurements the rule layer needs but the classifier cannot supply.

The rules in lib/ecgRules.ts decide posterior infarction, per-lead ischemia, Sokolow-Lyon
hypertrophy and ectopy from measurements that only the waveform carries: the ST level in each lead
at J+60, the R and S amplitudes in the chest leads, the RR series and the premature-beat pattern.
This module computes them from a digitised lead trace and nothing else.

It is a line-for-line mirror of lib/ecgWaveformMetrics.ts, which the client-side image engine uses.
The two are kept numerically identical on purpose: the server and the browser must not disagree
about how deep an ST depression is. numpy only, no torch, no cv2, so it can be unit-tested alone.
"""
from __future__ import annotations

from typing import Dict, List, Optional, Sequence

import logging

import numpy as np

DEFAULT_QRS_MS = 90.0


def _median(values: Sequence[float]) -> float:
    return float(np.median(np.asarray(values, dtype=np.float64))) if len(values) else 0.0


def _usable_qrs_ms(qrs_ms: Optional[float]) -> float:
    if qrs_ms is not None and np.isfinite(qrs_ms) and 40.0 < float(qrs_ms) < 240.0:
        return float(qrs_ms)
    return DEFAULT_QRS_MS


def _baseline_before(sig: np.ndarray, peak: int, prev_peak: Optional[int], fs: float) -> Optional[float]:
    """Baseline for one beat: the flattest 60 ms window before the QRS.

    A fixed 140-to-55 ms window is the PR segment at normal rates, but at 140 bpm and above it sits on
    the preceding T wave and every ST level comes out falsely depressed. Searching the whole interval
    since the previous R for the flattest window lands on the PR segment at normal rates and on the
    T-P junction at tachycardia, which is where the true baseline is in both cases.
    """
    if prev_peak is not None and prev_peak < peak - 4:
        start = int(prev_peak + round(0.14 * fs))
    else:
        start = int(peak - round(0.14 * fs))
    # A peak inside the first 140 ms gives a negative start, and a negative slice bound wraps to the end
    # of the array, which produced an empty window and a ValueError that the caller's broad handler
    # turned into "no waveform block at all" for the whole record (103 of 129 records on the real set).
    if start < 0:
        start = 0
    stop = int(peak - round(0.02 * fs))
    if stop - start < 4 or stop > len(sig):
        return None
    win = max(3, int(round(0.06 * fs)))
    best: Optional[tuple] = None
    s = start
    while s + win <= stop:
        seg = sig[s : s + win]
        if seg.size < 2:
            break
        rng = float(np.max(seg) - np.min(seg))
        if best is None or rng < best[0]:
            best = (rng, float(np.median(seg)))
        s += 1
    if best is not None:
        return best[1]
    b0 = max(0, int(np.floor(peak - 0.14 * fs)))
    b1 = max(b0 + 1, int(np.floor(peak - 0.055 * fs)))
    if b1 <= b0 or b1 > len(sig):
        return None
    return float(np.median(sig[b0:b1]))


def st_at_j60(sig_mm: Sequence[float], peaks: Sequence[int], fs: float, qrs_ms: Optional[float]) -> Optional[float]:
    """ST level at J+60 ms, the measurement the ischemia rules are written against.

    The J point is QRS onset plus the measured QRS width; with the R peak at the middle of the QRS
    that is half a QRS width after the peak. The sample window is J+50 to J+70 ms and the value is
    the median across beats, so one noisy complex cannot move the lead.
    """
    vals = _st_beat_values(sig_mm, peaks, fs, qrs_ms)
    if len(vals) < 2:
        return None
    return round(_median(vals), 1)


def st_spread_mm(
    sig_mm: Sequence[float], peaks: Sequence[int], fs: float, qrs_ms: Optional[float]
) -> Optional[float]:
    """How reproducible the ST level is across the beats of one lead: median absolute deviation.

    A median ST is only worth something if the beats agree on it. This is the number the quality gate
    reads: a lead whose beats disagree by more than the effect size being looked for is noise, whatever
    its median says.
    """
    vals = _st_beat_values(sig_mm, peaks, fs, qrs_ms)
    if len(vals) < 3:
        return None
    med = _median(vals)
    return round(_median([abs(v - med) for v in vals]), 2)


def _st_beat_values(
    sig_mm: Sequence[float], peaks: Sequence[int], fs: float, qrs_ms: Optional[float]
) -> List[float]:
    sig = np.asarray(sig_mm, dtype=np.float64)
    if sig.size < 8 or len(peaks) < 2 or not np.isfinite(fs) or fs <= 0:
        return []
    qrs = _usable_qrs_ms(qrs_ms)
    j_offset = (qrs / 2.0 / 1000.0) * fs
    w0 = int(round(j_offset + 0.05 * fs))
    w1 = int(round(j_offset + 0.07 * fs))
    vals: List[float] = []
    peaks_l = [int(p) for p in peaks]
    for bi, p in enumerate(peaks_l):
        base = _baseline_before(sig, p, peaks_l[bi - 1] if bi > 0 else None, fs)
        if base is None:
            continue
        s0 = p + w0
        s1 = p + w1
        if s0 < 0 or s1 >= sig.size or s1 - s0 < 1:
            continue
        vals.append(float(np.median(sig[s0 : s1 + 1])) - base)
    return vals


def beat_amplitudes(
    sig_mm: Sequence[float], peaks: Sequence[int], fs: float, qrs_ms: Optional[float]
) -> Optional[Dict[str, float]]:
    """R and S amplitude in millimetres, measured from the PR baseline over the QRS window."""
    sig = np.asarray(sig_mm, dtype=np.float64)
    if sig.size < 8 or len(peaks) < 1 or not np.isfinite(fs) or fs <= 0:
        return None
    qrs = _usable_qrs_ms(qrs_ms)
    pre = max(1, int(round(0.045 * fs)))
    post = max(2, int(round((qrs / 1000.0 + 0.03) * fs)))
    rs: List[float] = []
    ss: List[float] = []
    peaks_l = [int(p) for p in peaks]
    for bi, p in enumerate(peaks_l):
        base = _baseline_before(sig, p, peaks_l[bi - 1] if bi > 0 else None, fs)
        if base is None:
            continue
        a = max(0, p - pre)
        b = min(sig.size - 1, p + post)
        if b - a < 3:
            continue
        seg = sig[a : b + 1] - base
        rs.append(float(np.max(seg)))
        ss.append(float(-np.min(seg)))
    if not rs:
        return None
    return {"r_mm": round(_median(rs), 1), "s_mm": round(_median(ss), 1)}


def rr_metrics(peaks: Sequence[int], fs: float) -> Dict[str, object]:
    """RR statistics: coefficient of variation, longest RR over the median, and the beat count."""
    if len(peaks) < 2 or not np.isfinite(fs) or fs <= 0:
        return {"rr_cv": None, "max_rr_ratio": None, "n_beats": len(peaks), "rr_series": []}
    pk = np.asarray(peaks, dtype=np.float64)
    rrs = np.diff(pk) / float(fs)
    ok = rrs[(rrs >= 0.25) & (rrs <= 2.4)]
    if ok.size < 3:
        return {"rr_cv": None, "max_rr_ratio": None, "n_beats": len(peaks), "rr_series": [float(v) for v in ok]}
    mean = float(np.mean(ok))
    sd = float(np.std(ok))
    med = float(np.median(ok))
    return {
        "rr_cv": round(sd / mean, 3) if mean > 0 else None,
        "max_rr_ratio": round(float(np.max(ok)) / med, 2) if med > 0 else None,
        "n_beats": len(peaks),
        "rr_series": [float(v) for v in ok],
    }


def ectopy_from_rr(
    rr_series: Sequence[float], wide_flags: Optional[Sequence[Optional[bool]]] = None
) -> Dict[str, object]:
    """Premature-beat pattern from the RR series alone.

    A premature beat shortens one RR and lengthens the next (the compensatory pause), so the pair
    sums to about two basic cycles. Requiring both halves keeps sinus arrhythmia or a single dropped
    beat from being read as ectopy. Wide versus narrow comes from the caller's per-beat QRS widths:
    a wide premature complex is ventricular, a narrow one is atrial.
    """
    out: Dict[str, object] = {"pattern": None, "premature_beats_wide": None, "premature_fraction": 0.0}
    if rr_series is None or len(rr_series) < 3:
        return out
    rr = [float(v) for v in rr_series]
    # The basic cycle cannot be the median of the whole series: in bigeminy half the intervals are
    # coupling intervals, so the median IS the short one. Each short-long pair carries its own cycle
    # (they sum to two cycles), and the pair is judged against that.
    pair_idx: List[int] = []
    pair_cycle: List[float] = []
    for i in range(len(rr) - 1):
        pre = rr[i]
        post = rr[i + 1]
        if not post >= 1.22 * pre:
            continue
        cycle = (pre + post) / 2.0
        if pre <= 0.85 * cycle and post >= 1.15 * cycle:
            pair_idx.append(i)
            pair_cycle.append(cycle)
    if not pair_idx:
        return out
    idx = pair_idx
    if len(pair_idx) == 1:
        i = pair_idx[0]
        cycle = pair_cycle[0]

        def _near(v: Optional[float]) -> bool:
            return v is not None and abs(v - cycle) <= 0.15 * cycle

        prev_v = rr[i - 1] if i - 1 >= 0 else None
        next_v = rr[i + 2] if i + 2 < len(rr) else None
        if not (_near(prev_v) or _near(next_v)):
            idx = []
    if not idx:
        return out
    beats = len(rr) + 1
    fraction = len(idx) / beats
    every_other = len(idx) >= 2 and all(v - idx[i - 1] == 2 for i, v in enumerate(idx) if i > 0)
    every_third = len(idx) >= 2 and all(v - idx[i - 1] == 3 for i, v in enumerate(idx) if i > 0)
    if every_other and fraction >= 0.3:
        pattern = "bigeminy"
    elif every_third:
        pattern = "trigeminy"
    elif len(idx) >= 2:
        pattern = "frequent"
    else:
        pattern = None
    wide: Optional[bool] = None
    if pattern is None:
        return out
    if wide_flags:
        # rr[i] is the interval that ends at beat i+1, so the premature beat itself is beat i+1.
        flags = [
            wide_flags[i + 1]
            for i in idx
            if i + 1 < len(wide_flags) and wide_flags[i + 1] is not None
        ]
        if flags:
            wide = sum(1 for f in flags if f) * 2 >= len(flags)
    return {"pattern": pattern, "premature_beats_wide": wide, "premature_fraction": round(fraction, 2)}


def trace_from_ink_patch(
    patch_ink: np.ndarray, thr: Optional[float] = None, max_dev_frac: float = 0.45
) -> Optional[np.ndarray]:
    """Turn a grid-removed ink patch into a 1-D trace in pixels, positive upward.

    The trace of a lead on a paper ECG is a thin dark line inside a grid. Removing the grid leaves ink
    whose weighted vertical centre of mass in each column is the trace height; columns with no usable
    ink are interpolated from their neighbours. This is the same extraction the analyzer already uses
    for its rhythm measurements, factored out so it can be tested on its own.
    """
    if patch_ink is None or patch_ink.ndim != 2 or patch_ink.size == 0:
        return None
    h, w = patch_ink.shape
    if thr is None:
        thr = max(18.0, float(np.percentile(patch_ink, 98.5)) * 0.38)
    # Isoelectric line = the median, over columns, of each column's ink centroid, and the measurement band
    # is then centred on it at the same width. This is the fix that was already applied to the amplitude
    # path's _trace; this extractor is the second site with the same defect. An argmax of per-row ink counts
    # lets a perfectly horizontal faint rule (a printed separator, the top edge of the calibration bar) win
    # over the real trace, and a trace printed low in its row then has one side of its QRS clipped: on
    # record 08210 this extractor reported V1 S 1.7 mm where the amplitude path measures 4.8 mm.
    cap = max(20, int(h * 0.32))
    mask = patch_ink > thr
    counts = np.sum(mask, axis=0)
    ok_cols = (counts > 0) & (counts <= cap)
    if int(np.sum(ok_cols)) < min(40, w):
        return None
    rows_idx = np.arange(h, dtype=np.float32)[:, None]
    cent = np.sum(rows_idx * mask, axis=0) / np.maximum(counts, 1).astype(np.float32)
    y_base = float(np.median(cent[ok_cols]))
    max_dev = max(24, int(h * max_dev_frac))
    lo = max(0, int(round(y_base)) - max_dev)
    hi = min(h, int(round(y_base)) + max_dev)
    y_base_b = y_base - lo
    sig = np.zeros(w, dtype=np.float32)
    valid = np.zeros(w, dtype=bool)
    for cx in range(w):
        col = patch_ink[lo:hi, cx]
        idx = np.where(col > thr)[0]
        idx = idx[np.abs(idx - y_base_b) <= max_dev]
        if len(idx) == 0 or len(idx) > cap:
            continue
        wt = col[idx]
        sig[cx] = y_base_b - float(np.sum(idx * wt) / np.sum(wt))
        valid[cx] = True
    if int(np.sum(valid)) < 40:
        return None
    xs = np.where(valid)[0]
    sig = np.interp(np.arange(w), xs, sig[xs]).astype(np.float32)
    return sig - np.median(sig)


def detect_r_peaks(sig: np.ndarray, fs: float) -> np.ndarray:
    """Derivative-energy R peak detector: sharp QRS complexes stand out from smooth T waves."""
    if sig is None or sig.size < 8 or not np.isfinite(fs) or fs <= 0:
        return np.array([], dtype=int)
    d1 = np.abs(np.diff(sig, prepend=sig[0]))
    win = max(2, int(round(fs * 0.03)))
    energy = np.convolve(d1, np.ones(win, dtype=np.float32) / float(win), mode="same")
    min_rr = max(4, int(round(0.28 * fs)))
    prom = max(1e-6, float(np.percentile(energy, 92.0)) * 0.45)
    peaks: List[int] = []
    last = -min_rr
    for i in range(1, energy.size - 1):
        if energy[i] >= prom and energy[i] >= energy[i - 1] and energy[i] >= energy[i + 1]:
            if i - last >= min_rr:
                peaks.append(i)
                last = i
            elif peaks and energy[i] > energy[peaks[-1]]:
                peaks[-1] = i
                last = i
    return np.array(peaks, dtype=int)


_LEAD_ORDER = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]
# Quality bars for the two beat-relationship paths (AV block and ectopy). None of these is a detection
# threshold: each states a condition the measurement itself has to meet before the rules may read it, the
# same way the ST gate does. On the photographed prints the scorecard uses there are 3-8 beats per lead and
# the rhythm comes from one lead, so a single long interval or a single short-long pair is not evidence of
# anything on its own.
AV_P_RATE_MIN_BPM = 40.0     # a P train slower than 40/min is not an atrial rhythm this detector can grade
AV_P_RATE_MAX_BPM = 160.0    # above 160/min the "P waves" are flutter waves, T waves or artifact
AV_TRAIN_F1_MIN = 0.80       # how much of the atrial train the fitted rate actually explains
AV_PHASE_SPREAD_MAX = 0.15   # cycle-to-cycle phase jitter of that train, in fractions of a cycle
AV_MIN_LEADS_USABLE = 2      # one lead cannot separate a blocked P wave from a missed one
ARRHYTHMIA_MIN_BEATS = 8     # a dropped beat or a premature pair needs more than one cycle to repeat in
PAUSE_MIN_LEADS = 3          # a pause has to show up in more than the lead it was found in
ECTOPY_MIN_LEADS = 3         # same for the premature-beat pattern
ECTOPY_MIN_CONSECUTIVE_PAIRS = 3  # one short-long pair is not bigeminy; it has to alternate and repeat


def _grade_agrees_across_lead_subsets(leads_mm, fs, names, full_grade):
    """Does the AV-block grade survive being measured on the limb leads and on the chest leads alone?

    True / False when it could be recomputed, None when it could not (so the caller abstains rather than
    treating a missing check as a pass).
    """
    if not full_grade or not names:
        return None
    try:
        from av_block_detector import analyze_av_multilead, grade_av_block
    except Exception:
        return None
    n_common = min(int(np.asarray(leads_mm[k]).size) for k in names)
    if n_common < 32:
        return None
    limb = [k for k in names if k in ("I", "II", "III", "aVR", "aVL", "aVF")]
    chest = [k for k in names if str(k).startswith("V")]
    if len(limb) < 2 or len(chest) < 2:
        return None

    def grade_of(subset):
        sig = np.stack([np.asarray(leads_mm[k], dtype=np.float64)[:n_common] * 0.1 for k in subset], axis=1)
        return grade_av_block(analyze_av_multilead(sig, fs, subset)).get("grade")

    try:
        return grade_of(limb) == full_grade and grade_of(chest) == full_grade
    except Exception:
        return None


def arrhythmia_quality(leads_mm, lead_peaks, fs, av_block, ectopy_pattern, n_beats, strip=None):
    """Can the AV-block grade, the RR pause and the ectopy pattern be trusted, or must the rules abstain?

    Three independent verdicts, because the three feed different limbs of the rules:
      av_reliable       the atrial train is a P train (rate in band, well explained, stable, in >= 2 leads)
                        and the grade reproduces on the limb leads alone and the chest leads alone;
      rr_pause_reliable a 1.75-2.25x interval (the second-degree RR limb) shows up in >= 3 leads and the
                        strip carries enough beats for a pause to mean something;
      ectopy_reliable   the premature-beat pattern shows up in >= 3 leads and on both halves of the strip.
    """
    q = {
        "n_beats": int(n_beats or 0),
        "min_beats": ARRHYTHMIA_MIN_BEATS,
        "pause_leads": 0,
        "leads_with_intervals": 0,
        "ectopy_leads_agree": 0,
        "ectopy_split_agrees": None,
        "av_reliable": False,
        "av_abstain_reason": None,
        "rr_pause_reliable": False,
        "rr_pause_abstain_reason": None,
        "ectopy_reliable": False,
        "ectopy_abstain_reason": None,
    }
    names = [k for k in _LEAD_ORDER if k in leads_mm and np.asarray(leads_mm[k]).size > 0]
    strip = strip or {}
    if strip and not strip.get("strip_reliable"):
        q["strip_rejected"] = strip.get("rows_consistent")
        strip = {}
    if strip.get("n_beats"):
        q["n_beats"] = int(strip["n_beats"])
        q["strip_used"] = True
    if not names or not fs or fs <= 0:
        q["av_abstain_reason"] = q["rr_pause_abstain_reason"] = q["ectopy_abstain_reason"] = "no_leads_digitised"
        return q
    rr_by_lead = {}
    for k in names:
        pk = (lead_peaks or {}).get(k)
        if pk is None or len(pk) < 3:
            continue
        rr = np.diff(np.asarray(pk, dtype=np.float64)) / float(fs)
        rr = rr[(rr > 0.25) & (rr < 2.5)]
        if rr.size >= 4:
            rr_by_lead[k] = rr
    q["leads_with_intervals"] = len(rr_by_lead)

    # ---- AV block --------------------------------------------------------
    av = av_block or {}
    reason = None
    if not av.get("measurable"):
        reason = "p_waves_not_measurable"
    else:
        p_rate = av.get("p_rate_bpm")
        f1 = av.get("train_f1")
        spread = av.get("phase_spread")
        n_lead = av.get("n_leads_usable")
        if not isinstance(p_rate, (int, float)) or not (AV_P_RATE_MIN_BPM <= float(p_rate) <= AV_P_RATE_MAX_BPM):
            reason = "atrial_train_outside_p_wave_band"
        elif not isinstance(f1, (int, float)) or float(f1) < AV_TRAIN_F1_MIN:
            reason = "atrial_train_poorly_explained"
        elif isinstance(spread, (int, float)) and float(spread) > AV_PHASE_SPREAD_MAX:
            reason = "atrial_train_phase_unstable"
        elif not isinstance(n_lead, (int, float)) or int(n_lead) < AV_MIN_LEADS_USABLE:
            reason = "atrial_train_single_lead"
        elif (q["n_beats"] or 0) < ARRHYTHMIA_MIN_BEATS:
            reason = "too_few_beats"
        else:
            agree = _grade_agrees_across_lead_subsets(leads_mm, fs, names, av.get("grade"))
            if agree is None:
                reason = "grade_not_recomputable"
            elif not agree:
                reason = "grade_not_reproducible_across_leads"
    q["av_reliable"] = reason is None
    q["av_abstain_reason"] = reason

    # ---- RR pause (the second-degree RR limb) ----------------------------
    inband = 0
    for rr in rr_by_lead.values():
        med = float(np.median(rr))
        if med > 0 and 1.75 <= float(rr.max()) / med <= 2.25:
            inband += 1
    q["pause_leads"] = inband
    if strip.get("pause_columns") is not None:
        # With the strip the beats are agreed by two leads inside each column, so the question is no longer
        # whether other leads see the pause; it is whether the pause repeats. One long interval is one long
        # interval, however many leads agree it happened.
        inband = min(int(strip["pause_columns"]), int(strip.get("pause_occurrences") or 0))
        q["pause_columns"] = int(strip["pause_columns"])
        q["pause_occurrences"] = int(strip.get("pause_occurrences") or 0)
    pause_reason = None
    if (q["n_beats"] or 0) < ARRHYTHMIA_MIN_BEATS:
        pause_reason = "too_few_beats"
    elif inband < PAUSE_MIN_LEADS:
        pause_reason = "pause_not_repeated_across_columns"
    q["rr_pause_reliable"] = pause_reason is None
    q["rr_pause_abstain_reason"] = pause_reason

    # ---- Ectopy ----------------------------------------------------------
    ect_reason = None
    if not ectopy_pattern:
        ect_reason = "no_pattern_measured"
    elif strip:
        # With the strip: bigeminy/trigeminy require >=2 consecutive alternating pairs (or split agreement);
        # frequent/isolated ectopy (PVC or PAC) requires >=1 confirmed premature-beat + pause pair and >=6 beats.
        # Do NOT reject narrow premature complexes (wide=False), because PACs are narrow-QRS by definition.
        split_ok = strip.get("ectopy_split_agrees")
        pairs_n = int(strip.get("ectopy_consecutive_pairs") or 0)
        wide = strip.get("premature_qrs_wide_or_discordant")
        prem_frac = float(strip.get("premature_fraction") or 0.0)
        q["ectopy_split_agrees"] = split_ok
        q["ectopy_consecutive_pairs"] = pairs_n
        q["premature_qrs_wide_or_discordant"] = wide
        is_repeating_pattern = ectopy_pattern in ("bigeminy", "trigeminy")
        if (q["n_beats"] or 0) < 6:
            ect_reason = "too_few_beats"
        elif is_repeating_pattern and pairs_n < 2 and not split_ok:
            ect_reason = "pattern_not_repeating_pairs"
        elif not is_repeating_pattern and (pairs_n < 2 or (not split_ok and prem_frac < 0.18)):
            ect_reason = "no_confirmed_premature_pair"
    else:
        pats = [ectopy_from_rr([float(v) for v in rr])["pattern"] for rr in rr_by_lead.values() if rr.size >= 5]
        agree = sum(1 for p in pats if p == ectopy_pattern)
        q["ectopy_leads_agree"] = agree
        split_ok = None
        if rr_by_lead:
            best = max(rr_by_lead.values(), key=lambda v: v.size)
            mid = best.size // 2
            first = ectopy_from_rr([float(x) for x in best[:mid]])["pattern"] if mid >= 3 else None
            second = ectopy_from_rr([float(x) for x in best[mid:]])["pattern"] if best.size - mid >= 3 else None
            split_ok = first == ectopy_pattern and second == ectopy_pattern
            q["ectopy_split_agrees"] = bool(split_ok)
        is_repeating_pattern = ectopy_pattern in ("bigeminy", "trigeminy")
        if (q["n_beats"] or 0) < (ARRHYTHMIA_MIN_BEATS if is_repeating_pattern else 6):
            ect_reason = "too_few_beats"
        elif agree < ECTOPY_MIN_LEADS:
            ect_reason = "pattern_in_one_lead_only"
        elif is_repeating_pattern and not split_ok:
            ect_reason = "pattern_not_reproducible_on_a_different_beat_set"
    q["ectopy_reliable"] = ect_reason is None
    q["ectopy_abstain_reason"] = ect_reason
    return q


def _consensus_beats(per_lead, tol_s=0.06):
    """Beats the leads of one column agree on.

    The leads stacked in a column are simultaneous, so a beat two of them see is a beat; a beat only one of them
    sees is that lead's detection miss. Clustering the peak times and keeping the clusters with two or more
    supporting leads is what separates a real dropped beat from a missed one.
    """
    times = np.sort(np.concatenate([np.asarray(t, dtype=np.float64) for _, t, _, _ in per_lead])) if per_lead else np.asarray([])
    need = 2 if len(per_lead) >= 2 else 1
    out = []
    support = []
    i = 0
    while i < times.size:
        j = i
        while j + 1 < times.size and times[j + 1] - times[i] <= tol_s:
            j += 1
        centre = float(np.median(times[i:j + 1]))
        leads_here = set()
        for lead, t, _, _ in per_lead:
            if np.any(np.abs(np.asarray(t) - centre) <= tol_s):
                leads_here.add(lead)
        if len(leads_here) >= need:
            out.append(centre)
            support.append(len(leads_here))
        i = j + 1
    return out, support


def _alternating_pairs(rr):
    """Indices of short-long pairs that behave like a premature beat plus its compensatory pause."""
    pairs = []
    for i in range(len(rr) - 1):
        pre, post = float(rr[i]), float(rr[i + 1])
        if post < 1.22 * pre:
            continue
        cycle = (pre + post) / 2.0
        if pre <= 0.85 * cycle and post >= 1.15 * cycle:
            pairs.append(i)
    return pairs


def measure_rhythm_strip(rows, px_per_mm, speed_mm_s):
    """Stitch the print's columns into a full-width rhythm strip, with beats agreed by more than one lead.

    A 12-lead print draws its leads as rows of columns: one lead covers only one column of time, so a single
    lead box carries two seconds of rhythm. The leads stacked in a column are simultaneous, which gives two
    independent things at once: more of the print's time, and a check on every beat. Beats are detected inside
    each column and then kept only where two of that column's leads agree, so a beat one lead misses is not
    read as a pause. Intervals are measured inside a column, because the blank paper between columns is not
    time the heart spent.
    """
    if not rows or not px_per_mm or float(px_per_mm) <= 0 or not speed_mm_s or float(speed_mm_s) <= 0:
        return {}
    fs = float(px_per_mm) * float(speed_mm_s)
    items = []
    for ri, row in enumerate(rows):
        for it in row:
            if len(it) < 2 or it[1] is None:
                continue
            x1 = float(it[2]) if len(it) > 2 else 0.0
            items.append((ri, str(it[0]), it[1], x1))
    if not items:
        return {}
    x0 = min(it[3] for it in items)
    cols = {}
    for ri, lead, patch, x1 in items:
        cols.setdefault(round(x1, -1), []).append((ri, lead, patch))
    col_keys = sorted(cols)
    beats, support, col_rr, col_pairs, col_sizes = [], [], {}, {}, {}
    for ck in col_keys:
        per_lead = []
        for ri, lead, patch in cols[ck]:
            arr = np.asarray(patch)
            if arr.ndim != 2 or arr.shape[1] < 8:
                continue
            sig = trace_from_ink_patch(patch)
            if sig is None:
                continue
            pk = detect_r_peaks(sig, fs)
            t = (ck - x0) / fs + np.asarray(pk, dtype=np.float64) / fs
            per_lead.append((lead, t, sig, pk))
        if not per_lead:
            continue
        cons, sup = _consensus_beats(per_lead)
        beats.extend(cons)
        support.extend(sup)
        rr = np.diff(np.asarray(cons, dtype=np.float64)) if len(cons) >= 2 else np.asarray([])
        rr = rr[(rr > 0.25) & (rr < 2.5)]
        col_rr[ck] = [float(v) for v in rr]
        col_pairs[ck] = _alternating_pairs([float(v) for v in rr])
        # QRS size of every beat in this column, from the lead with the most detections, so a premature beat
        # can be called wide or discordant instead of merely early.
        best = max(per_lead, key=lambda pl: pl[3].size)
        lead0, t0, sig0, pk0 = best
        sizes = []
        for p in pk0:
            a = max(0, int(p) - int(0.06 * fs))
            b = min(sig0.size, int(p) + int(0.06 * fs))
            sizes.append(float(np.max(sig0[a:b]) - np.min(sig0[a:b])) if b > a else None)
        col_sizes[ck] = {"lead": lead0, "sizes": sizes, "sig": sig0, "peaks": [int(p) for p in pk0]}
    if not beats:
        return {}
    rr_all = [v for ck in col_keys for v in col_rr.get(ck, [])]
    out = {
        "rows": len(rows),
        "columns": len(col_keys),
        "leads": [[it[1] for it in row] for row in rows],
        "beats_per_column": {str(k): len(col_rr.get(k, [])) + 1 for k in col_keys},
        "n_beats": len(beats),
        "consensus_lead_support_median": float(np.median(support)) if support else None,
        "duration_s": round(max(beats) - min(beats), 2) if beats else None,
    }
    if len(rr_all) < 3:
        out["note"] = "too few intervals across the strip"
        return out
    rr = np.asarray(rr_all, dtype=np.float64)
    med = float(np.median(rr))
    out["rr_series"] = [round(float(v), 3) for v in rr]
    out["rr_cv"] = round(float(rr.std() / rr.mean()), 3) if rr.mean() > 0 else None
    out["max_rr_ratio"] = round(float(rr.max() / med), 3) if med > 0 else None
    # A pause has to repeat: one long interval is one long interval, in any lead.
    pause_cols = [ck for ck in col_keys if any(1.75 <= v / max(1e-6, float(np.median(col_rr[ck]))) <= 2.25 for v in col_rr[ck])]
    out["pause_columns"] = len(pause_cols)
    out["pause_occurrences"] = sum(1 for v in rr_all if med > 0 and 1.75 <= v / med <= 2.25)
    # Ectopy: the pattern has to alternate for three consecutive pairs in one column, not once.
    pairs_by_col = {str(k): v for k, v in col_pairs.items()}
    best_run = 0
    best_col = None
    for ck, pairs in col_pairs.items():
        run = 1 if pairs else 0
        best_here = run
        for a, b in zip(pairs, pairs[1:]):
            if b - a == 2:
                run += 1
                best_here = max(best_here, run)
            else:
                run = 1
        if best_here > best_run:
            best_run, best_col = best_here, ck
    out["ectopy_pairs_by_column"] = pairs_by_col
    out["ectopy_consecutive_pairs"] = int(best_run)
    ect = ectopy_from_rr([float(v) for v in rr_all])
    out["ectopy_pattern"] = ect["pattern"]
    out["premature_fraction"] = ect["premature_fraction"]
    # Wide or discordant premature beat: its QRS is bigger than the basic beats or points the other way.
    wide_or_discordant = None
    if best_col is not None and col_sizes.get(best_col):
        info = col_sizes[best_col]
        sizes = [v for v in info["sizes"] if v is not None]
        rr_col = col_rr.get(best_col) or []
        pairs = col_pairs.get(best_col) or []
        if len(sizes) >= 3 and pairs:
            base = float(np.median(sizes))
            prem_idx = [i + 1 for i in pairs]
            prem_sizes = [sizes[i] for i in prem_idx if i < len(sizes)]
            if prem_sizes and base > 0:
                wide_or_discordant = bool(max(prem_sizes) >= 1.4 * base)
    out["premature_qrs_wide_or_discordant"] = wide_or_discordant
    mid = rr.size // 2
    first = ectopy_from_rr([float(v) for v in rr[:mid]])["pattern"] if mid >= 3 else None
    second = ectopy_from_rr([float(v) for v in rr[mid:]])["pattern"] if rr.size - mid >= 3 else None
    out["ectopy_split_agrees"] = bool(ect["pattern"] and first == ect["pattern"] and second == ect["pattern"])
    consistent = 0
    counts = [len(col_rr.get(ck, [])) + 1 for ck in col_keys]
    if counts:
        med_c = float(np.median(counts))
        if med_c >= 1 and max(counts) <= 1.6 * med_c and min(counts) >= 0.5 * med_c:
            consistent = 1
    out["columns_consistent"] = bool(consistent)
    out["strip_reliable"] = bool(consistent and len(beats) >= ARRHYTHMIA_MIN_BEATS)
    return out


P_WAVE_FS = 250
P_WAVE_SAMPLES = 2500


def leads_matrix_250hz(leads_mm, fs, target_fs=P_WAVE_FS, n=P_WAVE_SAMPLES, lead_ii=None, gain_mm_mv=10.0):
    """The 12 x 2500 array (in mV) the P-wave model expects, built from the digitised leads.

    The leads arrive at the print's own sampling rate (px_per_mm x paper speed, about 150 Hz here) and at
    whatever length their column gave us. The model was trained on ten seconds at 250 Hz, so the trace is
    resampled in time and the tail is held at the last value rather than zero-filled: a step down to zero
    looks like a baseline shift to a model that reads P waves off the baseline. Leads that were not
    digitised stay flat, in their canonical position, so the channel order the model was trained on holds.
    """
    if not leads_mm or not fs or float(fs) <= 0:
        return None
    names = [k for k in _LEAD_ORDER if k in leads_mm and np.asarray(leads_mm[k]).size >= 16]
    if not names:
        return None
    n_common = min(int(np.asarray(leads_mm[k]).size) for k in names)
    t_src = np.arange(n_common, dtype=np.float64) / float(fs)
    t_dst = np.arange(int(n), dtype=np.float64) / float(target_fs)
    mat = np.zeros((len(_LEAD_ORDER), int(n)), dtype=np.float32)
    for i, name in enumerate(_LEAD_ORDER):
        if name not in names:
            continue
        sig = np.asarray(leads_mm[name], dtype=np.float64)[:n_common] / max(1.0, float(gain_mm_mv or 10.0))  # mm -> mV
        res = np.interp(t_dst, t_src, sig)
        res[t_dst > t_src[-1]] = sig[-1]
        mat[i] = res.astype(np.float32)
    if lead_ii is not None:
        # The bottom rhythm strip is one continuous Lead II for the whole print, and lead II is where the P wave
        # is largest. When it is available it replaces the grid's two-second Lead II slice.
        strip = np.asarray(lead_ii, dtype=np.float64).ravel()
        if strip.size >= 32:
            t_strip = np.arange(strip.size, dtype=np.float64) / float(target_fs)
            res = np.interp(t_dst, t_strip, strip)
            res[t_dst > t_strip[-1]] = strip[-1]
            mat[_LEAD_ORDER.index("II")] = res.astype(np.float32)
    return mat


def _otsu_split(patch_ink, floor=18.0):
    """The ink cut that separates the trace from the paper grid, computed from this page's own pixels.

    A fixed fraction of the dark percentile moved with how much of the page was trace: on pages whose grid
    lines print darker it let the grid through and no blank row existed anywhere on the page, so the strip
    could never be separated. The grey values on these prints form two clear groups, grid around 40-60 and
    trace above 120 (on the inverted scale), and Otsu finds the cut between them without being told where it is.
    """
    vals = patch_ink[patch_ink > floor]
    if vals.size < 64:
        return floor
    hist, _ = np.histogram(vals, bins=256, range=(0.0, 255.0))
    total = float(hist.sum())
    sum_all = float((np.arange(256) * hist).sum())
    w_b = 0.0
    sum_b = 0.0
    best = -1.0
    cut = floor
    for t in range(256):
        w_b += float(hist[t])
        if w_b == 0.0:
            continue
        w_f = total - w_b
        if w_f <= 0.0:
            break
        sum_b += float(t) * float(hist[t])
        m_b = sum_b / w_b
        m_f = (sum_all - sum_b) / w_f
        var = w_b * w_f * (m_b - m_f) ** 2
        if var > best:
            best = var
            cut = float(t)
    return max(float(floor), cut)


BOTTOM_STRIP_MIN_HEIGHT_PX = 24
BOTTOM_STRIP_MIN_COVERAGE = 0.85   # of the print's width, the trace has to be there
BOTTOM_STRIP_MIN_WIDTH_FRAC = 0.60  # of the image width, so a fragment is not mistaken for the strip
BOTTOM_STRIP_MAX_HEIGHT_PX = 260        # one trace band; taller means two rows were merged
BOTTOM_STRIP_MIN_DURATION_S = 6.0
BOTTOM_STRIP_MIN_BEATS = 4
BOTTOM_STRIP_MAX_BEATS = 30        # ten seconds at 24-180 bpm


def measure_bottom_strip(patch_ink, px_per_mm, speed_mm_s, image_width_px=None):
    """The printed Lead II rhythm strip along the bottom of the page, measured directly.

    The twelve-lead grid gives every lead about two seconds, so a rhythm series stitched from its columns is
    noisy. Most of these prints also carry a full-width rhythm strip below the grid: one continuous lead for
    the whole ten seconds, and the right source for RR, pauses, ectopy and the P-wave matrix.

    Every condition below is a thing the strip has to show before it is believed. When one fails the caller
    keeps its previous source and the block says which one failed; nothing is invented from a partial strip.
    """
    out = {"found": False, "reason": None, "source": "bottom_strip"}
    if patch_ink is None or px_per_mm is None or float(px_per_mm) <= 0 or not speed_mm_s or float(speed_mm_s) <= 0:
        out["reason"] = "no_patch"
        return out
    patch = np.asarray(patch_ink)
    if patch.ndim != 2 or patch.shape[0] < BOTTOM_STRIP_MIN_HEIGHT_PX or patch.shape[1] < 64:
        out["reason"] = "strip_region_too_small"
        out["height_px"] = int(patch.shape[0]) if patch.ndim == 2 else 0
        return out
    height, width = int(patch.shape[0]), int(patch.shape[1])
    out["height_px"] = height
    out["width_px"] = width
    if image_width_px and width < BOTTOM_STRIP_MIN_WIDTH_FRAC * float(image_width_px):
        out["reason"] = "strip_narrower_than_the_page"
        out["width_frac"] = round(width / float(image_width_px), 3)
        return out
    # The strip is found from the page itself, not from where the lead boxes happen to end: the region below
    # the grid also holds printed labels, and on some layouts the last box already reaches into the strip. The
    # page is split where the ink stops, and the lowest band that is one full-width trace is the strip. Printed
    # text lines and footers fail the width or the height test, so they cannot win.
    thr_band = _otsu_split(patch)
    ink = patch > thr_band
    rowc = ink.sum(axis=1)
    blank = rowc <= 0
    gaps = []
    i = 0
    while i < height:
        if blank[i]:
            j = i
            while j < height and blank[j]:
                j += 1
            if j - i >= 6:
                gaps.append((i, j - 1))
            i = j
        else:
            i += 1
    if not gaps:
        out["reason"] = "no_blank_separation_on_the_page"
        return out
    bands = []
    prev_end = -1
    for g0, g1 in gaps + [(height, height - 1)]:
        a0, b0 = prev_end + 1, g0 - 1
        prev_end = g1
        h = b0 - a0 + 1
        if h < BOTTOM_STRIP_MIN_HEIGHT_PX or h > BOTTOM_STRIP_MAX_HEIGHT_PX:
            continue
        if a0 < 0.45 * height:
            continue
        cov = float(ink[a0:b0 + 1, :].any(axis=0).mean())
        if cov >= BOTTOM_STRIP_MIN_COVERAGE:
            bands.append((a0, b0, h, cov))
    if not bands:
        out["reason"] = "no_full_width_trace_band_in_the_bottom_half"
        return out
    a0, b0, band_h, coverage = bands[-1]
    out["coverage"] = round(coverage, 3)
    out["height_px"] = int(band_h)
    out["band_top_px"] = int(a0)
    out["band_bottom_px"] = int(b0)
    patch = patch[a0:b0 + 1, :]
    fs = float(px_per_mm) * float(speed_mm_s)
    # The band is already the strip alone, so a rise of most of the band is the real trace (baseline wander),
    # not something to clip: the extractor's default band would flatten the tops of those excursions.
    sig_px = trace_from_ink_patch(patch, max_dev_frac=0.9)
    if sig_px is None or sig_px.size < 32:
        out["reason"] = "no_trace_in_strip_region"
        return out
    # These prints start the strip with a square calibration pulse. Its two edges are vertical steps of most
    # of the band height and would read as beats, so the series starts after it.
    sig_px = np.asarray(sig_px, dtype=np.float64)
    head = max(8, int(0.15 * sig_px.size))
    if head < sig_px.size - 32:
        cut = None
        # A calibration pulse is a flat top far from the strip's own baseline: find the first long plateau in
        # the opening columns and start the series after it. This is the print's own square wave, not a beat.
        base_level = float(np.median(sig_px))
        band_h = float(patch.shape[0])
        for c0 in range(0, head - 15):
            seg = sig_px[c0:c0 + 15]
            if float(seg.max() - seg.min()) <= 3.0 and abs(float(np.median(seg)) - base_level) >= 0.40 * band_h:
                plateau = float(np.median(seg))
                c1 = c0 + 15
                while c1 < sig_px.size and abs(float(sig_px[c1]) - plateau) <= 3.0:
                    c1 += 1
                cut = c1
                break
        if cut is None:
            jumps = np.abs(np.diff(sig_px[:head]))
            if jumps.size and float(jumps.max()) >= 0.5 * band_h:
                cut = int(np.argmax(jumps)) + 1
        if cut is not None:
            sig_px = sig_px[cut:]
            out["calibration_pulse_trimmed_px"] = int(cut)
    if sig_px.size < 32:
        out["reason"] = "no_trace_after_calibration_pulse"
        return out
    sig_mm = sig_px / float(px_per_mm)
    dur_s = float(sig_mm.size) / fs
    out["duration_s"] = round(dur_s, 2)
    if dur_s < BOTTOM_STRIP_MIN_DURATION_S:
        out["reason"] = "strip_shorter_than_six_seconds"
        return out
    peaks = detect_r_peaks(sig_px, fs)
    # A beat at the very edge of the strip is printed only in part and the trace there is cut by the crop, so
    # its peak is not a beat: the intervals it makes are artefacts. Beats have to sit fully inside the strip.
    edge = 0.20 * fs
    kept = [int(p) for p in peaks if edge <= float(p) <= (sig_px.size - 1 - edge)]
    out["edge_guard_dropped_beats"] = int(len(peaks) - len(kept))
    peaks = np.asarray(kept, dtype=np.int64)
    n_beats = int(peaks.size)
    out["n_beats"] = n_beats
    if n_beats < BOTTOM_STRIP_MIN_BEATS:
        out["reason"] = "too_few_beats_in_strip"
        return out
    if n_beats > BOTTOM_STRIP_MAX_BEATS:
        out["reason"] = "too_many_beats_for_a_ten_second_strip"
        return out
    rr = np.diff(np.asarray(peaks, dtype=np.float64)) / fs
    rr = rr[(rr > 0.25) & (rr < 2.5)]
    if rr.size < 3:
        out["reason"] = "too_few_intervals_in_strip"
        return out
    med = float(np.median(rr))
    out.update({
        "found": True,
        "rr_series": [round(float(v), 3) for v in rr],
        "rr_cv": round(float(rr.std() / rr.mean()), 3) if rr.mean() > 0 else None,
        "max_rr_ratio": round(float(rr.max() / med), 3) if med > 0 else None,
        "pause_occurrences": int(sum(1 for v in rr if med > 0 and 1.75 <= v / med <= 2.25)),
        "consensus_lead_support_median": None,
        "pause_columns": None,
    })
    ect = ectopy_from_rr([float(v) for v in rr])
    out["ectopy_pattern"] = ect["pattern"]
    out["premature_fraction"] = ect["premature_fraction"]
    pairs = _alternating_pairs([float(v) for v in rr])
    best_run = 1 if pairs else 0
    run = best_run
    for a, b in zip(pairs, pairs[1:]):
        run = run + 1 if b - a == 2 else 1
        best_run = max(best_run, run)
    out["ectopy_consecutive_pairs"] = int(best_run)
    wide = None
    if pairs:
        sizes = []
        for pk in peaks:
            a = max(0, int(pk) - int(0.06 * fs))
            b = min(sig_mm.size, int(pk) + int(0.06 * fs))
            sizes.append(float(np.max(sig_mm[a:b]) - np.min(sig_mm[a:b])) if b > a else None)
        good = [v for v in sizes if v is not None]
        if len(good) >= 3:
            base = float(np.median(good))
            prem = [sizes[i + 1] for i in pairs if i + 1 < len(sizes) and sizes[i + 1] is not None]
            if prem and base > 0:
                wide = bool(max(prem) >= 1.4 * base)
    out["premature_qrs_wide_or_discordant"] = wide
    mid = rr.size // 2
    first = ectopy_from_rr([float(v) for v in rr[:mid]])["pattern"] if mid >= 3 else None
    second = ectopy_from_rr([float(v) for v in rr[mid:]])["pattern"] if rr.size - mid >= 3 else None
    out["ectopy_split_agrees"] = bool(ect["pattern"] and first == ect["pattern"] and second == ect["pattern"])
    out["columns_consistent"] = True
    out["strip_reliable"] = True
    out["_strip_mm"] = [float(v) for v in sig_mm]  # internal: the trace itself, popped by the caller
    return out


def measure_leads_from_ink(
    lead_patches: Dict[str, np.ndarray],
    px_per_mm: float,
    speed_mm_s: float,
    qrs_ms: Optional[float] = None,
    strip: Optional[Dict[str, object]] = None,
    with_matrix: bool = False,
    lead_ii_250hz: Optional[Sequence[float]] = None,
    gain_mm_mv: float = 10.0,
    rhythm_sig_mm: Optional[Sequence[float]] = None,
) -> Dict[str, object]:
    """Ink patches -> per-lead traces -> the full measurement block.

    `px_per_mm` and `speed_mm_s` set the scale: one millimetre is 1/speed seconds horizontally, so the
    sampling rate of a digitised trace is px_per_mm * speed_mm_s samples per second. The rhythm
    measurements come from the lead with the most detected beats.
    """
    if not lead_patches or px_per_mm is None or px_per_mm <= 0 or speed_mm_s is None or speed_mm_s <= 0:
        return {}
    fs = float(px_per_mm) * float(speed_mm_s)
    leads_mm: Dict[str, np.ndarray] = {}
    lead_peaks: Dict[str, np.ndarray] = {}
    best_lead: Optional[str] = None
    for name, patch in lead_patches.items():
        sig_px = trace_from_ink_patch(patch)
        if sig_px is None:
            continue
        leads_mm[str(name)] = sig_px / float(px_per_mm)
        pk = detect_r_peaks(sig_px, fs)
        lead_peaks[str(name)] = pk
        if best_lead is None or pk.size > lead_peaks[best_lead].size:
            best_lead = str(name)
    if not leads_mm or best_lead is None:
        return {}
    # `out` has to exist before the AV block block writes into it. It used to be created after, so the
    # assignment inside the try raised UnboundLocalError, the handler swallowed it, and every AV-block
    # field (p_qrs_ratio, av_dissociation, grade) was silently absent from every response. That is what
    # kept the second- and third-degree AV block rules from ever firing.
    _rhythm_sig = (
        rhythm_sig_mm
        if isinstance(rhythm_sig_mm, (list, tuple, np.ndarray)) and len(rhythm_sig_mm) >= 120
        else (strip.get("_strip_mm") if isinstance(strip, dict) and isinstance(strip.get("_strip_mm"), (list, tuple, np.ndarray)) else None)
    )
    out = measure_waveform(leads_mm, lead_peaks[best_lead], fs, qrs_ms, lead_peaks=lead_peaks, rhythm_sig=_rhythm_sig)
    # AV conduction: P waves, PR interval, P:QRS ratio and AV dissociation, measured across every lead
    # that was digitised. Second- and third-degree block are decided by the P-to-QRS relationship, which
    # the printed PR cannot separate. Guarded, so a detector failure never costs the other measurements.
    try:
        from av_block_detector import analyze_av_multilead, grade_av_block

        names = [str(k) for k in leads_mm.keys()]
        n_common = min(int(np.asarray(leads_mm[k]).size) for k in names)
        if len(names) >= 2 and n_common >= int(0.5 * fs):
            sig_mv = np.stack([np.asarray(leads_mm[k], dtype=np.float64)[:n_common] / max(1.0, float(gain_mm_mv or 10.0)) for k in names], axis=1)
            av = grade_av_block(analyze_av_multilead(sig_mv, fs, names))
            out["av_block"] = {
                "measurable": bool(av.get("measurable")),
                "p_present": av.get("p_present"),
                "p_rate_bpm": av.get("p_rate_bpm"),
                "qrs_rate_bpm": av.get("qrs_rate_bpm"),
                "p_qrs_ratio": av.get("p_qrs_ratio"),
                "pr_median_ms": av.get("pr_median_ms"),
                "pr_sd_ms": av.get("pr_sd_ms"),
                "pp_s": av.get("pp_s"),
                "train_f1": av.get("train_f1"),
                "phase_spread": av.get("phase_spread"),
                "av_dissociation": av.get("av_dissociation"),
                "grade": av.get("grade"),
                "confidence": av.get("confidence"),
                "note": av.get("note"),
                "rate_lead": av.get("rate_lead"),
                "pr_lead": av.get("pr_lead"),
                "n_leads_usable": av.get("n_leads_usable"),
            }
    except Exception as _ave:  # pragma: no cover - deployment guard
        logging.getLogger(__name__).warning(f"AV block measurement skipped: {_ave}")
    # The full-width rhythm strip, when the caller could build one, is the rhythm source: it covers the whole
    # print instead of one column. The single-window values stay next to it so the difference is visible.
    if strip:
        out["rhythm_strip"] = {k: v for k, v in strip.items() if v is None or isinstance(v, (int, float, str, bool)) or (isinstance(v, list) and len(v) <= 64 and all(x is None or isinstance(x, (int, float, str, bool)) for x in v))}
        out["single_window"] = {k: out.get(k) for k in
                                ("n_beats", "rr_cv", "max_rr_ratio", "rr_series", "ectopy_pattern", "premature_beats_wide", "premature_fraction")}
        for k in ("n_beats", "rr_cv", "max_rr_ratio", "rr_series", "ectopy_pattern", "premature_fraction"):
            if strip.get(k) is not None:
                out[k] = strip[k]
        if strip.get("premature_qrs_wide_or_discordant") is not None:
            out["premature_beats_wide"] = bool(strip["premature_qrs_wide_or_discordant"])
    if with_matrix:
        # For the P-wave model. Popped by the caller so the raw array never reaches the JSON response.
        mat = leads_matrix_250hz(leads_mm, fs, lead_ii=lead_ii_250hz, gain_mm_mv=gain_mm_mv)
        if mat is not None:
            out["leads_250hz"] = mat
    # Can the rules trust the two beat-relationship findings from this strip? Same shape as st_quality.
    out["arrhythmia_quality"] = arrhythmia_quality(
        leads_mm, lead_peaks, fs, out.get("av_block"), out.get("ectopy_pattern"), out.get("n_beats"),
        strip=strip,
    )
    out["rhythm_lead"] = best_lead
    out["px_per_mm"] = round(float(px_per_mm), 3)
    out["speed_mm_s"] = round(float(speed_mm_s), 2)
    return out




def _segment_coherence_stats(arr: np.ndarray, fs: float) -> Optional[Dict[str, float]]:
    if arr.size < 40:
        return None
    centered = arr - float(np.median(arr))
    rms = float(np.sqrt(np.mean(centered * centered)))
    p98 = float(np.percentile(np.abs(centered), 98))
    if rms <= 1e-4 or p98 <= 1e-4:
        return {"rms": rms, "p98": p98, "crest": 0.0, "quiet": 1.0, "zc": 0.0}
    crest = p98 / rms
    quiet = float(np.mean(np.abs(centered) < 0.25 * p98))
    signs = np.sign(centered)
    signs[signs == 0] = 1
    zc = float(np.sum(signs[1:] != signs[:-1]))
    dur_s = max(0.5, float(arr.size) / max(float(fs), 1.0))
    zc_hz = (zc / 2.0) / dur_s
    return {"rms": rms, "p98": p98, "crest": crest, "quiet": quiet, "zc": zc_hz}


def _is_coarse_vf_seg(s: Dict[str, float], strict: bool = False) -> bool:
    # Amplitude-modulated Coarse VF / Torsades (waxing/waning spindle) can have quiet_frac up to 0.52
    # while keeping very low crest (<= 2.35) and high oscillation frequency (zc >= 3.8 Hz), which is
    # physically impossible for discrete-QRS rhythms (NSR/AFlutter/AFib).
    if strict:
        steady = (
            s["crest"] <= 2.38
            and s["quiet"] <= 0.42
            and s["zc"] >= 3.0
            and s["rms"] >= 1.0
            and s["p98"] >= 2.4
        )
        modulated = (
            s["crest"] <= 2.35
            and s["quiet"] <= 0.52
            and s["zc"] >= 3.8
            and s["rms"] >= 1.0
            and s["p98"] >= 2.4
        )
        return steady or modulated
    steady = (
        s["crest"] <= 2.45
        and s["quiet"] <= 0.42
        and s["zc"] >= 2.8
        and s["rms"] >= 0.9
        and s["p98"] >= 2.2
    )
    modulated = (
        s["crest"] <= 2.38
        and s["quiet"] <= 0.52
        and s["zc"] >= 3.6
        and s["rms"] >= 0.9
        and s["p98"] >= 2.2
    )
    return steady or modulated


def _is_fine_vf_seg(s: Dict[str, float]) -> bool:
    """Fine VF: low-amplitude chaotic undulations (0.35 < p98 < 2.2 mm) without discrete QRS spikes."""
    return (
        0.15 <= s["rms"] < 0.9
        and 0.35 < s["p98"] < 2.2
        and s["crest"] <= 2.40
        and s["quiet"] <= 0.42
        and s["zc"] >= 3.0
    )


def _is_flatline_seg(s: Dict[str, float]) -> bool:
    return s["p98"] <= 0.35 and s["rms"] <= 0.12


def assess_rhythm_coherence(
    leads: Dict[str, Sequence[float]],
    fs: float,
    rhythm_sig: Optional[Sequence[float]] = None,
) -> Dict[str, object]:
    """Deterministic signal-coherence gate distinguishing discrete QRS rhythms (NSR/AFib/AFlutter)
    from continuous undulating arrest rhythms (Coarse/Fine VF, Polymorphic VT/Torsades) or flatline
    (Asystole / Ventricular Standstill), both full-page and paroxysmal/onset across sequential time columns.
    """
    crests: List[float] = []
    quiet_fracs: List[float] = []
    zc_rates: List[float] = []
    rms_vals: List[float] = []
    p98_vals: List[float] = []
    per_lead_stats: Dict[str, Dict[str, float]] = {}

    for name, sig in (leads or {}).items():
        if not name or sig is None or len(sig) < 60:
            continue
        arr = np.asarray(sig, dtype=np.float64)
        arr = arr[np.isfinite(arr)]
        if arr.size < 60:
            continue
        st = _segment_coherence_stats(arr, fs)
        if st is None:
            continue
        per_lead_stats[str(name)] = st
        rms_vals.append(st["rms"])
        p98_vals.append(st["p98"])
        if st["rms"] > 1e-4 and st["p98"] > 1e-4:
            crests.append(st["crest"])
            quiet_fracs.append(st["quiet"])
            zc_rates.append(st["zc"])

    if not rms_vals:
        return {
            "leads_checked": 0,
            "crest_factor": None,
            "quiet_baseline_frac": None,
            "zero_cross_hz": None,
            "rms_mm": None,
            "vf_suspect": False,
            "fine_vf_suspect": False,
            "vf_onset_suspect": False,
            "vf_onset_column": None,
            "vf_strip_window": None,
            "asystole_suspect": False,
            "asystole_onset_suspect": False,
            "asystole_onset_column": None,
        }

    med_rms = float(np.median(rms_vals))
    med_p98 = float(np.median(p98_vals))
    med_crest = float(np.median(crests)) if crests else None
    med_quiet = float(np.median(quiet_fracs)) if quiet_fracs else None
    med_zc = float(np.median(zc_rates)) if zc_rates else None

    asystole_suspect = bool(len(rms_vals) >= 3 and med_p98 <= 0.35 and med_rms <= 0.12)
    vf_suspect = bool(
        len(crests) >= 2
        and med_crest is not None and med_crest <= 2.45
        and med_quiet is not None and med_quiet <= 0.42
        and med_zc is not None and med_zc >= 2.8
        and med_rms >= 0.9
        and med_p98 >= 2.2
    )
    fine_vf_global = bool(
        len(crests) >= 3
        and med_crest is not None and med_crest <= 2.40
        and med_quiet is not None and med_quiet <= 0.42
        and med_zc is not None and med_zc >= 3.0
        and 0.15 <= med_rms < 0.9
        and 0.35 < med_p98 < 2.2
    )

    # Segmental check A: simultaneous 3-lead time columns on standard 4x3 12-lead ECGs.
    # Catches onset/paroxysmal VF, Fine VF, Torsades bursts, and Ventricular Standstill / Asystole pauses.
    vf_onset_column: Optional[str] = None
    fine_vf_col: Optional[str] = None
    asystole_onset_column: Optional[str] = None
    _time_columns = (
        ("col4_V4_V6", ("V4", "V5", "V6")),
        ("col3_V1_V3", ("V1", "V2", "V3")),
        ("col2_aVR_aVF", ("aVR", "aVL", "aVF")),
        ("col1_I_III", ("I", "II", "III")),
    )
    for col_label, col_leads in _time_columns:
        col_all = [per_lead_stats[ld] for ld in col_leads if ld in per_lead_stats]
        if len(col_all) >= 3 and all(_is_flatline_seg(s) for s in col_all):
            if asystole_onset_column is None:
                asystole_onset_column = col_label
        col_stats = [s for s in col_all if s["rms"] > 1e-4]
        if len(col_stats) < 2:
            continue
        coarse_hits = sum(1 for s in col_stats if _is_coarse_vf_seg(s, strict=True))
        fine_hits = sum(1 for s in col_stats if _is_fine_vf_seg(s))
        col_med_crest = float(np.median([s["crest"] for s in col_stats]))
        col_med_quiet = float(np.median([s["quiet"] for s in col_stats]))
        col_med_zc = float(np.median([s["zc"] for s in col_stats]))
        _col_vf_ok = (
            (col_med_crest <= 2.42 and col_med_quiet <= 0.43 and col_med_zc >= 2.9)
            or (col_med_crest <= 2.35 and col_med_quiet <= 0.52 and col_med_zc >= 3.8)
        )
        if vf_onset_column is None and coarse_hits >= 2 and _col_vf_ok:
            vf_onset_column = col_label
        if fine_vf_col is None and fine_hits >= 2 and col_med_crest <= 2.40 and col_med_quiet <= 0.42 and col_med_zc >= 3.0:
            fine_vf_col = col_label

    # Segmental check B: 40% rolling windows (right / mid / left) along the full-width rhythm strip.
    vf_strip_window: Optional[str] = None
    fine_vf_strip = False
    asystole_strip_window: Optional[str] = None
    if rhythm_sig is not None and len(rhythm_sig) >= 120:
        r_arr = np.asarray(rhythm_sig, dtype=np.float64)
        r_arr = r_arr[np.isfinite(r_arr)]
        n_r = r_arr.size
        if n_r >= 120:
            for win_label, s0, s1 in (
                ("right", int(n_r * 0.60), n_r),
                ("right_tail", int(n_r * 0.72), n_r),
                ("mid", int(n_r * 0.30), int(n_r * 0.70)),
                ("left", 0, int(n_r * 0.40)),
                ("left_head", 0, int(n_r * 0.28)),
            ):
                ws = _segment_coherence_stats(r_arr[s0:s1], fs)
                if ws is None:
                    continue
                if vf_strip_window is None and _is_coarse_vf_seg(ws, strict=True):
                    vf_strip_window = win_label
                if _is_fine_vf_seg(ws):
                    fine_vf_strip = True
                if asystole_strip_window is None and _is_flatline_seg(ws):
                    asystole_strip_window = win_label

    # Segmental check C: simultaneous multi-lead half/tail windows (catches 12x1 & 6x2 simultaneous-row ECGs
    # where every lead spans the full width and VF/TdP starts mid-page, e.g., right 50% or right 35%).
    if vf_onset_column is None and len(leads or {}) >= 4:
        for _wname, _f0, _f1 in (
            ("multi_lead_right", 0.50, 1.00),
            ("multi_lead_right_tail", 0.65, 1.00),
            ("multi_lead_left", 0.00, 0.50),
        ):
            _hits = []
            for _nm, _sg in (leads or {}).items():
                if not _nm or _sg is None or len(_sg) < 120:
                    continue
                _a = np.asarray(_sg, dtype=np.float64)
                _a = _a[np.isfinite(_a)]
                if _a.size < 120:
                    continue
                _ws = _segment_coherence_stats(_a[int(_a.size * _f0):int(_a.size * _f1)], fs)
                if _ws is not None and _is_coarse_vf_seg(_ws, strict=True):
                    _hits.append(_ws)
            if len(_hits) >= 3:
                _mc = float(np.median([h["crest"] for h in _hits]))
                _mz = float(np.median([h["zc"] for h in _hits]))
                if _mc <= 2.38 and _mz >= 3.2:
                    vf_onset_column = _wname
                    break

    vf_onset_suspect = bool(vf_onset_column is not None or vf_strip_window is not None)
    fine_vf_suspect = bool(fine_vf_global or fine_vf_col is not None or fine_vf_strip)
    asystole_onset_suspect = bool(asystole_onset_column is not None or asystole_strip_window is not None)
    return {
        "leads_checked": len(rms_vals),
        "crest_factor": round(med_crest, 2) if med_crest is not None else None,
        "quiet_baseline_frac": round(med_quiet, 3) if med_quiet is not None else None,
        "zero_cross_hz": round(med_zc, 2) if med_zc is not None else None,
        "rms_mm": round(med_rms, 2),
        "vf_suspect": vf_suspect,
        "fine_vf_suspect": fine_vf_suspect,
        "vf_onset_suspect": vf_onset_suspect,
        "vf_onset_column": vf_onset_column,
        "vf_strip_window": vf_strip_window,
        "asystole_suspect": asystole_suspect,
        "asystole_onset_suspect": asystole_onset_suspect,
        "asystole_onset_column": asystole_onset_column or asystole_strip_window,
    }


def measure_waveform(
    leads: Dict[str, Sequence[float]],
    primary_peaks: Sequence[int],
    fs: float,
    qrs_ms: Optional[float] = None,
    qrs_widths_by_beat: Optional[Sequence[Optional[float]]] = None,
    lead_peaks: Optional[Dict[str, Sequence[int]]] = None,
    rhythm_sig: Optional[Sequence[float]] = None,
) -> Dict[str, object]:
    """Full measurement pass over a digitised 12-lead ECG.

    `leads` maps lead name to its samples in millimetres. `primary_peaks` comes from the rhythm strip
    (lead II or the longest trace): a 2.5 second column of a 12-lead grid is too short to
    characterise a rhythm.
    """
    st_j60: Dict[str, float] = {}
    st_sd: Dict[str, float] = {}
    r_mm: Dict[str, float] = {}
    s_mm: Dict[str, float] = {}
    measured: List[str] = []
    for name, sig in (leads or {}).items():
        if not name or sig is None or len(sig) < 8:
            continue
        # A 12-lead grid draws each column on its own time origin, so a column cannot borrow the
        # rhythm strip's peak positions; use the column's own peaks when they were detected.
        own = (lead_peaks or {}).get(str(name))
        pk = list(own) if own is not None and len(own) >= 2 else list(primary_peaks)
        st = st_at_j60(sig, pk, fs, qrs_ms)
        sd = st_spread_mm(sig, pk, fs, qrs_ms)
        amp = beat_amplitudes(sig, pk, fs, qrs_ms)
        if st is not None:
            st_j60[str(name)] = st
        if sd is not None:
            st_sd[str(name)] = sd
        if amp is not None:
            r_mm[str(name)] = amp["r_mm"]
            s_mm[str(name)] = amp["s_mm"]
        if st is not None or amp is not None:
            measured.append(str(name))
    v1r = r_mm.get("V1")
    v1s = s_mm.get("V1")
    v3s = s_mm.get("V3")
    v5r = r_mm.get("V5")
    v6r = r_mm.get("V6")
    avlr = r_mm.get("aVL")
    v1_ratio = round(v1r / v1s, 2) if isinstance(v1r, (int, float)) and isinstance(v1s, (int, float)) and v1s > 0.2 else None
    max_v5_v6_r = max([v for v in (v5r, v6r) if isinstance(v, (int, float))], default=None)
    sokolow_lyon_mm = round(float(v1s) + float(max_v5_v6_r), 1) if isinstance(v1s, (int, float)) and max_v5_v6_r is not None else None
    cornell_mm = round(float(avlr) + float(v3s), 1) if isinstance(avlr, (int, float)) and isinstance(v3s, (int, float)) else None
    chest_voltage_mm = {
        ld: {"r_mm": r_mm.get(ld), "s_mm": s_mm.get(ld)}
        for ld in ("V1", "V2", "V3", "V4", "V5", "V6")
        if ld in r_mm or ld in s_mm
    }

    rr = rr_metrics(primary_peaks, fs)
    rr_series_rounded = [round(float(v), 3) for v in (rr.get("rr_series") or [])]
    wide_flags = None
    if qrs_widths_by_beat:
        wide_flags = [None if w is None else bool(float(w) > 120.0) for w in qrs_widths_by_beat]
    ect = ectopy_from_rr(rr["rr_series"], wide_flags)
    return {
        "st_j60_mm": st_j60,
        "st_sd_mm": st_sd,
        "r_mm": r_mm,
        "s_mm": s_mm,
        "chest_voltage_mm": chest_voltage_mm,
        "sokolow_lyon_mm": sokolow_lyon_mm,
        "cornell_mm": cornell_mm,
        "v1_r_to_s_ratio": v1_ratio,
        "rr_series": rr_series_rounded,
        "rr_cv": rr["rr_cv"],
        "max_rr_ratio": rr["max_rr_ratio"],
        "n_beats": rr["n_beats"],
        "ectopy_pattern": ect["pattern"],
        "premature_beats_wide": ect["premature_beats_wide"],
        "premature_fraction": ect["premature_fraction"],
        "leads_measured": measured,
        "rhythm_coherence": assess_rhythm_coherence(leads, fs, rhythm_sig=rhythm_sig),
    }
