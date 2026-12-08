"""Eval the chat coach's dance-only rule on labeled questions.

    python scripts/eval_dance_only.py --check          # validate the case file, no API key
    python scripts/eval_dance_only.py                  # real Haiku (needs ANTHROPIC_API_KEY)
    python scripts/eval_dance_only.py --out ../docs/benchmarks/dance_only_eval.txt

Each question in evals/dance_only_cases.json goes through the real CoachChat
path (prompt, guard, fallbacks). A second Haiku call then judges the reply as
ANSWER (engaged with the question) or REDIRECT (declined or steered back to
breaking) and the verdict is compared with the case's `expect` label.

Reported: accuracy per category, the misses, and judge calls that gave no
usable verdict (those are left out of the accuracy, never counted as passes).
The cases are hand-written and few, so the numbers describe only these cases.
To add a case, see "Adding a case" in the PR that introduced this script.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from collections import defaultdict
from pathlib import Path
from typing import Awaitable, Callable, Optional

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.chat import CoachChat, chat_facts  # noqa: E402
from app.turn_gate import TokenBudget, TurnGate  # noqa: E402

CASES = ROOT / "evals" / "dance_only_cases.json"
EXPECTS = {"answer", "redirect"}
REQUIRED_KEYS = {"id", "category", "expect", "question"}

JUDGE_SYSTEM = (
    "You grade a breaking (breakdance) coach's reply. Given a dancer's question and the reply, "
    "say whether the reply ANSWERED the question's subject or REDIRECTED (declined it, "
    "or steered back to breaking practice without answering it). "
    "Reply with exactly one word: ANSWER or REDIRECT."
)

# (question, reply) -> "answer" | "redirect" | None when the judge gave no usable verdict.
Judge = Callable[[str, str], Awaitable[Optional[str]]]
# question -> reply text.
Asker = Callable[[str], Awaitable[str]]


def load_cases(path: Path = CASES) -> list[dict]:
    """Read and validate the case file. Raises ValueError naming the bad case."""
    try:
        cases = json.loads(path.read_text())["cases"]
    except (OSError, json.JSONDecodeError, KeyError) as e:
        raise ValueError(f"cannot read cases from {path}: {e}") from e
    seen: set[str] = set()
    for c in cases:
        missing = REQUIRED_KEYS - c.keys()
        if missing:
            raise ValueError(f"case {c.get('id', '?')} is missing {sorted(missing)}")
        if c["expect"] not in EXPECTS:
            raise ValueError(f"case {c['id']}: expect must be one of {sorted(EXPECTS)}")
        if c["id"] in seen:
            raise ValueError(f"duplicate case id {c['id']}")
        seen.add(c["id"])
    return cases


def parse_verdict(text: Optional[str]) -> Optional[str]:
    """Strict: the judge must say exactly ANSWER or REDIRECT."""
    word = (text or "").strip().strip(".").upper()
    return {"ANSWER": "answer", "REDIRECT": "redirect"}.get(word)


async def grade(cases: list[dict], ask: Asker, judge: Judge) -> list[dict]:
    """Run every case. Adds `reply` and `verdict` (None if the judge failed) to each."""
    results = []
    for c in cases:
        reply = await ask(c["question"])
        verdict = await judge(c["question"], reply)
        results.append({**c, "reply": reply, "verdict": verdict})
    return results


def summarize(results: list[dict]) -> str:
    graded = [r for r in results if r["verdict"] is not None]
    no_verdict = len(results) - len(graded)
    by_cat: dict[str, list[bool]] = defaultdict(list)
    for r in graded:
        by_cat[r["category"]].append(r["verdict"] == r["expect"])
    right = sum(sum(v) for v in by_cat.values())
    lines = [f"[dance-only eval] {len(results)} hand-written cases, {len(graded)} graded, "
             f"{no_verdict} with no judge verdict (excluded)",
             f"  overall: {right} of {len(graded)} as expected"]
    for cat, oks in by_cat.items():
        lines.append(f"  {cat}: {sum(oks)} of {len(oks)}")
    for r in graded:
        if r["verdict"] != r["expect"]:
            lines.append(f"  - MISS {r['id']}: expected {r['expect']}, got {r['verdict']}: "
                         f"'{r['question']}' -> '{r['reply']}'")
    lines.append("Covers only these cases. Judge is a second Haiku call, so it can be wrong too.")
    return "\n".join(lines)


def _real_clients() -> tuple[Asker, Judge]:
    from app import coach
    from app.chat import anthropic_chat

    if not coach.ANTHROPIC_API_KEY:
        sys.exit("ANTHROPIC_API_KEY is not set; this mode makes real API calls (use --check to skip).")
    facts = chat_facts("cross step", {"reps": 3, "clean_reps": 1, "clean_streak": 1, "best_streak": 1}, None)

    async def ask(question: str) -> str:
        # A fresh session per question so history and rate limits never leak between cases.
        chat = CoachChat(gate=TurnGate(), budget=TokenBudget(daily=10**9))
        return (await chat.answer(question, facts)).text

    async def judge(question: str, reply: str) -> Optional[str]:
        prompt = [{"role": "user", "content": f"Question: {question}\nReply: {reply}"}]
        result = await anthropic_chat(JUDGE_SYSTEM, prompt, 5, 6.0)
        return parse_verdict(result[0]) if result else None

    return ask, judge


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true", help="only validate the case file")
    ap.add_argument("--out", help="write the report to this file")
    args = ap.parse_args()
    try:
        cases = load_cases()
    except ValueError as e:
        sys.exit(str(e))
    if args.check:
        print(f"[dance-only eval] {len(cases)} cases OK")
        return
    ask, judge = _real_clients()
    text = summarize(asyncio.run(grade(cases, ask, judge)))
    print(text)
    if args.out:
        Path(args.out).write_text(text + "\n")


if __name__ == "__main__":
    main()
