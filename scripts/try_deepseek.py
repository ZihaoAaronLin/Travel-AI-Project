"""上线之前，在自己电脑上试一次 DeepSeek 通不通：拿样例真抄一遍，和事先抄好的那份对。

    uv run python scripts/try_deepseek.py
    uv run python scripts/try_deepseek.py --exam    再考一套小考，换模型、改指令之前用

它会问你要密钥。输的时候不显示，用完就忘，不写进任何文件。一次花不到一分钱，小考一共几分钱。
"""

import argparse
import functools
import getpass
import json
import sys
import time
from pathlib import Path

import yaml

from travelkb.workflow.claude_cli import LlmError
from travelkb.workflow.deepseek import ask_deepseek
from travelkb.workflow.extract import ExtractError, extract
from travelkb.workflow.itinerary import ItineraryDraft

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
EXAM = ROOT / "eval" / "copying.yaml"
HINTS = {
    "401": "密钥不对，检查一下有没有少复制几位",
    "402": "账户没有余额了，充值以后再试",
    "429": "请得太快或者那边太忙，过一会儿再试",
}


def main(key: str, ask=ask_deepseek) -> int:
    text = (DOCS / "sample-trip.txt").read_text(encoding="utf-8").strip()
    ready = json.loads((DOCS / "sample-trip.json").read_text(encoding="utf-8"))
    started = time.monotonic()
    try:
        got = extract(text, functools.partial(ask, key=key.strip()))
    except (LlmError, ExtractError) as err:
        hint = next((hint for number, hint in HINTS.items() if number in str(err)), None)
        print(f"✗ 没通：{err}" + (f"。{hint}" if hint else ""), file=sys.stderr)
        return 1
    copied, expected = _lines(got), _lines(ItineraryDraft.model_validate(ready))
    print(f"✓ 通了，{time.monotonic() - started:.0f} 秒，抄出 {len(copied)} 站")
    for theirs, ours in zip(copied, expected, strict=False):
        if theirs != ours:
            print(f"  和事先抄好的不一样：它抄的是 {theirs}，应该是 {ours}")
    if len(copied) != len(expected):
        print(f"  站数不对，应该是 {len(expected)} 站")
    return 0


def exam(key: str, ask=ask_deepseek) -> int:
    """一题一题地抄，和标准答案对。有一题不对就返回 1。"""
    cases = yaml.safe_load(EXAM.read_text(encoding="utf-8"))
    right = 0
    for case in cases:
        try:
            wrong = _mistakes(extract(case["text"], functools.partial(ask, key=key.strip())), case)
        except (LlmError, ExtractError) as err:
            wrong = [str(err).split("\n")[0]]
        right += not wrong
        print(f"{'✗' if wrong else '✓'} {case['name']}" + "".join(f"\n    {w}" for w in wrong))
    print(f"小考 {right}/{len(cases)}")
    return 0 if right == len(cases) else 1


def _mistakes(got: ItineraryDraft, case: dict) -> list[str]:
    days = [[day.date, day.weekday] for day in got.days]
    wrong = [] if days == case["days"] else [f"日期抄成 {days}，应该是 {case['days']}"]
    stops = {stop.name: [stop.arrive, stop.leave] for day in got.days for stop in day.stops}
    for name, *times in case["stops"]:
        # 「链子桥」抄成「链子桥夜景」也算对：都是原文里的字，认得出是哪儿
        copied = next((n for n in stops if name in n or n in name), None)
        if copied is None:
            wrong.append(f"漏了 {name}")
        elif stops[copied] != times:
            wrong.append(f"{name} 的时刻抄成 {stops[copied]}，应该是 {times}")
    return wrong


def _lines(draft: ItineraryDraft) -> list[str]:
    return [
        f"{day.date} {stop.arrive or '没写几点'} {stop.name}"
        for day in draft.days
        for stop in day.stops
    ]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="试一次 DeepSeek 通不通")
    parser.add_argument("--exam", action="store_true", help="通了以后，再考一套抄表格的小考")
    args = parser.parse_args()
    typed = getpass.getpass("DeepSeek 的密钥（输的时候不显示）：")
    sys.exit(main(typed) or (exam(typed) if args.exam else 0))
