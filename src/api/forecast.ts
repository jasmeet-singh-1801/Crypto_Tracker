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

export interface ServerStatus {
  /** What the worker did most recently; null until its first round is finished. Times are ISO dates in UTC. */
  last_round: { finished_at: string; next_training: string; problems: string[] } | null;
  current_model: number | null;
  /** The latest 10, newest first. `rejected` holds the reasons. */
  trainings: {
    id: number;
    created_at: string;
    rejected: string | null;
    trained_to: string | null;
    inside: number | null;
    forecasts: number;
  }[];
  waiting: number;
  next_result: string | null;
  last_backup: string | null;
}

export async function fetchServerStatus(signal?: AbortSignal): Promise<ServerStatus> {
  const raw = await getJson(`${API}/status`, signal);
  if (!isRecord(raw) || !Array.isArray(raw.trainings)) throw new ApiError("The server returned no usable status.");
  return raw as unknown as ServerStatus;
}
