"""scripts/web.py：网页已经开着的时候再开一次，说一句人话，不吐一屏代码。"""

import socket
import subprocess
import sys
from pathlib import Path

from travelkb.web.app import HOST

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "web.py"


def test_port_in_use_is_one_plain_sentence():
    with socket.socket() as busy:
        busy.bind((HOST, 0))
        busy.listen()
        port = busy.getsockname()[1]
        done = subprocess.run(
            [sys.executable, str(SCRIPT), "--port", str(port)],
            capture_output=True,
            text=True,
            timeout=30,
        )

    assert done.returncode == 1
    assert f"端口 {port} 有人在用" in done.stderr
    assert "Traceback" not in done.stderr
