import { useState } from "react";

import { currentTheme, setTheme } from "../lib/theme";

const ICONS = {
  light:
    "M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.5 1.5M17.6 17.6l1.5 1.5M4.9 19.1l1.5-1.5M17.6 6.4l1.5-1.5",
  dark: "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z",
};

/** Shows the theme that a click switches to. */
export function ThemeSwitch() {
  const [theme, show] = useState(currentTheme);
  const other = theme === "dark" ? "light" : "dark";
  const change = () => {
    setTheme(other);
    show(other);
  };
  return (
    <button
      type="button"
      className="theme-switch"
      aria-label={`Use ${other} mode`}
      title={`Use ${other} mode`}
      onClick={change}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={ICONS[other]} />
      </svg>
    </button>
  );
}
