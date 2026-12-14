import { defineConfig, devices } from "@playwright/test";
import * as fs from "node:fs";

/**
 * Real-browser suite for the Abhidhammic Synthesis feature (tests/browser/*.spec.ts).
 *   npm run test:browser                      → chromium (what CI / this sandbox can run)
 *   BROWSERS=all npm run test:browser         → chromium + firefox + webkit
 *     (needs `npx playwright install firefox webkit`; the download hosts are blocked in the cloud sandbox)
 * Visual baselines live in tests/browser/__screenshots__/<platform>/ — regenerate on a new OS with
 *   npm run test:browser -- --update-snapshots
 */
const LOCAL_CHROMIUM = "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";
const executablePath =
  process.env.PW_CHROMIUM_PATH ?? (fs.existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);

const all = process.env.BROWSERS === "all";
const PORT = Number(process.env.PW_PORT ?? 8777);

export default defineConfig({
  testDir: "tests/browser",
  snapshotPathTemplate: "{testDir}/__screenshots__/{platform}/{projectName}/{testFilePath}/{arg}{ext}",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: "disabled" } },
  use: { baseURL: `http://localhost:${PORT}`, serviceWorkers: "block", trace: "off" },
  webServer: {
    command: `python3 -m http.server ${PORT}`,
    url: `http://localhost:${PORT}/index.html`,
    reuseExistingServer: true,
    timeout: 30_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], launchOptions: executablePath ? { executablePath } : {} },
    },
    ...(all
      ? [
          { name: "firefox", use: { ...devices["Desktop Firefox"] } },
          { name: "webkit", use: { ...devices["Desktop Safari"] } },
        ]
      : []),
  ],
});
