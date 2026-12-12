const locale = (currency: string) => (currency === "INR" ? "en-IN" : "en-US");

/**
 * The currency's own number of decimals, but at least two are allowed, so that a price of 57.25 yen is not
 * shown as 57. Below 1, four significant digits, so that cheap coins do not show as 0.00.
 */
export function formatPrice(value: number, currency: string): string {
  const options = { style: "currency", currency } as const;
  if (value !== 0 && Math.abs(value) < 1) {
    return new Intl.NumberFormat(locale(currency), { ...options, maximumSignificantDigits: 4 }).format(value);
  }
  const usual = new Intl.NumberFormat(locale(currency), options).resolvedOptions().maximumFractionDigits ?? 2;
  return new Intl.NumberFormat(locale(currency), { ...options, maximumFractionDigits: Math.max(usual, 2) }).format(value);
}

/** Short form for large amounts and axis labels. */
export function formatCompact(value: number, currency: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency", currency, notation: "compact", maximumSignificantDigits: 4,
  }).format(value);
}

/** Signed percentage; the sign carries the direction, so colour is never the only cue. */
export function formatPercent(percent: number): string {
  return `${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero",
  }).format(percent)}%`;
}

/** Short form for a number of coins. */
export const formatAmount = (value: number) =>
  new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 4 }).format(value);
