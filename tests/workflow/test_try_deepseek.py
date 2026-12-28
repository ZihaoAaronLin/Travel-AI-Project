"""上线之前，在自己电脑上试一次 DeepSeek 通不通：scripts/try_deepseek.py。

拿样例真抄一遍，和事先抄好的那份逐站对。密钥输的时候不显示，也不写到哪儿去。
加上 --exam 就再考一套小考（eval/copying.yaml）：换模型、改指令之前，先看它抄得对不对。
"""

import importlib.util
import json
from pathlib import Path

import pytest
import yaml

from travelkb.workflow.claude_cli import LlmError
from travelkb.workflow.itinerary import ItineraryDraft

ROOT = Path(__file__).resolve().parents[2]
KEY = "sk-only-for-tests"
READY = json.loads((ROOT / "docs" / "sample-trip.json").read_text(encoding="utf-8"))


@pytest.fixture
def script():
    spec = importlib.util.spec_from_file_location(
        "try_deepseek", ROOT / "scripts" / "try_deepseek.py"
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def answering(answer):
    asked = []

    def ask(instructions, text, schema, key):
        asked.append((text, key))
        if isinstance(answer, Exception):
            raise answer
        return answer

    return ask, asked


def test_it_works(script, capsys):
    ask, asked = answering(READY)
    assert script.main(f"  {KEY}\n", ask) == 0

    said = capsys.readouterr()
    assert "通了" in said.out and "5 站" in said.out
    assert asked[0][1] == KEY  # 粘贴时带进来的空格去掉
    assert KEY not in said.out + said.err


def test_what_was_copied_differently_is_listed(script, capsys):
    wrong = json.loads(json.dumps(READY))
    wrong["days"][0]["stops"][1]["name"] = "渔夫堡"
    ask, _ = answering(wrong)
    assert script.main(KEY, ask) == 0
    said = capsys.readouterr().out
    assert "渔夫堡" in said and "渔人堡" in said


def test_trouble_is_one_plain_sentence(script, capsys):
    ask, _ = answering(LlmError("DeepSeek 返回 402"))
    assert script.main(KEY, ask) == 1
    assert "402" in capsys.readouterr().err


def test_the_numbers_are_explained(script, capsys):
    # 401、402 自己能解决，直接说怎么办
    for number, hint in {"401": "密钥", "402": "充值"}.items():
        ask, _ = answering(LlmError(f"DeepSeek 返回 {number}"))
        script.main(KEY, ask)
        assert hint in capsys.readouterr().err


# ---- 小考 ----

EXAM = yaml.safe_load((ROOT / "eval" / "copying.yaml").read_text(encoding="utf-8"))


def right_answer(case: dict) -> dict:
    """照标准答案填一份表。站都放在第 1 天，考的时候只对名字和时刻。"""
    stops = [
        {"name": name, "city": None, "arrive": arrive, "leave": leave}
        for name, arrive, leave in case["stops"]
    ]
    days = [
        {"day": n, "date": date, "weekday": weekday, "stops": stops if n == 1 else []}
        for n, (date, weekday) in enumerate(case["days"], start=1)
    ]
    return {"days": days, "skipped": []}


@pytest.mark.parametrize("case", EXAM, ids=[case["name"] for case in EXAM])
def test_every_answer_fits_the_form_and_the_text(case):
    ItineraryDraft.model_validate(right_answer(case))
    assert all(name in case["text"] for name, _, _ in case["stops"])


def test_the_exam_counts_what_went_wrong(script, capsys):
    answers = {case["text"].strip(): right_answer(case) for case in EXAM}
    first = EXAM[0]
    answers[first["text"].strip()]["days"][0]["stops"][0]["arrive"] = None

    def ask(instructions, text, schema, key):
        return answers[text.strip()]

    assert script.exam(KEY, ask) == 1
    said = capsys.readouterr().out
    assert f"{len(EXAM) - 1}/{len(EXAM)}" in said
    assert first["name"] in said and first["stops"][0][0] in said


def test_a_perfect_exam(script, capsys):
    answers = {case["text"].strip(): right_answer(case) for case in EXAM}
    assert script.exam(KEY, lambda instructions, text, schema, key: answers[text.strip()]) == 0
    assert f"{len(EXAM)}/{len(EXAM)}" in capsys.readouterr().out
