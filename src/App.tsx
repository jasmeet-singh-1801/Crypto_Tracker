import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useState } from "react";
import { Link, Route, Routes, useLocation, useNavigationType } from "react-router";

import { ApiError } from "./api/http";
import { Footer } from "./components/Footer";
import { Header } from "./components/Header";
import { PreferencesProvider } from "./lib/preferences";
import { MarketPage } from "./pages/MarketPage";

// Loaded only when opened: most of these pages need the chart library or the model, which are large.
const WelcomePage = lazy(() => import("./pages/WelcomePage"));
const CoinPage = lazy(() => import("./pages/CoinPage"));
const ComparePage = lazy(() => import("./pages/ComparePage"));
const ForecastPage = lazy(() => import("./pages/ForecastPage"));

const createClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        // Repeating a request does not help when the coin is unknown or the limit is reached.
        retry: (failures, error) => failures < 2 && !(error instanceof ApiError && error.status && error.status < 500),
      },
    },
  });

/** A new page starts at the top; going back keeps the browser's own position. */
function useScrollToTop() {
  const { pathname } = useLocation();
  const action = useNavigationType();
  useEffect(() => {
    if (action === "PUSH") window.scrollTo(0, 0);
  }, [pathname, action]);
}

export function App() {
  useScrollToTop();
  const [client] = useState(createClient);
  return (
    <QueryClientProvider client={client}>
      <PreferencesProvider>
        <Header />
        <main>
          <Suspense fallback={<p role="status">Loading…</p>}>
            <Routes>
              <Route path="/" element={<WelcomePage />} />
              <Route path="/market" element={<MarketPage />} />
              <Route path="/coins/:id" element={<CoinPage />} />
              <Route path="/compare" element={<ComparePage />} />
              <Route path="/forecast" element={<ForecastPage />} />
              <Route
                path="*"
                element={
                  <p>
                    This page does not exist. <Link to="/market">See all coins</Link>
                  </p>
                }
              />
            </Routes>
          </Suspense>
        </main>
        <Footer />
      </PreferencesProvider>
    </QueryClientProvider>
  );
}
