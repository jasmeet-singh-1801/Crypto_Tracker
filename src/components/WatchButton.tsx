import { usePreferences } from "../lib/preferences";

export function WatchButton({ id, name }: { id: string; name: string }) {
  const { watchlist, toggleWatched } = usePreferences();
  const watched = watchlist.includes(id);
  return (
    <button
      type="button"
      className="star"
      aria-pressed={watched}
      aria-label={`Watch ${name}`}
      onClick={() => toggleWatched(id)}
    >
      {watched ? "★" : "☆"}
    </button>
  );
}
