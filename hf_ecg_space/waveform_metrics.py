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
AV_P_RATE_MAX_BPM = 200.0    # above 200/min the "P waves" are flutter waves, T waves or artifact
AV_TRAIN_F1_MIN = 0.80       # how much of the atrial train the fitted rate actually explains
AV_PHASE_SPREAD_MAX = 0.15   # cycle-to-cycle phase jitter of that train, in fractions of a cycle
AV_MIN_LEADS_USABLE = 2      # one lead cannot separate a blocked P wave from a missed one
ARRHYTHMIA_MIN_BEATS = 8     # a dropped beat or a premature pair needs more than one cycle to repeat in
PAUSE_MIN_LEADS = 3          # a pause has to show up in more than the lead it was found in
ECTOPY_MIN_LEADS = 3         # same for the premature-beat pattern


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
    if strip.get("pause_rows") is not None:
        inband = int(strip["pause_rows"])
        q["pause_rows"] = inband
    pause_reason = None
    if (q["n_beats"] or 0) < ARRHYTHMIA_MIN_BEATS:
        pause_reason = "too_few_beats"
    elif inband < PAUSE_MIN_LEADS:
        pause_reason = "pause_in_one_lead_only"
    q["rr_pause_reliable"] = pause_reason is None
    q["rr_pause_abstain_reason"] = pause_reason

    # ---- Ectopy ----------------------------------------------------------
    ect_reason = None
    if not ectopy_pattern:
        ect_reason = "no_pattern_measured"
    else:
        pats = [ectopy_from_rr([float(v) for v in rr])["pattern"] for rr in rr_by_lead.values() if rr.size >= 5]
        agree = sum(1 for p in pats if p == ectopy_pattern)
        q["ectopy_leads_agree"] = agree
        split_ok = None
        if strip.get("ectopy_rows_agree") is not None:
            agree = int(strip["ectopy_rows_agree"])
            q["ectopy_rows_agree"] = agree
            split_ok = strip.get("ectopy_split_agrees")
            q["ectopy_split_agrees"] = split_ok
        elif rr_by_lead:
            best = max(rr_by_lead.values(), key=lambda v: v.size)
            mid = best.size // 2
            first = ectopy_from_rr([float(x) for x in best[:mid]])["pattern"] if mid >= 3 else None
            second = ectopy_from_rr([float(x) for x in best[mid:]])["pattern"] if best.size - mid >= 3 else None
            split_ok = first == ectopy_pattern and second == ectopy_pattern
            q["ectopy_split_agrees"] = bool(split_ok)
        if (q["n_beats"] or 0) < ARRHYTHMIA_MIN_BEATS:
            ect_reason = "too_few_beats"
        elif agree < ECTOPY_MIN_LEADS:
            ect_reason = "pattern_in_one_lead_only"
        elif not split_ok:
            ect_reason = "pattern_not_reproducible_on_a_different_beat_set"
    q["ectopy_reliable"] = ect_reason is None
    q["ectopy_abstain_reason"] = ect_reason
    return q


def measure_rhythm_strip(rows, px_per_mm, speed_mm_s):
    """Stitch the print's rows into full-width rhythm strips.

    A 12-lead print draws its leads as rows of columns: one lead covers only one column of time, so a single
    lead box carries two seconds of rhythm. A row, walked left to right, covers the whole print, and every R
    peak in it is a real beat of the same heart, whatever lead the column happens to show. Peaks are detected
    inside each column (so a column's own baseline cannot fool the detector at the seam) and then placed on
    the strip's time axis, which is what turns 4-6 beats into the whole ten seconds.
    """
    if not rows or not px_per_mm or float(px_per_mm) <= 0 or not speed_mm_s or float(speed_mm_s) <= 0:
        return {}
    fs = float(px_per_mm) * float(speed_mm_s)
    per_row = []
    for row in rows:
        # The time axis is the print's own x axis, not the sum of the box widths: the columns are separated by
        # gaps, and adding widths instead of x positions would compress the strip and shorten every RR.
        row_x0 = min(float(it[2]) for it in row) if row else 0.0
        peaks = []
        segments = []
        sigs = []
        rr_within: List[float] = []
        for item in row:
            lead, patch = item[0], item[1]
            x_left = float(item[2]) if len(item) > 2 else row_x0
            width = int(np.asarray(patch).shape[1]) if patch is not None and np.asarray(patch).ndim == 2 else 0
            sig = trace_from_ink_patch(patch) if width else None
            if sig is not None:
                pk = detect_r_peaks(sig, fs)
                t0 = (x_left - row_x0) / fs
                peaks.extend([t0 + float(p) / fs for p in pk])
                segments.append([str(lead), int(pk.size), round(t0, 2)])
                # Intervals are measured INSIDE a column only. The print leaves a gap of blank paper between
                # its columns, so the time between the last beat of one column and the first of the next is
                # not an RR interval: counting it manufactures a pause and inflates the RR variability.
                if pk.size >= 2:
                    rr_col = np.diff(np.asarray(pk, dtype=np.float64)) / fs
                    rr_col = rr_col[(rr_col > 0.25) & (rr_col < 2.5)]
                    rr_within.extend([float(v) for v in rr_col])
                sigs.append(np.asarray(sig, dtype=np.float64) / float(px_per_mm))
        offset = max((seg[2] for seg in segments), default=0.0)
        peaks.sort()
        rr = np.asarray(rr_within, dtype=np.float64) if rr_within else np.asarray([])
        per_row.append({
            "leads": [str(it[0]) for it in row],
            "n_beats": len(peaks),
            "rr": [float(v) for v in rr],
            "intervals_within_columns": int(rr.size),
            "segments": segments,
            "duration_s": round(offset + float(np.asarray(row[-1][1]).shape[1]) / fs, 2) if row else 0.0,
            "signal": np.concatenate(sigs) if sigs else None,
        })
    if not per_row:
        return {}
    # Each column covers the same span of time, so the same heart must show about the same number of beats in
    # each. A column that finds twice as many as its neighbours is reading T waves as R peaks on that lead, and
    # the RR series built from it is noise.
    for r in per_row:
        counts = [int(seg[1]) for seg in r["segments"]]
        med_c = float(np.median(counts)) if counts else 0.0
        r["column_beats"] = counts
        r["columns_consistent"] = bool(counts) and med_c >= 1 and max(counts) <= 1.6 * med_c and min(counts) >= 0.5 * med_c
    consistent = [r for r in per_row if r.get("columns_consistent")]
    # Prefer a row whose columns agree with each other; among those, the one with the most intervals.
    best = max(consistent or per_row, key=lambda r: len(r["rr"]))
    rr = np.asarray(best["rr"], dtype=np.float64)
    out = {
        "rows": len(per_row),
        "lead_rows": [r["leads"] for r in per_row],
        "beats_per_row": [r["n_beats"] for r in per_row],
        "beats_per_column": [r["segments"] for r in per_row],
        "duration_s": best.get("duration_s"),
        "n_beats": int(best["n_beats"]),
        "rows_consistent": len(consistent),
        "column_beats": best.get("column_beats"),
        "strip_reliable": bool(len(consistent) >= 2 and int(best["n_beats"]) >= ARRHYTHMIA_MIN_BEATS),
    }
    if rr.size < 3:
        out["note"] = "too few intervals across the strip"
        return out
    med = float(np.median(rr))
    out["rr_series"] = [round(float(v), 3) for v in rr]
    out["rr_cv"] = round(float(rr.std() / rr.mean()), 3) if rr.mean() > 0 else None
    out["max_rr_ratio"] = round(float(rr.max() / med), 3) if med > 0 else None
    # A pause has to show up in the rows that did not produce it: all three rows cover the same ten seconds.
    out["pause_rows"] = sum(
        1 for r in per_row
        if r["rr"] and float(np.median(r["rr"])) > 0
        and 1.75 <= max(r["rr"]) / float(np.median(r["rr"])) <= 2.25
    )
    ect = ectopy_from_rr([float(v) for v in rr])
    out["ectopy_pattern"] = ect["pattern"]
    out["premature_fraction"] = ect["premature_fraction"]
    out["ectopy_rows_agree"] = sum(
        1 for r in per_row
        if r["rr"] and ectopy_from_rr([float(v) for v in r["rr"]])["pattern"] == ect["pattern"]
    )
    mid = rr.size // 2
    first = ectopy_from_rr([float(v) for v in rr[:mid]])["pattern"] if mid >= 3 else None
    second = ectopy_from_rr([float(v) for v in rr[mid:]])["pattern"] if rr.size - mid >= 3 else None
    out["ectopy_split_agrees"] = bool(ect["pattern"] and first == ect["pattern"] and second == ect["pattern"])
    for r in per_row:
        r.pop("signal", None)
        r.pop("rr", None)
    return out


def measure_leads_from_ink(
    lead_patches: Dict[str, np.ndarray],
    px_per_mm: float,
    speed_mm_s: float,
    qrs_ms: Optional[float] = None,
    strip: Optional[Dict[str, object]] = None,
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
    out = measure_waveform(leads_mm, lead_peaks[best_lead], fs, qrs_ms, lead_peaks=lead_peaks)
    # AV conduction: P waves, PR interval, P:QRS ratio and AV dissociation, measured across every lead
    # that was digitised. Second- and third-degree block are decided by the P-to-QRS relationship, which
    # the printed PR cannot separate. Guarded, so a detector failure never costs the other measurements.
    try:
        from av_block_detector import analyze_av_multilead, grade_av_block

        names = [str(k) for k in leads_mm.keys()]
        n_common = min(int(np.asarray(leads_mm[k]).size) for k in names)
        if len(names) >= 2 and n_common >= int(0.5 * fs):
            sig_mv = np.stack([np.asarray(leads_mm[k], dtype=np.float64)[:n_common] * 0.1 for k in names], axis=1)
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
        out["rhythm_strip"] = strip
        out["single_window"] = {k: out.get(k) for k in
                                ("n_beats", "rr_cv", "max_rr_ratio", "ectopy_pattern", "premature_fraction")}
        for k in ("n_beats", "rr_cv", "max_rr_ratio", "ectopy_pattern", "premature_fraction"):
            if strip.get(k) is not None:
                out[k] = strip[k]
    # Can the rules trust the two beat-relationship findings from this strip? Same shape as st_quality.
    out["arrhythmia_quality"] = arrhythmia_quality(
        leads_mm, lead_peaks, fs, out.get("av_block"), out.get("ectopy_pattern"), out.get("n_beats"),
        strip=strip,
    )
    out["rhythm_lead"] = best_lead
    out["px_per_mm"] = round(float(px_per_mm), 3)
    out["speed_mm_s"] = round(float(speed_mm_s), 2)
    return out


def measure_waveform(
    leads: Dict[str, Sequence[float]],
    primary_peaks: Sequence[int],
    fs: float,
    qrs_ms: Optional[float] = None,
    qrs_widths_by_beat: Optional[Sequence[Optional[float]]] = None,
    lead_peaks: Optional[Dict[str, Sequence[int]]] = None,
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
    v1_ratio = round(v1r / v1s, 2) if isinstance(v1r, (int, float)) and isinstance(v1s, (int, float)) and v1s > 0.2 else None

    rr = rr_metrics(primary_peaks, fs)
    wide_flags = None
    if qrs_widths_by_beat:
        wide_flags = [None if w is None else bool(float(w) > 120.0) for w in qrs_widths_by_beat]
    ect = ectopy_from_rr(rr["rr_series"], wide_flags)
    return {
        "st_j60_mm": st_j60,
        "st_sd_mm": st_sd,
        "r_mm": r_mm,
        "s_mm": s_mm,
        "v1_r_to_s_ratio": v1_ratio,
        "rr_cv": rr["rr_cv"],
        "max_rr_ratio": rr["max_rr_ratio"],
        "n_beats": rr["n_beats"],
        "ectopy_pattern": ect["pattern"],
        "premature_beats_wide": ect["premature_beats_wide"],
        "premature_fraction": ect["premature_fraction"],
        "leads_measured": measured,
    }
