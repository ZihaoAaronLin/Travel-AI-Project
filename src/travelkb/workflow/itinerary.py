"""行程草稿的格式，和日期推算。

模型只照抄行程上写的东西；哪一年、第几天是哪天、星期几对不对，全由这里的代码算。
"""

import datetime as dt
import re
from dataclasses import dataclass
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from travelkb.core.models import WEEKDAY_ZH, WEEKDAYS, Weekday

_CLOCK = re.compile(r"^(\d|[01]\d|2[0-3]):([0-5]\d)$")


def _pad_hours(value: str) -> str:
    match = _CLOCK.match(value)
    if match is None:
        raise ValueError(f"时刻要写成 HH:MM，收到 {value!r}")
    return f"{match[1].zfill(2)}:{match[2]}"


Clock = Annotated[str, AfterValidator(_pad_hours)]  # "9:00" 收成 "09:00"，「上午」报错


class Form(BaseModel):
    """让模型填的表。多出来的字段一律报错：它只能填表，不能夹带自己的结论。"""

    model_config = ConfigDict(extra="forbid")


class StopDraft(Form):
    name: str = Field(min_length=1, description="行程里写的地名，原样抄")
    city: str | None = Field(description="所在城市的英文名，如 Budapest；看不出来就 null")
    arrive: Clock | None = Field(description="到达时刻 HH:MM；行程没写具体时刻就 null")
    leave: Clock | None = Field(description="离开时刻 HH:MM；没写就 null")


class DayDraft(Form):
    day: int = Field(ge=1, description="第几天，从 1 开始")
    date: str | None = Field(
        description="行程里写的日期：写了年份是 YYYY-MM-DD，没写年份是 MM-DD，没写日期就 null"
    )
    weekday: Weekday | None = Field(description="行程里写的星期几，没写就 null")
    stops: list[StopDraft]


class ItineraryDraft(Form):
    days: list[DayDraft]
    skipped: list[str] = Field(description="没当成景点的内容，如吃饭、交通、住宿，每条照抄")


@dataclass(frozen=True)
class DayDate:
    date: dt.date | None  # None：实在不知道是哪天
    note: str | None = None  # 要告诉用户的话


def settle_dates(
    draft: ItineraryDraft, today: dt.date, start_date: dt.date | None = None
) -> list[DayDate]:
    """给每一天定下日期。写了的照写的来，没写的从别的天往前后数。

    用户自己选了第 1 天（start_date），就以选的为准：整份行程跟着挪。
    """
    written = [_read_date(day.date, today) for day in draft.days]
    first_day = _first_day(draft, written)
    if start_date is None or start_date == first_day:
        return [
            _settle(day, date, first_day) for day, date in zip(draft.days, written, strict=True)
        ]
    return [_move(day, first_day, start_date) for day in draft.days]


def _read_date(text: str | None, today: dt.date) -> dt.date | None:
    if text is None:
        return None
    try:
        if text.count("-") == 2:
            return dt.date.fromisoformat(text)
        month, day = (int(part) for part in text.split("-"))
        # 没写年份：指今天或以后最近的那一天
        this_year = dt.date(today.year, month, day)
        return this_year if this_year >= today else dt.date(today.year + 1, month, day)
    except ValueError:
        return None


def _first_day(draft: ItineraryDraft, written: list[dt.date | None]) -> dt.date | None:
    """第 1 天是哪天：找一个写了日期的天，往回数。"""
    for day, date in zip(draft.days, written, strict=True):
        if date is not None:
            return date - dt.timedelta(days=day.day - 1)
    return None


def _move(day: DayDraft, first_day: dt.date | None, start_date: dt.date) -> DayDate:
    """第 1 天从 first_day 挪到 start_date，这一天跟着挪。写了日期的，中间隔几天照原来的隔。"""
    # 没写年份的，指第 1 天以后最近的那一天
    written = _read_date(day.date, first_day) if first_day else None
    if written is not None:
        date = start_date + (written - first_day)
        return DayDate(date, f"行程写的是 {_zh(written)}，按你选的，挪到 {_zh(date)}核验。")
    date = start_date + dt.timedelta(days=day.day - 1)
    if day.date is not None:
        return DayDate(date, f"行程写的日期 {day.date} 不存在，从你选的第 1 天往后数。")
    # 有日期被挪走，行程写的星期几说的就是原来那天，不再拿它对；整份都没写日期的，才对
    return DayDate(date) if first_day else _settle(day, date, None)


def _zh(date: dt.date) -> str:
    return f"{date.month} 月 {date.day} 日"


def _settle(day: DayDraft, date: dt.date | None, first_day: dt.date | None) -> DayDate:
    if day.date is not None and date is None:
        return DayDate(None, f"行程写的日期 {day.date} 不存在，这一天没法核验")
    if date is None:
        if first_day is None:
            return DayDate(None, "行程没写这是哪天，没法核验")
        date = first_day + dt.timedelta(days=day.day - 1)
    actual = WEEKDAYS[date.weekday()]
    if day.weekday is not None and day.weekday != actual:
        wrong, right = WEEKDAY_ZH[day.weekday], WEEKDAY_ZH[actual]
        return DayDate(date, f"行程写的是{wrong}，这一天其实是{right}，按日期核验。")
    return DayDate(date)
