"""终端里的 scripts/audit.py：出错时只说一句人话，不吐一屏代码。

真的起一个进程来测：错误是从 MCP 客户端的 async with 里抛出来的，会被包成一组异常，
只测函数测不出这个问题。
"""

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def audit(*args: str, text: str = "") -> subprocess.CompletedProcess:
    # PATH 里没有 claude：不会真的调模型
    env = {"PATH": "/nonexistent", "HOME": "/nonexistent"}
    cmd = [sys.executable, str(ROOT / "scripts" / "audit.py"), *args]
    return subprocess.run(cmd, input=text, capture_output=True, text=True, env=env, timeout=60)


def test_missing_claude_is_one_plain_sentence():
    done = audit(str(ROOT / "docs" / "sample-trip.txt"))

    assert done.returncode == 1
    assert "找不到 claude 命令" in done.stderr
    assert "Traceback" not in done.stderr


def test_nothing_pasted_is_one_plain_sentence():
    done = audit(text="\n")

    assert done.returncode == 1
    assert "先贴一份行程" in done.stderr
    assert "Traceback" not in done.stderr
