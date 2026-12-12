"""Would a more complex model give better ranges? Run as `python -m ml.compare`.

Compares inputs and methods on 2023 to 2025. Later dates are left out on purpose: they stay unused until a better
candidate is found, for one last test.
"""

from collections.abc import Callable
from datetime import UTC, datetime

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from ml.data import daily_prices, fetch_klines
from ml.model import FEATURES, HORIZON, QUANTILES, dataset, range_loss
from ml.train import TEST_START, TRAIN_COINS, UNSEEN_COINS

TEST_END = pd.Timestamp("2026-01-01")
HIGH_LOW_DAYS = (1, 7, 30)
HIGH_LOW = [f"high_low_{d}" for d in HIGH_LOW_DAYS]
BITCOIN = ["bitcoin_vol_7", "bitcoin_return_7"]

Predict = Callable[[pd.DataFrame], np.ndarray]
Fit = Callable[[pd.DataFrame], Predict]


def high_low_volatility(rows: list[list], index: pd.Index) -> pd.DataFrame:
    """Parkinson's estimate: the log of the volatility that a day's highest and lowest price suggest."""
    frame = pd.DataFrame(rows).iloc[:, [0, 2, 3]].astype(float)
    frame.columns = ["open_time", "high", "low"]
    frame.index = pd.to_datetime(frame.open_time, unit="ms")
    squared = np.log(frame.high / frame.low) ** 2 / (4 * np.log(2))
    squared = squared.reindex(index).where(lambda s: s > 0)
    return pd.DataFrame({f"high_low_{d}": np.log(squared.rolling(d).mean()) / 2 for d in HIGH_LOW_DAYS})


def load(symbol: str, coin: str, now: datetime) -> pd.DataFrame:
    rows = fetch_klines(symbol)
    price = daily_prices(rows, now)
    return dataset(price).join(high_low_volatility(rows, price.index)).assign(coin=coin)


def ridge(columns: list[str]) -> Fit:
    def fit(past: pd.DataFrame) -> Predict:
        model = make_pipeline(StandardScaler(), Ridge(alpha=1.0)).fit(past[columns], past.future_log_vol)
        return lambda table: model.predict(table[columns])

    return fit


def boosting(columns: list[str]) -> Fit:
    def fit(past: pd.DataFrame) -> Predict:
        model = HistGradientBoostingRegressor(
            max_iter=150, learning_rate=0.05, max_leaf_nodes=15, min_samples_leaf=200, random_state=0
        ).fit(past[columns], past.future_log_vol)
        return lambda table: model.predict(table[columns])

    return fit


CANDIDATES: dict[str, Fit] = {
    "Simple guess (last 30 days)": lambda past: lambda table: table.log_vol_30.to_numpy(),
    "Ridge (used)": ridge(FEATURES),
    "Ridge + daily high and low": ridge(FEATURES + HIGH_LOW),
    "Ridge + high and low + Bitcoin": ridge(FEATURES + HIGH_LOW + BITCOIN),
    "Gradient boosting": boosting(FEATURES),
    "Gradient boosting + high and low": boosting(FEATURES + HIGH_LOW),
}


def scores(fit: Fit, train: pd.DataFrame, test: pd.DataFrame) -> dict[str, float]:
    """Like walk_forward in ml/train.py: each quarter is forecast from targets complete before it began."""
    parts = []
    for start in pd.date_range(TEST_START, TEST_END, freq="QS", inclusive="left"):
        quarter = test[(test.index >= start) & (test.index < start + pd.DateOffset(months=3))]
        past = train[train.index < start - pd.Timedelta(days=HORIZON)]
        predict = fit(past)
        low, high = np.quantile(past.future_return / np.exp(predict(past)), QUANTILES)
        predicted = predict(quarter)
        vol = np.exp(predicted)
        parts.append(quarter.assign(predicted=predicted, low=low * vol, high=high * vol))
    result = pd.concat(parts)
    return {
        "inside": result.future_return.between(result.low, result.high).mean(),
        "vol_error": (result.future_log_vol - result.predicted).abs().mean(),
        "range_loss": range_loss(result.future_return, result.low, result.high).mean(),
        "correlation": result.future_log_vol.corr(result.predicted),
    }


def main() -> None:
    now = datetime.now(UTC)
    tables = {coin: load(symbol, coin, now) for symbol, coin in (TRAIN_COINS | UNSEEN_COINS).items()}
    bitcoin = tables["btc-bitcoin"][["log_vol_7", "return_7"]].set_axis(BITCOIN, axis=1)
    # Every candidate gets the same days.
    data = pd.concat([t.join(bitcoin).dropna() for t in tables.values()]).sort_index(kind="stable")
    seen = data.coin.isin(TRAIN_COINS.values())
    for name, test in {"Training coins": data[seen], "Coins never trained on": data[~seen]}.items():
        table = pd.DataFrame({label: scores(fit, data[seen], test) for label, fit in CANDIDATES.items()}).T
        for column in ("vol_error", "range_loss"):
            table[f"{column}_better_%"] = (1 - table[column] / table[column].iloc[0]) * 100
        print(f"\n{name}, {TEST_START.year} to {TEST_END.year - 1}\n{table.round(3).to_string()}")


if __name__ == "__main__":
    main()
