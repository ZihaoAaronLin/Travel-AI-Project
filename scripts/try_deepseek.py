"""上线之前，在自己电脑上试一次 DeepSeek 通不通：拿样例真抄一遍，和事先抄好的那份对。

    uv run python scripts/try_deepseek.py

它会问你要密钥。输的时候不显示，用完就忘，不写进任何文件。一次花不到一分钱。
"""

import functools
import getpass
import json
import sys
import time
from pathlib import Path

from travelkb.workflow.claude_cli import LlmError
from travelkb.workflow.deepseek import ask_deepseek
from travelkb.workflow.extract import ExtractError, extract
from travelkb.workflow.itinerary import ItineraryDraft

DOCS = Path(__file__).resolve().parents[1] / "docs"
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


def _lines(draft: ItineraryDraft) -> list[str]:
    return [
        f"{day.date} {stop.arrive or '没写几点'} {stop.name}"
        for day in draft.days
        for stop in day.stops
    ]


if __name__ == "__main__":
    sys.exit(main(getpass.getpass("DeepSeek 的密钥（输的时候不显示）：")))
