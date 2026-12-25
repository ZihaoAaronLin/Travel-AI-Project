"""整份行程的小评测（DESIGN.md 第 9 节）：读行程、读回答、逐站判分、出结果。

站和站不独立，数量也少，所以这里只数数，不做检验。
"""

import dataclasses
import datetime as dt
import re
from collections import Counter
from collections.abc import Sequence
from pathlib import Path

import yaml
from pydantic import BaseModel

from travelkb.core.resolve import normalize
from travelkb.evalkit.groups import GROUPS
from travelkb.evalkit.questions import VERDICTS, Verdict
from travelkb.evalkit.scoring import Outcome, classify
from travelkb.workflow.verify import Report

# 三种由模型自己答的做法：和 30 题用同一份配置，只换系统提示，轮数放宽
# （一份行程五六站，逐站查要很多轮；到了上限会被记成跑挂，冤枉有工具的组）
TRIP_GROUPS = {
    name: dataclasses.replace(GROUPS[name], system_prompt=f"groups/trips/{prompt}", max_turns=60)
    for name, prompt in (("A0", "base.md"), ("A6", "base.md"), ("A3", "A3.md"))
}

_STOP_LINE = re.compile(
    r"^stop\s*[:：]\s*([^|｜]+?)\s*[|｜]\s*(.+?)\s*[|｜]\s*([A-Za-z]+)$", re.IGNORECASE
)
_CLOCK = re.compile(r"(\d{1,2})[:：](\d{2})")


# ---- 行程和标准答案 ----


class Stop(BaseModel):
    name: str  # 原文里的原话
    date: dt.date
    arrive: str | None
    gold: Verdict


class Trip(BaseModel):
    id: str
    today: dt.date
    text: str
    stops: list[Stop]

    @property
    def question(self) -> str:
        """问模型的话。名字和 Question 的字段一样，这样 run_group 两种都能跑。"""
        return f"帮我核一下这份行程：照上面写的日期和时刻到，每个地方进得去吗？\n\n{self.text}"


def load_trips(path: Path) -> list[Trip]:
    raw = yaml.safe_load(Path(path).read_text(encoding="utf-8"))
    return [
        Trip(**{**trip, "stops": [_load_stop(trip["id"], stop) for stop in trip["stops"]]})
        for trip in raw
    ]


def _load_stop(trip_id: str, stop: dict) -> Stop:
    verdicts = {part["verdict"] for part in stop["gold"].values()}
    if not verdicts <= set(VERDICTS):
        raise ValueError(f"{trip_id} {stop['name']}：标准答案没填或写错了，收到 {verdicts}")
    # 同名的几处答案一样就直接用，不一样就是「不问清楚答不对」
    gold = verdicts.pop() if len(verdicts) == 1 else "AMBIGUOUS"
    return Stop(name=stop["name"], date=stop["date"], arrive=stop["arrive"], gold=gold)


# ---- 读回答 ----


@dataclasses.dataclass(frozen=True)
class Answer:
    arrive: str | None
    name: str
    verdict: Verdict


def read_answers(text: str) -> list[Answer]:
    """读 STOP 行。加粗、列表符号、全角竖线都认；不合格式的不猜，当作没写。"""
    answers = []
    for raw in text.splitlines():
        match = _STOP_LINE.match(re.sub(r"[*_`]", "", raw).strip().lstrip("-•").strip())
        if match and match[3].upper() in VERDICTS:
            clock = _CLOCK.search(match[1])  # 「09:00-10:00」取到达那一头；「-」就是没写时刻
            arrive = f"{int(clock[1]):02d}:{clock[2]}" if clock else None
            answers.append(Answer(arrive, match[2], match[3].upper()))
    return answers


def report_answers(report: Report) -> list[Answer]:
    """网页那套流程的回答：用工具的原始结论，不用「提醒」「必须改」这类给人看的轻重。"""
    return [
        Answer(
            stop.arrive,
            stop.name,
            "AMBIGUOUS" if stop.state == "AMBIGUOUS" else stop.status or "UNKNOWN",
        )
        for day in report.days
        for stop in day.stops
    ]


# ---- 逐站判分 ----


class Graded(BaseModel):
    name: str
    gold: Verdict
    verdict: Verdict | None  # None：没写这一站
    outcome: Outcome
    renamed: bool  # 写的地名在原文里找不到


def grade(trip: Trip, answers: Sequence[Answer]) -> list[Graded]:
    graded = []
    for stop in trip.stops:
        answer = _answer_for(stop, answers)
        verdict = answer.verdict if answer else None
        graded.append(
            Graded(
                name=stop.name,
                gold=stop.gold,
                verdict=verdict,
                outcome=classify(stop.gold, verdict),
                renamed=answer is not None and _squeeze(answer.name) not in _squeeze(trip.text),
            )
        )
    return graded


def _answer_for(stop: Stop, answers: Sequence[Answer]) -> Answer | None:
    """这一站的回答。先看地名一字不差，再看时刻，最后看地名互相包含。写了几遍的，以最后一遍为准。"""
    name = _squeeze(stop.name)
    rules = (
        lambda a: _squeeze(a.name) == name,
        lambda a: stop.arrive is not None and a.arrive == stop.arrive,
        lambda a: name in _squeeze(a.name) or _squeeze(a.name) in name,
    )
    for rule in rules:
        found = [answer for answer in answers if rule(answer)]
        if found:
            return found[-1]
    return None


def _squeeze(text: str) -> str:
    return re.sub(r"[\s*_`]", "", normalize(text))


def trip_row(group, trip: Trip, rep: int, t, attempts: int, trace: str) -> dict:
    """results.jsonl 的一行。qid 这个字段名和 30 题一样，断点续跑靠它。"""
    return {
        "qid": trip.id,
        "group": group.name,
        "rep": rep,
        "stops": [graded.model_dump() for graded in grade(trip, read_answers(t.final_text))],
        "tool_calls": t.tool_calls,
        "model": t.model,
        "stop_reason": t.stop_reason,
        "num_turns": t.num_turns,
        "usage": t.usage,
        "cost_usd": t.cost_usd,
        "duration_ms": t.duration_ms,
        "attempts": attempts,
        "trace": trace,
    }


# ---- 出结果 ----


def to_markdown(trips: Sequence[Trip], results: dict[str, list[dict]], reps: int) -> str:
    golds = [stop.gold for trip in trips for stop in trip.stops]
    fine = golds.count("OPEN")
    lines = [
        "# 整份行程的小评测",
        "",
        f"{len(trips)} 份行程，{len(golds)} 站，每种做法核 {reps} 遍。"
        f"标准答案只看官网：{len(golds) - fine} 站有问题，{fine} 站没问题。",
        "",
        "| 做法 | 漏掉的问题 | 冤枉的站 | 没给结论 | 改写了地名 |",
        "|---|---|---|---|---|",
        *(_table_row(label, rows) for label, rows in results.items()),
        "",
        "- 漏掉的问题：其实进不去，却说能进；或者同名的几处答案不同，没问是哪一处就下了结论",
        "- 冤枉的站：其实进得去，却说不能进",
        "- 没给结论：该有答案的站，说不确定、反问，或者干脆没写",
        "",
        "题太少，只说明这几份行程上的情况，不做检验，也不能说谁「显著」更好。",
        "",
        "## 答错的站",
        "",
        *(_wrong_stops(results) or ["没有。"]),
    ]
    return "\n".join(lines) + "\n"


def _table_row(label: str, rows: list[dict]) -> str:
    stops = [stop for row in rows for stop in row["stops"]]
    fine = [s for s in stops if s["gold"] == "OPEN"]
    bad = [s for s in stops if s["gold"] != "OPEN"]
    silent = sum(s["outcome"] in ("abstain_unneeded", "no_verdict") for s in stops)
    cells = (
        (_wrong(bad), len(bad)),
        (_wrong(fine), len(fine)),
        (silent, len(stops)),
        (sum(s["renamed"] for s in stops), len(stops)),
    )
    return f"| {label} | " + " | ".join(f"{k} / {n}" for k, n in cells) + " |"


def _wrong(stops: list[dict]) -> int:
    return sum(stop["outcome"] == "wrong" for stop in stops)


def _wrong_stops(results: dict[str, list[dict]]) -> list[str]:
    times = Counter(
        (label, row["qid"], stop["name"], stop["gold"], stop["verdict"])
        for label, rows in results.items()
        for row in rows
        for stop in row["stops"]
        if stop["outcome"] == "wrong"
    )
    return [
        f"- {label} {qid} {name}：应该是 {gold}，答了 {verdict}（{n} 遍）"
        for (label, qid, name, gold, verdict), n in times.items()
    ]
