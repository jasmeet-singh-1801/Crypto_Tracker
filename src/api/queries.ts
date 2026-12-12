import { queryOptions, type QueryClient } from "@tanstack/react-query";

import { loadSaved, save } from "../lib/saved";
import type { Coin, History, MarketSummary } from "../types";
import { addWeeklyChanges, fetchBinanceHistory } from "./binance";
import { fetchCoinLoreCoins, fetchCoinLoreSummary } from "./coinlore";
import { fetchCoin, fetchCoinInfo, fetchMarketSummary, fetchPaprikaHistory, fetchTopCoins } from "./coinpaprika";
import { API, fetchForecastData, fetchServerStatus } from "./forecast";
import { ApiError, isNumber, isRecord } from "./http";
import { fetchRates } from "./rates";

const MINUTE = 60_000;

export const RANGES = [
  { days: 1, label: "24 hours" },
  { days: 30, label: "30 days" },
  { days: 90, label: "3 months" },
  { days: 365, label: "1 year" },
] as const;

/** If both sources fail, the first error is reported. */
async function withFallback<T>(first: () => Promise<T>, second: () => Promise<T>): Promise<T> {
  try {
    return await first();
  } catch (error) {
    return second().catch(() => {
      throw error;
    });
  }
}

const savedCoins = () =>
  loadSaved(
    "coins",
    (d): d is Coin[] =>
      Array.isArray(d) && d.length > 0 && d.every((c) => isRecord(c) && typeof c.id === "string" && isNumber(c.price)),
  );
const savedSummary = () =>
  loadSaved("summary", (d): d is MarketSummary => isRecord(d) && isNumber(d.marketCap) && isNumber(d.bitcoinShare));

export const topCoinsQuery = queryOptions({
  queryKey: ["coins"],
  queryFn: async ({ signal }) => {
    const coins = await withFallback(
      () => fetchTopCoins(signal),
      async () => {
        const list = await fetchCoinLoreCoins(signal);
        return addWeeklyChanges(list, signal).catch(() => list);
      },
    );
    save("coins", coins);
    return coins;
  },
  initialData: () => savedCoins()?.data,
  initialDataUpdatedAt: () => savedCoins()?.time,
  staleTime: 5 * MINUTE,
  refetchInterval: 5 * MINUTE,
});

/** Starts from the coin list when it is loaded, which saves one of the few requests CoinPaprika allows. */
export const coinQuery = (id: string, client: QueryClient) =>
  queryOptions({
    queryKey: ["coin", id],
    queryFn: ({ signal }) =>
      withFallback(
        () => fetchCoin(id, signal),
        async () => {
          const coin = (await fetchCoinLoreCoins(signal)).find((c) => c.id === id);
          if (!coin) throw new ApiError("This coin was not found.", 404);
          return coin;
        },
      ),
    staleTime: 5 * MINUTE,
    refetchInterval: 5 * MINUTE,
    initialData: () => (client.getQueryData(topCoinsQuery.queryKey) ?? savedCoins()?.data)?.find((c) => c.id === id),
    initialDataUpdatedAt: () => client.getQueryState(topCoinsQuery.queryKey)?.dataUpdatedAt ?? savedCoins()?.time,
  });

export const marketSummaryQuery = queryOptions({
  queryKey: ["summary"],
  queryFn: async ({ signal }) => {
    const summary = await withFallback(
      () => fetchMarketSummary(signal),
      () => fetchCoinLoreSummary(signal),
    );
    save("summary", summary);
    return summary;
  },
  initialData: () => savedSummary()?.data,
  initialDataUpdatedAt: () => savedSummary()?.time,
  staleTime: 15 * MINUTE,
});

export const coinInfoQuery = (id: string) =>
  queryOptions({
    queryKey: ["info", id],
    queryFn: ({ signal }) => fetchCoinInfo(id, signal),
    staleTime: Infinity,
  });

/** The server's model and live record. Use it with the bundled model as a replacement. */
export const forecastDataQuery = queryOptions({
  queryKey: ["forecast"],
  queryFn: ({ signal }) => fetchForecastData(signal),
  enabled: API !== undefined,
  staleTime: 60 * MINUTE,
});

export const serverStatusQuery = queryOptions({
  queryKey: ["status"],
  queryFn: ({ signal }) => fetchServerStatus(signal),
  enabled: API !== undefined,
  refetchInterval: MINUTE,
});

export const ratesQuery = queryOptions({
  queryKey: ["rates"],
  queryFn: ({ signal }) => fetchRates(signal),
  staleTime: 12 * 60 * MINUTE,
  gcTime: Infinity,
});

type HistoryCoin = Pick<Coin, "id" | "symbol" | "price">;
const historyStaleTime = (days: number) => (days === 1 ? 10 : 60) * MINUTE;

/** For lists that load many coins at once, which CoinPaprika's limit does not allow. */
export const binanceHistoryQuery = (coin: HistoryCoin, days: number) =>
  queryOptions({
    // The price only checks the answer; with it in the key, every price update would load the history again.
    queryKey: ["binance", coin.id, days],
    queryFn: ({ signal }) => fetchBinanceHistory(coin, days, signal),
    staleTime: historyStaleTime(days),
    retry: false,
  });

export const historyQuery = (coin: HistoryCoin, days: number, client: QueryClient) =>
  queryOptions({
    queryKey: ["history", coin.id, days],
    queryFn: async ({ signal }): Promise<History> => {
      try {
        return { source: "Binance", points: await client.fetchQuery(binanceHistoryQuery(coin, days)) };
      } catch {
        return { source: "CoinPaprika", points: await fetchPaprikaHistory(coin.id, days, signal) };
      }
    },
    staleTime: historyStaleTime(days),
  });
