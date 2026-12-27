"""行程里的日期：模型只负责照抄，哪一年、第几天是哪天、星期几对不对，全由代码算。

模型常把星期几算错，日期推算一步都不交给它。

接口：travelkb.workflow.itinerary
- StopDraft(name, city, arrive, leave)：arrive / leave 是 "HH:MM"，行程没写就是 None
- DayDraft(day, date, weekday, stops)：day 从 1 开始；
  date 是 "YYYY-MM-DD"、"MM-DD"（原文没写年份）或 None；weekday 是行程里写的星期几（MON…SUN）或 None
- ItineraryDraft(days, skipped)：skipped 是没当成景点的内容（吃饭、交通、住宿）
- settle_dates(draft, today, start_date=None) -> list[DayDate(date, note)]，和 days 一一对应；
  实在不知道是哪天就是 None，不猜
"""

import datetime as dt

import pytest
from pydantic import ValidationError

from travelkb.workflow.itinerary import ItineraryDraft, StopDraft, settle_dates

TODAY = dt.date(2026, 10, 2)


def days(*entries) -> ItineraryDraft:
    """entries：(第几天, 日期, 星期几)"""
    return ItineraryDraft.model_validate(
        {
            "days": [
                {"day": n, "date": date, "weekday": weekday, "stops": []}
                for n, date, weekday in entries
            ],
            "skipped": [],
        }
    )


def dates(draft, **kwargs) -> list[dt.date | None]:
    return [day.date for day in settle_dates(draft, TODAY, **kwargs)]


# ---- 哪一年 ----


def test_date_without_a_year_means_the_next_one():
    assert dates(days((1, "10-05", None), (2, "01-03", None))) == [
        dt.date(2026, 10, 5),
        dt.date(2027, 1, 3),  # 1 月已经过去，指的是明年
    ]


def test_today_counts_as_the_next_one():
    assert dates(days((1, "10-02", None))) == [TODAY]


def test_full_date_is_taken_as_written():
    # 写了年份就照写的来，哪怕已经过去：那是用户的意思，不替他改
    assert dates(days((1, "2026-08-24", None))) == [dt.date(2026, 8, 24)]


# ---- 没写日期 ----


def test_missing_dates_are_counted_from_the_start_date():
    draft = days((1, None, None), (2, None, None), (4, None, None))  # 第 3 天没安排

    assert dates(draft, start_date=dt.date(2026, 10, 5)) == [
        dt.date(2026, 10, 5),
        dt.date(2026, 10, 6),
        dt.date(2026, 10, 8),
    ]


def test_missing_dates_are_counted_from_a_day_that_has_one():
    assert dates(days((1, None, None), (2, "10-06", None), (3, None, None))) == [
        dt.date(2026, 10, 5),
        dt.date(2026, 10, 6),
        dt.date(2026, 10, 7),
    ]


def test_unknown_date_stays_unknown():
    [day] = settle_dates(days((1, None, None)), TODAY)

    assert day.date is None
    assert "哪天" in day.note


# ---- 自己选了第 1 天：选的说了算 ----


def test_the_day_you_pick_moves_the_whole_trip():
    # Aaron 选了 1 月 2 日，行程里写着 1 月 1 日，结果还按 1 日核，选的那天被悄悄丢掉。
    # 选了就以选的为准，整份行程跟着挪，中间隔几天照原来的隔
    draft = days((1, "10-05", None), (2, None, None), (3, "10-09", None))

    assert dates(draft, start_date=dt.date(2026, 11, 1)) == [
        dt.date(2026, 11, 1),
        dt.date(2026, 11, 2),
        dt.date(2026, 11, 5),
    ]


def test_a_moved_day_says_what_the_itinerary_said():
    draft = days((1, "10-05", None), (2, None, None))
    first, second = settle_dates(draft, TODAY, start_date=dt.date(2026, 11, 1))

    assert "10 月 5 日" in first.note and "11 月 1 日" in first.note
    assert second.note is None  # 行程本来就没写这天是几号，没有什么被改掉


def test_a_moved_day_does_not_argue_about_the_old_weekday():
    # 「周一」说的是原来那一天。日子都挪走了，不能再说它写错
    [day] = settle_dates(days((1, "10-05", "MON")), TODAY, start_date=dt.date(2026, 11, 1))

    assert "周一" not in day.note

    draft = days((1, "10-05", None), (2, None, "TUE"))  # 第 2 天只写了周二，也是照原来的日子说的
    assert settle_dates(draft, TODAY, start_date=dt.date(2026, 11, 1))[1].note is None


def test_an_undated_trip_still_checks_the_weekday_you_pick():
    # 整份行程没写日期，只写了「周六」。那就是在说自己选的这几天，选成周日要提醒
    [day] = settle_dates(days((1, None, "SAT")), TODAY, start_date=dt.date(2026, 11, 1))

    assert day.date == dt.date(2026, 11, 1)
    assert "周六" in day.note and "周日" in day.note


def test_picking_the_day_already_written_changes_nothing():
    draft = days((1, "10-06", "TUE"), (2, "10-07", "MON"))
    picked = settle_dates(draft, TODAY, start_date=dt.date(2026, 10, 6))

    assert picked == settle_dates(draft, TODAY)
    assert picked[0].note is None
    assert "周一" in picked[1].note  # 没挪，星期几写错了照样要说


def test_days_across_new_year_stay_in_order_when_moved():
    # 今天 12 月 31 日，行程从 30 日排到元旦。没写年份的 30 日会被当成明年的，
    # 挪的时候不能因此差出一年
    draft = days((1, "12-30", None), (2, "12-31", None), (3, "01-01", None))
    moved = settle_dates(draft, dt.date(2026, 12, 31), start_date=dt.date(2027, 2, 1))

    assert [day.date for day in moved] == [dt.date(2027, 2, n) for n in (1, 2, 3)]


def test_an_impossible_date_is_counted_from_the_day_you_pick():
    draft = days((1, "10-05", None), (2, "02-30", None))
    _, day = settle_dates(draft, TODAY, start_date=dt.date(2026, 11, 1))

    assert day.date == dt.date(2026, 11, 2)
    assert "02-30" in day.note


# ---- 写错了 ----


def test_wrong_weekday_is_pointed_out():
    [day] = settle_dates(days((1, "10-06", "WED")), TODAY)

    assert day.date == dt.date(2026, 10, 6)  # 按日期算，不按星期几算
    assert "周三" in day.note and "周二" in day.note


def test_matching_weekday_needs_no_note():
    [day] = settle_dates(days((1, "10-06", "TUE")), TODAY)

    assert day.note is None


def test_impossible_date_is_unknown_not_a_crash():
    [day] = settle_dates(days((1, "02-30", None)), TODAY)

    assert day.date is None
    assert "02-30" in day.note


# ---- 时刻 ----


def test_short_hours_are_padded():
    stop = StopDraft(name="示例馆", city=None, arrive="9:00", leave="10:30")

    assert (stop.arrive, stop.leave) == ("09:00", "10:30")


@pytest.mark.parametrize("bad", ["上午", "25:00", "9 点", "930"])
def test_vague_times_are_refused(bad):
    # 「上午」不是时刻：模型应该留空，而不是替用户编一个
    with pytest.raises(ValidationError):
        StopDraft(name="示例馆", city=None, arrive=bad, leave=None)
