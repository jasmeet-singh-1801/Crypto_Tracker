import json
import sqlite3
from datetime import UTC, datetime, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from ml.train import REPORT_FORMAT, ModelRejected
from server import worker
from server.app import app
from server.backup import KEEP, backups
from server.store import connect

MODEL = json.loads((Path(__file__).parents[1] / "ml/parity.json").read_text())["model"]
FILES = {"model": MODEL | {"vol_30_limits": [0.001, 0.5]}, "report": {"format": REPORT_FORMAT}, "track-record": {}}
START = datetime(2026, 1, 1, 0, 30, tzinfo=UTC)
DAY_MS = 86_400_000


@pytest.fixture(autouse=True)
def setup(tmp_path, monkeypatch):
    """An empty database, one coin with a steady pattern of moves, and training that takes no time."""
    monkeypatch.setenv("DATABASE", str(tmp_path / "test.db"))
    monkeypatch.setenv("BACKUP_DIR", str(tmp_path / "backups"))
    monkeypatch.setattr(worker, "COINS", {"BTC": "btc-bitcoin"})
    monkeypatch.setattr(worker, "train", lambda now: FILES)
    first = int(datetime(2025, 8, 1, tzinfo=UTC).timestamp() * 1000)
    prices = 100 * np.exp(np.cumsum(np.resize([0.02, -0.02, 0.01, -0.01], 400)))
    rows = [[first + i * DAY_MS, 0, 0, 0, 0, 1.0, 0, p] for i, p in enumerate(prices)]
    monkeypatch.setattr(worker, "fetch_klines", lambda symbol: rows)


def rows(query: str) -> list[dict]:
    with connect() as db:
        return [dict(r) for r in db.execute(query).fetchall()]


def test_saves_one_forecast_a_day_and_compares_it_after_seven_days():
    for hour in range(0, 24 * 8, 12):
        worker.run_once(START + timedelta(hours=hour))
    saved = rows("SELECT * FROM forecasts ORDER BY day")
    assert [r["day"] for r in saved] == [str(d.date()) for d in pd.date_range("2025-12-31", periods=8)]
    assert saved[0]["target_day"] == "2026-01-07"
    assert saved[0]["low"] < saved[0]["actual"] < saved[0]["high"]
    assert [r["actual"] is None for r in saved] == [False] + [True] * 7

    live = TestClient(app).get("/api/forecast").json()["live"]
    assert (live["since"], live["made"], live["finished"], live["inside"]) == ("2025-12-31", 8, 1, 1)
    assert live["recent"][0]["actual"] == saved[0]["actual"]


def test_never_changes_a_saved_forecast(monkeypatch):
    worker.run_once(START)
    before = rows("SELECT * FROM forecasts")
    monkeypatch.setattr(worker, "train", lambda now: FILES | {"model": FILES["model"] | {"high": 9.0}})
    monkeypatch.setattr(worker, "RETRAIN_DAYS", 0)
    worker.run_once(START + timedelta(hours=1))
    assert len(rows("SELECT * FROM models")) == 2
    assert rows("SELECT * FROM forecasts") == before


def test_retrains_weekly_and_keeps_the_old_model_when_the_new_one_is_rejected(monkeypatch):
    worker.run_once(START)
    worker.run_once(START + timedelta(days=6))
    assert len(rows("SELECT * FROM models")) == 1

    def reject(now):
        raise ModelRejected("too many misses")

    monkeypatch.setattr(worker, "train", reject)
    worker.run_once(START + timedelta(days=7))
    assert [r["rejected"] for r in rows("SELECT * FROM models")] == [None, "too many misses"]
    assert rows("SELECT model_id FROM forecasts ORDER BY day")[-1]["model_id"] == 1
    assert TestClient(app).get("/api/forecast").status_code == 200


def test_replaces_a_model_from_an_older_version_after_a_day(monkeypatch):
    monkeypatch.setattr(worker, "train", lambda now: FILES | {"report": {}})
    worker.run_once(START)
    monkeypatch.setattr(worker, "train", lambda now: FILES)
    worker.run_once(START + timedelta(hours=23))
    assert len(rows("SELECT * FROM models")) == 1
    worker.run_once(START + timedelta(hours=24))
    worker.run_once(START + timedelta(hours=48))
    assert len(rows("SELECT * FROM models")) == 2


def test_a_failed_download_does_not_stop_other_coins_and_is_tried_again(monkeypatch):
    working = worker.fetch_klines

    def fail_for_eth(symbol):
        if symbol == "ETH":
            raise TimeoutError
        return working(symbol)

    monkeypatch.setattr(worker, "COINS", {"ETH": "eth-ethereum", "BTC": "btc-bitcoin"})
    monkeypatch.setattr(worker, "fetch_klines", fail_for_eth)
    worker.run_once(START)
    assert [r["coin"] for r in rows("SELECT coin FROM forecasts")] == ["btc-bitcoin"]
    monkeypatch.setattr(worker, "fetch_klines", working)
    worker.run_once(START + timedelta(hours=1))
    assert len(rows("SELECT coin FROM forecasts")) == 2


def test_makes_no_forecast_from_old_or_incomplete_prices():
    now = datetime(2026, 1, 1, 12, tzinfo=UTC)
    price = pd.Series(
        100 * np.exp(np.resize([0.0, 0.02], 120)), index=pd.date_range(end="2025-12-31", periods=120)
    )
    assert worker.make_forecast(FILES["model"], price, now)
    assert worker.make_forecast(FILES["model"], price.iloc[:-1], now) is None
    assert worker.make_forecast(FILES["model"], price.iloc[-90:], now) is None
    assert worker.make_forecast(FILES["model"], price.mask(price.index == "2025-12-01"), now) is None
    assert worker.make_forecast(FILES["model"] | {"vol_30_limits": [0.4, 0.5]}, price, now) is None


def test_says_when_no_model_exists_yet():
    client = TestClient(app)
    assert client.get("/api/forecast").status_code == 404
    assert client.get("/api/health").json() == {"last_training": None, "last_forecast": None}


def test_status_shows_trainings_waiting_forecasts_and_the_last_round(monkeypatch):
    client = TestClient(app)
    assert client.get("/api/status").json() == {
        "last_round": None, "current_model": None, "trainings": [],
        "waiting": 0, "next_result": None, "last_backup": None,
    }  # fmt: skip

    worker.run_once(START)

    def reject(now):
        raise ModelRejected("too many misses")

    monkeypatch.setattr(worker, "train", reject)
    worker.run_once(START + timedelta(days=7))
    status = client.get("/api/status").json()
    assert status["current_model"] == 1
    assert [(t["id"], t["rejected"], t["forecasts"]) for t in status["trainings"]] == [
        (2, "too many misses", 0), (1, None, 2),
    ]  # fmt: skip
    assert (status["waiting"], status["next_result"], status["last_backup"]) == (1, "2026-01-14", "2026-01-08")
    assert datetime.fromisoformat(status["last_round"]["next_training"]) == START + timedelta(days=14)
    assert status["last_round"]["problems"] == []


def test_reports_problems_and_continues(monkeypatch, tmp_path):
    def fail(now):
        raise TimeoutError

    (tmp_path / "file").touch()
    monkeypatch.setenv("BACKUP_DIR", str(tmp_path / "file"))
    worker.run_once(START)
    assert len(rows("SELECT * FROM forecasts")) == 1
    monkeypatch.setattr(worker, "train", fail)
    worker.run_once(START + timedelta(days=7))
    problems = TestClient(app).get("/api/status").json()["last_round"]["problems"]
    assert problems == ["Training failed", "Backup failed"]
    assert len(rows("SELECT * FROM forecasts")) == 2


def test_makes_one_complete_backup_a_day_and_removes_only_old_ones(tmp_path):
    folder = tmp_path / "backups"
    folder.mkdir()
    (folder / "crypto-mine.db").touch()
    for day in range(KEEP + 2):
        worker.run_once(START + timedelta(days=day))
        worker.run_once(START + timedelta(days=day, hours=1))
    copies = backups()
    assert [c.name for c in (copies[0], copies[-1])] == ["crypto-2026-01-03.db", "crypto-2026-02-01.db"]
    assert len(copies) == KEEP
    assert (folder / "crypto-mine.db").exists() and not list(folder.glob("*.part"))
    copy = sqlite3.connect(copies[-1])
    assert copy.execute("SELECT count(*) FROM forecasts").fetchone()[0] == KEEP + 2
    copy.close()
