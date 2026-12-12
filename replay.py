"""
🎥 Visit videos for the CMS (standard library only).

Every visit of an ad page (/l/<product>) is recorded in the visitor's browser with rrweb
(assets/rrweb): the page exactly as it was on the screen, every scroll, tap, swipe and letter
typed. The page sends it here in small pieces; the CMS plays it again like a video
(statistics → 🧭 رحلة الزبون → 🎥 on a visit card).

* It holds what people typed (name, phone, address): only the CMS (password) can watch it,
  never a public answer or a Telegram report.
* Kept 31 days, then deleted. At most MAX_TOTAL_BYTES on disk: the oldest visits go first.
* The owner's own phones are never recorded (the page does not record them, and app.py drops
  anything sent with the owner's key).
* Its own database file (data/replays.sqlite3, not in the nightly backup), each piece compressed.
"""

from __future__ import annotations

import json
import re
import sqlite3
import threading
import time
import zlib
from contextlib import closing
from pathlib import Path
from typing import Any

ID_PATTERN = re.compile(r"[A-Za-z0-9-]{8,64}")
PRODUCT_PATTERN = re.compile(r"[A-Za-z0-9_-]{1,160}")
KEEP_SECONDS = 31 * 86400
MAX_BATCH_EVENTS = 10_000  # rrweb events in one piece (one piece = about 5 seconds)
MAX_VISIT_BYTES = 8_000_000  # one visit (session + product), before compression
MAX_VISIT_BATCHES = 3_000
MAX_TOTAL_BYTES = 700_000_000  # every visit together, compressed
PER_IP_BATCHES = 240  # pieces per minute from one IP (many phones share one IP on mobile networks)
PER_IP_BYTES = 6_000_000  # bytes per minute from one IP
CLEAN_EVERY = 3600

# rrweb event types: 0 DomContentLoaded, 1 Load, 2 FullSnapshot (the whole page),
# 3 IncrementalSnapshot (a change, a scroll, a tap, a letter), 4 Meta (address, screen size),
# 5 Custom, 6 Plugin
FULL_SNAPSHOT = 2


def _clean_events(raw: Any) -> list[dict[str, Any]] | None:
    """The piece as rrweb made it, or None when it is not (then it is dropped whole)."""
    if not isinstance(raw, list) or not 0 < len(raw) <= MAX_BATCH_EVENTS:
        return None
    for event in raw:
        if not isinstance(event, dict) or not isinstance(event.get("data"), dict):
            return None
        kind, stamp = event.get("type"), event.get("timestamp")
        if type(kind) is not int or not 0 <= kind <= 6:
            return None
        if type(stamp) not in (int, float) or not 0 < stamp < 10**13:
            return None
    return raw


class ReplayStore:
    def __init__(self, database_path: Path) -> None:
        self.database_path = Path(database_path)
        self.database_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._trim_lock = threading.Lock()
        self._rate: dict[str, list[float]] = {}  # IP -> [minute, pieces, bytes] (memory only)
        self._cleaned = 0.0
        with closing(sqlite3.connect(self.database_path, timeout=15)) as connection, connection:
            # first of all (before the journal mode and the tables of a new file): deleted videos
            # give their space back to the disk
            connection.execute("PRAGMA auto_vacuum = INCREMENTAL")
            connection.execute("PRAGMA journal_mode = WAL")
            connection.executescript(
                """
                CREATE TABLE IF NOT EXISTS batches (
                    id INTEGER PRIMARY KEY,
                    ts REAL NOT NULL,           -- when it arrived (server clock)
                    visitor TEXT NOT NULL,
                    session TEXT NOT NULL,
                    product TEXT NOT NULL,
                    page TEXT NOT NULL,         -- one opening of the page
                    seq INTEGER NOT NULL,       -- piece number in that opening
                    t0 INTEGER NOT NULL,        -- first and last event (ms, the phone's clock)
                    t1 INTEGER NOT NULL,
                    full INTEGER NOT NULL,      -- 1: holds the whole page (where a video can start)
                    raw INTEGER NOT NULL,       -- bytes before compression
                    size INTEGER NOT NULL,      -- bytes on disk
                    data BLOB NOT NULL          -- zlib(JSON list of rrweb events)
                );
                CREATE UNIQUE INDEX IF NOT EXISTS batches_piece ON batches(page, seq);
                CREATE INDEX IF NOT EXISTS batches_visit ON batches(session, product);
                CREATE INDEX IF NOT EXISTS batches_ts ON batches(ts);
                CREATE INDEX IF NOT EXISTS batches_visitor ON batches(visitor);
                """
            )
            self._total = connection.execute("SELECT COALESCE(SUM(size), 0) FROM batches").fetchone()[0]

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.database_path, timeout=15)
        connection.execute("PRAGMA journal_mode = WAL")
        connection.execute("PRAGMA synchronous = NORMAL")
        return connection

    # ------------------------------------------------------------- recording
    def add(self, payload: Any, client_ip: str) -> bool:
        """One piece of a visit (about 5 seconds, or the whole page when it opens).
        Bad or excessive pieces are dropped quietly."""
        if not isinstance(payload, dict):
            return False
        visitor, session = str(payload.get("v") or ""), str(payload.get("s") or "")
        page, product = str(payload.get("pv") or ""), str(payload.get("product") or "")
        if not (ID_PATTERN.fullmatch(visitor) and ID_PATTERN.fullmatch(session) and ID_PATTERN.fullmatch(page)
                and PRODUCT_PATTERN.fullmatch(product)):
            return False
        seq = payload.get("seq")
        if type(seq) is not int or not 0 <= seq <= 100_000:
            return False
        events = _clean_events(payload.get("events"))
        if events is None:
            return False
        text = json.dumps(events, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        stamps = [int(event["timestamp"]) for event in events]
        full = int(any(event["type"] == FULL_SNAPSHOT for event in events))
        now = time.time()
        with self._lock:
            minute = now // 60
            used = self._rate.get(client_ip)
            if not used or used[0] != minute:
                used = [minute, 0, 0]
            if used[1] >= PER_IP_BATCHES or used[2] + len(text) > PER_IP_BYTES:
                return False
            used[1] += 1
            used[2] += len(text)
            if len(self._rate) > 20_000:
                self._rate.clear()
            self._rate[client_ip] = used
            clean = now - self._cleaned > CLEAN_EVERY
            if clean:
                self._cleaned = now
        data = zlib.compress(text, 6)
        with closing(self._connect()) as connection, connection:
            batches, raw = connection.execute(
                "SELECT COUNT(*), COALESCE(SUM(raw), 0) FROM batches WHERE session = ? AND product = ?",
                (session, product)).fetchone()
            if batches >= MAX_VISIT_BATCHES or raw + len(text) > MAX_VISIT_BYTES:
                return False
            added = connection.execute(
                "INSERT OR IGNORE INTO batches (ts, visitor, session, product, page, seq, t0, t1, full, raw, size, data)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (now, visitor, session, product, page, seq, min(stamps), max(stamps), full, len(text), len(data),
                 data)).rowcount
        with self._lock:
            self._total += len(data) if added else 0
            too_big = self._total > MAX_TOTAL_BYTES
        if clean or too_big:
            self.clean(now)
        return bool(added)

    def clean(self, now: float | None = None) -> None:
        """Nothing older than 31 days; and when the disk share is full, the oldest visits go."""
        now = time.time() if now is None else now
        if not self._trim_lock.acquire(blocking=False):
            return  # another request is already cleaning
        try:
            with closing(self._connect()) as connection:
                with connection:
                    connection.execute("DELETE FROM batches WHERE ts < ?", (now - KEEP_SECONDS,))
                    total = connection.execute("SELECT COALESCE(SUM(size), 0) FROM batches").fetchone()[0]
                    if total > MAX_TOTAL_BYTES:
                        extra, doomed = total - int(MAX_TOTAL_BYTES * 0.9), []
                        for session, product, size in connection.execute(
                                "SELECT session, product, SUM(size) FROM batches"
                                " GROUP BY session, product ORDER BY MIN(ts)"):
                            doomed.append((session, product))
                            extra -= size
                            if extra <= 0:
                                break
                        connection.executemany("DELETE FROM batches WHERE session = ? AND product = ?", doomed)
                        total = connection.execute("SELECT COALESCE(SUM(size), 0) FROM batches").fetchone()[0]
                connection.execute("PRAGMA incremental_vacuum").fetchall()
            with self._lock:
                self._total = total
        finally:
            self._trim_lock.release()

    def forget(self, visitor: Any) -> None:
        """The owner's phone (turned on from the CMS): its earlier visits are removed too."""
        visitor = str(visitor or "")
        if ID_PATTERN.fullmatch(visitor):
            self._delete("DELETE FROM batches WHERE visitor = ?", (visitor,))

    def clear(self) -> None:
        """🗑 Statistics from zero: every video goes too."""
        self._delete("DELETE FROM batches", ())

    def _delete(self, sql: str, args: tuple) -> None:
        with closing(self._connect()) as connection:
            with connection:
                connection.execute(sql, args)
                total = connection.execute("SELECT COALESCE(SUM(size), 0) FROM batches").fetchone()[0]
            connection.execute("PRAGMA incremental_vacuum").fetchall()
        with self._lock:
            self._total = total

    # ------------------------------------------------------------- the CMS
    def mark(self, journey: Any) -> None:
        """🎥 on the visit cards (🧭 رحلة الزبون) that have a video: {seconds, pages}."""
        if not isinstance(journey, dict):
            return
        cards = list(journey.get("recent") or [])
        for item in journey.get("products") or []:
            cards.extend(item.get("recent") or [])
        sessions = sorted({str(card.get("session") or "") for card in cards} - {""})
        if not sessions:
            return
        found: dict[tuple[str, str], dict[str, int]] = {}
        with closing(self._connect()) as connection:
            for start in range(0, len(sessions), 500):
                chunk = sessions[start:start + 500]
                for session, product, t0, t1 in connection.execute(
                        "SELECT session, product, MIN(t0), MAX(t1) FROM batches"
                        f" WHERE session IN ({','.join('?' * len(chunk))})"
                        " GROUP BY session, product, page HAVING MAX(full) = 1", chunk):
                    video = found.setdefault((session, product), {"seconds": 0, "pages": 0})
                    video["seconds"] += max(0, round((t1 - t0) / 1000))
                    video["pages"] += 1
        for card in cards:
            video = found.get((card.get("session"), card.get("slug")))
            if video:
                card["video"] = video

    def visit(self, session: Any, product: Any) -> bytes | None:
        """One visit's video for the CMS player, as JSON: {"ok": true, "pages": [[rrweb events
        of one opening of the page], ...]}, only the openings recorded from their start, oldest
        first. The stored pieces are joined as they are (never parsed here: light on the server).
        None when there is nothing to play."""
        session, product = str(session or ""), str(product or "")
        if not ID_PATTERN.fullmatch(session) or not PRODUCT_PATTERN.fullmatch(product):
            return None
        pages = []
        with closing(self._connect()) as connection:
            playable = [row[0] for row in connection.execute(
                "SELECT page FROM batches WHERE session = ? AND product = ?"
                " GROUP BY page HAVING MAX(full) = 1 ORDER BY MIN(t0)", (session, product))]
            for page in playable:
                pieces = []
                for (data,) in connection.execute(
                        "SELECT data FROM batches WHERE page = ? AND session = ? AND product = ? ORDER BY seq",
                        (page, session, product)):
                    try:
                        text = zlib.decompress(data)
                    except zlib.error:
                        continue
                    if len(text) > 2 and text.startswith(b"[") and text.endswith(b"]"):
                        pieces.append(text[1:-1])  # each piece is a JSON list written by add()
                if pieces:
                    pages.append(b"[" + b",".join(pieces) + b"]")
        if not pages:
            return None
        return b'{"ok":true,"pages":[' + b",".join(pages) + b"]}"
