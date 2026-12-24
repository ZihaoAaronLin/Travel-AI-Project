"""从头到尾跑一遍：贴进行程，问清同名，出报告。终端和网页都用它。

接口：travelkb.workflow.run
- await run_audit(text, llm, client, today, ask, start_date=None, trace=None) -> Report
  - ask(stop) -> poi_id 或 None：拿到一个同名的站，返回选了哪处；None 是先不选
"""

import pytest

from travelkb.workflow.run import run_audit

from .conftest import TODAY, stop

pytestmark = pytest.mark.anyio

TEXT = "10/5 周一\n09:00 示例教堂\n15:00 示例堡"


class FakeLlm:
    def __init__(self):
        self.count = 0

    def __call__(self, instructions, text, schema):
        self.count += 1
        stops = [stop("示例教堂", "09:00"), stop("示例堡", "15:00")]
        return {
            "days": [{"day": 1, "date": "10-05", "weekday": "MON", "stops": stops}],
            "skipped": [],
        }


async def test_model_is_asked_once_and_you_are_asked_about_same_names(client):
    llm, asked = FakeLlm(), []

    def ask(s):
        asked.append(s.name)
        return "demo-fort-terrace"

    report = await run_audit(TEXT, llm, client, TODAY, ask)

    assert [s.state for s in report.days[0].stops] == ["OK", "OK"]
    assert asked == ["示例堡"]
    assert llm.count == 1  # 选完再核不用重新读一遍行程


async def test_you_can_leave_a_question_open(client):
    report = await run_audit(TEXT, FakeLlm(), client, TODAY, ask=lambda s: None)

    assert [s.state for s in report.days[0].stops] == ["OK", "AMBIGUOUS"]


async def test_log_starts_with_what_the_model_copied(client):
    log = []
    await run_audit(TEXT, FakeLlm(), client, TODAY, ask=lambda s: None, trace=log.append)

    assert log[0]["tool"] == "extract"
    assert log[0]["output"]["days"][0]["stops"][0]["name"] == "示例教堂"
