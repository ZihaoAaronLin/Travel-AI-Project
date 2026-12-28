"""一夜走过去，天亮。只看「天开始亮以后第几秒」，单独拿出来跑。"""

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
import {LASTS, SPARK, dawnAt} from './dawn.js';
const at = Array.from({length: (LASTS + 2) * 20}, (_, i) => ({s: i / 20, ...dawnAt(i / 20)}));
console.log(JSON.stringify({LASTS, SPARK, at}));
"""


@pytest.fixture(scope="module")
def dawn(tmp_path_factory):
    folder = tmp_path_factory.mktemp("dawn")
    for name in ("dawn.js", "track.js"):
        shutil.copy(FILM / name, folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)
    done = subprocess.run([NODE, "ask.js"], cwd=folder, capture_output=True, text=True, timeout=30)
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


def test_it_starts_in_the_middle_of_the_night(dawn):
    first = dawn["at"][0]
    assert first["altitude"] < -14
    assert (first["day"], first["sun"], first["glory"], first["turned"]) == (0, 0, 0, 0)
    assert first["night"] == 1


def test_the_sky_turns_about_the_pole_star_straight_ahead(dawn):
    # 朝北站着，北极星在正前方，有罗马的纬度那么高；天从东往西转
    x, y, z = dawn["at"][0]["axis"]
    assert x == 0
    assert z < 0
    assert math.degrees(math.asin(y)) == pytest.approx(41.9, abs=0.1)
    turned = [now["turned"] for now in dawn["at"]]
    assert all(b <= a for a, b in itertools.pairwise(turned))
    assert math.degrees(-turned[-1]) == pytest.approx(78, abs=1)


def test_first_light_touches_the_highest_things_first(dawn):
    # 圣人像的头顶大约 21 米，檐口 17 米，柱础 1 米
    def when(high: float) -> float:
        lit = (now["s"] for now in dawn["at"] if now["sun"] > 0.02 and now["line"] < high)
        return next(lit)

    assert dawn["SPARK"] - 0.8 < when(23) < when(17) < when(8) < when(1.5) < dawn["LASTS"]


def test_the_sun_rises_and_stays_up(dawn):
    high = [now["altitude"] for now in dawn["at"]]
    assert all(b >= a - 1e-9 for a, b in itertools.pairwise(high))
    assert 1 < high[-1] < 6  # 刚升起来，还贴着地平线，才勾得出金边
    assert dawn["at"][-1]["day"] == 1


@pytest.mark.parametrize(
    ("what", "most"),
    [("altitude", 4.5), ("line", 12), ("sun", 0.5), ("day", 0.2), ("night", 0.5), ("glory", 0.4)],
)
def test_nothing_changes_with_a_jerk(dawn, what, most):
    # 每秒最多变多少
    for a, b in itertools.pairwise(dawn["at"]):
        assert abs(b[what] - a[what]) * 20 < most, a["s"]
