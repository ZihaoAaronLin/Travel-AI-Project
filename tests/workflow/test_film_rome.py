"""柱廊和片头用的照片：谁拍的、什么许可，一张都不许漏。

用别人的照片，条件就是署名。加一张忘了写，这里就红。
"""

import re
from pathlib import Path

WEB = Path(__file__).resolve().parents[2] / "src" / "travelkb" / "web"
ROME = WEB / "static" / "vendor" / "rome"
TABLE = [row for row in (ROME / "README.md").read_text().splitlines() if row.startswith("| `")]


def test_every_photo_says_whose_it_is_and_on_what_terms():
    named = {name for row in TABLE for name in re.findall(r"`(\w+)`", row.split("|")[1])}
    assert named == {path.stem for path in ROME.glob("*.webp")}
    for row in TABLE:
        assert "](https://commons.wikimedia.org/wiki/File:" in row
        assert re.search(r"\[CC BY(-SA)? \d\.0\]\(https://creativecommons\.org/licenses/", row)
        # 不许商用、不许改动的，都不能用
        assert "NC" not in row
        assert "ND" not in row


def test_the_page_names_every_photographer():
    # 网页上写名字和许可，出处的链接在单独一页：页面本身不放外网地址
    page, credits = (WEB / "index.html").read_text(), (WEB / "static" / "credits.html").read_text()
    assert 'href="/static/credits.html"' in page
    for row in TABLE:
        source, author, terms = (cell.strip() for cell in row.split("|")[2:5])
        kind = re.search(r"CC BY(?:-SA)? \d\.0", terms)[0]
        for text in (page, credits):
            assert author.split(",")[0] in text
            assert kind in text
        assert re.search(r"\((https:[^)]+)\)", source)[1] in credits


def test_the_scene_asks_only_for_photos_that_are_there():
    code = "".join(
        (WEB / "static" / "film" / name).read_text() for name in ("square.js", "reel.js")
    )
    asked = set(re.search(r"SCENERY = \[(.*?)\]", code)[1].replace("'", "").split(", "))
    asked |= set(re.findall(r"photo: '(\w+)'", code))
    assert asked == {path.stem for path in ROME.glob("*.webp")}


def test_the_photos_stay_small_enough_to_ship():
    # 都在仓库里，整个文件夹别超过 16 兆
    assert sum(path.stat().st_size for path in ROME.glob("*.webp")) < 16_000_000
