import { Link } from "react-router";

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
          <Link to="/" className="logo">Crypto Tracker</Link>
          <p>Prices, comparisons and 7-day price ranges for the 100 largest cryptocurrencies.</p>
        </section>
        <nav aria-labelledby="footer-pages">
          <h2 id="footer-pages">Pages</h2>
          <ul>
            <li><Link to="/">Welcome</Link></li>
            <li><Link to="/market">Market</Link></li>
            <li><Link to="/compare">Compare</Link></li>
            <li><Link to="/forecast">Forecast</Link></li>
          </ul>
        </nav>
        <section>
          <h2>Data</h2>
          <ul>{SOURCES.map((s) => <li key={s.name}><a href={s.url}>{s.name}</a> <small>{s.use}</small></li>)}</ul>
        </section>
        <section>
          <h2>Project</h2>
          <ul>
            <li><a href="https://github.com/jasmeet-singh-1801/Crypto_Tracker">Source code</a></li>
            <li><a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">Binance data licence</a> <small>CC BY-NC-SA 4.0</small></li>
          </ul>
        </section>
      </div>
      <p className="footer-note">
        For information only, not financial advice. Not connected to or endorsed by any of the data sources.
      </p>
    </footer>
  );
}
