import { isInside, type PastForecast } from "../lib/forecast";

const WIDTH = 1040;
const HEIGHT = 260;
const PADDING = 10;

/** The past forecasts as a light drawing for the welcome page, which should load without the chart library. */
export function RecordStrip({ forecasts }: { forecasts: PastForecast[] }) {
  const limit = Math.max(...forecasts.flatMap((f) => [f.low, f.high, f.actual].map(Math.abs)));
  const step = WIDTH / forecasts.length;
  const y = (v: number) => HEIGHT / 2 - (v / limit) * (HEIGHT / 2 - PADDING);
  return (
    <svg className="record-strip" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
      <line x1="0" x2={WIDTH} y1={y(0)} y2={y(0)} className="zero" />
      {forecasts.map((f, i) => {
        const x = (i + 0.5) * step;
        return (
          <g key={f.time}>
            <rect
              x={x - step * 0.36}
              y={y(f.high)}
              width={step * 0.72}
              height={y(f.low) - y(f.high)}
              rx="3"
              className="range"
            />
            {isInside(f) ? (
              <circle cx={x} cy={y(f.actual)} r="4.5" className="hit" />
            ) : (
              <path d={`M${x} ${y(f.actual) - 7}l7 12h-14z`} className="miss" />
            )}
          </g>
        );
      })}
    </svg>
  );
}
