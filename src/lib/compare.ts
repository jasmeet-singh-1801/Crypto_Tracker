import type { PricePoint } from "../types";

/** Prices of every series at the times that all of them have, oldest first. */
export function alignPrices(series: PricePoint[][]): { time: number; prices: number[] }[] {
  const [first, ...rest] = series.map((points) => new Map(points.map((p) => [p.time, p.price])));
  if (!first) return [];
  return [...first]
    .flatMap(([time, price]) => {
      const others = rest.map((m) => m.get(time));
      return others.every((p) => p !== undefined) ? [{ time, prices: [price, ...others] }] : [];
    })
    .sort((a, b) => a.time - b.time);
}

/**
 * Pearson correlation of the log returns, from -1 to 1. Returns are used because two prices that both
 * happen to trend look related even when their daily moves are not.
 */
export function returnCorrelation(a: number[], b: number[]): number | undefined {
  const returns = (prices: number[]) => prices.slice(1).map((p, i) => Math.log(p / prices[i]!));
  const deviations = (values: number[]) => {
    const mean = values.reduce((x, y) => x + y, 0) / values.length;
    return values.map((v) => v - mean);
  };
  const x = deviations(returns(a));
  const y = deviations(returns(b));
  const dot = (p: number[], q: number[]) => p.reduce((total, v, i) => total + v * q[i]!, 0);
  const scale = Math.sqrt(dot(x, x) * dot(y, y));
  return x.length >= 2 && scale > 0 ? dot(x, y) / scale : undefined;
}
