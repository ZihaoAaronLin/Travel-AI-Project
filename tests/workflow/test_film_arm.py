"""圣彼得广场北边那一臂柱廊：柱子立在哪儿，每一站放在哪一间。

尺寸是从真照片里反推的。要钉死的是两件事：站到石盘上四排真的并成一排，一根都不许错开；
每一站都有地方，从左到右就是先后，有一站进不去的那一间不许当成进得去。
"""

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
import {columns, plan, ROWS} from './arm.js';
const stops = JSON.parse(process.argv[2]);
console.log(JSON.stringify({rows: ROWS, columns: columns(), bays: plan(stops)}));
"""


@pytest.fixture(scope="module")
def arm(tmp_path_factory):
    folder = tmp_path_factory.mktemp("arm")
    shutil.copy(FILM / "arm.js", folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)

    # days：每一天有几站；kinds：每一站是哪一种，不写就都进得去
    def run(*days: int, kinds=()) -> dict:
        stops = [
            {"dayIndex": d, "kind": "open"} for d, many in enumerate(days) for _ in range(many)
        ]
        for stop, kind in zip(stops, kinds, strict=False):
            stop["kind"] = kind
        done = subprocess.run(
            [NODE, "ask.js", json.dumps(stops)],
            cwd=folder,
            capture_output=True,
            text=True,
            timeout=30,
        )
        assert done.returncode == 0, done.stderr
        return json.loads(done.stdout)

    return run


def seen(column: dict, x=0.0, z=0.0) -> tuple[float, float]:
    """从 (x, z) 看过去，一根柱子在什么方向、占多宽（弧度）。"""
    across, ahead = column["x"] - x, z - column["z"]
    return math.atan2(across, ahead), math.asin(column["r"] / math.hypot(across, ahead))


def by_ray(told: dict) -> list[list[dict]]:
    """同一条线上的四根放在一起。"""
    rays = {}
    for one in told["columns"]:
        rays.setdefault(one["ray"], []).append(one)
    return list(rays.values())


def test_from_the_disc_four_rows_become_one(arm):
    # 每一根都算上，没有哪一间是例外
    told = arm(4, 4)
    assert len(told["columns"]) == 4 * 34
    for ray in by_ray(told):
        (front, wide), *behind = [seen(one) for one in ray]
        for way, half in behind:
            assert way == pytest.approx(front, abs=1e-9)
            assert half <= wide  # 躲在第一排后面，一点不露


def test_a_few_steps_aside_and_they_scatter(arm):
    ahead = [ray for ray in by_ray(arm(6)) if abs(ray[0]["at"]) < math.radians(35)]
    assert len(ahead) == 16
    for ray in ahead:
        ways = [seen(one, x=9)[0] for one in ray]
        assert max(ways) - min(ways) > math.radians(0.6)


def test_the_arm_is_the_size_of_the_real_one(arm):
    # 两张照片各自推出来的：第一排离圆心七十米上下，四排一共十四米深
    rows = arm(1)["rows"]
    assert 69.5 < rows[0] < 71
    assert 13 < rows[-1] - rows[0] < 14.5


def test_stops_stand_in_order_from_left_to_right(arm):
    bays = arm(3, 4)["bays"]
    ways = [bay["at"] for bay in bays]
    assert ways == sorted(ways)
    assert [bay["slot"] for bay in bays] == sorted({bay["slot"] for bay in bays})


@pytest.mark.parametrize("first", [3, 4, 5])
def test_two_days_part_at_the_fountain(arm, first):
    bays = arm(first, 8 - first)["bays"]
    assert [bay["at"] < 0 for bay in bays] == [True] * first + [False] * (8 - first)


def test_few_stops_leave_a_bay_between_them(arm):
    # 隔一间放一站，站名才排得开；而且都在喷泉两边，不用转头就看得见
    ways = [bay["at"] for bay in arm(4, 4)["bays"]]
    assert min(b - a for a, b in zip(ways, ways[1:], strict=False)) > math.radians(7)
    assert max(map(abs, ways)) < math.radians(33)


@pytest.mark.parametrize("many", [1, 2, 9, 16, 17, 31, 32])
def test_every_stop_has_a_bay_to_itself(arm, many):
    slots = [bay["slot"] for bay in arm(many)["bays"]]
    assert len(set(slots)) == many
    assert all(0 <= slot < 32 for slot in slots)


@pytest.mark.parametrize("many", [33, 50, 90])
def test_when_there_are_too_many_they_share(arm, many):
    bays = arm(many)["bays"]
    assert len(bays) == many
    assert all(0 <= bay["slot"] < 32 for bay in bays)
    ways = [bay["at"] for bay in bays]
    assert ways == sorted(ways)
    assert len(set(ways)) == many  # 站名各写各的，不叠在一起


def test_no_stops_no_trouble(arm):
    assert arm()["bays"] == []
