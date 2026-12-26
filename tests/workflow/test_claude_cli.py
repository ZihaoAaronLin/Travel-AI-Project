"""调用本机的 `claude -p`（走订阅，不用 API key），要一份符合 JSON Schema 的结果。

按 code.claude.com/docs/en/headless 核对过（2026-12-24）：
- 结果在 structured_output 字段；模型拒答、或反复不符合格式时，这个字段不存在
- subtype 写着 success 不代表成功，还要看 is_error
- 原文走标准输入，不放在命令行里

接口：travelkb.workflow.claude_cli
- ask_claude(instructions, text, schema, model=None, run=subprocess.run) -> dict
- LlmError：说清楚哪里不对、怎么办
"""

import json
import subprocess
from pathlib import Path

import pytest

from travelkb.workflow.claude_cli import LlmError, ask_claude

SCHEMA = {"type": "object", "properties": {"x": {"type": "integer"}}, "required": ["x"]}
OK = {"type": "result", "subtype": "success", "is_error": False, "structured_output": {"x": 1}}


class FakeRun:
    """代替 subprocess.run：记下参数，返回准备好的输出。"""

    def __init__(self, payload=OK, returncode=0, stderr="", error=None):
        self.stdout = payload if isinstance(payload, str) else json.dumps(payload)
        self.returncode, self.stderr, self.error = returncode, stderr, error

    def __call__(self, cmd, **kwargs):
        self.cmd, self.kwargs = cmd, kwargs
        self.files = list(Path(kwargs["cwd"]).iterdir())
        if self.error:
            raise self.error
        return subprocess.CompletedProcess(cmd, self.returncode, self.stdout, self.stderr)

    def flag(self, name):
        return self.cmd[self.cmd.index(name) + 1]


def ask(run, **kwargs):
    return ask_claude("指令", "行程原文", SCHEMA, run=run, **kwargs)


def test_returns_the_structured_output():
    assert ask(FakeRun()) == {"x": 1}


def test_model_gets_no_tools_at_all():
    # 贴进来的攻略不可信：模型手里没有工具，被它带偏了也做不了什么
    run = FakeRun()
    ask(run)

    assert run.cmd[:2] == ["claude", "-p"]
    assert run.flag("--tools") == ""
    assert run.flag("--disallowedTools") == "mcp__*"
    assert "--strict-mcp-config" in run.cmd
    assert "--no-session-persistence" in run.cmd


def test_asks_for_json_that_fits_the_schema():
    run = FakeRun()
    ask(run)

    assert run.flag("--output-format") == "json"
    assert json.loads(run.flag("--json-schema")) == SCHEMA


def test_text_goes_through_stdin_not_the_command_line():
    run = FakeRun()
    ask(run)

    assert run.kwargs["input"] == "行程原文"
    assert not any("行程原文" in part for part in run.cmd)


def test_instructions_are_the_system_prompt():
    # 实测过：写成 claude -p "指令" 再把原文走标准输入，两段会拼成同一条消息，分不清谁是指令。
    # 放进系统提示才是真的分开，也去掉了默认的编程助手说明
    run = FakeRun()
    ask(run)

    assert run.flag("--system-prompt") == "指令"
    assert run.cmd.count("指令") == 1


def test_runs_in_an_empty_folder():
    # 不然 claude 会读到项目里的 CLAUDE.md，把开发规矩当成任务要求
    run = FakeRun()
    ask(run)

    assert run.files == []


def test_model_is_passed_on_only_when_chosen():
    default, chosen = FakeRun(), FakeRun()
    ask(default)
    ask(chosen, model="some-model")

    assert "--model" not in default.cmd
    assert chosen.flag("--model") == "some-model"


@pytest.mark.parametrize(
    ("run", "says"),
    [
        (FakeRun({**OK, "is_error": True, "result": "You've hit your limit"}), "hit your limit"),
        (FakeRun({"subtype": "success", "is_error": False, "result": "我不能"}), "没有给出"),
        (FakeRun({"subtype": "error_max_structured_output_retries", "is_error": True}), "格式"),
        (FakeRun("不是 JSON"), "不是 JSON"),
        (FakeRun("", returncode=1, stderr="unknown option"), "unknown option"),
        (FakeRun(error=FileNotFoundError("claude")), "找不到 claude"),
        (FakeRun(error=subprocess.TimeoutExpired("claude", 1)), "超时"),
    ],
    ids=["额度用完", "拒答", "反复不合格式", "输出不是JSON", "参数报错", "没装", "超时"],
)
def test_failures_are_explained(run, says):
    with pytest.raises(LlmError, match=says):
        ask(run)


@pytest.mark.parametrize(
    "said",
    [
        "Not logged in · Please run /login",
        "Login expired · Please run /login",
        "OAuth token revoked · Please run /login",
    ],
)
def test_login_trouble_says_where_to_log_in(said):
    # 原话只说 /login，没说在哪儿敲。要讲清楚：是终端里的 claude，不是 Claude 应用；敲哪一句
    with pytest.raises(LlmError) as failure:
        ask(FakeRun({**OK, "is_error": True, "result": said}))

    message = str(failure.value)
    assert "终端" in message and "claude auth login" in message
    assert said in message  # 原话留着，好查


def test_a_bad_key_is_not_called_a_login_problem():
    # 环境变量里的密钥坏了，登录多少次都没用，别把人往那儿指
    with pytest.raises(LlmError) as failure:
        ask(FakeRun({**OK, "is_error": True, "result": "Invalid API key · Fix external API key"}))

    assert "Invalid API key" in str(failure.value)
    assert "auth login" not in str(failure.value)
