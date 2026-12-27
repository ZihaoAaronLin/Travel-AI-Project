"""月历：日子怎么数，那天的月亮是什么样。

两份纯计算，不碰页面：static/dates.js 和 static/moon.js。
日子只认「几月几号」，不认钟点：在哪个时区打开，数出来都得一样，所以每条都换几个时区各跑一遍。
月相的参照答案是另一个天文库 ephem（PyPI）算的。
"""

import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

STATIC = Path(__file__).resolve().parents[2] / "src" / "travelkb" / "web" / "static"
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="没装 node")

ZONES = ["Asia/Shanghai", "America/Los_Angeles", "Pacific/Kiritimati", "Europe/Budapest"]

# 每一次新月、上弦、满月、下弦的时刻（UTC），ephem 算的：[时刻, 走到一个月的几成]
PHASES = [
    ("2026-12-09T00:51:46", 0),
    ("2026-12-17T05:42:36", 0.25),
    ("2026-12-24T01:28:09", 0.5),
    ("2026-12-30T18:59:25", 0.75),
    ("2027-01-07T20:24:18", 0),
    ("2027-01-15T20:34:27", 0.25),
    ("2027-01-22T12:17:18", 0.5),
    ("2027-01-29T10:55:24", 0.75),
    ("2028-01-18T19:25:54", 0.75),
    ("2028-01-26T15:12:25", 0),
    ("2028-02-03T19:10:26", 0.25),
    ("2028-02-10T15:03:40", 0.5),
]


@pytest.fixture(scope="module")
def ask(tmp_path_factory):
    folder = tmp_path_factory.mktemp("almanac")
    for name in ("dates.js", "moon.js"):
        shutil.copy(STATIC / name, folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(
        "import * as dates from './dates.js';\nimport * as moon from './moon.js';\n"
        "const all = {...dates, ...moon};\n"
        "const out = JSON.parse(process.argv[2]).map(([name, ...args]) => all[name](...args));\n"
        "console.log(JSON.stringify(out));\n"
    )

    # 几个问题一起问；每个时区各问一遍，答案必须一样
    def run(*questions) -> list:
        answers = []
        for zone in ZONES:
            done = subprocess.run(
                [NODE, "ask.js", json.dumps(questions)],
                cwd=folder,
                env={**os.environ, "TZ": zone},
                capture_output=True,
                text=True,
                timeout=30,
            )
            assert done.returncode == 0, done.stderr
            answers.append(json.loads(done.stdout))
        assert all(one == answers[0] for one in answers), "换个时区答案就变了"
        return answers[0]

    return run


# ---- 数日子 ----


def test_a_month_has_the_right_days(ask):
    january, leap, plain = ask(
        ["monthOf", "2027-01-15"], ["monthOf", "2028-02-01"], ["monthOf", "2027-02-28"]
    )

    assert (january[0], january[-1], len(january)) == ("2027-01-01", "2027-01-31", 31)
    assert (leap[-1], len(leap)) == ("2028-02-29", 29)
    assert (plain[-1], len(plain)) == ("2027-02-28", 28)


def test_moving_by_days_crosses_months_and_years(ask):
    assert ask(
        ["addDays", "2026-12-31", 1],
        ["addDays", "2027-01-01", -1],
        ["addDays", "2027-03-28", 1],  # 欧洲那天夜里拨快一小时，日子不能因此少走一天
        ["addDays", "2027-10-31", 7],
    ) == ["2027-01-01", "2026-12-31", "2027-03-29", "2027-11-07"]


def test_moving_by_months_never_lands_on_a_day_that_does_not_exist(ask):
    assert ask(
        ["addMonths", "2027-01-31", 1],
        ["addMonths", "2027-01-15", -1],
        ["addMonths", "2027-11-30", 3],
        ["addMonths", "2027-03-31", -1],
    ) == ["2027-02-28", "2026-12-15", "2028-02-29", "2027-02-28"]


def test_weekdays_match_the_calendar(ask):
    # 2027 年元旦是周五
    assert ask(
        ["weekdayOf", "2027-01-01"], ["weekdayOf", "2027-01-02"], ["weekdayOf", "2026-12-28"]
    ) == ["FRI", "SAT", "MON"]


# ---- 月历翻到哪一页打开 ----


@pytest.mark.parametrize(
    ("text", "day"),
    [
        ("布达佩斯跨年\n1 月 1 日（周六）\n10:00 城门塔", "2027-01-01"),
        ("12月30号出发", "2026-12-30"),
        ("2027年5月1日 到布拉格", "2027-05-01"),
        ("2027-05-01 到布拉格", "2027-05-01"),
        ("第 1 天\n10:00 城门塔", None),
        ("2 月 30 日", None),  # 没有这一天，不猜
        ("5/1 出发", None),  # 分不清是 5 月 1 日还是 1 月 5 日，不猜
    ],
)
def test_it_opens_on_the_day_the_itinerary_mentions(ask, text, day):
    # 只决定月历先翻到哪一天，不拿它下结论：下结论用的日期由后台算
    assert ask(["dateIn", text, "2026-12-27"]) == [day]


# ---- 月亮 ----


def test_the_moon_agrees_with_another_library(ask):
    found = ask(*(["moonPhase", when + "Z"] for when, _ in PHASES))

    for (when, expected), phase in zip(PHASES, found, strict=True):
        off = abs(phase - expected)
        assert min(off, 1 - off) < 0.004, when  # 一个月的千分之四，不到三小时


def test_the_moon_grows_every_night_until_full(ask):
    nights = [f"2027-01-{n:02d}" for n in range(8, 23)]  # 7 日新月，22 日满月
    phases = [night["phase"] for night in ask(*(["moonOn", n] for n in nights))]

    assert phases == sorted(phases)
    assert 0 < phases[0] < 0.06 and 0.47 < phases[-1] < 0.53


def test_each_night_has_its_name(ask):
    names = {
        "2027-01-02": "残月",
        "2027-01-07": "新月",
        "2027-01-11": "蛾眉月",
        "2027-01-15": "上弦月",
        "2027-01-18": "盈凸月",
        "2027-01-22": "满月",
        "2027-01-25": "亏凸月",
        "2027-01-29": "下弦月",
        "2026-12-24": "满月",
    }
    found = ask(*(["moonOn", day] for day in names))
    assert [night["name"] for night in found] == list(names.values())


def test_every_month_has_each_named_moon_once_or_twice(ask):
    # 一个月 29 天半，有时一个月里能碰上两次满月，但不会一次都没有，也不会连着两晚都叫满月
    for month in ("2026-12", "2027-01", "2027-03", "2027-06", "2027-08", "2027-11"):
        [days] = ask(["monthOf", f"{month}-01"])
        names = [night["name"] for night in ask(*(["moonOn", day] for day in days))]
        assert 1 <= names.count("满月") <= 2, month
        assert all(a != "满月" or b != "满月" for a, b in zip(names, names[1:], strict=False)), (
            month
        )
