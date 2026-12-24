"""核验流程的主体：代码自己去调工具，一站不漏，模型插不了手。

和 Desktop 里的区别：那边由模型决定调不调工具，可能跳过，也可能把用户的话改写了再查；
这边查哪些、按什么顺序查，都写死在代码里，每个名字还要回原文对一遍。

接口：travelkb.workflow.verify
- await verify(draft, text, client, today, start_date=None, choices=None, trace=None) -> Report
  - client：任何有 call_tool 的 MCP 客户端
  - choices：{"1-3": "poi_id"}，第 1 天第 3 站选了哪一处
  - trace：每调一次工具就收到一条记录（工具名、输入、输出、耗时），用来写日志
- Report(days, skipped, warnings, counts)；DayReport(day, date, weekday, note, stops)
- StopReport：key, name, arrive, leave, state, notes, place, poi_id, options, rule_ids,
  source_url, verified_at
  state 从重到轻：BLOCKER 必须改 / UNKNOWN 无法核验 / WARNING 提醒 / OK 没问题；
  还没核到的：AMBIGUOUS 要你选 / NOT_FOUND 未收录 / NOT_IN_TEXT 原文里没有这个名字
"""

import datetime as dt

import pytest

from travelkb.workflow.itinerary import ItineraryDraft
from travelkb.workflow.verify import verify

from .conftest import TODAY, one_day, stop

pytestmark = pytest.mark.anyio


async def check(client, *stops, text=None, **kwargs):
    """核验只有一天的行程，返回那一天的各站。原文默认就是把站名拼起来。"""
    options = {key: kwargs.pop(key) for key in ("date", "weekday") if key in kwargs}
    text = "，".join(s["name"] for s in stops) if text is None else text
    report = await verify(one_day(*stops, **options), text, client, TODAY, **kwargs)
    return report.days[0].stops


def states(stops) -> list[str]:
    return [s.state for s in stops]


# ---- 每一站都有结论 ----


async def test_every_stop_gets_a_state(client):
    stops = await check(
        client,
        stop("示例教堂", "09:00", "10:00"),
        stop("示例博物馆", "10:30"),
        stop("示例堡", "15:00"),
        stop("示例塔", "17:00"),
    )

    assert states(stops) == ["OK", "BLOCKER", "AMBIGUOUS", "NOT_FOUND"]
    assert [s.name for s in stops] == ["示例教堂", "示例博物馆", "示例堡", "示例塔"]


async def test_code_calls_the_tools_itself(client):
    # 先认名字，再核一整天。模型没有机会跳过哪一步
    await check(client, stop("示例教堂", "09:00", "10:00"), stop("示例博物馆", "10:30"))

    assert client.names == ["resolve_poi", "resolve_poi", "check_day_plan"]
    plan = client.calls[-1][1]
    assert plan["date"] == "2026-10-05"
    assert [s["poi_id"] for s in plan["stops"]] == ["demo-church", "demo-museum"]


async def test_verdicts_carry_their_evidence(client):
    # 铁律 4：每个结论带 rule_id、来源、核验日期
    [museum] = await check(client, stop("示例博物馆", "10:30"))

    assert museum.rule_ids == ["r2"]
    assert museum.source_url == "https://example.org/demo-museum"
    assert museum.verified_at == dt.date(2026, 10, 1)


async def test_closed_day_says_when_to_go_instead(client):
    [museum] = await check(client, stop("示例博物馆", "10:30"))

    [note] = museum.notes
    assert "闭馆" in note and "2026-10-06" in note
    assert "find_open_pois" not in note  # 这是给人看的，不该出现工具名


async def test_two_problems_on_one_stop_are_both_kept(client):
    # 和上一站只隔 5 分钟，又待到关门之后：两句都要说
    _, museum = await check(
        client,
        stop("示例教堂", "15:00", "16:00"),
        stop("示例博物馆", "16:05", "18:30"),
        date="10-06",
    )

    assert museum.state == "WARNING"
    assert len(museum.notes) == 2


async def test_worst_problem_decides_the_state(client):
    # 上一站 16:00 才离开，这站 15:30 就到（必须改），同时待过了关门时间（提醒）
    _, museum = await check(
        client,
        stop("示例教堂", "15:00", "16:00"),
        stop("示例博物馆", "15:30", "18:30"),
        date="10-06",
    )

    assert museum.state == "BLOCKER"


@pytest.mark.parametrize("arrive", ["15:00", None], ids=["写了时刻", "没写时刻"])
async def test_unverifiable_stop_is_kept(client, arrive):
    # 铁律 1：拿不准就是无法核验。留在报告里，不删，也不能算「没问题」
    [fort] = await check(client, stop("示例堡免费区", arrive))

    assert fort.state == "UNKNOWN"
    assert "无法核验" in fort.notes[0]


async def test_counts_add_up(client):
    draft = one_day(stop("示例教堂", "09:00"), stop("示例塔"), stop("示例博物馆", "11:00"))
    report = await verify(draft, "示例教堂 示例塔 示例博物馆", client, TODAY)

    assert (report.counts["OK"], report.counts["NOT_FOUND"], report.counts["BLOCKER"]) == (1, 1, 1)
    assert sum(report.counts.values()) == 3


# ---- 同名：问你，不替你选，也不耽误别的站 ----


async def test_same_name_is_left_for_you_to_choose(client):
    fort, church = await check(client, stop("示例堡", "15:00"), stop("示例教堂", "16:30"))

    assert fort.state == "AMBIGUOUS"
    assert [(o.poi_id, o.name) for o in fort.options] == [
        ("demo-fort-free", "示例堡免费区"),
        ("demo-fort-terrace", "示例堡观景台"),
    ]
    assert church.state == "OK"  # 其他站照常核


async def test_your_choice_is_then_verified(client):
    [fort] = await check(client, stop("示例堡", "15:00"), choices={"1-1": "demo-fort-terrace"})

    assert (fort.state, fort.place) == ("OK", "示例堡观景台")


async def test_choice_must_be_one_of_the_options(client):
    with pytest.raises(ValueError, match="demo-church"):
        await check(client, stop("示例堡", "15:00"), choices={"1-1": "demo-church"})


# ---- 模型抄错了：不核，标出来 ----


async def test_name_that_is_not_in_the_text_is_not_verified(client):
    [ghost] = await check(client, stop("示例教堂", "09:00"), text="09:00 去教堂")

    assert ghost.state == "NOT_IN_TEXT"
    assert client.calls == []  # 连查都不查


async def test_rewritten_name_is_caught(client):
    # 2026-11 在 Desktop 里真出过：「布达佩斯的示例馆」被改写成「布达佩斯示例馆」，查到的是另一家
    [museum] = await check(client, stop("布达佩斯示例馆", "11:00"), text="11:00 布达佩斯的示例馆")

    assert museum.state == "NOT_IN_TEXT"


@pytest.mark.parametrize("text", ["**示例教堂**", "示例 教堂", "示例\n教堂"])
async def test_formatting_does_not_count_as_rewriting(client, text):
    [church] = await check(client, stop("示例教堂", "09:00"), text=text)

    assert church.state == "OK"


# ---- 行程没写全：不猜 ----


async def test_stop_without_a_time_only_checks_the_day(client):
    church, museum = await check(client, stop("示例教堂"), stop("示例博物馆"))

    assert states([church, museum]) == ["OK", "BLOCKER"]
    assert "没写几点" in " ".join(church.notes)
    assert [args for name, args in client.calls if name == "is_open"] == [
        {"poi_id": "demo-church", "date": "2026-10-05"},
        {"poi_id": "demo-museum", "date": "2026-10-05"},
    ]


async def test_without_a_date_nothing_is_judged(client):
    church, fort = await check(client, stop("示例教堂", "09:00"), stop("示例堡"), date=None)

    assert states([church, fort]) == ["UNKNOWN", "AMBIGUOUS"]  # 名字还是可以先认
    assert "哪天" in church.notes[0]
    assert set(client.names) == {"resolve_poi"}


async def test_start_date_fills_in_missing_dates(client):
    [museum] = await check(
        client, stop("示例博物馆", "11:00"), date=None, start_date=dt.date(2026, 10, 6)
    )

    assert museum.state == "OK"


async def test_wrong_weekday_is_noted_on_the_day(client):
    draft = one_day(stop("示例教堂", "09:00"), date="10-06", weekday="WED")
    [day] = (await verify(draft, "示例教堂", client, TODAY)).days

    assert (day.date, day.weekday) == (dt.date(2026, 10, 6), "TUE")
    assert "周三" in day.note


async def test_leaving_past_midnight_checks_the_arrival_only(client):
    [church] = await check(client, stop("示例教堂", "17:00", "00:30"))

    assert church.state == "OK"
    assert "离开" in " ".join(church.notes)


# ---- 其他要转达的 ----


async def test_things_that_were_not_checked_are_listed(client):
    draft = one_day(stop("示例教堂", "09:00"), skipped=["午饭", "坐地铁回酒店"])

    assert (await verify(draft, "示例教堂", client, TODAY)).skipped == ["午饭", "坐地铁回酒店"]


async def test_old_data_warning_is_passed_on_once(pois):
    # 数据核验超过 14 天，工具会提醒。同一个景点去两次，只说一遍
    from mcp import Client

    from travelkb.server import build_server

    later = dt.datetime(2026, 10, 30, 8, 0, tzinfo=dt.UTC)
    draft = one_day(stop("示例教堂", "09:00", "10:00"), stop("示例教堂", "16:00"), date="11-02")
    async with Client(build_server(pois, clock=lambda: later)) as client:
        report = await verify(draft, "示例教堂", client, later.date())

    [warning] = report.warnings
    assert "示例教堂" in warning and "2026-10-01" in warning


async def test_city_helps_to_find_the_right_place(client):
    await check(client, stop("示例教堂", "09:00", city="Budapest"))

    assert client.calls[0] == ("resolve_poi", {"query": "示例教堂", "city": "Budapest"})


async def test_unknown_city_is_left_out(client):
    await check(client, stop("示例教堂", "09:00", city=None))

    assert client.calls[0] == ("resolve_poi", {"query": "示例教堂"})


async def test_every_tool_call_is_logged(client):
    log = []
    await check(client, stop("示例教堂", "09:00"), trace=log.append)

    assert [entry["tool"] for entry in log] == ["resolve_poi", "check_day_plan"]
    assert log[0]["input"] == {"query": "示例教堂", "city": "Budapest"}
    assert log[0]["output"]["status"] == "MATCH"
    assert all(entry["ms"] >= 0 for entry in log)


async def test_days_are_checked_separately(client):
    draft = ItineraryDraft.model_validate(
        {
            "days": [
                {"day": 1, "date": "10-05", "weekday": None, "stops": [stop("示例教堂", "09:00")]},
                {
                    "day": 2,
                    "date": "10-06",
                    "weekday": None,
                    "stops": [stop("示例博物馆", "11:00")],
                },
            ],
            "skipped": [],
        }
    )
    report = await verify(draft, "示例教堂 示例博物馆", client, TODAY)

    assert client.names.count("check_day_plan") == 2
    assert [d.stops[0].key for d in report.days] == ["1-1", "2-1"]
