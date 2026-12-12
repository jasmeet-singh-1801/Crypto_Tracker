const PREFIX = "crypto-tracker:";
/**
 * Older prices could fail the price check in api/binance.ts, which would hide the history of a coin that
 * moved a lot.
 */
const MAX_AGE = 3_600_000;

interface Saved<T> {
  data: T;
  time: number;
}

/** Keeps the last answer in the browser, so that a reload costs no request and works when the service refuses one. */
export function save(key: string, data: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ data, time: Date.now() }));
  } catch {
    // Storage is blocked or full: the page works without it.
  }
}

export function loadSaved<T>(key: string, isValid: (data: unknown) => data is T): Saved<T> | undefined {
  try {
    const { data, time } = JSON.parse(localStorage.getItem(PREFIX + key) ?? "{}") as Partial<Saved<unknown>>;
    const age = Date.now() - Number(time);
    return age >= 0 && age < MAX_AGE && isValid(data) ? { data, time: Number(time) } : undefined;
  } catch {
    return undefined;
  }
}
