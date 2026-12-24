"""核验一份现成的行程：贴进来，出一份报告。

    pbpaste | uv run python scripts/audit.py     # 先复制行程，再跑这一行（Mac）
    uv run python scripts/audit.py 行程.txt       # 或者给一个文件

行程只写了「第 1 天」、没写日期的话，加 --start 2026-12-26 告诉它从哪天开始。

把文字抄成表格这一步用本机的 claude 命令，走 Claude 订阅；其余都是代码。
报告和每一步的记录存在 build/audit/，不进 git：里面是你自己的行程。
"""

import argparse
import datetime as dt
import functools
import json
import logging
import sys
from pathlib import Path

import anyio
from mcp import Client

from travelkb.workflow.claude_cli import LlmError, ask_claude
from travelkb.workflow.extract import ExtractError
from travelkb.workflow.report import to_markdown
from travelkb.workflow.run import run_audit
from travelkb.workflow.verify import Report, StopReport

AUDIT_DIR = Path(__file__).resolve().parents[1] / "build" / "audit"


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="核验一份现成的行程")
    parser.add_argument("file", nargs="?", type=Path, help="行程文件；不给就读标准输入")
    parser.add_argument("--start", type=dt.date.fromisoformat, help="第 1 天是哪天，YYYY-MM-DD")
    parser.add_argument("--model", help="用哪个模型抄表格；不给就用 claude 的默认模型")
    args = parser.parse_args(argv)

    text = _read(args.file)
    out = AUDIT_DIR / dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    out.parent.mkdir(parents=True, exist_ok=True)
    print("正在读行程，要等模型抄完……", file=sys.stderr)
    try:
        report = anyio.run(_audit, text, args, out.with_suffix(".jsonl"))
    except (ExtractError, LlmError) as err:
        print(f"✗ {err}", file=sys.stderr)
        return 1

    markdown = to_markdown(report)
    out.with_suffix(".md").write_text(markdown, encoding="utf-8")
    print(markdown)
    print(f"报告存在 {out.with_suffix('.md')}", file=sys.stderr)
    return 0


def _read(file: Path | None) -> str:
    if file is not None:
        return file.read_text(encoding="utf-8")
    if sys.stdin.isatty():
        print("把行程贴进来，贴完另起一行按 Ctrl-D：", file=sys.stderr)
    return sys.stdin.read()


async def _audit(text: str, args, log_path: Path) -> Report:
    from travelkb.server import mcp  # 用到时才 import：import 就会读全部数据

    logging.getLogger("travelkb").setLevel(logging.WARNING)  # 每次调用的日志已经写进 log_path
    llm = functools.partial(ask_claude, model=args.model)
    with log_path.open("w", encoding="utf-8") as log:

        def trace(entry: dict) -> None:
            log.write(json.dumps(entry, ensure_ascii=False) + "\n")

        async with Client(mcp) as client:
            try:
                return await run_audit(
                    text, llm, client, dt.date.today(), _ask, start_date=args.start, trace=trace
                )
            except (ExtractError, LlmError) as err:
                problem = err  # 在 async with 里直接抛会被包成一组异常，外面就接不住了
        raise problem


def _ask(stop: StopReport) -> str | None:
    """在终端里问是哪一处。行程可能是从标准输入贴进来的，所以答案直接从终端读。"""
    try:
        terminal = open("/dev/tty", encoding="utf-8")
    except OSError:
        return None  # 没有终端可问（比如在脚本里跑）：先不选，报告里会标「要你选」
    print(f"\n「{stop.name}」有 {len(stop.options)} 处，去的是哪一处？", file=sys.stderr)
    for number, option in enumerate(stop.options, start=1):
        print(f"  {number}. {option.name}", file=sys.stderr)
    print("输入编号；直接回车先跳过：", end="", file=sys.stderr, flush=True)
    with terminal:
        answer = terminal.readline().strip()
    if not answer.isdigit() or not 1 <= int(answer) <= len(stop.options):
        return None
    return stop.options[int(answer) - 1].poi_id


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
