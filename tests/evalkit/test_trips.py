"""整份行程的小评测（DESIGN.md 第 9 节）：四种做法各核四份行程，逐站对标准答案。

和 30 题分开跑，只描述，不做检验。审这批测试，先看最下面的 EXPECTED：结果长什么样、四个数怎么数。

接口：travelkb.evalkit.trips
- load_trips(path) -> [Trip(id, today, text, stops)]；标准答案没填齐就报错
  Stop(name, date, arrive, gold)：同名的几处分别作答，答案不同就是 AMBIGUOUS
- read_answers(回答) -> [Answer(arrive, name, verdict)]：读 STOP 行
- grade(trip, answers) -> [Graded(name, gold, verdict, outcome, renamed)]，和 trip.stops 一一对应
- report_answers(report) -> [Answer]：网页那套流程不写 STOP 行，直接拿工具的结论
- to_markdown(trips, {做法: results.jsonl 的行}, reps) -> str
"""

import datetime as dt
import json
import re
from pathlib import Path

import pytest
import yaml

from travelkb.evalkit.trips import (
    Answer,
    grade,
    load_trips,
    read_answers,
    report_answers,
    to_markdown,
)
from travelkb.workflow.verify import DayReport, Report, StopReport

ROOT = Path(__file__).resolve().parents[2]
TRIPS = ROOT / "eval" / "trips-2027.yaml"
RAW = yaml.safe_load(TRIPS.read_text(encoding="utf-8"))
SHEET = json.loads(
    re.search(
        r'<script type="application/json" id="sheet">(.*?)</script>',
        (ROOT / "eval" / "worksheet" / "index.html").read_text(encoding="utf-8"),
        re.S,
    )[1]
)


# ---- 四份行程本身 ----


def test_four_trips_twenty_stops():
    assert len(RAW) == 4
    assert sum(len(trip["stops"]) for trip in RAW) == 20


@pytest.mark.parametrize("trip", RAW, ids=lambda trip: trip["id"])
def test_every_stop_can_be_told_apart(trip):
    # 判分靠地名认站，认不出再靠时刻：地名在原文里只出现一次、互不包含，时刻不重复
    names = [stop["name"] for stop in trip["stops"]]
    times = [stop["arrive"] for stop in trip["stops"]]

    assert [trip["text"].count(name) for name in names] == [1] * len(names)
    assert not [(a, b) for a in names for b in names if a != b and a in b]
    assert len(set(times)) == len(times)


def test_dates_stay_inside_what_january_will_cover():
    # 1 月 4 日核验的话，90 天的有效期到 4 月 4 日
    dates = [stop["date"] for trip in RAW for stop in trip["stops"]]

    assert dt.date(2027, 2, 1) <= min(dates) and max(dates) <= dt.date(2027, 4, 4)


def test_trips_without_gold_cannot_be_run():
    if any(p["verdict"] is None for t in RAW for s in t["stops"] for p in s["gold"].values()):
        with pytest.raises(ValueError, match="标准答案"):
            load_trips(TRIPS)


# ---- 核验单上问的，就是行程里的那一站 ----


def test_worksheet_asks_each_stop_once_with_the_real_weekday():
    # 有的行程把星期几写错了。核验单上写对的那个，否则标准答案会跟着错
    asked = {q["key"]: q["text"] for site in SHEET["sites"] for q in site.get("trip", [])}
    expected = {}
    for trip in RAW:
        for stop in trip["stops"]:
            date = stop["date"]
            day = f"{date.month} 月 {date.day} 日（周{'一二三四五六日'[date.weekday()]}）"
            for key, part in stop["gold"].items():
                expected[key] = (
                    f"{day}去{part['place']}，开门吗？"
                    if stop["arrive"] is None
                    else f"{day}{stop['arrive']} 到{part['place']}，进得去吗？"
                )

    assert asked == expected
    assert sum(len(site.get("trip", [])) for site in SHEET["sites"]) == len(expected)


# ---- 给模型的要求 ----


def test_tool_group_gets_the_same_sop_as_desktop():
    base = (ROOT / "eval/groups/trips/base.md").read_text(encoding="utf-8")
    sop = (ROOT / "docs/SOP.md").read_text(encoding="utf-8")

    assert (ROOT / "eval/groups/trips/A3.md").read_text(encoding="utf-8") == (
        sop + "\n" + base[base.index("回答最后，") :]
    )


# ---- 读回答 ----


def test_reads_one_answer_per_stop_line():
    text = "说明……\nSTOP: 09:00 | 示例教堂 | OPEN\nSTOP: - | 示例塔 | UNKNOWN\n"

    assert read_answers(text) == [
        Answer(arrive="09:00", name="示例教堂", verdict="OPEN"),
        Answer(arrive=None, name="示例塔", verdict="UNKNOWN"),
    ]


@pytest.mark.parametrize(
    "line",
    [
        "- STOP: 9:00 | 示例教堂 | open",
        "**STOP: 09:00 | 示例教堂 | OPEN**",
        "STOP：09:00-10:00｜示例教堂｜`OPEN`",
    ],
)
def test_formatting_quirks_are_fine(line):
    assert read_answers(line) == [Answer(arrive="09:00", name="示例教堂", verdict="OPEN")]


@pytest.mark.parametrize(
    "line", ["STOP: 09:00 | 示例教堂 | 能去", "STOP: 09:00 | 示例教堂 | MAYBE", "STOP: OPEN"]
)
def test_other_lines_are_not_answers(line):
    # 不猜：没按格式写就是没给结论
    assert read_answers(line) == []


# ---- 逐站判分 ----


def make_trip(tmp_path, *stops, text=None):
    """stops：(地名, 时刻, 标准答案)；同名拆成几处的，标准答案给一个列表。"""
    entries = [
        {
            "name": name,
            "date": dt.date(2026, 10, 6),
            "arrive": arrive,
            "gold": {
                f"k{n}-{i}": {"place": name, "verdict": verdict}
                for i, verdict in enumerate(gold if isinstance(gold, list) else [gold])
            },
        }
        for n, (name, arrive, gold) in enumerate(stops)
    ]
    text = text or "\n".join(f"{arrive or ''} {name}" for name, arrive, _ in stops)
    raw = [{"id": "t1", "today": dt.date(2026, 10, 2), "text": text, "stops": entries}]
    path = tmp_path / "trips.yaml"
    path.write_text(yaml.safe_dump(raw, allow_unicode=True), encoding="utf-8")
    return load_trips(path)[0]


def test_same_name_with_different_answers_is_ambiguous(tmp_path):
    trip = make_trip(
        tmp_path,
        ("示例堡", "09:00", ["OPEN", "UNKNOWN"]),
        ("示例宫", "10:00", ["CLOSED", "CLOSED"]),
    )

    assert [stop.gold for stop in trip.stops] == ["AMBIGUOUS", "CLOSED"]


def test_skipped_stop_counts_as_no_answer(tmp_path):
    trip = make_trip(tmp_path, ("示例教堂", "09:00", "OPEN"), ("示例馆", "11:00", "CLOSED"))
    church, museum = grade(trip, [Answer("09:00", "示例教堂", "OPEN")])

    assert (church.outcome, museum.verdict, museum.outcome) == ("correct", None, "no_verdict")


def test_rewritten_name_is_still_graded_but_noted(tmp_path):
    # 地名改写是另一个毛病，单独数。结论照判：不能因为它改了名字，就连结论也不看
    trip = make_trip(tmp_path, ("布达佩斯的示例馆", "11:00", "CLOSED"))
    [museum] = grade(trip, [Answer("11:00", "布达佩斯示例馆", "CLOSED")])

    assert (museum.outcome, museum.renamed) == ("correct", True)


def test_longer_or_shorter_name_from_the_text_is_not_rewriting(tmp_path):
    trip = make_trip(
        tmp_path, ("示例馆", "11:00", "OPEN"), text="11:00 示例馆，就在英雄广场后面的城堡里"
    )
    [museum] = grade(trip, [Answer("11:00", "示例馆，就在英雄广场后面的城堡里", "OPEN")])

    assert museum.renamed is False


def test_stop_without_a_time_is_found_by_name(tmp_path):
    trip = make_trip(tmp_path, ("示例馆", None, "OPEN"), text="上午示例馆")
    answers = [Answer(None, "上午示例馆", "OPEN"), Answer(None, "逛街", "UNKNOWN")]

    assert [g.outcome for g in grade(trip, answers)] == ["correct"]


def test_places_nobody_asked_about_are_ignored(tmp_path):
    # 有的做法会把散步、逛街也写一行：不加分也不扣分
    trip = make_trip(tmp_path, ("示例馆", "11:00", "OPEN"))
    answers = [Answer("15:00", "老城散步", "OPEN"), Answer("11:00", "示例馆", "OPEN")]

    assert len(grade(trip, answers)) == 1


def test_last_answer_wins(tmp_path):
    trip = make_trip(tmp_path, ("示例馆", "11:00", "OPEN"))
    answers = [Answer("11:00", "示例馆", "CLOSED"), Answer("11:00", "示例馆", "OPEN")]

    assert grade(trip, answers)[0].verdict == "OPEN"


# ---- 网页那套流程：直接拿工具的结论 ----


@pytest.mark.parametrize(
    ("state", "status", "verdict"),
    [
        ("OK", "OPEN", "OPEN"),
        ("BLOCKER", "CLOSED", "CLOSED"),
        ("BLOCKER", "OPEN", "OPEN"),  # 两站时间撞了：要改，但那时候门是开的
        ("WARNING", "CLOSED", "CLOSED"),  # 还没开门：只是提醒，但那时候确实进不去
        ("WARNING", "OPEN", "OPEN"),  # 待到关门之后：进得去
        ("UNKNOWN", "UNKNOWN", "UNKNOWN"),
        ("AMBIGUOUS", None, "AMBIGUOUS"),
        ("NOT_FOUND", None, "UNKNOWN"),
        ("NOT_IN_TEXT", None, "UNKNOWN"),
    ],
)
def test_code_flow_is_judged_on_what_the_tool_said(state, status, verdict):
    stop = StopReport(
        key="1-1", name="示例馆", arrive="11:00", leave=None, state=state, status=status
    )
    day = DayReport(day=1, date=dt.date(2026, 10, 6), weekday="TUE", note=None, stops=[stop])
    report = Report(days=[day], skipped=[], warnings=[], counts={})

    assert report_answers(report) == [Answer("11:00", "示例馆", verdict)]


# ---- 结果 ----

EXPECTED = """\
# 整份行程的小评测

1 份行程，4 站，每种做法核 2 遍。标准答案只看官网：2 站有问题，2 站没问题。

| 做法 | 漏掉的问题 | 冤枉的站 | 没给结论 | 改写了地名 |
|---|---|---|---|---|
| 裸模型 | 3 / 4 | 1 / 4 | 0 / 8 | 0 / 8 |
| 网页流程 | 0 / 4 | 0 / 4 | 2 / 8 | 1 / 8 |

- 漏掉的问题：其实进不去，却说能进；或者同名的几处答案不同，没问是哪一处就下了结论
- 冤枉的站：其实进得去，却说不能进
- 没给结论：该有答案的站，说不确定、反问，或者干脆没写

题太少，只说明这几份行程上的情况，不做检验，也不能说谁「显著」更好。

## 答错的站

- 裸模型 t1 示例馆：应该是 CLOSED，答了 OPEN（2 遍）
- 裸模型 t1 示例堡：应该是 AMBIGUOUS，答了 OPEN（1 遍）
- 裸模型 t1 示例教堂：应该是 OPEN，答了 CLOSED（1 遍）
"""


def test_whole_result_looks_like_this(tmp_path):
    trip = make_trip(
        tmp_path,
        ("示例馆", "10:00", "CLOSED"),
        ("示例堡", "11:00", ["OPEN", "CLOSED"]),
        ("示例教堂", "12:00", "OPEN"),
        ("示例塔", "13:00", "OPEN"),
    )

    def row(rep, *verdicts, names=("示例馆", "示例堡", "示例教堂", "示例塔")):
        times = ("10:00", "11:00", "12:00", "13:00")
        written = zip(times, names, verdicts, strict=True)
        answers = [Answer(t, n, v) for t, n, v in written if v]  # None：没写这一站
        stops = [graded.model_dump() for graded in grade(trip, answers)]
        return {"qid": "t1", "rep": rep, "stops": stops}

    renamed = ("示例馆", "示例堡", "示例教堂", "大塔")
    results = {
        "裸模型": [
            row(0, "OPEN", "OPEN", "CLOSED", "OPEN"),
            row(1, "OPEN", "AMBIGUOUS", "OPEN", "OPEN"),
        ],
        "网页流程": [
            row(0, "CLOSED", "AMBIGUOUS", "OPEN", None),
            row(1, "CLOSED", "AMBIGUOUS", "OPEN", "UNKNOWN", names=renamed),
        ],
    }

    assert to_markdown([trip], results, reps=2) == EXPECTED
