"""一个人多久能请模型几次。请一次花一次钱，写个循环就能把余额刷光。

只是软的：线上同时开着好几台机器，各记各的，重启就清零。真正的上限是模型账户里存了多少钱，
存得少，亏也亏不到哪去。
"""

import time
from collections.abc import Callable

MINUTE, DAY = 60, 24 * 3600
CROWD = 5000  # 记到这么多人就全忘掉，免得内存越用越多


class Gate:
    def __init__(
        self, per_minute: int = 8, per_day: int = 40, clock: Callable[[], float] = time.monotonic
    ):
        self._per_minute, self._per_day, self._clock = per_minute, per_day, clock
        self._past: dict[str, list[float]] = {}  # 谁 → 这一天里每次是什么时候来的

    def refuse(self, who: str) -> str | None:
        """放行就记上一次，返回 None；不放行就返回一句话，说要等多久。"""
        now = self._clock()
        past = [then for then in self._past.get(who, []) if now - then < DAY]
        if sum(now - then < MINUTE for then in past) >= self._per_minute:
            return "请得太快了，等一分钟再试"
        if len(past) >= self._per_day:
            return "今天的次数用完了，明天再来"
        if len(self._past) >= CROWD:
            self._past.clear()
        self._past[who] = [*past, now]
        return None
