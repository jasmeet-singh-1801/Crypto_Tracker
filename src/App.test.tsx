import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";

import parity from "../ml/parity.json";
import { App } from "./App";
import { rawCandles, rawCoinLoreTicker, rawTicker } from "./test/fixtures";

const tickers = [
  ...Array.from({ length: 32 }, (_, i) => rawTicker(i + 1)),
  { ...rawTicker(33, { name: "Bitcoin", symbol: "BTC", usd: parity.prices.at(-1)! }), id: "btc-bitcoin" },
];
const today = new Date().toISOString().slice(0, 10);
const paprikaHistory = [100, 200, 50].map((price, i) => ({
  timestamp: `2026-12-0${i + 1}T00:00:00Z`,
  price,
  volume_24h: 1,
}));
let failWith: number | undefined;
let paprikaRefuses: boolean;
let requests: URL[];

beforeEach(() => {
  failWith = undefined;
  paprikaRefuses = false;
  requests = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = new URL(String(input));
    requests.push(url);
    if (url.host === "api.frankfurter.dev") {
      return Response.json(
        url.pathname.endsWith("currencies")
          ? [
              { iso_code: "INR", name: "Indian Rupee", type: "currency" },
              { iso_code: "JPY", name: "Japanese Yen", type: "currency" },
            ]
          : [
              { date: today, quote: "INR", rate: 90 },
              { date: today, quote: "JPY", rate: 150 },
            ],
      );
    }
    if (failWith) return new Response("{}", { status: failWith });
    if (url.host === "data-api.binance.vision") {
      if (url.pathname.endsWith("/ticker/price"))
        return Response.json([
          { symbol: "XRPUSDT", price: "1.5" },
          { symbol: "FILUSDT", price: "9" },
        ]);
      if (url.pathname.endsWith("/ticker")) return Response.json([{ symbol: "XRPUSDT", priceChangePercent: "4.2" }]);
      // Like a browser: the error for an unknown pair has no CORS header, so fetch itself fails.
      if (url.searchParams.get("symbol") !== "BTCUSDT") throw new TypeError("Failed to fetch");
      return Response.json(rawCandles(parity.prices));
    }
    if (url.host === "api.coinlore.net") {
      return Response.json({
        data: url.pathname.endsWith("global/")
          ? { total_mcap: "2000", total_volume: "100", btc_d: "55.2", mcap_change: "1" }
          : [rawCoinLoreTicker(1, "XRP", "ripple"), rawCoinLoreTicker(2, "FIL", "filecoin")],
      });
    }
    // Like a browser: this refusal has no CORS header either.
    if (paprikaRefuses) throw new TypeError("Failed to fetch");
    if (url.pathname.endsWith("/historical")) return Response.json(paprikaHistory);
    if (url.pathname === "/v1/tickers") return Response.json(tickers);
    const ticker = tickers.find((t) => url.pathname === `/v1/tickers/${t.id}`);
    if (ticker) return Response.json(ticker);
    if (url.pathname.startsWith("/v1/coins/")) return Response.json({ description: "<b>Some</b> coin", links: {} });
    return new Response("{}", { status: 404 });
  });
});

const open = (path = "/market") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
const rows = () => within(screen.getByRole("table")).getAllByRole("row").length - 1;
const firstCoin = () => within(screen.getByRole("table")).getAllByRole("rowheader")[0]!;
const paprikaRequests = () => requests.filter((u) => u.host === "api.coinpaprika.com").length;

it("reaches every coin through the pages, including a partly filled last one", async () => {
  open();
  await screen.findByRole("table");
  expect(rows()).toBe(20);
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(rows()).toBe(13);
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
});

it("returns to the first page when searching", async () => {
  open();
  await screen.findByRole("table");
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  await userEvent.type(screen.getByRole("searchbox"), "Coin 1");
  expect(screen.getByText("Page 1 of 1")).toBeInTheDocument();
  expect(rows()).toBe(11);
});

it("sorts by a column, largest first, then reversed", async () => {
  open();
  await screen.findByRole("table");
  await userEvent.click(screen.getByRole("button", { name: "Price" }));
  expect(firstCoin()).toHaveTextContent("Coin 1");
  await userEvent.click(screen.getByRole("button", { name: "Price" }));
  expect(firstCoin()).toHaveTextContent("Coin 32");
  expect(screen.getByRole("columnheader", { name: "Price" })).toHaveAttribute("aria-sort", "ascending");
});

it("filters by the watchlist and remembers it", async () => {
  const { unmount } = open();
  await userEvent.click(await screen.findByRole("button", { name: "Watch Coin 2" }));
  unmount();
  open();
  await screen.findByRole("table");
  await userEvent.click(screen.getByRole("checkbox", { name: "Watchlist only" }));
  expect(rows()).toBe(1);
  expect(screen.getByRole("button", { name: "Watch Coin 2" })).toHaveAttribute("aria-pressed", "true");
});

it("opens a coin, and converts its price and history with the currency", async () => {
  open();
  await userEvent.click(within(await screen.findByRole("table")).getByRole("link", { name: /Coin 1 / }));
  // The list stays on screen until the coin page has loaded.
  await screen.findByRole("heading", { level: 1, name: /^Coin 1 / });
  expect(screen.getByText("₹90,000.00")).toBeInTheDocument();
  expect(await screen.findByText("₹9,000.00")).toBeInTheDocument();
  expect(screen.getByText("75.0%")).toBeInTheDocument();

  await userEvent.selectOptions(screen.getByRole("combobox", { name: "Currency" }), "JPY");
  expect(screen.getByText("¥150,000")).toBeInTheDocument();
  expect(screen.getByText("¥15,000")).toBeInTheDocument();
});

it("never calls CoinPaprika once per row, because it allows only 60 requests an hour", async () => {
  open();
  await screen.findByRole("table");
  await waitFor(() => expect(requests.filter((u) => u.host === "data-api.binance.vision")).toHaveLength(20));
  expect(paprikaRequests()).toBe(2);
});

it("shows dollars and says so when there is no rate for the currency", async () => {
  localStorage.setItem("crypto-tracker", JSON.stringify({ currency: "XYZ" }));
  open("/coins/c1-coin");
  expect(await screen.findByText("$1,000.00")).toBeInTheDocument();
  expect(screen.getByText(/no exchange rate for XYZ/)).toBeInTheDocument();
});

it("shows descriptions as text, never as HTML", async () => {
  open("/coins/c1-coin");
  expect(await screen.findByText("<b>Some</b> coin")).toBeInTheDocument();
});

it("forecasts a coin, and says why when it cannot", async () => {
  localStorage.setItem("crypto-tracker", JSON.stringify({ currency: "USD" }));
  const { unmount } = open("/coins/btc-bitcoin");
  expect(await screen.findByText(/^Likely range on/)).toBeInTheDocument();
  unmount();
  open("/coins/c1-coin");
  expect(await screen.findByText(/No forecast for this coin. This coin has less than 91 days/)).toBeInTheDocument();
});

it("lists forecasts with their test results and past record", async () => {
  open("/forecast");
  expect(await screen.findByText(/This copy of the website has no server/)).toBeInTheDocument();
  expect(await screen.findByRole("heading", { name: "7-day price ranges" })).toBeInTheDocument();
  expect(await screen.findByText(/^(Low|Medium|High)$/)).toBeInTheDocument();
  expect(screen.getByText(/the range held in/)).toHaveTextContent(/Bitcoin.*of 52 weeks/);
  expect(paprikaRequests()).toBe(1);
});

it("compares coins from the address and can change them", async () => {
  open("/compare?coins=c1-coin,,btc-bitcoin,gone-coin&days=30");
  expect(await screen.findByText("Not in the top 100: gone-coin.")).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Coin 3" })).toHaveValue("btc-bitcoin");
  await userEvent.selectOptions(screen.getByRole("combobox", { name: "Coin 3" }), "Coin 2");
  await userEvent.selectOptions(screen.getByRole("combobox", { name: "Coin 4" }), "");
  const table = await screen.findByRole("table", { name: "Return and risk" });
  expect(within(table).getAllByText("75.0%")).toHaveLength(2);
  expect(within(screen.getByRole("table", { name: "Correlation" })).getAllByText("1.00")).toHaveLength(2);
});

it("explains an unknown coin", async () => {
  open("/coins/bitcoin");
  expect(await screen.findByRole("alert")).toHaveTextContent("This coin was not found.");
});

it("recovers from a failed request", async () => {
  failWith = 429;
  open();
  expect(await screen.findByRole("alert")).toHaveTextContent("request limit");
  failWith = undefined;
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("table")).toBeInTheDocument();
});

it("reuses recent prices after a reload without asking CoinPaprika again", async () => {
  const { unmount } = open();
  await screen.findByRole("table");
  await waitFor(() => expect(localStorage.getItem("crypto-tracker:coins")).not.toBeNull());
  unmount();
  requests = [];
  open("/compare");
  expect(await screen.findByRole("combobox", { name: "Coin 1" })).toHaveValue("btc-bitcoin");
  expect(paprikaRequests()).toBe(0);
});

it("keeps showing saved prices when the service refuses, but not after an hour", async () => {
  const { unmount } = open();
  await screen.findByRole("table");
  unmount();
  const age = (minutes: number) => {
    const saved = JSON.parse(localStorage.getItem("crypto-tracker:coins")!);
    localStorage.setItem("crypto-tracker:coins", JSON.stringify({ ...saved, time: Date.now() - minutes * 60_000 }));
  };
  failWith = 402;
  age(30);
  const second = open();
  expect(await screen.findByRole("alert")).toHaveTextContent("request limit");
  expect(screen.getByRole("table")).toBeInTheDocument();
  second.unmount();
  age(61);
  open();
  expect(await screen.findByRole("alert")).toHaveTextContent("request limit");
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
});

it("ignores damaged saved prices", async () => {
  localStorage.setItem("crypto-tracker:coins", JSON.stringify({ data: [{ id: 1 }], time: Date.now() }));
  open();
  expect(await screen.findByRole("table")).toBeInTheDocument();
  expect(paprikaRequests()).toBe(2);
});

it("switches to CoinLore when CoinPaprika refuses, and says so", async () => {
  paprikaRefuses = true;
  const { unmount } = open();
  const table = await screen.findByRole("table");
  expect(screen.getByText(/these prices are from CoinLore/)).toBeInTheDocument();
  expect(await screen.findByText("55.2%")).toBeInTheDocument();
  expect(within(table).getByRole("link", { name: /Coin 1/ })).toHaveAttribute("href", "/coins/xrp-xrp");
  // Binance's price for FIL differs, so it is another coin and its change is not used.
  expect(within(table).getByRole("row", { name: /Coin 1/ })).toHaveTextContent("+4.20%");
  expect(within(table).getByRole("row", { name: /Coin 2/ })).toHaveTextContent("–");
  unmount();
  localStorage.clear();
  open("/coins/xrp-xrp");
  expect(await screen.findByRole("heading", { level: 1, name: /Coin 1/ })).toBeInTheDocument();
});

it("has working page links in the footer, which open the page at its top", async () => {
  const scroll = vi.spyOn(window, "scrollTo");
  open();
  await userEvent.click(
    within(screen.getByRole("navigation", { name: "Pages" })).getByRole("link", { name: "Compare" }),
  );
  expect(await screen.findByRole("heading", { level: 1, name: "Compare coins" })).toBeInTheDocument();
  expect(scroll).toHaveBeenCalledExactlyOnceWith(0, 0);
});

it("welcomes visitors without asking any price service, and leads to the pages", async () => {
  open("/");
  expect(
    await screen.findByRole("heading", { level: 1, name: /How far could crypto prices move/ }),
  ).toBeInTheDocument();
  expect(screen.getByText(/weekly test forecasts for Bitcoin/)).toHaveTextContent(/The last 52 .* 45 times .* 7 times/);
  expect(requests.filter((u) => u.host !== "api.frankfurter.dev")).toHaveLength(0);
  await userEvent.click(screen.getByRole("link", { name: "Open the market" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Top 100 cryptocurrencies" })).toBeInTheDocument();
});

it("switches between dark and light, and remembers the choice", async () => {
  open();
  await userEvent.click(screen.getByRole("button", { name: "Use light mode" }));
  expect(document.documentElement.dataset.theme).toBe("light");
  expect(localStorage.getItem("theme")).toBe("light");
  await userEvent.click(screen.getByRole("button", { name: "Use dark mode" }));
  expect(document.documentElement.dataset.theme).toBe("dark");
  localStorage.removeItem("theme");
});
