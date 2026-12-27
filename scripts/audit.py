"""核验一份现成的行程：贴进来，出一份报告。

    pbpaste | uv run python scripts/audit.py     # 先复制行程，再跑这一行（Mac）
    uv run python scripts/audit.py 行程.txt       # 或者给一个文件

行程只写了「第 1 天」、没写日期，或者想换个日期核，加 --start 2026-12-26 告诉它从哪天开始：
整份行程跟着挪，行程里写的日期不再算数。
核出「必须改」的，会问要不要让模型试着改；改完还是由代码重新核一遍。

抄表格和出主意这两步用本机的 claude 命令，走 Claude 订阅；其余都是代码。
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
from travelkb.workflow.improve import improve
from travelkb.workflow.report import improved_to_markdown, to_markdown
from travelkb.workflow.run import run_audit
from travelkb.workflow.verify import StopReport

AUDIT_DIR = Path(__file__).resolve().parents[1] / "build" / "audit"
MODEL_STEPS = {"extract": "抄完了", "improve": "交了一张改动单"}  # 只有这两步用模型


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="核验一份现成的行程")
    parser.add_argument("file", nargs="?", type=Path, help="行程文件；不给就读标准输入")
    parser.add_argument(
        "--start", type=dt.date.fromisoformat, help="第 1 天改从哪天开始，YYYY-MM-DD"
    )
    parser.add_argument("--model", help="用哪个模型抄表格；不给就用 claude 的默认模型")
    args = parser.parse_args(argv)

    text = _read(args.file)
    out = AUDIT_DIR / dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    out.parent.mkdir(parents=True, exist_ok=True)
    try:
        anyio.run(_audit, text, args, out)
    except (ExtractError, LlmError) as err:
        print(f"✗ {err}", file=sys.stderr)
        return 1
    _say(f"报告和每一步的记录都在 {AUDIT_DIR}，文件名以 {out.name} 开头")
    return 0


def _read(file: Path | None) -> str:
    if file is not None:
        return file.read_text(encoding="utf-8")
    if sys.stdin.isatty():
        print("把行程贴进来，贴完另起一行按 Ctrl-D：", file=sys.stderr)
    return sys.stdin.read()


async def _audit(text: str, args: argparse.Namespace, out: Path) -> None:
    from travelkb.server import mcp  # 用到时才 import：import 就会读全部数据

    logging.getLogger("travelkb").setLevel(logging.WARNING)  # 每次调用的日志已经写进 .jsonl
    llm = functools.partial(ask_claude, model=args.model)
    with out.with_suffix(".jsonl").open("w", encoding="utf-8") as log:

        def trace(entry: dict) -> None:
            log.write(json.dumps(entry, ensure_ascii=False) + "\n")
            if entry["tool"] in MODEL_STEPS:
                _say(f"（{MODEL_STEPS[entry['tool']]}，等了模型 {entry['ms'] / 1000:.0f} 秒）")

        async with Client(mcp) as client:
            try:
                await _audit_and_improve(text, args.start, llm, client, trace, out)
                return
            except (ExtractError, LlmError) as err:
                problem = err  # 在 async with 里直接抛会被包成一组异常，外面就接不住了
        raise problem


async def _audit_and_improve(text, start, llm, client, trace, out: Path) -> None:
    _say("正在读行程，要等模型抄完……")
    report = await run_audit(text, llm, client, dt.date.today(), _choose, start, trace)
    _show(to_markdown(report), out.with_suffix(".md"))

    blockers = report.counts["BLOCKER"]
    if not blockers:
        return
    answer = _from_terminal(
        f"有 {blockers} 处必须改。要让模型试着改吗？输入 y 开始，直接回车结束："
    )
    if (answer or "").lower() != "y":
        return
    _say("正在改，每一轮都要等模型……")
    improved = await improve(report, llm, client, trace)
    _show(improved_to_markdown(improved), out.with_name(out.name + "-improved.md"))


def _choose(stop: StopReport) -> str | None:
    """问是哪一处。没回答就先不选，报告里会标「要你选」。"""
    _say(f"\n「{stop.name}」有 {len(stop.options)} 处，去的是哪一处？")
    for number, option in enumerate(stop.options, start=1):
        _say(f"  {number}. {option.name}")
    answer = _from_terminal("输入编号；直接回车先跳过：") or ""
    if not answer.isdigit() or not 1 <= int(answer) <= len(stop.options):
        return None
    return stop.options[int(answer) - 1].poi_id


def _from_terminal(question: str) -> str | None:
    """行程可能是从标准输入贴进来的，所以回答直接从终端读。没有终端可问就返回 None。"""
    try:
        terminal = open("/dev/tty", encoding="utf-8")
    except OSError:
        return None
    print(question, end="", file=sys.stderr, flush=True)
    with terminal:
        return terminal.readline().strip()


def _show(markdown: str, path: Path) -> None:
    path.write_text(markdown, encoding="utf-8")
    print(markdown)


def _say(message: str) -> None:
    print(message, file=sys.stderr)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
