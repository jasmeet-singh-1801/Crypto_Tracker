"""Web server: the website and the forecasts saved by the worker. Run as `uvicorn server.app:app`.

Prices are not served here. CoinPaprika does not allow passing its data on, so browsers ask the price services
themselves.
"""

import json
import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles

from server.backup import last_backup
from server.store import connect, current_model

app = FastAPI(title="Crypto Tracker", description="7-day price ranges and how they turned out.")


@app.get("/api/health")
def health() -> dict:
    with connect() as db:
        return {
            "last_training": db.execute("SELECT max(created_at) FROM models").fetchone()[0],
            "last_forecast": db.execute("SELECT max(day) FROM forecasts").fetchone()[0],
        }


@app.get("/api/forecast")
def forecast() -> dict:
    """The current model, its test results and the live record."""
    with connect() as db:
        current = current_model(db)
        if not current:
            raise HTTPException(404, "The first model is still being trained.")
        totals = db.execute(
            "SELECT min(day) AS since, count(*) AS made, count(actual) AS finished, "
            "coalesce(sum(actual BETWEEN low AND high), 0) AS inside FROM forecasts"
        ).fetchone()
        recent = db.execute(
            "SELECT coin, day, target_day, base, low, high, actual FROM forecasts "
            "WHERE actual IS NOT NULL ORDER BY day DESC, coin LIMIT 100"
        ).fetchall()
    files = current[1]
    return {
        "model": files["model"],
        "report": files["report"],
        "records": files["track-record"],
        "live": {**dict(totals), "recent": [dict(row) for row in recent]},
    }


@app.get("/api/status")
def status() -> dict:
    """What the worker has done: its last round, the latest trainings, and the forecasts without a result."""
    with connect() as db:
        current = current_model(db)
        trainings = db.execute(
            "SELECT id, created_at, rejected, json_extract(files, '$.model.trained_to') AS trained_to, "
            "json_extract(files, '$.report.later_dates.inside') AS inside, "
            "(SELECT count(*) FROM forecasts WHERE model_id = models.id) AS forecasts "
            "FROM models ORDER BY id DESC LIMIT 10"
        ).fetchall()
        waiting = db.execute(
            "SELECT count(*) AS waiting, min(target_day) AS next_result FROM forecasts WHERE actual IS NULL"
        ).fetchone()
        last = db.execute("SELECT finished_at, next_training, problems FROM last_round").fetchone()
    return {
        "last_round": last and {**dict(last), "problems": json.loads(last["problems"])},
        "current_model": current and current[0],
        "trainings": [dict(row) for row in trainings],
        **dict(waiting),
        "last_backup": last_backup(),
    }


# Last, because it answers every other address. Missing during development, when Vite serves the website.
if (site := Path(os.environ.get("SITE_DIR", "dist"))).is_dir():
    app.mount("/", StaticFiles(directory=site, html=True))
