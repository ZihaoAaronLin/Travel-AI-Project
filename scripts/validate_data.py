"""校验景点数据：uv run python scripts/validate_data.py [目录 …]。有 error 时退出码为 1。

不给目录就校验 data/pois/。核对草稿时连同正式数据一起校验，才查得出跨文件的同名撞车：
    uv run python scripts/validate_data.py data/pois data/drafts
"""

import datetime as dt
import sys
from pathlib import Path

import yaml

from travelkb.core.loader import load_city_names, load_pois
from travelkb.core.notes import load_notes, validate_notes
from travelkb.core.validate import days_left, groups_without_case, validate_pois

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data" / "pois"
GOLDEN = ROOT / "tests" / "golden" / "cases.yaml"
NOTES_DIR = ROOT / "notes"
DRAFTS_DIR = ROOT / "data" / "drafts"
CITIES_FILE = ROOT / "data" / "cities.yaml"


def main(argv: list[str]) -> int:
    dirs = [Path(d) for d in argv] or [DATA_DIR]
    # 格式错误（如时间没加引号）在加载这一步就会报出文件名
    pois = [poi for d in dirs for poi in load_pois(d)]
    issues = validate_pois(pois)
    for issue in issues:
        print(f"[{issue.level:7}] {issue.code:30} {issue.poi_id or '-':40} {issue.message}")

    counts = {
        level: sum(i.level == level for i in issues) for level in ("error", "warning", "info")
    }
    summary = "，".join(f"{level} {n}" for level, n in counts.items())
    print(f"\n{len(pois)} 个景点：{summary}")
    _print_expiry(pois)
    _print_missing_cases(pois)
    note_errors = _print_notes(pois)
    return 1 if counts["error"] or note_errors else 0


def _print_expiry(pois) -> None:
    """数据到期后一律答 UNKNOWN，测试发现不了，所以每次校验都报一下还剩几天。"""
    today = dt.date.today()
    left = {poi.id: days for poi in pois if (days := days_left(poi, today)) is not None}
    alive = [days for days in left.values() if days >= 0]
    expired = sorted(poi_id for poi_id, days in left.items() if days < 0)
    if alive:
        print(
            f"有效期：{len(alive)} 个还能用，最早{_when(min(alive))}到期，最晚{_when(max(alive))}"
        )
    if expired:
        print(f"已过期 {len(expired)} 个，会一律答 UNKNOWN：{'、'.join(expired)}")


def _when(days: int) -> str:
    return "今天" if days == 0 else f" {days} 天后"


def _print_notes(pois) -> int:
    """经验笔记的问题；返回 error 的条数。没有笔记就什么都不打印。"""
    notes = load_notes(NOTES_DIR)
    if not notes:
        return 0
    # 笔记可以先关联还没核对的景点：id 定下来就不会变
    known = [*pois, *load_pois(DRAFTS_DIR)] if DRAFTS_DIR.is_dir() else pois
    issues = validate_notes(notes, known, cities=load_city_names(CITIES_FILE))
    for issue in issues:
        print(f"[{issue.level:7}] 笔记 {issue.note_id}：{issue.message}")
    print(f"{len(notes)} 条经验笔记，{len(issues)} 处要看")
    return sum(issue.level == "error" for issue in issues)


def _print_missing_cases(pois) -> None:
    """每组同名景点都该有一条查过它的金标准（expect 还空着的不算）。"""
    cases = yaml.safe_load(GOLDEN.read_text(encoding="utf-8"))
    asked = [
        case["call"]["args"]["query"]
        for case in cases
        if case["call"]["tool"] == "resolve_poi" and case["expect"] is not None
    ]
    missing = groups_without_case(pois, asked)
    if missing:
        print(f"同名但还没有金标准的 {len(missing)} 组：")
        for ids in missing:
            print(f"  {' / '.join(ids)}")


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
