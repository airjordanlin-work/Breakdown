"""Direction cues for a missed joint: measured, agreed across reps, never invented."""

import numpy as np

from app.attempts import attempt_summary
from app.mistake_lines import agreed_direction, direction_of, mistake_line
from app.dtw_engine import compare_to_move, load_reference_library
from app.scorer import Scorer
from pathlib import Path

REF_DIR = Path(__file__).resolve().parents[1] / "reference_moves"
TRIPLET = (11, 13, 15)   # left shoulder, elbow, wrist


def pose(wrist_x, wrist_y):
    p = np.zeros((33, 3), dtype=np.float32)
    p[11] = (0.6, -1.0, 0)   # left shoulder is on the positive x side
    p[15] = (wrist_x, wrist_y, 0)
    return p


def test_hand_nearer_the_body_than_reference_means_out():
    d = direction_of(pose(0.6, 0.0), pose(1.4, 0.0), TRIPLET)
    assert d["sense"] == "out" and d["amount"] == 0.8


def test_hand_too_far_out_means_in_and_mirror_side_is_symmetric():
    assert direction_of(pose(1.4, 0.0), pose(0.6, 0.0), TRIPLET)["sense"] == "in"
    live, ref = pose(-0.6, 0.0), pose(-1.4, 0.0)
    live[11] = ref[11] = (-0.6, -1.0, 0)
    assert direction_of(live, ref, TRIPLET)["sense"] == "out"   # right side: out is negative x


def test_vertical_gap_gives_up_or_down():
    assert direction_of(pose(1.0, 0.5), pose(1.0, -0.2), TRIPLET)["sense"] == "up"
    assert direction_of(pose(1.0, -0.5), pose(1.0, 0.2), TRIPLET)["sense"] == "down"


def test_small_gap_gives_no_direction():
    assert direction_of(pose(1.0, 0.0), pose(1.1, 0.1), TRIPLET) is None


def test_one_rep_or_split_reps_give_no_direction():
    out = {"sense": "out", "amount": 0.6}
    assert agreed_direction([out]) is None
    assert agreed_direction([out, None, None]) is None
    assert agreed_direction([out, {"sense": "up", "amount": 0.6}]) is None
    assert agreed_direction([out, out, {"sense": "up", "amount": 0.9}])["sense"] == "out"


def test_lines_use_words_not_numbers():
    fix = {"joint": "left elbow", "fix": "straighten", "direction": {"sense": "out", "amount": 1.2}}
    assert mistake_line(fix) == "Move this arm a lot farther out to the side."
    fix["direction"] = {"sense": "up", "amount": 0.3}
    assert mistake_line(fix) == "Move this arm a little higher."
    fix["direction"] = {"sense": "in", "amount": 0.7}
    assert mistake_line(fix) == "Move this arm closer in to your body."
    assert mistake_line({"joint": "right knee", "fix": "bend"}) == "Bend this leg a bit more."
    assert mistake_line({"joint": "hips", "fix": "twist"}) == "Twist your hips a bit more."
    assert mistake_line(None) is None
    assert not any(c.isdigit() for c in mistake_line(fix))


def _rep(direction):
    m = {"checkpoint": 1, "of": 3, "joint": "left elbow", "tier": "Miss", "fix": "straighten"}
    if direction:
        m["direction"] = direction
    return {"results": [{"joint": "left elbow", "tier": "Miss", "fix": "straighten"}], "moments": [m]}


def test_summary_speaks_a_direction_only_when_reps_agree():
    out = {"sense": "out", "amount": 0.6}
    agreed = attempt_summary("Cross step", [_rep(out), _rep(out)])["fix"]
    assert agreed["direction"]["sense"] == "out" and agreed["say"] == "Move this arm farther out to the side."
    single = attempt_summary("Cross step", [_rep(out)])["fix"]
    assert "direction" not in single and single["say"] == "Straighten this arm a bit more."


def test_scorer_attaches_a_direction_to_a_real_miss():
    move = next(m for m in load_reference_library(REF_DIR) if m.name == "br_01")
    window = [f.copy() for f in move.sequence.reshape(-1, 33, 3)]
    for f in window:
        f[15] = f[11]   # fold the model-left wrist (spoken "right") onto the shoulder
    result = Scorer(REF_DIR).score_rep(compare_to_move(move.sequence, move), window)
    left = [m for m in result.moments if m["joint"] == "right elbow" and "direction" in m]
    assert left and all(m["direction"]["sense"] in ("out", "in", "up", "down") for m in left)
