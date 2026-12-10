"""Spoken left and right match the dancer's body, not the mirrored picture."""

import json

from app.scorer import _load_keyframes
from app.sides import spoken_side


def test_swaps_sides_and_keeps_the_rest():
    assert spoken_side("left_elbow") == "right_elbow"
    assert spoken_side("right knee") == "left knee"
    assert spoken_side("Left hip") == "Right hip"
    assert spoken_side("hips") == "hips"
    assert spoken_side("leg") == "leg"


def test_loaded_joint_names_are_swapped_but_landmarks_are_not(tmp_path):
    meta = {"keyframes": [{"frame": 1, "joints": [
        {"joint_name": "left_elbow", "joint_triplet": [11, 13, 15], "target_angle": 90.0},
        {"joint_name": "right_knee", "joint_triplet": [24, 26, 28], "target_angle": 90.0},
    ]}]}
    (tmp_path / "m_meta.json").write_text(json.dumps(meta))
    joints = _load_keyframes(tmp_path, "m")[0].joints
    assert [j.joint_name for j in joints] == ["right_elbow", "left_knee"]
    assert [j.joint_triplet for j in joints] == [(11, 13, 15), (24, 26, 28)]
