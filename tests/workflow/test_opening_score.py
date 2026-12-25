"""开场那座钟是用李斯特《钟》的第一句拼起来的：24 个音，一个音一个钟点。

音符写在 static/film/score.js 里，不碰画图，单独拿出来跑。下面这张单子是照着乐谱抄的：
《帕格尼尼大练习曲》第三首，S.141，第 4 小节后半到第 8 小节，右手下声部。代码里的必须一字不差。
"""

import json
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

ASK = """
import {MELODY, BELLS, BARS, STRIKES, frequency, staffStep} from './score.js';
const notes = MELODY.map((note, i) => {
  return {note, bell: BELLS[i], at: STRIKES[i], hz: frequency(note), step: staffStep(note)};
});
const [e, f] = [staffStep('E4'), staffStep('F5')];
console.log(JSON.stringify({notes, bars: BARS, a: frequency('A4'), e, f}));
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
