"""柱廊里演什么：片头、飞进来、停在石盘上、转身、改好以后门落下去灯亮起来，和天亮。

全部只看「第几秒」，单独拿出来跑：布景换成一个假的，只记下每一帧要它画成什么样。
亮灯、关门说的都是结论，所以要钉死：进不去的不许亮灯，说不准的不许全亮；柱子从头到尾一根都不动。
"""

import itertools
import json
import shutil
import subprocess
from pathlib import Path

import pytest

FILM = Path(__file__).resolve().parents[2] / "src" / "travelkb" / "web" / "static" / "film"
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="没装 node")

# 每秒 60 帧往前走。steps：[从第几秒起, 做什么, 给什么]；look：要看哪几秒，都从进来那一刻算起
ASK = """
import {plan} from './arm.js';
import {LANDING} from './arrive.js';
import {REEL} from './reel.js';
import {NAMED, makeVisit} from './visit.js';
const [trip, from, steps, look] = JSON.parse(process.argv[2]);
const stops = kinds => kinds.map(kind => ({kind, dayIndex: 0}));
let last, near, said;
const played = [];
const set = {places: () => [], show: (t, now) => (last = {t, ...now})};
const on = {bays: (_, arrived, day, share) => ([near, said] = [arrived, share])};
const visit = makeVisit(set, name => played.push(name), on);
let now = stops(trip);
visit.open(now, from === 'here' ? NAMED : undefined); // 不说从第几秒，就是从头放
const act = {
  trip: kinds => visit.swap((now = stops(kinds))), // 原地换一份行程
  back: () => visit.open(now), // 走开了，再回来
};
const seen = [];
let [todo, wanted, moved] = [[...steps], [...look], 0];
for (let frame = 0; wanted.length; frame++) {
  const s = frame / 60;
  while (todo.length && s >= todo[0][0]) {
    const [, what, value] = todo.shift();
    if (what === 'move') moved = value;
    else (act[what] ?? visit[what])(value);
  }
  visit.show(1 / 60, moved);
  if (s < wanted[0] - 1e-6) continue; // 差一点点不算没到，不然有的隔三帧看，有的隔四帧
  wanted.shift();
  const slots = plan(now).map(({slot}) => slot);
  const own = list => slots.map(slot => list[slot]); // 每一站那一间
  seen.push({...last, near, said, played: [...played], lit: own(last.power), gate: own(last.shut)});
}
console.log(JSON.stringify({LANDING, REEL, seen}));
"""


@pytest.fixture(scope="module")
def visit(tmp_path_factory):
    folder = tmp_path_factory.mktemp("visit")
    for name in "visit arm arrive dawn reel score track".split():
        shutil.copy(FILM / f"{name}.js", folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)

    # kinds：每一站是哪一种；look：看第几秒；start：far 从片头开始，here 已经站在石盘上
    def run(*kinds: str, look: list[float], start="here", steps=()) -> list[dict]:
        done = subprocess.run(
            [NODE, "ask.js", json.dumps([kinds, start, steps, look])],
            cwd=folder,
            capture_output=True,
            text=True,
            timeout=30,
        )
        assert done.returncode == 0, done.stderr
        told = json.loads(done.stdout)
        run.REEL, run.LANDING = told["REEL"], told["LANDING"]
        return told["seen"]

    run("open", look=[0])  # 先跑一次，后面好用这两个数
    return run


def frames(start: float, stop: float) -> list[float]:
    """从第几秒到第几秒，每秒看 20 眼。"""
    return [start + n / 20 for n in range(round((stop - start) * 20))]


# ---- 灯和门 ----


def test_only_a_stop_you_can_enter_is_fully_lit(visit):
    [now] = visit("open", "shut", "mist", "twin", "ghost", look=[4])
    lit = dict(zip(("open", "shut", "mist", "twin", "ghost"), now["lit"], strict=True))
    assert lit["open"] > 0.95
    assert lit["shut"] == 0
    assert 0.2 < lit["mist"] < 0.5
    assert 0.45 < lit["twin"] < 0.8
    assert lit["ghost"] == 0
    assert now["gate"] == [0, 1, 0, 0, 0]  # 只有进不去的才关门


def test_bays_without_a_stop_stay_dark_and_open(visit):
    [now] = visit("open", "shut", look=[4])
    assert sum(one > 0 for one in now["power"]) == 1
    assert sum(one > 0 for one in now["shut"]) == 1


def test_a_shared_bay_is_only_as_good_as_its_worst_stop(visit):
    # 四十站挤三十二间：同一间里有一站进不去，这一间就关着
    kinds = ["open"] * 40
    kinds[7] = "shut"
    [now] = visit(*kinds, look=[4])
    slot = [i for i, one in enumerate(now["shut"]) if one > 0]
    assert len(slot) == 1
    assert now["power"][slot[0]] == 0


def test_mending_a_stop_lowers_its_gate_then_lights_its_lamp(visit):
    before, during, after = visit(
        "shut", look=[2, 3.4, 8], steps=[[2.5, "trip", ["open"]]], start="here"
    )
    assert (before["gate"], before["lit"]) == ([1], [0])
    assert 0 < during["gate"][0] < 1
    assert during["lit"][0] < 0.01
    assert after["gate"] == [0]
    assert after["lit"][0] > 0.95
    assert after["played"].count("open") == 1


@pytest.mark.parametrize(
    ("before", "after"),
    [(["shut", "open"], ["open", "shut"]), (["open"] * 3, ["shut"] * 3), (["shut"] * 4, ["open"])],
)
def test_no_bay_is_ever_lit_behind_a_gate(visit, before, after):
    # 灯先亮的话，关着门的那间就亮了：那一刻画面在说谎。换来换去都一样
    steps = [[1, "trip", after], [6, "trip", before]]
    seen = visit(*before, look=frames(0, 12), steps=steps)
    for now in seen:
        for lit, gate in zip(now["power"], now["shut"], strict=True):
            assert lit < 0.01 or gate < 0.25
    for a, b in itertools.pairwise(seen):  # 也不许一下子跳过去
        for what in ("power", "shut"):
            assert max(abs(x - y) for x, y in zip(a[what], b[what], strict=True)) < 0.12


def test_gates_go_down_one_after_another(visit):
    seen = visit(*["shut"] * 4, look=frames(1, 7), steps=[[1, "trip", ["open"] * 4]])
    done = [next(n for n, now in enumerate(seen) if now["gate"][i] == 0) for i in range(4)]
    assert done == sorted(set(done))


# ---- 进来 ----


def test_every_time_you_come_in_it_plays_from_the_start(visit):
    # Aaron：每次点进去都重放一遍
    first, morning, again, later = visit(
        "open", look=[0, 54.9, 55.02, 56], start="far", steps=[[55, "back", None]]
    )
    assert first["t"] == pytest.approx(-visit.REEL, abs=0.05)
    assert morning["dawn"] > 5
    assert again["t"] == pytest.approx(-visit.REEL, abs=0.06)
    assert later["t"] == pytest.approx(-visit.REEL + 1, abs=0.06)
    assert again["dawn"] == 0  # 天也从夜里重新开始


def test_the_words_come_as_the_columns_close_up_and_leave_before_the_names(visit):
    arrive = visit.REEL + visit.LANDING
    seen = visit("open", look=frames(0, arrive + 5), start="far")
    said = [now["t"] for now in seen if (now["said"] or 0) > 0.5]
    assert said
    assert abs(said[0] - visit.LANDING) < 0.8  # 四排并成一排的那一刻
    assert said[-1] - said[0] > 1.2  # 够读完
    named = next(now["t"] for now in seen if now["near"])
    assert named > said[-1]
    for now in seen:
        assert (now["said"] is None) == now["near"]  # 名字没出来以前，都还算片子里


def test_the_lamps_come_on_one_by_one_after_you_have_landed(visit):
    arrive = visit.REEL + visit.LANDING
    seen = visit(*["open"] * 5, look=frames(arrive - 3, arrive + 5), start="far")
    on = [next(n for n, now in enumerate(seen) if now["lit"][i] > 0.5) for i in range(5)]
    assert on == sorted(set(on))
    assert seen[on[0]]["t"] > visit.LANDING - 0.6


def test_one_chord_as_the_columns_close_up(visit):
    arrive = visit.REEL + visit.LANDING
    before, after = visit("open", look=[arrive - 1.5, arrive + 0.5], start="far")
    assert "rest" not in before["played"]
    assert after["played"].count("rest") == 1


def test_the_bell_rings_faster_and_faster_until_you_land(visit):
    arrive = visit.REEL + visit.LANDING
    seen = visit("open", look=frames(visit.REEL, arrive + 1), start="far")
    counts = [now["played"].count("bell") for now in seen]
    at = [n for n, (a, b) in enumerate(itertools.pairwise(counts)) if b > a]
    gaps = [b - a for a, b in itertools.pairwise(at)]
    assert len(at) >= 6
    assert all(b <= a + 1 for a, b in itertools.pairwise(gaps))


def test_one_click_skips_to_the_dome_another_hurries_you_down(visit):
    [dome] = visit("open", look=[2.1], start="far", steps=[[2, "hurry", None]])
    assert 0 <= dome["t"] < 0.3
    assert dome["played"].count("lift") == 1  # 跳过去的那几声不补
    assert sum(isinstance(one, dict) for one in dome["played"]) <= 3  # 片头那 24 个音，只听到头几个
    [there] = visit(
        "open", look=[5.2], start="far", steps=[[2, "hurry", None], [2.5, "hurry", None]]
    )
    assert there["t"] >= visit.LANDING
    [still] = visit("open", look=[5], start="here", steps=[[4, "hurry", None]])
    assert still["t"] < visit.LANDING + 8  # 已经站在石盘上，再点也不会快进


@pytest.mark.parametrize("skipped", [False, True])
def test_the_view_from_the_dome_comes_up_out_of_the_dark(visit, skipped):
    # 片头最后一个镜头是暗下去的，穹顶那张也要慢慢亮起来，不许从黑里一下子跳出来
    lands = 2 if skipped else visit.REEL
    steps = [[2, "hurry", None]] if skipped else []
    seen = visit("open", look=frames(lands + 0.05, lands + 2), start="far", steps=steps)
    fades = [now["fade"] for now in seen if now["t"] >= 0]
    assert fades[0] > 0.9
    assert fades[-1] == 0
    assert all(0 <= a - b < 0.13 for a, b in itertools.pairwise(fades))


def test_it_goes_dark_only_when_you_come_in(visit):
    start, soon, swapped = visit(
        "open", look=[0, 40.0, 41.1], start="far", steps=[[41, "trip", ["shut"]]]
    )
    assert start["fade"] > 0.9
    assert soon["fade"] == 0
    assert swapped["fade"] == 0


@pytest.mark.parametrize("when", ["film", "flight", "landing"])
def test_a_trip_changed_on_the_way_does_not_stop_the_film(visit, when):
    # 片子还没放完就换了行程（滚下去选了同名）：接着放，不许跳，不许黑；踏上石盘看到的是新的那一份
    arrive = visit.REEL + visit.LANDING
    at = {"film": 3, "flight": visit.REEL + 4, "landing": arrive + 0.5}[when]
    steps = [[at, "trip", ["open", "shut"]]]
    seen = visit("shut", "open", look=frames(1, arrive + 6), start="far", steps=steps)
    for a, b in itertools.pairwise(seen):
        assert 0 < b["t"] - a["t"] < 0.1
    for now in seen:
        assert now["fade"] == 0 or 0 <= now["t"] < 1  # 只有上到穹顶那一下，是从黑里亮起来的
        if now["t"] < visit.LANDING - 0.4:  # 还没踏上石盘，一盏灯都不许先亮，门落下去也不出声
            assert max(now["power"]) == 0
            assert "open" not in now["played"]
    assert seen[-1]["gate"] == [0, 1]
    assert seen[-1]["lit"][0] > 0.95
    assert seen[-1]["lit"][1] == 0


# ---- 站在石盘上 ----


def test_turning_faces_the_stop_without_swinging_past_it(visit):
    seen = visit(*["open"] * 6, look=frames(1, 7), steps=[[1, "face", 5]])
    turns = [now["turn"] for now in seen]
    assert turns[0] == pytest.approx(0, abs=0.02)
    assert turns[-1] == pytest.approx(max(turns), abs=1e-3)
    assert max(turns) > 0.4
    assert seen[-1]["zoom"] > 0.95


def test_a_moving_hand_leans_a_little_and_a_still_one_comes_back(visit):
    rest, moving, back = visit(
        "open", look=[1, 2, 7], steps=[[1.2, "move", 0.08], [2.1, "move", 0]]
    )
    assert rest["aside"] == pytest.approx(0, abs=1e-6)
    assert 0.1 < abs(moving["aside"]) <= 1.2
    assert abs(back["aside"]) < 0.01


# ---- 天亮 ----


def test_day_breaks_only_after_you_have_arrived(visit):
    arrive = visit.REEL + visit.LANDING
    landing, later = visit("open", look=[arrive, arrive + 20], start="far")
    assert landing["dawn"] == 0
    assert later["dawn"] > 5


def test_changing_the_trip_does_not_turn_the_clock_back(visit):
    before, after = visit("open", look=[20, 20.2], steps=[[20.1, "trip", ["shut"]]])
    assert 0 < before["dawn"] < after["dawn"]


def test_daylight_does_not_open_any_door(visit):
    night, morning = visit("shut", "mist", look=[2, 40])
    assert morning["dawn"] > 16
    for now in (night, morning):
        assert now["gate"] == [1, 0]
        assert now["lit"][0] == 0
        assert now["lit"][1] < 0.5


def test_the_sunrise_is_heard_once(visit):
    [now] = visit("open", look=[40])
    assert now["played"].count("finale") == 1
