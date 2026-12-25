"""短片里的天色：某座城市某一天，太阳在几点有多高。

公式是美国国家海洋和大气管理局（NOAA）公开的简化版，误差在一度以内。只用来给画面上色，不参与任何核验。
"""

import datetime as dt
import math
from zoneinfo import ZoneInfo

# 市中心的纬度、经度和时区。只给天色用，所以两位小数就够
CITIES = {
    "Budapest": (47.50, 19.04, "Europe/Budapest"),
    "Vienna": (48.21, 16.37, "Europe/Vienna"),
    "Prague": (50.08, 14.44, "Europe/Prague"),
    "Milan": (45.46, 9.19, "Europe/Rome"),
    "Paris": (48.86, 2.35, "Europe/Paris"),
    "Hallstatt": (47.56, 13.65, "Europe/Vienna"),
}
DEFAULT_CITY = "Budapest"
HALF_HOURS = 49  # 0 点到 24 点，每半小时一个数


def sun_altitude(city: str, when: dt.datetime) -> float:
    """太阳高度角（度），地平线以下是负数。when 是当地时间，不带时区。"""
    latitude, longitude, zone = CITIES[city]
    offset = when.replace(tzinfo=ZoneInfo(zone)).utcoffset().total_seconds() / 60
    minutes = when.hour * 60 + when.minute
    # 一年走到了哪儿，换成角度
    year = 2 * math.pi / 365 * (when.timetuple().tm_yday - 1 + (minutes / 60 - 12) / 24)
    # 时差：钟面上的正午和太阳真正到最高点差几分钟
    equation = 229.18 * (
        0.000075
        + 0.001868 * math.cos(year)
        - 0.032077 * math.sin(year)
        - 0.014615 * math.cos(2 * year)
        - 0.040849 * math.sin(2 * year)
    )
    # 赤纬：太阳直射哪条纬线，冬天在南半球，所以冬天的太阳低
    declination = (
        0.006918
        - 0.399912 * math.cos(year)
        + 0.070257 * math.sin(year)
        - 0.006758 * math.cos(2 * year)
        + 0.000907 * math.sin(2 * year)
        - 0.002697 * math.cos(3 * year)
        + 0.00148 * math.sin(3 * year)
    )
    solar = minutes + equation + 4 * longitude - offset  # 真太阳时，分钟
    hour_angle = math.radians(solar / 4 - 180)
    lat = math.radians(latitude)
    height = math.sin(lat) * math.sin(declination) + math.cos(lat) * math.cos(
        declination
    ) * math.cos(hour_angle)
    return math.degrees(math.asin(max(-1.0, min(1.0, height))))


def day_curve(city: str | None, date: dt.date) -> list[float]:
    """这一天每半小时的太阳高度。不认得的城市按布达佩斯算：只是天色，差一点不要紧。"""
    known = city if city in CITIES else DEFAULT_CITY
    midnight = dt.datetime.combine(date, dt.time())
    last = midnight + dt.timedelta(hours=23, minutes=59)
    times = [min(midnight + dt.timedelta(minutes=30 * i), last) for i in range(HALF_HOURS)]
    return [round(sun_altitude(known, time), 1) for time in times]
