"""把 travelkb 接进 Claude Desktop 的配置（scripts/setup_desktop.py 用）。

为什么不让人手改 JSON：少一个逗号 Desktop 就报错，还可能弄坏别的 server 的配置。

接口：travelkb.desktop
- server_entry(uv, project) -> dict：Desktop 启动 server 的那一段配置
- merge_config(config, entry) -> dict：返回新配置，只换 mcpServers.travelkb，其他原样保留
- read_config(path) -> dict：文件不存在或是空的 → {}；JSON 写坏了 → ValueError，说清在第几行
- write_config(path, config, stamp) -> Path | None：原文件存在就先备份，返回备份的路径
"""

import json
from pathlib import Path

import pytest

from travelkb.desktop import merge_config, read_config, server_entry, write_config

ENTRY = {"command": "/opt/uv", "args": ["--directory", "/p", "run", "travelkb-server"]}


# ---- 启动命令 ----


def test_entry_starts_the_installed_server():
    entry = server_entry("/Users/me/.local/bin/uv", Path("/Users/me/travel-kb"))

    assert entry == {
        "command": "/Users/me/.local/bin/uv",
        "args": ["--directory", "/Users/me/travel-kb", "run", "travelkb-server"],
    }


def test_entry_always_uses_absolute_paths(monkeypatch, tmp_path):
    # Desktop 从 Finder 启动：没有终端里的 PATH，工作目录也不是项目目录，相对路径一定找不到
    monkeypatch.chdir(tmp_path)

    entry = server_entry("bin/uv", Path("travel-kb"))

    assert entry["command"] == str(tmp_path / "bin/uv")
    assert entry["args"][1] == str(tmp_path / "travel-kb")


# ---- 合并 ----


def test_merge_into_empty_config():
    assert merge_config({}, ENTRY) == {"mcpServers": {"travelkb": ENTRY}}


def test_merge_keeps_everything_else():
    config = {"theme": "dark", "mcpServers": {"notes": {"command": "node", "args": ["a.js"]}}}

    merged = merge_config(config, ENTRY)

    assert merged == {
        "theme": "dark",
        "mcpServers": {"notes": {"command": "node", "args": ["a.js"]}, "travelkb": ENTRY},
    }


def test_merge_replaces_the_old_entry_completely():
    # 旧电脑的路径、评测时留下的 TRAVELKB_TODAY 都不能残留：
    # 「今天」被钉在过去，Desktop 会一直按那一天回答
    old = {"command": "/old/uv", "args": ["x"], "env": {"TRAVELKB_TODAY": "2026-10-10"}}

    merged = merge_config({"mcpServers": {"travelkb": old}}, ENTRY)

    assert merged["mcpServers"]["travelkb"] == ENTRY


def test_merge_does_not_change_its_input():
    config = {"mcpServers": {"notes": {"command": "node"}}}

    merge_config(config, ENTRY)

    assert config == {"mcpServers": {"notes": {"command": "node"}}}


# ---- 读 ----


@pytest.mark.parametrize("content", [None, "", "  \n"])
def test_missing_or_blank_file_is_an_empty_config(tmp_path, content):
    path = tmp_path / "config.json"
    if content is not None:
        path.write_text(content, encoding="utf-8")

    assert read_config(path) == {}


def test_broken_json_says_where_and_leaves_the_file_alone(tmp_path):
    path = tmp_path / "config.json"
    broken = '{\n  "mcpServers": {\n    "notes": {}\n    "other": {}\n  }\n}\n'  # 第 4 行前少逗号
    path.write_text(broken, encoding="utf-8")

    with pytest.raises(ValueError, match="第 4 行"):
        read_config(path)
    assert path.read_text(encoding="utf-8") == broken


@pytest.mark.parametrize("content", ["[]", '{"mcpServers": []}'])
def test_unexpected_shape_is_refused(tmp_path, content):
    # 看不懂的结构不硬合并，免得把别人的配置改没了
    path = tmp_path / "config.json"
    path.write_text(content, encoding="utf-8")

    with pytest.raises(ValueError, match="config.json"):
        read_config(path)


# ---- 写 ----


def test_write_backs_up_the_original_first(tmp_path):
    path = tmp_path / "claude_desktop_config.json"
    path.write_text('{"theme":"dark"}', encoding="utf-8")

    backup = write_config(path, {"theme": "dark", "说明": "中文"}, stamp="20270104-0900")

    assert backup is not None and backup != path
    assert backup.read_text(encoding="utf-8") == '{"theme":"dark"}'  # 一字不差的原文件
    assert json.loads(path.read_text(encoding="utf-8")) == {"theme": "dark", "说明": "中文"}
    assert "中文" in path.read_text(encoding="utf-8")  # 不转成 \uXXXX，人还能看懂


def test_write_a_new_file_needs_no_backup(tmp_path):
    path = tmp_path / "claude_desktop_config.json"

    assert write_config(path, {"mcpServers": {}}, stamp="20270104-0900") is None
    assert read_config(path) == {"mcpServers": {}}
    assert [p.name for p in tmp_path.iterdir()] == ["claude_desktop_config.json"]
