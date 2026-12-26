"""钟楼里那盏灯：只有光，没有字。

演什么、谁先谁后写在 static/film/watch.js 里，不碰画图，单独拿出来跑。下面给它一座「假钟楼」，
记下它在第几秒叫了哪样东西、给了什么。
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
import {makeWatch} from './watch.js';
const [act, given, seconds] = JSON.parse(process.argv[2]);
const log = [];
let now = 0;
const answers = {waiting: () => 0.5, stream: () => 1.2, flood: () => 1.2};
const works = new Proxy({state: {}}, {
  get: (all, name) => all[name] ?? ((...args) => {
    if (name !== 'waiting') log.push({at: now, name, args});
    return answers[name]?.();
  }),
});
const note = name => (...args) => log.push({at: now, name, args});
const watch = makeWatch(works, note('play'), {watch: note('tell')});
watch[act](...given, ...(act === 'conclude' ? [note('done')] : []));
for (; now < seconds; now += 0.05) watch.step(0.05);
console.log(JSON.stringify(log));
"""


def stop(name: str, state: str, hour: float | None = 10) -> dict:
    return {"name": name, "state": state, "hour": hour, "openAt": 9, "closeAt": 17}


@pytest.fixture(scope="module")
def tower(tmp_path_factory):
    folder = tmp_path_factory.mktemp("tower")
    for name in ("watch.js", "track.js"):
        shutil.copy(FILM / name, folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)

    def run(act: str, *given, seconds=30) -> list[dict]:
        asked = json.dumps([act, given, seconds])
        done = subprocess.run(
            [NODE, "ask.js", asked], cwd=folder, capture_output=True, text=True, timeout=30
        )
        assert done.returncode == 0, done.stderr
        return json.loads(done.stdout)

    return run


STOPS = [stop("城门塔", "BLOCKER"), stop("使徒塔", "OK"), stop("渔人堡", "NEEDS_CHOICE", None)]
LAMP = {"rain", "stream", "flood"}  # 往灯上放光的只有这三样


def calls(log: list[dict], name: str) -> list[list]:
    return [one["args"] for one in log if one["name"] == name]


@pytest.mark.parametrize(
    ("act", "given"), [("replay", [STOPS]), ("think", []), ("conclude", [1]), ("conclude", [0.5])]
)
def test_the_lamp_shows_light_and_never_words(tower, act, given):
    # Aaron：字顺着玻璃丝往下淌，瘆人；「改好了」挂在灯上，难看。灯上只许有光
    log = tower(act, *given)

    onto_lamp = [one for one in log if one["name"] in LAMP]
    assert onto_lamp
    drives = LAMP | {"close", "face", "flash", "reset", "play", "tell", "done"}
    assert {one["name"] for one in log} <= drives
    assert not any(isinstance(v, str) for one in onto_lamp for v in flat(one["args"]))
    assert "fillText" not in (FILM / "tape.js").read_text(encoding="utf-8")


def flat(value):
    if isinstance(value, dict):
        value = list(value.values())
    if not isinstance(value, list):
        return [value]
    return [v for one in value for v in flat(one)]


def test_red_only_lights_on_the_floor(tower):
    # 流下来的光不分红绿，只带「流向几点」；颜色只交给地上那圈钟点
    log = tower("replay", [stop("城门塔", "BLOCKER")])

    assert calls(log, "stream") == [[10]]
    assert [ink for _, ink in calls(log, "face")] == ["shut"]


def test_the_verdict_waits_for_the_light_to_land(tower):
    log = tower("replay", [stop("使徒塔", "OK")])
    at = {
        one["args"][0]["kind"] if one["name"] == "tell" else one["name"]: one["at"] for one in log
    }

    assert at["stop"] <= at["stream"] < at["verdict"] < at["end"]
    assert at["verdict"] >= at["stream"] + 1.2 - 0.06


@pytest.mark.parametrize("share", [0, 0.5, 1])
def test_the_ring_closes_only_as_far_as_things_were_fixed(tower, share):
    # 改成一半，金圈就只画一半，不许画满
    log = tower("conclude", share)

    assert calls(log, "flood") == calls(log, "close") == [[share]]
    names = [one["name"] for one in log]
    assert names.index("flood") < names.index("close") < names.index("done")
