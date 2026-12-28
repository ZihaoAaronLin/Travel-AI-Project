"""声音：该停的时候要停。

有过一层垫底的低音，设定成响一个小时，跟音乐没有关系。音乐放完它照响，听着就是一直嗡嗡的电流声。
这里不听声音，用一块「假声卡」去试 static/film/sound.js：它只记下每个声源几秒开、几秒停。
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
import {makeSound} from './sound.js';
import {BEAT, LENTO, SLOW, SOUNDS} from './score.js';

// 假声卡：节点随便连，参数随便调，只有声源的开和停记下来
function card() {
  const played = [];
  const knob = () => new Proxy({value: 0}, {get: (own, name) => own[name] ?? (() => {})});
  const node = more => {
    const own = {connect: () => {}, ...more};
    return new Proxy(own, {get: (_, name) => (name in own ? own[name] : (own[name] = knob()))});
  };
  const source = () => {
    const life = {from: null, to: null};
    played.push(life);
    return node({start: at => (life.from = at ?? 0), stop: at => (life.to = at ?? 0)});
  };
  const plain = () => node({});
  const context = {
    sampleRate: 100,
    currentTime: 0,
    createBuffer: (_, length) => ({getChannelData: () => new Float32Array(length)}),
    ...{createOscillator: source, createBufferSource: source},
    ...{createGain: plain, createBiquadFilter: plain, createConvolver: plain},
    createDynamicsCompressor: plain,
  };
  return {context, played};
}

const quiet = card();
const offers = Object.keys(makeSound(quiet.context));

const opening = card();
const sound = makeSound(opening.context);
SOUNDS.forEach(one => sound.perform(one, one.at, BEAT / 2));

const slow = card();
const hands = makeSound(slow.context);
LENTO.forEach(one => hands.perform(one, one.at, SLOW / 2));

const names = JSON.parse(process.argv[2]);
const cues = Object.fromEntries(names.map(name => {
  const one = card();
  makeSound(one.context).play(name, 1);
  return [name, one.played];
}));
const last = SOUNDS.at(-1).at;
const [idle, music] = [quiet.played, opening.played];
const left = LENTO.flatMap(one => one.under ?? []).length; // 左手一共几个音
const lento = {played: slow.played, last: LENTO.at(-1).at, left};
console.log(JSON.stringify({offers, last, idle, opening: music, lento, cues}));
"""

# 放映机会叫到的每一种声音，见 player.js 和 script.js
CUES = "rise near open lock shut leap mist twin ghost night rest finale read pull turn".split()
CUES += "dark lift dive bell".split()  # 进柱廊的片头，见 visit.js


@pytest.fixture(scope="module")
def heard(tmp_path_factory) -> dict:
    folder = tmp_path_factory.mktemp("sound")
    for name in ("sound.js", "score.js"):
        shutil.copy(FILM / name, folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)
    asked = [NODE, "ask.js", json.dumps(CUES)]
    done = subprocess.run(asked, cwd=folder, capture_output=True, text=True, timeout=30)
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


def test_turning_the_sound_on_plays_nothing_by_itself(heard):
    assert heard["idle"] == []


def test_the_opening_falls_silent_when_the_music_is_over(heard):
    assert heard["opening"], "一个音都没响"
    assert all(one["to"] is not None for one in heard["opening"]), "有声音开了就没人管它停"
    # 最后那个和弦以后，留几秒余音，就该静
    assert max(one["to"] for one in heard["opening"]) < heard["last"] + 8


def test_the_slow_version_falls_silent_too(heard):
    slow = heard["lento"]
    assert len(slow["played"]) == 24 * 2 + slow["left"]  # 一个音跟一声小铃，再加左手
    assert max(one["to"] for one in slow["played"]) < slow["last"] + 5


@pytest.mark.parametrize("name", CUES)
def test_every_cue_ends_within_a_few_seconds(heard, name):
    played = heard["cues"][name]
    assert played, "叫了它却没有声音"
    assert all(one["to"] is not None and one["to"] - one["from"] < 8 for one in played)


def test_there_is_no_way_to_start_a_sound_that_never_ends(heard):
    # 开场的音、一声提示、调音量，就这三样。谁要是再加一种长音，先在这里过一遍
    assert set(heard["offers"]) == {"perform", "play", "volume"}
