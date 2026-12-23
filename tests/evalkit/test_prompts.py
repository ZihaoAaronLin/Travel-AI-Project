"""评测用的系统提示和 Desktop 里真正在用的那份不能走样。

A3 的提示 = docs/SOP.md（贴进 Desktop 的原文）+ 所有组共用的 VERDICT 段。两边各改各的话，
A3 的数字就不代表真实使用，A3 和 A4 的差别也不再只是「有没有 SOP」。
"""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


def test_a3_prompt_is_the_desktop_sop_plus_the_shared_verdict_block():
    base = read("eval/groups/base.md")
    verdict_block = base[base.index("回答最后单独一行") :]

    assert read("eval/groups/A3/system.md") == read("docs/SOP.md") + "\n" + verdict_block
