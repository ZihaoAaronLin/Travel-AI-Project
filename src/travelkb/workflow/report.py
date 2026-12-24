"""把核验结果写成给人看的 Markdown。"""

from travelkb.core.models import WEEKDAY_ZH
from travelkb.workflow.verify import DayReport, Report, State, StopReport

LABELS: dict[State, str] = {
    "BLOCKER": "必须改",
    "UNKNOWN": "无法核验",
    "WARNING": "提醒",
    "AMBIGUOUS": "要你选",
    "NOT_FOUND": "未收录",
    "NOT_IN_TEXT": "原文没有",
    "OK": "没问题",
}


def to_markdown(report: Report) -> str:
    parts = [f"# 行程核验报告\n\n{_summary(report)}"]
    parts += [_day(day) for day in report.days]
    if report.warnings:
        parts.append("## 数据可能过时\n\n" + _bullets(report.warnings))
    if report.skipped:
        parts.append("## 没有核验的内容\n\n" + _bullets(report.skipped))
    return "\n\n".join(parts) + "\n"


def _summary(report: Report) -> str:
    total = sum(report.counts.values())
    counted = [f"{LABELS[state]} {n}" for state, n in report.counts.items() if n]
    return f"{len(report.days)} 天 {total} 站：" + "，".join(counted)


def _day(day: DayReport) -> str:
    when = f"{day.date} {WEEKDAY_ZH[day.weekday]}" if day.date else "日期不明"
    lines = [f"## 第 {day.day} 天，{when}", ""]
    if day.note:
        lines += [day.note, ""]
    return "\n".join(lines + [_stop(stop) for stop in day.stops])


def _stop(stop: StopReport) -> str:
    when = "–".join(t for t in (stop.arrive, stop.leave) if t)
    title = " ".join(part for part in (f"**{LABELS[stop.state]}**", when, stop.name) if part)
    if stop.place and stop.place != stop.name:
        title += f"，按「{stop.place}」核验"
    lines = [f"- {title}"] + [f"  - {note}" for note in stop.notes]
    if stop.source_url:
        lines.append(f"  - 来源：{stop.source_url}，{stop.verified_at} 核验")
    return "\n".join(lines)


def _bullets(items: list[str]) -> str:
    return "\n".join(f"- {item}" for item in items)
