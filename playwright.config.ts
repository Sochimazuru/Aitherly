import { defineConfig, devices } from "@playwright/test";

/**
 * Browser journeys A–F against the running local stack (`pnpm dev`, seeded database).
 * Timeouts are generous: the first request to each route compiles it in Next dev mode.
 */
export default defineConfig({
  testDir: "apps/web/e2e",
  globalSetup: "./apps/web/e2e/warm-up.ts",
  timeout: 15 * 60_000,
  expect: { timeout: 90_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["json", { outputFile: "test-results/e2e-results.json" }]],
  use: {
    baseURL: process.env.WEB_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    navigationTimeout: 240_000,
    actionTimeout: 90_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
});
