import { useQuery } from "@tanstack/react-query";

import { marketSummaryQuery } from "../api/queries";
import { useMoney } from "../lib/money";
import { Change } from "./Change";

/** Shown only when available: the coin table is useful without it. */
export function MarketSummary() {
  const { data } = useQuery(marketSummaryQuery);
  const { compact } = useMoney();
  if (!data) return null;
  return (
    <dl className="stats">
      <div>
        <dt>Whole market</dt>
        <dd>
          {compact(data.marketCap)}{" "}
          <small>
            <Change percent={data.marketCapChange24h} /> 24 hours
          </small>
        </dd>
      </div>
      <div>
        <dt>Volume, 24 hours</dt>
        <dd>{compact(data.volume24h)}</dd>
      </div>
      <div>
        <dt>Bitcoin's share</dt>
        <dd>{data.bitcoinShare.toFixed(1)}%</dd>
      </div>
    </dl>
  );
}
