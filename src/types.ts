import type { LinkKind } from "./components/LinkIcon";

/** All amounts are in US dollars; they are converted only for display. */
export interface Coin {
  id: string;
  source: "CoinPaprika" | "CoinLore";
  name: string;
  symbol: string;
  rank: number;
  price: number;
  marketCap: number;
  volume24h: number;
  /** Percent, for example -2.5. */
  change24h: number;
  /** Null when the source has no reliable value. */
  change7d: number | null;
  totalSupply: number | null;
  /** Null when the supply has no fixed limit, or the service does not know it. */
  maxSupply: number | null;
  allTimeHigh: number | null;
  allTimeHighDate: string | null;
}

export interface PricePoint {
  /** Start of the day or hour, as Unix time in milliseconds. */
  time: number;
  /** Average price of that day or hour. */
  price: number;
  volume: number;
}

export interface History {
  source: "Binance" | "CoinPaprika";
  points: PricePoint[];
}

export interface CoinInfo {
  description: string;
  links: { kind: LinkKind; label: string; url: string }[];
}

export interface MarketSummary {
  marketCap: number;
  volume24h: number;
  /** Percent of the whole market's value. */
  bitcoinShare: number;
  marketCapChange24h: number;
}

/** One US dollar in another currency. */
export interface ExchangeRate {
  code: string;
  name: string;
  rate: number;
}
