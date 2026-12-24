"""做第 5 阶段时发现的三处工具问题，Desktop 里也会碰到。"""

import datetime as dt

import pytest
from mcp import Client

from travelkb.server import build_server

NOW = dt.datetime(2026, 10, 2, 8, 0, tzinfo=dt.UTC)


@pytest.fixture
async def client(make_poi):
    server = build_server([make_poi()], clock=lambda: NOW, city_names={"Budapest": ["布达佩斯"]})
    async with Client(server) as c:
        yield c


@pytest.mark.anyio
async def test_day_plan_verdicts_carry_rule_ids(client):
    # 铁律 4：每个结论都带 rule_id、来源、核验日期。is_open 有，check_day_plan 一直漏了 rule_id
    stops = [{"poi_id": "demo-museum", "arrive": "11:00"}]
    result = await client.call_tool("check_day_plan", {"date": "2026-10-05", "stops": stops})

    assert result.structured_content["stops"][0]["rule_ids"] == ["r2"]


@pytest.mark.anyio
async def test_day_plan_does_not_ask_for_the_impossible(client):
    # 原来写「直到 ok 为 true」。有无法核验的站时 ok 永远是 false，模型可能会删掉那一站来凑
    tools = {tool.name: tool for tool in (await client.list_tools()).tools}
    text = tools["check_day_plan"].description

    assert "ok 为 true" not in text
    assert "直到没有 BLOCKER" in text


@pytest.mark.anyio
@pytest.mark.parametrize("city", ["Budapest", "布达佩斯"])
async def test_city_may_be_written_in_chinese(client, city):
    # 原来写「布达佩斯」会答 NOT_FOUND，等于告诉用户「没收录」，其实收录了
    result = await client.call_tool("resolve_poi", {"query": "示例馆", "city": city})

    assert result.structured_content["status"] == "MATCH"
