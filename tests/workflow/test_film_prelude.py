"""俯冲之前的几个黑场特写：一盏灯在走，照出柱子的边、雕像、圆盘上刻的字，再一下拉开到高空。

写在 static/film/prelude.js 里，全是「第几秒」的函数，俯冲从 0 秒开始，这里都是负的。
这里钉死的是做片子的几条规矩：动的是灯，镜头几乎不动；剪口都藏在黑里；最后一下和俯冲的第一帧严丝合缝。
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

STEP = 1 / 60

ASK = """
import {columns, plan} from './colonnade.js';
import {flightAt} from './flight.js';
import {PRELUDE, STATUE, preludeAt} from './prelude.js';
const step = Number(process.argv[2]);
const count = Math.round(PRELUDE / step);
const frames = Array.from({length: count + 1}, (_, n) => {
  const t = Math.min(n * step - PRELUDE, 0);
  return {t, ...preludeAt(t)};
});
const flight = [0, 1, 2].map(n => flightAt(n * step));
const told = {long: PRELUDE, statue: STATUE, frames, flight, columns: columns(plan([]))};
console.log(JSON.stringify(told));
"""


@pytest.fixture(scope="module")
def prelude(tmp_path_factory) -> dict:
    folder = tmp_path_factory.mktemp("prelude")
    for name in ("prelude.js", "flight.js", "colonnade.js", "track.js"):
        shutil.copy(FILM / name, folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)
    done = subprocess.run(
        [NODE, "ask.js", str(STEP)], cwd=folder, capture_output=True, text=True, timeout=30
    )
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


def power(frame: dict) -> float:
    return max(frame["lamp"]["color"])


def shots(prelude: dict) -> list[list[dict]]:
    """一个镜头一组。最后一组是圆盘，连着拉开。"""
    return [list(group) for _, group in itertools.groupby(prelude["frames"], lambda f: f["shot"])]


def pull(prelude: dict) -> list[dict]:
    """外面的世界开始亮起来以后的那一段。"""
    return [f for f in prelude["frames"] if f["world"] > 0]


def test_it_is_short_and_opens_in_the_dark(prelude):
    assert prelude["long"] <= 10  # 看的人要的是核验结果，不是片头
    first = prelude["frames"][0]
    assert power(first) == 0
    assert first["world"] == 0


def test_every_cut_hides_in_the_dark(prelude):
    groups = shots(prelude)
    assert len(groups) >= 4
    for before, after in itertools.pairwise(groups):
        assert power(before[-1]) < 0.03 * max(map(power, before))
        assert power(after[0]) < 0.03 * max(map(power, after))


def test_the_lamp_moves_and_the_camera_hardly_does(prelude):
    for group in shots(prelude):
        still = [f for f in group if f["world"] == 0 and power(f) > 0]
        lamp = math.dist(still[0]["lamp"]["at"], still[-1]["lamp"]["at"])
        camera = math.dist(still[0]["eye"], still[-1]["eye"])
        reach = math.dist(still[0]["eye"], still[0]["look"])
        assert camera < reach * 0.15
        assert lamp > camera * 1.5


def test_the_subject_is_the_sharp_part(prelude):
    # 微距镜头只有一层是清楚的，这一层要正好落在拍的东西上
    for f in prelude["frames"]:
        if power(f) > 0 and f["world"] == 0:
            assert f["focus"]["far"] == pytest.approx(math.dist(f["eye"], f["look"]), rel=0.2)


def test_nothing_else_is_lit_until_the_pull(prelude):
    worlds = [f["world"] for f in prelude["frames"]]
    assert all(b >= a for a, b in itertools.pairwise(worlds))
    assert worlds[-1] == 1
    assert sum(w > 0 for w in worlds) * STEP < 2  # 拉开就是一下


def test_there_is_time_to_read_the_one_sentence(prelude):
    lines = [f["line"] for f in prelude["frames"]]
    said = [f for f in prelude["frames"] if f["line"] > 0]
    assert len({f["shot"] for f in said}) == 1  # 只出现一次，只在一个镜头里
    assert sum(one > 0.95 for one in lines) * STEP > 1.2
    assert all(f["line"] < 0.05 for f in prelude["frames"] if f["world"] > 0.35)  # 天亮出来以前收走


def test_the_pull_ends_exactly_where_the_dive_begins(prelude):
    last, start = prelude["frames"][-1], prelude["flight"][0]
    assert last["t"] == 0
    for key in ("eye", "look", "fov", "roll", "level", "sky", "altitude", "evening", "exposure"):
        assert last[key] == pytest.approx(start[key]), key
    assert power(last) == 0
    assert last["focus"]["open"] == 0


def test_the_pull_is_one_smooth_rush(prelude):
    frames = pull(prelude)
    far = [math.hypot(*f["eye"]) for f in frames]
    assert far[0] < 6 and far[-1] > 300
    # 越退越快，又慢慢停住：每一帧退到上一帧的几倍，这个倍数不许忽大忽小
    grown = [math.log(b / a) for a, b in itertools.pairwise(far)]
    assert all(one >= 0 for one in grown)
    assert max(abs(b - a) for a, b in itertools.pairwise(grown)) < 0.02
    # 停稳了才接俯冲，不许在接口上顿一下
    coming = math.dist(prelude["flight"][1]["eye"], prelude["flight"][0]["eye"])
    going = math.dist(frames[-1]["eye"], frames[-2]["eye"])
    assert going < 1.5 and coming < 1.5


def test_the_camera_and_the_lamp_stay_out_of_the_stone(prelude):
    for f in prelude["frames"]:
        for x, y, z in (f["eye"], f["lamp"]["at"]):
            if y > prelude["statue"] / 2:  # 雕像立在高处，旁边没有柱子
                assert math.hypot(x, z) > 0.7
            elif y < 20:
                near = min(math.hypot(x - c["x"], z - c["z"]) - c["r"] for c in prelude["columns"])
                assert near > 0.5
