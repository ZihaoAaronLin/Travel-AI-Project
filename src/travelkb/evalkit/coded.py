"""A5：网页那套代码流程，跑同一批行程，结果写成和别的组一样的格式。

别的组让模型自己决定调不调工具；这里模型只抄表格，认名字、核时间都由代码去调。
"""

import datetime as dt
import json
import time
from collections.abc import Callable, Sequence
from contextlib import AbstractAsyncContextManager
from pathlib import Path
from typing import Any

from travelkb.evalkit.runner import append_row, finished_keys
from travelkb.evalkit.trips import Trip, grade, report_answers
from travelkb.workflow.claude_cli import LlmError, NoAnswer
from travelkb.workflow.extract import ExtractError, Llm
from travelkb.workflow.run import run_audit

Connect = Callable[[dt.date], AbstractAsyncContextManager[Any]]


async def run_coded(
    trips: Sequence[Trip], reps: int, out_dir: Path, llm: Llm, connect: Connect
) -> None:
    (out_dir / "traces").mkdir(parents=True, exist_ok=True)
    done = finished_keys(out_dir / "results.jsonl")
    for trip in trips:
        todo = [rep for rep in range(reps) if (trip.id, rep) not in done]
        if not todo:
            continue
        async with connect(trip.today) as client:
            for rep in todo:
                await _run_one(trip, rep, out_dir, llm, client)


async def _run_one(trip: Trip, rep: int, out_dir: Path, llm: Llm, client: Any) -> None:
    steps: list[dict] = []
    started = time.monotonic()
    answers, stop_reason = [], None
    try:
        # 同名的不选：没有人可以问，和别的组一样写 AMBIGUOUS
        report = await run_audit(
            trip.text, llm, client, trip.today, ask=lambda stop: None, trace=steps.append
        )
        answers = report_answers(report)
    except (ExtractError, NoAnswer) as err:
        stop_reason = str(err)  # 模型这一步没做成，算这套流程没给结论，不能躲成机器故障
    except LlmError as err:
        # 额度用完、没登录、超时：不是答错，不写结果行，下次重跑
        error = {"qid": trip.id, "group": "A5", "rep": rep, "error": "llm", "detail": str(err)}
        append_row(out_dir / "errors.jsonl", error)
        return

    trace = f"traces/{trip.id}_rep{rep}.jsonl"
    (out_dir / trace).write_text(
        "".join(json.dumps(step, ensure_ascii=False) + "\n" for step in steps), encoding="utf-8"
    )
    append_row(
        out_dir / "results.jsonl",
        {
            "qid": trip.id,
            "group": "A5",
            "rep": rep,
            "stops": [graded.model_dump() for graded in grade(trip, answers)],
            "tool_calls": [step["tool"] for step in steps if step["tool"] != "extract"],
            "stop_reason": stop_reason,
            "duration_ms": round((time.monotonic() - started) * 1000),
            "trace": trace,
        },
    )
