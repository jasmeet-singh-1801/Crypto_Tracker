import { useQuery } from "@tanstack/react-query";

import { API, type ServerStatus } from "../api/forecast";
import { serverStatusQuery } from "../api/queries";
import { formatDate, formatDay, formatMoment } from "../lib/dates";
import { formatShare } from "../lib/format";
import { ErrorMessage } from "./ErrorMessage";

const moment = (date: string) => formatMoment(Date.parse(date));

/** The worker does a round every hour, so after two hours without one it is probably off. */
const SILENT_AFTER = 2 * 60 * 60_000;

function workerState(round: ServerStatus["last_round"], now: number) {
  if (!round) return "First round running";
  if (now - Date.parse(round.finished_at) > SILENT_AFTER) return "Not running";
  return round.problems.length > 0 ? "Running, with problems" : "Running";
}

function Status({ status, now }: { status: ServerStatus; now: number }) {
  const { last_round: round, trainings, current_model: current } = status;
  const inUse = trainings.find((t) => t.id === current);
  const due = round && Date.parse(round.next_training);
  return (
    <>
      <dl className="stats">
        <div>
          <dt>Worker</dt>
          <dd>{workerState(round, now)}</dd>
          {round && <small>Last round {moment(round.finished_at)}</small>}
        </div>
        <div>
          <dt>Model in use</dt>
          <dd>{current === null ? "Stored copy" : `Model ${current}`}</dd>
          <small>
            {current === null
              ? "The first training is not finished"
              : inUse
                ? `Trained ${moment(inUse.created_at)}`
                : "Newer trainings were rejected"}
          </small>
        </div>
        <div>
          <dt>Next training</dt>
          <dd>{due === null ? "–" : due <= now ? "Next round" : formatDay(due)}</dd>
          {due !== null && due > now && <small>After {formatMoment(due)}</small>}
        </div>
        <div>
          <dt>Waiting for a result</dt>
          <dd>{status.waiting} forecasts</dd>
          {status.next_result && <small>Next for {formatDate(status.next_result)}</small>}
        </div>
        <div>
          <dt>Last backup</dt>
          <dd>{status.last_backup ? formatDate(status.last_backup) : "None yet"}</dd>
          <small>One a day</small>
        </div>
      </dl>
      {round && round.problems.length > 0 && (
        <p role="alert">Last round: {round.problems.join(". ")}. The worker tries again every hour.</p>
      )}
      {trainings.length > 0 && (
        <div className="scroll">
          <table aria-label="Latest trainings">
            <thead>
              <tr>
                <th scope="col">Model</th>
                <th scope="col">Trained</th>
                <th scope="col">Result</th>
                <th scope="col" className="number">
                  Inside the range in the test
                </th>
                <th scope="col" className="number">
                  Forecasts made
                </th>
              </tr>
            </thead>
            <tbody>
              {trainings.map((t) => (
                <tr key={t.id}>
                  <th scope="row">{t.id}</th>
                  <td>{moment(t.created_at)}</td>
                  <td>
                    {t.rejected ? `Rejected: ${t.rejected}` : t.id === current ? "Passed, in use" : "Passed, replaced"}
                  </td>
                  <td className="number">{t.inside === null ? "–" : formatShare(t.inside)}</td>
                  <td className="number">{t.forecasts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted">
        Every hour the worker looks for new prices. Once a day it saves a forecast for each coin, and every few days it
        trains a new model. That model is used only if it beats the simple guess and its ranges hold 75% to 85% of the
        time.
      </p>
    </>
  );
}

export function ModelStatus({ trainedTo }: { trainedTo: string }) {
  const { data, error, refetch, dataUpdatedAt } = useQuery(serverStatusQuery);
  if (API === undefined) {
    return (
      <p>
        This copy of the website has no server. It uses a stored model, trained on data up to {formatDate(trainedTo)},
        with the latest prices. The version with Docker trains a new model every week and checks its own forecasts;{" "}
        <a href="https://github.com/jasmeet-singh-1801/Crypto_Tracker#run-it">see how to run it</a>.
      </p>
    );
  }
  if (error) return <ErrorMessage error={error} onRetry={() => void refetch()} />;
  return data ? <Status status={data} now={dataUpdatedAt} /> : <p role="status">Loading the status…</p>;
}
