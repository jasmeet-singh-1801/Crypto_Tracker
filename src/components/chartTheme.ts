/** Shared chart settings. Keep the colours in step with the variables in styles.css. */
export const GRID = "#30353d";
export const GOLD = "#eebc1d";
const TEXT = "#a9b0ba";

/** Fixed order for compared coins; checked for colour-blind viewers on this background. */
export const SERIES = ["#338ced", "#e76624", "#00a888", "#d28e05"] as const;

export const tick = { fill: TEXT, fontSize: 12 };
export const tooltipStyle = {
  contentStyle: { background: "#1d2026", border: `1px solid ${GRID}`, borderRadius: 6 },
  labelStyle: { color: TEXT },
  itemStyle: { color: "#f3f4f6" },
};
