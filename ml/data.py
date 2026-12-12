"""Daily average prices from Binance Vision (CC BY-NC-SA 4.0, see LICENSE.md)."""

import json
import os
import urllib.request
from datetime import UTC, datetime
from pathlib import Path

import numpy as np
import pandas as pd

URL = "https://data-api.binance.vision/api/v3/klines?symbol={}USDT&interval=1d&limit=1000&startTime={}"
START = int(datetime(2020, 1, 1, tzinfo=UTC).timestamp() * 1000)
CACHE = Path(os.environ.get("ML_CACHE", Path(__file__).parent / ".cache"))


def fetch_klines(symbol: str) -> list[list]:
    """All daily candles since START, kept on disk until the UTC day ends."""
    path = CACHE / f"{symbol}.json"
    # A file from an earlier day ends with an unfinished candle, which would now pass for a finished one.
    if path.exists() and datetime.fromtimestamp(path.stat().st_mtime, UTC).date() == datetime.now(UTC).date():
        return json.loads(path.read_text())
    rows: list[list] = []
    start = START
    while True:
        with urllib.request.urlopen(URL.format(symbol, start), timeout=30) as response:
            batch = json.load(response)
        rows += batch
        if len(batch) < 1000:
            break
        start = batch[-1][0] + 1
    CACHE.mkdir(parents=True, exist_ok=True)
    # Renaming is atomic, so a stopped download cannot leave half a file.
    part = path.with_suffix(".part")
    part.write_text(json.dumps(rows))
    part.replace(path)
    return rows


def daily_prices(rows: list[list], now: datetime) -> pd.Series:
    """Volume-weighted average price of each finished UTC day.

    CoinPaprika, which the website uses, reports daily averages. Closing prices would not match: they vary
    about a quarter more from day to day.
    """
    frame = pd.DataFrame(rows).iloc[:, [0, 5, 7]].astype(float)
    frame.columns = ["open_time", "volume", "quote_volume"]
    price = frame.quote_volume / frame.volume.replace(0, np.nan)
    price.index = pd.to_datetime(frame.open_time, unit="ms")
    today = pd.Timestamp(now).tz_convert(None).normalize()
    return price[price.index < today].asfreq("D")
