"""在本机打开核验网页。

    uv run python scripts/web.py            # 打开浏览器；按 Ctrl-C 关掉
    uv run python scripts/web.py --port 9000

只有这台电脑能打开。抄表格和出主意这两步用本机的 claude 命令，走 Claude 订阅。
"""

import argparse
import datetime as dt
import functools
import logging
import socket
import sys
import threading
import webbrowser
from pathlib import Path

import uvicorn

from travelkb.web.app import HOST, cover_film, create_app
from travelkb.workflow.claude_cli import ask_claude

ROOT = Path(__file__).resolve().parents[1]
SAMPLE = ROOT / "docs" / "sample-trip.txt"
PHOTOS = ROOT / "photos"  # 自己拍的，不进仓库。cover.mp4 会放在封面上


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="在本机打开核验网页")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--model", help="用哪个模型；不给就用 claude 的默认模型")
    args = parser.parse_args(argv)
    if _taken(args.port):
        print(f"✗ 端口 {args.port} 有人在用：网页可能已经开着，或者换一个 --port", file=sys.stderr)
        return 1

    from travelkb.server import mcp  # 用到时才 import：import 就会读全部数据

    logging.getLogger("travelkb").setLevel(logging.WARNING)
    llm = functools.partial(ask_claude, model=args.model)
    sample = SAMPLE.read_text(encoding="utf-8")
    app = create_app(mcp, llm, dt.date.today, sample=sample, photos=PHOTOS)
    url = f"http://{HOST}:{args.port}"
    film = cover_film(PHOTOS)
    print(f"封面放 {film}" if film else f"{PHOTOS} 里没有 cover.mp4，封面不放片子", file=sys.stderr)
    print(f"网页开在 {url}，按 Ctrl-C 关掉", file=sys.stderr)
    threading.Timer(1, webbrowser.open, [url]).start()  # 等后台起来再开浏览器
    uvicorn.run(app, host=HOST, port=args.port, log_level="warning")
    return 0


def _taken(port: int) -> bool:
    with socket.socket() as probe:
        return probe.connect_ex((HOST, port)) == 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
