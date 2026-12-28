"""线上请 DeepSeek 抄表格、出主意。接法和本机的 claude 命令一样：(指令, 原文, 格式) -> 结果。

它的 JSON 模式只保证回来的是 JSON，不保证格式对，偶尔还会回一串空格
（api-docs.deepseek.com 写明的），所以要自己核一遍。
这里不连真的 DeepSeek，在本机起一个假的，看发出去的请求和收到各种回答时怎么办。
"""

import http.server
import json
import threading

import pytest

from travelkb.workflow.claude_cli import LlmError, NoAnswer
from travelkb.workflow.deepseek import ask_deepseek
from travelkb.workflow.itinerary import ItineraryDraft

KEY = "sk-only-for-tests"
SCHEMA = ItineraryDraft.model_json_schema()
GOOD = {"days": [{"day": 1, "date": None, "weekday": None, "stops": []}], "skipped": ["晚饭"]}


class Fake:
    """假的 DeepSeek：照着单子一条一条回，把收到的请求记下来。"""

    def __init__(self):
        self.replies: list[tuple[int, str]] = []
        self.asked: list[tuple[dict, dict]] = []

    def says(self, content: str, status: int = 200) -> None:
        body = {"choices": [{"message": {"content": content}, "finish_reason": "stop"}]}
        self.replies.append((status, json.dumps(body, ensure_ascii=False)))


@pytest.fixture
def fake():
    talk = Fake()

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_POST(self):
            body = self.rfile.read(int(self.headers["content-length"]))
            talk.asked.append((dict(self.headers), json.loads(body)))
            status, text = talk.replies.pop(0)
            self.send_response(status)
            self.end_headers()
            self.wfile.write(b"\n\n" + text.encode())  # 等久了它会先发几个空行，免得连接断掉

        def log_message(self, *args):
            pass

    server = http.server.HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    talk.url = f"http://127.0.0.1:{server.server_port}/chat/completions"
    yield talk
    server.shutdown()


def ask(fake, key=KEY, **more):
    return ask_deepseek("只抄，不判断。", "10/5 示例教堂", SCHEMA, key=key, url=fake.url, **more)


def test_a_good_answer_comes_back_as_it_is(fake):
    fake.says(json.dumps(GOOD, ensure_ascii=False))
    assert ask(fake) == GOOD


def test_the_text_is_not_mixed_with_the_instructions(fake):
    # 贴来的攻略不可信：指令和格式在系统提示里，原文单独是一条用户消息，也不给任何工具
    fake.says(json.dumps(GOOD))
    ask(fake)
    _, sent = fake.asked[0]
    system, user = sent["messages"]

    assert (system["role"], user["role"]) == ("system", "user")
    assert user["content"] == "10/5 示例教堂"
    assert system["content"].startswith("只抄，不判断。")
    assert json.dumps(SCHEMA, ensure_ascii=False) in system["content"]
    assert "tools" not in sent


def test_it_asks_for_json_and_sets_a_ceiling(fake):
    fake.says(json.dumps(GOOD))
    ask(fake)
    _, sent = fake.asked[0]

    assert sent["response_format"] == {"type": "json_object"}
    assert "JSON" in sent["messages"][0]["content"]  # 不提 JSON 这个词，它会一直吐空格
    assert 0 < sent["max_tokens"] <= 10_000


def test_copying_does_not_think_and_never_varies(fake):
    # 真考过：抄表格用不着思考，一秒半就好；温度是 0，同一份行程每次抄出来都一样
    fake.says(json.dumps(GOOD))
    ask(fake)
    _, sent = fake.asked[0]
    assert sent["thinking"] == {"type": "disabled"}
    assert sent["temperature"] == 0


def test_planning_gets_to_think(fake):
    # 真改过：不思考的时候会把四站全塞进一天，还有一次三轮都没改完
    fake.says(json.dumps(GOOD))
    ask(fake, think=True)
    _, sent = fake.asked[0]
    assert sent["thinking"] == {"type": "enabled"}
    assert sent["max_tokens"] > 10_000  # 想的那些字也算在里面，给少了会说到一半断掉


def test_the_key_travels_only_in_the_header(fake):
    fake.says(json.dumps(GOOD))
    ask(fake)
    headers, sent = fake.asked[0]

    assert headers["Authorization"] == f"Bearer {KEY}"
    assert KEY not in json.dumps(sent)


@pytest.mark.parametrize(
    "bad",
    [
        "   ",
        "好的，这是表格：",
        json.dumps({"days": "没有"}),
        json.dumps(GOOD | {"verdict": "都开门"}),  # 多出来的字段也不行：只能填表，不能夹带结论
        json.dumps(GOOD)[:-5],
    ],
    ids=["一串空格", "不是 JSON", "格式不对", "夹带结论", "说到一半断了"],
)
def test_a_bad_answer_is_asked_again_once(fake, bad):
    fake.says(bad)
    fake.says(json.dumps(GOOD))
    assert ask(fake) == GOOD

    fake.says(bad)
    fake.says(bad)
    with pytest.raises(NoAnswer):
        ask(fake)
    assert len(fake.asked) == 4


@pytest.mark.parametrize("status", [401, 402, 429, 500, 503])
def test_trouble_upstream_is_named_by_its_number_only(fake, status):
    # 402 是余额用完了。原话不往外带：里面可能有密钥的一截，或者访客写的东西
    fake.says("Your key sk-only-*** has insufficient balance", status)
    with pytest.raises(LlmError) as caught:
        ask(fake)
    assert str(status) in str(caught.value)
    assert "balance" not in str(caught.value) and KEY not in str(caught.value)
    assert len(fake.asked) == 1  # 没钱、没权限，再问一次也一样


def test_no_connection():
    with pytest.raises(LlmError, match="连不上"):
        ask_deepseek("抄", "行程", SCHEMA, key=KEY, url="http://127.0.0.1:9/chat/completions")


def test_too_slow(fake, monkeypatch):
    monkeypatch.setattr("travelkb.workflow.deepseek.TIMEOUT_S", 0.2)
    stuck = threading.Event()
    fake.replies = Stuck(stuck)
    with pytest.raises(LlmError, match="连不上|太久"):
        ask(fake)
    stuck.set()


class Stuck(list):
    """问了就一直不答，等到测试结束。"""

    def __init__(self, over):
        super().__init__()
        self.over = over

    def pop(self, *_):
        self.over.wait(5)
        return 200, "{}"


def test_without_a_key_nothing_is_sent(fake):
    with pytest.raises(LlmError, match="DEEPSEEK_API_KEY"):
        ask(fake, key="")
    assert fake.asked == []
