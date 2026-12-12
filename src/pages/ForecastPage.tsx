import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";

import { logoUrl } from "../api/coinpaprika";
import { bundledForecast, type ForecastData } from "../api/forecast";
import { binanceHistoryQuery, forecastDataQuery, topCoinsQuery } from "../api/queries";
import { ErrorMessage } from "../components/ErrorMessage";
import { LiveRecord } from "../components/LiveRecord";
import { ModelStatus } from "../components/ModelStatus";
import { MovementChart } from "../components/MovementChart";
import { TrackRecord } from "../components/TrackRecord";
import { formatDate } from "../lib/dates";
import { FORECAST_HISTORY_DAYS, forecastCoin, toPastForecasts } from "../lib/forecast";
import { formatPercent, formatShare } from "../lib/format";
import { useMoney } from "../lib/money";
import type { Coin } from "../types";

const improvement = (value: number, simple: number) => `${formatShare(1 - value / simple)} lower`;

function ForecastRow({ coin, model }: { coin: Coin; model: ForecastData["model"] }) {
  const { price } = useMoney();
  const { data, error, dataUpdatedAt } = useQuery(binanceHistoryQuery(coin, FORECAST_HISTORY_DAYS));
  const result = data && forecastCoin(model, data, dataUpdatedAt);
  const forecast = result && "forecast" in result ? result.forecast : undefined;
  return (
    <tr>
      <th scope="row">
        <Link to={`/coins/${coin.id}`}>
          <img src={logoUrl(coin.id)} alt="" width="28" height="28" />
          {coin.name}
        </Link>
      </th>
      {forecast ? (
        <>
          <td className="number">
            {price(forecast.low)} to {price(forecast.high)}
          </td>
          <td className="number wide">
            {formatPercent((forecast.low / forecast.base - 1) * 100)} to{" "}
            {formatPercent((forecast.high / forecast.base - 1) * 100)}
          </td>
          <td>{forecast.risk}</td>
        </>
      ) : (
        <td colSpan={3}>
          {result && "unavailable" in result
            ? result.unavailable
            : error
              ? "Could not load the price history."
              : "Calculating…"}
        </td>
      )}
    </tr>
  );
}

export default function ForecastPage() {
  const { data, error, refetch } = useQuery(topCoinsQuery);
  const { model, report, records, live } = useQuery(forecastDataQuery).data ?? bundledForecast;
  const [selected, setSelected] = useState("btc-bitcoin");
  const coins = data?.filter((c) => c.id in records) ?? [];
  const nameOf = (id: string) => data?.find((c) => c.id === id)?.name ?? id;
  const past = toPastForecasts(records[selected]);
  const { later_dates: later, unseen_coins: unseen } = report;

  return (
    <>
      <h1>7-day price ranges</h1>
      <p>
        A machine learning model estimates how far each price may move in a week. Each range is for the average price on
        one day, 7 days after the last finished day; the price can leave it before then. It should be right 8 times out
        of 10. It cannot tell whether a price will rise or fall, and this is not financial advice.
      </p>

      {error && !data && <ErrorMessage error={error} onRetry={() => void refetch()} />}
      {!data && !error && <p role="status">Loading coins…</p>}
      {data && (
        <table className="coins">
          <thead>
            <tr>
              <th scope="col">Coin</th>
              <th scope="col" className="number">
                Likely range
              </th>
              <th scope="col" className="number wide">
                Change
              </th>
              <th scope="col">Expected movement</th>
            </tr>
          </thead>
          <tbody>
            {coins.map((c) => (
              <ForecastRow key={c.id} coin={c} model={model} />
            ))}
          </tbody>
        </table>
      )}

      {live && (
        <>
          <h2>Live results</h2>
          <LiveRecord live={live} nameOf={nameOf} />
        </>
      )}

      <h2>Model status</h2>
      <ModelStatus trainedTo={model.trained_to} />

      <h2>Past forecasts</h2>
      <p>
        <label>
          Coin{" "}
          <select value={selected} onChange={(e) => setSelected(e.target.value)}>
            {Object.keys(records).map((id) => (
              <option key={id} value={id}>
                {nameOf(id)}
              </option>
            ))}
          </select>
        </label>
      </p>
      <TrackRecord name={nameOf(selected)} forecasts={past} />
      <p className="muted">These come from a test: each forecast was made by a model trained only on earlier data.</p>

      <h2>Does it know when prices will move more?</h2>
      <p>
        All {later.forecasts.toLocaleString("en-US")} test forecasts, sorted from the calmest to the wildest prediction.
        Each pair compares the predicted daily movement with the real one in the next 7 days.
      </p>
      <MovementChart groups={later.groups} />
      <p className="muted">
        Higher predictions were followed by larger real moves. The real average is a little higher, because a few weeks
        move far more than usual. The width of the ranges allows for that.
      </p>

      <h2>How good is it?</h2>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Test</th>
              <th scope="col" className="number">
                Later dates
              </th>
              <th scope="col" className="number">
                Coins it never saw
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Share of real prices inside the range (goal: 80%)</th>
              <td className="number">{formatShare(later.inside)}</td>
              <td className="number">{formatShare(unseen.inside)}</td>
            </tr>
            <tr>
              <th scope="row">Error in the size of moves, against the simple guess</th>
              <td className="number">{improvement(later.vol_error, later.simple_vol_error)}</td>
              <td className="number">{improvement(unseen.vol_error, unseen.simple_vol_error)}</td>
            </tr>
            <tr>
              <th scope="row">Error of the range, against the simple guess</th>
              <td className="number">{improvement(later.range_loss, later.simple_range_loss)}</td>
              <td className="number">{improvement(unseen.range_loss, unseen.simple_range_loss)}</td>
            </tr>
            <tr>
              <th scope="row">Correlation of predicted and real movement (simple guess)</th>
              <td className="number">
                {later.correlation.toFixed(2)} ({later.simple_correlation.toFixed(2)})
              </td>
              <td className="number">
                {unseen.correlation.toFixed(2)} ({unseen.simple_correlation.toFixed(2)})
              </td>
            </tr>
            <tr>
              <th scope="row">The same within one coin, on average</th>
              <td className="number">{later.coin_correlation.toFixed(2)}</td>
              <td className="number">{unseen.coin_correlation.toFixed(2)}</td>
            </tr>
            <tr>
              <th scope="row">Coins in the test</th>
              <td className="number">{later.coins}</td>
              <td className="number">{unseen.coins}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        The simple guess is that next week will be as restless as the last 30 days. The test covers{" "}
        {formatDate(later.from)} to {formatDate(later.to)}. A correlation of 1 would be a perfect match and 0 no
        relation. The model was last trained on data up to {formatDate(model.trained_to)}.
      </p>
      <p className="muted">
        Trained on data from <a href="https://data.binance.vision">Binance Vision</a>. The model and the past forecasts
        are available under <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>.
      </p>
    </>
  );
}
