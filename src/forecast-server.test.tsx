import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { bundledForecast } from "./api/forecast";
import { rawTicker } from "./test/fixtures";

const live = {
  since: "2026-12-01",
  made: 44,
  finished: 2,
  inside: 1,
  recent: [
    { coin: "c1-coin", day: "2026-12-02", target_day: "2026-12-09", base: 10, low: 9, high: 11, actual: 10.5 },
    { coin: "c1-coin", day: "2026-12-01", target_day: "2026-12-08", base: 10, low: 9, high: 11, actual: 12 },
  ],
};
const status = {
  last_round: {
    finished_at: new Date().toISOString(),
    next_training: "2100-01-08T12:00:00+00:00",
    problems: [] as string[],
  },
  current_model: 1,
  trainings: [
    {
      id: 2,
      created_at: "2026-12-20T12:00:00+00:00",
      rejected: "too many misses",
      trained_to: null,
      inside: null,
      forecasts: 0,
    },
    {
      id: 1,
      created_at: "2026-12-13T12:00:00+00:00",
      rejected: null,
      trained_to: "2026-12-05",
      inside: 0.806,
      forecasts: 44,
    },
  ],
  waiting: 42,
  next_result: "2026-12-21",
  last_backup: "2026-12-20",
};
let answer: () => Response;
let statusAnswer: () => Response;

// The address is read when the module loads, so the app is imported after it is set.
beforeEach(() => {
  vi.stubEnv("VITE_API", "http://server/api");
  vi.resetModules();
  statusAnswer = () => Response.json(status);
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    if (url === "http://server/api/forecast") return answer();
    if (url === "http://server/api/status") return statusAnswer();
    if (url.includes("/tickers?")) return Response.json([rawTicker(1)]);
    throw new TypeError("Failed to fetch");
  });
});
afterEach(() => vi.unstubAllEnvs());

async function openForecast() {
  const { App } = await import("./App");
  render(
    <MemoryRouter initialEntries={["/forecast"]}>
      <App />
    </MemoryRouter>,
  );
}

it("shows the server's model and live results", async () => {
  answer = () =>
    Response.json({ ...bundledForecast, model: { ...bundledForecast.model, trained_to: "2027-02-03" }, live });
  await openForecast();
  expect(await screen.findByText(/has saved 44 forecasts/)).toHaveTextContent(
    "Of the 2 with a result, 1 were right (50%",
  );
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

it("shows the state of the worker and the trainings", async () => {
  answer = () => Response.json({ ...bundledForecast, live });
  await openForecast();
  const table = await screen.findByRole("table", { name: "Latest trainings" });
  expect(within(table).getByText("Rejected: too many misses")).toBeInTheDocument();
  expect(within(table).getByRole("row", { name: /Passed, in use 80.6% 44/ })).toBeInTheDocument();
  expect(screen.getByText("Running")).toBeInTheDocument();
  expect(screen.getByText("42 forecasts")).toBeInTheDocument();
  expect(screen.getByText("20 Dec 2026")).toBeInTheDocument();
});

it("says when the worker has stopped, and lists the problems of its last round", async () => {
  answer = () => Response.json({ ...bundledForecast, live });
  statusAnswer = () =>
    Response.json({
      ...status,
      last_round: { ...status.last_round, finished_at: "2026-01-01T00:00:00+00:00", problems: ["Backup failed"] },
    });
  await openForecast();
  expect(await screen.findByText("Not running")).toBeInTheDocument();
  expect(screen.getByText(/Last round: Backup failed/)).toBeInTheDocument();
});

it("shows the status while the first model is still being trained", async () => {
  answer = () => new Response("{}", { status: 404 });
  statusAnswer = () =>
    Response.json({
      last_round: null,
      current_model: null,
      trainings: [],
      waiting: 0,
      next_result: null,
      last_backup: null,
    });
  await openForecast();
  expect(await screen.findByText("First round running")).toBeInTheDocument();
  expect(screen.getByText("Stored copy")).toBeInTheDocument();
});
