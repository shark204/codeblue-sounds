"""
Minimal WFDB reader for the PTB-XL validation set (format 16, interleaved 16-bit samples).

Only what the AV-block validation needs: header parsing, gains and baselines, and a decimation helper so
a 500 Hz recording can be presented to the detector at the ~250 Hz a photographed 12-lead is measured at.
"""
from __future__ import annotations

import os
import re
from typing import Dict, List, Tuple

import numpy as np


def _parse_gain(field: str) -> Tuple[float, float]:
    """'100.0(0)/mV' -> (100.0, 0.0)."""
    m = re.match(r"([-0-9.]+)(?:\(([-0-9]+)\))?", field)
    if not m:
        return 200.0, 0.0
    gain = float(m.group(1)) if m.group(1) else 200.0
    base = float(m.group(2)) if m.group(2) else 0.0
    return gain, base


def read_record(path_no_ext: str) -> Dict[str, object]:
    """Read a WFDB record, returning signal in millivolts shaped (samples, leads)."""
    hea_path = path_no_ext + ".hea"
    lines = [ln.rstrip("\n") for ln in open(hea_path) if ln.strip()]
    first = lines[0].split()
    nsig = int(first[1])
    fs = float(first[2].split("/")[0])
    nsamp = int(first[3]) if len(first) > 3 else 0

    sig_lines = []
    names: List[str] = []
    fmt = 16
    dat_file = None
    for ln in lines[1:]:
        if ln.startswith("#"):
            body = ln[1:].strip()
            if body.lower().startswith("leads:"):
                names = body.split(":", 1)[1].strip().split(",")
            continue
        if dat_file is None:
            parts = ln.split()
            dat_file = parts[0]
            fmt = int(parts[1].split("x")[0].split(":")[0])
        sig_lines.append(ln)

    if fmt != 16:
        raise ValueError(f"unsupported WFDB format {fmt} in {hea_path}")
    gains, bases = [], []
    line_names: List[str] = []
    for ln in sig_lines[:nsig]:
        parts = ln.split()
        g, b = _parse_gain(parts[2]) if len(parts) > 2 else (200.0, 0.0)
        gains.append(g)
        bases.append(b)
        # PTB-XL carries the lead name as the last field of each signal line ("... 0 II").
        if len(parts) > 8 and re.match(r"^[A-Za-z][A-Za-z0-9]{0,3}$", parts[-1]):
            line_names.append(parts[-1])
    dat_path = os.path.join(os.path.dirname(hea_path), dat_file)
    raw = np.fromfile(dat_path, dtype="<i2")
    if nsamp <= 0:
        nsamp = raw.size // nsig
    raw = raw[: nsamp * nsig].reshape(-1, nsig).astype(np.float64)
    gains_a = np.asarray(gains, dtype=np.float64)
    bases_a = np.asarray(bases, dtype=np.float64)
    sig = (raw - bases_a) / gains_a
    if not names and len(line_names) == nsig:
        names = line_names
    return {"sig_mv": sig, "fs": fs, "leads": names or [f"L{i}" for i in range(nsig)], "path": path_no_ext}


def decimate_to(sig: np.ndarray, fs: float, target_fs: float) -> Tuple[np.ndarray, float]:
    """Box-average decimation; keeps P-wave shape better than dropping samples."""
    if fs <= target_fs:
        return sig, fs
    factor = int(round(fs / target_fs))
    n = (sig.shape[0] // factor) * factor
    if n == 0:
        return sig, fs
    trimmed = sig[:n]
    out = trimmed.reshape(-1, factor, sig.shape[1]).mean(axis=1)
    return out, fs / factor


def lead_index(leads: List[str], name: str = "II") -> int:
    for i, l in enumerate(leads):
        if l.strip().upper() == name.upper():
            return i
    return 1 if len(leads) > 1 else 0
