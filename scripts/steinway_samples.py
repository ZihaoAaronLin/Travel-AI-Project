"""把施坦威的录音裁成网页用的小文件，放进 static/vendor/steinway/。平时用不着跑，换录音时才要。

录音来自 Versilian Community Sample Library 里的 Steinway B，CC0，等于放进了公有领域。
它每隔一个全音录一个键；中间的键，拿隔壁那条移半个音。表针的滴答是同一套库里的小木块。
先把录音拉下来（770 MB，不进我们的仓库）：

    git clone --depth 1 --filter=blob:none --sparse https://github.com/sgossner/VCSL
    cd VCSL && git sparse-checkout set --no-cone '**/Grand Piano, Steinway B/Sus/' '**/Woodblock/'

再跑（要装 ffmpeg）：

    uv run python scripts/steinway_samples.py VCSL 目录
"""

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src" / "travelkb" / "web" / "static" / "vendor" / "steinway"
PIANO = "Chordophones/Zithers/Grand Piano, Steinway B/Sus/JHPiano_Sus_Close_{}_vl{}_rr1.wav"
WOOD = "Idiophones/Struck Idiophones/Woodblock/wood_click_pp_{}.wav"

# 文件（末尾的 a、b 是同一个键的两条录音）、原录音是哪个键、第几层力度、
# 移几个半音、留几秒、补几分贝。
# 补的分贝是量出来的：让四十几个键的响度落在一条平滑的线上，不会有哪个音突然跳出来
TABLE = """
G#1a  G#1  3  +0  7   +0.1
B1a   A#1  3  +1  7   -1.2
D2a   D2   3  +0  7   +0.1
D#2a  D2   3  +1  7   -0.0
F#2a  F#2  3  +0  7   -1.1
G#2a  G#2  3  +0  7   +1.2
B2a   A#2  3  +1  7   -0.6
D#3a  D3   3  +1  7   +0.3
F#3a  F#3  3  +0  7   +1.3
G#3a  G#3  3  +0  7   +1.0
A#3a  A#3  3  +0  7   +4.0
B3a   A#3  3  +1  7   +4.0
C#4a  C4   3  +1  7   -1.0
D4a   D4   3  +0  7   -1.2
D#4a  D4   3  +1  7   -1.2
D#4b  E4   3  -1  7   -2.9
E4a   E4   3  +0  7   -2.9
F4a   E4   3  +1  7   -2.8
F#4a  F#4  3  +0  7   -0.9
G4a   F#4  3  +1  7   -0.9
G#4a  G#4  3  +0  7   -0.6
G#4b  G#4  4  +0  7   -1.6
A#4a  A#4  3  +0  7   -1.9
B4a   A#4  3  +1  7   -2.0
B4b   C5   3  -1  7   -0.9
C#5a  C5   3  +1  7   -1.0
D#5a  D5   3  +1  7   +0.8
D#5b  E5   3  -1  7   +1.8
E5a   E5   3  +0  7   +1.7
F#5a  F#5  3  +0  7   +1.8
F#5b  F#5  4  +0  7   +1.5
G5a   F#5  3  +1  4.5 +1.6
G#5a  G#5  3  +0  4.5 -2.7
G#5b  G#5  4  +0  4.5 -3.1
A#5a  A#5  3  +0  4.5 -0.9
A#5b  A#5  4  +0  4.5 -0.7
B5a   A#5  3  +1  4.5 -1.1
B5b   C6   3  -1  4.5 +2.0
C#6a  C6   3  +1  4.5 +1.5
D#6a  D6   3  +1  3.5 +2.7
D#6b  E6   3  -1  3.5 -2.1
E6a   E6   3  +0  3.5 -2.4
F#6a  F#6  3  +0  3.5 -0.0
G#6a  G#6  3  +0  3.5 +4.0
G#6b  G#6  4  +0  3.5 +4.0
B6a   A#6  3  +1  2.4 +4.0
D#7a  D7   3  +1  2.4 -4.0
D#7b  E7   3  -1  2.4 -1.4
"""


def cut(source: Path, name: str, shift: str, long: str, gain: str) -> Path:
    target = OUT / f"{name.replace('#', 's')}.mp3"
    seconds, ratio = float(long), 2 ** (int(shift) / 12)
    filters = [
        f"asetrate={44100 * ratio:.3f}",  # 调快一点就高一点，再按原来的采样率重新取样
        "aresample=44100:resampler=soxr:precision=28",
        f"volume={gain}dB",
        f"afade=t=out:st={seconds * 0.55:.2f}:d={seconds * 0.45:.2f}",  # 尾巴慢慢收，不能一刀切
    ]
    command = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(source), "-t", long]
    encode = ["-map_metadata", "-1", "-c:a", "libmp3lame", "-q:a", "3", str(target)]
    subprocess.run([*command, "-af", ",".join(filters), *encode], check=True)
    return target


def main() -> None:
    library = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    made = [
        cut(library / PIANO.format(key, layer), name, *how)
        for name, key, layer, *how in map(str.split, TABLE.strip().splitlines())
    ]
    for name, take in (("wooda", "rr1"), ("woodb", "rr2")):
        made.append(cut(library / WOOD.format(take), name, "0", "0.3", "+20"))
    size = sum(path.stat().st_size for path in made)
    print(f"{len(made)} 个文件，一共 {size / 1e6:.1f} MB，在 {OUT}")


if __name__ == "__main__":
    main()
