/**
 * CoinPaprika (https://docs.coinpaprika.com): coin list, details and, for coins that Binance does not trade,
 * price history. Free for personal, non-commercial use without a key, but each visitor gets only about 60
 * requests an hour. Never call it once per table row.
 */
import type { Coin, CoinInfo, MarketSummary, PricePoint } from "../types";
import { ApiError, getJson, isNumber, isRecord, NO_DATA } from "./http";

const BASE = "https://api.coinpaprika.com/v1";
const DAY = 86_400_000;

/** For optional amounts, where the service sends 0 or null when it has no value. */
const positiveOrNull = (v: unknown) => (isNumber(v) && v > 0 ? v : null);

/** Returns undefined for a malformed coin, so one bad record cannot break the whole table. */
export function parseCoin(raw: unknown): Coin | undefined {
  if (!isRecord(raw) || !isRecord(raw.quotes) || !isRecord(raw.quotes.USD)) return undefined;
  const { id, name, symbol, rank } = raw;
  const { price, market_cap, volume_24h, percent_change_24h, percent_change_7d, ath_price, ath_date } = raw.quotes.USD;
  if (
    typeof id !== "string" ||
    typeof name !== "string" ||
    typeof symbol !== "string" ||
    !isNumber(rank) ||
    !isNumber(price) ||
    !isNumber(market_cap) ||
    !isNumber(volume_24h) ||
    !isNumber(percent_change_24h) ||
    !isNumber(percent_change_7d)
  )
    return undefined;
  return {
    id,
    source: "CoinPaprika",
    name,
    symbol,
    rank,
    price,
    marketCap: market_cap,
    volume24h: volume_24h,
    change24h: percent_change_24h,
    change7d: percent_change_7d,
    totalSupply: positiveOrNull(raw.total_supply),
    maxSupply: positiveOrNull(raw.max_supply),
    allTimeHigh: positiveOrNull(ath_price),
    allTimeHighDate: typeof ath_date === "string" ? ath_date : null,
  };
}

export async function fetchTopCoins(signal?: AbortSignal): Promise<Coin[]> {
  const raw = await getJson(`${BASE}/tickers?limit=100`, signal);
  const coins = Array.isArray(raw) ? raw.map(parseCoin).filter((c) => c !== undefined) : [];
  if (coins.length === 0) throw new ApiError(NO_DATA);
  return coins;
}

export async function fetchCoin(id: string, signal?: AbortSignal): Promise<Coin> {
  const coin = parseCoin(await getJson(`${BASE}/tickers/${encodeURIComponent(id)}`, signal));
  if (!coin) throw new ApiError(NO_DATA);
  return coin;
}

const LINKS = [
  { key: "website", kind: "website", label: "Website" },
  { key: "source_code", kind: "code", label: "Source code" },
  { key: "explorer", kind: "explorer", label: "Block explorer" },
  { key: "reddit", kind: "reddit", label: "Reddit" },
] as const;

export async function fetchCoinInfo(id: string, signal?: AbortSignal): Promise<CoinInfo> {
  const raw = await getJson(`${BASE}/coins/${encodeURIComponent(id)}`, signal);
  if (!isRecord(raw)) return { description: "", links: [] };
  const groups = isRecord(raw.links) ? raw.links : {};
  const links = LINKS.flatMap(({ key, kind, label }): CoinInfo["links"] => {
    const group = groups[key];
    const url: unknown = Array.isArray(group) ? group[0] : undefined;
    // Only web addresses: a "javascript:" link from the service must never reach the page.
    if (typeof url !== "string" || !/^https?:\/\//.test(url)) return [];
    return [{ kind: /^https?:\/\/(www\.)?github\.com\//.test(url) ? "github" : kind, label, url }];
  });
  return { description: typeof raw.description === "string" ? raw.description : "", links };
}

export async function fetchMarketSummary(signal?: AbortSignal): Promise<MarketSummary> {
  const raw = await getJson(`${BASE}/global`, signal);
  if (
    !isRecord(raw) ||
    !isNumber(raw.market_cap_usd) ||
    !isNumber(raw.volume_24h_usd) ||
    !isNumber(raw.bitcoin_dominance_percentage) ||
    !isNumber(raw.market_cap_change_24h)
  ) {
    throw new ApiError(NO_DATA);
  }
  return {
    marketCap: raw.market_cap_usd,
    volume24h: raw.volume_24h_usd,
    bitcoinShare: raw.bitcoin_dominance_percentage,
    marketCapChange24h: raw.market_cap_change_24h,
  };
}

/**
 * The free plan has hourly prices for the last 24 hours and daily averages for one year, and rejects a start
 * before that, so this stays slightly inside.
 */
export function historyQuery(days: number, now: number): string {
  if (days === 1) return `start=${new Date(now - DAY + 2 * 60_000).toISOString().slice(0, 19)}Z&interval=1h`;
  return `start=${new Date(now - Math.min(days, 364) * DAY).toISOString().slice(0, 10)}&interval=1d`;
}

export async function fetchPaprikaHistory(id: string, days: number, signal?: AbortSignal): Promise<PricePoint[]> {
  const raw = await getJson(
    `${BASE}/tickers/${encodeURIComponent(id)}/historical?${historyQuery(days, Date.now())}`,
    signal,
  );
  if (!Array.isArray(raw)) throw new ApiError(NO_DATA);
  return raw.flatMap((p: unknown) => {
    if (!isRecord(p) || typeof p.timestamp !== "string" || !isNumber(p.price)) return [];
    return [{ time: Date.parse(p.timestamp), price: p.price, volume: isNumber(p.volume_24h) ? p.volume_24h : 0 }];
  });
}

export const logoUrl = (id: string) => `https://static.coinpaprika.com/coin/${encodeURIComponent(id)}/logo.png`;
