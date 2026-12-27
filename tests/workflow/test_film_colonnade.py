"""柱廊：照贝尼尼圣彼得广场的柱廊搭。

真的那座是四排柱子，立在同一个圆心的四道弧上；地上嵌着圆盘标出圆心，站上去，四排看着就是一排
（vatican.va，Centro del Colonnato）。真的广场左右两臂各有各的圆心，这里让两臂共用一个，
所以一走到点位，左右两臂同时收拢，剩下整整齐齐的两排。

拿它来排行程：每一站占一个柱间，从左到右就是先后。能进去的一眼望穿；
进不去的，后面三排错出来，把那一间堵死。

柱子立在哪儿写在 static/film/colonnade.js 里，不碰画图，单独拿出来跑。看不看得穿，在这边另算一遍。
"""

import itertools
import json
import math
import shutil
import subprocess
from pathlib import Path

import pytest

FILM = Path(__file__).resolve().parents[2] / "src" / "travelkb" / "web" / "static" / "film"
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="没装 node")

ASK = """
import {columns, plan} from './colonnade.js';
const [stops, order] = JSON.parse(process.argv[2]);
const made = plan(stops);
console.log(JSON.stringify({bays: made.bays, columns: columns(made, order)}));
"""


@pytest.fixture(scope="module")
def build(tmp_path_factory):
    folder = tmp_path_factory.mktemp("colonnade")
    shutil.copy(FILM / "colonnade.js", folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)

    # days：每天各站是哪一种；order：每一站的柱子归位了几成，不给就是还没改过
    def run(*days: list[str], order: list[float] | None = None) -> dict:
        stops = [{"kind": kind, "dayIndex": n} for n, day in enumerate(days) for kind in day]
        done = subprocess.run(
            [NODE, "ask.js", json.dumps([stops, order or [0] * len(stops)])],
            cwd=folder,
            capture_output=True,
            text=True,
            timeout=30,
        )
        assert done.returncode == 0, done.stderr
        return json.loads(done.stdout)

    return run


def seen(column: dict, eye=(0.0, 0.0)) -> tuple[float, float]:
    """站在 eye，这根柱子从哪个方向挡到哪个方向（弧度）。正前方是 0，往右为正。"""
    dx, dz = column["x"] - eye[0], column["z"] - eye[1]
    middle, half = math.atan2(dx, -dz), math.asin(column["r"] / math.hypot(dx, dz))
    return middle - half, middle + half


def front(made: dict) -> list[tuple[float, float]]:
    """最里面那一排，从左到右各挡住哪一段。"""
    return sorted(seen(c) for c in made["columns"] if c["row"] == 0)


def open_share(made: dict, bay: dict) -> float:
    """站在圆心往这一站的柱间里看，有几成是通的。"""
    left = max(b for _, b in front(made) if b < bay["at"])
    right = min(a for a, _ in front(made) if a > bay["at"])
    sights = [seen(c) for c in made["columns"] if c["row"] > 0]
    rays = [left + (right - left) * (i + 0.5) / 400 for i in range(400)]
    return sum(not any(a < ray < b for a, b in sights) for ray in rays) / len(rays)


def test_from_the_centre_four_rows_become_one(build):
    made = build(["open", "open", "open"])
    behind = [c for c in made["columns"] if c["row"] > 0]

    assert len(behind) == 3 * len(front(made))
    for column in behind:
        a, b = seen(column)
        assert min(abs(a - x) + abs(b - y) for x, y in front(made)) < 1e-6  # 藏得一丝不露


def test_both_arms_close_up_together_and_mirror_each_other(build):
    sights = front(build(["open", "open", "open"]))
    left = [s for s in sights if s[1] < 0]
    right = [s for s in sights if s[0] > 0]

    assert len(left) == len(right) == len(sights) / 2  # 正前方空着，柱子只有左右两排
    for (a, b), (c, d) in zip(left, reversed(right), strict=True):
        assert (a, b) == pytest.approx((-d, -c))


def test_a_few_steps_aside_and_they_scatter(build):
    made = build(["open", "open", "open"])
    eye = (4.0, 0.0)
    ahead = [c for c in made["columns"] if abs(c["x"]) < 40 and c["z"] < 0]
    walls = [seen(c, eye) for c in ahead if c["row"] == 0]

    for column in ahead:
        a, b = seen(column, eye)
        assert column["row"] == 0 or not any(x <= a and b <= y for x, y in walls)


def test_the_farther_the_thicker(build):
    # 外面几排更粗，粗细正好和远近抵消，看着才一样宽
    rows = {c["row"]: c for c in build(["open"])["columns"]}
    assert rows[0]["r"] < rows[1]["r"] < rows[2]["r"] < rows[3]["r"]


@pytest.mark.parametrize("kind", ["open", "mist", "twin", "ghost"])
def test_nothing_stands_in_the_way_unless_you_cannot_enter(build, kind):
    # 说不准的那几种不能用柱子挡：挡着等于说「进不去」，那是没核出来的话
    made = build(["open", kind, "open"])
    assert [open_share(made, bay) for bay in made["bays"]] == [1, 1, 1]


def test_a_stop_you_cannot_enter_is_walled_up(build):
    made = build(["open", "shut", "open"], ["shut"])
    assert [open_share(made, bay) for bay in made["bays"]] == [1, 0, 1, 0]


def test_fixing_the_trip_puts_the_columns_back(build):
    # 模型改好了，错着的柱子滑回去，全部对齐
    made = build(["open", "shut", "open"], order=[0, 1, 0])
    assert [open_share(made, bay) for bay in made["bays"]] == [1, 1, 1]


@pytest.mark.parametrize("first", [2, 3])
def test_stops_stand_in_order_with_one_day_on_each_arm(build, first):
    # 两天一天两站一天三站，哪天多都一样：第 1 天在左臂，第 2 天在右臂
    at = [bay["at"] for bay in build(["open"] * first, ["open"] * (5 - first))["bays"]]

    assert at == sorted(at)  # 从左到右就是先后
    assert sum(a < 0 for a in at) == first


def test_the_arms_stay_even_when_the_days_are_not(build):
    # 第 1 天只有一站的话，不能一臂一站、一臂六站
    at = [bay["at"] for bay in build(["open"], ["open"] * 6)["bays"]]
    assert sum(a < 0 for a in at) in (3, 4)


@pytest.mark.parametrize("count", [0, 1, 5, 12, 20, 30, 70])
def test_any_number_of_stops_finds_a_bay(build, count):
    made = build(["open"] * count)
    sights = front(made)

    assert len({round(bay["at"], 6) for bay in made["bays"]}) == count  # 一站一间，不重
    assert all(b < c for (_, b), (c, _) in itertools.pairwise(sights))  # 柱子不会叠在一起
    assert sights[-1][1] - sights[0][0] < math.radians(330)  # 身后留着口，两臂不会撞上
    assert all(open_share(made, bay) == 1 for bay in made["bays"])
