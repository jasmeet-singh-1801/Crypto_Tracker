const PADDING = 2;

/** SVG path that fits the values into the box; a constant series becomes a line through the middle. */
export function sparklinePath(values: number[], width: number, height: number): string {
  if (values.length < 2) return "";
  const min = Math.min(...values);
  const span = Math.max(...values) - min;
  return values.map((v, i) => {
    const x = PADDING + (i / (values.length - 1)) * (width - 2 * PADDING);
    const y = span === 0 ? height / 2 : height - PADDING - ((v - min) / span) * (height - 2 * PADDING);
    return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join("");
}
