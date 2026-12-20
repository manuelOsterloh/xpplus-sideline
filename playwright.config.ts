import { defineConfig } from "@playwright/test";

// These tests intentionally use the generated PWA. Dev mode has no worker.
export default defineConfig({
  testDir: "./e2e",
  workers: 2,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: {
    hasTouch: true,
    locale: "de-DE",
    viewport: { width: 1024, height: 768 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
});
