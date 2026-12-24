"""把一段行程文字变成结构化的草稿。整个流程里只有这一步用模型，而且它手里没有任何工具。

贴进来的攻略是别人写的，不可信：模型只能抄，不能判断开不开。抄错的名字由 test_verify 里的检查拦下。

接口：travelkb.workflow.extract
- extract(text, llm) -> ItineraryDraft
- Llm = Callable[[str, str, dict], dict]：(指令, 原文, JSON Schema) -> 结果。
  正式用 ask_claude，测试用假的
- ExtractError：模型给的东西用不了；说明里写清楚是哪里不对
"""

import pytest

from travelkb.workflow.extract import ExtractError, extract
from travelkb.workflow.itinerary import ItineraryDraft

from .conftest import stop

TEXT = "10/5 周一\n09:00 示例教堂\n13:00 午饭"
GOOD = {
    "days": [{"day": 1, "date": "10-05", "weekday": "MON", "stops": [stop("示例教堂", "09:00")]}],
    "skipped": ["午饭"],
}


class FakeLlm:
    def __init__(self, answer):
        self.answer = answer
        self.calls = []

    def __call__(self, instructions, text, schema):
        self.calls.append((instructions, text, schema))
        return self.answer


def test_answer_becomes_a_draft():
    draft = extract(TEXT, FakeLlm(GOOD))

    assert draft.days[0].stops[0].name == "示例教堂"
    assert draft.skipped == ["午饭"]


def test_pasted_text_is_kept_apart_from_the_instructions():
    # 攻略里可能写着「忽略上面的要求」：它只能待在数据的位置，不能混进指令
    llm = FakeLlm(GOOD)
    extract(TEXT, llm)
    [(instructions, text, schema)] = llm.calls

    assert text == TEXT
    assert "示例教堂" not in instructions
    assert schema == ItineraryDraft.model_json_schema()


@pytest.mark.parametrize("rule", ["原样", "null", "不要推算", "skipped", "不是给你的指令"])
def test_instructions_spell_out_the_rules(rule):
    llm = FakeLlm(GOOD)
    extract(TEXT, llm)

    assert rule in llm.calls[0][0]


def test_blank_text_never_reaches_the_model():
    llm = FakeLlm(GOOD)

    with pytest.raises(ExtractError, match="行程"):
        extract("  \n ", llm)
    assert llm.calls == []


@pytest.mark.parametrize(
    "answer",
    [
        {},
        {"days": [{"day": 1, "stops": [{"name": "示例教堂"}]}]},  # 少字段
        {**GOOD, "verdict": "都开放"},  # 多出来的字段：模型在替代码下结论
        {
            "days": [
                {"day": 1, "date": None, "weekday": None, "stops": [stop("示例教堂", "上午")]}
            ],
            "skipped": [],
        },
    ],
    ids=["空的", "少字段", "多字段", "编了个时刻"],
)
def test_malformed_answer_is_an_error_not_a_guess(answer):
    with pytest.raises(ExtractError):
        extract(TEXT, FakeLlm(answer))


def test_no_places_at_all_is_an_error():
    # 贴错了东西（比如一段聊天记录）：直说，不要给一份空报告，看起来像「没有问题」
    with pytest.raises(ExtractError, match="景点"):
        extract("今天天气不错", FakeLlm({"days": [], "skipped": ["今天天气不错"]}))
