/** Daily exchange rates from central banks, collected by Frankfurter (https://frankfurter.dev). No key needed. */
import type { ExchangeRate } from "../types";
import { ApiError, getJson, isNumber, isRecord } from "./http";

const BASE = "https://api.frankfurter.dev/v2";
const DAY = 86_400_000;
const OLDEST_DAYS = 10;

/** Rates for national currencies, sorted by name. Leaves out metals, cryptocurrencies and old rates. */
export async function fetchRates(signal?: AbortSignal): Promise<ExchangeRate[]> {
  const [currencies, rates] = await Promise.all([
    getJson(`${BASE}/currencies`, signal),
    getJson(`${BASE}/rates?base=USD`, signal),
  ]);
  if (!Array.isArray(currencies) || !Array.isArray(rates)) throw new ApiError("No exchange rates are available.");
  const names = new Map<unknown, string>();
  for (const c of currencies) {
    if (isRecord(c) && c.type === "currency" && typeof c.name === "string") names.set(c.iso_code, c.name);
  }
  const list = rates.flatMap((r: unknown) => {
    if (!isRecord(r) || typeof r.quote !== "string" || typeof r.date !== "string" || !isNumber(r.rate) || r.rate <= 0)
      return [];
    const name = names.get(r.quote);
    return name && r.quote !== "USD" && Date.now() - Date.parse(r.date) < OLDEST_DAYS * DAY
      ? [{ code: r.quote, name, rate: r.rate }]
      : [];
  });
  if (list.length === 0) throw new ApiError("No exchange rates are available.");
  return [...list, { code: "USD", name: "United States Dollar", rate: 1 }].sort((a, b) => a.name.localeCompare(b.name));
}
