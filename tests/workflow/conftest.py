"""第 5 阶段（代码编排的核验流程）的假数据。景点、时间、网址全是编的。

日期速查（2026 年）：10-05 周一，10-06 周二。固定的「今天」是 2026-10-02。
"""

import datetime as dt

import pytest
from mcp import Client

from travelkb.core.models import Poi
from travelkb.server import build_server
from travelkb.workflow.itinerary import ItineraryDraft

TODAY = dt.date(2026, 10, 2)
NOW = dt.datetime(2026, 10, 2, 8, 0, tzinfo=dt.UTC)
VALID = [dt.date(2026, 10, 1), dt.date(2026, 12, 31)]
EVERY_DAY = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]


def fake_poi(
    poi_id: str, zh: str, rules: list[dict], aliases=(), url="https://example.org/"
) -> Poi:
    return Poi.model_validate(
        {
            "id": poi_id,
            "city": "Budapest",
            "country": "HU",
            "tz": "Europe/Budapest",
            "category": "museum",
            "status": "OPEN",
            "review": "draft",
            "names": {"local": None, "en": poi_id.replace("-", " "), "zh": zh},
            "aliases": list(aliases),
            "rules": [{"valid": VALID, **rule} for rule in rules],
            "exceptions": [],
            "source_url": url + poi_id if rules else None,
            "verified_at": dt.date(2026, 10, 1) if rules else None,
        }
    )


@pytest.fixture
def pois() -> list[Poi]:
    return [
        fake_poi(
            "demo-museum",
            "示例博物馆",
            [
                {
                    "id": "r1",
                    "days": EVERY_DAY[1:],
                    "open": "10:00",
                    "close": "18:00",
                    "last_entry": "17:00",
                },
                {"id": "r2", "days": ["MON"], "closed": True},
            ],
        ),
        fake_poi(
            "demo-church",
            "示例教堂",
            [{"id": "r1", "days": EVERY_DAY, "open": "09:00", "close": "17:45"}],
        ),
        # 「示例堡」分两处，叫同一个名字；免费区官网没写时间，所以没有规则
        fake_poi("demo-fort-free", "示例堡免费区", [], aliases=["示例堡"]),
        fake_poi(
            "demo-fort-terrace",
            "示例堡观景台",
            [{"id": "r1", "days": EVERY_DAY, "open": "09:00", "close": "19:00"}],
            aliases=["示例堡"],
        ),
    ]


class SpyClient:
    """记下代码调了哪些工具，再转给真的 server。"""

    def __init__(self, inner: Client):
        self.inner = inner
        self.calls: list[tuple[str, dict]] = []

    async def call_tool(self, name: str, arguments: dict):
        self.calls.append((name, arguments))
        return await self.inner.call_tool(name, arguments)

    @property
    def names(self) -> list[str]:
        return [name for name, _ in self.calls]


@pytest.fixture
async def client(pois):
    server = build_server(pois, clock=lambda: NOW, city_names={"Budapest": ["布达佩斯"]})
    async with Client(server) as inner:
        yield SpyClient(inner)


def stop(name, arrive=None, leave=None, city="Budapest") -> dict:
    return {"name": name, "city": city, "arrive": arrive, "leave": leave}


def one_day(*stops, date="10-05", weekday=None, skipped=()) -> ItineraryDraft:
    """只有一天的行程。10 月 5 日是周一，示例博物馆闭馆。"""
    day = {"day": 1, "date": date, "weekday": weekday, "stops": list(stops)}
    return ItineraryDraft.model_validate({"days": [day], "skipped": list(skipped)})
