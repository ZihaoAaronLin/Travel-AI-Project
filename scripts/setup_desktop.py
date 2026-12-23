"""把 travelkb 接进 Claude Desktop，并检查这台电脑能不能用。换电脑、重装系统之后跑一次就行。

    uv run python scripts/setup_desktop.py           # 接上（会先备份原来的配置）
    uv run python scripts/setup_desktop.py --check   # 只检查，什么都不改

依次做四件事：找到 uv，把 travelkb 写进 Desktop 的配置，按那份配置真的启动一次 server，
报告数据到哪天过期、读到几条笔记。
目前只认 macOS 的配置位置；别的系统用 --config 指定配置文件。
"""

import argparse
import datetime as dt
import shutil
import sys
import tempfile
from pathlib import Path

import anyio
from mcp import Client, StdioServerParameters
from mcp.client.stdio import stdio_client

from travelkb.core.loader import load_pois
from travelkb.core.notes import load_notes
from travelkb.core.validate import days_left
from travelkb.desktop import SERVER_NAME, merge_config, read_config, server_entry, write_config

PROJECT_DIR = Path(__file__).resolve().parents[1]
MAC_CONFIG = Path.home() / "Library/Application Support/Claude/claude_desktop_config.json"
TOOLS = {"resolve_poi", "is_open", "check_day_plan", "find_open_pois"}
START_TIMEOUT_S = 60
EXPIRY_WARNING_DAYS = 21  # 剩不到三周就提醒该重新核验了


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="把 travelkb 接进 Claude Desktop")
    parser.add_argument("--check", action="store_true", help="只检查，不改任何文件")
    parser.add_argument("--config", type=Path, default=MAC_CONFIG, help="Desktop 配置文件的位置")
    args = parser.parse_args(argv)

    try:
        uv = _find_uv()
        entry = server_entry(uv, PROJECT_DIR)
        connected = (
            _check_config(args.config, entry) if args.check else _connect(args.config, entry)
        )
        _start_server_once(entry)
    except (ValueError, FileNotFoundError, RuntimeError) as err:
        print(f"✗ {err}")
        return 1
    _report_data()
    _report_notes()
    _report_claude_cli()
    if not connected:
        print("\n代码没问题，但还没接进 Desktop。去掉 --check 再跑一次就会接上。")
        return 1
    print("\n可以用了。完全退出 Claude Desktop（⌘Q）再打开，工具菜单里应该有 travelkb。")
    return 0


def _find_uv() -> str:
    uv = shutil.which("uv")
    if uv is None:
        raise RuntimeError("找不到 uv。先装 uv，关掉终端重新打开，再跑一次")
    print(f"✓ uv：{uv}")
    return uv


def _check_config(path: Path, entry: dict) -> bool:
    current = read_config(path).get("mcpServers", {}).get(SERVER_NAME)
    if current == entry:
        print("✓ Desktop 配置：已经接好，路径也对")
        return True
    print("✗ Desktop 配置：" + ("还没有 travelkb" if current is None else "travelkb 指向别的位置"))
    return False


def _connect(path: Path, entry: dict) -> bool:
    if not path.parent.is_dir():
        raise RuntimeError(f"找不到 {path.parent}。先装好 Claude Desktop 并打开一次，再跑这个脚本")
    config = read_config(path)
    merged = merge_config(config, entry)
    if merged == config:
        print("✓ Desktop 配置：已经接好，不用改")
        return True
    backup = write_config(path, merged, stamp=dt.datetime.now().strftime("%Y%m%d-%H%M%S"))
    print("✓ Desktop 配置：已写入 travelkb" + (f"，原文件备份在 {backup.name}" if backup else ""))
    return True


def _start_server_once(entry: dict) -> None:
    """按 Desktop 的条件启动：工作目录是 /，PATH 里没有 uv，全靠配置里的绝对路径。"""
    params = StdioServerParameters(**entry, env={"PATH": "/usr/bin:/bin"}, cwd="/")
    # server 的日志先收着：正常时不用看，启动失败时最后几行就是原因
    with tempfile.TemporaryFile("w+", encoding="utf-8") as log:
        try:
            names, status = anyio.run(_ask_server, params, log)
        except Exception as err:  # 失败的原因很多（依赖没装、数据写坏），统一报成一句话加日志
            log.seek(0)
            tail = "\n".join(log.read().splitlines()[-5:])
            raise RuntimeError(f"server 启动失败：{type(err).__name__}\n{tail}") from err
    if not names >= TOOLS or status != "AMBIGUOUS":
        raise RuntimeError(f"server 起来了，但结果不对：工具 {sorted(names)}，美术馆 {status}")
    print(f"✓ server：启动正常，{len(TOOLS)} 个查询工具都在，数据能查")


async def _ask_server(params: StdioServerParameters, log) -> tuple[set[str], str]:
    """列出工具，再查一次「美术馆」：布达佩斯有两家，能查出同名就说明数据读进来了。"""
    with anyio.fail_after(START_TIMEOUT_S):
        async with Client(stdio_client(params, errlog=log)) as client:
            names = {tool.name for tool in (await client.list_tools()).tools}
            found = await client.call_tool("resolve_poi", {"query": "美术馆", "city": "Budapest"})
            return names, found.structured_content["status"]


def _report_data() -> None:
    today = dt.date.today()
    days = [days_left(poi, today) for poi in load_pois(PROJECT_DIR / "data" / "pois")]
    alive = [d for d in days if d is not None and d >= 0]  # None 是官网没写时间的，本来就答不了
    if not alive:
        print("! 数据：全部过期，现在问什么都会答「无法核验」。需要重新核验官网")
        return
    left = max(alive)
    last_day = today + dt.timedelta(days=left)
    mark, hint = ("!", "，快到期了，该重新核验官网") if left <= EXPIRY_WARNING_DAYS else ("✓", "")
    print(
        f"{mark} 数据：{len(alive)} 个景点还在有效期内，最晚用到 {last_day}，还剩 {left} 天{hint}"
    )


def _report_notes() -> None:
    count = len(load_notes(PROJECT_DIR / "notes"))
    print(
        f"✓ 经验笔记：{count} 条" if count else "- 经验笔记：没有。把 notes 文件夹放进项目里就能查"
    )


def _report_claude_cli() -> None:
    found = shutil.which("claude")
    print("✓ claude 命令：有" if found else "- claude 命令：没装。只有跑评测才需要，日常用不到")


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
