"""模型拒答（DESIGN.md 第 5 节）：没有 VERDICT，照旧记成 no_verdict、不算答错；

但要留下停止原因，报告里才能分清「拒答」和「忘了写 VERDICT」，不用逐条翻轨迹。

接口：Transcript.stop_reason；results.jsonl 每行多一个 stop_reason。
"""

import json
from pathlib import Path

import pytest

from travelkb.evalkit.groups import GROUPS
from travelkb.evalkit.runner import Invocation, run_group
from travelkb.evalkit.transcript import parse_transcript

from .conftest import init_event, result_event


@pytest.fixture
def eval_dir(tmp_path: Path) -> Path:
    (tmp_path / "groups").mkdir()
    (tmp_path / "groups" / "base.md").write_text("prompt", encoding="utf-8")
    return tmp_path


def refused():
    return [init_event(), {**result_event("我不能回答这个问题。"), "stop_reason": "refusal"}]


def test_stop_reason_is_read_from_the_result_event():
    assert parse_transcript(refused()).stop_reason == "refusal"


def test_missing_stop_reason_is_none():
    # 旧版 claude 的轨迹没有这个字段，不能崩
    assert parse_transcript([init_event(), result_event("VERDICT: OPEN")]).stop_reason is None


def test_refusal_is_no_verdict_and_keeps_its_reason(questions, tmp_path, eval_dir):
    stdout = "\n".join(json.dumps(event, ensure_ascii=False) for event in refused())
    run_group(
        GROUPS["A0"],
        questions[:1],
        "claude-opus-5-5",
        1,
        tmp_path / "out",
        eval_dir,
        invoke=lambda cmd, cwd: Invocation(0, stdout, "", 1.0),
    )

    row = json.loads((tmp_path / "out" / "results.jsonl").read_text(encoding="utf-8"))
    assert row["outcome"] == "no_verdict"
    assert row["stop_reason"] == "refusal"
