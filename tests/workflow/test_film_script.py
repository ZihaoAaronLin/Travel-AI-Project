"""片子不许替后台说话。每一站怎么演，只能由报告里的结论决定。

分镜是 JavaScript 写的（static/film/script.js、shots.js），不碰画图，所以能单独拿出来跑：
把报告交给它，每 0.1 秒问一次「现在每座钟什么样」，再在这里检查。电脑上没装 node 就跳过。
"""

import json
import math
import shutil
import subprocess
from pathlib import Path

import pytest

from travelkb.workflow.verify import STATES, StopReport

FILM = Path(__file__).resolve().parents[2] / "src" / "travelkb" / "web" / "static" / "film"
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="没装 node")

ASK = """
import {bays, makeScript} from './script.js';
let text = '';
for await (const part of process.stdin) text += part;
const {report, before, sun} = JSON.parse(text);
const skies = report.days.map(() => ({altitude: sun ?? Array(49).fill(10)}));
const film = makeScript(report, skies, before);
const frames = [];
for (let t = 0; t <= film.duration; t += 0.1) {
  const {hour, feast, gates, lantern, altitude, eye} = film.at(t);
  frames.push({t, hour, feast, lantern, altitude, eye, gates: Object.fromEntries(gates)});
}
const beats = film.beats.map(({stop, from, verdict, to}) => {
  const z = film.z[stop.key]; // 钟在河上哪儿，越往前走越小
  return {key: stop.key, from, verdict, to, z, note: stop.dayNote};
});
console.log(JSON.stringify({duration: film.duration, beats, frames, bays: bays(report, before)}));
"""

HOURS = {"open": "10:00", "close": "18:00", "last_entry": "17:00"}


def one_stop(key: str, state: str, arrive: str | None = "11:00", **more) -> dict:
    status = {"BLOCKER": "CLOSED", "OK": "OPEN", "WARNING": "OPEN"}.get(state)
    made = StopReport(
        key=key, name="甲", arrive=arrive, leave=None, state=state, status=status, **more
    )
    return made.model_dump(mode="json")


def a_report(*days: list[dict]) -> dict:
    return {
        "days": [
            {"day": n, "date": f"2027-01-0{n}", "weekday": None, "note": None, "stops": stops}
            for n, stops in enumerate(days, start=1)
        ]
    }


@pytest.fixture
def film(tmp_path):
    for name in ("script.js", "shots.js", "track.js"):
        shutil.copy(FILM / name, tmp_path)
    (tmp_path / "package.json").write_text('{"type": "module"}')
    (tmp_path / "ask.js").write_text(ASK)

    def run(report: dict, before: dict | None = None, sun: list[float] | None = None) -> dict:
        given = json.dumps({"report": report, "before": before, "sun": sun})
        done = subprocess.run(
            [NODE, "ask.js"], cwd=tmp_path, input=given, capture_output=True, text=True, timeout=30
        )
        assert done.returncode == 0, done.stderr
        return json.loads(done.stdout)

    return run


def looks(film: dict, key: str) -> list[dict]:
    """这一站的钟，从头到尾每一帧的样子。"""
    return [{"t": frame["t"], **frame["gates"][key]} for frame in film["frames"]]


@pytest.mark.parametrize("state", STATES)
def test_only_places_you_can_enter_open_up(film, state):
    made = film(a_report([one_stop("1-1", state, **HOURS), one_stop("1-2", "OK")]))
    verdict = made["beats"][0]["verdict"]
    opened = [look["t"] for look in looks(made, "1-1") if look["aperture"] > 0]

    if state in ("OK", "WARNING"):
        assert opened and min(opened) >= verdict  # 开得了，但不能抢在结论前面开
    else:
        assert opened == []  # 说不准就是不开，一帧都不许


@pytest.mark.parametrize("state", STATES)
def test_red_means_you_cannot_get_in(film, state):
    first = a_report([one_stop("1-1", state)], [one_stop("2-1", "OK")])
    moved = a_report([one_stop("1-1", state, arrive="15:00")], [one_stop("2-1", "OK", "09:00")])
    for made in (film(first), film(moved, before=first)):
        red = any(
            look["tone"] == "red" and look["alarm"] > 0
            for key in ("1-1", "2-1")
            for look in looks(made, key)
        )
        assert red == (state == "BLOCKER")


def test_no_official_hours_no_golden_arc(film):
    made = film(a_report([one_stop("1-1", "OK", **HOURS), one_stop("1-2", "UNKNOWN")]))

    assert max(look["reveal"] for look in looks(made, "1-1")) == pytest.approx(1)
    assert all(look["reveal"] == 0 for look in looks(made, "1-2"))
    assert max(look["mist"] for look in looks(made, "1-2")) == pytest.approx(1)  # 只有雾


def test_clock_stands_at_the_arrival_time_when_the_verdict_falls(film):
    made = film(a_report([one_stop("1-1", "OK", "09:30")], [one_stop("2-1", "BLOCKER", "16:45")]))
    for beat, hour in zip(made["beats"], (9.5, 24 + 16.75), strict=True):
        frame = min(made["frames"], key=lambda one: abs(one["t"] - beat["verdict"]))
        assert frame["hour"] == pytest.approx(hour, abs=0.05)


def test_a_moved_day_is_said_in_the_picture_too(film):
    # 自己选了第 1 天，行程里写的日期就被挪走了。画面里也要说，不能只写在时刻表里
    report = a_report([one_stop("1-1", "OK")], [one_stop("2-1", "OK")])
    report["days"][0]["note"] = "行程写的是 1 月 1 日，按你选的，挪到 1 月 2 日核验。"

    notes = [beat["note"] for beat in film(report)["beats"]]
    assert notes == [report["days"][0]["note"], None]


def test_fireworks_only_when_everything_is_fixed(film):
    bad = a_report([one_stop("1-1", "BLOCKER"), one_stop("1-2", "BLOCKER")])
    half = a_report([one_stop("1-1", "OK"), one_stop("1-2", "BLOCKER")])
    good = a_report([one_stop("1-1", "OK"), one_stop("1-2", "UNKNOWN")])

    def fires(made: dict) -> bool:
        return any(frame["feast"] > 0 for frame in made["frames"])

    assert not fires(film(good))  # 本来就没毛病，不算改好的
    assert not fires(film(half, before=bad))
    assert fires(film(good, before=bad))


def test_long_trip_plays_every_stop_in_order(film):
    days = [[one_stop(f"{d}-{n}", "OK") for n in range(1, 6)] for d in range(1, 5)]
    made = film(a_report(*days))
    times = [time for beat in made["beats"] for time in (beat["from"], beat["verdict"], beat["to"])]

    assert len(made["beats"]) == 20
    assert times == sorted(times)
    assert made["duration"] < 120


def test_the_lantern_dies_at_a_shut_gate_and_drifts_through_an_open_one(film):
    # 河灯代表你。进不去的门，它碰一下就灭，过门那一刻不许亮着；开着的门，它亮着漂过去
    played = film(a_report([one_stop("1", "BLOCKER"), one_stop("2", "OK", "14:00", **HOURS)]))
    lights = [frame["lantern"] for frame in played["frames"]]

    def power_at(gate: dict) -> float:
        pairs = zip(lights, lights[1:], strict=False)
        return next(b["power"] for a, b in pairs if a["z"] >= gate["z"] > b["z"])

    shut, opened = played["beats"]
    assert power_at(shut) < 0.2
    assert power_at(opened) > 0.9


def test_the_lantern_never_jumps_while_it_is_lit(film):
    stops = [one_stop(str(n), state) for n, state in enumerate(sorted(STATES), start=1)]
    frames = film(a_report(stops))["frames"]
    for a, b in zip(frames, frames[1:], strict=False):
        one, two = a["lantern"], b["lantern"]
        if min(one["power"], two["power"]) > 0.1:
            assert abs(two["z"] - one["z"]) < 15, f"第 {b['t']:.1f} 秒"  # 每 0.1 秒最多漂这么远


def biggest_step(values: list[float]) -> float:
    """相邻两帧（隔 0.1 秒）最多差多少。"""
    return max(abs(b - a) for a, b in zip(values, values[1:], strict=False))


def test_night_falls_and_breaks_gradually(film):
    # 过夜时钟点飞快。天色照着钟点直接走的话，天会「啪」一下亮；停在一站时，天色还得是那一刻的
    sun = [-15 + 35 * math.cos((half / 2 - 12) / 12 * math.pi) for half in range(49)]
    made = film(a_report([one_stop("1-1", "OK", "14:00")], [one_stop("2-1", "OK")]), sun=sun)
    seen = [max(frame["altitude"], -18) for frame in made["frames"]]  # 比 -18 度更低也是一样黑

    assert min(seen) == -18  # 真的经过了深夜
    assert biggest_step(seen) < 4
    for beat, half in zip(made["beats"], (28, 22), strict=True):
        frame = min(made["frames"], key=lambda one: abs(one["t"] - beat["verdict"]))
        assert frame["altitude"] == pytest.approx(sun[half], abs=0.5)


def test_the_camera_never_lurches_sideways(film):
    made = film(a_report([one_stop(str(n), state) for n, state in enumerate(sorted(STATES))]))
    assert biggest_step([frame["eye"]["x"] for frame in made["frames"]]) < 3  # 每 0.1 秒几米


def test_the_colonnade_remembers_which_stops_were_mended(film):
    # 柱子滑回去，只给原来进不去、现在改好了的演。一直开着的、没改成的都不演
    before = a_report(
        [one_stop("1-1", "BLOCKER"), one_stop("1-2", "OK"), one_stop("1-3", "BLOCKER")]
    )
    after = a_report([one_stop("1-1", "OK"), one_stop("1-2", "OK"), one_stop("1-3", "BLOCKER")])

    first, fixed = film(before)["bays"], film(after, before)["bays"]
    assert [(bay["kind"], bay["mended"]) for bay in first] == [
        ("shut", False),
        ("open", False),
        ("shut", False),
    ]
    assert [(bay["kind"], bay["mended"]) for bay in fixed] == [
        ("open", True),
        ("open", False),
        ("shut", False),
    ]
