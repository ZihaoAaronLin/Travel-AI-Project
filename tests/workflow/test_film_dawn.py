"""一夜走过去，天亮。写在 static/film/dawn.js 里，全是「天开始亮以后第几秒」的函数，单独拿出来跑。

站在柱廊的圆心，朝东。满月傍晚从东边升起来，太阳早上也从东边出来，所以正前方先是月亮，后是太阳，说得通：
中间隔着一整夜，天绕着北极星转过去。转轴有多斜，由布达佩斯的纬度定。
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

BUDAPEST = 47.5  # 北纬几度
TIP = 40  # 方尖碑连十字架多高（米），整个画面里最高的东西
STEP = 0.05  # 每隔几秒看一眼

ASK = """
import {LASTS, dawnAt, wheel} from './dawn.js';
const [east, step] = JSON.parse(process.argv[2]);
const frames = [];
for (let s = 0; s <= LASTS + 3; s += step) {
  const now = dawnAt(s);
  frames.push({s, ...now, moonAt: wheel(east, now.turned)});
}
console.log(JSON.stringify({lasts: LASTS, frames}));
"""


@pytest.fixture(scope="module")
def dawn(tmp_path_factory) -> dict:
    folder = tmp_path_factory.mktemp("dawn")
    for name in ("dawn.js", "track.js"):
        shutil.copy(FILM / name, folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)
    low = math.radians(15)  # 月亮开始的时候：正东，离天边 15 度
    east = [0, math.sin(low), -math.cos(low)]
    done = subprocess.run(
        [NODE, "ask.js", json.dumps([east, STEP])],
        cwd=folder,
        capture_output=True,
        text=True,
        timeout=30,
    )
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


def height(direction: list[float]) -> float:
    return math.degrees(math.asin(direction[1]))


def test_it_starts_in_the_moonlight(dawn):
    first = dawn["frames"][0]
    assert (first["turned"], first["moon"], first["sun"], first["glory"]) == (0, 1, 0, 0)
    assert first["line"] > TIP  # 还没有一处照得到


def test_the_sky_turns_about_the_pole_star(dawn):
    axis = dawn["frames"][0]["axis"]
    assert height(axis) == pytest.approx(BUDAPEST)  # 北极星有多高，正好是当地的纬度
    assert axis[0] < 0  # 朝东站着，北在左手边

    apart = [sum(a * b for a, b in zip(axis, f["moonAt"], strict=True)) for f in dawn["frames"]]
    assert max(apart) - min(apart) < 1e-9  # 转来转去，月亮离北极星始终一样远


def test_the_moon_climbs_to_the_right_as_it_does_in_the_east(dawn):
    path = [f["moonAt"] for f in dawn["frames"] if f["s"] < 5]
    assert all(b[1] >= a[1] and b[0] >= a[0] for a, b in itertools.pairwise(path))


def test_the_moon_is_gone_before_the_sun_comes(dawn):
    # 满月和日出从来不会挨在一起，它们隔着整个天
    for f in dawn["frames"]:
        assert f["moon"] == 0 or f["sun"] == 0
        assert f["high"] < 0 or height(f["moonAt"]) > 40


def test_first_light_touches_the_highest_things_first(dawn):
    lines = [f["line"] for f in dawn["frames"]]
    assert all(b <= a for a, b in itertools.pairwise(lines))  # 只往下滑，不回头
    assert lines[-1] < 0  # 最后一直滑到水面

    spark = next(f for f in dawn["frames"] if f["line"] < TIP)
    assert spark["high"] < 0 < dawn["frames"][-1]["high"]  # 碑尖亮的时候，地上还看不见太阳


def test_the_sun_rises_and_stays_up(dawn):
    highs = [f["high"] for f in dawn["frames"]]
    assert all(b >= a for a, b in itertools.pairwise(highs))
    last = dawn["frames"][-1]
    assert (last["sun"], last["glory"], last["day"]) == (1, 1, 1)


@pytest.mark.parametrize(
    "what, most", [("altitude", 0.25), ("moon", 0.05), ("glory", 0.05), ("sun", 0.05)]
)
def test_nothing_changes_with_a_jerk(dawn, what, most):
    seen = [f[what] for f in dawn["frames"]]
    assert max(abs(b - a) for a, b in itertools.pairwise(seen)) <= most
