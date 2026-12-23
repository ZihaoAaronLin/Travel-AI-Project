"""检索时把城市的中文叫法和分类也算进去（第 3 阶段，拆真实笔记时补的）。

笔记的 city 写的是英文（Vienna），正文里往往不提城市名。
用户和模型都会查「维也纳 机场」「米兰 餐饮」：不把这两样放进检索范围，
几座城市的机场笔记就混在一起分不出先后。

接口：
- NoteIndex(notes, city_names=None)：city_names 就是 data/cities.yaml，{城市英文名: [其他叫法]}
- search 的 city 认得这些叫法；category 不存在时报错并列出有哪些；整句搜不到时拆出认得的词
- validate_notes(notes, pois, cities=None)：给了 cities 就检查 city 写得对不对
"""

import datetime as dt

import pytest
from mcp import Client

from travelkb.core.notes import Note, NoteIndex, validate_notes
from travelkb.server import build_server

CITY_NAMES = {"Vienna": ["维也纳"], "Milan": ["米兰"]}


def note(note_id, title, body, city, category="交通") -> Note:
    return Note(
        id=note_id,
        title=title,
        body=body,
        city=city,
        category=category,
        source="攻略",
        updated=dt.date(2026, 8, 1),
    )


@pytest.fixture
def index():
    return NoteIndex(
        [
            note("milan-airport", "机场末班车", "平日没有凌晨的班次。", "Milan"),
            note("vienna-airport", "机场进城", "坐普通列车就行。", "Vienna"),
            note("vienna-cake", "蛋糕", "Demel 更好。", "Vienna", category="餐饮"),
        ],
        city_names=CITY_NAMES,
    )


def ids(result):
    return [hit.note.id for hit in result.hits]


def test_chinese_city_name_puts_the_right_airport_first(index):
    assert ids(index.search("维也纳 机场"))[0] == "vienna-airport"
    assert ids(index.search("米兰 机场"))[0] == "milan-airport"


def test_english_city_name_works_too(index):
    assert set(ids(index.search("Vienna"))) == {"vienna-airport", "vienna-cake"}


def test_category_is_searchable(index):
    assert ids(index.search("维也纳 餐饮"))[0] == "vienna-cake"


def test_city_names_are_optional():
    plain = NoteIndex([note("vienna-airport", "机场进城", "坐普通列车就行。", "Vienna")])

    assert ids(plain.search("机场")) == ["vienna-airport"]


def test_misspelled_city_is_an_error(make_poi):
    # 城市名写错的笔记，按城市筛的时候永远查不到，而且不会有任何提示
    typo = note("typo", "标题", "正文", "Viena")

    issues = validate_notes([typo], [make_poi()], cities={"Vienna", "Budapest"})

    assert [(issue.level, issue.note_id) for issue in issues] == [("error", "typo")]


def test_general_and_known_cities_pass(make_poi):
    notes = [note("a", "标题", "正文", None), note("b", "标题", "正文", "Vienna")]

    assert validate_notes(notes, [make_poi()], cities={"Vienna"}) == []


# ---- 查法不合规矩时，不能悄悄返回 0 条 ----
# 返回 0 条会被模型当成「笔记里没写」。下面三种都是拿真实笔记试出来的


def test_sentence_without_spaces_still_finds_the_note(index):
    # 整句当一个词当然搜不到：挑出里面认得的词（标签、分类、城市名）再搜
    assert ids(index.search("维也纳机场怎么进城"))[0] == "vienna-airport"
    assert ids(index.search("米兰机场有没有凌晨的车"))[0] == "milan-airport"


def test_tags_count_as_known_words():
    tagged = note("tap-water", "水", "直接喝。", "Vienna", category="餐饮")
    tagged.tags = ["自来水"]

    assert ids(NoteIndex([tagged]).search("自来水能喝吗")) == ["tap-water"]


def test_sentence_with_no_known_word_finds_nothing():
    # 「电话卡」不能因为别的笔记里有「电话」就凑出一条来
    phone = note("bar", "酒吧", "去之前打电话。", "Milan", category="餐饮")

    assert NoteIndex([phone]).search("电话卡").total == 0


def test_exact_words_are_not_loosened(index):
    # 词本身搜得到，就不再拆：不然「机场进城」会把米兰机场也带出来
    assert ids(index.search("机场进城")) == ["vienna-airport"]


def test_city_filter_understands_other_names(index):
    assert ids(index.search("机场", city="维也纳")) == ["vienna-airport"]
    assert ids(index.search("机场", city="vienna")) == ["vienna-airport"]


def test_unknown_category_says_which_ones_exist(index):
    # 分类是笔记里写什么算什么，模型猜不到
    with pytest.raises(ValueError, match="美食.*交通.*餐饮"):
        index.search("机场", category="美食")


@pytest.mark.anyio
async def test_tool_description_lists_the_categories(make_poi):
    notes = [
        note("a", "标题", "正文", "Vienna", category="治安"),
        note("b", "标题", "正文", None, category="演出"),
    ]
    async with Client(build_server([make_poi()], notes=notes), raise_exceptions=True) as client:
        [tool] = [t for t in (await client.list_tools()).tools if t.name == "search_notes"]

    description = str(tool.input_schema["properties"]["category"])
    assert "治安" in description and "演出" in description


def test_latin_words_match_whole_words_only():
    # 机场代码 LIN 是标签，但 berlin 里的 lin 不是它
    linate = note("linate", "去机场", "坐地铁。", "Milan")
    linate.tags = ["LIN"]
    small = NoteIndex([linate])

    assert small.search("berlin").total == 0
    assert ids(small.search("怎么去LIN机场")) == ["linate"]


def test_spaces_between_chinese_and_digits_do_not_matter():
    # 笔记写「8 月」「22 路电车」，模型多半写「8月」「22路电车」
    august = note("august", "8 月很多餐厅放假", "坐 22 路电车。", "Milan", category="餐饮")

    assert ids(NoteIndex([august]).search("8月")) == ["august"]
    assert ids(NoteIndex([august]).search("22路电车")) == ["august"]
    assert ids(NoteIndex([august]).search("8 月")) == ["august"]


def test_title_hit_beats_a_passing_mention():
    # 两个字的词走包含匹配，也要分标题和正文：顺带提到「机场」的不该排在讲机场的前面
    mention = note("a-week-pass", "买周票", "机场有免费 wifi，落地就能买。", "Vienna")
    about = note("b-airport", "机场进城", "坐普通列车就行。", "Vienna")

    assert ids(NoteIndex([mention, about]).search("机场")) == ["b-airport", "a-week-pass"]
