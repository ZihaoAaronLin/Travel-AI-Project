"""进柱廊的那一镜：从教堂顶上俯冲下来，贴着水面拉平，最后一段是希区柯克变焦，落在圆心。

写在 static/film/flight.js 里，全是「第几秒」的函数，单独拿出来跑。
希区柯克变焦：人往前冲，镜头同时往外拉，让某一样东西在画面里一直一样大。这里认准的是两臂之间的那道门，
门不变，门后面的桥和远山就急速退远，左右两臂从画面外面围过来。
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

STEP = 1 / 30
GATE = 59  # 门离圆心几米
BRIDGE = 980  # 桥离圆心几米
WIDE = 16 / 9  # 画面宽高比

ASK = """
import {columns, plan} from './colonnade.js';
import {LANDING, flightAt} from './flight.js';
const step = Number(process.argv[2]);
const frames = [];
for (let n = 0; n * step <= LANDING + 1; n++) frames.push({t: n * step, ...flightAt(n * step)});
console.log(JSON.stringify({landing: LANDING, frames, columns: columns(plan([]))}));
"""


@pytest.fixture(scope="module")
def flight(tmp_path_factory) -> dict:
    folder = tmp_path_factory.mktemp("flight")
    for name in ("flight.js", "colonnade.js", "track.js"):
        shutil.copy(FILM / name, folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)
    done = subprocess.run(
        [NODE, "ask.js", str(STEP)], cwd=folder, capture_output=True, text=True, timeout=30
    )
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


def lens(frame: dict) -> float:
    """镜头视角一半的正切：同样大的东西，这个数越大，在画面里就越小。"""
    return math.tan(math.radians(frame["fov"]) / 2)


def on_screen(frame: dict, point: tuple[float, float, float]) -> tuple[float, float]:
    """世界里的一点落在画面哪儿，正中是 0，边上是 ±1。不算侧倾。"""
    eye, look = frame["eye"], frame["look"]
    ahead = [b - a for a, b in zip(eye, look, strict=True)]
    size = math.hypot(*ahead)
    ahead = [v / size for v in ahead]
    flat = math.hypot(ahead[0], ahead[2])
    right = [-ahead[2] / flat, 0, ahead[0] / flat]
    up = [
        right[1] * ahead[2] - right[2] * ahead[1],
        right[2] * ahead[0] - right[0] * ahead[2],
        right[0] * ahead[1] - right[1] * ahead[0],
    ]
    away = [b - a for a, b in zip(eye, point, strict=True)]
    x, y, z = (sum(a * b for a, b in zip(away, axis, strict=True)) for axis in (right, up, ahead))
    assert z > 0  # 在镜头前面
    return x / z / lens(frame) / WIDE, y / z / lens(frame)


def last_stretch(flight: dict) -> list[dict]:
    """最后那一段：贴着水面直直往圆心冲。"""
    frames = [f for f in flight["frames"] if f["t"] <= flight["landing"]]
    return [f for f in frames if f["eye"][2] < 85]


def test_it_starts_high_with_both_arms_in_view(flight):
    first = flight["frames"][0]
    assert first["eye"][1] > 120  # 比真的大教堂穹顶矮不了多少
    assert first["eye"][2] > 150  # 在广场后面，大教堂那一头
    for column in flight["columns"]:
        x, y = on_screen(first, (column["x"], 0, column["z"]))
        assert abs(x) < 1 and abs(y) < 1  # 整座柱廊都在画面里


def test_it_never_touches_the_water_or_the_stone(flight):
    for f in flight["frames"]:
        x, y, z = f["eye"]
        assert y > 1.9
        if y < 25:
            assert min(math.hypot(x - c["x"], z - c["z"]) for c in flight["columns"]) > 8


def test_it_lands_exactly_on_the_centre_and_stops(flight):
    before, last = flight["frames"][-2:]
    assert last["eye"] == [0, pytest.approx(2.05), 0]  # 差一点，四排就并不成一排
    assert last["fov"] == pytest.approx(40)
    assert last["roll"] == 0
    assert last["eye"] == before["eye"]


def test_the_gate_keeps_its_size_while_the_world_falls_away(flight):
    frames = last_stretch(flight)
    assert len(frames) > 60  # 至少两秒，短了看不出来

    gate = [1 / ((GATE + f["eye"][2]) * lens(f)) for f in frames]
    assert max(gate) / min(gate) < 1.01  # 门一直一样大

    bridge = [1 / ((BRIDGE + f["eye"][2]) * lens(f)) for f in frames]
    assert bridge[-1] < bridge[0] * 0.55  # 桥退远了一半
    assert all(b <= a for a, b in itertools.pairwise(bridge))


def test_the_columns_close_up_only_at_the_very_end(flight):
    # 冲过来的路上是一片林子，最后才并成一排
    def hidden(frame: dict) -> int:
        x, _, z = frame["eye"]
        sights = {}
        for n, c in enumerate(flight["columns"]):
            middle = math.atan2(c["x"] - x, z - c["z"])
            half = math.asin(c["r"] / math.hypot(c["x"] - x, z - c["z"]))
            sights.setdefault(n // 4, []).append((c["row"], middle, half, c["home"]))
        ahead = [group for group in sights.values() if abs(group[0][3]) < 0.6]
        fronts = {row: (m, h) for group in ahead for row, m, h, _ in group if row == 0}
        assert fronts
        return sum(
            abs(middle - group[0][1]) <= group[0][2] - half + 1e-9
            for group in ahead
            for row, middle, half, _ in group
            if row > 0
        )

    frames = {round(f["t"], 3): f for f in flight["frames"]}
    at = lambda t: frames[min(frames, key=lambda one: abs(one - t))]  # noqa: E731
    assert hidden(at(flight["landing"] - 2.5)) == 0
    assert hidden(at(flight["landing"])) == 3 * 2 * sum(
        1 for c in flight["columns"] if c["row"] == 0 and 0 < c["home"] < 0.6
    )  # noqa: E501


def test_the_evening_runs_out_as_you_land(flight):
    # 移动延时：一路上天在黑、月亮在升，落地的那一刻正好转到位
    skies = [f["sky"] for f in flight["frames"]]
    assert skies[0] > math.radians(20)
    assert all(b <= a for a, b in itertools.pairwise(skies))
    assert flight["frames"][-1]["sky"] == 0

    dusk = [f["altitude"] for f in flight["frames"]]
    assert dusk[0] > -6 and dusk[-1] == -15.5  # 出发时天边还有光，落地已经是夜里


def test_the_flight_is_fast_but_never_jerks(flight):
    frames = flight["frames"]
    speed = [math.dist(a["eye"], b["eye"]) / STEP for a, b in itertools.pairwise(frames)]
    assert max(speed) > 60  # 俯冲得有俯冲的样子（米每秒）
    assert max(abs(b - a) for a, b in itertools.pairwise(speed)) < 9  # 相邻两帧的快慢不许差太多

    turned = [
        math.degrees(
            math.atan2(
                f["look"][1] - f["eye"][1],
                math.hypot(f["look"][0] - f["eye"][0], f["look"][2] - f["eye"][2]),
            )
        )
        for f in frames
    ]  # noqa: E501
    assert max(abs(b - a) for a, b in itertools.pairwise(turned)) < 2.2
    assert max(abs(b["roll"] - a["roll"]) for a, b in itertools.pairwise(frames)) < 0.02
