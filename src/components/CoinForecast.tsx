import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";

import { bundledForecast } from "../api/forecast";
import { forecastDataQuery, historyQuery } from "../api/queries";
import { formatDay } from "../lib/dates";
import { FORECAST_HISTORY_DAYS, forecastCoin } from "../lib/forecast";
import { formatPercent } from "../lib/format";
import { useMoney } from "../lib/money";
import type { Coin } from "../types";
import { ErrorMessage } from "./ErrorMessage";

export function CoinForecast({ coin }: { coin: Coin }) {
  const { price } = useMoney();
  const client = useQueryClient();
  const { model } = useQuery(forecastDataQuery).data ?? bundledForecast;
  const { data, error, refetch, dataUpdatedAt } = useQuery(historyQuery(coin, FORECAST_HISTORY_DAYS, client));
  if (error && !data) return <ErrorMessage error={error} onRetry={() => void refetch()} />;
  if (!data) return <p role="status">Calculating…</p>;

  const result = forecastCoin(model, data.points, dataUpdatedAt);
  if ("unavailable" in result) return <p>No forecast for this coin. {result.unavailable}</p>;

  const { base, low, high, from, until, risk } = result.forecast;
  return (
    <>
      <dl className="stats">
        <div>
          <dt>Likely range on {formatDay(until)}</dt>
          <dd>
            {price(low)} to {price(high)}
          </dd>
        </div>
        <div>
          <dt>Compared with {formatDay(from)}</dt>
          <dd>
            {formatPercent((low / base - 1) * 100)} to {formatPercent((high / base - 1) * 100)}
          </dd>
        </div>
        <div>
          <dt>Expected movement</dt>
          <dd>{risk}</dd>
        </div>
      </dl>
      <p className="muted">
        The range is for that day's average price. It is meant to be right 8 times out of 10, so expect it to be wrong 2
        times out of 10. It does not say whether the price will rise or fall.{" "}
        <Link to="/forecast">How good is it?</Link>
      </p>
    </>
  );
}
