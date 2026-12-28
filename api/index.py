"""Vercel 从这里启动后台。它只管 /api/ 开头的地址，网页和图片由 Vercel 直接发，见 vercel.json。

密钥在 Vercel 的环境变量 DEEPSEEK_API_KEY 里，只有后台看得到。没填也能开：样例照常看，
别的会说模型用不了。
"""

import datetime as dt
import functools
import hashlib
import json
import logging
import os
from pathlib import Path
from zoneinfo import ZoneInfo

from travelkb.server import mcp
from travelkb.web.app import create_app
from travelkb.web.gate import Gate
from travelkb.web.online import Online
from travelkb.workflow.deepseek import MODEL, ask_deepseek
from travelkb.workflow.itinerary import ItineraryDraft

DOCS = Path(__file__).resolve().parents[1] / "docs"
KEY = os.environ.get("DEEPSEEK_API_KEY", "")
SAMPLE = (DOCS / "sample-trip.txt").read_text(encoding="utf-8").strip()
COPIED = json.loads((DOCS / "sample-trip.json").read_text(encoding="utf-8"))

# 再低一级的日志会写出查了哪些地名，那是访客行程里的字，线上不记
logging.getLogger("travelkb").setLevel(logging.WARNING)


def today() -> dt.date:
    """机器用的是格林尼治时间。现在只收录布达佩斯，今天是几号就按那边算。"""
    return dt.datetime.now(ZoneInfo("Europe/Budapest")).date()


online = Online(
    # 给票签名的密钥从模型密钥算出来，每台机器算的都一样，不用另外填一个
    secret=hashlib.sha256(f"travelkb ticket {KEY}".encode()).digest(),
    ready={SAMPLE: ItineraryDraft.model_validate(COPIED)},
    gate=Gate(),
)
# 模型哪天改了名，在环境变量里换，不用改代码
copy = functools.partial(ask_deepseek, key=KEY, model=os.environ.get("DEEPSEEK_MODEL") or MODEL)
plan = functools.partial(copy, think=True)
app = create_app(mcp, copy, today, sample=SAMPLE, online=online, planner=plan)
