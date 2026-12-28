"""页面怎么和后台说话（static/talk.js）。出了什么事，页面上看到的都得是一句人话。

本机和线上用同一份脚本，只有「连不上」的说法不一样：本机是终端里的程序关了，线上是网络的事。
"""

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

STATIC = Path(__file__).resolve().parents[2] / "src" / "travelkb" / "web" / "static"
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="没装 node")

HEAD = """
import {talk} from '%s/talk.js';
const sent = [];
const reply = (status, text) => {
  globalThis.fetch = async (path, options) => {
    sent.push([path, options?.method ?? 'GET', options?.body ?? null]);
    if (status === 0) throw new TypeError('Failed to fetch');
    return new Response(text, {status});
  };
};
const said = async (...asked) => {
  try {
    return await talk(...asked);
  } catch (error) {
    return error.message;
  }
};
"""


@pytest.fixture(scope="module")
def run():
    def go(script: str):
        done = subprocess.run(
            [NODE, "--input-type=module"],
            input=HEAD % STATIC.as_uri() + script,
            capture_output=True,
            text=True,
            timeout=60,
        )
        assert done.returncode == 0, done.stderr
        return json.loads(done.stdout)

    return go


def test_a_good_answer_comes_through(run):
    got = run(
        """reply(200, '{"id": "a"}');
        const answer = await said('/api/audits', {text: '行程', ticket: undefined}, false);
        console.log(JSON.stringify([answer, sent]));"""
    )
    # 本机没有票，这一项就不发
    assert got == [{"id": "a"}, [["/api/audits", "POST", '{"text":"行程"}']]]


def test_without_anything_to_send_it_just_asks(run):
    got = run(
        """reply(200, '{"text": "样例"}');
        console.log(JSON.stringify([await said('/api/sample', null, false), sent]));"""
    )
    assert got == [{"text": "样例"}, [["/api/sample", "GET", None]]]


def test_what_the_server_says_is_shown_as_it_is(run):
    got = run(
        """reply(429, '{"error": "请得太快了"}');
        console.log(JSON.stringify(await said('/api/audits', {}, true)));"""
    )
    assert got == "请得太快了"


@pytest.mark.parametrize(
    ("status", "text"),
    [(0, ""), (504, "An error occurred with your deployment"), (500, "{}"), (200, "<html>")],
    ids=["连不上", "平台等得不耐烦了", "没说为什么", "不是 JSON"],
)
def test_everything_else_is_one_plain_sentence(run, status, text):
    here, away = run(
        f"""reply({status}, {json.dumps(text)});
        const both = [await said('/x', {{}}, false), await said('/x', {{}}, true)];
        console.log(JSON.stringify(both));"""
    )
    assert "终端" in here
    assert "网站" in away and "终端" not in away


def test_no_script_talks_to_the_server_on_its_own():
    # 都走 talk.js，才不会有哪个按钮把英文报错甩到人脸上。照片和琴声不是找后台办事，自己拿
    apart = {"talk.js", "photos.js", "steinway.js"}
    for path in [*STATIC.glob("*.js"), *(STATIC / "film").glob("*.js")]:
        if path.name not in apart:
            assert not re.search(r"(?<![.\w])fetch\(", path.read_text(encoding="utf-8")), path.name
