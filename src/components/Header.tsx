import { Link, NavLink } from "react-router";

import { useMoney } from "../lib/money";
import { usePreferences } from "../lib/preferences";
import type { ExchangeRate } from "../types";
import { LinkIcon } from "./LinkIcon";
import { Logo } from "./Logo";
import { ThemeSwitch } from "./ThemeSwitch";

const COMMON = ["EUR", "USD", "GBP", "INR"];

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
        <NavLink className="with-icon" to="/market">
          <LinkIcon kind="market" />
          Market
        </NavLink>
        <NavLink className="with-icon" to="/compare">
          <LinkIcon kind="compare" />
          Compare
        </NavLink>
        <NavLink className="with-icon" to="/forecast">
          <LinkIcon kind="forecast" />
          Forecast
        </NavLink>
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
