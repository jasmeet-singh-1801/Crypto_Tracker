import type { Coin } from "../types";

export type SortKey = "rank" | "price" | "change24h" | "change7d" | "marketCap" | "volume24h";
export interface Sort {
  key: SortKey;
  descending: boolean;
}

export function searchCoins(coins: Coin[], text: string): Coin[] {
  const term = text.trim().toLowerCase();
  return coins.filter((c) => c.name.toLowerCase().includes(term) || c.symbol.toLowerCase().includes(term));
}

export function sortCoins(coins: Coin[], { key, descending }: Sort): Coin[] {
  return coins.toSorted((a, b) => {
    const [x, y] = [a[key], b[key]];
    // Unknown values come last in both directions.
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return descending ? y - x : x - y;
  });
}

export const pageCount = (items: number, pageSize: number) => Math.max(1, Math.ceil(items / pageSize));

/** The biggest risers and fallers over 24 hours. A coin that fell is never a riser, and the reverse. */
export function movers(coins: Coin[], count: number) {
  const sorted = coins.toSorted((a, b) => b.change24h - a.change24h);
  return {
    up: sorted.filter((c) => c.change24h > 0).slice(0, count),
    down: sorted
      .filter((c) => c.change24h < 0)
      .slice(-count)
      .reverse(),
  };
}
