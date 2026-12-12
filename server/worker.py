"""Keeps the forecasts up to date: run as `python -m server.worker`.

Every hour it looks for work. Once a day there is a new finished day: it saves a forecast for each coin and
compares the forecasts from 7 days earlier with the real price. Every RETRAIN_DAYS it trains a new model, which
replaces the old one only if it passes the checks in ml/train.py. Once a day it copies the database.
"""

import json
import logging
import os
import time
from datetime import UTC, datetime, timedelta

import numpy as np
import pandas as pd

from ml.data import daily_prices, fetch_klines
from ml.model import HORIZON, features, predict
from ml.train import REPORT_FORMAT, TRAIN_COINS, UNSEEN_COINS, ModelRejected, train
from server.backup import back_up
from server.store import connect, current_model

log = logging.getLogger("worker")
COINS = TRAIN_COINS | UNSEEN_COINS
RETRAIN_DAYS = int(os.environ.get("RETRAIN_DAYS", "7"))
PAUSE_SECONDS = 3600


def next_training(now: datetime) -> datetime:
    with connect() as db:
        last = db.execute("SELECT max(created_at) FROM models").fetchone()[0]
        current = current_model(db)
    if not last:
        return now
    # After an update of this program the website may need values that the old model's report does not have.
    outdated = current is not None and current[1]["report"].get("format") != REPORT_FORMAT
    return datetime.fromisoformat(last) + timedelta(days=min(1, RETRAIN_DAYS) if outdated else RETRAIN_DAYS)


def retrain_if_due(now: datetime) -> None:
    if now < next_training(now):
        return
    log.info(
        "Training: downloading prices of %d coins and testing a new model, this takes a few minutes", len(COINS)
    )
    try:
        result, rejected = train(now), None
    except ModelRejected as reasons:
        result, rejected = None, str(reasons)
    with connect() as db:
        number = db.execute(
            "INSERT INTO models (created_at, rejected, files) VALUES (?, ?, ?)",
            (now.isoformat(), rejected, result and json.dumps(result)),
        ).lastrowid
    if result:
        log.info("Training: model %d passed its tests and is now in use", number)
    else:
        log.warning("Training: model %d was rejected, the old one stays in use: %s", number, rejected)


def make_forecast(model: dict, price: pd.Series, now: datetime) -> tuple[str, str, float, float, float] | None:
    """Day, target day, base, low and high; None without complete recent prices or outside the model's experience.

    Uses the same rules as src/lib/forecast.ts.
    """
    yesterday = pd.Timestamp(now).tz_convert(None).normalize() - pd.Timedelta(days=1)
    if price.empty or price.index[-1] != yesterday:
        return None
    latest = features(price).iloc[[-1]]
    if not np.isfinite(latest.to_numpy()).all():
        return None
    smallest, largest = model["vol_30_limits"]
    if not smallest <= np.exp(latest.log_vol_30.item()) <= largest:
        return None
    base, result = float(price.iloc[-1]), predict(model, latest).iloc[0]
    target = yesterday + pd.Timedelta(days=HORIZON)
    low, high = base * float(np.exp(result.low)), base * float(np.exp(result.high))
    return str(yesterday.date()), str(target.date()), base, low, high


def update_coin(symbol: str, coin: str, now: datetime) -> tuple[int, int]:
    """Number of older forecasts that got their result, and of new forecasts saved."""
    price = daily_prices(fetch_klines(symbol), now)
    known = {str(day.date()): float(value) for day, value in price.dropna().items()}
    checked = saved = 0
    with connect() as db:
        waiting = db.execute("SELECT day, target_day FROM forecasts WHERE coin = ? AND actual IS NULL", (coin,))
        for row in waiting.fetchall():
            if row["target_day"] in known:
                checked += db.execute(
                    "UPDATE forecasts SET actual = ? WHERE coin = ? AND day = ?",
                    (known[row["target_day"]], coin, row["day"]),
                ).rowcount
        current = current_model(db)
        forecast = current and make_forecast(current[1]["model"], price, now)
        if current and forecast:
            # A saved forecast is never changed, so the live record stays honest.
            saved = db.execute(
                "INSERT OR IGNORE INTO forecasts (coin, day, target_day, base, low, high, made_at, model_id) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (coin, *forecast, now.isoformat(), current[0]),
            ).rowcount
    return checked, saved


def run_once(now: datetime) -> None:
    """One round. A failure is logged and tried again in the next round; it does not stop the other work."""
    problems = []
    try:
        retrain_if_due(now)
    except Exception:
        log.exception("Training failed")
        problems.append("Training failed")
    checked = saved = 0
    failed = []
    for symbol, coin in COINS.items():
        try:
            new_checked, new_saved = update_coin(symbol, coin, now)
            checked, saved = checked + new_checked, saved + new_saved
        except Exception:
            log.exception("Could not update %s", coin)
            failed.append(symbol)
    if failed:
        problems.append(f"Could not update {', '.join(failed)}")
    due = next_training(now)
    with connect() as db:
        waiting = db.execute("SELECT count(*) FROM forecasts WHERE actual IS NULL").fetchone()[0]
    try:
        if copy := back_up(now):
            log.info("Backup: saved %s", copy.name)
    except Exception:
        log.exception("Backup failed")
        problems.append("Backup failed")
    with connect() as db:
        db.execute(
            "INSERT OR REPLACE INTO last_round (id, finished_at, next_training, problems) VALUES (1, ?, ?, ?)",
            (datetime.now(UTC).isoformat(), due.isoformat(), json.dumps(problems)),
        )
    log.info(
        "Round finished: %d new forecasts, %d compared with the real price, %d waiting for a result, %d problems. "
        "Next training from %s UTC",
        *(saved, checked, waiting, len(problems)),
        due.strftime("%Y-%m-%d %H:%M"),
    )


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    log.info("Worker started: %d coins, training every %d days", len(COINS), RETRAIN_DAYS)
    while True:
        run_once(datetime.now(UTC))
        time.sleep(PAUSE_SECONDS)


if __name__ == "__main__":
    main()
