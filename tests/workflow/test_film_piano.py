"""琴声：音乐和带音高的提示，都弹在一架真的施坦威上，不许再用合成的音。

录音放在 static/vendor/steinway/，来历和许可写在那里的 README。
这里还是用一块假声卡去试 static/film/sound.js：记下用了哪种声源、按了哪些键。
"""

import hashlib
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

from .test_web import http, llm  # noqa: F401  后台用同一套

STATIC = Path(__file__).resolve().parents[2] / "src" / "travelkb" / "web" / "static"
PIANO = STATIC / "vendor" / "steinway"
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="没装 node")

ASK = """
import {makeSound} from './sound.js';
import {BEAT, LENTO, SLOW, SOUNDS} from './score.js';
import {RECORDINGS} from './steinway.js';

const made = {oscillator: 0, recording: 0, noise: 0};
const pressed = []; // 按了哪个键，用的第几条录音
const knob = () => new Proxy({value: 0}, {get: (own, name) => own[name] ?? (() => {})});
const node = more => {
  const own = {connect: () => {}, start: () => {}, stop: () => {}, ...more};
  return new Proxy(own, {get: (_, name) => (name in own ? own[name] : (own[name] = knob()))});
};
const source = () => {
  const own = node({});
  return new Proxy(own, {set: (_, name, value) => {
    if (name !== 'buffer') return Reflect.set(own, name, value);
    if (value.key) pressed.push([value.key, value.take]);
    made[value.key ? 'recording' : 'noise']++;
    return true;
  }});
};
const context = {
  sampleRate: 100,
  currentTime: 0,
  createBuffer: (_, length) => ({getChannelData: () => new Float32Array(length)}),
  createOscillator: () => (made.oscillator++, node({})),
  createBufferSource: source,
  ...{createGain: () => node({}), createBiquadFilter: () => node({})},
  ...{createConvolver: () => node({}), createDynamicsCompressor: () => node({})},
};

// 假的琴：哪个键都有两条录音，好看出是不是轮着用
const piano = {get: key => ['a', 'b'].map(take => ({buffer: {key, take}, from: 0}))};
const sound = makeSound(context, piano);
SOUNDS.forEach(one => sound.perform(one, one.at, BEAT / 2));
const opening = pressed.splice(0);
LENTO.forEach(one => sound.perform(one, one.at, SLOW / 2));
const lento = pressed.splice(0);
JSON.parse(process.argv[2]).forEach(name => {
  for (let i = 0; i < 6; i++) sound.play(name, 1); // 有的提示每次弹得不一样，多叫几遍
});
console.log(JSON.stringify({made, opening, lento, cues: pressed, recordings: RECORDINGS}));
"""

CUES = "rise near open lock shut leap mist twin ghost night rest finale read pull turn".split()
CUES += "dark lift dive bell".split()  # 进柱廊的片头


@pytest.fixture(scope="module")
def played(tmp_path_factory) -> dict:
    folder = tmp_path_factory.mktemp("piano")
    for name in ("sound.js", "score.js", "steinway.js"):
        shutil.copy(STATIC / "film" / name, folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)
    asked = [NODE, "ask.js", json.dumps(CUES)]
    done = subprocess.run(asked, cwd=folder, capture_output=True, text=True, timeout=30)
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


def test_no_note_is_synthesised(played):
    assert played["made"]["recording"] > 150
    assert played["made"]["oscillator"] == 0


def test_every_key_played_has_a_recording(played):
    recorded = {name[:-1] for name in played["recordings"]}
    assert {key for key, _ in played["opening"] + played["lento"] + played["cues"]} <= recorded


def test_the_list_and_the_folder_agree(played):
    # 名单上有、文件夹里没有，那个键就哑了；文件夹里有、名单上没有，就是白占地方
    files = {path.stem.replace("s", "#") for path in PIANO.glob("*.mp3")}
    assert set(played["recordings"]) == files


def test_a_key_struck_again_and_again_never_sounds_identical(played):
    # 高音升 D 响二十几次。每次都放同一条录音，听着就像机器
    bell = [take for key, take in played["opening"] if key == "D#7"]
    assert len(bell) > 20
    assert all(a != b for a, b in zip(bell, bell[1:], strict=False))
    assert {"D#7a", "D#7b"} <= set(played["recordings"])


def test_the_recordings_are_free_to_share():
    readme = (PIANO / "README.md").read_text(encoding="utf-8")
    assert "CC0" in readme and "Steinway" in readme and "github.com/sgossner/VCSL" in readme
    assert "CC0 1.0 Universal" in (PIANO / "LICENSE").read_text(encoding="utf-8")


def test_the_recordings_are_the_ones_we_checked():
    # 全部文件按名字排好连在一起算指纹，README 里写着那一串
    whole = hashlib.sha256()
    for path in sorted(PIANO.glob("*.mp3")):
        whole.update(path.name.encode() + path.read_bytes())
    readme = (PIANO / "README.md").read_text(encoding="utf-8")
    assert re.search(r"^\s*([0-9a-f]{64})$", readme, re.M)[1] == whole.hexdigest()


def test_the_page_can_fetch_them(http):  # noqa: F811
    reply = http.get("/static/vendor/steinway/Ds5a.mp3")
    assert reply.status_code == 200
    assert reply.headers["content-type"] == "audio/mpeg"
