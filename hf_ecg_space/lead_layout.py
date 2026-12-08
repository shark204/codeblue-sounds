"""
Lead-box layout inference for a photographed 12-lead.

The extractor could only measure a lead whose printed label OCR had found, so on a clean print where OCR
resolved only aVR and aVL, leads I/II/III were written as null and no chest lead was measured at all (which
is why Sokolow-Lyon could never be computed). A printed 12-lead has a fixed slot layout, so the position of
every lead can be derived from the anchors that were found plus the row pitch, and a column with no OCR
anchor at all can still be placed.

This module does only the geometry: given OCR label boxes, return a box for each of the twelve leads and say
which ones were inferred rather than seen. It never invents a measurement: if the layout cannot be
established (fewer than two rows of evidence, or an unrecognised arrangement) it returns an empty result and
the caller abstains.

Numpy-free on purpose, so it can be unit-tested anywhere.
"""
from __future__ import annotations

from typing import Dict, List, Optional, Sequence, Tuple

Box = Tuple[int, int, int, int]

# The two arrangements a printed 12-lead uses. 3x4 is four columns of three rows; 6x2 is two columns of six.
LAYOUT_3X4: List[List[str]] = [
    ["I", "II", "III"],
    ["aVR", "aVL", "aVF"],
    ["V1", "V2", "V3"],
    ["V4", "V5", "V6"],
]
LAYOUT_6X2: List[List[str]] = [
    ["I", "II", "III", "aVR", "aVL", "aVF"],
    ["V1", "V2", "V3", "V4", "V5", "V6"],
]
ALL_LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]

# A label box centre closer than this fraction of the image width is the same column.
COL_TOL_FRAC = 0.10


def _centre(box: Box) -> Tuple[float, float]:
    x1, y1, x2, y2 = box
    return ((x1 + x2) / 2.0, (y1 + y2) / 2.0)


def _fit_linear(pairs: List[Tuple[float, float]]) -> Optional[Tuple[float, float]]:
    """Least-squares slope and intercept through (index, coordinate) pairs, or None with one point."""
    if len(pairs) < 2:
        return None
    xs = [p[0] for p in pairs]
    ys = [p[1] for p in pairs]
    mx = sum(xs) / len(xs)
    my = sum(ys) / len(ys)
    den = sum((x - mx) ** 2 for x in xs)
    if den <= 1e-9:
        return None
    slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / den
    return slope, my - slope * mx


def infer_lead_boxes(
    anchors: Dict[str, Sequence[float]], width: int, height: int
) -> Dict[str, object]:
    """Place all twelve lead boxes from whatever labels OCR found.

    The labels that were found are matched to their slot in the layout by NAME, not by their order on the
    page, and the column and row coordinates are then fitted against the slot indices. That is what lets a
    column with no OCR anchor at all be placed: on record 08210 OCR found column 1 (aVR/aVL/aVF) and column 2
    (V1/V2/V3) but nothing in column 0, so I/II/III have to come from the fitted column pitch.

    Returns {"layout", "boxes", "seen", "inferred", "col_pitch", "row_pitch"}, or {} when the layout cannot
    be established (fewer than two columns or two rows of evidence, or an arrangement we do not recognise).
    Nothing is placed from a guess about the page: only from a fitted pitch.
    """
    if not anchors or width <= 0 or height <= 0:
        return {}
    upper = {n.upper(): n for n in ALL_LEADS}
    boxes: Dict[str, Box] = {}
    for name, b in anchors.items():
        key = str(name).upper()
        if key in upper and len(b) >= 4:
            boxes[upper[key]] = (int(b[0]), int(b[1]), int(b[2]), int(b[3]))
    if not boxes:
        return {}

    # Which layout are we looking at? Each candidate is FITTED and then judged on its residual: the right
    # layout puts every label it was given within a fraction of a row and column of its predicted slot. The
    # wrong one (a 3x4 page read as 6x2) mixes rows and leaves residuals the size of the page.
    best = None
    for lname, layout in (("3x4", LAYOUT_3X4), ("6x2", LAYOUT_6X2)):
        slots = {}
        for ci, group in enumerate(layout):
            for ri, nm in enumerate(group):
                slots[nm] = (ci, ri)
        if not all(nm in slots for nm in boxes):
            continue
        col_fit = _fit_linear(sorted((slots[nm][0], _centre(b)[0]) for nm, b in boxes.items()))
        row_fit = _fit_linear(sorted((slots[nm][1], _centre(b)[1]) for nm, b in boxes.items()))
        if col_fit is None or row_fit is None:
            continue
        (cs, ci0), (rs, ri0) = col_fit, row_fit
        if cs < 8 or rs < 8:
            continue
        if not (0.03 * height <= rs <= 0.45 * height):
            continue
        if not (0.03 * width <= cs <= 0.45 * width):
            continue
        res = 0.0
        for nm, b in boxes.items():
            cx, cy = _centre(b)
            pc = ci0 + cs * slots[nm][0]
            pr = ri0 + rs * slots[nm][1]
            res = max(res, abs(cx - pc) / cs, abs(cy - pr) / rs)
        if res > 0.30:
            continue
        if best is None or res < best[0]:
            best = (res, lname, layout, slots, cs, ci0, rs, ri0)
    if best is None:
        return {}
    _, layout_name, layout, slots, col_slope, col_intercept, row_slope, row_intercept = best

    half_w = max(8.0, sum(b[2] - b[0] for b in boxes.values()) / len(boxes) / 2.0)
    half_h = max(8.0, abs(row_slope) * 0.42)

    seen: List[str] = []
    inferred: List[str] = []
    out: Dict[str, Box] = {}
    for nm in ALL_LEADS:
        if nm not in slots:
            continue
        if nm in boxes:
            out[nm] = boxes[nm]
            seen.append(nm)
            continue
        ci, ri = slots[nm]
        cx = col_intercept + col_slope * ci
        cy = row_intercept + row_slope * ri
        if not (0 <= cx < width and 0 <= cy < height):
            continue
        out[nm] = (int(cx - half_w), int(cy - half_h), int(cx + half_w), int(cy + half_h))
        inferred.append(nm)
    if not out:
        return {}
    return {
        "layout": layout_name,
        "boxes": out,
        "seen": sorted(seen),
        "inferred": sorted(inferred),
        "col_pitch": round(float(col_slope), 1),
        "row_pitch": round(float(row_slope), 1),
    }
