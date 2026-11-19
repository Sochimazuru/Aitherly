import { defineConfig } from "vitest/config";

import { testEnv } from "./tests/integration/test-env";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "unit", include: ["modules/*/test/**/*.test.ts", "packages/*/test/**/*.test.ts", "scripts/test/**/*.test.ts"], environment: "node" } },
      {
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          environment: "node",
          env: testEnv(),
          testTimeout: 90_000,
          hookTimeout: 180_000,
          fileParallelism: false,
          // One process for every integration file: they share one database and run an in-process worker.
          pool: "forks",
          poolOptions: { forks: { singleFork: true } },
          globalSetup: ["tests/integration/global-setup.ts"],
        },
      },
    ],
  },
});
