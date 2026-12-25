"""整份行程的小评测怎么跑：三种由模型自己答，一种是网页那套代码流程。

接口：
- travelkb.evalkit.trips.TRIP_GROUPS -> {"A0", "A6", "A3"}：从 30 题的组改来，只换系统提示和轮数上限
- travelkb.evalkit.runner.run_group(..., make_row=trip_row)：断点续跑、隔离校验、限流重试都用原来的
- travelkb.evalkit.coded.run_coded(trips, reps, out_dir, llm, connect)：A5，网页那套流程。
  connect(today) 给一个 MCP 客户端，「今天」钉在那一天
"""

import datetime as dt
import json
from dataclasses import replace

import pytest
from mcp import Client
from workflow.conftest import pois  # noqa: F401 — 假景点：周一闭馆的博物馆、教堂、同名的堡

from travelkb.evalkit.coded import run_coded
from travelkb.evalkit.groups import GROUPS, build_command
from travelkb.evalkit.runner import Invocation, run_group
from travelkb.evalkit.trips import TRIP_GROUPS, trip_row
from travelkb.server import build_server
from travelkb.workflow.claude_cli import LlmError, NoAnswer

from .conftest import init_event, result_event
from .test_trips import make_trip

MODEL = "claude-opus-5-5"
TEXT = "10/5 周一\n10:30 示例博物馆\n12:00 示例教堂\n15:00 示例堡"


@pytest.fixture
def trip(tmp_path):
    return make_trip(
        tmp_path,
        ("示例博物馆", "10:30", "CLOSED"),
        ("示例教堂", "12:00", "OPEN"),
        ("示例堡", "15:00", ["OPEN", "UNKNOWN"]),
        text=TEXT,
    )


def rows(out_dir, name="results.jsonl") -> list[dict]:
    path = out_dir / name
    return (
        [json.loads(line) for line in path.read_text("utf-8").splitlines()] if path.exists() else []
    )


# ---- 模型自己答的三种 ----


def test_groups_only_differ_from_the_formal_ones_in_prompt_and_turns():
    assert set(TRIP_GROUPS) == {"A0", "A6", "A3"}
    for name, group in TRIP_GROUPS.items():
        same = replace(
            group, system_prompt=GROUPS[name].system_prompt, max_turns=GROUPS[name].max_turns
        )
        assert same == GROUPS[name]


def test_a_whole_trip_needs_more_turns(trip, tmp_path):
    # 单个问题最多 6 轮就够；一份行程五六站，逐站查要多得多。到了上限会被记成跑挂，冤枉有工具的组
    (tmp_path / "groups" / "trips").mkdir(parents=True)
    (tmp_path / "groups" / "trips" / "base.md").write_text("提示", encoding="utf-8")
    cmd = build_command(TRIP_GROUPS["A6"], trip, MODEL, tmp_path)

    assert int(cmd[cmd.index("--max-turns") + 1]) >= 40
    assert GROUPS["A6"].max_turns == 6  # 30 题的不变


def test_model_gets_the_itinerary_word_for_word(trip):
    assert TEXT in trip.question
    assert "进得去吗" in trip.question


def test_answers_are_graded_stop_by_stop(trip, tmp_path):
    (tmp_path / "groups" / "trips").mkdir(parents=True)
    (tmp_path / "groups" / "trips" / "base.md").write_text("提示", encoding="utf-8")
    answer = "STOP: 10:30 | 示例博物馆 | OPEN\nSTOP: 12:00 | 示例教堂 | OPEN"
    stdout = "\n".join(
        json.dumps(e, ensure_ascii=False) for e in [init_event(), result_event(answer)]
    )
    run_group(
        TRIP_GROUPS["A0"],
        [trip],
        MODEL,
        1,
        tmp_path / "out",
        tmp_path,
        invoke=lambda cmd, cwd: Invocation(0, stdout, "", 1.0),
        make_row=trip_row,
    )

    [row] = rows(tmp_path / "out")
    assert (row["qid"], row["rep"]) == ("t1", 0)
    assert [s["outcome"] for s in row["stops"]] == ["wrong", "correct", "no_verdict"]


# ---- 网页那套流程 ----


class FakeLlm:
    def __init__(self, error=None):
        self.error = error
        self.seen = []

    def __call__(self, instructions, text, schema):
        self.seen.append(text)
        if self.error:
            raise self.error
        names = [("示例博物馆", "10:30"), ("示例教堂", "12:00"), ("示例堡", "15:00")]
        stops = [{"name": n, "city": "Budapest", "arrive": t, "leave": None} for n, t in names]
        return {
            "days": [{"day": 1, "date": "10-05", "weekday": "MON", "stops": stops}],
            "skipped": [],
        }


@pytest.fixture
def connect(pois):  # noqa: F811
    return lambda today: Client(build_server(pois, today=today))


@pytest.mark.anyio
async def test_code_flow_writes_the_same_kind_of_row(trip, tmp_path, connect):
    llm = FakeLlm()
    await run_coded([trip], 2, tmp_path / "out", llm, connect)
    first, second = rows(tmp_path / "out")

    assert [s["outcome"] for s in first["stops"]] == ["correct", "correct", "correct"]
    assert (first["rep"], second["rep"]) == (0, 1)
    assert llm.seen == [TEXT, TEXT]  # 只给原文：它不该看到标准答案，也不该看到题目怎么问
    assert (tmp_path / "out" / first["trace"]).exists()


@pytest.mark.anyio
async def test_finished_runs_are_not_repeated(trip, tmp_path, connect):
    llm = FakeLlm()
    await run_coded([trip], 1, tmp_path / "out", llm, connect)
    await run_coded([trip], 2, tmp_path / "out", llm, connect)

    assert len(llm.seen) == 2
    assert [r["rep"] for r in rows(tmp_path / "out")] == [0, 1]


@pytest.mark.anyio
async def test_model_refusing_counts_against_the_flow(trip, tmp_path, connect):
    # 别的组里模型拒答算「没给结论」，这里也一样，不能记成机器故障躲过去
    await run_coded([trip], 1, tmp_path / "out", FakeLlm(NoAnswer("模型没有给出结果")), connect)

    [row] = rows(tmp_path / "out")
    assert [s["outcome"] for s in row["stops"]] == ["no_verdict"] * 3
    assert "没有给出结果" in row["stop_reason"]


@pytest.mark.anyio
async def test_running_out_of_quota_is_not_a_wrong_answer(trip, tmp_path, connect):
    await run_coded([trip], 1, tmp_path / "out", FakeLlm(LlmError("额度用完了")), connect)

    assert rows(tmp_path / "out") == []  # 没有结果行，下次会重跑
    assert "额度用完了" in rows(tmp_path / "out", "errors.jsonl")[0]["detail"]


@pytest.mark.anyio
async def test_today_is_pinned(trip, tmp_path, connect):
    # 行程只写「10/5」没写年份。今天是 2026-10-02，所以是 2026 年；跑的那天是哪天都一样
    asked = []

    def spy(today):
        asked.append(today)
        return connect(today)

    await run_coded([trip], 1, tmp_path / "out", FakeLlm(), spy)

    assert asked == [dt.date(2026, 10, 2)]
