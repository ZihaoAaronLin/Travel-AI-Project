"""开场那座钟是用李斯特《钟》的第一句拼起来的：24 个音，一个音一个钟点。

音符写在 static/film/score.js 里，不碰画图，单独拿出来跑。下面这张单子是照着乐谱抄的：
《帕格尼尼大练习曲》第三首，S.141，第 4 小节后半到第 8 小节，右手下声部。代码里的必须一字不差。
"""

import json
import math
import shutil
import subprocess
from pathlib import Path

import pytest

FILM = Path(__file__).resolve().parents[2] / "src" / "travelkb" / "web" / "static" / "film"
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="没装 node")

# x 是重升号。每行一个小节，头一行是弱起
AS_PRINTED = """
D#5 D#6 D#6 C#6
B5 B5 A#5 G#5 Fx5 G#5
A#5 D#5 D#5 E5 D#5 C#5
B4 B4 A#4 G#4 Fx4 G#4
A#4 D#4
""".split()

# 同一段的左手和弦：第几个旋律音底下，按哪几个键
LEFT_HAND = {
    5: "G#3 D#4 B4",
    8: "B3 G#4 D#5",
    11: "D#4 A#4 Fx5",
    14: "Fx4 A#4",
    17: "G#4",
    20: "B3 Cx4 E#4",
    23: "D#4 Fx4",
}

# 旋律之前的引子：离第一个旋律音还有几拍，按哪两个键。
# 从第 2 小节第 5 拍起；弱起在第 4 小节第 3 拍，前面空一拍
INTRO = """
10 D#6 D#7
9 D#6 D#7
8 D#6 D#7
7 D#4 D#5
6 D#6 D#7
5 D#6 D#7
4 D#4 D#5
3 D#6 D#7
2 D#6 D#7
""".strip().splitlines()

# 后半句，第 8 小节第 3 拍起，每行一个小节。
# 一拍写作「正拍/后半拍」，+ 后面是同时按下去的别的音。
# 第 10 小节最后一拍，右手是升 C、升 D 两个音一起按：
# 谱子这么写，两份钢琴家的演奏记录也这么弹
ANSWER = """
D#5/D#6 D#6/D#7 D#6/D#7 C#6/D#7
B5/D#7+G#3,D#4,B4 B5/D#7 A#5/D#7 G#5/D#7+B3,G#4,D#5 Fx5/D#7 G#5/D#7
A#5/D#7+D#4,A#4,Fx5 D#5/D#7 D#5/D#6 E5/D#6+Fx4,A#4 D#5/D#6 D#5/D#6+C#5
D#5/D#6+G#4,B4 G#5/B5 D#6/D#7 D#5/D#6+D#4,Fx4,C#5 Fx5/A#5 D#6/D#7
G#3/D#4 B4/G#5 D#5/D#6
""".split()

# 第二遍主题，第 12 小节第 4 拍起，每行一个小节，写法同上；~ 后面是抢在拍子前面的装饰音。
# 弹到第 20 小节，谱子在这里画了双小节线，下一段转到 B 大调。三份演奏记录对过
AGAIN = """
D#7/D#6 D#7/D#6 D#7/C#6
B5/D#7+G#2~C#6 B5/D#7+D#3,B3 A#5/D#7 G#5/D#7+B2~A#5 Fx5/D#7+G#3,D#4 G#5/D#7
A#5/D#7+D#3~Fx5,G#5 D#5/D#7+A#3,Fx4 D#5/D#6 E5/D#6+Fx4,A#4~F#5 D#5/D#6+Fx4,A#4 C#5/D#6
B4/D#6+G#4~C#5 B4/D#6+G#4 A#4/D#6 G#4/D#6+B3,Cx4,E#4~A#4 Fx4/D#6+B3,Cx4,E#4 G#4/D#6
A#4/D#6+D#3,Fx4 D#4/D#5 D#5/D#6 D#6/D#7 D#6/D#7 C#6/D#7
B5/D#7+G#2~C#6 B5/D#7+D#3,B3 A#5/D#7 G#5/D#7+B2~A#5 Fx5/D#7+G#3,D#4 G#5/D#7
A#5/D#7+D#3~Fx5,G#5 D#5/D#7+A#3,Fx4 D#5/D#6
  E5/G#6+C#4,G#4,A#4~F#5 D#5/G#6+D#4,G#4,A#4 C#5/G#6+E4,G#4,A#4
D#5/D#6+D#4,G#4,B4 G#5/B5 D#6/D#7 D#5/D#6+D#3,C#4,Fx4 Fx5/A#5 D#6/D#7
G#2/B3 D#4/G#4 D#5/G#5 B5/D#6 G#6
""".split()


def number(name: str) -> int:
    """第几个键：D#5 是 75，A4 是 69。x 是重升。"""
    letter = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}[name[0]]
    return 12 * (int(name[-1]) + 1) + letter + {"#": 1, "x": 2}.get(name[1], 0)


def hz(name: str) -> float:
    return 440 * 2 ** ((number(name) - 69) / 12)


ASK = """
import * as score from './score.js';
const {MELODY, BELLS, BARS, STRIKES, HARP, INTRO, ANSWER, CODA, SOUNDS, BEAT} = score;
const {AGAIN, LIGHTS, LENTO, SLOW} = score;
const {frequency, staffStep} = score;
const notes = MELODY.map((note, i) => {
  return {note, bell: BELLS[i], at: STRIKES[i], hz: frequency(note), step: staffStep(note)};
});
const [e, f] = [staffStep('E4'), staffStep('F5')];
const sounds = SOUNDS.map(({at, kind}) => ({at, kind}));
const more = {harp: HARP, intro: INTRO, answer: ANSWER, coda: CODA, beat: BEAT, sounds};
Object.assign(more, {again: AGAIN, lights: LIGHTS, lento: LENTO, slow: SLOW});
console.log(JSON.stringify({notes, bars: BARS, a: frequency('A4'), e, f, ...more}));
"""


@pytest.fixture(scope="module")
def score(tmp_path_factory) -> dict:
    folder = tmp_path_factory.mktemp("score")
    shutil.copy(FILM / "score.js", folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)
    done = subprocess.run([NODE, "ask.js"], cwd=folder, capture_output=True, text=True, timeout=30)
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


def test_the_first_phrase_is_the_one_in_print(score):
    assert [one["note"] for one in score["notes"]] == AS_PRINTED
    assert len(AS_PRINTED) == 24  # 一个音一个钟点，不多不少


def test_the_slow_version_is_the_same_phrase(score):
    # 进柱廊的片头弹的还是前半句：24 个音、每个音后面的小铃、左手的和弦，一个不改，
    # 只是放慢到一秒一个音
    slow = score["lento"]
    assert [one["at"] for one in slow] == [pytest.approx(i * score["slow"]) for i in range(24)]
    for one, printed in zip(slow, score["notes"], strict=True):
        assert one["notes"] == pytest.approx([hz(printed["note"]), hz(printed["bell"])])
    for beat, chord in LEFT_HAND.items():
        keys = chord.split()
        assert slow[beat - 1]["under"][-len(keys) :] == pytest.approx([hz(key) for key in keys])
    assert [n for n, one in enumerate(slow, 1) if one.get("under")] == list(LEFT_HAND)


def test_the_low_notes_we_added_belong_to_the_chord(score):
    # 原谱这几小节的左手没有这么低，最底下几个音是我们加的，只许按和弦里的音。
    # 从第 5 个音起，和弦依次是：主、主、属、属、主、重属、属
    tonic, dominant, second = "G# B D#", "D# Fx A#", "A# Cx E# G# B"
    harmony = dict(
        zip(LEFT_HAND, (tonic, tonic, dominant, dominant, tonic, second, dominant), strict=True)
    )
    for beat, names in harmony.items():
        allowed = {number(f"{name}4") % 12 for name in names.split()}
        added = score["lento"][beat - 1]["under"][: -len(LEFT_HAND[beat].split())]
        assert added
        for pitch in added:
            assert round(69 + 12 * math.log2(pitch / 440)) % 12 in allowed, (beat, pitch)


def test_bar_lines_fall_where_the_score_has_them(score):
    assert score["bars"] == [4, 10, 16, 22]  # 弱起 4 个音，之后每小节 6 个


def test_every_note_is_answered_by_a_high_d_sharp(score):
    assert {one["bell"][:-1] for one in score["notes"]} == {"D#"}  # 曲名里的「小铃铛」


def test_notes_fall_one_after_another_in_time(score):
    times = [one["at"] for one in score["notes"]]
    gaps = [b - a for a, b in zip(times, times[1:], strict=False)]
    assert min(gaps) > 0
    assert max(gaps) == pytest.approx(min(gaps))  # 全是八分音符，一样长


def test_pitch_and_place_on_the_staff(score):
    assert score["a"] == pytest.approx(440)
    assert (score["e"], score["f"]) == (0, 8)  # 高音谱号：最下面一条线是 E4，最上面一条是 F5
    first, last = score["notes"][0], score["notes"][-1]
    assert first["hz"] == pytest.approx(622.25, abs=0.01)
    assert first["hz"] == pytest.approx(last["hz"] * 2)  # 从 D#5 开头，落在低八度的 D#4 上
    assert (first["step"], last["step"]) == (6, -1)


def test_the_harp_plays_the_left_hand_as_printed(score):
    assert {int(k): " ".join(v) for k, v in score["harp"].items()} == LEFT_HAND


def test_the_introduction_is_the_one_in_print(score):
    assert [f"{beats} {' '.join(keys)}" for beats, keys in score["intro"]] == INTRO


def test_the_introduction_ends_before_the_tune_begins(score):
    first = score["notes"][0]["at"]
    intro = [one["at"] for one in score["sounds"] if one["kind"] == "intro"]
    assert len(intro) == len(INTRO)
    assert 0.6 < min(intro), "刚打开时画面还是黑的，太早就听不见了"
    assert max(intro) < first


def test_the_answering_phrase_is_the_one_in_print(score):
    def written(on, off, chord=()):
        return f"{on}/{off}" + (f"+{','.join(chord)}" if chord else "")

    assert [written(*one) for one in score["answer"]] == ANSWER


def test_the_answer_goes_round_the_clock_once_more(score):
    # 前半句 24 拍拼钟，后半句 24 拍再走一圈，中间不断；多出来的一拍是落稳以后往上走的尾巴
    times = [one["at"] for one in score["sounds"] if one["kind"] == "answer"]
    beat = score["beat"]
    assert len(times) == 24 + 1
    assert times[0] == pytest.approx(score["notes"][-1]["at"] + beat)
    gaps = [b - a for a, b in zip(times, times[1:], strict=False)]
    assert gaps == [pytest.approx(beat)] * len(gaps)


def test_the_second_time_is_the_one_in_print(score):
    def written(on, off=None, chord=(), grace=()):
        text = f"{on}/{off}" if off else on
        text += f"+{','.join(chord)}" if chord else ""
        return text + (f"~{','.join(grace)}" if grace else "")

    assert [written(*one) for one in score["again"]] == AGAIN


def test_the_second_time_follows_without_a_break(score):
    beat = score["beat"]
    answer = [one["at"] for one in score["sounds"] if one["kind"] == "answer"]
    again = [one["at"] for one in score["sounds"] if one["kind"] == "again"]
    assert len(again) == len(AGAIN) == 50
    assert again[0] == pytest.approx(answer[-1] + beat)
    gaps = [b - a for a, b in zip(again, again[1:], strict=False)]
    assert gaps == [pytest.approx(beat)] * len(gaps)
    assert again[-1] < score["coda"]["halo"]


def test_each_lantern_is_lit_by_a_note(score):
    # 江上 24 盏河灯，第二遍前半句一拍点一盏。灯亮的时刻必须真有一个音
    again = [one["at"] for one in score["sounds"] if one["kind"] == "again"]
    assert len(score["lights"]) == 24
    for at in score["lights"]:
        assert any(at == pytest.approx(note) for note in again), at


def test_the_halo_lights_on_a_downbeat(score):
    # 光环和最后那个和弦落在小节的第一拍上：弱起 4 拍，之后每小节 6 拍
    beats = (score["coda"]["halo"] - score["notes"][0]["at"]) / score["beat"]
    assert beats == pytest.approx(round(beats))
    assert (round(beats) - 4) % 6 == 0
    assert score["coda"]["halo"] > max(
        one["at"] for one in score["sounds"] if one["kind"] == "answer"
    )


def test_the_coda_waits_for_the_last_note(score):
    coda, last = score["coda"], score["notes"][-1]["at"]
    assert last < coda["rises"] < coda["halo"] < coda["gone"]


def test_everything_that_sounds_is_in_order_and_nothing_is_left_out(score):
    sounds = score["sounds"]
    assert [one["at"] for one in sounds] == sorted(one["at"] for one in sounds)
    count = {kind: sum(one["kind"] == kind for one in sounds) for kind in ("strike", "harp")}
    assert count == {"strike": 24, "harp": 8}  # 左手 7 个和弦，加上收尾那一把
