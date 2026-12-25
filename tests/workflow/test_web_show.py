"""核验网页的画面那一套：它要的数据，和它必须守的规矩。好不好看靠截图审，不在这里测。

接口：
- StopReport 多三个字段 open、close、last_entry："HH:MM" 或 None，照抄工具的返回，画面拿去画金弧
- travelkb.web.sky：day_curve(city, date) -> 49 个数，这一天每半小时太阳有多高（度）
- 三个动作的回答里多一项 skies：[{"altitude": 49 个数}]，一天一条
- GET /static/...  页面用的脚本和样式
"""

import datetime as dt
import hashlib
import re
from pathlib import Path

import pytest

from travelkb.core.loader import load_pois
from travelkb.web.sky import CITIES, day_curve, sun_altitude
from travelkb.workflow.report import LABELS
from travelkb.workflow.verify import verify

from .conftest import TODAY, one_day, stop
from .test_web import http, llm, new_audit  # noqa: F401  后台和假模型用同一套

WEB = Path(__file__).resolve().parents[2] / "src" / "travelkb" / "web"
STATIC = WEB / "static"


def our_scripts() -> list[Path]:
    """我们自己写的脚本，不算 vendor/ 里的第三方库。"""
    return [p for p in sorted(STATIC.rglob("*.js")) if "vendor" not in p.parts]


# ---- 报告里带上官网时段 ----


@pytest.mark.anyio
async def test_report_carries_the_official_hours(client):
    # 写了几点到和没写几点到，走的是两个工具，都要带上
    draft = one_day(stop("示例博物馆", "16:30"), stop("示例教堂"), date="10-06")
    report = await verify(draft, "示例博物馆 示例教堂", client, TODAY)

    assert [(s.open, s.close, s.last_entry) for s in report.days[0].stops] == [
        ("10:00", "18:00", "17:00"),
        ("09:00", "17:45", None),
    ]


@pytest.mark.anyio
async def test_no_hours_without_an_official_source(client):
    # 当天闭馆、官网没写、没收录：一个时间都不给
    draft = one_day(
        stop("示例博物馆", "10:30"), stop("示例堡免费区", "13:00"), stop("示例塔", "15:00")
    )
    report = await verify(draft, "示例博物馆 示例堡免费区 示例塔", client, TODAY)

    assert [s.state for s in report.days[0].stops] == ["BLOCKER", "UNKNOWN", "NOT_FOUND"]
    for one in report.days[0].stops:
        assert (one.open, one.close, one.last_entry) == (None, None, None)


# ---- 天色 ----


@pytest.mark.parametrize(
    ("city", "when", "height"),
    [
        # 标准答案来自另一个独立的天文库 astral
        ("Budapest", "2027-01-01T12:00", 19.44),
        ("Budapest", "2027-01-01T16:30", -4.70),  # 日落后半小时
        ("Budapest", "2027-01-01T00:00", -65.40),
        ("Budapest", "2027-07-01T12:00", 63.81),  # 夏令时
        ("Milan", "2027-03-28T18:00", 17.54),  # 拨快一小时的那天
        ("Prague", "2027-10-31T09:00", 16.27),  # 拨慢一小时的那天
    ],
)
def test_sun_height(city, when, height):
    assert sun_altitude(city, dt.datetime.fromisoformat(when)) == pytest.approx(height, abs=0.5)


def test_day_curve_covers_midnight_to_midnight():
    curve = day_curve("Budapest", dt.date(2027, 1, 1))

    assert len(curve) == 49
    assert curve[24] == max(curve)  # 正中间是中午
    assert curve[0] < -60 and curve[-1] < -60


def test_every_city_in_the_data_has_a_sky():
    # 认不出的城市按布达佩斯画。不过数据里已经有的城市，应该都认得
    assert day_curve("Atlantis", TODAY) == day_curve(None, TODAY) == day_curve("Budapest", TODAY)
    assert {poi.city for poi in load_pois(WEB.parents[2] / "data" / "pois")} <= set(CITIES)


def test_answers_carry_one_sky_per_day(http):  # noqa: F811
    audit = new_audit(http)

    assert audit["skies"] == [
        {"altitude": day_curve("Budapest", dt.date(2026, 10, day))} for day in (5, 6)
    ]


def test_sky_of_an_unknown_date_is_todays(http, llm):  # noqa: F811
    llm.dated = False
    audit = new_audit(http)

    assert audit["skies"] == [{"altitude": day_curve("Budapest", TODAY)}] * 2


# ---- 页面用的文件 ----


def test_scripts_and_styles_are_served(http):  # noqa: F811
    page = http.get("/").text
    linked = re.findall(r'(?:src|href)="([^"]+)"', page)

    assert any(url.endswith(".js") for url in linked)
    for url in linked:
        assert http.get(url).status_code == 200, url
    assert "javascript" in http.get("/static/page.js").headers["content-type"]


@pytest.mark.parametrize(
    "path",
    [
        "/static/../app.py",
        "/static/%2e%2e/app.py",
        "/static/..%2fsky.py",
        "/static/",
        "/static/film",
    ],
)
def test_nothing_outside_the_folder_is_served(http, path):  # noqa: F811
    assert http.get(path).status_code == 404


def test_other_websites_cannot_load_the_files(http):  # noqa: F811
    assert http.get("/static/page.js", headers={"host": "evil.example"}).status_code == 400


def test_new_code_is_used_right_after_an_update(http):  # noqa: F811
    # git pull 之后，浏览器不能还拿着旧脚本。每次都来问一声，没变就只回一句「没变」
    first = http.get("/static/page.js")
    again = http.get("/static/page.js", headers={"if-none-match": first.headers["etag"]})

    assert first.headers["cache-control"] == "no-cache"
    assert again.status_code == 304


# ---- 页面的规矩 ----


def test_policy_allows_no_inline_code(http):  # noqa: F811
    # 就算有人把 <script> 混进了页面，浏览器也不执行：脚本只认 /static 里的文件
    page = http.get("/")
    policy = page.headers["content-security-policy"]

    assert "unsafe" not in policy
    assert "script-src 'self'" in policy
    assert not re.search(r"<style|<script(?![^>]*\ssrc=)|\sstyle=|\son\w+=", page.text)


def test_scripts_never_treat_text_as_markup():
    assert our_scripts()
    for path in our_scripts():
        code = path.read_text(encoding="utf-8")
        for danger in ("innerHTML", "outerHTML", "insertAdjacentHTML", "document.write"):
            assert danger not in code, f"{path.name} 里有 {danger}"
        assert not re.search(r"\beval\(|new Function|https?://", code), path.name


def test_every_import_points_to_a_file():
    for path in our_scripts():
        for target in re.findall(r"from '([^']+)'", path.read_text(encoding="utf-8")):
            assert (path.parent / target).is_file(), f"{path.name} 要的 {target} 不存在"


def test_vendored_library_is_the_one_we_wrote_down():
    # 第三方库整个放在仓库里，不从网上加载。说明里记着它的指纹，被人动过就对不上
    code = (STATIC / "vendor" / "three.js").read_bytes()
    note = (STATIC / "vendor" / "README.md").read_text(encoding="utf-8")

    assert hashlib.sha256(code).hexdigest() in note
    assert b"MIT" in code


def test_page_uses_the_same_words_as_the_report():
    code = (STATIC / "words.js").read_text(encoding="utf-8")
    block = code[code.index("LABEL = {") : code.index("};")]

    assert dict(re.findall(r"(\w+): '([^']+)'", block)) == LABELS
