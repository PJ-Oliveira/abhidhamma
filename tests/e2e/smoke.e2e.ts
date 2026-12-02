import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertSiteServed, launchBrowser, openSite, type LaunchedBrowser } from './helpers.js';

describe('harness smoke', () => {
  let launched: LaunchedBrowser;
  beforeAll(async () => {
    await assertSiteServed();
    launched = await launchBrowser();
  });
  afterAll(async () => {
    await launched?.close();
  });

  it('loads the home page with no page errors', async () => {
    const s = await openSite(launched.browser);
    try {
      expect(await s.page.title()).toBe('Abhidhamma Piṭaka');
      expect(s.pageErrors).toEqual([]);
      expect(s.consoleErrors).toEqual([]);
      expect(s.httpErrors).toEqual([]);
    } finally {
      await s.dispose();
    }
  });
});
