import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// jsdom has no layout: give the chart container a fixed observer and ignore scrolling.
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
// Like newer browsers, scrollTo returns a promise, which an effect must not pass on to React.
window.scrollTo = (() => Promise.resolve()) as unknown as typeof window.scrollTo;

// Pages load on demand, which can take more than the default second on a busy machine.
configure({ asyncUtilTimeout: 10_000 });

afterEach(() => {
  cleanup();
  localStorage.clear();
});
