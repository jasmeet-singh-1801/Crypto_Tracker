import {
  Bar,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatDay, formatShortDay } from "../lib/dates";
import { isInside, type PastForecast } from "../lib/forecast";
import { formatPercent } from "../lib/format";
import { GRID, tick, tooltipStyle } from "./chartTheme";

export function TrackRecord({ name, forecasts }: { name: string; forecasts: PastForecast[] }) {
  const inside = forecasts.filter(isInside).length;
  const rows = forecasts.map((f) => ({
    time: f.time,
    range: [f.low, f.high],
    held: isInside(f) ? f.actual : null,
    missed: isInside(f) ? null : f.actual,
  }));
  return (
    <>
      <p>
        For {name}, the range held in{" "}
        <strong>
          {inside} of {forecasts.length}
        </strong>{" "}
        weeks.
      </p>
      <ul className="legend" aria-hidden="true">
        <li>
          <svg width="14" height="14">
            <rect width="14" height="14" rx="2" fill="var(--range)" />
          </svg>{" "}
          Forecast range
        </li>
        <li>
          <svg width="14" height="14">
            <circle cx="7" cy="7" r="4.5" fill="var(--text)" />
          </svg>{" "}
          Real change, inside
        </li>
        <li>
          <svg width="14" height="14">
            <path d="M7 1L13 12H1Z" fill="var(--down)" />
          </svg>{" "}
          Real change, outside
        </li>
      </ul>
      <div className="chart" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart accessibilityLayer={false} data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="time" minTickGap={48} tickFormatter={formatShortDay} stroke={GRID} tick={tick} />
            <YAxis width={56} tickFormatter={(v: number) => `${v}%`} axisLine={false} tickLine={false} tick={tick} />
            <ReferenceLine y={0} stroke="var(--quiet)" />
            <Tooltip
              {...tooltipStyle}
              cursor={{ fill: GRID }}
              labelFormatter={(t) => `7 days from ${formatDay(Number(t))}`}
              formatter={(v) =>
                Array.isArray(v) ? v.map((n) => formatPercent(Number(n))).join(" to ") : formatPercent(Number(v))
              }
            />
            <Bar name="Forecast range" dataKey="range" fill="var(--range)" radius={2} isAnimationActive={false} />
            <Scatter name="Real change, inside" dataKey="held" fill="var(--text)" isAnimationActive={false} />
            <Scatter
              name="Real change, outside"
              dataKey="missed"
              fill="var(--down)"
              shape="triangle"
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <details>
        <summary>Show as table</summary>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">From</th>
                <th scope="col" className="number">
                  Forecast range
                </th>
                <th scope="col" className="number">
                  Real change
                </th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {forecasts.map((f) => (
                <tr key={f.time}>
                  <td>{formatDay(f.time)}</td>
                  <td className="number">
                    {formatPercent(f.low)} to {formatPercent(f.high)}
                  </td>
                  <td className="number">{formatPercent(f.actual)}</td>
                  <td>{isInside(f) ? "Inside" : "Outside"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
