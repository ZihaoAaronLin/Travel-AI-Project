"""从头到尾跑一遍：贴进行程，问清同名，出报告。"""

import datetime as dt
import time
from collections.abc import Callable
from typing import Any

import anyio

from travelkb.workflow.extract import Llm, extract
from travelkb.workflow.itinerary import ItineraryDraft
from travelkb.workflow.verify import Report, StopReport, Trace, verify

# 拿到一个同名的站，返回选了哪处的 poi_id；None 是先不选
Ask = Callable[[StopReport], str | None]


async def read_itinerary(text: str, llm: Llm, trace: Trace | None = None) -> ItineraryDraft:
    """抄表格。模型可能要想几十秒，放到线程里等，网页后台才不会跟着卡住。"""
    started = time.monotonic()
    draft = await anyio.to_thread.run_sync(extract, text, llm)
    if trace:
        ms = round((time.monotonic() - started) * 1000)
        trace({"tool": "extract", "input": {"text": text}, "output": draft.model_dump(), "ms": ms})
    return draft


async def run_audit(
    text: str,
    llm: Llm,
    client: Any,
    today: dt.date,
    ask: Ask,
    start_date: dt.date | None = None,
    trace: Trace | None = None,
) -> Report:
    draft = await read_itinerary(text, llm, trace)
    report = await verify(draft, text, client, today, start_date, trace=trace)
    unclear = [s for day in report.days for s in day.stops if s.state == "AMBIGUOUS"]
    choices = {stop.key: picked for stop in unclear if (picked := ask(stop))}
    if not choices:
        return report
    return await verify(draft, text, client, today, start_date, choices, trace)
