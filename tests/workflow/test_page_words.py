"""页面上的词：一份行程的日期怎么写、罗马数字、总结先说哪一句。

写在 static/words.js 里，不碰页面，单独拿出来跑。字体也在这里查：都在仓库里，来历和许可写清楚。
"""

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

STATIC = Path(__file__).resolve().parents[2] / "src" / "travelkb" / "web" / "static"
FONTS = STATIC / "vendor" / "fonts"
NODE = shutil.which("node")


@pytest.fixture(scope="module")
def words(tmp_path_factory):
    if NODE is None:
        pytest.skip("没装 node")
    folder = tmp_path_factory.mktemp("words")
    shutil.copy(STATIC / "words.js", folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(
        "import * as words from './words.js';\n"
        "const [name, given] = JSON.parse(process.argv[2]);\n"
        "console.log(JSON.stringify(given.map(one => words[name](one))));\n"
    )

    def run(name: str, *given) -> list:
        ask = [NODE, "ask.js", json.dumps([name, given])]
        done = subprocess.run(ask, cwd=folder, capture_output=True, text=True, timeout=30)
        assert done.returncode == 0, done.stderr
        return json.loads(done.stdout)

    return run


def test_roman_numerals(words):
    assert words("roman", 1, 2, 4, 9, 14, 40, 90, 2026, 2027) == [
        *("I", "II", "IV", "IX", "XIV", "XL", "XC", "MMXXVI", "MMXXVII")
    ]


def test_the_dates_of_a_trip(words):
    one_day, two_days, unknown = words("span", ["2027-01-02"], ["2026-12-31", "2027-01-01"], [])

    assert one_day == "1 月 2 日"
    assert two_days == "12 月 31 日　至　1 月 1 日"
    assert unknown == "日期不明"  # 行程没写，就不编一个


def test_the_summary_says_the_worst_first(words):
    counts = {"BLOCKER": 2, "UNKNOWN": 1, "WARNING": 0, "AMBIGUOUS": 1, "OK": 3}
    [[worst, rest]] = words("summary", {"counts": counts})

    assert worst == "7 站，2 处必须改"
    assert rest == "另外 1 处要你选，1 处无法核验，3 处没问题"


def test_when_stops_crowd_together_the_ones_to_change_are_written_first(words):
    # 四十站挤在一屏里，时刻会叠成一团。写不下的先让，但进不去的那一站一定写着
    spots = [[0, "OK"], [20, "BLOCKER"], [60, "OK"], [90, "OK"], [110, "UNKNOWN"]]
    [shown, roomy] = words("fitting", spots, [[0, "OK"], [60, "OK"], [120, "OK"]])

    assert shown == [False, True, False, False, True]
    assert roomy == [True, True, True]  # 排得开就一个都不少


def test_every_font_on_the_page_is_ours_to_ship():
    asked = {
        name
        for sheet in STATIC.glob("*.css")
        for name in re.findall(r"url\((?:vendor/fonts/)?([^)]+)\)", sheet.read_text())
    }

    assert asked == {path.name for path in FONTS.glob("*.woff2")}  # 不缺，也不多带
    for licence in ("LICENSE-garamond", "LICENSE-cinzel"):
        assert "SIL Open Font License" in (FONTS / licence).read_text()


def test_the_page_may_load_fonts_only_from_this_computer():
    app = (STATIC.parent / "app.py").read_text()
    assert "font-src 'self'" in app
