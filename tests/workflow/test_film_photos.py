"""柱廊的照片怎么载：不许和正在放的画面抢（Aaron：「在网页我测的时候卡了两下」）。

原来是打开九秒后，一张接一张整张送进显卡，正赶上封面在放片子，每送一张片子就掉几格。现在分两步：
- fetchPhotos 只把文件拿到手，不解码，不碰显卡
- loadPhotos 解码以后切成小条，一帧送一条；有人已经在等着看了，才一次送完
"""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

STATIC = Path(__file__).resolve().parents[2] / "src" / "travelkb" / "web" / "static"
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="没装 node")

# 假的网络、解码和显卡，把谁在第几帧做了什么记下来
STAGE = """
import {fetchPhotos, loadPhotos} from './photos.js';
const log = [];
let frame = 0;
globalThis.requestAnimationFrame = done => setImmediate(() => { frame += 1; done(); });
const down = new Set();
globalThis.fetch = async url => {
  const name = url.split('/').at(-1);
  log.push(['拿', name, frame]);
  if (down.delete(name)) throw new Error('断网');
  return {ok: true, blob: async () => name};
};
globalThis.createImageBitmap = async name => {
  log.push(['解码', name, frame]);
  return {name, width: 2000, height: 1000, close() { log.push(['放掉', name, frame]); }};
};
const renderer = {
  initTexture: map => log.push(['占位', map.source.dataReady ? '整张' : '空的', frame]),
  copyTextureToTexture(from, to, {min, max}, at) {
    log.push(['送', max.y - min.y, frame, min.y, at.y, max.x - min.x, to.generateMipmaps]);
  },
};
"""


@pytest.fixture(scope="module")
def play():
    def run(script: str) -> list:
        done = subprocess.run(
            [NODE, "--input-type=module"],
            input=STAGE.replace("'./", f"'{STATIC.as_uri()}/film/")
            + script
            + "\nconsole.log(JSON.stringify(log));",
            capture_output=True,
            text=True,
            timeout=60,
        )
        assert done.returncode == 0, done.stderr
        return json.loads(done.stdout.splitlines()[-1])

    return run


def test_fetching_ahead_leaves_the_graphics_card_alone(play):
    log = play("fetchPhotos(['dome', 'side']); await new Promise(done => setTimeout(done, 50));")
    assert [entry[0] for entry in log] == ["拿", "拿"]


def test_a_file_is_fetched_only_once(play):
    log = play(
        "fetchPhotos(['dome']); fetchPhotos(['dome']);"
        "await loadPhotos(['dome'], renderer, () => false);"
    )
    assert [entry[0] for entry in log].count("拿") == 1


def test_a_failed_file_is_fetched_again(play):
    log = play(
        "down.add('dome.webp'); fetchPhotos(['dome']);"
        "await loadPhotos(['dome'], renderer, () => false);"
    )
    assert [entry[0] for entry in log].count("拿") == 2


def test_a_photo_goes_up_in_thin_strips_one_per_frame(play):
    log = play("await loadPhotos(['dome'], renderer, () => false);")
    strips = [entry for entry in log if entry[0] == "送"]
    rows = [entry[1] for entry in strips]
    frames = [entry[2] for entry in strips]
    starts = [entry[3] for entry in strips]

    assert ["占位", "空的"] == next(entry for entry in log if entry[0] == "占位")[:2]
    assert all(count * 2000 <= 260_000 for count in rows)  # 一条最多二十几万个点
    assert len(set(frames)) == len(frames)  # 一帧只送一条
    assert starts == [sum(rows[:i]) for i in range(len(rows))]  # 一条接一条，不漏也不重
    assert sum(rows) == 1000
    assert all(entry[4] == entry[3] and entry[5] == 2000 for entry in strips)
    # 缩小用的那几级只在最后算一次：每条都算的话，等于没切
    assert [entry[6] for entry in strips] == [False] * (len(strips) - 1) + [True]


def test_when_someone_is_waiting_it_goes_up_at_once(play):
    log = play("await loadPhotos(['dome', 'side'], renderer, () => true);")
    assert not [entry for entry in log if entry[0] == "送"]
    assert [entry[1] for entry in log if entry[0] == "占位"] == ["整张", "整张"]


def test_someone_starts_waiting_halfway(play):
    log = play(
        "let waiting = false; setTimeout(() => (waiting = true), 0);"
        "await loadPhotos(['dome'], renderer, () => waiting || frame >= 3);"
    )
    strips = [entry for entry in log if entry[0] == "送"]
    assert sum(entry[1] for entry in strips) == 1000
    assert len(strips) <= 4  # 剩下的一次送完
    assert strips[-1][6] is True


def test_the_decoded_copy_is_let_go(play):
    # 十三张照片解开以后有一百七十多兆，进了显卡就不用再留着
    log = play("await loadPhotos(['dome', 'side'], renderer, () => false);")
    assert [entry[1] for entry in log if entry[0] == "放掉"] == ["dome.webp", "side.webp"]


def test_a_missing_photo_is_reported(play):
    log = play(
        "globalThis.fetch = async () => ({ok: false, status: 404});"
        "await loadPhotos(['dome'], renderer, () => false)"
        ".catch(error => log.push(['坏了', error.message]));"
    )
    assert log == [["坏了", "dome: 404"]]
