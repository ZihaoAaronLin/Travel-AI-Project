"""给评测用的两处小改动：报告里留着工具的原始结论；分得清「模型没答」和「没跑成」。"""

import pytest

from travelkb.workflow.claude_cli import LlmError, NoAnswer
from travelkb.workflow.verify import verify

from .conftest import TODAY, one_day, stop
from .test_claude_cli import OK, FakeRun, ask


@pytest.mark.anyio
async def test_report_keeps_what_the_tool_said(client):
    # state 是给人看的轻重，status 是工具的原始结论：早到 30 分钟只是「提醒」，但那时候确实进不去
    draft = one_day(
        stop("示例教堂", "08:30"), stop("示例博物馆"), stop("示例塔", "15:00"), date="10-06"
    )
    report = await verify(draft, "示例教堂 示例博物馆 示例塔", client, TODAY)

    assert [(s.state, s.status) for s in report.days[0].stops] == [
        ("WARNING", "CLOSED"),
        ("OK", "OPEN"),
        ("NOT_FOUND", None),
    ]


@pytest.mark.parametrize(
    "payload",
    [
        {"subtype": "success", "is_error": False, "result": "我不能"},
        {"subtype": "error_max_structured_output_retries", "is_error": True},
    ],
    ids=["拒答", "反复不合格式"],
)
def test_model_not_answering_has_its_own_error(payload):
    with pytest.raises(NoAnswer):
        ask(FakeRun(payload))


def test_other_failures_are_not_the_models_fault():
    with pytest.raises(LlmError) as caught:
        ask(FakeRun({**OK, "is_error": True, "result": "You've hit your limit"}))

    assert not isinstance(caught.value, NoAnswer)
