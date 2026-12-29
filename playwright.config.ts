import { defineConfig, devices } from "@playwright/test";

const URL = "http://127.0.0.1:8799";

export default defineConfig({
  testDir: "e2e",
  // With several browsers at once, opening a table sometimes hung in the local Cloudflare runtime
  // (seen on Windows; the cause is not known). One at a time is reliable.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: { baseURL: URL, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  // A port and storage of its own, so the tests never meet a table you have open in `npm run dev`.
  webServer: {
    command: "npx wrangler dev --ip 127.0.0.1 --port 8799 --inspector-port 9239 --persist-to .wrangler/e2e --log-level error",
    url: URL,
    // Wrangler's recording of local requests; it can fall behind during the tests.
    env: { X_LOCAL_OBSERVABILITY: "false" },
    timeout: 60_000,
    reuseExistingServer: false,
  },
});
