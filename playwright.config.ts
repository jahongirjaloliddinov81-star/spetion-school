import { defineConfig, devices } from "@playwright/test";

// End-to-end tests run against a running app (npm run build && npm start) connected to a
// Supabase project seeded with supabase/seed.sql (demo data). Set E2E_BASE_URL to override.
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["html", { open: "never", outputFolder: "e2e-report" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    channel: process.env.E2E_CHANNEL ?? "chrome",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"], channel: process.env.E2E_CHANNEL ?? "chrome", viewport: { width: 1440, height: 900 } } }],
});
