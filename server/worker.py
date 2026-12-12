"""Keeps the forecasts up to date: run as `python -m server.worker`.

Every hour it looks for work. Once a day there is a new finished day: it saves a forecast for each coin and
compares the forecasts from 7 days earlier with the real price. Every RETRAIN_DAYS it trains a new model, which
replaces the old one only if it passes the checks in ml/train.py.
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
from server.store import connect, current_model

log = logging.getLogger("worker")
COINS = TRAIN_COINS | UNSEEN_COINS
RETRAIN_DAYS = int(os.environ.get("RETRAIN_DAYS", "7"))
PAUSE_SECONDS = 3600


def retrain_if_due(now: datetime) -> None:
    with connect() as db:
        last = db.execute("SELECT max(created_at) FROM models").fetchone()[0]
        current = current_model(db)
    # After an update of this program the website may need values that the old model's report does not have.
    outdated = current is not None and current[1]["report"].get("format") != REPORT_FORMAT
    if last and now - datetime.fromisoformat(last) < timedelta(
        days=min(1, RETRAIN_DAYS) if outdated else RETRAIN_DAYS
    ):
        return
    log.info("Training a new model")
    try:
        files, rejected = json.dumps(train(now)), None
        log.info("Published the new model")
    except ModelRejected as reasons:
        files, rejected = None, str(reasons)
        log.warning("Kept the old model: %s", reasons)
    with connect() as db:
        db.execute(
            "INSERT INTO models (created_at, rejected, files) VALUES (?, ?, ?)",
            (now.isoformat(), rejected, files),
        )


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


def update_coin(symbol: str, coin: str, now: datetime) -> None:
    price = daily_prices(fetch_klines(symbol), now)
    known = {str(day.date()): float(value) for day, value in price.dropna().items()}
    with connect() as db:
        waiting = db.execute("SELECT day, target_day FROM forecasts WHERE coin = ? AND actual IS NULL", (coin,))
        for row in waiting.fetchall():
            if row["target_day"] in known:
                db.execute(
                    "UPDATE forecasts SET actual = ? WHERE coin = ? AND day = ?",
                    (known[row["target_day"]], coin, row["day"]),
                )
        current = current_model(db)
        forecast = current and make_forecast(current[1]["model"], price, now)
        if current and forecast:
            # A saved forecast is never changed, so the live record stays honest.
            db.execute(
                "INSERT OR IGNORE INTO forecasts (coin, day, target_day, base, low, high, made_at, model_id) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (coin, *forecast, now.isoformat(), current[0]),
            )


def run_once(now: datetime) -> None:
    """One round. A failure is logged and tried again in the next round; it does not stop the other coins."""
    try:
        retrain_if_due(now)
    except Exception:
        log.exception("Training failed")
    for symbol, coin in COINS.items():
        try:
            update_coin(symbol, coin, now)
        except Exception:
            log.exception("Could not update %s", coin)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    while True:
        run_once(datetime.now(UTC))
        log.info("Round finished")
        time.sleep(PAUSE_SECONDS)


if __name__ == "__main__":
    main()
