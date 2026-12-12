import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { bundledForecast } from "./api/forecast";
import { rawTicker } from "./test/fixtures";

const live = {
  since: "2026-12-01", made: 44, finished: 2, inside: 1,
  recent: [
    { coin: "c1-coin", day: "2026-12-02", target_day: "2026-12-09", base: 10, low: 9, high: 11, actual: 10.5 },
    { coin: "c1-coin", day: "2026-12-01", target_day: "2026-12-08", base: 10, low: 9, high: 11, actual: 12 },
  ],
};
let answer: () => Response;

// The address is read when the module loads, so the app is imported after it is set.
beforeEach(() => {
  vi.stubEnv("VITE_API", "http://server/api");
  vi.resetModules();
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    if (url === "http://server/api/forecast") return answer();
    if (url.includes("/tickers?")) return Response.json([rawTicker(1)]);
    throw new TypeError("Failed to fetch");
  });
});
afterEach(() => vi.unstubAllEnvs());

async function openForecast() {
  const { App } = await import("./App");
  render(<MemoryRouter initialEntries={["/forecast"]}><App /></MemoryRouter>);
}

it("shows the server's model and live results", async () => {
  answer = () => Response.json({ ...bundledForecast, model: { ...bundledForecast.model, trained_to: "2027-02-03" }, live });
  await openForecast();
  expect(await screen.findByText(/has saved 44 forecasts/)).toHaveTextContent("Of the 2 with a result, 1 were right (50%");
  expect(screen.getByText(/last trained on data up to 3 Feb 2027/)).toBeInTheDocument();
  const table = screen.getByRole("table", { name: "Latest live results", hidden: true });
  expect(within(table).getByText("Inside")).toBeInTheDocument();
  expect(within(table).getByText("Outside")).toBeInTheDocument();
});

it("keeps the live results when the server's model is from an older version", async () => {
  answer = () => Response.json({ model: {}, report: {}, records: {}, live });
  await openForecast();
  expect(await screen.findByText(/has saved 44 forecasts/)).toBeInTheDocument();
  expect(screen.getByRole("table", { name: "Predicted and real movement", hidden: true })).toBeInTheDocument();
});

it("uses the bundled model while the server has none", async () => {
  answer = () => new Response("{}", { status: 404 });
  await openForecast();
  expect(await screen.findByText(/last trained on data up to/)).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Live results" })).not.toBeInTheDocument();
});
