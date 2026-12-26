"""调用本机的 `claude -p`，要一份符合 JSON Schema 的结果。走 Claude 订阅，不用 API key。

用法按 code.claude.com/docs/en/headless 核对（2026-12-24）。
"""

import json
import subprocess
import tempfile

TIMEOUT_S = 180
# 没登录、登录过期、登录被收回，原话里都有这一句（code.claude.com/docs/en/errors，2026-12-26 核对）
SIGN_IN = "Please run /login"


class LlmError(Exception):
    """没拿到能用的结果。说明里写清楚原因。"""


class NoAnswer(LlmError):
    """claude 跑通了，是模型自己没答成：拒答，或者格式怎么都不对。评测里这算它没给结论。"""


def ask_claude(
    instructions: str, text: str, schema: dict, model: str | None = None, run=subprocess.run
) -> dict:
    """指令放系统提示，text 走标准输入、单独成为用户消息：贴来的资料不和指令混在一起。"""
    cmd = [
        "claude",
        "-p",
        "--system-prompt",
        instructions,
        "--output-format",
        "json",
        "--json-schema",
        json.dumps(schema, ensure_ascii=False),
        # 不给任何工具：贴来的攻略不可信，模型被带偏了也做不了什么
        "--tools",
        "",
        "--strict-mcp-config",
        "--disallowedTools",
        "mcp__*",
        "--disable-slash-commands",
        "--no-session-persistence",
    ]
    if model:
        cmd += ["--model", model]
    # 在空目录里跑，免得读到项目的 CLAUDE.md，把开发规矩当成任务要求
    with tempfile.TemporaryDirectory(prefix="travelkb-audit-") as empty:
        try:
            done = run(
                cmd, input=text, cwd=empty, capture_output=True, text=True, timeout=TIMEOUT_S
            )
        except FileNotFoundError as err:
            raise LlmError("找不到 claude 命令：先装 Claude Code 并登录") from err
        except subprocess.TimeoutExpired as err:
            raise LlmError(f"等了 {TIMEOUT_S} 秒还没结果，超时了") from err
    return _structured_output(done)


def _structured_output(done: subprocess.CompletedProcess) -> dict:
    try:
        payload = json.loads(done.stdout)
    except ValueError as err:
        raise LlmError(f"claude 的输出不是 JSON：{done.stderr or done.stdout}") from err
    if payload.get("subtype") == "error_max_structured_output_retries":
        raise NoAnswer("模型试了几次，格式都不对")
    # subtype 写着 success 也可能是失败，要看 is_error
    if payload.get("is_error"):
        raise LlmError(_explain(str(payload.get("result") or payload.get("subtype"))))
    if "structured_output" not in payload:
        raise NoAnswer(f"模型没有给出结果：{payload.get('result', '')}")
    return payload["structured_output"]


def _explain(said: str) -> str:
    """原话只说 /login，没说在哪儿敲。要登录的是终端里的 claude 命令，和 Claude 应用是两回事。"""
    if SIGN_IN not in said:
        return f"claude 报错：{said}"
    return (
        "终端里的 claude 命令没登录，或者登录过期了。在 Claude 应用里登录过也不算。"
        f"打开终端运行 claude auth login，登录完再试一次。原话：{said}"
    )
