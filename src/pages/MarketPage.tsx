import { useQuery } from "@tanstack/react-query";

import { topCoinsQuery } from "../api/queries";
import { CoinsTable } from "../components/CoinsTable";
import { ErrorMessage } from "../components/ErrorMessage";
import { MarketSummary } from "../components/MarketSummary";
import { Movers } from "../components/Movers";

export function MarketPage() {
  const { data, error, refetch, dataUpdatedAt } = useQuery(topCoinsQuery);
  const updated = new Date(dataUpdatedAt).toLocaleTimeString("en-IN", { timeStyle: "short" });
  return (
    <>
      <h1>Top 100 cryptocurrencies</h1>
      {error && <ErrorMessage error={error} onRetry={() => void refetch()} />}
      {!data && !error && <p role="status">Loading prices…</p>}
      {data && (
        <>
          <p className="muted">
            Updated {updated}. Changes are measured in US dollars.
            {data[0]?.source === "CoinLore" &&
              " CoinPaprika is not available right now, so these prices are from CoinLore."}
          </p>
          <MarketSummary />
          <Movers coins={data} />
          <CoinsTable coins={data} />
        </>
      )}
    </>
  );
}
