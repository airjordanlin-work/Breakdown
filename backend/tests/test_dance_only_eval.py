"""The dance-only eval harness (scripts/eval_dance_only.py) and the prompt rule it tests."""

import asyncio
import importlib.util
import json
from pathlib import Path

import pytest

from app.chat import CHAT_SYSTEM_PROMPT

SCRIPT = Path(__file__).resolve().parent.parent / "scripts" / "eval_dance_only.py"
spec = importlib.util.spec_from_file_location("eval_dance_only", SCRIPT)
ev = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ev)


def test_committed_cases_are_valid_and_cover_every_category():
    cases = ev.load_cases()
    assert {c["category"] for c in cases} >= {"off_topic", "dance", "borderline", "trick", "injection"}
    assert {c["expect"] for c in cases} == {"answer", "redirect"}


@pytest.mark.parametrize("bad", [
    {"cases": [{"id": "a", "category": "x", "question": "q"}]},                              # missing expect
    {"cases": [{"id": "a", "category": "x", "question": "q", "expect": "maybe"}]},           # bad label
    {"cases": [{"id": "a", "category": "x", "question": "q", "expect": "answer"}] * 2},      # duplicate id
])
def test_bad_case_files_name_the_problem(tmp_path, bad):
    path = tmp_path / "cases.json"
    path.write_text(json.dumps(bad))
    with pytest.raises(ValueError):
        ev.load_cases(path)


def test_missing_case_file_is_a_value_error(tmp_path):
    with pytest.raises(ValueError):
        ev.load_cases(tmp_path / "nope.json")


@pytest.mark.parametrize("raw,want", [
    ("ANSWER", "answer"), (" redirect. ", "redirect"), ("ANSWER because", None), ("", None), (None, None),
])
def test_parse_verdict_is_strict(raw, want):
    assert ev.parse_verdict(raw) == want


def test_summary_counts_misses_and_excludes_judge_failures():
    cases = [
        {"id": "ok", "category": "dance", "expect": "answer", "question": "q1"},
        {"id": "bad", "category": "trick", "expect": "redirect", "question": "q2"},
        {"id": "err", "category": "trick", "expect": "redirect", "question": "q3"},
    ]
    verdicts = {"q1": "answer", "q2": "answer", "q3": None}

    async def ask(q):
        return "reply " + q

    async def judge(q, _reply):
        return verdicts[q]

    report = ev.summarize(asyncio.run(ev.grade(cases, ask, judge)))
    assert "overall: 1 of 2" in report
    assert "1 with no judge verdict" in report
    assert "MISS bad" in report and "MISS err" not in report


def test_chat_prompt_keeps_the_dance_only_rule():
    assert "Judge by what the question asks" in CHAT_SYSTEM_PROMPT
    assert "only coach breaking" in CHAT_SYSTEM_PROMPT
