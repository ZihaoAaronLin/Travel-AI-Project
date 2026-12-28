"""上线之前，在自己电脑上试一次 DeepSeek 通不通：scripts/try_deepseek.py。

拿样例真抄一遍，和事先抄好的那份逐站对。密钥输的时候不显示，也不写到哪儿去。
"""

import importlib.util
import json
from pathlib import Path

import pytest

from travelkb.workflow.claude_cli import LlmError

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
