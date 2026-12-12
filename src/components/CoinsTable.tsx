import { useState } from "react";
import { Link } from "react-router";

import { logoUrl } from "../api/coinpaprika";
import { pageCount, searchCoins, sortCoins, type Sort, type SortKey } from "../lib/coins";
import { useMoney } from "../lib/money";
import { usePreferences } from "../lib/preferences";
import type { Coin } from "../types";
import { Change } from "./Change";
import { Sparkline } from "./Sparkline";
import { WatchButton } from "./WatchButton";

const PAGE_SIZE = 20;
const COLUMNS: { key: SortKey; label: string; className?: string }[] = [
  { key: "rank", label: "Rank", className: "wide" },
  { key: "price", label: "Price" },
  { key: "change24h", label: "24h" },
  { key: "change7d", label: "7d", className: "wide" },
  { key: "marketCap", label: "Market cap", className: "wide" },
  { key: "volume24h", label: "Volume", className: "wide" },
];

export function CoinsTable({ coins }: { coins: Coin[] }) {
  const { watchlist } = usePreferences();
  const { price, compact } = useMoney();
  const [search, setSearch] = useState("");
  const [onlyWatched, setOnlyWatched] = useState(false);
  const [sort, setSort] = useState<Sort>({ key: "rank", descending: false });
  const [requestedPage, setPage] = useState(1);

  const candidates = onlyWatched ? coins.filter((c) => watchlist.includes(c.id)) : coins;
  const found = sortCoins(searchCoins(candidates, search), sort);
  const pages = pageCount(found.length, PAGE_SIZE);
  const page = Math.min(requestedPage, pages);
  const unlisted = watchlist.filter((id) => !coins.some((c) => c.id === id)).length;

  const sortBy = (key: SortKey) => {
    // A first click shows the most useful end: best rank, otherwise the largest value.
    setSort((s) => ({ key, descending: s.key === key ? !s.descending : key !== "rank" }));
    setPage(1);
  };

  return (
    <section aria-label="Coins">
      <div className="toolbar">
        <input
          type="search"
          aria-label="Search coins"
          placeholder="Search by name or symbol"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <label>
          <input
            type="checkbox"
            checked={onlyWatched}
            onChange={(e) => {
              setOnlyWatched(e.target.checked);
              setPage(1);
            }}
          />{" "}
          Watchlist only
        </label>
      </div>
      {onlyWatched && unlisted > 0 && (
        <p>
          {unlisted} of your watched coins {unlisted === 1 ? "is" : "are"} no longer in the top 100.
        </p>
      )}

      <table className="coins">
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">Watch</span>
            </th>
            <th scope="col">Coin</th>
            {COLUMNS.map(({ key, label, className }) => (
              <th
                key={key}
                scope="col"
                className={`number ${className ?? ""}`}
                aria-sort={sort.key === key ? (sort.descending ? "descending" : "ascending") : undefined}
              >
                <button type="button" onClick={() => sortBy(key)}>
                  {label}
                  <span aria-hidden="true">{sort.key === key ? (sort.descending ? " ↓" : " ↑") : ""}</span>
                </button>
              </th>
            ))}
            <th scope="col" className="wide">
              Last 7 days
            </th>
            <td />
          </tr>
        </thead>
        <tbody>
          {found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((c) => (
            <tr key={c.id}>
              <td>
                <WatchButton id={c.id} name={c.name} />
              </td>
              <th scope="row">
                <Link to={`/coins/${c.id}`}>
                  <img src={logoUrl(c.id)} alt="" width="28" height="28" loading="lazy" />
                  <span>
                    {c.name} <small>{c.symbol}</small>
                  </span>
                </Link>
              </th>
              <td className="number wide">{c.rank}</td>
              <td className="number">{price(c.price)}</td>
              <td className="number">
                <Change percent={c.change24h} />
              </td>
              <td className="number wide">{c.change7d === null ? "–" : <Change percent={c.change7d} />}</td>
              <td className="number wide">{compact(c.marketCap)}</td>
              <td className="number wide">{compact(c.volume24h)}</td>
              <td className="wide">
                <Sparkline coin={c} />
              </td>
              <td className="chevron" aria-hidden="true">
                ›
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {found.length === 0 && (
        <p>
          {onlyWatched && watchlist.length === 0
            ? "Your watchlist is empty. Use the star next to a coin to add it."
            : "No coins match."}
        </p>
      )}

      <nav className="pager" aria-label="Table pages">
        <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>
          Previous
        </button>
        <span aria-live="polite">
          Page {page} of {pages}
        </span>
        <button type="button" disabled={page === pages} onClick={() => setPage(page + 1)}>
          Next
        </button>
      </nav>
    </section>
  );
}
