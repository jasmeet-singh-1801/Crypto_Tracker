import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";

import { bundledForecast } from "../api/forecast";
import { forecastDataQuery } from "../api/queries";
import { LinkIcon } from "../components/LinkIcon";
import { RecordStrip } from "../components/RecordStrip";
import { isInside, toPastForecasts } from "../lib/forecast";
import { formatShare } from "../lib/format";

const PAGES = [
  {
    to: "/market",
    icon: "market",
    name: "Market",
    text: "Prices, market value and 7-day charts for the 100 largest coins. Star the ones you follow.",
  },
  {
    to: "/compare",
    icon: "compare",
    name: "Compare",
    text: "Put up to four coins on one chart and see their return, risk and how closely they move together.",
  },
  {
    to: "/forecast",
    icon: "forecast",
    name: "Forecast",
    text: "The likely 7-day range for each coin, with the test results and a year of past hits and misses.",
  },
] as const;

export default function WelcomePage() {
  const { report, records } = useQuery(forecastDataQuery).data ?? bundledForecast;
  const bitcoin = toPastForecasts(records["btc-bitcoin"]);
  const hits = bitcoin.filter(isInside).length;
  const { later_dates: later, unseen_coins: unseen } = report;

  return (
    <>
      <section className="hero">
        <h1>How far could crypto prices move this week?</h1>
        <p>
          Crypto Tracker gives a likely 7-day price range for {Object.keys(records).length} coins, and shows how often
          its past ranges were right.
        </p>
        <p className="actions">
          <Link to="/forecast" className="button primary with-icon">
            <LinkIcon kind="forecast" />
            See the forecasts
          </Link>
          <Link to="/market" className="button with-icon">
            <LinkIcon kind="market" />
            Open the market
          </Link>
        </p>
      </section>

      <figure className="record">
        <RecordStrip forecasts={bitcoin} />
        <figcaption>
          The last {bitcoin.length} weekly test forecasts for Bitcoin. The real price ended inside the blue range{" "}
          <strong>{hits} times</strong> (round dots) and outside it <strong>{bitcoin.length - hits} times</strong> (red
          triangles).
        </figcaption>
      </figure>

      <section>
        <h2>What you can do here</h2>
        <ul className="cards">
          {PAGES.map((p) => (
            <li key={p.to} className="panel">
              <h3>
                <Link className="with-icon" to={p.to}>
                  <LinkIcon kind={p.icon} />
                  {p.name}
                </Link>
              </h3>
              <p>{p.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>How the forecast works</h2>
        <p>
          A machine learning model looks at how much a price moved in the last 7, 30 and 90 days, and estimates how much
          it will move in the next 7. In {(later.forecasts + unseen.forecasts).toLocaleString("en-US")} tests on later
          dates, the real price ended inside the range {formatShare(later.inside, 0)} of the time for coins the model
          knew, and {formatShare(unseen.inside, 0)} for coins it had never seen. The goal is 80%.
        </p>
        <p>
          It does not say whether a price will rise or fall. That was tested too, and it was no better than guessing.
          This is not financial advice.
        </p>
      </section>
    </>
  );
}
