"""核验流程的主体：先认名字，再逐天核时间。查什么、按什么顺序查都写死在这里，模型插不了手。"""

import datetime as dt
import re
import time
from collections import Counter
from collections.abc import Callable, Mapping
from typing import Any, Literal

from pydantic import BaseModel

from travelkb.core.models import WEEKDAYS
from travelkb.core.resolve import normalize
from travelkb.workflow.itinerary import ItineraryDraft, StopDraft, settle_dates

State = Literal[
    "BLOCKER", "UNKNOWN", "WARNING", "AMBIGUOUS", "NOT_FOUND", "NOT_IN_TEXT", "OK"
]  # fmt: skip
STATES: tuple[State, ...] = State.__args__
_SEVERITY = ("BLOCKER", "UNKNOWN", "WARNING")  # 从重到轻：一站有几个问题时，按最重的算

Trace = Callable[[dict], None]


class Option(BaseModel):
    poi_id: str
    name: str


class StopReport(BaseModel):
    key: str  # "1-3"：第 1 天第 3 站
    name: str  # 行程里的原话
    arrive: str | None
    leave: str | None
    state: State = "OK"  # 给人看的轻重
    status: Literal["OPEN", "CLOSED", "UNKNOWN"] | None = None  # 工具的原始结论；没查过就是 None
    notes: list[str] = []
    place: str | None = None  # 认出来的景点
    poi_id: str | None = None
    city: str | None = None
    options: list[Option] = []
    # 官网写的当天时段，照抄工具的返回：网页要把它画在钟面上
    open: str | None = None
    close: str | None = None
    last_entry: str | None = None
    rule_ids: list[str] = []
    source_url: str | None = None
    verified_at: dt.date | None = None

    @property
    def when(self) -> str:
        return "–".join(time for time in (self.arrive, self.leave) if time)


class DayReport(BaseModel):
    day: int
    date: dt.date | None
    weekday: str | None
    note: str | None
    stops: list[StopReport]


class Report(BaseModel):
    days: list[DayReport]
    skipped: list[str]
    warnings: list[str]
    counts: dict[State, int]


class Tools:
    """调 MCP 工具，顺便记下每一次的输入、输出和耗时。"""

    def __init__(self, client: Any, trace: Trace | None):
        self._client, self._trace = client, trace

    async def call(self, name: str, **arguments) -> dict:
        arguments = {key: value for key, value in arguments.items() if value is not None}
        started = time.monotonic()
        result = await self._client.call_tool(name, arguments)
        if result.is_error:
            raise RuntimeError(f"{name} 报错：{result.content[0].text}")
        output = result.structured_content
        if self._trace:
            ms = round((time.monotonic() - started) * 1000)
            self._trace({"tool": name, "input": arguments, "output": output, "ms": ms})
        return output


async def verify(
    draft: ItineraryDraft,
    text: str,
    client: Any,
    today: dt.date,
    start_date: dt.date | None = None,
    choices: Mapping[str, str] | None = None,
    trace: Trace | None = None,
) -> Report:
    tools = Tools(client, trace)
    days = []
    for day, when in zip(draft.days, settle_dates(draft, today, start_date), strict=True):
        stops = []
        for number, stop in enumerate(day.stops, start=1):
            key = f"{day.day}-{number}"
            stops.append(await _identify(tools, key, stop, text, (choices or {}).get(key)))
        weekday = WEEKDAYS[when.date.weekday()] if when.date else None
        days.append(
            DayReport(day=day.day, date=when.date, weekday=weekday, note=when.note, stops=stops)
        )
    return await check_times(tools, days, draft.skipped)


async def check_times(tools: Tools, days: list[DayReport], skipped: list[str]) -> Report:
    """名字已经认好的行程，逐天核时间。改过行程之后，也是从这里重新核一遍。"""
    warnings: dict[str, str] = {}
    for day in days:
        for stop in day.stops:
            if stop.poi_id is not None:
                stop.state, stop.status, stop.notes = "OK", None, []  # 清掉上一次的结论
        await _check_day(tools, day.stops, day.date, day.note, warnings)
    found = Counter(stop.state for day in days for stop in day.stops)
    return Report(
        days=days,
        skipped=skipped,
        warnings=list(warnings.values()),
        counts={state: found[state] for state in STATES},
    )


# ---- 认名字 ----


async def _identify(
    tools: Tools, key: str, stop: StopDraft, text: str, chosen: str | None
) -> StopReport:
    report = StopReport(key=key, name=stop.name, arrive=stop.arrive, leave=stop.leave)
    if not _is_in_text(stop.name, text):
        report.state = "NOT_IN_TEXT"
        report.notes = [f"原文里找不到「{stop.name}」，可能是模型改写过，没有核验"]
        return report

    found = await tools.call("resolve_poi", query=stop.name, city=stop.city)
    candidates = found["candidates"]
    if found["status"] == "NOT_FOUND":
        report.state, report.notes = "NOT_FOUND", ["知识库里没有，无法核验"]
        return report
    if found["status"] == "AMBIGUOUS":
        if chosen is None:
            report.state = "AMBIGUOUS"
            report.options = [Option(poi_id=c["poi_id"], name=c["name_zh"]) for c in candidates]
            names = "、".join(option.name for option in report.options)
            report.notes = [f"叫这个名字的有 {len(candidates)} 处：{names}"]
            return report
        candidates = [c for c in candidates if c["poi_id"] == chosen]
        if not candidates:
            raise ValueError(f"第 {key} 站「{stop.name}」没有 {chosen} 这个选项")
    place = candidates[0]
    report.poi_id, report.place, report.city = place["poi_id"], place["name_zh"], place["city"]
    return report


def _is_in_text(name: str, text: str) -> bool:
    """名字是不是原文里照抄的。空格、换行、加粗符号不算改动。"""
    squeeze = lambda s: re.sub(r"[\s*_`]", "", normalize(s))  # noqa: E731
    return squeeze(name) in squeeze(text)


# ---- 核时间 ----


async def _check_day(
    tools: Tools,
    stops: list[StopReport],
    date: dt.date | None,
    note: str | None,
    warnings: dict[str, str],
) -> None:
    known = [stop for stop in stops if stop.poi_id is not None]
    if date is None:
        for stop in known:
            stop.state, stop.notes = "UNKNOWN", [note or "不知道是哪天"]
        return

    timed = [stop for stop in known if stop.arrive is not None]
    if timed:
        await _check_timed(tools, timed, date, warnings)
    for stop in known:
        if stop.arrive is None:
            await _check_day_only(tools, stop, date, warnings)


async def _check_timed(tools, stops: list[StopReport], date: dt.date, warnings) -> None:
    plan = []
    for stop in stops:
        leave = stop.leave
        if leave is not None and leave <= stop.arrive:
            leave = None
            stop.notes = [f"离开时间 {stop.leave} 不晚于到达，可能过了零点：只核验了到达"]
        plan.append({"poi_id": stop.poi_id, "arrive": stop.arrive, "leave": leave})

    result = await tools.call("check_day_plan", date=date.isoformat(), stops=plan)
    for stop, verdict in zip(stops, result["stops"], strict=True):
        issues = [i for i in result["issues"] if i["stop_index"] == verdict["index"]]
        severities = {issue["severity"] for issue in issues}
        stop.state = next((level for level in _SEVERITY if level in severities), "OK")
        said = [_say(issue, verdict) for issue in issues] or [verdict["reason"]]
        stop.notes = said + stop.notes
        _add_evidence(stop, verdict)
    _add_warnings(warnings, result["warnings"], stops)


async def _check_day_only(tools, stop: StopReport, date: dt.date, warnings) -> None:
    """行程没写几点到：只核那天开不开。"""
    verdict = await tools.call("is_open", poi_id=stop.poi_id, date=date.isoformat())
    stop.state = {"OPEN": "OK", "CLOSED": "BLOCKER", "UNKNOWN": "UNKNOWN"}[verdict["status"]]
    if stop.state == "UNKNOWN":
        stop.notes = [f"无法核验：{verdict['reason']}"]
    else:
        stop.notes = [_with_next_date(verdict)]
    if stop.state == "OK":
        stop.notes.append("行程没写几点到，只核了那天开门，没核时刻")
    _add_evidence(stop, verdict)
    _add_warnings(warnings, verdict["warnings"], [stop])


def _say(issue: dict, verdict: dict) -> str:
    # suggestion 是写给模型看的，闭馆那条里有工具名，换成给人看的说法
    return _with_next_date(verdict) if issue["code"] == "CLOSED_DAY" else issue["suggestion"]


def _with_next_date(verdict: dict) -> str:
    later = verdict.get("next_open_date")
    return verdict["reason"] + (f"，最近能去的是 {later}" if later else "")


def _add_evidence(stop: StopReport, verdict: dict) -> None:
    stop.status = verdict["status"]
    stop.open, stop.close = verdict["open"], verdict["close"]
    stop.last_entry = verdict["last_entry"]
    stop.rule_ids = verdict["rule_ids"]
    stop.source_url = verdict["source_url"]
    if verdict["verified_at"]:
        stop.verified_at = dt.date.fromisoformat(verdict["verified_at"])


def _add_warnings(warnings: dict[str, str], new: list[dict], stops: list[StopReport]) -> None:
    """数据过期之类的提醒，每个景点只说一遍。"""
    names = {stop.poi_id: stop.place for stop in stops}
    for warning in new:
        poi_id = warning.get("poi_id", stops[0].poi_id)
        warnings[poi_id] = f"{names[poi_id]}：{warning['message']}"
