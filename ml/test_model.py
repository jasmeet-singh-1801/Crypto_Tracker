import io
import json
import os
import time
from datetime import UTC, datetime
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from ml import data
from ml.data import daily_prices
from ml.model import FEATURES, HORIZON, dataset, features, fit, predict, range_loss
from ml.train import movement_groups, problems, track_record, walk_forward

PARITY = json.loads((Path(__file__).parent / "parity.json").read_text())


def random_prices(days: int, vol: float = 0.03, seed: int = 0, start: str = "2022-01-01") -> pd.Series:
    steps = np.random.default_rng(seed).normal(0, vol, days)
    return pd.Series(100 * np.exp(np.cumsum(steps)), index=pd.date_range(start, periods=days))


def test_features_match_direct_formulas():
    price = random_prices(200)
    returns = np.diff(np.log(price.to_numpy()))
    last = features(price).iloc[-1]
    assert last.log_vol_7 == pytest.approx(np.log(np.sqrt(np.mean(returns[-7:] ** 2))))
    assert last.return_30 == pytest.approx(np.log(price.iloc[-1] / price.iloc[-31]))


def test_features_do_not_use_the_future():
    price = random_prices(200)
    changed = price.copy()
    changed.iloc[150:] *= 5
    pd.testing.assert_frame_equal(features(price).iloc[:150], features(changed).iloc[:150])


def test_targets_cover_exactly_the_next_days():
    price = random_prices(200)
    row = dataset(price).iloc[0]
    at = price.index.get_loc(row.name)
    assert row.future_return == pytest.approx(np.log(price.iloc[at + HORIZON] / price.iloc[at]))
    assert dataset(price).index.max() == price.index[-1 - HORIZON]


def test_range_holds_the_intended_share_on_new_random_data():
    model = fit(dataset(random_prices(3000, seed=1)))
    test = dataset(random_prices(3000, seed=2))
    forecast = predict(model, test)
    inside = test.future_return.between(forecast.low, forecast.high).mean()
    # Seven-day periods overlap, so 2900 days hold about 410 independent ones: standard error 2 points.
    assert inside == pytest.approx(0.8, abs=0.06)


def test_walk_forward_ignores_data_after_each_quarter_starts():
    train = dataset(random_prices(600)).assign(coin="a")
    changed = train.copy()
    late = changed.index >= pd.Timestamp("2023-01-01") - pd.Timedelta(days=HORIZON)
    changed.loc[late, ["future_return", "future_log_vol"]] = 9.0
    first = pd.Timestamp("2023-03-31")
    before, after = walk_forward(train, train)[["low", "high"]], walk_forward(changed, train)[["low", "high"]]
    pd.testing.assert_frame_equal(before.loc[:first], after.loc[:first])


def test_range_loss_prefers_the_narrower_of_two_correct_ranges():
    actual, zero = pd.Series([0.0]), pd.Series([0.0])
    assert range_loss(actual, zero - 1, zero + 1).item() < range_loss(actual, zero - 2, zero + 2).item()
    assert range_loss(actual, zero + 1, zero + 2).item() > range_loss(actual, zero - 1, zero + 2).item()


def test_daily_prices_drops_today_and_marks_missing_days():
    day = 86_400_000
    rows = [[d * day, 0, 0, 0, 0, volume, 0, d * 10.0] for d, volume in [(1, 2.0), (2, 0.0), (4, 4.0), (5, 5.0)]]
    price = daily_prices(rows, datetime(1970, 1, 6, 12, tzinfo=UTC))
    assert price.index.max() == pd.Timestamp("1970-01-05")
    assert price.iloc[0] == 5.0
    assert price.isna().tolist() == [False, True, True, False]


def test_downloads_again_after_the_utc_day_ends(tmp_path, monkeypatch):
    monkeypatch.setattr(data, "CACHE", tmp_path)
    monkeypatch.setattr(data.urllib.request, "urlopen", lambda *_, **__: io.BytesIO(b'[["new"]]'))
    path = tmp_path / "BTC.json"
    path.write_text('[["old"]]')
    assert data.fetch_klines("BTC") == [["old"]]
    yesterday = time.time() - 86_400
    os.utime(path, (yesterday, yesterday))
    assert data.fetch_klines("BTC") == [["new"]]


def test_movement_groups_compare_predicted_with_real_moves():
    vol = np.linspace(0.01, 0.1, 100)
    groups = movement_groups(pd.DataFrame({"vol": vol, "future_log_vol": np.log(vol * 2)}))
    assert len(groups) == 5
    assert groups[0]["predicted"] < groups[-1]["predicted"]
    assert all(g["real"] == pytest.approx(2 * g["predicted"]) for g in groups)


def test_publishing_rules():
    good = {"vol_error": 1, "simple_vol_error": 2, "range_loss": 1, "simple_range_loss": 2, "inside": 0.8}
    assert problems(good) == []
    for bad in ({"vol_error": 2}, {"range_loss": 3}, {"inside": 0.7}, {"inside": 0.9}):
        assert len(problems(good | bad)) == 1


def test_track_record_periods_do_not_overlap():
    data = dataset(random_prices(800)).assign(coin="a")
    days = pd.to_datetime([row[0] for row in track_record(walk_forward(data, data))["a"]])
    assert set(np.diff(days).astype("timedelta64[D]").astype(int)) == {HORIZON}


def test_parity_with_the_website():
    """The website's test checks the same file. The model in it is fixed, so retraining does not change it."""
    index = pd.date_range("2026-01-01", periods=len(PARITY["prices"]))
    table = features(pd.Series(PARITY["prices"], index=index)).iloc[[-1]]
    assert PARITY["model"]["features"] == FEATURES
    assert predict(PARITY["model"], table).iloc[0].to_dict() == pytest.approx(PARITY["expected"], rel=1e-12)
