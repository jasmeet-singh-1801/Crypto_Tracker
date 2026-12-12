"""One copy of the database a day, kept outside the Docker volume so it survives when the volume is deleted."""

import os
import re
import sqlite3
from datetime import datetime
from pathlib import Path

from server.store import connect

KEEP = 30


def folder() -> Path:
    return Path(os.environ.get("BACKUP_DIR", "backups"))


def backups() -> list[Path]:
    """Finished copies, oldest first. Other files in the folder are left alone."""
    return sorted(p for p in folder().glob("crypto-*.db") if re.fullmatch(r"crypto-\d{4}-\d\d-\d\d\.db", p.name))


def last_backup() -> str | None:
    """Day of the newest copy."""
    copies = backups()
    return copies[-1].stem.removeprefix("crypto-") if copies else None


def back_up(now: datetime) -> Path | None:
    """The new copy, or None when today's exists. Raises an error when the copy cannot be made or read."""
    target = folder() / f"crypto-{now.date()}.db"
    if target.exists():
        return None
    folder().mkdir(parents=True, exist_ok=True)
    part = target.with_suffix(".part")
    part.unlink(missing_ok=True)
    with connect() as db:
        # A complete copy even while the database is in use, which copying the file would not guarantee.
        db.execute("VACUUM INTO ?", (str(part),))
    copy = sqlite3.connect(part)
    try:
        if (result := copy.execute("PRAGMA integrity_check").fetchone()[0]) != "ok":
            raise sqlite3.DatabaseError(f"The backup is damaged: {result}")
    finally:
        copy.close()
    part.replace(target)
    for old in backups()[:-KEEP]:
        old.unlink()
    return target
