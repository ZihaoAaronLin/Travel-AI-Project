"""把核验结果写成给人看的 Markdown。"""

from travelkb.core.models import WEEKDAY_ZH
from travelkb.workflow.improve import Change, Improved
from travelkb.workflow.verify import Report, State, StopReport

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
    return _join(["# 行程核验报告", _summary(report), *_days(report, "##"), *_appendix(report)])


def improved_to_markdown(improved: Improved) -> str:
    parts = ["# 改过的行程", _outcome(improved)]
    if improved.changes:
        parts += ["## 改了什么", "\n".join(_change(change) for change in improved.changes)]
    report = improved.report
    parts += ["## 核验结果", _summary(report), *_days(report, "###"), *_appendix(report)]
    return _join(parts)


def _join(parts: list[str]) -> str:
    return "\n\n".join(parts) + "\n"


def _outcome(improved: Improved) -> str:
    total, left = improved.blockers_before, improved.report.counts["BLOCKER"]
    if left == 0:
        return f"原来有 {total} 处必须改，都改好了。"
    if left == total:
        return f"原来有 {total} 处必须改，试了 {improved.rounds} 轮，一处都没改成，留给你定。"
    return f"原来有 {total} 处必须改，改好 {total - left} 处，还剩 {left} 处没改成，留给你定。"


def _change(change: Change) -> str:
    return f"- {change.before}，改成{change.after}\n  - 模型写的理由：{change.reason}"


def _appendix(report: Report) -> list[str]:
    parts = []
    if report.warnings:
        parts += ["## 数据可能过时", _bullets(report.warnings)]
    if report.skipped:
        parts += ["## 没有核验的内容", _bullets(report.skipped)]
    return parts


def _summary(report: Report) -> str:
    total = sum(report.counts.values())
    counted = [f"{LABELS[state]} {n}" for state, n in report.counts.items() if n]
    return f"{len(report.days)} 天 {total} 站：" + "，".join(counted)


def _days(report: Report, level: str) -> list[str]:
    parts = []
    for day in report.days:
        when = f"{day.date} {WEEKDAY_ZH[day.weekday]}" if day.date else "日期不明"
        parts.append(f"{level} 第 {day.day} 天，{when}")
        if day.note:
            parts.append(day.note)
        parts.append("\n".join(_stop(stop) for stop in day.stops) or "这一天没有要核验的景点。")
    return parts


def _stop(stop: StopReport) -> str:
    title = " ".join(p for p in (f"**{LABELS[stop.state]}**", stop.when, stop.name) if p)
    if stop.place and stop.place != stop.name:
        title += f"，按「{stop.place}」核验"
    lines = [f"- {title}"] + [f"  - {note}" for note in stop.notes]
    if stop.source_url:
        lines.append(f"  - 来源：{stop.source_url}，{stop.verified_at} 核验")
    return "\n".join(lines)


def _bullets(items: list[str]) -> str:
    return "\n".join(f"- {item}" for item in items)
