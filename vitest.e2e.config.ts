import { defineConfig } from 'vitest/config';

// End-to-end suite: drives the real site (default http://localhost:8765/) in
// headless Chrome. Runs in a Node environment; each test talks to the browser
// through puppeteer. Run with `npm run test:e2e`.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/e2e/**/*.e2e.ts'],
    testTimeout: 180000,
    hookTimeout: 180000,
    // Each file launches its own Chrome and the site is a single static server:
    // run files one at a time to keep results deterministic.
    fileParallelism: false,
    maxWorkers: 1,
  },
});
