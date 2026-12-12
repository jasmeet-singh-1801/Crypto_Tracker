import { useQuery } from "@tanstack/react-query";

import { ratesQuery } from "../api/queries";
import { formatCompact, formatPrice } from "./format";
import { usePreferences } from "./preferences";

/** Converts dollar amounts to the chosen currency. Uses dollars when there is no exchange rate for it. */
export function useMoney() {
  const { currency: chosen } = usePreferences();
  const { data: rates, isPending } = useQuery(ratesQuery);
  const found = rates?.find((r) => r.code === chosen);
  const currency = found?.code ?? "USD";
  const rate = found?.rate ?? 1;
  // Until the rates arrive, show no amount rather than dollars that change a moment later.
  const waiting = isPending && chosen !== "USD";
  return {
    currency,
    rate,
    rates,
    missing: !waiting && currency !== chosen,
    price: (usd: number) => (waiting ? "…" : formatPrice(usd * rate, currency)),
    compact: (usd: number) => (waiting ? "…" : formatCompact(usd * rate, currency)),
  };
}
