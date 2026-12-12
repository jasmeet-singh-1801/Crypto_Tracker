import { useQuery } from "@tanstack/react-query";

import { binanceHistoryQuery } from "../api/queries";
import { sparklinePath } from "../lib/sparkline";
import type { Coin } from "../types";

const WIDTH = 96;
const HEIGHT = 28;

/** Empty for coins Binance does not trade. Decorative: the 7-day change carries the value. */
export function Sparkline({ coin }: { coin: Coin }) {
  const { data } = useQuery(binanceHistoryQuery(coin, 7));
  return (
    <svg className="sparkline" width={WIDTH} height={HEIGHT} aria-hidden="true">
      {data && (
        <path
          d={sparklinePath(
            data.map((p) => p.price),
            WIDTH,
            HEIGHT,
          )}
        />
      )}
    </svg>
  );
}
