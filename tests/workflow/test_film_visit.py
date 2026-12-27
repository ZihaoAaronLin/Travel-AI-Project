"""柱廊里演什么：走到圆心、转身、改好以后柱子滑回去，和天亮。

全部只看「进来第几秒」，单独拿出来跑：布景换成一个假的，只记下每一帧要它画成什么样。
亮灯、归位说的都是结论，所以要钉死：进不去的不许亮灯，说不准的不许全亮，改好了的才归位。
"""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

FILM = Path(__file__).resolve().parents[2] / "src" / "travelkb" / "web" / "static" / "film"
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="没装 node")

# 每秒 60 帧往前走。steps：[从第几秒起, 做什么, 给什么]；look：要看哪几秒
ASK = """
import {columns, plan} from './colonnade.js';
import {makeVisit} from './visit.js';
const [stops, from, steps, look] = JSON.parse(process.argv[2]);
const again = {reopen: how => visit.open(stops, how)}; // 换一份行程，或者走开了再回来
let made, last, near;
const played = [];
const piazza = {
  WALK: 5.2,
  load: list => (made = plan(list)),
  plan: () => made,
  places: () => [],
  show: (t, now) => (last = {t, ...now}),
};
const on = {bays: (_, arrived) => (near = arrived)};
const visit = makeVisit(piazza, name => played.push(name), on);
visit.open(stops, from);
const seen = [];
let [todo, wanted, moved] = [[...steps], [...look], 0];
for (let frame = 0; wanted.length; frame++) {
  const now = frame / 60;
  while (todo.length && now >= todo[0][0]) {
    const [, what, value] = todo.shift();
    if (what === 'move') moved = value;
    else (again[what] ?? visit[what])(value);
  }
  visit.show(1 / 60, moved);
  if (now < wanted[0]) continue;
  wanted.shift();
  const at = made.bays.map(({at}) => at);
  const astray = columns(made, last.order).filter(({angle, home}) => Math.abs(angle - home) > 1e-9);
  seen.push({...last, at, near_: near, astray: astray.length, played: [...played]});
}
console.log(JSON.stringify(seen));
"""


@pytest.fixture(scope="module")
def visit(tmp_path_factory):
    folder = tmp_path_factory.mktemp("visit")
    for name in ("visit.js", "colonnade.js", "dawn.js", "track.js"):
        shutil.copy(FILM / name, folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)

    # kinds：每一站是哪一种，改好了的写成 fixed；look：看第几秒
    def run(*kinds: str, look: list[float], start="here", steps=()) -> list[dict]:
        stops = [
            {"kind": "open" if kind == "fixed" else kind, "dayIndex": 0, "mended": kind == "fixed"}
            for kind in kinds
        ]
        done = subprocess.run(
            [NODE, "ask.js", json.dumps([stops, start, steps, look])],
            cwd=folder,
            capture_output=True,
            text=True,
            timeout=30,
        )
        assert done.returncode == 0, done.stderr
        return json.loads(done.stdout)

    return run


def test_only_a_stop_you_can_enter_is_fully_lit(visit):
    [now] = visit("open", "shut", "mist", "twin", "ghost", look=[3])
    lit = dict(zip(["open", "shut", "mist", "twin", "ghost"], now["power"], strict=True))

    assert lit["open"] > 0.9
    assert lit["shut"] == lit["ghost"] == 0  # 进不去的、知识库里没有的，一点灯都没有
    assert 0 < lit["mist"] < 0.5 < lit["twin"] < lit["open"]  # 说不准的只有一点光，等人选的半亮


def test_a_shut_stop_stays_shut(visit):
    # 没改成的，等多久都堵着
    [now] = visit("shut", look=[20])
    assert (now["order"], now["power"], now["astray"]) == ([0], [0], 3)


def test_a_mended_stop_starts_shut_then_opens(visit):
    before, after = visit("fixed", look=[0, 6])

    assert before["power"] == [0]
    assert before["astray"] == 3  # 先是堵着的，让人看见它原来进不去
    assert after["astray"] == 0
    assert after["power"][0] > 0.9


def test_the_lamp_comes_on_only_after_the_columns_are_back(visit):
    # 灯先亮的话，堵着的柱间就亮了：那一刻画面在说谎
    for now in visit("fixed", look=[n / 20 for n in range(80)]):
        assert now["power"][0] == 0 or now["order"][0] > 0.75


def test_mended_stops_open_one_after_another(visit):
    times = [n / 20 for n in range(120)]
    seen = visit("fixed", "open", "fixed", look=times)
    done = [
        next(t for t, now in zip(times, seen, strict=True) if now["order"][i] == 1) for i in (0, 2)
    ]

    assert done[1] - done[0] > 0.4
    assert seen[-1]["played"] == ["open", "open"]  # 开一间响一声


def test_you_arrive_before_the_names_come_out(visit):
    early, late = visit("open", start="far", look=[2, 6])
    assert not early["near_"]
    assert late["near_"]


def test_one_chord_as_the_columns_close_up(visit):
    # 走到圆心响一声就够。原地换一份行程，人没动，不响
    [walked] = visit("open", start="far", look=[7])
    [stayed] = visit("open", start="here", look=[1])
    assert (walked["played"], stayed["played"]) == (["rest"], [])


def test_hurrying_gets_you_there_sooner(visit):
    [now] = visit("open", start="far", steps=[[0.5, "hurry", None]], look=[2])
    assert now["t"] > 5.2


def test_turning_faces_the_stop_without_swinging_past_it(visit):
    times = [n / 20 for n in range(1, 100)]
    seen = visit("open", "open", "open", steps=[[0, "face", 2]], look=times)
    goal = seen[-1]["at"][2]

    assert seen[-1]["turn"] == pytest.approx(goal, abs=1e-3)
    assert all(now["turn"] <= goal + 1e-3 for now in seen)  # 转过头再转回来，会晕


def test_a_moving_hand_scatters_the_columns_and_a_still_one_gathers_them(visit):
    moving, still = visit("open", steps=[[0, "move", 0.1], [1, "move", 0]], look=[1, 6])

    assert moving["aside"] > 1  # 手在动：人偏开几步，柱子散开
    assert abs(still["aside"]) < 0.01  # 停下来就回到圆心，四排收成一排


# ---- 天亮 ----


def test_day_breaks_only_after_you_have_arrived(visit):
    # 走过来的一路都在月下；到了点位、字也看过一眼，天才开始亮
    walking, arrived, morning = visit("open", start="far", look=[5.2, 6.5, 40])
    assert (walking["dawn"], arrived["dawn"]) == (0, 0)
    assert morning["dawn"] > 17


def test_changing_the_trip_does_not_turn_the_clock_back(visit):
    before, after = visit("open", start="far", steps=[[20, "reopen", "here"]], look=[19.9, 20.1])
    assert after["dawn"] >= before["dawn"] > 0


def test_coming_back_later_it_is_already_morning(visit):
    # 看过一次日出，再回来就是早晨，不用再等一夜
    [again] = visit("open", start="far", steps=[[40, "reopen", "near"]], look=[40.1])
    assert again["dawn"] > 17


def test_daylight_does_not_open_any_door(visit):
    # 天亮了，堵死的还是堵死的，说不准的还是说不准
    [morning] = visit("open", "shut", "mist", "ghost", start="far", look=[40])
    lit = dict(zip(["open", "shut", "mist", "ghost"], morning["power"], strict=True))

    assert lit["shut"] == lit["ghost"] == 0 < lit["mist"] < lit["open"]
    assert morning["astray"] == 3


def test_the_sunrise_is_heard_once(visit):
    [morning] = visit("open", start="far", look=[60])
    assert morning["played"] == ["rest", "finale"]  # 月下是小调，日出是大调
