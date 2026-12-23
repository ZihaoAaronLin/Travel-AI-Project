"""经验笔记 notes/*.md 的格式和校验（第 3 阶段）。

笔记放「软经验」：交通怎么买票、哪里只收现金、哪里容易被坑。景点几点开门这类硬事实只放 data/，
由代码判定。两边混在一起，模型就可能拿一条过期的笔记去回答开放时间。

一个文件一条笔记，一条只讲一件事。
文件名就是 id，只用小写字母、数字、连字符（它会出现在 note:// 链接里）：

    ---
    title: 维也纳地铁票要自己打卡
    city: Vienna              # 和景点的 city 一致；不限城市的（支付、治安）写 null
    poi_ids: []               # 和哪些景点有关，必须是 data/pois/ 里有的
    category: 交通
    tags: [地铁, 罚款]
    source: 2026-08 亲身经历
    updated: 2026-08-20
    ---
    正文

接口：travelkb.core.notes
- load_notes(directory) -> list[Note]：按 id 排序；目录不存在 → []；坏文件报错时带上文件名
- validate_notes(notes, pois) -> list[NoteIssue(level, note_id, message)]
"""

import datetime as dt

import pytest

from travelkb.core.notes import Note, load_notes, validate_notes

GOOD = """\
---
title: 示例地铁票要自己打卡
city: Budapest
poi_ids: [demo-museum]
category: 交通
tags: [地铁, 罚款]
source: 2026-08 亲身经历
updated: 2026-08-20
---

进站没有闸机，票要自己打卡。

被查到没打卡会罚款。
"""


@pytest.fixture
def notes_dir(tmp_path):
    def _write(**files):
        for name, text in files.items():
            (tmp_path / f"{name.replace('_', '-')}.md").write_text(text, encoding="utf-8")
        return tmp_path

    return _write


def make_note(**overrides) -> Note:
    fields = {
        "id": "demo-note",
        "title": "示例笔记",
        "city": "Budapest",
        "category": "交通",
        "source": "2026-08 亲身经历",
        "updated": dt.date(2026, 8, 20),
        "body": "进站没有闸机，票要自己打卡。",
    }
    return Note(**{**fields, **overrides})


# ---- 读文件 ----


def test_note_file_is_read_with_its_name_as_id(notes_dir):
    [note] = load_notes(notes_dir(demo_metro=GOOD))

    assert note.id == "demo-metro"
    assert (note.title, note.city, note.category) == ("示例地铁票要自己打卡", "Budapest", "交通")
    assert (note.poi_ids, note.tags) == (["demo-museum"], ["地铁", "罚款"])
    assert (note.source, note.updated) == ("2026-08 亲身经历", dt.date(2026, 8, 20))
    assert note.body == "进站没有闸机，票要自己打卡。\n\n被查到没打卡会罚款。"


def test_notes_are_sorted_by_id(notes_dir):
    assert [n.id for n in load_notes(notes_dir(b_note=GOOD, a_note=GOOD))] == ["a-note", "b-note"]


def test_no_notes_directory_means_no_notes(tmp_path):
    # 笔记是可选的：没有这个目录，核验功能照常
    assert load_notes(tmp_path / "notes") == []


def test_general_note_has_no_city(notes_dir):
    [note] = load_notes(notes_dir(demo=GOOD.replace("city: Budapest", "city: null")))

    assert note.city is None


@pytest.mark.parametrize(
    "broken",
    [
        "没有开头那一段信息，直接写正文",
        GOOD.replace("category: 交通\n", ""),  # 少字段
        GOOD.replace("tags:", "tag:"),  # 字段名写错
        GOOD.split("进站")[0],  # 只有信息没有正文
        GOOD.replace("updated: 2026-08-20", "updated: 去年夏天"),
    ],
    ids=["没有信息段", "少字段", "字段名写错", "没有正文", "日期写错"],
)
def test_broken_note_names_the_file(notes_dir, broken):
    with pytest.raises(ValueError, match="demo-bad.md"):
        load_notes(notes_dir(demo_bad=broken))


def test_file_name_must_work_as_an_id(tmp_path):
    (tmp_path / "地铁 票.md").write_text(GOOD, encoding="utf-8")

    with pytest.raises(ValueError, match="地铁 票.md"):
        load_notes(tmp_path)


# ---- 校验 ----


def problems(notes, pois):
    return [(issue.level, issue.note_id) for issue in validate_notes(notes, pois)]


def test_clean_note_has_no_issues(make_poi):
    assert problems([make_note(poi_ids=["demo-museum"])], [make_poi()]) == []


def test_unknown_poi_is_an_error(make_poi):
    assert problems([make_note(poi_ids=["no-such-place"])], [make_poi()]) == [
        ("error", "demo-note")
    ]


def test_note_and_its_poi_must_be_in_the_same_city(make_poi):
    note = make_note(city="Vienna", poi_ids=["demo-museum"])  # 示例博物馆在布达佩斯

    assert problems([note], [make_poi()]) == [("error", "demo-note")]


@pytest.mark.parametrize("hours", ["10:00-18:00", "10:00–18:00", "9：00 到 17：30", "10:00~18:00"])
def test_opening_hours_do_not_belong_in_notes(make_poi, hours):
    # 硬事实写进笔记就没人核验、也不会过期：提醒把它挪到 data/pois/
    note = make_note(body=f"这家馆 {hours} 开放，周一闭馆。")

    assert problems([note], [make_poi()]) == [("warning", "demo-note")]


def test_a_single_time_is_fine(make_poi):
    note = make_note(body="早上 8:30 之前去，人最少，适合拍照。")

    assert problems([note], [make_poi()]) == []


def test_a_very_long_note_should_be_split(make_poi):
    # 一条讲一件事。太长的话，搜到了也只能给模型看一小段
    assert problems([make_note(body="长" * 1501)], [make_poi()]) == [("warning", "demo-note")]
