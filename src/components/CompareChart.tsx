import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { formatDay, formatShortDay } from "../lib/dates";
import { formatPrice } from "../lib/format";
import { GRID, tick, tooltipStyle } from "./chartTheme";

interface Series {
  id: string;
  name: string;
  color: string;
}

export function CompareChart({ rows, series }: { rows: { time: number; prices: number[] }[]; series: Series[] }) {
  const start = rows[0]!.prices;
  const values = rows.map((r) => ({ time: r.time, values: r.prices.map((p, i) => (p / start[i]!) * 100) }));
  return (
    <>
      <ul className="legend" aria-hidden="true">
        {series.map((s) => (
          <li key={s.id}>
            <span className="swatch" style={{ background: s.color }} /> {s.name}
          </li>
        ))}
      </ul>
      <div className="chart" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart accessibilityLayer={false} data={values} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="time" minTickGap={48} tickFormatter={formatShortDay} stroke={GRID} tick={tick} />
            <YAxis
              domain={["auto", "auto"]}
              width={56}
              tickFormatter={(v: number) => `$${Math.round(v)}`}
              axisLine={false}
              tickLine={false}
              tick={tick}
            />
            <ReferenceLine y={100} stroke="var(--quiet)" />
            <Tooltip
              {...tooltipStyle}
              formatter={(v) => formatPrice(Number(v), "USD")}
              labelFormatter={(t) => formatDay(Number(t))}
            />
            {series.map((s, i) => (
              <Line
                key={s.id}
                name={s.name}
                dataKey={(row: (typeof values)[number]) => row.values[i]!}
                type="linear"
                stroke={s.color}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details>
        <summary>Show as table</summary>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Day</th>
                {series.map((s) => (
                  <th key={s.id} scope="col" className="number">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {values.map((r) => (
                <tr key={r.time}>
                  <td>{formatDay(r.time)}</td>
                  {r.values.map((v, i) => (
                    <td key={series[i]!.id} className="number">
                      {formatPrice(v, "USD")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
