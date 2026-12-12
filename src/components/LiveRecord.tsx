import type { ForecastData } from "../api/forecast";
import { formatDate } from "../lib/dates";
import { formatPrice, formatShare } from "../lib/format";

/** How the server's own daily forecasts turned out. */
export function LiveRecord({
  live,
  nameOf,
}: {
  live: NonNullable<ForecastData["live"]>;
  nameOf: (id: string) => string;
}) {
  if (!live.since) return <p>The server has not saved a forecast yet.</p>;
  return (
    <>
      <p>
        Since {formatDate(live.since)} the server has saved {live.made} forecasts, each before its result was known.{" "}
        {live.finished === 0 ? (
          "The first results come 7 days after the first forecast."
        ) : (
          <>
            Of the {live.finished} with a result, <strong>{live.inside}</strong> were right (
            {formatShare(live.inside / live.finished, 0)}; the goal is 80%).
          </>
        )}
      </p>
      {live.recent.length > 0 && (
        <details>
          <summary>Show the latest results</summary>
          <div className="scroll">
            <table aria-label="Latest live results">
              <thead>
                <tr>
                  <th scope="col">Coin</th>
                  <th scope="col">For</th>
                  <th scope="col" className="number">
                    Range
                  </th>
                  <th scope="col" className="number">
                    Real price
                  </th>
                  <th scope="col">Result</th>
                </tr>
              </thead>
              <tbody>
                {live.recent.map((f) => (
                  <tr key={f.coin + f.day}>
                    <td>{nameOf(f.coin)}</td>
                    <td>{formatDate(f.target_day)}</td>
                    <td className="number">
                      {formatPrice(f.low, "USD")} to {formatPrice(f.high, "USD")}
                    </td>
                    <td className="number">{formatPrice(f.actual, "USD")}</td>
                    <td>{f.actual >= f.low && f.actual <= f.high ? "Inside" : "Outside"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </>
  );
}
