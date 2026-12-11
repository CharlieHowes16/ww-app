import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  use: {
    ...devices["iPhone 13"],
    baseURL: "http://127.0.0.1:3210",
    // A controlling service worker hides requests from page.route.
    serviceWorkers: "block",
  },
  webServer: {
    command: "npx next start -p 3210",
    url: "http://127.0.0.1:3210/login",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
