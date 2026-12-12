"""Forecast of the range a coin's daily average price will be in after HORIZON days.

1. A ridge regression predicts the log of the daily volatility over the next HORIZON days.
2. The range is the last price times exp(q * volatility), where q are the 10% and 90% quantiles of
   (return / predicted volatility) in the training data.

src/lib/forecast.ts repeats `features` and `predict`; parity.json checks that both give the same result.
"""

import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler

HORIZON = 7
QUANTILES = (0.1, 0.9)
FEATURES = ["log_vol_7", "log_vol_30", "log_vol_90", "return_7", "return_30"]


def rms(returns: pd.Series, days: int) -> pd.Series:
    """Daily volatility as root mean square: over a few days the mean return is too noisy to subtract."""
    return np.sqrt((returns**2).rolling(days).mean())


def features(price: pd.Series) -> pd.DataFrame:
    returns = np.log(price).diff()
    table = {f"log_vol_{d}": np.log(rms(returns, d)) for d in (7, 30, 90)}
    table |= {f"return_{d}": returns.rolling(d).sum() for d in (7, 30)}
    return pd.DataFrame(table)[FEATURES]


def dataset(price: pd.Series) -> pd.DataFrame:
    """Features with both targets. Rows without a complete past or future are dropped."""
    returns = np.log(price).diff()
    table = features(price)
    table["future_return"] = returns.rolling(HORIZON).sum().shift(-HORIZON)
    table["future_log_vol"] = np.log(rms(returns, HORIZON)).shift(-HORIZON)
    return table.replace([np.inf, -np.inf], np.nan).dropna()


def fit(train: pd.DataFrame) -> dict:
    scaler = StandardScaler().fit(train[FEATURES])
    ridge = Ridge(alpha=1.0).fit(scaler.transform(train[FEATURES]), train.future_log_vol)
    weights = ridge.coef_ / scaler.scale_
    log_vol = float(ridge.intercept_ - weights @ scaler.mean_) + train[FEATURES].to_numpy() @ weights
    low, high = np.quantile(train.future_return / np.exp(log_vol), QUANTILES)
    return {
        "features": FEATURES,
        "weights": weights.tolist(),
        "intercept": float(ridge.intercept_ - weights @ scaler.mean_),
        "low": float(low),
        "high": float(high),
        # Thirds of the predicted volatility: the limits between low, medium and high risk.
        "risk_limits": np.exp(np.quantile(log_vol, [1 / 3, 2 / 3])).tolist(),
        # Outside these monthly volatilities the model has no experience, for example with stablecoins.
        "vol_30_limits": np.exp(np.quantile(train.log_vol_30, [0.001, 0.999])).tolist(),
    }


def predict(model: dict, table: pd.DataFrame) -> pd.DataFrame:
    """Predicted daily volatility and the range as log returns."""
    vol = np.exp(model["intercept"] + table[model["features"]].to_numpy() @ np.array(model["weights"]))
    return pd.DataFrame({"vol": vol, "low": model["low"] * vol, "high": model["high"] * vol}, index=table.index)


def fit_baseline(train: pd.DataFrame) -> tuple[float, float]:
    """The simple guess: next week is as volatile as the last 30 days."""
    low, high = np.quantile(train.future_return / np.exp(train.log_vol_30), QUANTILES)
    return float(low), float(high)


def range_loss(actual: pd.Series, low: pd.Series, high: pd.Series) -> pd.Series:
    """Sum of the two quantile losses. It rewards narrow ranges and punishes misses; lower is better."""

    def quantile_loss(forecast: pd.Series, q: float) -> np.ndarray:
        return np.maximum(q * (actual - forecast), (q - 1) * (actual - forecast))

    return quantile_loss(low, QUANTILES[0]) + quantile_loss(high, QUANTILES[1])
