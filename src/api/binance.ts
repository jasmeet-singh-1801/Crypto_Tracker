/**
 * Price history from Binance's public market data endpoint. It needs no key and allows thousands of requests
 * a minute. Its licence is CC BY-NC-SA 4.0: https://data.binance.vision/Binance_Vision-Terms_of_Use.pdf
 */
import type { Coin, PricePoint } from "../types";
import { ApiError, getJson, isRecord } from "./http";

const BASE = "https://data-api.binance.vision/api/v3";
const MAX_PAIRS_PER_REQUEST = 100;
/** Largest accepted difference between Binance's last price and the coin's price. */
const PRICE_TOLERANCE = 0.05;

const isSamePrice = (a: number, b: number) => Math.abs(a / b - 1) <= PRICE_TOLERANCE;
const pairOf = (coin: Pick<Coin, "symbol">) => `${coin.symbol.toUpperCase()}USDT`;

/** One field of a list with an entry per pair, such as the price. */
const byPair = (raw: unknown, field: string) =>
  new Map<unknown, number>((Array.isArray(raw) ? raw : []).filter(isRecord).map((r) => [r.symbol, Number(r[field])]));

/** Fills in the 7-day change, for a coin list that has no reliable one. Coins Binance does not trade stay without. */
export async function addWeeklyChanges(coins: Coin[], signal?: AbortSignal): Promise<Coin[]> {
  const prices = byPair(await getJson(`${BASE}/ticker/price`, signal), "price");
  // One unknown pair would make the whole request fail.
  const pairs = coins
    .filter((c) => isSamePrice(prices.get(pairOf(c)) ?? NaN, c.price))
    .map(pairOf)
    .slice(0, MAX_PAIRS_PER_REQUEST);
  if (pairs.length === 0) return coins;

  const symbols = encodeURIComponent(JSON.stringify(pairs));
  const changes = byPair(
    await getJson(`${BASE}/ticker?windowSize=7d&symbols=${symbols}`, signal),
    "priceChangePercent",
  );
  return coins.map((c) => {
    const change = changes.get(pairOf(c));
    return change !== undefined && Number.isFinite(change) ? { ...c, change7d: change } : c;
  });
}

/**
 * Average prices per day, or per hour for a single day, oldest first. Throws when Binance does not trade the
 * coin. Different coins can share a symbol, and removed coins keep their old prices, so the last price has to
 * agree with the one from the coin list.
 */
export async function fetchBinanceHistory(
  coin: Pick<Coin, "symbol" | "price">,
  days: number,
  signal?: AbortSignal,
): Promise<PricePoint[]> {
  const size = days === 1 ? "interval=1h&limit=24" : `interval=1d&limit=${days + 1}`;
  const raw = await getJson(`${BASE}/klines?symbol=${encodeURIComponent(pairOf(coin))}&${size}`, signal);
  const candles = Array.isArray(raw) ? raw.filter(Array.isArray) : [];
  const lastClose = Number(candles.at(-1)?.[4]);
  if (!isSamePrice(lastClose, coin.price)) throw new ApiError("Binance does not trade this coin.", 404);
  return candles.flatMap((c) => {
    const [time, coins, dollars] = [Number(c[0]), Number(c[5]), Number(c[7])];
    const price = dollars / coins;
    // A period without trades has no price.
    return Number.isFinite(price) ? [{ time, price, volume: dollars }] : [];
  });
}
