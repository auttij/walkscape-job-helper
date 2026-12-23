import { defineConfig, devices } from "@playwright/test";

// The tests open a page with made-up data as a file. Run npm run build first.
export default defineConfig({
  timeout: 10_000,
  testDir: "./e2e",
  forbidOnly: !!process.env.CI,
  fullyParallel: true,
  reporter: [["list"]],
  use: { ...devices["Desktop Chrome"], offline: true, locale: "en-GB", timezoneId: "UTC" },
});
