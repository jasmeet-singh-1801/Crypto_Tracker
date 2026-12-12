/**
 * CoinLore (https://www.coinlore.com/cryptocurrency-data-api): replaces CoinPaprika when that refuses a request.
 * Free without a key or monthly quota; asks for at most about one request a second.
 */
import type { Coin, MarketSummary } from "../types";
import { ApiError, getJson, isNumber, isRecord, NO_DATA } from "./http";

const BASE = "https://api.coinlore.net/api/v2";

/** The site uses CoinPaprika's ids. Most follow from CoinLore's symbol and name; these do not. */
const PAPRIKA_IDS: Record<string, string> = {
  "xrp-ripple": "xrp-xrp",
  "aave-aave": "aave-new",
  "steth-staked-ether": "steth-lido-staked-ether",
  "wsteth-wrapped-steth": "wsteth-wrapped-liquid-staked-ether-20",
  "icp-dfinity": "icp-internet-computer",
  "ondo-ondo-finance": "ondo-ondo",
  "render-render": "rndr-render-token",
  "pi-pi": "pi2-pi-network",
  "wld-worldcoin-wld": "wld-worldcoin",
  "meth-mantle-staked-ether": "meth-meth",
  "kcs-kucoin-shares": "kcs-kucoin-token",
  "cro-crypto-com-chain": "cro-cryptocom-chain",
};

const toNumber = (v: unknown) => (typeof v === "string" && v !== "" ? Number(v) : v);

function parseCoin(raw: unknown): Coin | undefined {
  if (!isRecord(raw)) return undefined;
  const { symbol, name, nameid, rank } = raw;
  const [price, marketCap, volume24h, change24h, totalSupply, maxSupply] = [
    raw.price_usd,
    raw.market_cap_usd,
    raw.volume_24h_usd,
    raw.percent_change_24h,
    raw.total_supply,
    raw.max_supply,
  ].map(toNumber);
  if (
    typeof symbol !== "string" ||
    typeof name !== "string" ||
    typeof nameid !== "string" ||
    !isNumber(rank) ||
    !isNumber(price) ||
    !isNumber(marketCap) ||
    !isNumber(volume24h) ||
    !isNumber(change24h)
  )
    return undefined;
  const id = `${symbol.toLowerCase()}-${nameid}`;
  return {
    id: PAPRIKA_IDS[id] ?? id,
    source: "CoinLore",
    name,
    symbol,
    rank,
    price,
    marketCap,
    volume24h,
    change24h,
    // Not used: on 2026-12-12 it had the wrong sign for most coins. Binance supplies it where possible.
    change7d: null,
    totalSupply: isNumber(totalSupply) && totalSupply > 0 ? totalSupply : null,
    maxSupply: isNumber(maxSupply) && maxSupply > 0 ? maxSupply : null,
    allTimeHigh: null,
    allTimeHighDate: null,
  };
}

export async function fetchCoinLoreCoins(signal?: AbortSignal): Promise<Coin[]> {
  const raw = await getJson(`${BASE}/tickers/?start=0&limit=100`, signal);
  const coins = isRecord(raw) && Array.isArray(raw.data) ? raw.data.map(parseCoin).filter((c) => c !== undefined) : [];
  if (coins.length === 0) throw new ApiError(NO_DATA);
  return coins;
}

export async function fetchCoinLoreSummary(signal?: AbortSignal): Promise<MarketSummary> {
  const raw = await getJson(`${BASE}/global/`, signal);
  const data = isRecord(raw) && isRecord(raw.data) ? raw.data : {};
  const [marketCap, volume24h, bitcoinShare, marketCapChange24h] = [
    data.total_mcap,
    data.total_volume,
    data.btc_d,
    data.mcap_change,
  ].map(toNumber);
  if (!isNumber(marketCap) || !isNumber(volume24h) || !isNumber(bitcoinShare) || !isNumber(marketCapChange24h))
    throw new ApiError(NO_DATA);
  return { marketCap, volume24h, bitcoinShare, marketCapChange24h };
}
