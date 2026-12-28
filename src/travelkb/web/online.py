"""放到网上的那一份。规则、页面、核验的流程和本机是同一套，这里只有线上才要的：

- 后台什么都不记：线上的机器随时会换一台。一份核验写在一张签了名的票上，网页拿着，下次带来接着办
- 请模型要花钱：行程有字数上限，一个人能请几次有数；样例是事先抄好的，不用请
"""

import datetime as dt
from collections.abc import Callable
from dataclasses import dataclass

from pydantic import BaseModel
from starlette.requests import Request
from starlette.responses import JSONResponse

from travelkb.web.desk import Audit, Desk, Refused, read_form
from travelkb.web.gate import Gate
from travelkb.web.ticket import BadTicket, seal, unseal
from travelkb.workflow.extract import Llm
from travelkb.workflow.itinerary import ItineraryDraft

MOST = 4000  # 行程最多几个字。三个星期的行程也用不到一半


@dataclass(frozen=True)
class Online:
    secret: bytes  # 给票签名用，只有后台知道
    ready: dict[str, ItineraryDraft]  # 事先抄好的样例：原文 → 表格
    gate: Gate


class Carried(BaseModel):
    ticket: str


class Slip(BaseModel):
    """票上写的。没有结论：结论每次都由代码重新核。"""

    text: str
    start_date: dt.date | None
    draft: ItineraryDraft
    choices: dict[str, str]
    ms: int  # 抄表格花了多久，「它是怎么核的」里要写


class OnlineDesk(Desk):
    def __init__(
        self, llm: Llm, today: Callable[[], dt.date], online: Online, planner: Llm | None = None
    ):
        super().__init__(llm, today, planner)
        self._online = online

    async def improve(self, request: Request) -> JSONResponse:
        self._admit(request)
        return await super().improve(request)

    async def _copy(self, request: Request, text: str, log: list[dict]) -> ItineraryDraft:
        ready = self._online.ready.get(text.strip())
        if ready is not None:
            log.append(self._copied(text, ready, ms=0))
            return ready
        if len(text) > MOST:
            raise Refused(413, f"行程太长了：最多 {MOST} 个字，这份有 {len(text)} 个")
        self._admit(request)
        return await super()._copy(request, text, log)

    async def _find(self, request: Request) -> Audit:
        carried = await read_form(request, Carried)
        try:
            slip = Slip.model_validate(unseal(carried.ticket, self._online.secret))
        except BadTicket as err:
            raise Refused(400, "这份核验接不上了，请重新核一次") from err
        log = [self._copied(slip.text, slip.draft, slip.ms)]
        return Audit(slip.text, slip.start_date, slip.draft, log, slip.choices)

    def _keep(self, audit: Audit) -> dict:
        slip = Slip(
            text=audit.text,
            start_date=audit.start_date,
            draft=audit.draft,
            choices=audit.choices,
            ms=audit.log[0]["ms"],  # 第一步总是抄表格
        )
        return {"id": audit.id, "ticket": seal(slip.model_dump(mode="json"), self._online.secret)}

    def _copied(self, text: str, draft: ItineraryDraft, ms: int) -> dict:
        """补上「抄表格」这一步的记录，写法和 read_itinerary 一样。"""
        ready = text.strip() in self._online.ready
        entry = {"tool": "extract", "input": {"text": text}, "output": draft.model_dump(), "ms": ms}
        return entry | {"ready": ready}

    def _admit(self, request: Request) -> None:
        """要请模型了，先看这个人今天请了几次。"""
        # Vercel 会把 x-forwarded-for 换成它亲眼看到的地址，访客自己写的不算数
        forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        why_not = self._online.gate.refuse(forwarded or request.client.host)
        if why_not:
            raise Refused(429, f"{why_not}。样例不算次数，随时能看")
