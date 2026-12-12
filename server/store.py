"""SQLite storage shared by the worker, which writes, and the web server, which reads."""

import json
import os
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS models (
    id INTEGER PRIMARY KEY,
    created_at TEXT NOT NULL,
    rejected TEXT,  -- the reasons; NULL for a published model
    files TEXT      -- JSON from ml.train.train; NULL for a rejected model
);
CREATE TABLE IF NOT EXISTS forecasts (
    coin TEXT NOT NULL,
    day TEXT NOT NULL,         -- last finished day, whose average price is the base
    target_day TEXT NOT NULL,
    made_at TEXT NOT NULL,
    model_id INTEGER NOT NULL REFERENCES models(id),
    base REAL NOT NULL,
    low REAL NOT NULL,
    high REAL NOT NULL,
    actual REAL,               -- average price on target_day, once known
    PRIMARY KEY (coin, day)
);
CREATE TABLE IF NOT EXISTS last_round (  -- one row: what the worker did most recently
    id INTEGER PRIMARY KEY CHECK (id = 1),
    finished_at TEXT NOT NULL,
    next_training TEXT NOT NULL,
    problems TEXT NOT NULL               -- JSON list; empty when everything worked
);
"""


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    """One transaction: saved at the end, undone after an error."""
    path = Path(os.environ.get("DATABASE", "data/crypto.db"))
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=30)
    db.row_factory = sqlite3.Row
    try:
        # Lets the web server read while the worker writes.
        db.execute("PRAGMA journal_mode = WAL")
        db.executescript(SCHEMA)
        with db:
            yield db
    finally:
        db.close()


def current_model(db: sqlite3.Connection) -> tuple[int, dict] | None:
    row = db.execute("SELECT id, files FROM models WHERE rejected IS NULL ORDER BY id DESC LIMIT 1").fetchone()
    return (row["id"], json.loads(row["files"])) if row else None
