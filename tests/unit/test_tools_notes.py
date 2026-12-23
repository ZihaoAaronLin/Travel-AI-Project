"""search_notes 工具和 note://{id} 资源（第 3 阶段）。

为什么两个都要：资源由宿主控制，Claude Desktop 里要人手动选中才进上下文，不能指望模型自己去读；
工具由模型决定调用。所以查笔记做成工具，资源只是让人能打开整条笔记。

和硬事实分开：工具描述和返回里都要写明这是个人经验，开放时间一律用 is_open。

接口：
- build_server(pois, ..., notes=[Note, …])：有笔记才注册工具和资源。没有笔记时工具清单和以前一样，
  不给模型一个永远查不到东西的工具
- NOTES_ENV = "TRAVELKB_NOTES_DIR"；notes_from_env(env, default_dir) -> list[Note]
  没设 → 读 default_dir；设成空串 → 关掉（评测用，保证工具清单和评测规则里写的一样）；
  设成别的目录 → 读那里，目录不存在就启动失败
- search_notes(query, city?, poi_id?, category?, limit?) → {total, notes, reminder}
  notes 每条：note_id, title, text, truncated, city, poi_ids, category, source, updated, uri
"""

import datetime as dt

import pytest
from mcp import Client

from travelkb.core.notes import Note
from travelkb.server import NOTES_ENV, build_server, notes_from_env

NOTE_FILE = """\
---
title: 示例笔记
city: null
category: 支付
source: 亲身经历
updated: 2026-08-20
---
只收现金。
"""


def note(note_id, title, body, **overrides) -> Note:
    fields = {
        "city": "Budapest",
        "category": "交通",
        "source": "2026-08 亲身经历",
        "updated": dt.date(2026, 8, 20),
    }
    return Note(id=note_id, title=title, body=body, **{**fields, **overrides})


NOTES = [
    note("metro-ticket", "地铁票要打卡", "票要自己打卡，不打卡会罚款。", poi_ids=["demo-museum"]),
    note("cash-only", "市集只收现金", "小摊只收现金。", category="支付", city=None),
]


@pytest.fixture
async def client(make_poi):
    async with Client(build_server([make_poi()], notes=NOTES), raise_exceptions=True) as c:
        yield c


async def tool_names(server) -> set[str]:
    async with Client(server, raise_exceptions=True) as c:
        return {tool.name for tool in (await c.list_tools()).tools}


def error_text(result) -> str:
    return " ".join(getattr(block, "text", "") for block in result.content)


# ---- 注册 ----


@pytest.mark.anyio
async def test_no_notes_means_no_tool(make_poi):
    assert "search_notes" not in await tool_names(build_server([make_poi()]))


@pytest.mark.anyio
async def test_tool_is_read_only_and_says_what_notes_are_not(client):
    tools = {tool.name: tool for tool in (await client.list_tools()).tools}

    assert tools["search_notes"].annotations.read_only_hint is True
    assert "is_open" in tools["search_notes"].description
    assert "个人经验" in tools["search_notes"].description


# ---- 调用 ----


@pytest.mark.anyio
async def test_search_returns_everything_needed_to_cite_a_note(client):
    result = await client.call_tool("search_notes", {"query": "罚款"})

    assert result.is_error is False
    assert result.structured_content["total"] == 1
    assert result.structured_content["notes"] == [
        {
            "note_id": "metro-ticket",
            "title": "地铁票要打卡",
            "text": "票要自己打卡，不打卡会罚款。",
            "truncated": False,
            "city": "Budapest",
            "poi_ids": ["demo-museum"],
            "category": "交通",
            "source": "2026-08 亲身经历",
            "updated": "2026-08-20",
            "uri": "note://metro-ticket",
        }
    ]
    assert "is_open" in result.structured_content["reminder"]


@pytest.mark.anyio
async def test_filters_and_limit_are_passed_through(client):
    by_poi = await client.call_tool("search_notes", {"query": "现金 打卡", "poi_id": "demo-museum"})
    capped = await client.call_tool("search_notes", {"query": "现金 打卡", "limit": 1})

    assert [n["note_id"] for n in by_poi.structured_content["notes"]] == ["metro-ticket"]
    assert capped.structured_content["total"] == 2
    assert len(capped.structured_content["notes"]) == 1


@pytest.mark.anyio
@pytest.mark.parametrize("arguments", [{"query": "  "}, {"query": "现金", "limit": 0}])
async def test_bad_arguments_are_reported_to_the_model(client, arguments):
    result = await client.call_tool("search_notes", arguments)

    assert result.is_error is True
    assert error_text(result)


# ---- 资源 ----


@pytest.mark.anyio
async def test_whole_note_can_be_opened_as_a_resource(client):
    templates = (await client.list_resource_templates()).resource_templates
    [content] = (await client.read_resource("note://metro-ticket")).contents

    assert [template.uri_template for template in templates] == ["note://{note_id}"]
    assert content.mime_type == "text/markdown"
    assert "# 地铁票要打卡" in content.text
    assert "票要自己打卡" in content.text
    assert "2026-08-20" in content.text


@pytest.mark.anyio
async def test_unknown_note_is_an_error(client):
    with pytest.raises(Exception, match="no-such-note"):
        await client.read_resource("note://no-such-note")


# ---- 环境变量 ----


def test_env_name_is_the_documented_one():
    assert NOTES_ENV == "TRAVELKB_NOTES_DIR"


def test_default_directory_is_used_when_unset(tmp_path):
    (tmp_path / "demo.md").write_text(NOTE_FILE, encoding="utf-8")

    assert [n.id for n in notes_from_env({}, tmp_path)] == ["demo"]


def test_default_directory_may_be_missing(tmp_path):
    assert notes_from_env({}, tmp_path / "notes") == []


def test_empty_value_turns_notes_off(tmp_path):
    (tmp_path / "demo.md").write_text(NOTE_FILE, encoding="utf-8")

    assert notes_from_env({NOTES_ENV: ""}, tmp_path) == []


def test_explicit_directory_must_exist(tmp_path):
    # 路径写错了要在启动时就报出来，不能悄悄变成「没有笔记」
    with pytest.raises(ValueError, match=NOTES_ENV):
        notes_from_env({NOTES_ENV: str(tmp_path / "typo")}, tmp_path)
