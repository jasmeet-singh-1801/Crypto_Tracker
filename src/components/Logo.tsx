/** A price line that ends inside a forecast range. The same drawing is in public/icon.svg. */
export function Logo() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#eebc1d" />
      <rect x="20.5" y="5" width="6" height="18" rx="3" fill="#fff8e1" />
      <path d="M5 23.5 10 17l4.5 4 9-8.5" className="logo-line" />
      <circle cx="23.5" cy="12.5" r="2.5" fill="#14161a" />
    </svg>
  );
}
