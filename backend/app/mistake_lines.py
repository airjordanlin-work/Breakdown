"""Direction and amount for a missed joint, and the plain words that say it.

Everything here comes from landmarks the scorer already has. For a missed elbow
or knee we compare where the hand or foot is, relative to the hips, with where the
reference has it, in hip widths (the units the landmarks are already in). The result
is "out", "in", "up" or "down" plus how far. Words for out and in are relative to the
body, so they do not depend on which side the camera calls left or right.

A direction is only spoken when several reps agree on it (see ``agreed_direction``).
Cut-offs are starting values, not measured; tune them with a device test.
"""

from __future__ import annotations

from collections import Counter
from typing import Optional, Sequence

import numpy as np

MIN_OFFSET = 0.25    # hip widths: a smaller gap is not worth a direction
LITTLE_MAX = 0.5     # below this: "a little"
LOT_MIN = 1.0        # at or above this: "a lot"
MIN_REPS_AGREE = 2   # reps that must show the same direction
MIN_SHARE_AGREE = 0.6  # and at least this share of the reps that showed any

_SENSE_WORDS = {
    "out": "farther out to the side",
    "in": "closer in to your body",
    "up": "higher",
    "down": "lower",
}


def limb_word(joint: str) -> str:
    return "leg" if "knee" in joint else "arm"


def direction_of(live: np.ndarray, ref: np.ndarray, triplet: Sequence[int]) -> Optional[dict]:
    """Which way the hand or foot should move, from live to reference, or None if close enough.

    ``live`` and ``ref`` are (33, 3) landmarks, hip origin, hip-width scale. "out" is
    away from the body's midline on the joint's own side.
    """
    first, _, end = triplet
    side = 1.0 if ref[first, 0] >= 0 else -1.0
    dx = (float(ref[end, 0]) - float(live[end, 0])) * side   # + means the reference is farther out
    dy = float(ref[end, 1]) - float(live[end, 1])            # image y grows downward: + means lower
    if max(abs(dx), abs(dy)) < MIN_OFFSET:
        return None
    if abs(dx) >= abs(dy):
        return {"sense": "out" if dx > 0 else "in", "amount": round(abs(dx), 3)}
    return {"sense": "down" if dy > 0 else "up", "amount": round(abs(dy), 3)}


def agreed_direction(directions: Sequence[Optional[dict]]) -> Optional[dict]:
    """The one direction most reps agree on, or None when they do not agree enough.

    ``directions`` has one entry per rep in which the joint was missed (None when that
    rep had no usable direction). One noisy rep never produces advice.
    """
    shown = [d for d in directions if d]
    if len(shown) < MIN_REPS_AGREE:
        return None
    sense, count = Counter(d["sense"] for d in shown).most_common(1)[0]
    if count < MIN_REPS_AGREE or count / len(shown) < MIN_SHARE_AGREE:
        return None
    amounts = sorted(d["amount"] for d in shown if d["sense"] == sense)
    return {"sense": sense, "amount": amounts[len(amounts) // 2], "reps": count}


def size_word(amount: float) -> str:
    if amount < LITTLE_MAX:
        return "a little "
    if amount >= LOT_MIN:
        return "a lot "
    return ""


def mistake_line(fix: Optional[dict]) -> Optional[str]:
    """One sentence about the mistake, from measured data only. No numbers, no model.

    Uses the direction when reps agreed on one, otherwise the scorer's plain
    straighten/bend call for that joint.
    """
    if not fix or not fix.get("joint"):
        return None
    joint = str(fix["joint"])
    limb = limb_word(joint)
    d = fix.get("direction")
    if d and d.get("sense") in _SENSE_WORDS:
        return f"Move this {limb} {size_word(float(d.get('amount', 0)))}{_SENSE_WORDS[d['sense']]}."
    word = fix.get("fix")
    if word == "bend":
        return f"Bend this {limb} a bit more."
    if word in (None, "straighten"):
        return f"Straighten this {limb} a bit more."
    return f"{str(word).capitalize()} your {joint} a bit more."   # whole-rep features: twist, reach
