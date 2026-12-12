# Crypto Tracker

**[Open the website](https://jasmeet-singh-1801.github.io/Crypto_Tracker/)**

Live prices for the 100 largest cryptocurrencies, and a machine learning forecast of how far each price may move in
the next 7 days. The site shows how often its forecasts were right, including the misses.

![Welcome page with a year of past Bitcoin forecasts, hits and misses](docs/welcome.png)

- **Forecasts that are checked**: on later dates the model had not seen, 80.6% of real prices fell inside its 80%
  range. The server saves new forecasts every day and compares them with the real price a week later.
- **Prices and comparisons**: market, coin details and a comparison of up to four coins, in more than 100 currencies.
- **No account or API key**: one command starts everything with Docker.
- **Keeps working** when the main price service refuses requests, by switching to a second one.

Built with React, TypeScript, Vite, TanStack Query and Recharts; Python, scikit-learn, pandas, FastAPI and SQLite;
Docker and GitHub Actions.

## Run it

Needs Docker with Compose.

```bash
docker compose up --build --detach
```

Open http://localhost:8000. The first training starts at once and takes a few minutes; until then the site uses
the model stored in this repository.

| | |
| --- | --- |
| See what the worker does | `docker compose logs -f worker` |
| Stop | `docker compose down` |
| Stop and delete all saved forecasts | `docker compose down --volumes` |

Forecasts are saved only while the worker runs. Days when it is off are missing from the live results, because a
forecast must be saved before its result is known.

### Where the models and forecasts are stored

The worker keeps every model and forecast in an SQLite database in the Docker volume `data`. **Forecast > Model
status** on the website shows the model in use, past trainings, the next training and any problems.

Once a day the worker also copies the database to `backups/` in this folder and keeps the last 30 copies. They are not
part of the repository. On Linux the folder must belong to user ID 1000, the user inside the container. To go back
to a copy, with its date in the third command:

```bash
docker compose stop
docker compose run --rm worker sh -c 'rm -f /data/crypto.db-wal /data/crypto.db-shm'
docker compose run --rm worker cp /backups/crypto-2026-12-12.db /data/crypto.db
docker compose start
```

## Pages

- **Welcome**: what the site does, with a year of real test forecasts.
- **Market**: totals, biggest rises and falls, and a table with search, sorting, 7-day charts and a watchlist.
- **Coin**: click any row. Details, forecast, price and volume from 24 hours to 1 year, and risk measures.
- **Compare**: return, risk and correlation of up to four coins. The address holds the choice, so it can be shared.
- **Forecast**: the ranges for 22 coins, a year of past forecasts, the test results, the live
  results, and the status of the worker and its models.

Every page has a dark and a light theme. The switch is in the header, and the browser remembers the choice.

![Market page with market totals, the biggest movers and the coin table](docs/market.png)
![Bitcoin page with details, forecast and price history](docs/coin.png)
![Compare page with four coins over one year](docs/compare.png)
![Forecast page: predicted against real movement, and the test results](docs/forecast.png)

## How it works

![Diagram: the browser gets prices directly from the price services. The worker saves forecasts in SQLite, and the web server sends them to the browser](docs/how-it-works.svg)

- The **worker** looks for work every hour. It downloads each finished day's prices, saves a forecast for each coin,
  compares the forecasts from a week earlier with the real price, and trains a new model every 7 days.
- The **web server** serves the website, the current model, the live results and the worker's status.
- The **browser** gets prices directly from the price services, and calculates the current ranges from the model.

The website also works without the server, for example on GitHub Pages. It then uses the stored model and has no
live results.

## Forecast

In a first test, predicting whether the price rises or falls the next day was no better than guessing (50.7%
right, against 50.3%). How *much* a price moves can be predicted somewhat, so that is what the model does:

1. A ridge regression predicts the daily volatility of the next 7 days from the volatility of the last 7, 30 and
   90 days and the returns of the last 7 and 30 days.
2. The range is the last finished day's average price × exp(*q* × volatility). *q* are the 10% and 90% quantiles
   in the training data, so the range should be right 8 times out of 10.

The range is for **one day's average price, 7 days later**. The price can leave it before then.

Results from 2023-01-01 to 2026-12-04. Every quarter was forecast by a model trained only on earlier data. The
simple guess is that the next week will be as volatile as the last 30 days.

| | 16 training coins, later dates | 6 coins never trained on |
| --- | --- | --- |
| Real prices inside the range (goal: 80%) | 80.6% | 79.3% |
| Error of the predicted volatility, against the simple guess | 9.4% lower | 10.5% lower |
| Error of the range (quantile loss), against the simple guess | 2.4% lower | 3.1% lower |
| Quarters in which the range was better | 13 of 16 | 15 of 16 |
| Correlation of predicted and real volatility (simple guess) | 0.57 (0.55) | 0.50 (0.48) |
| The same within one coin, on average | 0.37 | 0.42 |

### Would a more complex model be better?

`python -m ml.compare` tests other inputs and methods on 2023 to 2025. The table shows how much lower the error is
than with the simple guess.

| Model | Volatility: training coins / new coins | Range: training coins / new coins |
| --- | --- | --- |
| **Ridge regression (used)** | 10.0% / 11.1% | **2.3% / 3.3%** |
| Ridge + daily high and low | 11.0% / 12.7% | 1.8% / 3.1% |
| Ridge + high and low + Bitcoin's volatility | 10.8% / 12.5% | 1.7% / 2.9% |
| Gradient boosting | 7.7% / 9.6% | 1.6% / 2.4% |
| Gradient boosting + high and low | 9.7% / 12.4% | 1.4% / 2.7% |

Daily highs and lows improve the predicted volatility a little, but none of these gives a better range, so the
simplest model stays.

Limits:

- The gain in the range itself is small.
- The coins were chosen from those that are large today. Coins that failed are missing, so results for small
  coins can be worse.
- Forecasts of neighbouring days and of different coins are related, so the number of independent tests is much
  smaller than the number of forecasts.
- There is no forecast for coins with less than 91 days of history, or with movements outside the training
  data, such as stablecoins.

This is not financial advice.

### Training

The server's worker downloads all daily prices since 2020 and trains every 7 days (`RETRAIN_DAYS` in
`compose.yaml`). A new model replaces the old one only if it beats the simple guess and its range holds 75% to 85%
of the time. A week adds little to almost seven years of prices, so expect small changes: retraining keeps the
model current, it does not make it much better.

To replace the stored model in `src/data/` by hand, under the same conditions:

```bash
python -m ml.train
```

The website calculates forecasts in TypeScript. `ml/parity.json` is a fixed example that both test suites check,
so the two versions cannot drift apart unnoticed.

## Data

| Source | Used for | Limits |
| --- | --- | --- |
| [CoinPaprika](https://docs.coinpaprika.com) | Coin list, details, market totals; history of coins that Binance does not trade | 60 requests an hour per visitor. Personal, non-commercial use |
| [CoinLore](https://www.coinlore.com/cryptocurrency-data-api) | Coin list and market totals when CoinPaprika refuses | About one request a second |
| [Binance Vision](https://data.binance.vision) | Price history and training data | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), non-commercial |
| [Frankfurter](https://frankfurter.dev) | Daily central bank exchange rates | None stated |

- The server does not pass on prices, because CoinPaprika's [terms](https://coinpaprika.com/terms-of-use/) do not
  allow it. The browser keeps the last prices for an hour, so a reload normally needs no new request.
- While CoinLore is in use, the page says so. Coin descriptions and record prices are then missing, and coins that
  Binance does not trade have no history. The 7-day changes come from Binance, because most of CoinLore's had the
  wrong sign in our check.
- Symbols are not unique. Binance history is used only if its last price is within 5% of the coin's listed price.
- Historical prices are averages of each day or hour, not closing prices. They are in US dollars and converted at
  the latest exchange rate, so charts do not show past changes in the exchange rate.

## How risk is calculated

The measures use US dollar prices *p* (hourly for the 24-hour period, otherwise daily).

- **Largest fall from a high**: the maximum of 1 − *pₜ* / (highest price up to *t*).
- **Volatility**: the sample standard deviation of ln(*pₜ* / *pₜ₋₁*), times √(periods per year). A year has 365
  days. Average prices are smoother than closing prices, so the result is lower: about 20% in our comparison.
- **Correlation**: Pearson correlation of the daily values of ln(*pₜ* / *pₜ₋₁*).

## Development

Needs Node.js 20.19 or newer, and Python 3.12 for the model and server.

```bash
npm ci
npm run dev            # http://localhost:5173
```

All checks must pass before a change is merged:

```bash
npm run lint
npm run test:coverage
npm run build          # type check, then static site in dist/

pip install -r requirements-dev.txt
ruff format --check ml server && ruff check ml server
python -m pytest ml server
```

To develop with the server, run `uvicorn server.app:app` and `python -m server.worker`, then start the website with
`VITE_API=/api npm run dev`.

## Structure

```
src/api/         clients for the four data sources, response checks, caching
src/lib/         forecast, risk, comparison, formatting, saved preferences and prices
src/components/  table, charts and smaller parts
src/pages/       one file per page
src/data/        trained model, test results and past forecasts, written by ml/train.py
ml/              training, evaluation and their tests
server/          worker (daily forecasts, retraining), web server, SQLite storage, backups and their tests
docs/            screenshots
```

## Deployment

On every push to `main`, GitHub Actions checks the website, the Python code and the Docker image, and publishes the
static site to GitHub Pages. This needs **Settings > Pages > Source** set to **GitHub Actions** once.

A second workflow trains a new model every month and offers it as a download. It never changes the repository.

## Licence

The code is under the [MIT licence](LICENSE). The trained model and its data files in `src/data/` are not: they are
derived from Binance data and are under CC BY-NC-SA 4.0, see [ml/LICENSE.md](ml/LICENSE.md). The data services
allow non-commercial use only.
