"""片头那几个镜头：夜里从台伯河走进圣彼得广场。

镜头之间都从黑里过，所以换照片看不出剪口；每一刻画面四角都得落在照片里面，不许露出照片的边。
"""

import itertools
import json
import math
import shutil
import subprocess
from pathlib import Path

import pytest

STATIC = Path(__file__).resolve().parents[2] / "src" / "travelkb" / "web" / "static"
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="没装 node")

# spot：屏幕上一点看到的是照片上哪一点（0 到 1）。和 plates.js 的着色器同一套算法，另写一遍来对
ASK = """
import {PHOTOS, REEL, reelAt} from './reel.js';
import {LENTO} from './score.js';
import {LENSES} from './lenses.js';
const rad = Math.PI / 180;
function spot(now, x, y, aspect) {
  const {long, cx, cy, tall} = LENSES[now.photo];
  const open = Math.tan(now.fov * rad / 2), [px, py] = [x * open * aspect, y * open];
  const [c, s] = [Math.cos(now.roll * rad), Math.sin(now.roll * rad)];
  let [dx, dy, dz] = [px * c - py * s, px * s + py * c, 1];
  const [yaw, up] = now.turn.map(one => one * rad);
  [dy, dz] = [dy * Math.cos(up) + dz * Math.sin(up), dz * Math.cos(up) - dy * Math.sin(up)];
  [dx, dz] = [dx * Math.cos(yaw) + dz * Math.sin(yaw), dz * Math.cos(yaw) - dx * Math.sin(yaw)];
  const {low = 1e5, high = 1e5, side = 1e5, far} = now.at;
  const [ex, ey, ez] = now.eye;
  const [down, up_] = [Math.min(dy, -1e-9), Math.max(dy, 1e-9)];
  const wall = ((dx > 0 ? side : -side) - ex) / dx;
  const hits = [(far - ez) / dz, (-low - ey) / down, (high - ey) / up_, wall];
  const t = Math.min(...hits.filter(one => one > 0));
  const [X, Y, Z] = [ex + dx * t, ey + dy * t, ez + dz * t];
  return [X / Z * long + cx, (-Y / Z * long + cy) / tall];
}
const frames = Array.from({length: Math.ceil(REEL * 30)}, (_, i) => {
  const t = -REEL + i / 30, now = reelAt(t);
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]];
  return {t, ...now, corners: corners.map(([x, y]) => spot(now, x, y, 16 / 9))};
});
const chords = LENTO.filter(one => one.under).map(one => one.at - REEL);
const notes = LENTO.map(one => one.at - REEL);
console.log(JSON.stringify({REEL, PHOTOS, notes, chords, lenses: Object.keys(LENSES), frames}));
"""


@pytest.fixture(scope="module")
def told(tmp_path_factory):
    folder = tmp_path_factory.mktemp("reel")
    for name in ("reel.js", "lenses.js", "score.js", "track.js"):
        shutil.copy(STATIC / "film" / name, folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)
    done = subprocess.run([NODE, "ask.js"], cwd=folder, capture_output=True, text=True, timeout=30)
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


def test_it_is_longer_than_the_old_opening(told):
    # Aaron：开头片子可以更长一点。原来是十秒特写加九秒飞行
    assert 18 < told["REEL"] < 30


def test_every_photo_is_there(told):
    for name in told["PHOTOS"]:
        assert (STATIC / "vendor" / "rome" / f"{name}.webp").exists(), name
        assert name in told["lenses"]
    assert len(set(told["PHOTOS"])) == len(told["PHOTOS"])


def test_one_photo_gives_way_to_the_next_in_the_dark(told):
    for a, b in itertools.pairwise(told["frames"]):
        if a["photo"] != b["photo"]:
            assert a["light"] < 0.06
            assert b["light"] < 0.06
    assert told["frames"][0]["light"] == 0
    assert told["frames"][-1]["light"] < 0.06  # 接穹顶那张之前也是黑的
    lit = {frame["photo"] for frame in told["frames"] if frame["light"] > 0.55}
    assert lit == set(told["PHOTOS"])  # 每一张都真的亮起来过


def test_you_never_see_past_the_edge_of_a_photo(told):
    # 天使是抠下来的，周围本来就是黑的，不算
    for frame in told["frames"]:
        if frame["photo"] == "angel" or frame["light"] < 0.02:
            continue
        for x, y in frame["corners"]:
            assert -0.004 < x < 1.004, (frame["photo"], round(frame["t"], 2), x)
            assert -0.004 < y < 1.004, (frame["photo"], round(frame["t"], 2), y)


def test_the_camera_never_jerks_within_a_shot(told):
    for a, b, c in zip(told["frames"], told["frames"][1:], told["frames"][2:], strict=False):
        if len({a["shot"], b["shot"], c["shot"]}) == 1:
            pace = [math.dist(p["eye"], q["eye"]) for p, q in ((a, b), (b, c))]
            assert abs(pace[1] - pace[0]) < 0.02


def test_every_cut_falls_on_a_new_chord(told):
    # 片头弹的是《钟》的前半句，一秒一个音，24 个音就是 24 秒。左手一换和弦，镜头就切
    starts = [f["t"] for a, f in itertools.pairwise(told["frames"]) if a["shot"] != f["shot"]]
    assert len(starts) == len(told["PHOTOS"]) - 1
    for start, chord in zip(starts, told["chords"], strict=False):
        assert start == pytest.approx(chord, abs=1 / 29)
    assert told["notes"][0] == pytest.approx(-told["REEL"])
    assert len(told["notes"]) == 24
    assert -told["notes"][-1] == pytest.approx(told["REEL"] / 24)  # 最后一个音响完，正好起飞
