import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";

import { historyQuery, RANGES, topCoinsQuery } from "../api/queries";
import { Change } from "../components/Change";
import { SERIES } from "../components/chartTheme";
import { CompareChart } from "../components/CompareChart";
import { ErrorMessage } from "../components/ErrorMessage";
import { alignPrices, returnCorrelation } from "../lib/compare";
import { formatShare } from "../lib/format";
import { riskStats } from "../lib/stats";

const DEFAULT_COINS = "btc-bitcoin,eth-ethereum";
const PERIODS = RANGES.filter((r) => r.days !== 1);

/** The choice is kept in the address, so a comparison can be shared. An empty place keeps the others' colours. */
export default function ComparePage() {
  const [params, setParams] = useSearchParams();
  const chosen = (params.get("coins") ?? DEFAULT_COINS).split(",");
  const slots = SERIES.map((_, i) => (chosen.indexOf(chosen[i] ?? "") === i ? chosen[i]! : ""));
  const days = PERIODS.find((r) => String(r.days) === params.get("days"))?.days ?? 90;

  const { data: coins, error: coinsError, refetch: refetchCoins } = useQuery(topCoinsQuery);
  const client = useQueryClient();
  const used = slots.flatMap((id, i) => {
    const coin = coins?.find((c) => c.id === id);
    return coin ? [{ id, coin, name: coin.name, color: SERIES[i]! }] : [];
  });
  const unknown = coins ? slots.filter((id) => id && !coins.some((c) => c.id === id)) : [];
  const histories = useQueries({ queries: used.map(({ coin }) => historyQuery(coin, days, client)) });
  const failed = histories.find((h) => h.error && !h.data);
  const loaded = histories.flatMap((h) => (h.data ? [h.data.points] : []));
  const rows = loaded.length === used.length ? alignPrices(loaded) : [];

  const update = (nextSlots: string[], nextDays: number) =>
    setParams({ coins: nextSlots.join(","), days: String(nextDays) }, { replace: true });

  return (
    <>
      <h1>Compare coins</h1>
      {coinsError && !coins && <ErrorMessage error={coinsError} onRetry={() => void refetchCoins()} />}
      <div className="toolbar">
        {slots.map((id, i) => (
          <label key={SERIES[i]}>
            <span className="swatch" style={{ background: SERIES[i] }} /> Coin {i + 1}{" "}
            <select
              value={id}
              onChange={(e) =>
                update(
                  slots.map((s, k) => (k === i ? e.target.value : s)),
                  days,
                )
              }
            >
              <option value="">None</option>
              {unknown.includes(id) && <option value={id}>{id}</option>}
              {coins
                ?.filter((c) => c.id === id || !slots.includes(c.id))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </label>
        ))}
      </div>
      <div className="ranges" role="group" aria-label="Period">
        {PERIODS.map((r) => (
          <button key={r.days} type="button" aria-pressed={r.days === days} onClick={() => update(slots, r.days)}>
            {r.label}
          </button>
        ))}
      </div>

      {unknown.length > 0 && <p>Not in the top 100: {unknown.join(", ")}.</p>}
      {!coins && !coinsError && <p role="status">Loading coins…</p>}
      {coins && used.length === 0 && <p>Choose at least one coin.</p>}
      {failed?.error && <ErrorMessage error={failed.error} onRetry={() => void failed.refetch()} />}
      {!failed && used.length > 0 && loaded.length < used.length && <p role="status">Loading history…</p>}
      {used.length > 0 && loaded.length === used.length && rows.length < 2 && (
        <p>These coins have no common price history in this period.</p>
      )}

      {rows.length >= 2 && (
        <>
          <h2>Value of $100 invested at the start</h2>
          <CompareChart rows={rows} series={used} />

          <h2>Return and risk</h2>
          <div className="scroll">
            <table aria-label="Return and risk">
              <thead>
                <tr>
                  <th scope="col">Coin</th>
                  <th scope="col" className="number">
                    Price change
                  </th>
                  <th scope="col" className="number">
                    Largest fall from a high
                  </th>
                  <th scope="col" className="number">
                    Volatility, per year
                  </th>
                </tr>
              </thead>
              <tbody>
                {used.map((s, i) => {
                  const stats = riskStats(rows.map((r) => ({ time: r.time, price: r.prices[i]! })));
                  return (
                    <tr key={s.id}>
                      <th scope="row">
                        <span className="swatch" style={{ background: s.color }} /> {s.name}
                      </th>
                      <td className="number">{stats ? <Change percent={stats.change * 100} /> : "–"}</td>
                      <td className="number">{stats ? formatShare(stats.maxDrawdown) : "–"}</td>
                      <td className="number">{stats ? formatShare(stats.volatility) : "–"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {used.length > 1 && (
            <>
              <h2>Do they move together?</h2>
              <div className="scroll">
                <table aria-label="Correlation">
                  <thead>
                    <tr>
                      <td />
                      {used.map((s) => (
                        <th key={s.id} scope="col" className="number">
                          {s.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {used.map((a, i) => (
                      <tr key={a.id}>
                        <th scope="row">{a.name}</th>
                        {used.map((b, k) => (
                          <td key={b.id} className="number">
                            {i === k
                              ? "–"
                              : (returnCorrelation(
                                  rows.map((r) => r.prices[i]!),
                                  rows.map((r) => r.prices[k]!),
                                )?.toFixed(2) ?? "–")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted">
                Correlation of daily moves: 1 means always together, 0 no relation, −1 always opposite.
              </p>
            </>
          )}
          <p className="muted">Calculated from daily average prices in US dollars.</p>
        </>
      )}
    </>
  );
}
