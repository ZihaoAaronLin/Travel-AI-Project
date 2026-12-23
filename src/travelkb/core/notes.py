"""经验笔记：读 notes/*.md、校验、关键词检索。

笔记是软经验（怎么买票、哪里只收现金），没人核验、也不会过期，所以和 data/ 的硬事实分开放、分开查。
文件格式见 tests/unit/test_notes.py 开头。
"""

import datetime as dt
import re
import sqlite3
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from threading import Lock
from typing import Literal

import yaml
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from travelkb.core.models import Poi
from travelkb.core.resolve import normalize

_ID = r"^[a-z0-9]+(-[a-z0-9]+)*$"
_FRONT_MATTER = re.compile(r"\A---\n(.*?)\n---\n(.*)\Z", re.DOTALL)
_HOURS = re.compile(r"\d{1,2}[:：]\d{2}\s*[-–—~～到至]\s*\d{1,2}[:：]\d{2}")  # 10:00-18:00

LONG_NOTE_CHARS = 1500  # 比这还长，多半讲了不止一件事
EXCERPT_CHARS = 600  # 不超过这么长就整条给模型，超过就截命中处附近的一段
MIN_TRIGRAM_CHARS = 3


# ---- 读文件 ----


class Note(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=_ID)
    title: str = Field(min_length=1)
    city: str | None  # 不限城市的写 null；必须写出来，免得漏填被当成「到处适用」
    poi_ids: list[str] = []
    category: str = Field(min_length=1)
    tags: list[str] = []
    source: str = Field(min_length=1)
    updated: dt.date
    body: str = Field(min_length=1)


def load_notes(directory: Path) -> list[Note]:
    """读目录下所有 .md，按 id 排序。笔记是可选的，目录不存在就当没有。"""
    directory = Path(directory)
    if not directory.is_dir():
        return []
    return sorted((_load_note(path) for path in directory.glob("*.md")), key=lambda n: n.id)


def _load_note(path: Path) -> Note:
    match = _FRONT_MATTER.match(path.read_text(encoding="utf-8").replace("\r\n", "\n"))
    if match is None:
        raise ValueError(f"{path.name}: 开头缺一段用 --- 包起来的信息（title、city、category 等）")
    try:
        return Note(id=path.stem, body=match[2].strip(), **yaml.safe_load(match[1]))
    except (yaml.YAMLError, ValidationError, TypeError) as err:
        raise ValueError(f"{path.name}: 格式不对\n{err}") from err


# ---- 校验 ----


class NoteIssue(BaseModel):
    level: Literal["error", "warning"]
    note_id: str
    message: str


def validate_notes(notes: Sequence[Note], pois: Sequence[Poi]) -> list[NoteIssue]:
    """error：关联的景点不对，按景点查会查漏或查错；warning：能用，但放错了地方或写得太长。"""
    by_id = {poi.id: poi for poi in pois}
    return [issue for note in notes for issue in _check_note(note, by_id)]


def _check_note(note: Note, pois: dict[str, Poi]) -> list[NoteIssue]:
    issues = []
    for poi_id in note.poi_ids:
        poi = pois.get(poi_id)
        if poi is None:
            issues.append(_issue("error", note, f"关联的景点 {poi_id} 不在 data/pois/ 里"))
        elif note.city is not None and note.city != poi.city:
            issues.append(_issue("error", note, f"笔记写的是 {note.city}，{poi_id} 在 {poi.city}"))
    if _HOURS.search(note.body):
        issues.append(_issue("warning", note, "像是写了开放时间：硬事实应该核验后放进 data/pois/"))
    if len(note.body) > LONG_NOTE_CHARS:
        issues.append(
            _issue("warning", note, f"有 {len(note.body)} 个字：一条只讲一件事，拆开更好查")
        )
    return issues


def _issue(level: Literal["error", "warning"], note: Note, message: str) -> NoteIssue:
    return NoteIssue(level=level, note_id=note.id, message=message)


# ---- 检索 ----


@dataclass(frozen=True)
class NoteHit:
    note: Note
    text: str
    truncated: bool


@dataclass(frozen=True)
class NoteSearch:
    total: int  # 符合条件的总数，可能比 hits 多
    hits: list[NoteHit]


class NoteIndex:
    """关键词检索。索引建在内存里：几百条笔记只要几毫秒，不用管磁盘上的索引过没过期。"""

    def __init__(self, notes: Sequence[Note]):
        self._notes = {note.id: note for note in notes}
        # 工具可能在别的线程里跑：放开同线程限制，自己加锁
        self._db = sqlite3.connect(":memory:", check_same_thread=False)
        self._lock = Lock()
        self._db.execute(
            "CREATE VIRTUAL TABLE texts USING fts5(id UNINDEXED, head, body, tokenize='trigram')"
        )
        self._db.executemany(
            "INSERT INTO texts VALUES (?, ?, ?)",
            [(n.id, normalize(" ".join([n.title, *n.tags])), normalize(n.body)) for n in notes],
        )

    def search(
        self,
        query: str,
        city: str | None = None,
        poi_id: str | None = None,
        category: str | None = None,
        limit: int = 5,
    ) -> NoteSearch:
        words = list(dict.fromkeys(normalize(query).split()))
        if not words:
            raise ValueError("query 不能为空")

        matched: dict[str, tuple[int, float]] = {}  # id → (中了几个词, 相关度之和)
        for word in words:
            for note_id, rank in self._find(word):
                count, total = matched.get(note_id, (0, 0.0))
                matched[note_id] = (count + 1, total + rank)

        ids = [i for i in matched if _in_scope(self._notes[i], city, poi_id, category)]
        # 中的词越多越靠前；一样多看相关度（bm25 越小越相关）；再一样按 id，结果才稳定
        ids.sort(key=lambda i: (-matched[i][0], matched[i][1], i))
        return NoteSearch(len(ids), [_hit(self._notes[i], words) for i in ids[:limit]])

    def _find(self, word: str) -> list[tuple[str, float]]:
        """一个词命中哪些笔记，以及各自的相关度。标题和标签里的命中算三倍分量。"""
        if len(word) >= MIN_TRIGRAM_CHARS:
            sql = "SELECT id, bm25(texts, 0, 3.0, 1.0) FROM texts WHERE texts MATCH ?"
            # 整个词放进双引号当成一个短语：里面的 *、AND、括号就都是普通文字
            args = ['"' + word.replace('"', '""') + '"']
        else:
            # trigram 按三个字切分，两个字的词（地铁、现金）一条都搜不到，退回包含匹配
            sql = (
                r"SELECT id, 0.0 FROM texts WHERE head LIKE ? ESCAPE '\' OR body LIKE ? ESCAPE '\'"
            )
            args = ["%" + re.sub(r"([\\%_])", r"\\\1", word) + "%"] * 2
        with self._lock:
            return self._db.execute(sql, args).fetchall()


def _in_scope(note: Note, city: str | None, poi_id: str | None, category: str | None) -> bool:
    # 不限城市的笔记去哪都用得上，按城市筛的时候要留着
    if city and note.city is not None and normalize(note.city) != normalize(city):
        return False
    if poi_id and poi_id not in note.poi_ids:
        return False
    return not category or note.category == category


def _hit(note: Note, words: Sequence[str]) -> NoteHit:
    if len(note.body) <= EXCERPT_CHARS:
        return NoteHit(note, note.body, truncated=False)
    # 只在标题里命中、或因为变音符号在原文里找不到时，从头截
    lowered = note.body.casefold()
    first = min((at for word in words if (at := lowered.find(word)) >= 0), default=0)
    start = max(0, first - EXCERPT_CHARS // 2)
    end = start + EXCERPT_CHARS
    text = ("…" if start else "") + note.body[start:end] + ("…" if end < len(note.body) else "")
    return NoteHit(note, text, truncated=True)
