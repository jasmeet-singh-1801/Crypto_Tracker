/** Records in the shape the CoinPaprika API returns. */
export function rawTicker(
  rank: number,
  overrides: { name?: string; symbol?: string; usd?: number; change?: number } = {},
) {
  const { name = `Coin ${rank}`, symbol = `C${rank}`, usd = 1000 / rank, change = rank % 2 ? 1.5 : -1.5 } = overrides;
  return {
    id: `c${rank}-coin`,
    name,
    symbol,
    rank,
    total_supply: 2e6,
    max_supply: 0,
    quotes: {
      USD: {
        price: usd,
        market_cap: usd * 1e6,
        volume_24h: usd * 1e4,
        percent_change_24h: change,
        percent_change_7d: change * 2,
        ath_price: usd * 2,
        ath_date: "2025-10-06T19:00:40Z",
      },
    },
  };
}

const DAY = 86_400_000;

/** Daily Binance candles up to today; every day, `price` is the average and the last one is the close. */
export function rawCandles(prices: number[], now = Date.now()) {
  const today = Math.floor(now / DAY) * DAY;
  return prices.map((price, i) => {
    const open = today - (prices.length - 1 - i) * DAY;
    return [open, "0", "0", "0", String(price), "10", open + DAY - 1, String(price * 10), 1, "0", "0", "0"];
  });
}

/** A coin in the shape CoinLore returns, with its wrong 7-day change. */
export const rawCoinLoreTicker = (rank: number, symbol: string, nameid: string) => ({
  symbol,
  name: `Coin ${rank}`,
  nameid,
  rank,
  price_usd: "1.5",
  percent_change_24h: "-2",
  percent_change_7d: "9",
  market_cap_usd: "1000",
  volume_24h_usd: "10",
  total_supply: "500",
  max_supply: null,
});
