import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Relative base: the site works under https://<user>.github.io/Crypto_Tracker/ and at a domain root.
export default defineConfig({
  base: "./",
  plugins: [react()],
  // Used with `VITE_API=/api npm run dev`, while the server runs on port 8000.
  server: { proxy: { "/api": "http://127.0.0.1:8000" } },
  test: {
    environment: "jsdom",
    setupFiles: "src/test/setup.ts",
    restoreMocks: true,
    testTimeout: 30_000,
    coverage: { include: ["src/**/*.{ts,tsx}"], exclude: ["src/test/**", "src/main.tsx"] },
  },
});
