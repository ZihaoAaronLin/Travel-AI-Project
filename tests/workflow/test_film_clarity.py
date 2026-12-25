"""画面画多细：跟得上就往细里画，跟不上就退，不能让人自己去调。

规则写在 static/film/clarity.js 里，不碰画图，单独拿出来跑。下面用一台「假机器」去试它：
price 是这台机器画一百万个像素要几毫秒，屏幕 16.7 毫秒刷新一次。
"""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

FILM = Path(__file__).resolve().parents[2] / "src" / "travelkb" / "web" / "static" / "film"
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="没装 node")

ASK = """
import {makeClarity} from './clarity.js';
const REFRESH = 16.7;
const [screen, width, height, price, seconds, hitches] = JSON.parse(process.argv[2]);
const clarity = makeClarity(screen);
clarity.fit(width, height);
const ratios = [clarity.ratio];
let [stuck, clock, frames, first] = [false, 0, 0, null];
while (clock < seconds * 1000) {
  const work = (price * width * height * clarity.ratio ** 2) / 1e6; // 画这一帧要干多久的活
  const ms = hitches[++frames] ?? Math.max(1, Math.ceil(work / REFRESH)) * REFRESH;
  clock += ms;
  if (clarity.took(ms) === 'stuck') stuck = true;
  if (clarity.due()) clarity.cost(work);
  if (ratios.at(-1) === clarity.ratio) continue;
  ratios.push(clarity.ratio);
  first ??= clock;
}
console.log(JSON.stringify({ratios, stuck, first}));
"""


@pytest.fixture(scope="module")
def machine(tmp_path_factory):
    folder = tmp_path_factory.mktemp("clarity")
    shutil.copy(FILM / "clarity.js", folder)
    (folder / "package.json").write_text('{"type": "module"}')
    (folder / "ask.js").write_text(ASK)

    # hitches：第几帧卡了多少毫秒
    def run(*, screen=2, width=1512, height=860, price, seconds=12, hitches=None) -> dict:
        asked = json.dumps([screen, width, height, price, seconds, hitches or {}])
        done = subprocess.run(
            [NODE, "ask.js", asked], cwd=folder, capture_output=True, text=True, timeout=30
        )
        assert done.returncode == 0, done.stderr
        return json.loads(done.stdout)

    return run


def test_it_starts_with_every_real_pixel_of_the_screen(machine):
    assert machine(screen=2, price=1)["ratios"][0] == 2  # Retina 屏：一个点是 2×2 个真像素
    assert machine(screen=1, price=1)["ratios"][0] == 1


def test_a_fast_machine_is_drawn_finer_than_its_screen(machine):
    assert machine(screen=2, price=0.8)["ratios"][-1] == 3  # 原来封顶 1.75，这是近三倍的像素
    assert machine(screen=1, price=0.8)["ratios"][-1] == 2


def test_a_machine_that_only_just_copes_is_left_alone(machine):
    # 屏幕原生的像素要画 14 毫秒，再细一档就赶不上 16.7 毫秒了
    assert machine(price=2.7)["ratios"] == [2]


def test_a_slow_machine_goes_straight_to_what_it_can_manage(machine):
    told = machine(price=10)
    assert len(told["ratios"]) == 2, "应该一次降到位，而不是一档一档往下磕"
    assert told["first"] < 1500, "不能让人看太久的卡顿"
    ratio = told["ratios"][-1]
    assert 10 * 1512 * 860 * ratio**2 / 1e6 < 26


def test_once_it_had_to_step_down_it_stays_down(machine):
    ratios = machine(price=6, seconds=60)["ratios"]
    assert ratios == sorted(ratios, reverse=True)


def test_a_few_hitches_are_forgiven(machine):
    # 换幕时编译着色器，难免连着卡几下。这不等于机器慢
    assert min(machine(price=2.7, hitches={90: 600, 91: 180, 93: 90})["ratios"]) == 2


def test_a_rough_start_does_not_condemn_a_fast_machine(machine):
    # 刚打开网页，头几帧要编译所有的着色器，再快的机器也卡。缓过来以后还是要升到最细
    start = {1: 2500, 2: 1200, 3: 700, 4: 400, 5: 300, 6: 200}
    assert machine(price=0.8, hitches=start)["ratios"][-1] == 3


def test_a_hopeless_machine_is_told_so(machine):
    told = machine(price=700, seconds=60)
    assert told["ratios"][-1] == 0.5
    assert told["stuck"]  # 页面收到以后会改用时刻表


@pytest.mark.parametrize("width, height", [(2560, 1440), (3840, 2160), (5120, 2880)])
def test_a_huge_window_never_eats_all_the_memory(machine, width, height):
    for ratio in machine(width=width, height=height, price=0.05)["ratios"]:
        assert width * height * ratio**2 <= 16.1e6
