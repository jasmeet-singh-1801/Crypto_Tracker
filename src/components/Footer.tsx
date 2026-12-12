import { Link } from "react-router";

import { LinkIcon } from "./LinkIcon";
import { Logo } from "./Logo";

const SOURCES = [
  { name: "Powered by CoinPaprika", url: "https://coinpaprika.com", use: "prices", icon: "coins" },
  { name: "CoinLore", url: "https://www.coinlore.com", use: "backup prices", icon: "coins" },
  { name: "Binance Vision", url: "https://data.binance.vision", use: "history", icon: "binance" },
  { name: "Frankfurter", url: "https://frankfurter.dev", use: "exchange rates", icon: "compare" },
] as const;

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-columns">
        <section>
          <Link to="/" className="logo">
            <Logo />
            Crypto Tracker
          </Link>
          <p>Prices, comparisons and 7-day price ranges for the 100 largest cryptocurrencies.</p>
        </section>
        <nav aria-labelledby="footer-pages">
          <h2 id="footer-pages">Pages</h2>
          <ul>
            <li>
              <Link className="with-icon" to="/">
                <LinkIcon kind="home" />
                Welcome
              </Link>
            </li>
            <li>
              <Link className="with-icon" to="/market">
                <LinkIcon kind="market" />
                Market
              </Link>
            </li>
            <li>
              <Link className="with-icon" to="/compare">
                <LinkIcon kind="compare" />
                Compare
              </Link>
            </li>
            <li>
              <Link className="with-icon" to="/forecast">
                <LinkIcon kind="forecast" />
                Forecast
              </Link>
            </li>
          </ul>
        </nav>
        <section>
          <h2>Data</h2>
          <ul>
            {SOURCES.map((s) => (
              <li key={s.name}>
                <a className="with-icon" href={s.url}>
                  <LinkIcon kind={s.icon} />
                  {s.name}
                </a>{" "}
                <small>{s.use}</small>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2>Project</h2>
          <ul>
            <li>
              <a className="with-icon" href="https://github.com/jasmeet-singh-1801/Crypto_Tracker">
                <LinkIcon kind="github" />
                Code on GitHub
              </a>
            </li>
            <li>
              <a className="with-icon" href="https://creativecommons.org/licenses/by-nc-sa/4.0/">
                <LinkIcon kind="creativeCommons" />
                Binance data licence
              </a>{" "}
              <small>CC BY-NC-SA 4.0</small>
            </li>
          </ul>
        </section>
      </div>
      <p className="footer-note">
        For information only, not financial advice. Not connected to or endorsed by any of the data sources.
      </p>
    </footer>
  );
}
