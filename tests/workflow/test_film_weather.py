"""柱廊里天是什么样：飞进来的一路上是黄昏入夜，落地以后从夜里往天亮走。

写在 static/film/weather.js 里。

两段各管各的，接口上容易出事：落地那一刻天不许跳；天已经亮过，走开再回来，从第一步起就是早晨。
"""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

FILM = Path(__file__).resolve().parents[2] / "src" / "travelkb" / "web" / "static" / "film"
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="没装 node")

ASK = """
import {LASTS} from './dawn.js';
import {LANDING} from './flight.js';
import {weatherAt} from './weather.js';
const at = {landing: LANDING, morning: LASTS};
const told = JSON.parse(process.argv[2]).map(([t, dawn]) =>
  weatherAt(typeof t === 'string' ? at[t] : t, typeof dawn === 'string' ? at[dawn] : dawn));
console.log(JSON.stringify(told));
"""


@pytest.fixture(scope="module")
def weather(tmp_path_factory):
    folder = tmp_path_factory.mktemp("weather")
    for name in ("weather.js", "dawn.js", "flight.js", "prelude.js", "track.js"):
        shutil.copy(FILM / name, folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)

    # moments：[第几秒, 天亮以后第几秒]，landing 是落地那一刻，morning 是天亮透了
    def run(*moments: tuple) -> list[dict]:
        done = subprocess.run(
            [NODE, "ask.js", json.dumps(moments)],
            cwd=folder,
            capture_output=True,
            text=True,
            timeout=30,
        )
        assert done.returncode == 0, done.stderr
        return json.loads(done.stdout)

    return run


def test_the_sky_does_not_jump_when_you_land(weather):
    before, after = weather((8.9999, 0), ("landing", 0))
    for what in ("altitude", "turned", "moon", "exposure", "evening", "dusk", "world"):
        assert before[what] == pytest.approx(after[what], abs=1e-3), what
    # 太阳从身后换到身前，趁它沉在天边以下十几度、什么也照不到的时候换
    assert before["heading"] != after["heading"]
    assert after["altitude"] < -12


def test_coming_back_in_the_morning_it_is_morning_from_the_first_step(weather):
    walking, arriving, standing = weather((6.6, "morning"), (8.9, "morning"), (30, "morning"))
    assert walking == arriving == standing
    assert walking["day"] == 1


def test_nothing_outside_shines_into_the_close_ups(weather):
    [now] = weather((-5, 0))
    assert now["world"] == now["moon"] == now["evening"] == 0


def test_you_fly_in_at_dusk_with_the_sun_behind_you(weather):
    [now] = weather((0, 0))
    assert now["dusk"] == 1
    assert now["heading"] == pytest.approx(3.14159, abs=1e-4)  # 镜头朝东，太阳在西边
    assert -6 < now["altitude"] < 0  # 刚落下去
