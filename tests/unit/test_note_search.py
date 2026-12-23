"""笔记检索（第 3 阶段）：关键词检索，不用向量库。

用 SQLite FTS5 的 trigram 分词：三个字以上的词按子串命中，还能按相关度排序。
它搜不到少于三个字的词（实测「地铁」0 条），而中文常用词大多是两个字，所以短词退回普通的包含匹配。
语料只有几百条，建索引几毫秒，server 启动时现建，不落盘。

接口：travelkb.core.notes
- NoteIndex(notes).search(query, city=None, poi_id=None, category=None, limit=5) -> NoteSearch
- NoteSearch(total, hits)：total 是符合条件的总数，hits 最多 limit 条
- NoteHit(note, text, truncated)：短笔记给全文；长笔记给命中处附近的一段，truncated=True
"""

import datetime as dt

import pytest

from travelkb.core.notes import Note, NoteIndex


def note(note_id, title, body, **overrides) -> Note:
    fields = {
        "city": "Vienna",
        "category": "交通",
        "source": "亲身经历",
        "updated": dt.date(2026, 8, 1),
    }
    return Note(id=note_id, title=title, body=body, **{**fields, **overrides})


@pytest.fixture
def index():
    return NoteIndex(
        [
            note(
                "metro-ticket",
                "地铁票要打卡",
                "进站没有闸机，票要自己打卡，不打卡被查到罚款。",
                tags=["U-Bahn"],
            ),
            note("night-bus", "夜间公交", "地铁停运之后可以坐夜间公交，票是通用的。"),
            note("cash-only", "市集只收现金", "圣诞市集的小摊只收现金。", category="支付"),
            note(
                "palace-photo",
                "宫殿拍照",
                "Schönbrunn 后山的凯旋门拍全景最好。",
                poi_ids=["schonbrunn-palace"],
                category="机位",
            ),
            note(
                "market-hall", "中央市场", "二楼的炸面饼要现金。", city="Budapest", category="餐饮"
            ),
            note(
                "card-fee",
                "刷卡手续费",
                "欧元区刷卡选当地货币，别选人民币。",
                city=None,
                category="支付",
            ),
        ]
    )


def ids(result):
    return [hit.note.id for hit in result.hits]


# ---- 找得到 ----


def test_finds_a_phrase_inside_the_text(index):
    assert ids(index.search("没有闸机")) == ["metro-ticket"]


def test_finds_two_character_words(index):
    # trigram 搜不到两个字的词；不退回普通匹配的话，「罚款」「现金」全是 0 条
    assert ids(index.search("罚款")) == ["metro-ticket"]
    assert set(ids(index.search("现金"))) == {"cash-only", "market-hall"}


def test_titles_and_tags_are_searched_too(index):
    assert ids(index.search("刷卡手续费")) == ["card-fee"]
    assert ids(index.search("U-Bahn")) == ["metro-ticket"]


def test_case_and_accents_do_not_matter(index):
    assert ids(index.search("schonbrunn")) == ["palace-photo"]


def test_notes_matching_more_words_come_first(index):
    # 「地铁」两条都有，「打卡」只有一条有：两个词都中的排前面，只中一个的也留着
    assert ids(index.search("地铁 打卡")) == ["metro-ticket", "night-bus"]


def test_nothing_found_is_an_empty_result(index):
    result = index.search("滑雪场")

    assert (result.total, result.hits) == (0, [])


# ---- 筛选 ----


def test_city_filter_keeps_notes_that_apply_everywhere(index):
    # 刷卡那条不限城市，去哪都用得上；布达佩斯的市场不该出现
    assert set(ids(index.search("现金 刷卡", city="Vienna"))) == {"cash-only", "card-fee"}


def test_poi_and_category_filters(index):
    assert ids(index.search("拍全景", poi_id="schonbrunn-palace")) == ["palace-photo"]
    assert ids(index.search("现金", category="餐饮")) == ["market-hall"]
    assert ids(index.search("拍全景", poi_id="louvre-museum")) == []


def test_limit_caps_the_hits_but_total_tells_the_truth(index):
    result = index.search("现金", limit=1)

    assert len(result.hits) == 1
    assert result.total == 2


# ---- 查询里什么都可能有 ----


@pytest.mark.parametrize(
    "query", ['"', "100%", "a_b", "罚款*", "地铁 AND", "NEAR(票 卡)", "票:要", "\\"]
)
def test_symbols_are_plain_text_not_search_syntax(index, query):
    # 模型写的查询原样进来：引号、星号、AND 都不能让检索报错，% 和 _ 也不能当通配符命中一切
    assert index.search(query).total < 6


def test_blank_query_is_refused(index):
    with pytest.raises(ValueError, match="query"):
        index.search("   ")


# ---- 给模型看多少 ----


def test_short_note_is_returned_whole(index):
    [hit] = index.search("没有闸机").hits

    assert hit.text == "进站没有闸机，票要自己打卡，不打卡被查到罚款。"
    assert hit.truncated is False


def test_long_note_is_cut_around_the_match():
    body = "开头" * 500 + "这里提到了退税窗口的位置" + "结尾" * 500
    [hit] = NoteIndex([note("long", "很长的笔记", body)]).search("退税窗口").hits

    assert "退税窗口的位置" in hit.text
    assert hit.truncated is True
    assert len(hit.text) < 700


def test_long_note_matched_only_by_title_starts_from_the_beginning():
    [hit] = (
        NoteIndex([note("long", "退税全流程", "第一步" + "很长" * 600)]).search("退税全流程").hits
    )

    assert hit.text.startswith("第一步")
    assert hit.truncated is True


def test_empty_index_finds_nothing():
    assert NoteIndex([]).search("地铁").total == 0
