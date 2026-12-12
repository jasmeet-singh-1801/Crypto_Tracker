import type { PricePoint } from "../types";

const YEAR_MS = 365 * 24 * 3_600_000;

interface RiskStats {
  /** Price change over the period, as a fraction. */
  change: number;
  /** Largest fall from an earlier high, as a fraction between 0 and 1. */
  maxDrawdown: number;
  /** Annualised standard deviation of log returns, as a fraction. */
  volatility: number;
}

/**
 * Risk measures for evenly spaced prices, oldest first. Volatility is the sample standard deviation of the
 * log returns times sqrt(periods per year); crypto trades every day, so a year has 365 days.
 * Returns undefined with fewer than three points, or if a price is not positive.
 */
export function riskStats(points: Pick<PricePoint, "time" | "price">[]): RiskStats | undefined {
  const first = points[0];
  const last = points.at(-1);
  if (points.length < 3 || !first || !last || points.some((p) => p.price <= 0)) return undefined;

  let high = first.price;
  let maxDrawdown = 0;
  const returns: number[] = [];
  let previous = first.price;
  for (const { price } of points.slice(1)) {
    high = Math.max(high, price);
    maxDrawdown = Math.max(maxDrawdown, 1 - price / high);
    returns.push(Math.log(price / previous));
    previous = price;
  }

  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, r) => a + (r - mean) ** 2, 0) / (returns.length - 1);
  const periodsPerYear = YEAR_MS / ((last.time - first.time) / returns.length);
  return { change: last.price / first.price - 1, maxDrawdown, volatility: Math.sqrt(variance * periodsPerYear) };
}
