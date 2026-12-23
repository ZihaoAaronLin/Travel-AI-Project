"""把 travelkb 接进 Claude Desktop 的配置文件。命令行入口是 scripts/setup_desktop.py。

Desktop 的配置是一份 JSON，里面可能还有别的 server 和设置。这里只动 mcpServers.travelkb 这一项，
看不懂或写坏了的文件一律不碰，写之前先备份。
"""

import json
import shutil
from pathlib import Path

SERVER_NAME = "travelkb"


def server_entry(uv: str, project: Path) -> dict:
    """Desktop 启动 server 的命令。

    两个路径都要是绝对路径：Desktop 从 Finder 启动，没有终端里的 PATH，工作目录也不是项目目录。
    故意不写 env：TRAVELKB_TODAY 之类只给评测用，留在这里会让 Desktop 一直以为今天是那一天。
    """
    return {
        "command": str(Path(uv).absolute()),
        "args": ["--directory", str(Path(project).absolute()), "run", "travelkb-server"],
    }


def merge_config(config: dict, entry: dict) -> dict:
    """返回新配置：travelkb 整段换新，其他 server 和设置原样保留。"""
    servers = {**config.get("mcpServers", {}), SERVER_NAME: entry}
    return {**config, "mcpServers": servers}


def read_config(path: Path) -> dict:
    """读现有配置。文件不存在或是空的算空配置；写坏了就报出在第几行，由人来修。"""
    if not path.exists():
        return {}
    text = path.read_text(encoding="utf-8")
    if not text.strip():
        return {}
    try:
        config = json.loads(text)
    except json.JSONDecodeError as err:
        raise ValueError(f"{path.name} 第 {err.lineno} 行附近不是合法的 JSON：{err.msg}") from err
    if not isinstance(config, dict) or not isinstance(config.get("mcpServers", {}), dict):
        raise ValueError(f"{path.name} 的结构和预期不一样，没有改动它")
    return config


def write_config(path: Path, config: dict, stamp: str) -> Path | None:
    """写入新配置，返回备份文件的路径；原来没有文件就不用备份，返回 None。"""
    backup = None
    if path.exists():
        backup = path.with_name(f"{path.stem}.backup-{stamp}{path.suffix}")
        shutil.copy2(path, backup)
    # ensure_ascii=False：配置里的中文保持原样，人还能看懂
    path.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return backup
