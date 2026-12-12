import { createContext, use, useEffect, useMemo, useState, type ReactNode } from "react";

interface Preferences {
  /** ISO code, for example INR. */
  currency: string;
  watchlist: string[];
}

interface PreferencesContext extends Preferences {
  setCurrency: (currency: string) => void;
  toggleWatched: (id: string) => void;
}

const KEY = "crypto-tracker";
const Context = createContext<PreferencesContext | undefined>(undefined);

/** Stored data may be missing, edited or blocked by the browser, so each field falls back to its default. */
export function loadPreferences(): Preferences {
  let stored: Partial<Record<keyof Preferences, unknown>> = {};
  try {
    stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
  } catch {
    // Use the defaults.
  }
  return {
    currency: typeof stored.currency === "string" && /^[A-Z]{3}$/.test(stored.currency) ? stored.currency : "INR",
    watchlist: Array.isArray(stored.watchlist) ? stored.watchlist.filter((id) => typeof id === "string") : [],
  };
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState(loadPreferences);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(preferences));
    } catch {
      // Storage is blocked or full: the choices last until the page is closed.
    }
  }, [preferences]);

  const value = useMemo(
    () => ({
      ...preferences,
      setCurrency: (currency: string) => setPreferences((p) => ({ ...p, currency })),
      toggleWatched: (id: string) =>
        setPreferences((p) => ({
          ...p,
          watchlist: p.watchlist.includes(id) ? p.watchlist.filter((w) => w !== id) : [...p.watchlist, id],
        })),
    }),
    [preferences],
  );

  return <Context value={value}>{children}</Context>;
}

export function usePreferences(): PreferencesContext {
  const value = use(Context);
  if (!value) throw new Error("usePreferences needs a PreferencesProvider");
  return value;
}
