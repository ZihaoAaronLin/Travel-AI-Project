"""本机网页的后台：贴行程、选同名、看报告、让模型改。

每份核验都存在这里，网页只拿到编号和结果，交不上来自己的结论。只监听本机，不对外。
"""

import datetime as dt
import uuid
from collections.abc import Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from pathlib import Path

from mcp import Client
from mcp.server import MCPServer
from pydantic import BaseModel, ValidationError
from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.requests import Request
from starlette.responses import FileResponse, HTMLResponse, JSONResponse, Response
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles

from travelkb.web.sky import day_curve
from travelkb.web.steps import explain
from travelkb.workflow.claude_cli import LlmError
from travelkb.workflow.extract import ExtractError, Llm
from travelkb.workflow.improve import Improved, improve
from travelkb.workflow.itinerary import ItineraryDraft
from travelkb.workflow.report import improved_to_markdown, to_markdown
from travelkb.workflow.run import read_itinerary
from travelkb.workflow.verify import Report, verify

HOST = "127.0.0.1"  # 只有这台电脑能打开
PAGE = Path(__file__).with_name("index.html")
STATIC = Path(__file__).with_name("static")
FILMS = {".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm"}
# 页面不许从外面加载任何东西，也不许往外发：行程只留在本机
CSP = (
    "default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; font-src 'self'; "
    "media-src 'self'; "
    "base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
)


class FreshFiles(StaticFiles):
    """浏览器每次都来问一声文件变没变。不写这句它会自己留着用，更新代码后新旧脚本就混在一起。"""

    def file_response(self, *args, **kwargs) -> Response:
        response = super().file_response(*args, **kwargs)
        response.headers["Cache-Control"] = "no-cache"
        return response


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
    text: str
    start_date: dt.date | None
    draft: ItineraryDraft
    report: Report
    log: list[dict]
    choices: dict[str, str] = field(default_factory=dict)
    improved: Improved | None = None


def create_app(
    server: MCPServer,
    llm: Llm,
    today: Callable[[], dt.date],
    sample: str = "",
    photos: Path | None = None,
) -> Starlette:
    """photos：放自己拍的东西的文件夹，不进仓库。里面有 cover.mp4 之类的片子，就放在封面上。"""
    desk = Desk(llm, today)

    @asynccontextmanager
    async def lifespan(app: Starlette):
        # 整个网页共用一个 MCP 客户端，开着网页就一直连着
        async with Client(server) as client:
            desk.client = client
            yield

    async def page(request: Request) -> HTMLResponse:
        html = PAGE.read_text(encoding="utf-8")
        if _cover(photos):
            html = html.replace("<body ", "<body data-cover ", 1)  # 告诉页面有片子可放
        return HTMLResponse(html, headers={"Content-Security-Policy": CSP})

    async def cover(request: Request) -> Response:
        film = _cover(photos)
        if film is None:
            return Response(status_code=404)
        # 几百兆的文件，浏览器要哪一段就给哪一段，FileResponse 会管
        return FileResponse(film, media_type=FILMS[film.suffix.lower()])

    async def get_sample(request: Request) -> JSONResponse:
        return JSONResponse({"text": sample})

    return Starlette(
        routes=[
            Route("/", page),
            Route("/cover", cover),
            Mount("/static", FreshFiles(directory=STATIC)),
            Route("/api/sample", get_sample),
            Route("/api/audits", desk.open, methods=["POST"]),
            Route("/api/audits/{id}/choices", desk.choose, methods=["POST"]),
            Route("/api/audits/{id}/improve", desk.improve, methods=["POST"]),
        ],
        # 别的网站可以把自己的域名指到 127.0.0.1 来冒充，看 Host 就能认出来
        middleware=[Middleware(TrustedHostMiddleware, allowed_hosts=[HOST, "localhost"])],
        exception_handlers={
            Refused: lambda _, err: _error(err.status, err),
            ExtractError: lambda _, err: _error(422, err),
            LlmError: lambda _, err: _error(502, err),
        },
        lifespan=lifespan,
    )


def _cover(photos: Path | None) -> Path | None:
    """封面用的片子。只认叫 cover 的视频，文件夹里别的东西一律不碰。"""
    if photos is None:
        return None
    return next((f for ext in FILMS if (f := photos / f"cover{ext}").is_file()), None)


class Desk:
    """存着这次打开以来的每份核验。只有一个人用，放在内存里就够，关掉就没了。"""

    def __init__(self, llm: Llm, today: Callable[[], dt.date]):
        self._llm, self._today = llm, today
        self._audits: dict[str, Audit] = {}
        self.client: Client | None = None

    async def open(self, request: Request) -> JSONResponse:
        asked = await _read(request, NewAudit)
        log: list[dict] = []
        draft = await read_itinerary(asked.text, self._llm, log.append)
        report = await verify(
            draft, asked.text, self.client, self._today(), asked.start_date, trace=log.append
        )
        key = uuid.uuid4().hex
        self._audits[key] = Audit(asked.text, asked.start_date, draft, report, log)
        return self._answer(key)

    async def choose(self, request: Request) -> JSONResponse:
        key, audit = self._find(request)
        picked = await _read(request, Choice)
        choices = audit.choices | {picked.key: picked.poi_id}
        try:
            report = await verify(
                audit.draft,
                audit.text,
                self.client,
                self._today(),
                audit.start_date,
                choices,
                audit.log.append,
            )
        except ValueError as err:  # 选了不在选项里的
            raise Refused(400, str(err)) from err
        # 改过的行程是照旧选择改的，选择变了就作废
        audit.report, audit.choices, audit.improved = report, choices, None
        return self._answer(key)

    async def improve(self, request: Request) -> JSONResponse:
        key, audit = self._find(request)
        audit.improved = await improve(audit.report, self._llm, self.client, audit.log.append)
        return self._answer(key)

    def _skies(self, report: Report) -> list[dict]:
        """每天的天色，给画面用。不知道是哪天的，按今天画。"""
        skies = []
        for day in report.days:
            city = next((stop.city for stop in day.stops if stop.city), None)
            skies.append({"altitude": day_curve(city, day.date or self._today())})
        return skies

    def _find(self, request: Request) -> tuple[str, Audit]:
        key = request.path_params["id"]
        if key not in self._audits:
            raise Refused(404, "这份核验已经不在了，可能是后台重启过，请重新核一次")
        return key, self._audits[key]

    def _answer(self, key: str) -> JSONResponse:
        audit = self._audits[key]
        improved = audit.improved and audit.improved.model_dump(mode="json") | {
            "markdown": improved_to_markdown(audit.improved)
        }
        return JSONResponse(
            {
                "id": key,
                "report": audit.report.model_dump(mode="json"),
                "markdown": to_markdown(audit.report),
                "improved": improved,
                "steps": explain(audit.log),
                "skies": self._skies(audit.report),
            }
        )


async def _read(request: Request, form: type[BaseModel]) -> BaseModel:
    # 跨站的普通表单发不了 JSON 类型，浏览器会先来问能不能发，我们不答应，它就发不出来
    if request.headers.get("content-type", "").split(";")[0] != "application/json":
        raise Refused(415, "只收 JSON")
    try:
        return form.model_validate(await request.json())
    except ValidationError as err:
        raise Refused(400, f"请求格式不对：{err}") from err
    except ValueError as err:
        raise Refused(400, "请求不是 JSON") from err


def _error(status: int, err: Exception) -> JSONResponse:
    return JSONResponse({"error": str(err)}, status_code=status)
