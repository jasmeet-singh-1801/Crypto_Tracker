import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { GRID, SERIES, tick, tooltipStyle } from "./chartTheme";

const NAMES = ["Calmest fifth", "Calm", "Middle", "Restless", "Wildest fifth"];
const [PREDICTED, REAL] = SERIES;
const percent = (v: number) => `${v.toFixed(1)}%`;

/** Past forecasts sorted by predicted movement: did the coins that should move more really move more? */
export function MovementChart({ groups }: { groups: { predicted: number; real: number }[] }) {
  const rows = groups.map((g, i) => ({ name: NAMES[i]!, predicted: g.predicted * 100, real: g.real * 100 }));
  return (
    <>
      <ul className="legend" aria-hidden="true">
        <li>
          <span className="swatch" style={{ background: PREDICTED }} /> Predicted
        </li>
        <li>
          <span className="swatch" style={{ background: REAL }} /> Real
        </li>
      </ul>
      <div className="short-chart" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            accessibilityLayer={false}
            data={rows}
            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            barGap={2}
            barCategoryGap="28%"
          >
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="name" stroke={GRID} tick={tick} interval={0} />
            <YAxis
              width={56}
              domain={[0, (max: number) => Math.ceil(max)]}
              allowDecimals={false}
              tickFormatter={(v: number) => `${v}%`}
              axisLine={false}
              tickLine={false}
              tick={tick}
            />
            <Tooltip {...tooltipStyle} cursor={{ fill: GRID, opacity: 0.4 }} formatter={(v) => percent(Number(v))} />
            <Bar
              name="Predicted"
              dataKey="predicted"
              fill={PREDICTED}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
            <Bar name="Real" dataKey="real" fill={REAL} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details>
        <summary>Show as table</summary>
        <table aria-label="Predicted and real movement">
          <thead>
            <tr>
              <th scope="col">Forecasts</th>
              <th scope="col" className="number">
                Predicted
              </th>
              <th scope="col" className="number">
                Real
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <th scope="row">{r.name}</th>
                <td className="number">{percent(r.predicted)}</td>
                <td className="number">{percent(r.real)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
