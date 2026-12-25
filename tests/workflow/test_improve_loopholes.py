"""放行 test_improve.py 之后又想到的两个空子：让「必须改」变少，但其实没改好。"""

import pytest
from mcp import Client

from travelkb.server import build_server
from travelkb.workflow.improve import improve

from .conftest import EVERY_DAY, NOW, fake_poi, stop
from .test_improve import MUSEUM, ScriptedLlm, audited, edit, stops_of

pytestmark = pytest.mark.anyio


async def test_two_edits_for_one_stop_are_refused(client):
    # 单看每条都守规矩：先换成周一开门的，再换到周二。合起来就绕过了「两样只选一样」，
    # 换上的那家周二开不开，根本没查过
    before = await audited(client, monday=[MUSEUM])
    llm = ScriptedLlm(
        [
            edit("1-1", arrive="10:30", replace_with="demo-church"),
            edit("1-1", day=2, arrive="10:30"),
        ]
    )
    after = await improve(before, llm, client)

    assert after.changes == []
    assert "两条" in " ".join(llm.briefs[1]["rejected"])


async def test_dodging_into_hours_nobody_wrote_down_is_undone(pois):
    # 官网只写了 9 点到 19 点。挪到 20 点，「必须改」会变成「无法核验」：看着少了一处，其实没改好
    terrace = fake_poi(
        "demo-deck",
        "示例露台",
        [
            {
                "id": "r1",
                "days": EVERY_DAY,
                "open": "09:00",
                "close": "19:00",
                "outside_hours": "UNKNOWN",
            }
        ],
    )
    async with Client(build_server([*pois, terrace], clock=lambda: NOW)) as client:
        before = await audited(
            client, tuesday=[stop("示例教堂", "15:00", "16:00"), stop("示例露台", "15:30")]
        )
        llm = ScriptedLlm([edit("2-2", day=2, arrive="20:00")])
        after = await improve(before, llm, client)

    assert (before.counts["BLOCKER"], after.report.counts["BLOCKER"]) == (1, 1)
    assert stops_of(after.report)["2-2"].arrive == "15:30"
    assert "没法核验" in " ".join(llm.briefs[1]["rejected"])
