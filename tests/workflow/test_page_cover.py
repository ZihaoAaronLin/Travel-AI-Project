"""封面上那段自己拍的片子，页面这一半：谁先演、什么时候让开。写在 static/cover.js 里。

片子先放，天黑透了化进开场。最要紧的一条：片子无论出什么岔子，开场都一定会接上，而且只接一次。
开场最后钟的光圈旋开，里面放的是同一段片子的夜景，循环着放，不许放到白天。

不开浏览器：拿一个假的 <video> 去试，它只记下被叫去做什么。
"""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

PAGE = Path(__file__).resolve().parents[2] / "src" / "travelkb" / "web" / "static"
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="没装 node")

# steps：[做什么, 给什么]。time 是片子放到第几秒；wait 是过了几秒；leave、glow 是页面叫的
ASK = """
import {makeCover} from './cover.js';
const [steps, long] = JSON.parse(process.argv[2]);
const heard = {}, timers = [];
const log = {begun: [], moves: [], plays: 0, pauses: 0, dropped: []};
const video = {
  ...{duration: long, currentTime: 0, paused: true, seeking: false},
  style: {setProperty() {}},
  addEventListener: (name, f) => (heard[name] ??= []).push(f),
  play() { this.paused = false; log.plays++; return Promise.resolve(); },
  pause() { this.paused = true; log.pauses++; },
  removeAttribute: name => log.dropped.push(name),
  load: () => log.dropped.push('load'),
  animate(frames, how) {
    log.moves.push({frames, ...how});
    return {finished: new Promise(() => {})};
  },
};
const later = (f, ms) => timers.push({f, left: ms});
const cover = makeCover(video, seconds => log.begun.push(seconds), later);
const tell = name => {
  if (name === 'ended') video.paused = true; // 真的 <video> 放到头，自己就停了
  (heard[name] ?? []).forEach(f => f());
};
let glowing = null;
const act = {
  start: () => cover.start(),
  tell,
  time: at => { video.currentTime = at; tell('timeupdate'); },
  wait(s) {
    for (const one of timers.splice(0)) {
      one.left -= s * 1000;
      if (one.left <= 0) one.f();
      else timers.push(one);
    }
  },
  leave: () => cover.leave(),
  glow: open => (glowing = cover.glow(open) !== null),
};
const seen = steps.map(([what, value]) => {
  act[what](value);
  return {holds: cover.holds(), paused: video.paused, at: video.currentTime, glowing};
});
console.log(JSON.stringify({...log, seen}));
"""


@pytest.fixture(scope="module")
def cover(tmp_path_factory):
    folder = tmp_path_factory.mktemp("cover")
    shutil.copy(PAGE / "cover.js", folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)

    def run(*steps: list, long=21.7) -> dict:
        done = subprocess.run(
            [NODE, "ask.js", json.dumps([steps, long])],
            cwd=folder,
            capture_output=True,
            text=True,
            timeout=30,
        )
        assert done.returncode == 0, done.stderr
        return json.loads(done.stdout)

    return run


ROLLING = [["start", None], ["tell", "playing"]]
WATCHED = [*ROLLING, ["time", 21.7], ["tell", "ended"]]  # 看完了


def test_the_film_goes_first_and_the_opening_waits(cover):
    told = cover(*ROLLING, ["time", 5], ["time", 15])
    assert told["begun"] == []
    assert all(now["holds"] for now in told["seen"])


def test_the_night_melts_into_the_opening(cover):
    told = cover(*ROLLING, ["time", 18], ["time", 19.5], ["time", 20], ["tell", "ended"])
    assert len(told["begun"]) == 1  # 开场只接一次
    assert [now["holds"] for now in told["seen"]] == [True, True, True, False, False, False]
    fade = next(m for m in told["moves"] if m["frames"][-1].get("opacity") == 0)
    assert 2000 <= fade["duration"] <= 3500  # 慢慢化进去，不是切


def test_the_picture_comes_down_from_the_dome_to_the_bridge(cover):
    told = cover(*ROLLING)
    descent = next(m for m in told["moves"] if "transform" in m["frames"][0])
    first, last = (float(f["transform"].split("*")[1].strip(" )")) for f in descent["frames"])
    assert 0 <= first < last <= 1
    assert descent["duration"] == pytest.approx(21700)  # 片子放多久，镜头就落多久


def test_a_film_that_will_not_play_keeps_nobody_waiting(cover):
    broken = cover(["start", None], ["tell", "error"])
    stuck = cover(["start", None], ["wait", 2], ["wait", 2])

    assert len(broken["begun"]) == len(stuck["begun"]) == 1
    assert not broken["seen"][-1]["holds"]
    assert not stuck["seen"][-1]["holds"]


def test_a_film_that_never_started_stops_downloading(cover):
    # 没放成的，就别在后台接着下载了，网速留给后面的照片。放起来过的留着，钟心里还要用
    late = cover(["start", None], ["wait", 4])
    watched = cover(*WATCHED)
    assert late["dropped"] == ["src", "load"]
    assert watched["dropped"] == []


def test_a_film_that_falls_behind_gives_way(cover):
    # 网慢，放到一半没跟上：停住不动就让开，不让人对着一张僵住的画面；只顿了一下又接着放的，不算
    stuck = cover(*ROLLING, ["time", 5], ["tell", "waiting"], ["wait", 1], ["wait", 1])
    again = [["tell", "playing"], ["wait", 5], ["time", 6]]
    blip = cover(*ROLLING, ["time", 5], ["tell", "waiting"], ["wait", 1], *again)

    assert len(stuck["begun"]) == 1 and not stuck["seen"][-1]["holds"]
    assert blip["begun"] == [] and blip["seen"][-1]["holds"]


def test_whoever_starts_working_does_not_have_to_watch(cover):
    # 看到一半就按了核验、点了时刻表、开了声音：马上让开，之后片子自己放完也不再抢
    told = cover(*ROLLING, ["time", 6], ["leave", None], ["time", 20], ["tell", "ended"])
    assert len(told["begun"]) == 1
    fade = next(m for m in told["moves"] if m["frames"][-1].get("opacity") == 0)
    assert fade["duration"] <= 1000


def test_the_iris_shows_only_the_night_and_loops(cover):
    told = cover(
        *WATCHED,
        ["glow", 0],
        ["glow", 0.4],
        ["time", 15],
        ["glow", 0.7],
        ["time", 21.65],
        ["glow", 0.7],
    )
    closed, opened, _, going, _, again = told["seen"][len(WATCHED) :]

    assert closed["paused"] and not closed["glowing"]  # 光圈关着，片子歇着，省电
    assert opened["glowing"] and not opened["paused"]
    assert opened["at"] > 21.7 * 0.4  # 从灯都亮了以后放起
    assert going["at"] == 15  # 放着的时候不去动它
    assert 21.7 * 0.4 < again["at"] < 15  # 放到头，回到入夜的时候，不回到黄昏


def test_the_iris_stays_dark_if_the_film_is_broken(cover):
    told = cover(["start", None], ["tell", "error"], ["glow", 0.7])
    assert not told["seen"][-1]["glowing"]
