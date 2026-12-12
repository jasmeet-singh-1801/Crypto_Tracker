import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router";

import { logoUrl } from "../api/coinpaprika";
import { coinInfoQuery, coinQuery, historyQuery, RANGES } from "../api/queries";
import { Change } from "../components/Change";
import { CoinForecast } from "../components/CoinForecast";
import { ErrorMessage } from "../components/ErrorMessage";
import { LinkIcon } from "../components/LinkIcon";
import { PriceChart } from "../components/PriceChart";
import { WatchButton } from "../components/WatchButton";
import { formatDate } from "../lib/dates";
import { formatAmount, formatShare } from "../lib/format";
import { useMoney } from "../lib/money";
import { riskStats } from "../lib/stats";
import type { Coin } from "../types";

function History({ coin }: { coin: Coin }) {
  const { currency, rate } = useMoney();
  const client = useQueryClient();
  const [days, setDays] = useState<number>(30);
  const { data, error, refetch } = useQuery(historyQuery(coin, days, client));

  const points = useMemo(
    () => data?.points.map((p) => ({ ...p, price: p.price * rate, volume: p.volume * rate })),
    [data, rate],
  );
  const stats = useMemo(() => data && riskStats(data.points), [data]);

  return (
    <section>
      <h2>Price history</h2>
      <div className="ranges" role="group" aria-label="Period">
        {RANGES.map((r) => (
          <button key={r.days} type="button" aria-pressed={r.days === days} onClick={() => setDays(r.days)}>
            {r.label}
          </button>
        ))}
      </div>
      {error && !data && <ErrorMessage error={error} onRetry={() => void refetch()} />}
      {!data && !error && (
        <p role="status" className="chart">
          Loading history…
        </p>
      )}
      {points && points.length === 0 && <p>No history is available for this period.</p>}
      {points && points.length > 0 && (
        <PriceChart
          points={points}
          currency={currency}
          hourly={days === 1}
          volumeNote={
            data?.source === "Binance"
              ? `Traded on Binance in each ${days === 1 ? "hour" : "day"}`
              : "Traded on all exchanges in the 24 hours before each point"
          }
        />
      )}
      {currency !== "USD" && (
        <p className="muted">History is recorded in US dollars and converted at the latest exchange rate.</p>
      )}

      {stats && (
        <>
          <h2>Risk over this period</h2>
          <dl className="stats">
            <div>
              <dt>Price change</dt>
              <dd>
                <Change percent={stats.change * 100} />
              </dd>
            </div>
            <div>
              <dt>Largest fall from a high</dt>
              <dd>{formatShare(stats.maxDrawdown)}</dd>
            </div>
            <div>
              <dt>Volatility, per year</dt>
              <dd>{formatShare(stats.volatility)}</dd>
            </div>
          </dl>
          <p className="muted">
            Calculated from {days === 1 ? "hourly" : "daily"} average prices in US dollars. Volatility is how much
            returns vary, scaled to one year. Averages smooth the price, so it is lower than with closing prices.
          </p>
        </>
      )}
    </section>
  );
}

export default function CoinPage() {
  const { id = "" } = useParams();
  const { price, compact } = useMoney();
  const client = useQueryClient();
  const { data: coin, error, refetch } = useQuery(coinQuery(id, client));
  const { data: info } = useQuery(coinInfoQuery(id));

  return (
    <>
      <p>
        <Link className="with-icon" to="/market">
          <LinkIcon kind="back" />
          All coins
        </Link>
      </p>
      {error && !coin && <ErrorMessage error={error} onRetry={() => void refetch()} />}
      {!coin && !error && <p role="status">Loading coin…</p>}
      {coin && (
        <>
          <h1 className="coin-title">
            <img src={logoUrl(coin.id)} alt="" width="48" height="48" />
            {coin.name} <small>{coin.symbol}</small>
            <WatchButton id={coin.id} name={coin.name} />
          </h1>
          <p className="price">
            {price(coin.price)} <Change percent={coin.change24h} /> <small>24 hours</small>
          </p>
          {info?.description && <p>{info.description}</p>}
          {info && info.links.length > 0 && (
            <ul className="links">
              {info.links.map((l) => (
                <li key={l.label}>
                  <a className="with-icon" href={l.url} rel="noreferrer">
                    <LinkIcon kind={l.kind} />
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
          <dl className="stats">
            <div>
              <dt>Rank</dt>
              <dd>{coin.rank}</dd>
            </div>
            <div>
              <dt>Market cap</dt>
              <dd>{compact(coin.marketCap)}</dd>
            </div>
            <div>
              <dt>Volume, 24 hours</dt>
              <dd>{compact(coin.volume24h)}</dd>
            </div>
            {coin.allTimeHigh && (
              <div>
                <dt>Highest price ever{coin.allTimeHighDate && `, ${formatDate(coin.allTimeHighDate)}`}</dt>
                <dd>
                  {price(coin.allTimeHigh)}{" "}
                  <small>
                    now <Change percent={(coin.price / coin.allTimeHigh - 1) * 100} />
                  </small>
                </dd>
              </div>
            )}
            {coin.totalSupply && (
              <div>
                <dt>Supply</dt>
                <dd>
                  {formatAmount(coin.totalSupply)} {coin.symbol}
                </dd>
              </div>
            )}
            {coin.maxSupply && (
              <div>
                <dt>Supply limit</dt>
                <dd>
                  {formatAmount(coin.maxSupply)} {coin.symbol}
                </dd>
              </div>
            )}
          </dl>
          <h2>7-day forecast</h2>
          <CoinForecast coin={coin} />
          <History key={coin.id} coin={coin} />
        </>
      )}
    </>
  );
}
