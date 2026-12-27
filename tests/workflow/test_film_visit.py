"""柱廊里演什么：走到圆心、转身、改好以后柱子滑回去，和天亮。

全部只看「进来第几秒」，单独拿出来跑：布景换成一个假的，只记下每一帧要它画成什么样。
亮灯、归位说的都是结论，所以要钉死：进不去的不许亮灯，说不准的不许全亮，改好了的才归位。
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

# 每秒 60 帧往前走。steps：[从第几秒起, 做什么, 给什么]；look：要看哪几秒；
# ready：特写要用的雕像载进来了没有
ASK = """
import {plan, stand} from './colonnade.js';
import {makeVisit} from './visit.js';
const [trip, from, steps, look, ready] = JSON.parse(process.argv[2]);
const stops = kinds => kinds.map(kind => ({kind, dayIndex: 0}));
let made, last, near;
const played = [];
const piazza = {
  WALK: 5.2,
  ready: () => ready,
  load: list => (made = plan(list)),
  plan: () => made,
  places: () => [],
  show: (t, now) => (last = {t, ...now}),
};
let said;
const on = {bays: (_, arrived, day, share) => ([near, said] = [arrived, share])};
const visit = makeVisit(piazza, name => played.push(name), on);
visit.open(stops(trip), from);
const act = {
  trip: kinds => visit.open(stops(kinds), 'here'), // 原地换一份行程
  back: () => visit.open(made.bays, 'near'), // 走开了，再回来
};
const seen = [];
let [todo, wanted, moved] = [[...steps], [...look], 0];
for (let frame = 0; wanted.length; frame++) {
  const now = frame / 60;
  while (todo.length && now >= todo[0][0]) {
    const [, what, value] = todo.shift();
    if (what === 'move') moved = value;
    else (act[what] ?? visit[what])(value);
  }
  visit.show(1 / 60, moved);
  if (now < wanted[0] - 1e-6) continue; // 差一点点不算没到，不然有的隔三帧看，有的隔四帧
  wanted.shift();
  const at = made.bays.map(({at}) => at);
  // 每一站在哪根柱子右边
  const line = made.bays.map(({i}) => made.lines.findIndex(({bay}) => bay === i));
  const astray = stand(made, last.loose).filter(({angle, home}) => Math.abs(angle - home) > 1e-9);
  seen.push({
    ...last,
    ...{at, near_: near, said, lapse: visit.lapse(), astray: astray.length, played: [...played]},
    lit: line.map(n => last.power[n]), // 每一站的灯
    shut: line.map(n => last.loose[n]), // 每一站堵着几成
  });
}
console.log(JSON.stringify(seen));
"""


@pytest.fixture(scope="module")
def visit(tmp_path_factory):
    folder = tmp_path_factory.mktemp("visit")
    for name in ("visit.js", "colonnade.js", "dawn.js", "flight.js", "prelude.js", "track.js"):
        shutil.copy(FILM / name, folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)

    # kinds：每一站是哪一种；look：看第几秒
    def run(*kinds: str, look: list[float], start="here", steps=(), ready=False) -> list[dict]:
        done = subprocess.run(
            [NODE, "ask.js", json.dumps([kinds, start, steps, look, ready])],
            cwd=folder,
            capture_output=True,
            text=True,
            timeout=30,
        )
        assert done.returncode == 0, done.stderr
        return json.loads(done.stdout)

    return run


def frames(start: float, stop: float) -> list[float]:
    """从第几秒到第几秒，每秒看 20 眼。"""
    return [start + n / 20 for n in range(round((stop - start) * 20))]


def test_only_a_stop_you_can_enter_is_fully_lit(visit):
    [now] = visit("open", "shut", "mist", "twin", "ghost", look=[3])
    lit = dict(zip(["open", "shut", "mist", "twin", "ghost"], now["lit"], strict=True))

    assert lit["open"] > 0.9
    assert lit["shut"] == lit["ghost"] == 0  # 进不去的、知识库里没有的，一点灯都没有
    assert 0 < lit["mist"] < 0.5 < lit["twin"] < lit["open"]  # 说不准的只有一点光，等人选的半亮


def test_a_shut_stop_stays_shut(visit):
    # 没改成的，等多久都堵着
    [now] = visit("shut", look=[20])
    assert (now["shut"], now["lit"], now["astray"]) == ([1], [0], 3)


def test_mending_a_stop_slides_its_columns_back(visit):
    # 模型改好了：堵着的柱子滑回去，灯才亮
    before, after = visit("shut", steps=[[1, "trip", ["open"]]], look=[1, 7])

    assert (before["shut"], before["lit"]) == ([1], [0])  # 刚换的那一刻，看着还和原来一样
    assert after["astray"] == 0
    assert after["lit"][0] > 0.9


def test_a_stop_that_moves_leaves_its_old_place_first(visit):
    # 改完以后先后变了：堵着的那一间收拢，不许一下子跳到别处去
    old, new = ["shut", "open", "open"], ["open", "open", "shut"]
    seen = visit(*old, steps=[[1, "trip", new]], look=frames(0.9, 6))

    for a, b in itertools.pairwise(seen):
        for what, most in (("loose", 0.09), ("power", 0.09)):
            moved = [abs(x - y) for x, y in zip(a[what], b[what], strict=True)]
            assert max(moved) <= most  # 每 1/20 秒最多走这么多，看着就是滑
    assert (seen[0]["shut"], seen[-1]["shut"]) == ([1, 0, 0], [0, 0, 1])


def test_the_lamp_comes_on_only_after_the_columns_are_back(visit):
    # 灯先亮的话，堵着的柱间就亮了：那一刻画面在说谎。换来换去都一样
    steps = [
        [1, "trip", ["open", "open"]],
        [6, "trip", ["shut", "open"]],
        [8, "trip", ["open", "shut"]],
    ]
    for now in visit("shut", "shut", steps=steps, look=frames(0, 14)):
        for lit, loose in zip(now["power"], now["loose"], strict=True):
            assert lit < 0.01 or loose < 0.25


def test_columns_go_back_one_after_another(visit):
    times = frames(1, 8)
    seen = visit("shut", "open", "shut", steps=[[1, "trip", ["open"] * 3]], look=times)
    done = [
        next(t for t, now in zip(times, seen, strict=True) if now["shut"][i] == 0) for i in (0, 2)
    ]

    assert done[1] - done[0] > 0.4
    assert seen[-1]["played"] == ["open", "open"]  # 收回去一间响一声


def test_you_arrive_before_the_names_come_out(visit):
    early, late = visit("open", start="far", look=[2, 6])
    assert not early["near_"]
    assert late["near_"]


def test_one_chord_as_the_columns_close_up(visit):
    # 走到圆心响一声就够。原地换一份行程，人没动，不响
    [walked] = visit("open", start="far", look=[7])
    [stayed] = visit("open", start="here", look=[1])
    assert stayed["played"] == []
    # 俯冲一阵风，收拢一个和弦，中间只有小铃；小铃停在和弦前面
    assert [name for name in walked["played"] if name != "bell"] == ["dive", "rest"]
    assert walked["played"][-1] == "rest"


def test_hurrying_gets_you_there_sooner(visit):
    soon, later = visit("open", start="far", steps=[[0.5, "hurry", None]], look=[2, 3])
    assert soon["t"] > 5.2
    assert later["t"] - soon["t"] == pytest.approx(1)  # 到了就恢复平常的快慢


def test_the_bell_rings_faster_and_faster_until_you_land(visit):
    # 冲过来的路上，《钟》里那个高音一声比一声密，停在四排并成一排的那一刻
    looks = frames(0, 5.5)
    counts = [now["played"].count("bell") for now in visit("open", start="far", look=looks)]
    rung = [t for t, a, b in zip(looks[1:], counts, counts[1:], strict=False) if b > a]
    gaps = [b - a for a, b in itertools.pairwise(rung)]

    assert len(rung) >= 6
    assert gaps[-1] < gaps[0] / 2
    assert all(b <= a + 0.051 for a, b in itertools.pairwise(gaps))  # 每 0.05 秒才看一眼


def test_the_close_ups_come_first_and_only_once(visit):
    first, flying = visit("open", start="far", look=[0, 12], ready=True)
    assert first["t"] < -8
    assert first["said"] == 0  # 有特写，字还没出来
    assert flying["t"] > 0
    assert flying["said"] is None  # 起飞以后，那句话和「跳过」都收走

    [back] = visit("open", start="near", look=[0], ready=True)
    assert back["t"] > 0


def test_the_picture_goes_dark_only_before_the_first_flight(visit):
    # 走回来、原地换一份行程，画面一直亮着。有过一次算成了无穷大减无穷大，改好行程以后整屏是黑的
    [first] = visit("open", start="far", look=[0])
    [back] = visit("open", start="near", look=[0])
    [stayed] = visit("shut", start="far", steps=[[8, "trip", ["open"]]], look=[8.1])

    assert first["fade"] > 0.9
    assert back["fade"] == stayed["fade"] == 0


def test_without_the_statue_the_flight_starts_at_once(visit):
    # 雕像是单独的文件，没载进来就不放特写，不能让人对着一片黑等十秒
    [now] = visit("open", start="far", look=[0])
    assert 0 <= now["t"] < 0.1


def test_one_click_skips_the_close_ups(visit):
    steps = [[1.5, "hurry", None]]
    soon, later = visit("open", start="far", steps=steps, look=[1.6, 2.4], ready=True)

    assert 0 <= soon["t"] < 0.3
    assert soon["fade"] > 0.8  # 从黑里亮起来，不是硬切
    assert later["t"] - soon["t"] == pytest.approx(0.8)  # 跳到起飞，不是连飞也快进
    assert not set(later["played"]) & {"fold", "hand", "face", "word", "lift"}  # 跳过去的那几声不补


def test_time_runs_fast_only_while_the_sky_is_turning(visit):
    # 移动延时：飞进来和天亮的时候，水也跟着快；站定了就是平常的水
    times = [1, 2, 6.5, 7.5, 12, 13, 60, 61]
    ahead = [now["lapse"] for now in visit("open", start="far", look=times)]
    flying, standing, turning, morning = [b - a for a, b in itertools.batched(ahead, 2)]

    assert min(flying, turning) > 1
    assert standing == morning == 0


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
    before, after = visit("open", start="far", steps=[[20, "trip", ["shut"]]], look=[19.9, 20.1])
    assert after["dawn"] >= before["dawn"] > 0


def test_coming_back_later_it_is_already_morning(visit):
    # 看过一次日出，再回来就是早晨，不用再等一夜
    [again] = visit("open", start="far", steps=[[40, "back", None]], look=[40.1])
    assert again["dawn"] > 17


def test_daylight_does_not_open_any_door(visit):
    # 天亮了，堵死的还是堵死的，说不准的还是说不准
    [morning] = visit("open", "shut", "mist", "ghost", start="far", look=[40])
    lit = dict(zip(["open", "shut", "mist", "ghost"], morning["lit"], strict=True))

    assert lit["shut"] == lit["ghost"] == 0 < lit["mist"] < lit["open"]
    assert morning["astray"] == 3


def test_the_sunrise_is_heard_once(visit):
    [morning] = visit("open", start="far", look=[60])
    chords = [name for name in morning["played"] if name in ("rest", "finale")]
    assert chords == ["rest", "finale"]  # 月下是小调，日出是大调
