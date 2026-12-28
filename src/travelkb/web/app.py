"""网页的后台：哪个地址归谁管、出错了怎么说。事情怎么办见 desk.py。

平时只在本机跑：只监听本机，核验留在内存里。给了 online 就是放到网上的那一份，见 online.py；
那时候网页和图片由 Vercel 直接发，这里只管 /api/。
"""

import datetime as dt
import logging
from collections.abc import Callable
from contextlib import asynccontextmanager
from pathlib import Path

from mcp import Client
from mcp.server import MCPServer
from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.requests import Request
from starlette.responses import FileResponse, HTMLResponse, JSONResponse, Response
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles

from travelkb.web.desk import Desk, Refused
from travelkb.web.online import Online, OnlineDesk
from travelkb.workflow.claude_cli import LlmError
from travelkb.workflow.extract import ExtractError, Llm

logger = logging.getLogger(__name__)

HOST = "127.0.0.1"  # 只有这台电脑能打开
PAGE = Path(__file__).with_name("index.html")
STATIC = Path(__file__).with_name("static")
FILM = "/static/cover.mp4"  # 仓库里带的那段封面片子，Aaron 自己拍的延时摄影
FILMS = {".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm"}
# 页面不许从外面加载任何东西，也不许往别处发。放到网上时 vercel.json 里写的是同一句，有测试对着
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


def create_app(
    server: MCPServer,
    llm: Llm,
    today: Callable[[], dt.date],
    sample: str = "",
    photos: Path | None = None,
    online: Online | None = None,
    planner: Llm | None = None,
    film: str = "",
) -> Starlette:
    """photos：放自己拍的东西的文件夹，不进仓库。里面有 cover.mp4 之类的片子，就放在封面上。

    planner：出主意改行程用的模型。不给就和抄表格的是同一个。
    film：photos 里没有的时候，封面放哪一段，写网址；空着就不放。
    """
    desk = OnlineDesk(llm, today, online, planner) if online else Desk(llm, today, planner)

    @asynccontextmanager
    async def lifespan(app: Starlette):
        # 整个网页共用一个 MCP 客户端，开着网页就一直连着
        async with Client(server) as client:
            desk.client = client
            yield

    async def page(request: Request) -> HTMLResponse:
        html = PAGE.read_text(encoding="utf-8")
        if cover_film(photos):
            html = html.replace("<body ", "<body data-cover ", 1)  # 告诉页面有片子可放
        elif film:
            html = html.replace("<body ", f'<body data-cover="{film}" ', 1)
        return HTMLResponse(html, headers={"Content-Security-Policy": CSP})

    async def cover(request: Request) -> Response:
        film = cover_film(photos)
        if film is None:
            return Response(status_code=404)
        # 几百兆的文件，浏览器要哪一段就给哪一段，FileResponse 会管
        return FileResponse(film, media_type=FILMS[film.suffix.lower()])

    async def get_sample(request: Request) -> JSONResponse:
        return JSONResponse({"text": sample})

    def model_trouble(request: Request, err: LlmError) -> JSONResponse:
        if online is None:
            return _error(502, err)
        logger.warning("模型没答成：%s", err)  # 欠费还是断网，自己看日志；给别人看的只说一句
        return _error(502, "模型这会儿没法用，过一阵再试。样例是事先抄好的，随时能看")

    routes = [
        Route("/api/sample", get_sample),
        Route("/api/audits", desk.open, methods=["POST"]),
        Route("/api/audits/{id}/choices", desk.choose, methods=["POST"]),
        Route("/api/audits/{id}/improve", desk.improve, methods=["POST"]),
    ]
    middleware = []
    if online is None:
        static = Mount("/static", FreshFiles(directory=STATIC))
        routes += [Route("/", page), Route("/cover", cover), static]
        # 别的网站可以把自己的域名指到 127.0.0.1 来冒充，看 Host 就能认出来
        middleware += [Middleware(TrustedHostMiddleware, allowed_hosts=[HOST, "localhost"])]
    return Starlette(
        routes=routes,
        middleware=middleware,
        exception_handlers={
            Refused: lambda _, err: _error(err.status, err),
            # 第一行是给人看的，后面跟着的是格式错在哪，只有自己用得上
            ExtractError: lambda _, err: _error(422, str(err).split("\n")[0] if online else err),
            LlmError: model_trouble,
        },
        lifespan=lifespan,
    )


def cover_film(photos: Path | None) -> Path | None:
    """封面用的片子。只认叫 cover 的视频，文件夹里别的东西一律不碰。"""
    if photos is None:
        return None
    return next((f for ext in FILMS if (f := photos / f"cover{ext}").is_file()), None)


def _error(status: int, err: Exception | str) -> JSONResponse:
    return JSONResponse({"error": str(err)}, status_code=status)
