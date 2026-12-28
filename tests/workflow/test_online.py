"""放到网上的那一份（Aaron：「我想要正式版」）。规则和页面跟本机是同一套，只多几条线上才有的规矩：

- 后台什么都不记：线上的机器随时会换一台。一份核验装进一张签了名的票，交给网页拿着，下次带上来接着办
- 票上写了什么网页看得见，改一个字就作废；结论不在票上，每次都由代码重新核
- 行程有字数上限，一个人一分钟、一天能请模型几次有数
- 样例不用请模型：点的人最多，不该花钱；模型的钱用完了，样例照样能看

接口：
- travelkb.web.app.create_app(..., online=Online(secret=..., ready={原文: 抄好的表格}, gate=Gate()))
- travelkb.web.gate.Gate(per_minute, per_day, clock)：一个人多久能请模型几次
- travelkb.web.ticket.seal(内容, 密钥) -> 票；unseal(票, 密钥) -> 内容，对不上抛 BadTicket
- 线上的回答里多一个 ticket，网页选同名、让模型改的时候放进请求里带回来
"""

import base64
import json
import re
import shutil
import subprocess
import zlib
from pathlib import Path

import pytest
from starlette.testclient import TestClient

from travelkb.core.loader import load_pois
from travelkb.server import build_server
from travelkb.web.app import CSP, create_app
from travelkb.web.gate import Gate
from travelkb.web.online import Online
from travelkb.web.ticket import BadTicket, seal, unseal
from travelkb.workflow.claude_cli import LlmError
from travelkb.workflow.itinerary import ItineraryDraft

from .conftest import NOW, TODAY
from .test_web import TEXT, FakeLlm, new_audit, states

ROOT = Path(__file__).resolve().parents[2]
SECRET = b"only the server knows this"
SAMPLE = "10/5\n09:00 示例教堂"
READY = {
    "days": [
        {
            "day": 1,
            "date": "10-05",
            "weekday": None,
            "stops": [{"name": "示例教堂", "city": None, "arrive": "09:00", "leave": None}],
        }
    ],
    "skipped": [],
}


@pytest.fixture
def llm():
    return FakeLlm()


@pytest.fixture
def machine(pois, llm):
    """开一台新机器。几台共用一个密钥，别的什么都不共用。"""
    opened = []

    def start(secret=SECRET, gate=None):
        online = Online(
            secret=secret,
            ready={SAMPLE: ItineraryDraft.model_validate(READY)},
            gate=gate or Gate(),
        )
        server = build_server(pois, clock=lambda: NOW)
        app = create_app(server, llm, today=lambda: TODAY, sample=SAMPLE, online=online)
        client = TestClient(app, base_url="https://travel.example.com")
        opened.append(client)
        return client.__enter__()

    yield start
    for client in opened:
        client.__exit__(None, None, None)


def choose(http, audit, key, poi_id):
    body = {"key": key, "poi_id": poi_id, "ticket": audit["ticket"]}
    return http.post(f"/api/audits/{audit['id']}/choices", json=body)


def improve(http, audit):
    return http.post(f"/api/audits/{audit['id']}/improve", json={"ticket": audit["ticket"]})


# ---- 换一台机器接着办 ----


def test_another_machine_carries_on(machine, llm):
    first = new_audit(machine())
    second = choose(machine(), first, "1-2", "demo-fort-terrace").json()
    third = choose(machine(), second, "2-2", "demo-fort-free").json()
    fixed = improve(machine(), third).json()

    assert states(second["report"])["1-2"] == "OK"
    assert states(third["report"])["1-2"] == "OK"  # 先选的还记得
    assert fixed["improved"]["report"]["counts"]["BLOCKER"] == 0
    assert states(fixed["report"])["1-1"] == "BLOCKER"  # 原来那份还在，可以对照
    assert llm.asked == ["抄", "改"]  # 表格只抄一次


def test_the_chosen_day_travels_with_the_ticket(machine):
    audit = new_audit(machine(), start_date="2026-10-19")
    after = choose(machine(), audit, "1-2", "demo-fort-free").json()
    assert [day["date"] for day in after["report"]["days"]] == ["2026-10-19", "2026-10-20"]


def test_two_visitors_do_not_see_each_other(machine):
    # 两个人贴了一样的行程，一个选了，另一个的不能跟着变
    http = machine()
    mine, yours = new_audit(http), new_audit(http)
    choose(http, mine, "1-2", "demo-fort-terrace")
    after = choose(http, yours, "2-2", "demo-fort-free").json()
    assert states(after["report"])["1-2"] == "AMBIGUOUS"


def test_the_steps_still_begin_with_the_model(machine):
    fixed = improve(machine(), new_audit(machine())).json()
    assert [step["by"] for step in fixed["steps"]].count("model") == 2
    assert "抄" in fixed["steps"][0]["what"]


def test_copying_and_planning_may_be_two_models(pois, llm):
    # 抄表格要快、要稳，改行程要会想，线上各用各的
    planner = FakeLlm()
    online = Online(secret=SECRET, ready={}, gate=Gate())
    server = build_server(pois, clock=lambda: NOW)
    app = create_app(server, llm, today=lambda: TODAY, online=online, planner=planner)
    with TestClient(app) as http:
        fixed = improve(http, new_audit(http)).json()

    assert fixed["improved"]["report"]["counts"]["BLOCKER"] == 0
    assert (llm.asked, planner.asked) == (["抄"], ["改"])


# ---- 票改不了 ----


def test_a_changed_ticket_is_refused(machine):
    http = machine()
    audit = new_audit(http)
    body, sign = audit["ticket"].split(".")
    payload = json.loads(zlib.decompress(base64.urlsafe_b64decode(body)))
    payload["draft"]["days"][0]["stops"][0]["name"] = "示例堡"
    forged = base64.urlsafe_b64encode(zlib.compress(json.dumps(payload).encode())).decode()

    for ticket in (f"{forged}.{sign}", body, "", "不是票", audit["ticket"][:-2] + "AA"):
        answer = improve(http, audit | {"ticket": ticket})
        assert answer.status_code == 400
        assert "重新核" in answer.json()["error"]


def test_a_ticket_from_another_site_is_refused(machine):
    audit = new_audit(machine(secret=b"somebody else"))
    assert improve(machine(), audit).status_code == 400


def test_no_verdict_is_written_on_the_ticket(machine):
    # 票上只有原文、表格、选过什么。结论每次都由代码重新核，不从网页那儿拿
    payload = unseal(new_audit(machine())["ticket"], SECRET)
    assert set(payload) == {"text", "start_date", "draft", "choices", "ms"}


def test_seal_and_unseal():
    ticket = seal({"原文": "10:00 示例教堂"}, SECRET)
    assert unseal(ticket, SECRET) == {"原文": "10:00 示例教堂"}
    assert re.fullmatch(r"[\w=-]+\.[\w=-]+", ticket)
    with pytest.raises(BadTicket):
        unseal(ticket, b"another key")


# ---- 花钱有数 ----


def test_a_very_long_text_never_reaches_the_model(machine, llm):
    answer = machine().post("/api/audits", json={"text": "很" * 4001, "start_date": None})
    assert answer.status_code == 413
    assert "4000" in answer.json()["error"]
    assert llm.asked == []


def test_the_model_can_be_asked_only_so_often(machine, llm):
    now = [0.0]
    http = machine(gate=Gate(per_minute=2, per_day=3, clock=lambda: now[0]))

    def ask(who):
        headers = {"x-forwarded-for": who}
        body = {"text": TEXT, "start_date": None}
        return http.post("/api/audits", json=body, headers=headers).status_code

    assert [ask("1.1.1.1"), ask("1.1.1.1"), ask("1.1.1.1")] == [200, 200, 429]
    assert ask("2.2.2.2") == 200  # 别人不受影响
    now[0] = 61
    assert [ask("1.1.1.1"), ask("1.1.1.1")] == [200, 429]  # 一天三次，用完了
    now[0] = 61 + 24 * 3600
    assert ask("1.1.1.1") == 200


def test_fixing_counts_too_but_choosing_is_free(machine):
    # 选同名不请模型，随便选；让模型改要算一次
    http = machine(gate=Gate(per_minute=2, per_day=9, clock=lambda: 0.0))
    audit = new_audit(http)
    for _ in range(5):
        assert choose(http, audit, "1-2", "demo-fort-free").status_code == 200
    assert [improve(http, audit).status_code for _ in range(2)] == [200, 429]


# ---- 样例 ----


def test_the_sample_is_ready_and_costs_nothing(machine, llm):
    http = machine(gate=Gate(per_minute=0, per_day=0))
    audit = new_audit(http, text=f"  {SAMPLE}\n")
    assert states(audit["report"]) == {"1-1": "OK"}
    assert llm.asked == []
    assert "事先抄好" in audit["steps"][0]["what"]


def test_the_sample_still_works_when_the_model_is_out_of_money(machine, llm):
    llm.error = LlmError("余额用完了")
    http = machine()
    broke = http.post("/api/audits", json={"text": TEXT, "start_date": None})
    assert broke.status_code == 502
    assert "样例" in broke.json()["error"]  # 告诉人还有什么可看
    assert "余额" not in broke.json()["error"]  # 里头的事不往外说
    assert states(new_audit(http, text=SAMPLE)["report"]) == {"1-1": "OK"}


def test_the_sample_names_its_year():
    # 没写年份的日期指最近的那一天。过了元旦，样例就会跑到下一年去，全都无法核验
    text = (ROOT / "docs" / "sample-trip.txt").read_text(encoding="utf-8")
    assert (
        len(re.findall(r"月 \d+ 日", text)) == len(re.findall(r"2027 年 \d+ 月 \d+ 日", text)) == 2
    )


def test_the_real_sample_was_copied_word_for_word():
    text = (ROOT / "docs" / "sample-trip.txt").read_text(encoding="utf-8")
    ready = json.loads((ROOT / "docs" / "sample-trip.json").read_text(encoding="utf-8"))
    draft = ItineraryDraft.model_validate(ready)
    names = [stop.name for day in draft.days for stop in day.stops]
    assert len(names) == 5
    for said in (*names, *draft.skipped):
        assert said in text


# ---- 上线用的文件 ----


@pytest.fixture(scope="module")
def site(tmp_path_factory):
    """照 vercel.json 写的命令摆一遍，看摆出来的是什么。"""
    root = tmp_path_factory.mktemp("site")
    shutil.copytree(ROOT / "src" / "travelkb" / "web", root / "src" / "travelkb" / "web")
    config = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))
    subprocess.run(["sh", "-c", config["buildCommand"]], cwd=root, check=True)
    return root / config["outputDirectory"], config


def test_only_the_page_and_its_files_go_online(site):
    out, _ = site
    assert {path.name for path in out.iterdir()} == {"index.html", "static"}
    page = (out / "index.html").read_text(encoding="utf-8")
    assert "<body data-online" in page
    film = re.search(r'<body [^>]*data-cover="([^"]+)"', page)[1]  # 封面的片子线上也有
    assert (out / film.lstrip("/")).is_file()
    ours = ROOT / "src" / "travelkb" / "web" / "static"
    sent = {path.relative_to(out / "static") for path in (out / "static").rglob("*")}
    assert sent == {path.relative_to(ours) for path in ours.rglob("*")}


def test_the_page_online_keeps_the_same_policy(site):
    _, config = site
    rules = {rule["source"]: rule["headers"] for rule in config["headers"]}
    policy = {header["key"]: header["value"] for header in rules["/"]}
    assert policy["Content-Security-Policy"] == CSP


def test_the_entry_works_without_any_key_and_logs_no_place_names(monkeypatch):
    # 密钥还没填的时候，网站照常能开，样例照常能看。页面上写了「不保存」，日志里也不能留下行程里的字
    monkeypatch.delenv("DEEPSEEK_API_KEY", raising=False)
    code = """
from starlette.testclient import TestClient
from api.index import SAMPLE, app
with TestClient(app) as http:
    print(http.post("/api/audits", json={"text": SAMPLE}).status_code)
    print(http.post("/api/audits", json={"text": "10/5 渔人堡"}).status_code)
"""
    done = subprocess.run(
        ["python", "-c", code], cwd=ROOT, capture_output=True, text=True, timeout=60
    )
    assert done.stdout.split() == ["200", "502"], done.stderr
    assert "城门塔" not in done.stderr and "渔人堡" not in done.stderr


def test_the_page_says_where_the_text_goes():
    # 本机版的行程不出这台电脑；线上版会发给模型厂商，页面上要写明白。
    # 收录几个、最远核对到哪天，要和数据对得上
    page = (ROOT / "src" / "travelkb" / "web" / "index.html").read_text(encoding="utf-8")
    note = re.search(r'<p id="online">(.*?)</p>', page, re.S)[1]
    pois = load_pois(ROOT / "data" / "pois")
    last = max(rule.valid[1] for poi in pois for rule in poi.rules)

    assert "DeepSeek" in note and "不保存" in note
    assert f"布达佩斯 {len(pois)} 个景点" in note
    assert f"最远核对到 {last.year} 年 {last.month} 月 {last.day} 日" in note


def test_nothing_a_visitor_wrote_goes_into_the_log(machine, llm, caplog):
    # 页面上写了「不保存」，日志里也不能有
    with caplog.at_level("WARNING"):
        http = machine()
        improve(http, new_audit(http))
        llm.error = LlmError("DeepSeek 返回 402")
        http.post("/api/audits", json={"text": TEXT, "start_date": None})
    assert "402" in caplog.text  # 出了什么事要查得到
    assert "示例" not in caplog.text
