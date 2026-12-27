/** The two things that float over the page: the support card and the debate button. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertSiteServed, DESKTOP, launchBrowser, openSite, PHONE, type LaunchedBrowser, type PageSession } from './helpers.js';

let launched: LaunchedBrowser;
beforeAll(async () => {
  await assertSiteServed();
  launched = await launchBrowser();
});
afterAll(async () => {
  await launched?.close();
});

const PAGE = '#/dhammasangani/mula/1';
const shown = (s: PageSession, selector: string) => s.page.$eval(selector, (e) => (e as HTMLElement).checkVisibility());
const finish = async (s: PageSession) => {
  await s.dispose();
  expect([s.pageErrors, s.consoleErrors, s.httpErrors]).toEqual([[], [], []]);
};

describe('support card', () => {
  it('can be closed, in the language of the page, and stays closed after a reload', async () => {
    const s = await openSite(launched.browser, { hash: PAGE, viewport: DESKTOP });
    await s.page.waitForSelector('.donate-close', { visible: true });
    expect(await s.page.$eval('.donate-close', (e) => e.getAttribute('aria-label'))).toBe('Close support message');
    await s.page.click('.donate-close');
    expect(await shown(s, '#donate-card')).toBe(false);
    await s.page.reload({ waitUntil: 'networkidle0' });
    await s.page.waitForSelector('.seg');
    expect(await shown(s, '#donate-card')).toBe(false);
    await finish(s);
  });
});

describe('debate button on a phone', () => {
  const button = '#btn-toggle-interlocutor';

  it('leaves while a side panel or the study area covers the screen, and comes back', async () => {
    const s = await openSite(launched.browser, { hash: PAGE, viewport: PHONE });
    await s.page.waitForSelector('.seg');
    expect(await shown(s, button)).toBe(true);
    for (const panel of ['tipitaka', 'dictionary', 'history', 'search', 'settings', 'export']) {
      await s.page.click(`.rail-btn[data-panel="${panel}"]`);
      expect(await shown(s, button), panel).toBe(false);
      await s.page.click('#side-panel-close');
      expect(await shown(s, button), `${panel} closed`).toBe(true);
    }
    await s.page.click('#rail-btn-avatara');
    await s.page.waitForSelector('#reader-avatara', { visible: true });
    expect(await shown(s, button)).toBe(false);
    await finish(s);
  });

  it('stays while the debate is open, so that it can be closed', async () => {
    const s = await openSite(launched.browser, { hash: PAGE, viewport: PHONE });
    await s.page.waitForSelector('.seg');
    await s.page.click(button);
    await s.page.waitForSelector(`${button}[aria-expanded="true"]`);
    await s.page.click('.rail-btn[data-panel="settings"]');
    expect(await shown(s, button)).toBe(true);
    await s.page.click(button);
    expect(await shown(s, button)).toBe(false);
    await finish(s);
  });
});
