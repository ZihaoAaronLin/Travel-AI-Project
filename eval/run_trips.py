"""跑整份行程的小评测（DESIGN.md 第 9 节），和 30 题的正式评测分开。

    uv run python eval/run_trips.py --model <完整模型 ID> --run-id trips

四种做法各核四份行程、各 2 遍，一共 32 次。结果在 eval/runs/<run_id>/，汇总在里面的 summary.md。
同一条命令再跑一次就是断点续跑：做完的跳过，只重跑出过错的；全做完了就只是重新出一遍汇总。
"""

import argparse
import datetime as dt
import json
import logging
import sys
from pathlib import Path

import anyio
import run as formal  # 同目录的 run.py：开跑前的检查、钉住「今天」、记录版本，两边共用
from mcp import Client

from travelkb.evalkit.coded import run_coded
from travelkb.evalkit.runner import run_group
from travelkb.evalkit.trips import TRIP_GROUPS, load_trips, to_markdown, trip_row
from travelkb.workflow.claude_cli import ask_claude

EVAL_DIR = Path(__file__).resolve().parent
LABELS = {"A0": "裸模型", "A6": "联网搜索", "A3": "模型自己调工具", "A5": "网页那套流程"}
TIMEOUT_S = 900  # 联网组要一站一站查，30 题那个 5 分钟的上限不够


def main(argv: list[str]) -> int:
    args = _parse_args(argv)
    try:
        trips = load_trips(args.file)
    except ValueError as err:
        print(f"跑不了：{err}", file=sys.stderr)
        return 2
    groups = [TRIP_GROUPS[name] for name in args.groups if name in TRIP_GROUPS]
    problems = formal.preflight(groups, trips)
    if problems:
        print("\n".join(f"跑不了：{problem}" for problem in problems), file=sys.stderr)
        return 2

    run_dir = EVAL_DIR / "runs" / args.run_id
    run_dir.mkdir(parents=True, exist_ok=True)
    formal.append_meta(run_dir, args.model, args.groups, args.reps, [trip.id for trip in trips])
    for name in args.groups:
        if name == "A5":
            anyio.run(_run_code_flow, trips, args, run_dir / name)
        else:
            _run_model_group(TRIP_GROUPS[name], trips, args, run_dir / name)
        formal.report(run_dir / name, name)

    results = {LABELS[name]: _rows(run_dir / name) for name in LABELS if _rows(run_dir / name)}
    summary = to_markdown(trips, results, args.reps)
    (run_dir / "summary.md").write_text(summary, encoding="utf-8")
    print(summary)
    return 0


def _parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="整份行程的小评测")
    parser.add_argument("--model", required=True, help="完整模型 ID，和 30 题用的同一个")
    parser.add_argument("--run-id", required=True, help="结果目录名，如 trips-2027-01")
    parser.add_argument("--reps", type=int, default=2, help="每份行程每种做法核几遍（默认 2）")
    parser.add_argument("--file", type=Path, default=EVAL_DIR / "trips-2027.yaml")
    parser.add_argument("--groups", default="A0,A6,A3,A5", type=lambda s: s.split(","))
    args = parser.parse_args(argv)
    if unknown := set(args.groups) - set(LABELS):
        parser.error(f"没有这些做法：{sorted(unknown)}；可选 {list(LABELS)}")
    return args


def _run_model_group(group, trips, args, out_dir: Path) -> None:
    invoke = formal.with_progress(group.name, TIMEOUT_S)
    for today in sorted({trip.today for trip in trips}):
        run_group(
            formal.for_today(group, today),
            [trip for trip in trips if trip.today == today],
            args.model,
            args.reps,
            out_dir,
            EVAL_DIR,
            invoke=invoke,
            make_row=trip_row,
        )


async def _run_code_flow(trips, args, out_dir: Path) -> None:
    from travelkb.core.loader import load_city_names, load_pois
    from travelkb.server import CITIES_FILE, DATA_DIR, build_server

    pois, cities = load_pois(DATA_DIR), load_city_names(CITIES_FILE)

    def connect(today: dt.date) -> Client:
        return Client(build_server(pois, today=today, city_names=cities))

    logging.getLogger("travelkb").setLevel(logging.WARNING)  # 每一步都写在 traces/ 里了

    def llm(*asked) -> dict:
        print("[A5] 模型正在抄一份行程", file=sys.stderr)
        return ask_claude(*asked, model=args.model)

    await run_coded(trips, args.reps, out_dir, llm, connect)


def _rows(out_dir: Path) -> list[dict]:
    path = out_dir / "results.jsonl"
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines()]


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
