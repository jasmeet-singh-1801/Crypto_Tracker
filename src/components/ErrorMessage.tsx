import { ApiError } from "../api/http";

export function ErrorMessage({ error, onRetry }: { error: Error; onRetry: () => void }) {
  // CoinPaprika's "limit reached" answer lacks the header that lets a page read it, so it looks like a lost
  // connection.
  const text =
    error instanceof ApiError
      ? error.message
      : "Could not reach the price service. Either you are offline, or its limit of 60 requests an hour was reached. Try again later.";
  return (
    <div role="alert" className="panel">
      <p>{text}</p>
      <button type="button" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
