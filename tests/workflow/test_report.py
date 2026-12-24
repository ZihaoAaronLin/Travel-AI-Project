"""给人看的报告。下面 EXPECTED 就是报告的样子：审这批测试，先看这一段。

接口：travelkb.workflow.report.to_markdown(report) -> str
"""

import pytest

from travelkb.workflow.itinerary import ItineraryDraft
from travelkb.workflow.report import to_markdown
from travelkb.workflow.verify import verify

from .conftest import TODAY, stop

pytestmark = pytest.mark.anyio

TEXT = """\
10/5 周一
09:00-10:00 示例教堂
10:30 示例博物馆
午饭
15:00 示例堡
10/6 周三
16:30-18:30 示例博物馆
示例塔
"""

DRAFT = {
    "days": [
        {
            "day": 1,
            "date": "10-05",
            "weekday": "MON",
            "stops": [
                stop("示例教堂", "09:00", "10:00"),
                stop("示例博物馆", "10:30"),
                stop("示例堡", "15:00"),
            ],
        },
        {
            "day": 2,
            "date": "10-06",
            "weekday": "WED",
            "stops": [stop("示例博物馆", "16:30", "18:30"), stop("示例塔")],
        },
    ],
    "skipped": ["午饭"],
}

EXPECTED = """\
# 行程核验报告

2 天 5 站：必须改 1，提醒 1，要你选 1，未收录 1，没问题 1

## 第 1 天，2026-10-05 周一

- **没问题** 09:00–10:00 示例教堂
  - 当天开放 09:00–17:45
  - 来源：https://example.org/demo-church，2026-10-01 核验
- **必须改** 10:30 示例博物馆
  - 当天闭馆，最近能去的是 2026-10-06
  - 来源：https://example.org/demo-museum，2026-10-01 核验
- **要你选** 15:00 示例堡
  - 叫这个名字的有 2 处：示例堡免费区、示例堡观景台

## 第 2 天，2026-10-06 周二

行程写的是周三，这一天其实是周二，按日期核验。

- **提醒** 16:30–18:30 示例博物馆
  - 18:00 关门，18:30 离开会被清场；建议 18:00 前离开
  - 来源：https://example.org/demo-museum，2026-10-01 核验
- **未收录** 示例塔
  - 知识库里没有，无法核验

## 没有核验的内容

- 午饭
"""


async def test_whole_report_looks_like_this(client):
    report = await verify(ItineraryDraft.model_validate(DRAFT), TEXT, client, TODAY)

    assert to_markdown(report) == EXPECTED
