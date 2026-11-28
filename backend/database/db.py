"""Tiny SQLite layer for saved profiles (stdlib only).

Each browser gets a random profile id (sent in the X-Profile-Id header), so the
deployed app does not share one global profile between visitors. There is no
login: treat this as a hackathon-grade identity, not security.

Note: on Render's free tier the disk is ephemeral, so the SQLite file resets on
redeploy. Switch DATABASE_PATH to a persistent disk or move to Postgres for production.
"""
from __future__ import annotations

import json
import re
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone

from backend.config import settings

_ID_RE = re.compile(r"^[A-Za-z0-9_-]{6,64}$")
DEFAULT_ID = "default"


def valid_profile_id(value: str | None) -> str:
    return value if value and _ID_RE.match(value) else DEFAULT_ID


@contextmanager
def _conn():
    settings.database_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(settings.database_path)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    with _conn() as conn:
        conn.execute(
            """CREATE TABLE IF NOT EXISTS profiles (
                   profile_id TEXT PRIMARY KEY,
                   data       TEXT NOT NULL,
                   updated_at TEXT NOT NULL
               )"""
        )


def get_profile(profile_id: str) -> dict | None:
    with _conn() as conn:
        row = conn.execute("SELECT data, updated_at FROM profiles WHERE profile_id = ?", (profile_id,)).fetchone()
    if row is None:
        return None
    return {**json.loads(row["data"]), "updated_at": row["updated_at"]}


def save_profile(profile_id: str, data: dict) -> dict:
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    with _conn() as conn:
        conn.execute(
            """INSERT INTO profiles (profile_id, data, updated_at) VALUES (?, ?, ?)
               ON CONFLICT(profile_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at""",
            (profile_id, json.dumps(data), now),
        )
    return {**data, "updated_at": now}
