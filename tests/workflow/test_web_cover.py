"""封面上那段自己拍的片子，后台这一半：放在 photos/cover.*，只在本机。

有就放，没有封面照旧。接口：create_app(..., photos=文件夹)；GET /cover 给片子；
页面的 <body> 上有没有 data-cover，说明有没有片子。

Aaron：「延时摄影可以公开」（2026-12-28）。仓库里也带着一段压小了的，photos/ 里没有自己的就放它：
create_app(..., film=FILM)，这时 data-cover 上写着它的网址。
"""

import subprocess
from pathlib import Path

import pytest
from starlette.testclient import TestClient

from travelkb.server import build_server
from travelkb.web.app import FILM, HOST, STATIC, create_app

from .conftest import NOW, TODAY

ROOT = Path(__file__).resolve().parents[2]
FILM_BYTES = bytes(range(256)) * 8  # 假的片子，能认出是第几个字节


@pytest.fixture
def photos(tmp_path):
    return tmp_path


@pytest.fixture
def http(pois, photos):
    server = build_server(pois, clock=lambda: NOW)
    app = create_app(server, llm=lambda *_: {}, today=lambda: TODAY, photos=photos)
    with TestClient(app, base_url=f"http://{HOST}") as client:
        yield client


def test_without_a_film_the_cover_is_as_before(http):
    assert "data-cover" not in http.get("/").text
    assert http.get("/cover").status_code == 404


def test_a_film_dropped_into_photos_goes_on_the_cover(http, photos):
    # 网页开着的时候放进去也行，刷新就有
    (photos / "cover.mp4").write_bytes(FILM_BYTES)

    assert "<body data-cover " in http.get("/").text
    reply = http.get("/cover")
    assert reply.content == FILM_BYTES
    assert reply.headers["content-type"] == "video/mp4"


def test_the_film_can_be_read_in_pieces(http, photos):
    # 片子有几百兆，浏览器一段一段地要；苹果的浏览器，要不到一段就不肯放
    (photos / "cover.mp4").write_bytes(FILM_BYTES)
    reply = http.get("/cover", headers={"Range": "bytes=300-399"})

    assert reply.status_code == 206
    assert reply.content == FILM_BYTES[300:400]


def test_nothing_else_in_photos_can_be_seen(http, photos):
    # 照片文件夹里别的东西不许露出去，名字不对的、不是视频的都不算
    (photos / "family.jpg").write_bytes(b"private")
    (photos / "cover.txt").write_bytes(b"private")
    (photos / "holiday.mp4").write_bytes(FILM_BYTES)

    assert "data-cover" not in http.get("/").text
    assert http.get("/cover").status_code == 404
    for path in ("/photos/family.jpg", "/family.jpg", "/static/../photos/family.jpg"):
        assert http.get(path).status_code == 404


def test_the_page_may_play_only_our_own_film(http):
    assert "media-src 'self';" in http.get("/").headers["content-security-policy"]


def test_the_film_stays_out_of_the_public_repository():
    for name in ("photos/cover.mp4", "photos/cover.mov", "photos/cover.webm"):
        assert subprocess.run(["git", "check-ignore", "-q", name], cwd=ROOT).returncode == 0


# ---- 仓库里带的那一段 ----

SHIPPED = STATIC / "cover.mp4"


def test_the_film_we_ship_fills_in_when_there_is_none_of_your_own(pois, photos):
    server = build_server(pois, clock=lambda: NOW)
    app = create_app(server, lambda *_: {}, today=lambda: TODAY, photos=photos, film=FILM)
    with TestClient(app, base_url=f"http://{HOST}") as http:
        assert f'<body data-cover="{FILM}" ' in http.get("/").text
        reply = http.get(FILM, headers={"Range": "bytes=0-99"})
        assert (reply.status_code, len(reply.content)) == (206, 100)
        assert reply.headers["content-type"] == "video/mp4"

        (photos / "cover.mp4").write_bytes(FILM_BYTES)  # 放了自己的，就放自己的
        assert "<body data-cover " in http.get("/").text
        assert http.get("/cover").content == FILM_BYTES


def test_the_film_we_ship_is_light_and_starts_at_once():
    film = SHIPPED.read_bytes()
    assert len(film) < 20_000_000  # 每个访客都要下载一遍
    assert film.index(b"moov") < film.index(b"mdat")  # 目录在最前面，不用等全下完才能放


def test_the_film_we_ship_does_not_tell_where_and_with_what_it_was_shot():
    film = SHIPPED.read_bytes()
    head = film[: film.index(b"mdat")]
    for trace in (b"\xa9xyz", b"com.apple", b"location", b"iPhone", b"creationdate"):
        assert trace not in head


def test_only_this_one_film_is_let_into_the_repository():
    def ignored(name):
        done = subprocess.run(["git", "check-ignore", "-q", "--no-index", name], cwd=ROOT)
        return done.returncode == 0

    assert not ignored(str(SHIPPED.relative_to(ROOT)))
    assert ignored("src/travelkb/web/static/other.mp4") and ignored("holiday.mp4")
