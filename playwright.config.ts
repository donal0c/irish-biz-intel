import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30000,
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  webServer: {
    command: "npx tsx tests/e2e/serve-fixture.ts",
    url: "http://127.0.0.1:3100/health",
    reuseExistingServer: false,
    timeout: 120000,
  },
});
