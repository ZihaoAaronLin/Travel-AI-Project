"""行程草稿的格式，和日期推算。

模型只照抄行程上写的东西；哪一年、第几天是哪天、星期几对不对，全由这里的代码算。
"""

import datetime as dt
import re
from dataclasses import dataclass

from pydantic import BaseModel, ConfigDict, Field, field_validator

from travelkb.core.models import WEEKDAY_ZH, WEEKDAYS, Weekday

_CLOCK = re.compile(r"^(\d|[01]\d|2[0-3]):([0-5]\d)$")


class _Strict(BaseModel):
    # 多出来的字段一律报错：模型只能填表，不能夹带自己的结论
    model_config = ConfigDict(extra="forbid")


class StopDraft(_Strict):
    name: str = Field(min_length=1, description="行程里写的地名，原样抄")
    city: str | None = Field(description="所在城市的英文名，如 Budapest；看不出来就 null")
    arrive: str | None = Field(description="到达时刻 HH:MM；行程没写具体时刻就 null")
    leave: str | None = Field(description="离开时刻 HH:MM；没写就 null")

    @field_validator("arrive", "leave")
    @classmethod
    def _pad_hours(cls, value: str | None) -> str | None:
        if value is None:
            return None
        match = _CLOCK.match(value)
        if match is None:
            raise ValueError(f"时刻要写成 HH:MM，收到 {value!r}")
        return f"{match[1].zfill(2)}:{match[2]}"


class DayDraft(_Strict):
    day: int = Field(ge=1, description="第几天，从 1 开始")
    date: str | None = Field(
        description="行程里写的日期：写了年份是 YYYY-MM-DD，没写年份是 MM-DD，没写日期就 null"
    )
    weekday: Weekday | None = Field(description="行程里写的星期几，没写就 null")
    stops: list[StopDraft]


class ItineraryDraft(_Strict):
    days: list[DayDraft]
    skipped: list[str] = Field(description="没当成景点的内容，如吃饭、交通、住宿，每条照抄")


@dataclass(frozen=True)
class DayDate:
    date: dt.date | None  # None：实在不知道是哪天
    note: str | None = None  # 要告诉用户的话


def settle_dates(
    draft: ItineraryDraft, today: dt.date, start_date: dt.date | None = None
) -> list[DayDate]:
    """给每一天定下日期。写了日期的照写的来；没写的，从起始日或别的天往前后数。"""
    written = [_read_date(day.date, today) for day in draft.days]
    first_day = start_date or _first_day(draft, written)
    return [_settle(day, date, first_day) for day, date in zip(draft.days, written, strict=True)]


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
