import type { PricePoint } from "../types";

/** Written by ml/train.py; see ml/model.py for the meaning of each value. */
export interface ForecastModel {
  features: string[];
  weights: number[];
  intercept: number;
  low: number;
  high: number;
  risk_limits: number[];
  vol_30_limits: number[];
  horizon: number;
}

type Risk = "Low" | "Medium" | "High";

interface Forecast {
  /** Start of the last finished day, whose average price the range is based on. */
  from: number;
  until: number;
  base: number;
  low: number;
  high: number;
  risk: Risk;
}

export type ForecastResult = { forecast: Forecast } | { unavailable: string };

const DAY = 86_400_000;
const LONGEST_WINDOW = 90;
/** Days to request: one price more than the longest window of returns, not counting the unfinished current day. */
export const FORECAST_HISTORY_DAYS = LONGEST_WINDOW + 1;

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const rms = (values: number[]) => Math.sqrt(sum(values.map((v) => v * v)) / values.length);

/** Predicted daily volatility and the range as log returns. `prices` are consecutive days, oldest first. */
export function predict(model: ForecastModel, prices: number[]) {
  const returns = prices.slice(1).map((p, i) => Math.log(p / prices[i]!));
  const last = (days: number) => returns.slice(-days);
  const features: Record<string, number> = {
    log_vol_7: Math.log(rms(last(7))),
    log_vol_30: Math.log(rms(last(30))),
    log_vol_90: Math.log(rms(last(90))),
    return_7: sum(last(7)),
    return_30: sum(last(30)),
  };
  const logVol = model.features.reduce((total, name, i) => total + model.weights[i]! * features[name]!, model.intercept);
  const vol = Math.exp(logVol);
  return { vol, low: model.low * vol, high: model.high * vol, vol30: rms(last(30)) };
}

/** Forecast from daily history. Says why when the model does not apply to the coin. */
export function forecastCoin(model: ForecastModel, history: PricePoint[], now: number): ForecastResult {
  // The current day's average is not final yet.
  const finished = history.filter((p) => p.time + DAY <= now).slice(-(LONGEST_WINDOW + 1));
  const last = finished.at(-1);
  if (!last || finished.length <= LONGEST_WINDOW) return { unavailable: "This coin has less than 91 days of price history." };
  const gap = finished.some((p, i) => p.price <= 0 || (i > 0 && p.time - finished[i - 1]!.time !== DAY));
  if (gap || now - last.time > 3 * DAY) return { unavailable: "The recent price history has missing days." };

  const { vol, low, high, vol30 } = predict(model, finished.map((p) => p.price));
  if (!(vol30 >= model.vol_30_limits[0]!)) {
    return { unavailable: "The price barely moves, as with stablecoins. The model was not trained on such coins." };
  }
  if (vol30 > model.vol_30_limits[1]!) {
    return { unavailable: "The price moved more in the last month than in almost all of the training data." };
  }
  return {
    forecast: {
      from: last.time,
      until: last.time + model.horizon * DAY,
      base: last.price,
      low: last.price * Math.exp(low),
      high: last.price * Math.exp(high),
      risk: vol < model.risk_limits[0]! ? "Low" : vol < model.risk_limits[1]! ? "Medium" : "High",
    },
  };
}

/** One past forecast, in percent change over the 7 days after `time`. */
export interface PastForecast {
  time: number;
  low: number;
  high: number;
  actual: number;
}

export const isInside = (f: PastForecast) => f.actual >= f.low && f.actual <= f.high;

/** Rows of track-record.json: date, low, high and real change. */
export const toPastForecasts = (rows: (string | number)[][] = []): PastForecast[] => rows.map(([date, low, high, actual]) => (
  { time: Date.parse(String(date)), low: Number(low), high: Number(high), actual: Number(actual) }
));
