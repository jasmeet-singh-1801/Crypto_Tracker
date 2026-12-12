import bundledModel from "../data/model.json";
import bundledReport from "../data/report.json";
import bundledRecords from "../data/track-record.json";
import type { ForecastModel } from "../lib/forecast";
import { ApiError, getJson, isRecord } from "./http";

interface LiveForecast {
  coin: string;
  day: string;
  target_day: string;
  base: number;
  low: number;
  high: number;
  actual: number;
}

export interface ForecastData {
  model: ForecastModel & { trained_to: string };
  report: typeof bundledReport;
  /** Per coin, one row a week: date, low, high and real change in percent. */
  records: Record<string, (string | number)[][]>;
  /** Forecasts saved before their result was known; only with the server in server/. */
  live?: { since: string | null; made: number; finished: number; inside: number; recent: LiveForecast[] };
}

/** Set when the website is built for the server. Without it, for example on GitHub Pages, the bundled model is used. */
export const API: string | undefined = import.meta.env.VITE_API;

export const bundledForecast: ForecastData = { model: bundledModel, report: bundledReport, records: bundledRecords };

export async function fetchForecastData(signal?: AbortSignal): Promise<ForecastData> {
  const raw = await getJson(`${API}/forecast`, signal);
  if (!isRecord(raw) || !isRecord(raw.model) || !isRecord(raw.report) || !isRecord(raw.records)) {
    throw new ApiError("The server returned no usable forecast.");
  }
  const data = raw as unknown as ForecastData;
  // A model from an older server version lacks values the pages need; its live record can still be shown.
  return data.report.format === bundledReport.format ? data : { ...bundledForecast, live: data.live };
}
