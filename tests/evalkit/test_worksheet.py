"""核验单（eval/worksheet/index.html）：Aaron 对着官网作答，答案会变成评测的标准答案。

两件事不能出错：题面必须和题库一字不差；页面上不能出现知识库里的时间，否则作答就不独立了。
"""

import json
import re
from collections import Counter
from pathlib import Path

import yaml

EVAL = Path(__file__).resolve().parents[2] / "eval"
HTML = (EVAL / "worksheet" / "index.html").read_text(encoding="utf-8")
SHEET = json.loads(
    re.search(r'<script type="application/json" id="sheet">(.*?)</script>', HTML, re.S)[1]
)
BANK = {
    q["id"]: q
    for q in yaml.safe_load((EVAL / "questions-2027-01.yaml").read_text(encoding="utf-8"))
}
PARTS = [part for site in SHEET["sites"] for part in site["questions"]]


def test_every_question_is_asked_exactly_once_or_split_by_place():
    asked = Counter(part["of"] for part in PARTS)

    assert set(asked) == set(BANK)
    for qid, times in asked.items():
        # 同名的题拆成几处分别问；其他题只问一次
        expected = times >= 2 if BANK[qid]["type"] == "same_name_in_city" else times == 1
        assert expected, f"{qid} 问了 {times} 次"


def test_whole_questions_are_worded_exactly_like_the_bank():
    for part in PARTS:
        if part["key"] == part["of"]:
            assert part["text"] == BANK[part["of"]]["question"]


def test_answer_keys_are_unique():
    assert not [key for key, n in Counter(part["key"] for part in PARTS).items() if n > 1]


def test_page_gives_no_opening_times_away():
    # 「10:00」「18.00」「5 pm」这类具体时间只该来自官网，不该由核验单提示
    hints = " ".join(
        text for site in SHEET["sites"] for text in [*site["look"], site.get("brief", "")]
    )

    assert not re.search(r"\d{1,2}[:.：]\d{2}|\d\s*[ap]\.?m", hints)
