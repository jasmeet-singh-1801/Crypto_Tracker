import { Link } from "react-router";

import { logoUrl } from "../api/coinpaprika";
import { movers } from "../lib/coins";
import type { Coin } from "../types";
import { Change } from "./Change";

function MoverList({ title, coins }: { title: string; coins: Coin[] }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {coins.length === 0 ? (
        <p>None in the last 24 hours.</p>
      ) : (
        <ol>
          {coins.map((c) => (
            <li key={c.id}>
              <Link to={`/coins/${c.id}`}>
                <img src={logoUrl(c.id)} alt="" width="24" height="24" />
                {c.name}
              </Link>
              <Change percent={c.change24h} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function Movers({ coins }: { coins: Coin[] }) {
  const { up, down } = movers(coins, 3);
  return (
    <div className="movers">
      <MoverList title="Biggest rises, 24 hours" coins={up} />
      <MoverList title="Biggest falls, 24 hours" coins={down} />
    </div>
  );
}
