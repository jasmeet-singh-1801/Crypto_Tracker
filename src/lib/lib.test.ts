import { describe, expect, it } from "vitest";

import parity from "../../ml/parity.json";
import { parseCoin } from "../api/coinpaprika";
import { rawTicker } from "../test/fixtures";
import { movers, pageCount, searchCoins, sortCoins } from "./coins";
import { alignPrices, returnCorrelation } from "./compare";
import { forecastCoin, predict } from "./forecast";
import { formatCompact, formatPercent, formatPrice } from "./format";
import { loadPreferences } from "./preferences";
import { sparklinePath } from "./sparkline";
import { riskStats } from "./stats";

const DAY = 86_400_000;
const series = (prices: number[], step = DAY) => prices.map((price, i) => ({ time: i * step, price, volume: 1 }));

describe("riskStats", () => {
  it("has zero volatility for steady growth", () => {
    const s = riskStats(series([100, 110, 121, 133.1]))!;
    expect(s.change).toBeCloseTo(0.331, 12);
    expect(s.maxDrawdown).toBe(0);
    expect(s.volatility).toBeCloseTo(0, 6);
  });

  it("matches a hand calculation for alternating returns", () => {
    // Log returns +r, -r, +r, -r: mean 0, sample variance 4r²/3.
    const r = Math.log(2);
    expect(riskStats(series([1, 2, 1, 2, 1]))!.volatility).toBeCloseTo(r * Math.sqrt(4 / 3) * Math.sqrt(365), 10);
  });

  it("annualises hourly prices with hourly periods", () => {
    const daily = riskStats(series([1, 2, 1, 2, 1]))!.volatility;
    const hourly = riskStats(series([1, 2, 1, 2, 1], DAY / 24))!.volatility;
    expect(hourly / daily).toBeCloseTo(Math.sqrt(24), 10);
  });

  it("measures drawdown from the earlier high, not from the start or a later high", () => {
    expect(riskStats(series([100, 200, 50, 400, 300]))!.maxDrawdown).toBeCloseTo(0.75, 12);
  });

  it("does not depend on the currency", () => {
    const usd = series([10, 12, 9, 11]);
    const inr = usd.map((p) => ({ ...p, price: p.price * 92.42 }));
    expect(riskStats(inr)!.volatility).toBeCloseTo(riskStats(usd)!.volatility, 10);
  });

  it.each([[[]], [[1, 2]], [[1, 0, 2]]])("gives no result for %j", (prices) => {
    expect(riskStats(series(prices))).toBeUndefined();
  });
});

describe("formatting", () => {
  it("groups rupees the Indian way", () => {
    expect(formatPrice(4361909, "INR")).toBe("₹43,61,909.00");
    expect(formatPrice(47195.656, "USD")).toBe("$47,195.66");
  });

  it("keeps very small prices readable", () => {
    expect(formatPrice(0.0000032354767, "USD")).toBe("$0.000003235");
  });

  it("uses each currency's decimals without hiding small differences", () => {
    expect(formatPrice(7608000, "JPY")).toBe("¥7,608,000");
    expect(formatPrice(57.25, "JPY")).toBe("¥57.25");
    expect(formatPrice(14.5, "KWD")).toContain("14.500");
  });

  it("shortens large amounts", () => {
    expect(formatCompact(949773207395, "USD")).toBe("$949.8B");
  });

  it("puts the sign on changes", () => {
    expect([2.5, -2.5, 0].map(formatPercent)).toEqual(["+2.50%", "-2.50%", "0.00%"]);
  });
});

describe("coin lists", () => {
  const coins = [1, 2, 3, 4].map((rank) =>
    parseCoin(rawTicker(rank, rank === 3 ? { name: "Bitcoin", symbol: "BTC" } : {}))!,
  );

  it("searches names and symbols in any case", () => {
    expect(searchCoins(coins, " bitC ").map((c) => c.rank)).toEqual([3]);
    expect(searchCoins(coins, "btc").map((c) => c.rank)).toEqual([3]);
    expect(searchCoins(coins, "")).toHaveLength(4);
  });

  it("sorts without changing its input", () => {
    expect(sortCoins(coins, { key: "price", descending: false }).map((c) => c.rank)).toEqual([4, 3, 2, 1]);
    expect(coins.map((c) => c.rank)).toEqual([1, 2, 3, 4]);
  });

  it("puts unknown values last in both directions", () => {
    const mixed = coins.map((c) => (c.rank === 2 ? { ...c, change7d: null } : c));
    for (const descending of [true, false])
      expect(sortCoins(mixed, { key: "change7d", descending }).at(-1)!.rank).toBe(2);
  });

  it("counts a partly filled last page", () => {
    expect([0, 20, 21, 33].map((n) => pageCount(n, 20))).toEqual([1, 1, 2, 2]);
  });

  it("never lists a falling coin as a riser", () => {
    const { up, down } = movers(coins, 3);
    expect(up.every((c) => c.change24h > 0)).toBe(true);
    expect(down.every((c) => c.change24h < 0)).toBe(true);
  });
});

describe("loadPreferences", () => {
  it.each(["not json", "null", '{"currency":"<b>","watchlist":5}'])("falls back to defaults for %s", (stored) => {
    localStorage.setItem("crypto-tracker", stored);
    expect(loadPreferences()).toEqual({ currency: "EUR", watchlist: [] });
  });
});

describe("forecast", () => {
  const prices = parity.prices;
  const start = Date.UTC(2026, 0, 1);
  const history = (values: number[]) => values.map((price, i) => ({ time: start + i * DAY, price, volume: 1 }));
  /** Noon on the day after the last price. */
  const after = (values: number[]) => start + values.length * DAY + DAY / 2;

  it("gives the same result as the Python code", () => {
    const result = predict(parity.model, prices);
    expect(result.vol).toBeCloseTo(parity.expected.vol, 12);
    expect(result.low).toBeCloseTo(parity.expected.low, 12);
    expect(result.high).toBeCloseTo(parity.expected.high, 12);
  });

  it("builds the range on the last finished day and ignores the current one", () => {
    const finished = forecastCoin(parity.model, history(prices), after(prices));
    const withToday = forecastCoin(parity.model, history([...prices, 1e6]), after(prices));
    expect(withToday).toEqual(finished);
    // Sums of 90 logarithms differ from Python's in the last digit.
    const low = expect.closeTo(prices[99]! * Math.exp(parity.expected.low), 10);
    expect(finished).toMatchObject({
      forecast: { from: start + 99 * DAY, until: start + 106 * DAY, base: prices[99], low },
    });
  });

  it("needs exactly 91 finished days", () => {
    const enough = prices.slice(-91);
    expect(forecastCoin(parity.model, history(enough), after(enough))).toHaveProperty("forecast");
    const few = prices.slice(-90);
    expect(forecastCoin(parity.model, history(few), after(few))).toHaveProperty("unavailable");
  });

  it.each([
    ["a missing day", history(prices).filter((_, i) => i !== 50), after(prices), "missing days"],
    ["old data", history(prices), after(prices) + 10 * DAY, "missing days"],
    ["a stablecoin", history(prices.map((_, i) => 1 + (i % 2) * 1e-4)), after(prices), "stablecoins"],
    ["a constant price", history(prices.map(() => 1)), after(prices), "stablecoins"],
    ["an extreme coin", history(prices.map((_, i) => (i % 2 ? 1 : 2))), after(prices), "moved more"],
    ["no data", [], after(prices), "less than 91 days"],
  ])("gives no forecast for %s", (_, points, now, reason) => {
    expect(forecastCoin(parity.model, points, now)).toEqual({ unavailable: expect.stringContaining(reason) });
  });
});

describe("compare", () => {
  it("keeps only the times every coin has", () => {
    const rows = alignPrices([series([1, 2, 3, 4]), series([10, 20, 30, 40]).slice(1, 3)]);
    expect(rows).toEqual([
      { time: DAY, prices: [2, 10 * 2] },
      { time: 2 * DAY, prices: [3, 30] },
    ]);
    expect(alignPrices([])).toEqual([]);
  });

  it("finds perfect, opposite and undefined correlation", () => {
    const a = [1, 2, 3, 2, 5];
    expect(
      returnCorrelation(
        a,
        a.map((p) => p * 7),
      ),
    ).toBeCloseTo(1, 12);
    expect(
      returnCorrelation(
        a,
        a.map((p) => 1 / p),
      ),
    ).toBeCloseTo(-1, 12);
    expect(returnCorrelation(a, [1, 1, 1, 1, 1])).toBeUndefined();
  });
});

it("draws sparklines inside their box", () => {
  expect(sparklinePath([1, 3, 2], 100, 20)).toBe("M2.0 18.0L50.0 2.0L98.0 10.0");
  expect(sparklinePath([5, 5], 100, 20)).toBe("M2.0 10.0L98.0 10.0");
  expect(sparklinePath([5], 100, 20)).toBe("");
});
