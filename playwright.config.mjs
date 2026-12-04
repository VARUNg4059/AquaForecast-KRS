import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  expect: { timeout: 30000 },
  timeout: 180000,
  use: {
    baseURL: process.env.TEST_BASE_URL || "http://127.0.0.1:3101",
    channel:
      process.env.PLAYWRIGHT_CHANNEL ||
      (process.platform === "win32" ? "msedge" : "chromium"),
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run dev -- -p 3101",
    env: {
      AQUA_PLANNING_DB: ".runtime/browser-planning.db",
      AQUA_DEVICE_DB: ".runtime/browser-device.db",
      SUPABASE_URL: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
      OPERATOR_TOKEN: "",
      NEXT_DIST_DIR: ".next-e2e",
    },
    url: "http://127.0.0.1:3101/",
    reuseExistingServer: true,
    timeout: 180000,
  },
});
