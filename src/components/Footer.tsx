import { Link } from "react-router";

import { Logo } from "./Logo";

// GitHub's logo from Simple Icons.
const GITHUB =
  "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12";

const SOURCES = [
  { name: "Powered by CoinPaprika", url: "https://coinpaprika.com", use: "prices" },
  { name: "CoinLore", url: "https://www.coinlore.com", use: "backup prices" },
  { name: "Binance Vision", url: "https://data.binance.vision", use: "history" },
  { name: "Frankfurter", url: "https://frankfurter.dev", use: "exchange rates" },
];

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
              <Link to="/">Welcome</Link>
            </li>
            <li>
              <Link to="/market">Market</Link>
            </li>
            <li>
              <Link to="/compare">Compare</Link>
            </li>
            <li>
              <Link to="/forecast">Forecast</Link>
            </li>
          </ul>
        </nav>
        <section>
          <h2>Data</h2>
          <ul>
            {SOURCES.map((s) => (
              <li key={s.name}>
                <a href={s.url}>{s.name}</a> <small>{s.use}</small>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2>Project</h2>
          <ul>
            <li>
              <a className="github" href="https://github.com/jasmeet-singh-1801/Crypto_Tracker">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={GITHUB} />
                </svg>
                Code on GitHub
              </a>
            </li>
            <li>
              <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">Binance data licence</a>{" "}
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
