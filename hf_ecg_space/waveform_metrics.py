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
    stop = int(peak - round(0.02 * fs))
    if stop - start < 4 or stop > len(sig):
        return None
    win = max(3, int(round(0.06 * fs)))
    best: Optional[tuple] = None
    s = start
    while s + win <= stop:
        seg = sig[s : s + win]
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
    sig = np.asarray(sig_mm, dtype=np.float64)
    if sig.size < 8 or len(peaks) < 2 or not np.isfinite(fs) or fs <= 0:
        return None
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
    if len(vals) < 2:
        return None
    return round(_median(vals), 1)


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
    row_counts = np.sum(patch_ink > thr, axis=1)
    c_lo, c_hi = max(0, h // 5), min(h, (4 * h) // 5)
    if c_hi <= c_lo:
        return None
    y_base = float(c_lo + int(np.argmax(row_counts[c_lo:c_hi])))
    sig = np.zeros(w, dtype=np.float32)
    valid = np.zeros(w, dtype=bool)
    max_dev = max(24, int(h * max_dev_frac))
    for cx in range(w):
        col = patch_ink[:, cx]
        idx = np.where(col > thr)[0]
        idx = idx[np.abs(idx - y_base) <= max_dev]
        if len(idx) == 0 or len(idx) > max(20, int(h * 0.32)):
            continue
        wt = col[idx]
        sig[cx] = y_base - float(np.sum(idx * wt) / np.sum(wt))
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


def measure_leads_from_ink(
    lead_patches: Dict[str, np.ndarray],
    px_per_mm: float,
    speed_mm_s: float,
    qrs_ms: Optional[float] = None,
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
    out = measure_waveform(leads_mm, lead_peaks[best_lead], fs, qrs_ms, lead_peaks=lead_peaks)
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
        amp = beat_amplitudes(sig, pk, fs, qrs_ms)
        if st is not None:
            st_j60[str(name)] = st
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
