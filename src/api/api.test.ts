import { expect, it, vi } from "vitest";

import { rawCandles, rawCoinLoreTicker, rawTicker } from "../test/fixtures";
import { fetchBinanceHistory } from "./binance";
import { fetchCoinLoreCoins } from "./coinlore";
import {
  fetchCoin,
  fetchCoinInfo,
  fetchMarketSummary,
  fetchPaprikaHistory,
  fetchTopCoins,
  historyQuery,
} from "./coinpaprika";
import { RANGES } from "./queries";
import { fetchRates } from "./rates";

const respond = (body: unknown, status = 200) =>
  vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(JSON.stringify(body), { status }));

it("drops malformed coins and keeps the rest", async () => {
  respond([rawTicker(1), { id: "broken" }, null, rawTicker(2)]);
  expect((await fetchTopCoins()).map((c) => c.rank)).toEqual([1, 2]);
});

it("treats a supply limit of 0 as unknown", async () => {
  respond(rawTicker(1));
  expect(await fetchCoin("x")).toMatchObject({ totalSupply: 2e6, maxSupply: null });
});

it("reports an error when no coin is usable", async () => {
  respond({ unexpected: true });
  await expect(fetchTopCoins()).rejects.toThrow("no usable data");
  await expect(fetchMarketSummary()).rejects.toThrow("no usable data");
});

it.each([
  [404, "not found"],
  [429, "request limit"],
  [402, "request limit"],
  [500, "error (500)"],
])("explains status %i", async (status, message) => {
  respond({}, status);
  await expect(fetchCoin("x")).rejects.toThrow(message);
});

it("reads CoinLore's text amounts, uses CoinPaprika's ids and leaves out the unreliable 7-day change", async () => {
  respond({
    data: [
      rawCoinLoreTicker(1, "XRP", "ripple"),
      rawCoinLoreTicker(2, "FIL", "filecoin"),
      { symbol: "BAD" },
      { ...rawCoinLoreTicker(3, "X", "x"), price_usd: null },
    ],
  });
  const coins = await fetchCoinLoreCoins();
  expect(coins.map((c) => c.id)).toEqual(["xrp-xrp", "fil-filecoin"]);
  expect(coins[0]).toMatchObject({ source: "CoinLore", price: 1.5, change24h: -2, change7d: null, maxSupply: null });
});

it("escapes the coin id in the address", async () => {
  const fetch = respond(rawTicker(1));
  await fetchCoin("../coins?x=1");
  expect(String(fetch.mock.calls[0]![0])).toMatch(/\/tickers\/\.\.%2Fcoins%3Fx%3D1$/);
});

it("keeps only web links from coin details", async () => {
  respond({
    description: "d",
    links: {
      website: ["javascript:alert(1)"],
      source_code: ["https://github.com/x"],
      reddit: ["https://reddit.com/r/x"],
      explorer: null,
    },
  });
  expect(await fetchCoinInfo("x")).toEqual({
    description: "d",
    links: [
      { kind: "github", label: "Source code", url: "https://github.com/x" },
      { kind: "reddit", label: "Reddit", url: "https://reddit.com/r/x" },
    ],
  });
});

it("converts CoinPaprika history to points", async () => {
  respond([
    { timestamp: "2026-12-11T00:00:00Z", price: 5, volume_24h: 7 },
    { timestamp: "2026-12-12T00:00:00Z", price: null },
  ]);
  expect(await fetchPaprikaHistory("x", 30)).toEqual([{ time: Date.UTC(2026, 11, 11), price: 5, volume: 7 }]);
});

it("stays inside the free plan's history limits", () => {
  const now = Date.UTC(2026, 11, 12, 0, 35);
  for (const { days } of RANGES) {
    const start = Date.parse(new URLSearchParams(historyQuery(days, now)).get("start")!);
    expect(now - start).toBeLessThan(days === 1 ? 86_400_000 : 365 * 86_400_000);
  }
});

it("takes average prices from Binance and skips days without trades", async () => {
  const candles = rawCandles([90, 100, 102]);
  candles[1]![5] = "0";
  candles[1]![7] = "0";
  respond(candles);
  expect((await fetchBinanceHistory({ symbol: "abc", price: 100 }, 2)).map((p) => p.price)).toEqual([90, 102]);
});

it.each([
  ["another coin with the same symbol", rawCandles([300])],
  ["no candles", []],
])("rejects %s", async (_, candles) => {
  respond(candles);
  await expect(fetchBinanceHistory({ symbol: "abc", price: 100 }, 1)).rejects.toThrow("does not trade");
});

it("offers current national currencies only", async () => {
  const today = new Date().toISOString().slice(0, 10);
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url) =>
    Response.json(
      String(url).includes("/currencies")
        ? [
            { iso_code: "INR", name: "Indian Rupee", type: "currency" },
            { iso_code: "BTC", name: "Bitcoin", type: "crypto" },
            { iso_code: "OLD", name: "Old Money", type: "currency" },
          ]
        : [
            { date: today, quote: "INR", rate: 90 },
            { date: today, quote: "BTC", rate: 1 },
            { date: "2020-01-01", quote: "OLD", rate: 2 },
          ],
    ),
  );
  expect((await fetchRates()).map((r) => r.code)).toEqual(["INR", "USD"]);
});
