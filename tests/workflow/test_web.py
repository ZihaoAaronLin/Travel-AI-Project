"""本机网页的后台（5c）。页面长什么样看截图审，这里测它背后的规矩。

核验结论都留在后台，网页只能交行程、交选择，改不了结论。只在本机开，别的网站也用不了它。

接口：travelkb.web.app
- create_app(server, llm, today) -> Starlette 应用。server 是 MCP server；llm 和终端里用的是同一种
- HOST = "127.0.0.1"
- GET /                               页面
- POST /api/audits {text, start_date}  新开一份核验；start_date 可以是 null
- POST /api/audits/{id}/choices {key, poi_id}  同名的选一处，重新核
- POST /api/audits/{id}/improve        让模型改
后三个成功时都返回 {id, report, markdown, improved, steps}，出错时返回 {error}，一句人话。
steps 每条是 {by, what, ms}：by 是 model 或 code，给人看「哪步是模型做的，哪步是代码做的」
"""

import re

import pytest
from starlette.testclient import TestClient

from travelkb.server import build_server
from travelkb.web.app import HOST, create_app
from travelkb.workflow.claude_cli import LlmError

from .conftest import NOW, TODAY, stop
from .test_improve import edit

TEXT = "10/5 周一\n10:30-11:30 示例博物馆\n15:00 示例堡\n10/6\n09:00 示例教堂\n16:00 示例堡"


class FakeLlm:
    """抄表格和写改动单都由它回答，看要的是哪种表来区分。"""

    def __init__(self):
        self.asked = []
        self.error = None
        self.dated = True  # 行程里有没有写日期

    def __call__(self, instructions, text, schema):
        self.asked.append("改" if "edits" in schema["properties"] else "抄")
        if self.error:
            raise self.error
        if self.asked[-1] == "改":
            return {"edits": [edit("1-1", day=2, arrive="10:30", reason="周二开门")]}
        days = [
            ("10-05", [stop("示例博物馆", "10:30", "11:30"), stop("示例堡", "15:00")]),
            ("10-06", [stop("示例教堂", "09:00"), stop("示例堡", "16:00")]),
        ]
        return {
            "days": [
                {"day": n, "date": date if self.dated else None, "weekday": None, "stops": stops}
                for n, (date, stops) in enumerate(days, start=1)
            ],
            "skipped": [],
        }


@pytest.fixture
def llm():
    return FakeLlm()


@pytest.fixture
def http(pois, llm):
    server = build_server(pois, clock=lambda: NOW)
    app = create_app(server, llm, today=lambda: TODAY)
    with TestClient(app, base_url=f"http://{HOST}") as client:
        yield client


def new_audit(http, text=TEXT, start_date=None) -> dict:
    return http.post("/api/audits", json={"text": text, "start_date": start_date}).json()


def states(report: dict) -> dict[str, str]:
    return {s["key"]: s["state"] for day in report["days"] for s in day["stops"]}


# ---- 三个动作 ----


def test_pasting_an_itinerary_gives_a_report(http):
    audit = new_audit(http)

    assert states(audit["report"]) == {
        "1-1": "BLOCKER",
        "1-2": "AMBIGUOUS",
        "2-1": "OK",
        "2-2": "AMBIGUOUS",
    }
    assert audit["markdown"].startswith("# 行程核验报告")
    assert audit["improved"] is None


def test_choosing_a_place_does_not_ask_the_model_again(http, llm):
    audit = new_audit(http)
    url = f"/api/audits/{audit['id']}/choices"
    first = http.post(url, json={"key": "1-2", "poi_id": "demo-fort-terrace"}).json()
    second = http.post(url, json={"key": "2-2", "poi_id": "demo-fort-free"}).json()

    assert states(first["report"])["1-2"] == "OK"
    assert states(second["report"])["1-2"] == "OK"  # 先选的还记得
    assert states(second["report"])["2-2"] == "UNKNOWN"
    assert llm.asked == ["抄"]


def test_model_can_be_asked_to_fix_it(http, llm):
    audit = new_audit(http)
    fixed = http.post(f"/api/audits/{audit['id']}/improve").json()

    assert fixed["improved"]["report"]["counts"]["BLOCKER"] == 0
    assert fixed["improved"]["changes"][0]["reason"] == "周二开门"
    assert fixed["improved"]["markdown"].startswith("# 改过的行程")
    assert states(fixed["report"])["1-1"] == "BLOCKER"  # 原来那份还在，可以对照


def test_choosing_again_drops_the_outdated_fix(http):
    # 改过的行程是照旧选择改的。选择变了，那份就不能再摆着
    audit = new_audit(http)
    http.post(f"/api/audits/{audit['id']}/improve")
    after = http.post(
        f"/api/audits/{audit['id']}/choices", json={"key": "1-2", "poi_id": "demo-fort-free"}
    ).json()

    assert after["improved"] is None


def test_start_date_is_used(http, llm):
    llm.dated = False  # 行程只写了「第 1 天」「第 2 天」

    assert [d["date"] for d in new_audit(http)["report"]["days"]] == [None, None]
    dated = new_audit(http, start_date="2026-10-05")
    assert [d["date"] for d in dated["report"]["days"]] == ["2026-10-05", "2026-10-06"]


def test_the_day_you_pick_wins_over_the_text(http):
    # 行程写的是 10 月 5 日、6 日。选了 19 日，就按 19、20 日核，改行程的时候也还是这两天
    audit = new_audit(http, start_date="2026-10-19")
    days = audit["report"]["days"]

    assert [d["date"] for d in days] == ["2026-10-19", "2026-10-20"]
    assert "10 月 5 日" in days[0]["note"]
    fixed = http.post(f"/api/audits/{audit['id']}/improve").json()["improved"]["report"]["days"]
    assert [d["date"] for d in fixed] == ["2026-10-19", "2026-10-20"]


# ---- 看得出谁做了什么 ----


def test_steps_say_who_did_what(http):
    audit = new_audit(http)
    fixed = http.post(f"/api/audits/{audit['id']}/improve").json()
    steps = fixed["steps"]

    assert [s["by"] for s in audit["steps"]].count("model") == 1
    assert [s["by"] for s in steps].count("model") == 2
    assert steps[0]["by"] == "model" and "抄" in steps[0]["what"]
    assert any("示例博物馆" in s["what"] for s in steps if s["by"] == "code")
    assert all(isinstance(s["ms"], int) for s in steps)


# ---- 网页改不了结论 ----


def test_page_cannot_hand_in_its_own_verdicts(http):
    audit = new_audit(http)
    forged = audit["report"]
    forged["counts"]["BLOCKER"] = 0
    fixed = http.post(f"/api/audits/{audit['id']}/improve", json={"report": forged}).json()

    assert fixed["improved"]["blockers_before"] == 1  # 后台只认自己存的那份


def test_choice_outside_the_options_is_refused(http):
    audit = new_audit(http)
    answer = http.post(
        f"/api/audits/{audit['id']}/choices", json={"key": "1-2", "poi_id": "demo-church"}
    )

    assert answer.status_code == 400
    assert "demo-church" in answer.json()["error"]


# ---- 出错说人话 ----


def test_blank_itinerary(http):
    answer = http.post("/api/audits", json={"text": " ", "start_date": None})

    assert answer.status_code == 422
    assert "先贴一份行程" in answer.json()["error"]


@pytest.mark.parametrize("step", ["抄", "改"])
def test_model_trouble_is_passed_on(http, llm, step):
    audit = None
    if step == "改":
        audit = new_audit(http)
    llm.error = LlmError("claude 报错：额度用完了")
    url = f"/api/audits/{audit['id']}/improve" if audit else "/api/audits"
    answer = http.post(url, json={"text": TEXT, "start_date": None})

    assert answer.status_code == 502
    assert answer.json()["error"] == "claude 报错：额度用完了"


def test_forgotten_audit(http):
    # 后台重启过，存的就没了
    answer = http.post("/api/audits/gone/improve")

    assert answer.status_code == 404
    assert "重新" in answer.json()["error"]


@pytest.mark.parametrize("body", [{}, {"text": 5}, {"text": TEXT, "start_date": "明天"}, []])
def test_malformed_request(http, llm, body):
    answer = http.post("/api/audits", json=body)

    assert answer.status_code == 400
    assert answer.json()["error"]
    assert llm.asked == []


# ---- 只有你自己能用 ----


def test_only_listens_on_this_computer():
    assert HOST == "127.0.0.1"


def test_other_websites_cannot_use_it(http, llm):
    # 你开着它的时候，别的网站可能偷偷往本机发请求，花你的额度、读你的行程。
    # 假域名指到本机的，看 Host 挡住；跨站的普通表单只能发纯文本，看类型挡住
    spoofed = http.post("/api/audits", json={"text": TEXT}, headers={"host": "evil.example"})
    form = http.post("/api/audits", content=TEXT, headers={"content-type": "text/plain"})

    assert (spoofed.status_code, form.status_code) == (400, 415)
    assert llm.asked == []


def test_page_loads_nothing_from_outside(http):
    page = http.get("/")

    assert page.status_code == 200
    assert "<title>行程核验</title>" in page.text
    assert not re.search(r"""(src|href)=["']https?:""", page.text)
    assert "default-src 'none'" in page.headers["content-security-policy"]


def test_page_never_treats_text_as_markup(http):
    # 行程是贴来的，里面可能有 <script>。页面一律按文字显示
    page = http.get("/").text

    for danger in ("innerHTML", "outerHTML", "insertAdjacentHTML", "document.write"):
        assert danger not in page
