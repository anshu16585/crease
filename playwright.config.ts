import { defineConfig, devices } from "@playwright/test";
import { stack } from "./tests/support/stack";

const { url, publishableKey } = stack();
const port = 3200;

export default defineConfig({
  testDir: "e2e",
  // One local database is shared, so tests run one at a time.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    ...devices["iPhone 13"],
    viewport: { width: 375, height: 812 },
    defaultBrowserType: "chromium",
    trace: "retain-on-failure",
  },
  projects: [{ name: "mobile" }],
  webServer: {
    command: `pnpm build && pnpm start`,
    url: `http://localhost:${port}/sign-in`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: publishableKey },
  },
});
