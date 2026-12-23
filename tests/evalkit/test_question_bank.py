"""真实题库的格式：题面里写的星期几必须和日历对得上，题号齐全。

题是人写的，「2 月 8 日（周一）」写错一个字，标准答案就会跟着错，而且很难看出来。
"""

import datetime as dt
import re
from collections import Counter
from pathlib import Path

import pytest
import yaml

from travelkb.evalkit.analysis import H5_TYPES
from travelkb.evalkit.questions import load_questions

EVAL = Path(__file__).resolve().parents[2] / "eval"
BANKS = ["questions.yaml", "questions-2027-01.yaml"]
WEEKDAYS = "一二三四五六日"
# 「2 月 8 日（周一）」或「复活节那个周一（3 月 29 日）」
DATE_THEN_WEEKDAY = re.compile(r"(\d+) 月 (\d+) 日（周([一二三四五六日])")
WEEKDAY_THEN_DATE = re.compile(r"周([一二三四五六日])（(\d+) 月 (\d+) 日")


def entries(bank: str) -> list[dict]:
    return yaml.safe_load((EVAL / bank).read_text(encoding="utf-8"))


def dates_in(text: str) -> list[tuple[int, int, str]]:
    found = [(int(m), int(d), w) for m, d, w in DATE_THEN_WEEKDAY.findall(text)]
    return found + [(int(m), int(d), w) for w, m, d in WEEKDAY_THEN_DATE.findall(text)]


def next_occurrence(month: int, day: int, today: dt.date) -> dt.date:
    """题面不写年份：指的是 today 之后最近的那一天。"""
    this_year = dt.date(today.year, month, day)
    return this_year if this_year >= today else dt.date(today.year + 1, month, day)


@pytest.mark.parametrize("bank", BANKS)
def test_weekdays_in_questions_match_the_calendar(bank):
    wrong = []
    for q in entries(bank):
        for month, day, written in dates_in(q["question"]):
            date = next_occurrence(month, day, q["today"])
            if WEEKDAYS[date.weekday()] != written:
                wrong.append(f"{q['id']}：{date} 是周{WEEKDAYS[date.weekday()]}，题面写周{written}")
    assert not wrong, "\n".join(wrong)


@pytest.mark.parametrize("bank", BANKS)
def test_bank_has_thirty_unique_questions(bank):
    ids = [q["id"] for q in entries(bank)]

    assert ids == [f"q{n:02d}" for n in range(1, 31)]
    assert not [text for text, n in Counter(q["question"] for q in entries(bank)).items() if n > 1]


def test_h5_covers_as_many_questions_as_prereg_says():
    # 题型是手写的字符串：写错一个字母，那道题就会悄悄退出和联网组的比较
    types = [q["type"] for q in entries("questions-2027-01.yaml")]

    assert sum(t in H5_TYPES for t in types) == 20


def test_unanswered_bank_cannot_be_run():
    # 标准答案没填齐之前，评测应该直接跑不起来，而不是少几题悄悄跑完
    if any(q["gold"]["verdict"] is None for q in entries("questions-2027-01.yaml")):
        with pytest.raises(ValueError, match="gold.verdict"):
            load_questions(EVAL / "questions-2027-01.yaml")
