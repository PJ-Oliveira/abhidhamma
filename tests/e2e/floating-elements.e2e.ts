/** Layout faults found by exploring the live site: floating elements, short screens, hidden panels and small targets. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertSiteServed, DESKTOP, launchBrowser, openSite, PHONE, TABLET, type LaunchedBrowser, type PageSession } from './helpers.js';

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

describe('debate button', () => {
  const button = '#btn-toggle-interlocutor';
  const top = (s: PageSession, selector: string) => s.page.$eval(selector, (e) => e.getBoundingClientRect().top);
  /** Lowest point of what scrolls inside the element: its box without the bottom border. */
  const listEnd = (s: PageSession, selector: string) =>
    s.page.$eval(selector, (e) => e.getBoundingClientRect().bottom - parseFloat(getComputedStyle(e).borderBottomWidth));

  it('stays on screen on a phone, below the end of every side panel and of the study area', async () => {
    const s = await openSite(launched.browser, { hash: PAGE, viewport: PHONE });
    await s.page.waitForSelector('.seg');
    for (const panel of ['tipitaka', 'dictionary', 'history', 'search', 'settings', 'export']) {
      await s.page.click(`.rail-btn[data-panel="${panel}"]`);
      expect(await shown(s, button), panel).toBe(true);
      expect(await listEnd(s, '#side-panel'), panel).toBeLessThanOrEqual(await top(s, button));
      await s.page.click('#side-panel-close');
    }
    await s.page.click('#rail-btn-avatara');
    await s.page.waitForSelector('#reader-avatara', { visible: true });
    expect(await listEnd(s, '#reader-avatara')).toBeLessThanOrEqual(await top(s, button));
    await finish(s);
  });

  it('sits inside the page bar on a tablet, which has no bottom navigation', async () => {
    const s = await openSite(launched.browser, { hash: PAGE, viewport: TABLET });
    await s.page.waitForSelector('.seg');
    expect(await top(s, button)).toBeGreaterThanOrEqual(await top(s, '#toc-nav'));
    await finish(s);
  });
});

describe('a phone held sideways', () => {
  it('shows every rail button without moving the page; the rail scrolls by itself', async () => {
    const s = await openSite(launched.browser, { hash: PAGE, viewport: { width: 844, height: 390, mobile: true } });
    await s.page.waitForSelector('.seg');
    await s.page.focus('#rail-btn-avatara');
    const { bottom, scrolled, height } = await s.page.evaluate(() => ({
      bottom: document.getElementById('rail-btn-avatara')!.getBoundingClientRect().bottom,
      scrolled: document.documentElement.scrollTop + document.getElementById('app')!.scrollTop,
      height: innerHeight,
    }));
    expect(bottom).toBeLessThanOrEqual(height);
    expect(scrolled).toBe(0);
    await finish(s);
  });
});

describe('a closed side panel', () => {
  it('is out of reach of the keyboard, and back in reach when opened', async () => {
    const s = await openSite(launched.browser, { hash: PAGE, viewport: DESKTOP });
    await s.page.waitForSelector('#tree .node-label');
    const focusable = () =>
      s.page.$eval('#tree .node-label', (e) => {
        (e as HTMLElement).focus();
        const took = document.activeElement === e;
        (e as HTMLElement).blur();
        return took;
      });
    expect(await focusable()).toBe(true);
    await s.page.click('#panel-collapse');
    expect(await focusable()).toBe(false);
    await s.page.click('#panel-collapse');
    await s.page.waitForSelector('#tree .node-label', { visible: true });
    expect(await focusable()).toBe(true);
    await finish(s);
  });
});

describe('small controls', () => {
  const size = (s: PageSession, selector: string) =>
    s.page.$eval(selector, (e) => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height));

  it('the bookmark button and the export choices are at least 24 px targets', async () => {
    const s = await openSite(launched.browser, { hash: PAGE, viewport: DESKTOP });
    await s.page.waitForSelector('.bookmark-toggle');
    expect(await size(s, '.bookmark-toggle')).toBeGreaterThanOrEqual(24);
    await s.page.click('.rail-btn[data-panel="export"]');
    await s.page.select('#export-work', 'dhammasangani');
    await s.page.waitForSelector('#export-panel-body input[type="checkbox"]', { visible: true });
    expect(await s.page.$eval('#export-panel-body input[type="checkbox"]', (e) => e.closest('label')!.getBoundingClientRect().height)).toBeGreaterThanOrEqual(24);
    await finish(s);
  });

  it('the study title is in the language of the page', async () => {
    for (const [lang, title] of [['pt', 'Estudo do Abhidhammāvatāra'], ['es', 'Estudio del Abhidhammāvatāra'], ['en', 'Study Abhidhammāvatāra']] as const) {
      const s = await openSite(launched.browser, { hash: '#/settings', viewport: DESKTOP });
      await s.page.select('#setting-lang', lang);
      await s.page.click('#rail-btn-avatara');
      await s.page.waitForSelector('#reader-avatara h1');
      expect(await s.page.$eval('#reader-avatara h1', (e) => e.textContent)).toBe(title);
      await finish(s);
    }
  });
});
