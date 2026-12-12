import { formatPercent } from "../lib/format";

export function Change({ percent }: { percent: number }) {
  return <span className={percent > 0 ? "up" : percent < 0 ? "down" : undefined}>{formatPercent(percent)}</span>;
}
