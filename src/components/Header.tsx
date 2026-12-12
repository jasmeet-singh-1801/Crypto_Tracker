import { Link, NavLink } from "react-router";

import { useMoney } from "../lib/money";
import { usePreferences } from "../lib/preferences";
import type { ExchangeRate } from "../types";
import { Logo } from "./Logo";
import { ThemeSwitch } from "./ThemeSwitch";

const COMMON = ["INR", "USD", "EUR", "GBP"];

const option = (r: ExchangeRate) => (
  <option key={r.code} value={r.code}>
    {r.name} ({r.code})
  </option>
);

export function Header() {
  const { currency: chosen, setCurrency } = usePreferences();
  const { rates = [], missing } = useMoney();
  return (
    <header className="site-header">
      <Link to="/" className="logo">
        <Logo />
        Crypto Tracker
      </Link>
      <nav aria-label="Main">
        <NavLink to="/market">Market</NavLink>
        <NavLink to="/compare">Compare</NavLink>
        <NavLink to="/forecast">Forecast</NavLink>
      </nav>
      <label>
        Currency{" "}
        <select value={chosen} onChange={(e) => setCurrency(e.target.value)}>
          {!rates.some((r) => r.code === chosen) && <option>{chosen}</option>}
          <optgroup label="Common">
            {COMMON.flatMap((code) => rates.filter((r) => r.code === code)).map(option)}
          </optgroup>
          <optgroup label="All">{rates.filter((r) => !COMMON.includes(r.code)).map(option)}</optgroup>
        </select>
      </label>
      <ThemeSwitch />
      {missing && <p role="status">There is no exchange rate for {chosen} right now. Amounts are in US dollars.</p>}
    </header>
  );
}
