"""从穹顶飞进柱廊的那一镜。

起飞那一帧就是那张照片，所以要正好站在拍照的人站的地方；中间不许撞上东西；
落地要稳稳停在石盘上，差一点四排柱子就并不成一排。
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
import {columns} from './arm.js';
import {LANDING, arriveAt} from './arrive.js';
const many = Math.round((LANDING + 1) * 60);
const frames = Array.from({length: many}, (_, i) => ({t: i / 60, ...arriveAt(i / 60)}));
console.log(JSON.stringify({LANDING, frames, columns: columns()}));
"""


@pytest.fixture(scope="module")
def told(tmp_path_factory):
    folder = tmp_path_factory.mktemp("arrive")
    for name in ("arm.js", "arrive.js", "track.js"):
        shutil.copy(FILM / name, folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)
    done = subprocess.run([NODE, "ask.js"], cwd=folder, capture_output=True, text=True, timeout=30)
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


def scatter(told: dict, frame: dict) -> float:
    """正前方那几条线上，四根柱子看过去最多散开多少（弧度）。"""
    x, _, z = frame["eye"]
    rays = {}
    for one in told["columns"]:
        if abs(one["at"]) < math.radians(33):
            rays.setdefault(one["ray"], []).append(math.atan2(one["x"] - x, z - one["z"]))
    return max(max(ways) - min(ways) for ways in rays.values())


def test_it_takes_off_from_where_the_photo_was_taken(told):
    first = told["frames"][0]
    assert first["eye"] == pytest.approx([-333.8, 118.3, 35.6], abs=0.2)
    assert first["air"] == 1
    assert first["yaw"] == pytest.approx(math.pi / 2, abs=0.05)  # 朝东
    assert first["roll"] == 0


def test_it_flies_over_the_saints_on_the_roof(told):
    # 大教堂正面那排圣像，离拍照的人 141 米，最高的到 64 米
    over = [f["eye"][1] for f in told["frames"] if -198 < f["eye"][0] < -188]
    assert over
    assert min(over) > 66


def test_it_never_goes_underground(told):
    for frame in told["frames"]:
        x, y, z = frame["eye"]
        r = min(math.hypot(x, z), 69)
        assert y > -1.62 + 2.02 * (r / 69) ** 1.6 + 0.9, frame["t"]


def test_it_hits_nothing_on_the_way(told):
    for frame in told["frames"]:
        x, y, z = frame["eye"]
        assert math.hypot(x, z + 30) > 10 or y > 8  # 喷泉
        assert math.hypot(x, z - 33.6) > 8 or y > 42  # 方尖碑
        if y < 23 and 66 < math.hypot(x, z) < 90:
            assert z > -12  # 从两臂在西边的开口进来，不穿过柱廊


def test_it_comes_to_rest_exactly_on_the_disc(told):
    last = [frame for frame in told["frames"] if frame["t"] >= told["LANDING"]]
    for frame in last:
        assert frame["eye"] == pytest.approx([0, 0, 0], abs=1e-6)
        assert frame["yaw"] == pytest.approx(0, abs=1e-6)
        assert (frame["pitch"], frame["roll"], frame["air"], frame["rush"]) == (0, 0, 0, 0)
    assert scatter(told, last[0]) < 1e-9


def test_the_columns_gather_all_the_way_in(told):
    # 拉平以后，每走一步都收拢一点，不许又散开
    gliding = [f for f in told["frames"] if 6 < f["t"] <= told["LANDING"]]
    loose = [scatter(told, frame) for frame in gliding]
    assert loose[0] > math.radians(3)
    assert all(b <= a + 1e-9 for a, b in itertools.pairwise(loose))


def test_the_photo_from_the_dome_is_gone_before_you_land(told):
    airs = [frame["air"] for frame in told["frames"]]
    assert all(b <= a + 1e-9 for a, b in itertools.pairwise(airs))
    for frame in told["frames"]:
        if frame["eye"][1] > 45:
            assert frame["air"] == 1  # 在高处，全是那张照片
        if frame["eye"][1] < 2:
            assert frame["air"] < 0.02  # 贴着地面，照片就不够细了


@pytest.mark.parametrize(
    ("what", "most"), [("yaw", 0.9), ("pitch", 0.6), ("roll", 0.5), ("fov", 26), ("shift", 0.08)]
)
def test_the_camera_never_jerks(told, what, most):
    # 每秒最多变多少
    for a, b in itertools.pairwise(told["frames"]):
        assert abs(b[what] - a[what]) / STEP < most, a["t"]


def test_it_speeds_up_and_slows_down_smoothly(told):
    speed = [math.dist(a["eye"], b["eye"]) / STEP for a, b in itertools.pairwise(told["frames"])]
    assert speed[0] < 12
    assert speed[-1] == 0
    assert 90 < max(speed) < 160
    # 前后两帧的速度差：没有一下子刹住，也没有一下子窜出去
    assert max(abs(b - a) for a, b in itertools.pairwise(speed)) < 7
