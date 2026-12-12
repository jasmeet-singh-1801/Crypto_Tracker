/** Shared chart settings. The colours are in styles.css, so charts follow the light and dark theme. */
export const GRID = "var(--line)";
export const GOLD = "var(--gold)";

export const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)"] as const;

export const tick = { fill: "var(--muted)", fontSize: 12 };
export const tooltipStyle = {
  contentStyle: { background: "var(--panel)", border: `1px solid ${GRID}`, borderRadius: 6 },
  labelStyle: { color: "var(--muted)" },
  itemStyle: { color: "var(--text)" },
};
