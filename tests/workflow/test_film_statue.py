"""黑场特写里的雕像：两个文件是不是我们核过来历的那两个，格式和说明写的一不一样。

文件在 static/vendor/penelope/，来历和格式写在那里的 README。画出来好不好看这里测不了，靠截图审。
"""

import hashlib
import struct
from pathlib import Path

STATUE = Path(__file__).resolve().parents[2] / "src/travelkb/web/static/vendor" / "penelope"
NOTE = (STATUE / "README.md").read_text(encoding="utf-8")


def test_the_scan_is_free_to_use_and_says_where_it_came_from():
    assert "threedscans.com" in NOTE
    assert "github.com/keijiro/ThreeDScans" in NOTE
    assert "without restriction" in NOTE  # 那边说明的原文


def test_the_files_are_the_ones_we_checked():
    for name in ("penelope.bin", "penelope.jpg"):
        assert hashlib.sha256((STATUE / name).read_bytes()).hexdigest() in NOTE


def test_the_mesh_is_packed_the_way_the_note_says():
    data = (STATUE / "penelope.bin").read_bytes()
    points, faces = struct.unpack_from("<2I", data)
    width, height, depth = struct.unpack_from("<3f", data, 20)
    assert len(data) == 32 + points * 10 + faces * 6

    corners = struct.unpack_from(f"<{faces * 3}H", data, 32 + points * 10)
    assert max(corners) < points
    assert 1 < height < 1.5  # 只有上半身，整尊两米七
    assert width < 1.5 and depth < 1.5
