/**
 * All my websites share an address, so they share this key and a visitor chooses only once. index.html
 * reads it first.
 */
const KEY = "theme";
type Theme = "dark" | "light";

export const currentTheme = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage can be blocked. The choice then lasts until the page is closed.
  }
}
