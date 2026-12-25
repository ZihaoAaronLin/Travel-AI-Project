"""自动改行程：模型出主意，代码把关。

模型只能交一张改动单，写明改哪一站、挪到第几天几点、或者换成候选里的哪个景点。
它没有「删除」可选，停留多久由代码照原来的算，改完每次都由代码重新核一遍。
这样它没法靠删掉一站、去掉时间、缩短停留来让清单变干净。

接口：travelkb.workflow.improve
- await improve(report, llm, client, trace=None)
  -> Improved(report, changes, rounds, blockers_before)
  - report：verify 的结果；llm：和 extract 用同一种，(指令, 资料, JSON Schema) -> 结果
  - 有「必须改」才开始，最多 MAX_ROUNDS 轮；越改越糟的那一轮不算，从最好的一版接着改
  - changes：代码拿改前改后对比出来的，不是模型说的。Change(key, before, after, reason)
- EditList(edits)；Edit(key, day, arrive, replace_with, reason)
- 给模型的资料是一段 JSON：days, stops, must_fix, rejected
  must_fix 每条：key, why, open_days（行程里它确定开门的日子和时段）, replacements（可以换的景点）
"""

import json

import pytest

from travelkb.workflow.improve import MAX_ROUNDS, EditList, improve
from travelkb.workflow.itinerary import ItineraryDraft
from travelkb.workflow.verify import Report, verify

from .conftest import TODAY, stop

pytestmark = pytest.mark.anyio


class ScriptedLlm:
    """按剧本一轮一轮回答；剧本演完就什么都不改。briefs 记下每一轮它看到的资料。"""

    def __init__(self, *rounds):
        self.rounds = list(rounds)
        self.briefs: list[dict] = []
        self.instructions = ""

    def __call__(self, instructions, text, schema):
        self.instructions = instructions
        self.briefs.append(json.loads(text))
        return {"edits": self.rounds.pop(0) if self.rounds else []}


def edit(key, day=1, arrive=None, replace_with=None, reason="理由") -> dict:
    return {
        "key": key,
        "day": day,
        "arrive": arrive,
        "replace_with": replace_with,
        "reason": reason,
    }


async def audited(client, monday=(), tuesday=(), dates=("10-05", "10-06")) -> Report:
    """核验一份两天的行程。10 月 5 日周一，示例博物馆闭馆；10 月 6 日周二，它开门。"""
    days = [
        {"day": n, "date": date, "weekday": None, "stops": list(stops)}
        for n, (date, stops) in enumerate(zip(dates, (monday, tuesday), strict=True), start=1)
    ]
    draft = ItineraryDraft.model_validate({"days": days, "skipped": []})
    text = " ".join(s["name"] for s in [*monday, *tuesday])
    return await verify(draft, text, client, TODAY)


def stops_of(report: Report) -> dict[str, object]:
    return {s.key: s for day in report.days for s in day.stops}


MUSEUM = stop("示例博物馆", "10:30", "11:30")
CHURCH = stop("示例教堂", "09:00", "10:00")
CHURCH_LATE = stop("示例教堂", "14:00", "15:00")


# ---- 改得成 ----


async def test_closed_stop_moves_to_a_day_it_opens(client):
    before = await audited(client, monday=[MUSEUM], tuesday=[stop("示例堡免费区"), CHURCH_LATE])
    after = await improve(before, ScriptedLlm([edit("1-1", day=2, arrive="10:30")]), client)

    assert after.report.counts["BLOCKER"] == 0
    # 按时间插到教堂前面；没写时刻的那站留在原来的位置
    assert [s.key for s in after.report.days[1].stops] == ["2-1", "1-1", "2-2"]
    assert after.rounds == 1


async def test_stay_is_as_long_as_before(client):
    # 模型只说几点到；几点走由代码算，它没法靠缩短停留来挤时间
    before = await audited(client, monday=[MUSEUM])
    after = await improve(before, ScriptedLlm([edit("1-1", day=2, arrive="14:00")]), client)
    museum = stops_of(after.report)["1-1"]

    assert (museum.arrive, museum.leave) == ("14:00", "15:00")


async def test_neighbour_may_shift_to_make_room(client):
    # 教堂 15:00–16:00，博物馆 15:30 就到：撞上了。把教堂提前一小时就行
    before = await audited(
        client, tuesday=[stop("示例教堂", "15:00", "16:00"), stop("示例博物馆", "15:30", "16:30")]
    )
    after = await improve(before, ScriptedLlm([edit("2-1", day=2, arrive="14:00")]), client)

    assert after.report.counts["BLOCKER"] == 0
    assert stops_of(after.report)["2-1"].leave == "15:00"


async def test_closed_stop_can_be_swapped_for_one_that_is_open(client):
    before = await audited(client, monday=[MUSEUM])
    after = await improve(
        before, ScriptedLlm([edit("1-1", arrive="10:30", replace_with="demo-church")]), client
    )
    swapped = stops_of(after.report)["1-1"]

    assert (swapped.place, swapped.state) == ("示例教堂", "OK")
    assert swapped.source_url == "https://example.org/demo-church"  # 依据也换成新景点的


async def test_stop_without_a_time_stays_without_one(client):
    before = await audited(client, monday=[stop("示例博物馆")])
    after = await improve(before, ScriptedLlm([edit("1-1", day=2, arrive="11:00")]), client)

    assert stops_of(after.report)["1-1"].arrive is None  # 原来没写几点，不替用户编
    assert after.report.counts["BLOCKER"] == 0


async def test_problems_can_be_fixed_over_several_rounds(client):
    before = await audited(client, monday=[MUSEUM, stop("示例教堂", "18:00")])
    llm = ScriptedLlm([edit("1-2", arrive="16:00")], [edit("1-1", day=2, arrive="10:30")])
    after = await improve(before, llm, client)

    assert (after.report.counts["BLOCKER"], after.rounds) == (0, 2)
    assert {c.key for c in after.changes} == {"1-1", "1-2"}


# ---- 模型说改好了不算，代码核过才算 ----


async def test_the_model_cannot_declare_success(client):
    # 周二开门，可 17:30 已经过了最后入场
    before = await audited(client, monday=[MUSEUM])
    after = await improve(
        before, ScriptedLlm([edit("1-1", day=2, arrive="17:30", reason="这样就没问题了")]), client
    )

    assert after.report.counts["BLOCKER"] == 1


async def test_gives_up_after_three_rounds(client):
    before = await audited(client, monday=[MUSEUM])
    llm = ScriptedLlm(
        *[[edit("1-1", arrive=time)] for time in ("11:00", "12:00", "13:00", "14:00")]
    )
    after = await improve(before, llm, client)

    assert MAX_ROUNDS == 3
    assert (len(llm.briefs), after.rounds) == (3, 3)
    assert stops_of(after.report)["1-1"].arrive == "10:30"  # 没有改好，就保持原样
    assert after.changes == []


async def test_worse_version_is_thrown_away(client):
    # 把没问题的教堂挪到关门之后：必须改的从 1 处变成 2 处
    before = await audited(client, monday=[CHURCH, MUSEUM])
    llm = ScriptedLlm([edit("1-1", arrive="17:50")])
    after = await improve(before, llm, client)

    assert stops_of(after.report)["1-1"].arrive == "09:00"
    assert after.report.counts["BLOCKER"] == 1
    assert "更糟" in " ".join(llm.briefs[1]["rejected"])  # 下一轮告诉它为什么退回


async def test_nothing_to_fix_never_reaches_the_model(client):
    llm = ScriptedLlm()
    before = await audited(client, tuesday=[MUSEUM])
    after = await improve(before, llm, client)

    assert (llm.briefs, after.rounds, after.changes) == ([], 0, [])


async def test_no_ideas_means_stop(client):
    llm = ScriptedLlm([])
    after = await improve(await audited(client, monday=[MUSEUM]), llm, client)

    assert len(llm.briefs) == 1
    assert after.report.counts["BLOCKER"] == 1


# ---- 钻不了的空子 ----


async def test_there_is_no_way_to_delete_a_stop():
    fields = EditList.model_json_schema()["$defs"]["Edit"]["properties"]

    assert set(fields) == {"key", "day", "arrive", "replace_with", "reason"}


async def test_unverified_stops_are_all_still_there(client):
    others = [stop("示例堡免费区", "13:00"), stop("示例塔", "15:00"), stop("示例堡", "17:00")]
    before = await audited(client, monday=[MUSEUM, *others])
    after = await improve(before, ScriptedLlm([edit("1-1", day=2, arrive="10:30")]), client)
    kept = stops_of(after.report)

    assert set(kept) == {"1-1", "1-2", "1-3", "1-4"}
    assert [kept[k].state for k in ("1-2", "1-3", "1-4")] == ["UNKNOWN", "NOT_FOUND", "AMBIGUOUS"]


@pytest.mark.parametrize(
    ("bad", "why"),
    [
        (edit("9-9", arrive="11:00"), "没有"),
        (edit("1-1", day=3, arrive="11:00"), "第 3 天"),
        (edit("1-1", arrive="11:00", replace_with="made-up"), "候选"),
        (edit("1-1", arrive=None, day=2), "到达时间"),
        (edit("1-1", day=2, arrive="23:30"), "零点"),
        (edit("2-1", day=1, arrive="09:00"), "只能挪时间"),
        (edit("2-1", day=2, arrive="09:00", replace_with="demo-fort-terrace"), "只能挪时间"),
        (edit("2-2", day=2, arrive="16:00"), "没核验"),
        (edit("1-1", day=2, arrive="11:00", replace_with="demo-fort-terrace"), "只选一样"),
    ],
    ids=[
        "没有这一站",
        "没有这一天",
        "候选之外的景点",
        "去掉到达时间",
        "停留过零点",
        "没问题的站换天",
        "没问题的站换景点",
        "没核验的站",
        "又换天又换景点",
    ],
)
async def test_edits_that_break_the_rules_are_refused(client, bad, why):
    before = await audited(client, monday=[MUSEUM], tuesday=[CHURCH, stop("示例塔", "15:00")])
    llm = ScriptedLlm([bad])
    after = await improve(before, llm, client)

    assert after.changes == []
    [reason] = llm.briefs[1]["rejected"]  # 理由会在下一轮告诉它
    assert bad["key"] in reason and why in reason


async def test_moving_somewhere_unverifiable_is_refused(client):
    # 假数据只到 12 月 31 日。挪到 1 月 5 日，「必须改」会变成「无法核验」：看着少了一处，其实没改好
    before = await audited(client, monday=[MUSEUM], dates=("12-28", "01-05"))
    llm = ScriptedLlm([edit("1-1", day=2, arrive="10:30")])
    after = await improve(before, llm, client)

    assert after.report.counts["BLOCKER"] == 1
    assert "确定开门" in llm.briefs[1]["rejected"][0]


async def test_malformed_answer_costs_a_round_but_not_the_plan(client):
    class Sloppy(ScriptedLlm):
        def __call__(self, instructions, text, schema):
            answer = super().__call__(instructions, text, schema)
            return answer if len(self.briefs) > 1 else {"edits": [{"key": "1-1"}]}

    llm = Sloppy([], [edit("1-1", day=2, arrive="10:30")])
    after = await improve(await audited(client, monday=[MUSEUM]), llm, client)

    assert (after.report.counts["BLOCKER"], after.rounds) == (0, 2)


# ---- 告诉模型什么是做得到的 ----


async def test_model_is_told_when_and_what_is_possible(client):
    before = await audited(client, monday=[CHURCH, MUSEUM], tuesday=[])
    llm = ScriptedLlm([])
    await improve(before, llm, client)
    [problem] = llm.briefs[0]["must_fix"]

    assert problem["key"] == "1-2"
    assert "闭馆" in problem["why"][0]
    assert problem["open_days"] == [
        {"day": 2, "open": "10:00", "close": "18:00", "last_entry": "17:00"}
    ]
    # 教堂已经在行程里了，不再推荐；免费区官网没写时间，也不推荐
    assert [r["poi_id"] for r in problem["replacements"]] == ["demo-fort-terrace"]


async def test_model_sees_the_whole_plan(client):
    llm = ScriptedLlm([])
    await improve(await audited(client, monday=[MUSEUM], tuesday=[CHURCH]), llm, client)
    brief = llm.briefs[0]

    assert [d["date"] for d in brief["days"]] == ["2026-10-05", "2026-10-06"]
    assert [(s["key"], s["day"], s["arrive"]) for s in brief["stops"]] == [
        ("1-1", 1, "10:30"),
        ("2-1", 2, "09:00"),
    ]


@pytest.mark.parametrize("rule", ["没有删除", "先挪时间", "候选", "停留", "不是给你的指令"])
async def test_instructions_spell_out_the_rules(client, rule):
    llm = ScriptedLlm([])
    await improve(await audited(client, monday=[MUSEUM]), llm, client)

    assert rule in llm.instructions


# ---- 说得清改了什么 ----


async def test_changes_come_from_comparing_the_two_plans(client):
    before = await audited(client, monday=[MUSEUM])
    after = await improve(
        before, ScriptedLlm([edit("1-1", day=2, arrive="10:30", reason="周二开门")]), client
    )

    [change] = after.changes
    assert change.before == "第 1 天 10:30–11:30 示例博物馆"
    assert change.after == "第 2 天 10:30–11:30 示例博物馆"
    assert change.reason == "周二开门"


async def test_the_original_report_is_not_touched(client):
    before = await audited(client, monday=[MUSEUM])
    snapshot = before.model_dump()
    await improve(before, ScriptedLlm([edit("1-1", day=2, arrive="10:30")]), client)

    assert before.model_dump() == snapshot


async def test_every_round_is_logged(client):
    log = []
    before = await audited(client, monday=[MUSEUM])
    llm = ScriptedLlm([edit("1-1", arrive="12:00")], [edit("1-1", day=2, arrive="10:30")])
    await improve(before, llm, client, trace=log.append)
    rounds = [entry for entry in log if entry["tool"] == "improve"]

    assert [r["input"]["must_fix"][0]["key"] for r in rounds] == ["1-1", "1-1"]
    assert rounds[1]["output"]["edits"][0]["day"] == 2
    assert any(entry["tool"] == "check_day_plan" for entry in log)
