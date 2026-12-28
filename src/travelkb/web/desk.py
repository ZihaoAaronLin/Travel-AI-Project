"""三个接口怎么办事：贴行程、选同名、让模型改。本机和线上同一套，线上只改几处，见 online.py。

网页交不上来自己的结论：每一条结论都由这里重新核出来。
"""

import datetime as dt
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field

from mcp import Client
from pydantic import BaseModel, ValidationError
from starlette.requests import Request
from starlette.responses import JSONResponse

from travelkb.web.sky import day_curve
from travelkb.web.steps import explain
from travelkb.workflow.extract import Llm
from travelkb.workflow.improve import Improved, improve
from travelkb.workflow.itinerary import ItineraryDraft
from travelkb.workflow.report import improved_to_markdown, to_markdown
from travelkb.workflow.run import read_itinerary
from travelkb.workflow.verify import Report, verify


class NewAudit(BaseModel):
    text: str
    start_date: dt.date | None = None


class Choice(BaseModel):
    key: str
    poi_id: str


class Refused(Exception):
    """不能办，连同状态码和一句人话。"""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


@dataclass
class Audit:
    """一份核验：贴的是什么、抄成了什么、选过什么，和代码核出来的报告。"""

    text: str
    start_date: dt.date | None
    draft: ItineraryDraft
    log: list[dict]
    choices: dict[str, str] = field(default_factory=dict)
    report: Report | None = None
    improved: Improved | None = None
    id: str = field(default_factory=lambda: uuid.uuid4().hex)


class Desk:
    """存着这次打开以来的每份核验。只有一个人用，放在内存里就够，关掉就没了。"""

    def __init__(self, llm: Llm, today: Callable[[], dt.date], planner: Llm | None = None):
        """llm 抄表格；planner 出主意改行程，不给就还是同一个。"""
        self._llm, self._planner, self._today = llm, planner or llm, today
        self._audits: dict[str, Audit] = {}
        self.client: Client | None = None

    # ---- 三个接口 ----

    async def open(self, request: Request) -> JSONResponse:
        asked = await read_form(request, NewAudit)
        log: list[dict] = []
        draft = await self._copy(request, asked.text, log)
        audit = Audit(asked.text, asked.start_date, draft, log)
        audit.report = await self._check(audit, audit.choices)
        return self._answer(audit)

    async def choose(self, request: Request) -> JSONResponse:
        audit = await self._find(request)
        picked = await read_form(request, Choice)
        choices = audit.choices | {picked.key: picked.poi_id}
        try:
            report = await self._check(audit, choices)
        except ValueError as err:  # 选了不在选项里的
            raise Refused(400, str(err)) from err
        # 改过的行程是照旧选择改的，选择变了就作废
        audit.report, audit.choices, audit.improved = report, choices, None
        return self._answer(audit)

    async def improve(self, request: Request) -> JSONResponse:
        audit = await self._find(request)
        if audit.report is None:  # 线上：票上没有结论，重新核一遍
            audit.report = await self._check(audit, audit.choices)
        audit.improved = await improve(audit.report, self._planner, self.client, audit.log.append)
        return self._answer(audit)

    # ---- 线上有自己做法的三步 ----

    async def _copy(self, request: Request, text: str, log: list[dict]) -> ItineraryDraft:
        """请模型把行程抄成表格。"""
        return await read_itinerary(text, self._llm, log.append)

    async def _find(self, request: Request) -> Audit:
        """接着办哪一份。"""
        key = request.path_params["id"]
        if key not in self._audits:
            raise Refused(404, "这份核验已经不在了，可能是后台重启过，请重新核一次")
        return self._audits[key]

    def _keep(self, audit: Audit) -> dict:
        """记下来，返回网页下次要带来的东西。"""
        self._audits[audit.id] = audit
        return {"id": audit.id}

    # ---- 共用的 ----

    async def _check(self, audit: Audit, choices: dict[str, str]) -> Report:
        return await verify(
            audit.draft,
            audit.text,
            self.client,
            self._today(),
            audit.start_date,
            choices,
            audit.log.append,
        )

    def _skies(self, report: Report) -> list[dict]:
        """每天的天色，给画面用。不知道是哪天的，按今天画。"""
        skies = []
        for day in report.days:
            city = next((stop.city for stop in day.stops if stop.city), None)
            skies.append({"altitude": day_curve(city, day.date or self._today())})
        return skies

    def _answer(self, audit: Audit) -> JSONResponse:
        improved = audit.improved and audit.improved.model_dump(mode="json") | {
            "markdown": improved_to_markdown(audit.improved)
        }
        return JSONResponse(
            self._keep(audit)
            | {
                "report": audit.report.model_dump(mode="json"),
                "markdown": to_markdown(audit.report),
                "improved": improved,
                "steps": explain(audit.log),
                "skies": self._skies(audit.report),
            }
        )


async def read_form(request: Request, form: type[BaseModel]) -> BaseModel:
    # 跨站的普通表单发不了 JSON 类型，浏览器会先来问能不能发，我们不答应，它就发不出来
    if request.headers.get("content-type", "").split(";")[0] != "application/json":
        raise Refused(415, "只收 JSON")
    try:
        return form.model_validate(await request.json())
    except ValidationError as err:
        raise Refused(400, f"请求格式不对：{err}") from err
    except ValueError as err:
        raise Refused(400, "请求不是 JSON") from err
