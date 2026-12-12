"""Test the forecast on later dates and on unseen coins, then train the final model.

Run as `python -m ml.train` it writes model.json, report.json and track-record.json for the website. It exits with
an error and writes nothing when the model does not beat the simple guess. server/worker.py calls `train` instead.
"""

import json
import sys
from datetime import UTC, datetime
from pathlib import Path

import numpy as np
import pandas as pd

from ml.data import daily_prices, fetch_klines
from ml.model import HORIZON, dataset, fit, fit_baseline, predict, range_loss

OUT = Path(__file__).parent.parent / "src" / "data"
TEST_START = pd.Timestamp("2023-01-01")
TRACK_WEEKS = 52
GROUPS = 5
# Raise it when the website needs new values in the files: the website then ignores older models from the server.
REPORT_FORMAT = 2

# Binance symbol -> CoinPaprika id. The choice is made from today's large coins, so coins that failed are
# missing and real-world results for small coins can be worse.
TRAIN_COINS = {
    "BTC": "btc-bitcoin", "ETH": "eth-ethereum", "BNB": "bnb-binance-coin", "XRP": "xrp-xrp",
    "SOL": "sol-solana", "ADA": "ada-cardano", "DOGE": "doge-dogecoin", "TRX": "trx-tron",
    "LINK": "link-chainlink", "LTC": "ltc-litecoin", "AVAX": "avax-avalanche", "DOT": "dot-polkadot",
    "BCH": "bch-bitcoin-cash", "AAVE": "aave-new", "NEAR": "near-near-protocol", "ALGO": "algo-algorand",
}  # fmt: skip
# Never used for training, to see how the model does on other coins.
UNSEEN_COINS = {
    "XLM": "xlm-stellar", "UNI": "uni-uniswap", "ZEC": "zec-zcash", "SUI": "sui-sui",
    "HBAR": "hbar-hedera-hashgraph", "PEPE": "pepe-pepe",
}  # fmt: skip


class ModelRejected(Exception):
    """The new model is not good enough to publish."""


def walk_forward(train: pd.DataFrame, test: pd.DataFrame) -> pd.DataFrame:
    """Forecast each quarter with a model fitted only on targets that were complete before it began."""
    parts = []
    for start in pd.date_range(TEST_START, test.index.max(), freq="QS"):
        quarter = test[(test.index >= start) & (test.index < start + pd.DateOffset(months=3))]
        past = train[train.index < start - pd.Timedelta(days=HORIZON)]
        low, high = fit_baseline(past)
        vol_30 = np.exp(quarter.log_vol_30)
        simple = pd.DataFrame({"simple_low": low * vol_30, "simple_high": high * vol_30})
        parts.append(pd.concat([quarter, predict(fit(past), quarter), simple], axis=1).assign(quarter=start))
    return pd.concat(parts)


def movement_groups(result: pd.DataFrame) -> list[dict[str, float]]:
    """Forecasts sorted by predicted volatility, in equal groups: the average predicted and real volatility."""
    group = pd.qcut(result.vol, GROUPS, labels=False)
    real = np.exp(result.future_log_vol)
    return [
        {"predicted": float(result.vol[group == g].mean()), "real": float(real[group == g].mean())}
        for g in range(GROUPS)
    ]


def evaluate(result: pd.DataFrame) -> dict:
    actual = result.future_return
    loss = range_loss(actual, result.low, result.high)
    simple_loss = range_loss(actual, result.simple_low, result.simple_high)
    better = loss.groupby(result.quarter).mean() < simple_loss.groupby(result.quarter).mean()
    return {
        "forecasts": len(result),
        "coins": int(result.coin.nunique()),
        "from": str(result.index.min().date()),
        "to": str(result.index.max().date()),
        "inside": float(((actual >= result.low) & (actual <= result.high)).mean()),
        "simple_inside": float(((actual >= result.simple_low) & (actual <= result.simple_high)).mean()),
        "vol_error": float((result.future_log_vol - np.log(result.vol)).abs().mean()),
        "simple_vol_error": float((result.future_log_vol - result.log_vol_30).abs().mean()),
        "correlation": float(result.future_log_vol.corr(np.log(result.vol))),
        "simple_correlation": float(result.future_log_vol.corr(result.log_vol_30)),
        # Within each coin, which is harder: here it does not help that some coins always move more than others.
        "coin_correlation": float(
            np.mean([c.future_log_vol.corr(np.log(c.vol)) for _, c in result.groupby("coin")])
        ),
        "groups": movement_groups(result),
        "range_loss": float(loss.mean()),
        "simple_range_loss": float(simple_loss.mean()),
        "quarters": int(len(better)),
        "quarters_better": int(better.sum()),
    }


def problems(scores: dict) -> list[str]:
    """Reasons not to publish a model; empty when it is good enough."""
    found = []
    if scores["vol_error"] >= scores["simple_vol_error"]:
        found.append("volatility error is not below the simple guess")
    if scores["range_loss"] >= scores["simple_range_loss"]:
        found.append("range loss is not below the simple guess")
    if not 0.75 <= scores["inside"] <= 0.85:
        found.append(f"an 80% range held {scores['inside']:.1%} of the time")
    return found


def track_record(result: pd.DataFrame) -> dict[str, list]:
    """One forecast a week, so that periods do not overlap: [date, low, high, actual] in percent."""
    last = result.index.max()
    dates = [last - pd.Timedelta(days=HORIZON * k) for k in range(TRACK_WEEKS)]
    weekly = result[result.index.isin(dates)].sort_index()
    percent = (np.expm1(weekly[["low", "high", "future_return"]]) * 100).round(2)
    return {
        coin: [[str(day.date()), *row] for day, row in zip(rows.index, rows.to_numpy().tolist(), strict=True)]
        for coin, rows in percent.groupby(weekly.coin)
    }


def train(now: datetime) -> dict[str, dict]:
    """The content of the three files. Raises ModelRejected with the reasons."""

    def load(coins: dict[str, str]) -> pd.DataFrame:
        tables = [dataset(daily_prices(fetch_klines(s), now)).assign(coin=i) for s, i in coins.items()]
        return pd.concat(tables).sort_index(kind="stable")

    seen, unseen = load(TRAIN_COINS), load(UNSEEN_COINS)
    seen_result, unseen_result = walk_forward(seen, seen), walk_forward(seen, unseen)
    report = {
        "format": REPORT_FORMAT,
        "later_dates": evaluate(seen_result),
        "unseen_coins": evaluate(unseen_result),
    }

    failed = [f"{name}: {p}" for name in ("later_dates", "unseen_coins") for p in problems(report[name])]
    if failed:
        raise ModelRejected("; ".join(failed))

    model = fit(seen) | {"horizon": HORIZON, "trained_to": str(seen.index.max().date())}
    return {
        "model": model,
        "report": report,
        "track-record": track_record(pd.concat([seen_result, unseen_result])),
    }


def main() -> None:
    try:
        files = train(datetime.now(UTC))
    except ModelRejected as reasons:
        sys.exit(f"Model not published: {reasons}")
    print(json.dumps(files["report"], indent=2))
    OUT.mkdir(exist_ok=True)
    for name, content in files.items():
        (OUT / f"{name}.json").write_text(json.dumps(content, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
