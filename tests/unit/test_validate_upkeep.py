"""数据的日常维护：还能用几天、同名的景点有没有配上金标准。scripts/validate_data.py 会打印出来。

为什么要：
- 数据核验后最多信 90 天，到期后所有问题都答 UNKNOWN。2026-12 停工 40 天回来才发现只剩两周，
  而测试和校验都不看今天的日期，全绿也发现不了
- ROADMAP 第 2 阶段要求「每组同名都要有对应的金标准」，之前只列出了撞车清单，没人查缺没缺

接口：travelkb.core.validate
- days_left(poi, today) -> int | None：最后一条规则还剩几天；没有规则是 None，已过期是负数
- same_name_groups(pois) -> {(景点 id, …): [共用的叫法, …]}：id 和叫法都按字母序
- groups_without_case(pois, queries) -> [(景点 id, …), …]：queries 是金标准里查过的说法
"""

import datetime as dt

import pytest

from travelkb.core.validate import days_left, groups_without_case, same_name_groups


@pytest.fixture
def pois(make_poi):
    """两组同名：两家都叫「示例馆」；教堂和穹顶共用两个叫法。还有一家谁也不撞。"""

    def poi(poi_id, zh, en, aliases):
        return make_poi(id=poi_id, names={"local": None, "en": en, "zh": zh}, aliases=aliases)

    return [
        poi("demo-a", "示例甲馆", "Demo A", ["示例馆"]),
        poi("demo-b", "示例乙馆", "Demo B", ["示例馆"]),
        poi("demo-church", "示例大教堂", "Demo Church", ["Demo Basilica"]),
        poi("demo-dome", "示例穹顶", "Demo Dome", ["示例大教堂", "demo basilica"]),
        poi("demo-alone", "独一无二馆", "Demo Alone", []),
    ]


# ---- 还能用几天（假博物馆的规则有效到 2026-12-31）----


@pytest.mark.parametrize(
    ("today", "left"),
    [
        (dt.date(2026, 12, 17), 14),
        (dt.date(2026, 12, 31), 0),  # 最后一天还能用
        (dt.date(2027, 1, 1), -1),
    ],
)
def test_days_left_counts_to_the_last_rule(make_poi, today, left):
    assert days_left(make_poi(), today) == left


def test_days_left_uses_the_latest_rule(make_poi):
    # 换季的景点有好几段规则，看最后一段到哪天
    rule = {"days": ["MON"], "closed": True}
    poi = make_poi(
        rules=[
            {"id": "r1", "valid": [dt.date(2026, 10, 1), dt.date(2026, 10, 31)], **rule},
            {"id": "r2", "valid": [dt.date(2026, 11, 1), dt.date(2026, 11, 30)], **rule},
        ]
    )

    assert days_left(poi, dt.date(2026, 11, 20)) == 10


def test_poi_without_rules_has_no_expiry(make_poi):
    assert days_left(make_poi(rules=[]), dt.date(2026, 12, 17)) is None


# ---- 同名的组 ----


def test_groups_list_every_shared_name(pois):
    # 大小写不同的 Demo Basilica 算同一个叫法
    assert same_name_groups(pois) == {
        ("demo-a", "demo-b"): ["示例馆"],
        ("demo-church", "demo-dome"): ["demo basilica", "示例大教堂"],
    }


def test_group_is_covered_by_a_case_using_any_of_its_names(pois):
    assert groups_without_case(pois, ["DEMO BASILICA"]) == [("demo-a", "demo-b")]


def test_query_for_a_unique_name_covers_nothing(pois):
    # 查「示例甲馆」只会命中一家，没有测到追问
    assert groups_without_case(pois, ["示例甲馆"]) == [
        ("demo-a", "demo-b"),
        ("demo-church", "demo-dome"),
    ]


def test_all_groups_covered(pois):
    assert groups_without_case(pois, ["示例馆", "示例大教堂"]) == []
