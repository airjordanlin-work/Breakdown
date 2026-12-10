"""Measure each reference move and print a rule-based dance-type guess.

Writes docs/benchmarks/move_classification.csv. The guess is a heuristic on
posture only (standing, hands near the floor, head below hips). It cannot tell
a six-step from a CC, so names are left for a human to confirm.

    cd backend && python scripts/classify_moves.py
"""
import csv
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app import move_catalog as m  # noqa: E402

REF = ROOT / "reference_moves"
OUT = ROOT.parent / "docs" / "benchmarks" / "move_classification.csv"
HANDS_LOW = 0.8  # wrist within this many hip-widths of the lowest ankle


def guess(inv: float, hands: float, floor: float) -> str:
    if inv >= 0.8:
        return "freeze"
    if hands >= 0.8 and floor >= 0.3 and inv < 0.1:
        return "footwork"
    if hands >= 0.8:
        return "floor-transition"
    if inv > 0 or hands > 0:
        return "toprock-with-drop"
    return "toprock"


rows = []
for npy in sorted(REF.glob("br_*.npy")):
    meta = json.loads((REF / f"{npy.stem}_meta.json").read_text())
    seq = m._load(npy)
    inv, floor, power = m.measure(seq, meta.get("duration_s", 3.0))
    y = seq[..., 1] * m.up_sign(seq)
    wr = y[:, [m.L_WR, m.R_WR]].min(1)
    an = y[:, [m.L_AN, m.R_AN]].min(1)
    hands = float(np.mean(wr < an + HANDS_LOW))
    rows.append([npy.stem, meta.get("original_file", ""), f"{inv:.2f}", f"{hands:.2f}",
                 f"{floor:.2f}", f"{power:.2f}", guess(inv, hands, floor)])

OUT.parent.mkdir(parents=True, exist_ok=True)
with OUT.open("w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["move", "aist_file", "inverted", "hands_low", "floor", "power", "guess"])
    w.writerows(rows)
for r in rows:
    print(*r, sep="\t")
