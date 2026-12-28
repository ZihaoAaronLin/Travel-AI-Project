"""线上用的模型：DeepSeek。接法和 claude_cli.ask_claude 一样，两边随时能换。

线上没有 claude 命令，只能走接口。用法按 api-docs.deepseek.com 核对（2026-12-28）：
JSON 模式只保证回来的是 JSON，不保证格式对，偶尔还会回一串空格。所以把格式写进指令，
回来自己核一遍，不对就再问一次。
"""

import json
import ssl
import urllib.error
import urllib.request

import certifi
from jsonschema import Draft202012Validator

from travelkb.workflow.claude_cli import LlmError, NoAnswer

URL = "https://api.deepseek.com/chat/completions"
MODEL = "deepseek-flash"  # 官方让用这个名字，它一直指向最新的 Flash
TIMEOUT_S = 50
TRIES = 2
FORMAT = "\n只输出一个 JSON 对象，别的什么都不写。它要符合这份 JSON Schema：\n"
# 认谁签的证书。用自己带的一份，不靠机器上有没有
TRUSTED = ssl.create_default_context(cafile=certifi.where())


# 真跑过才定的（2026-12-28）：抄表格不用想，温度 0，一秒半，同一份每次抄得一样；
# 改行程要想，不想的时候会把四站全塞进一天。想的那些字也算进 max_tokens，要多给一些
QUICK = {"thinking": {"type": "disabled"}, "temperature": 0, "max_tokens": 8000}
THINK = {"thinking": {"type": "enabled"}, "max_tokens": 20000}


def ask_deepseek(
    instructions: str,
    text: str,
    schema: dict,
    key: str,
    model: str = MODEL,
    url: str = URL,
    think: bool = False,
) -> dict:
    """指令和格式放系统提示，text 单独成为用户消息：贴来的资料不和指令混在一起。"""
    if not key:
        raise LlmError("没填 DEEPSEEK_API_KEY")
    system = instructions + FORMAT + json.dumps(schema, ensure_ascii=False)
    asked = {
        "model": model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": text},
        ],
        "response_format": {"type": "json_object"},
        **(THINK if think else QUICK),
    }
    for _ in range(TRIES):
        answer = _parse(_post(asked, key, url))
        if answer is not None and Draft202012Validator(schema).is_valid(answer):
            return answer
    raise NoAnswer("模型试了几次，格式都不对")


def _post(asked: dict, key: str, url: str) -> bytes:
    headers = {"Content-Type": "application/json", "Authorization": f"Bearer {key}"}
    request = urllib.request.Request(url, json.dumps(asked).encode(), headers)
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_S, context=TRUSTED) as reply:
            return reply.read()
    except urllib.error.HTTPError as err:
        # 只说号码：401 密钥不对，402 余额用完，429 太忙。原话里可能带着密钥的一截
        raise LlmError(f"DeepSeek 返回 {err.code}") from None
    except OSError as err:  # 连不上、断了、等太久，都是它
        raise LlmError(f"连不上 DeepSeek，或者等了 {TIMEOUT_S} 秒还没答完") from err


def _parse(reply: bytes) -> dict | None:
    """取出模型写的那份 JSON。不是 JSON，或者说到一半断了，就是 None。"""
    try:
        return json.loads(json.loads(reply)["choices"][0]["message"]["content"])
    except (ValueError, LookupError, TypeError):
        return None
