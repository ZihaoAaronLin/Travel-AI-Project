"""改完之后给人看的报告。EXPECTED 就是它的样子：审这批测试，先看这一段。

接口：travelkb.workflow.report.improved_to_markdown(improved) -> str
"""

import pytest

from travelkb.workflow.improve import improve
from travelkb.workflow.report import improved_to_markdown

from .conftest import stop
from .test_improve import CHURCH, ScriptedLlm, audited, edit

pytestmark = pytest.mark.anyio

EXPECTED = """\
# 改过的行程

原来有 2 处必须改，改好 1 处，还剩 1 处没改成，留给你定。

## 改了什么

- 第 1 天 10:30–11:30 示例博物馆，改成第 2 天 11:00–12:00 示例博物馆
  - 模型写的理由：周一闭馆，周二开

## 核验结果

2 天 3 站：必须改 1，没问题 2

### 第 1 天，2026-10-05 周一

- **必须改** 18:30 示例教堂
  - 关门 17:45，18:30 到已进不去；改到 17:45 之前到达，或改天（2026-10-06）
  - 来源：https://example.org/demo-church，2026-10-01 核验

### 第 2 天，2026-10-06 周二

- **没问题** 09:00–10:00 示例教堂
  - 当天开放 09:00–17:45
  - 来源：https://example.org/demo-church，2026-10-01 核验
- **没问题** 11:00–12:00 示例博物馆
  - 当天开放 10:00–18:00，最后入场 17:00
  - 来源：https://example.org/demo-museum，2026-10-01 核验
"""


async def test_whole_report_looks_like_this(client):
    before = await audited(
        client,
        monday=[stop("示例博物馆", "10:30", "11:30"), stop("示例教堂", "18:30")],
        tuesday=[CHURCH],
    )
    llm = ScriptedLlm([edit("1-1", day=2, arrive="11:00", reason="周一闭馆，周二开")])

    assert improved_to_markdown(await improve(before, llm, client)) == EXPECTED


async def test_all_fixed_says_so(client):
    before = await audited(client, monday=[stop("示例博物馆", "10:30", "11:30")])
    text = improved_to_markdown(
        await improve(before, ScriptedLlm([edit("1-1", day=2, arrive="11:00")]), client)
    )

    assert "原来有 1 处必须改，都改好了。" in text
    assert "这一天没有要核验的景点" in text  # 第 1 天唯一的一站挪走了


async def test_nothing_changed_says_so(client):
    before = await audited(client, monday=[stop("示例博物馆", "10:30")])
    text = improved_to_markdown(await improve(before, ScriptedLlm([]), client))

    assert "一处都没改成" in text
    assert "## 改了什么" not in text
