"""封面上那段自己拍的片子，后台这一半：放在 photos/cover.*，只在本机。

有就放，没有封面照旧。接口：create_app(..., photos=文件夹)；GET /cover 给片子；
页面的 <body> 上有没有 data-cover，说明有没有片子。
"""

import subprocess
from pathlib import Path

import pytest
from starlette.testclient import TestClient

from travelkb.server import build_server
from travelkb.web.app import HOST, create_app

from .conftest import NOW, TODAY

ROOT = Path(__file__).resolve().parents[2]
FILM = bytes(range(256)) * 8  # 假的片子，能认出是第几个字节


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
    (photos / "cover.mp4").write_bytes(FILM)

    assert "<body data-cover " in http.get("/").text
    reply = http.get("/cover")
    assert reply.content == FILM
    assert reply.headers["content-type"] == "video/mp4"


def test_the_film_can_be_read_in_pieces(http, photos):
    # 片子有几百兆，浏览器一段一段地要；苹果的浏览器，要不到一段就不肯放
    (photos / "cover.mp4").write_bytes(FILM)
    reply = http.get("/cover", headers={"Range": "bytes=300-399"})

    assert reply.status_code == 206
    assert reply.content == FILM[300:400]


def test_nothing_else_in_photos_can_be_seen(http, photos):
    # 照片文件夹里别的东西不许露出去，名字不对的、不是视频的都不算
    (photos / "family.jpg").write_bytes(b"private")
    (photos / "cover.txt").write_bytes(b"private")
    (photos / "holiday.mp4").write_bytes(FILM)

    assert "data-cover" not in http.get("/").text
    assert http.get("/cover").status_code == 404
    for path in ("/photos/family.jpg", "/family.jpg", "/static/../photos/family.jpg"):
        assert http.get(path).status_code == 404


def test_the_page_may_play_only_our_own_film(http):
    assert "media-src 'self';" in http.get("/").headers["content-security-policy"]


def test_the_film_stays_out_of_the_public_repository():
    for name in ("photos/cover.mp4", "photos/cover.mov", "photos/cover.webm"):
        assert subprocess.run(["git", "check-ignore", "-q", name], cwd=ROOT).returncode == 0
