import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { formatDay, formatMoment, formatShortDay } from "../lib/dates";
import { formatCompact, formatPrice } from "../lib/format";
import type { PricePoint } from "../types";
import { GOLD, GRID, tick, tooltipStyle } from "./chartTheme";

const hour = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });

export function PriceChart({
  points,
  currency,
  hourly,
  volumeNote,
}: {
  points: PricePoint[];
  currency: string;
  hourly: boolean;
  volumeNote: string;
}) {
  const short = (t: number) => (hourly ? hour.format(t) : formatShortDay(t));
  const full = (t: number) => (hourly ? formatMoment(t) : formatDay(t));
  const margin = { top: 8, right: 8, bottom: 0, left: 0 };

  return (
    <>
      <div aria-hidden="true">
        <div className="chart">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart accessibilityLayer={false} data={points} margin={margin} syncId="coin">
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="time" minTickGap={48} tickFormatter={short} stroke={GRID} tick={tick} />
              <YAxis
                domain={["auto", "auto"]}
                width={72}
                tickFormatter={(v: number) => formatCompact(v, currency)}
                axisLine={false}
                tickLine={false}
                tick={tick}
              />
              <Tooltip
                {...tooltipStyle}
                formatter={(v) => [formatPrice(Number(v), currency), "Price"]}
                labelFormatter={(t) => full(Number(t))}
              />
              <Line
                dataKey="price"
                type="linear"
                stroke={GOLD}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="muted">{volumeNote}</p>
        <div className="volume-chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart accessibilityLayer={false} data={points} margin={margin} syncId="coin">
              <XAxis dataKey="time" hide />
              <YAxis
                width={72}
                tickCount={3}
                tickFormatter={(v: number) => formatCompact(v, currency)}
                axisLine={false}
                tickLine={false}
                tick={tick}
              />
              <Tooltip
                {...tooltipStyle}
                cursor={{ fill: GRID }}
                formatter={(v) => [formatCompact(Number(v), currency), "Volume"]}
                labelFormatter={(t) => full(Number(t))}
              />
              <Bar dataKey="volume" fill="var(--quiet)" isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <details>
        <summary>Show as table</summary>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col" className="number">
                  Price
                </th>
                <th scope="col" className="number">
                  Volume
                </th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.time}>
                  <td>{full(p.time)}</td>
                  <td className="number">{formatPrice(p.price, currency)}</td>
                  <td className="number">{formatCompact(p.volume, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
