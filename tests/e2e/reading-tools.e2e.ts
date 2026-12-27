/** The dossier toolbar, and the way from an inflected word in a text to its dictionary entry. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Page } from 'puppeteer';
import { t } from '../../src/i18n.js';
import { assertSiteServed, launchBrowser, openSite, type LaunchedBrowser, type PageSession } from './helpers.js';

let launched: LaunchedBrowser;
let s: PageSession;
let page: Page;
beforeAll(async () => {
  await assertSiteServed();
  launched = await launchBrowser();
});
afterAll(async () => {
  await launched?.close();
});
const open = (hash: string) => async (): Promise<() => Promise<void>> => {
  s = await openSite(launched.browser, { hash });
  page = s.page;
  return async () => {
    await s.dispose();
    expect([s.pageErrors, s.consoleErrors, s.httpErrors]).toEqual([[], [], []]);
  };
};
const goTo = (hash: string): Promise<void> => page.evaluate((h) => { location.hash = h; }, hash);

describe('dossier toolbar', () => {
  beforeEach(open('#/dossier/sukkhavipassaka'));
  beforeEach(async () => void (await page.waitForSelector('.dossier-passage-card')));

  const status = () => page.$eval('#dossier-status', (e) => e.textContent);
  const visibleParts = () => page.$$eval('.dossier-stratum-section', (list) => list.filter((e) => !(e as HTMLElement).hidden).map((e) => (e as HTMLElement).dataset.stratum));

  it('the text grows up to 24 px and shrinks down to 15 px, and each size is announced', async () => {
    const size = () => page.$eval('.dossier-root', (e) => (e as HTMLElement).style.getPropertyValue('--dossier-font-size'));
    const height = () => page.$eval('.dossier-passage-card p', (e) => parseFloat(getComputedStyle(e).fontSize));
    const normal = await height();
    for (let i = 0; i < 8; i++) await page.click('#dossier-font-inc');
    expect(await size()).toBe('24px');
    expect(await status()).toBe(`${t('dossierTextSizeLabel', 'en')} 24px`);
    expect(await height()).toBeGreaterThan(normal);
    for (let i = 0; i < 12; i++) await page.click('#dossier-font-dec');
    expect(await size()).toBe('15px');
    expect(await height()).toBeLessThan(normal);
    await page.click('#dossier-font-reset');
    expect(await size()).toBe('18px');
    expect(await height()).toBe(normal);
  });

  it('each filter shows its own part; a link to a hidden passage brings all parts back', async () => {
    const all = await visibleParts();
    for (const filter of ['sutta', 'commentary', 'counter']) {
      await page.click(`.dossier-filter-btn[data-filter="${filter}"]`);
      expect(await visibleParts()).toEqual(all.filter((p) => p === filter));
      expect(await page.$$eval('.dossier-filter-btn[aria-pressed="true"]', (b) => b.map((e) => (e as HTMLElement).dataset.filter))).toEqual([filter]);
      expect(await status()).toBe(await page.$eval(`.dossier-filter-btn[data-filter="${filter}"]`, (e) => e.textContent!.trim()));
    }
    const hidden = await page.$eval('.dossier-stratum-section[hidden] .dossier-passage-card', (e) => (e as HTMLElement).dataset.passageNum);
    await goTo(`#/dossier/sukkhavipassaka?p=${hidden}`);
    await page.waitForSelector(`.dossier-passage-card[data-passage-num="${hidden}"].seg-flash`, { visible: true });
    expect(await visibleParts()).toEqual(all);
  });

  it('is one Tab stop: the arrow keys, Home and End move between the buttons', async () => {
    const names = await page.$$eval('.dossier-toolbar button', (list) => list.map((b) => b.id || (b as HTMLElement).dataset.filter));
    const focused = () => page.evaluate(() => document.activeElement!.id || (document.activeElement as HTMLElement).dataset.filter);
    await page.focus('.dossier-toolbar button');
    for (const [key, place] of [['ArrowRight', 1], ['End', names.length - 1], ['ArrowRight', 0], ['ArrowLeft', names.length - 1], ['Home', 0]] as const) {
      await page.keyboard.press(key);
      expect(await focused()).toBe(names[place]);
    }
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => Boolean(document.activeElement!.closest('.dossier-toolbar')))).toBe(false);
  });

  it('changes language in place', async () => {
    await page.click('.rail-btn[data-panel="settings"]');
    for (const lang of ['pt', 'es', 'en'] as const) {
      await page.select('#setting-lang', lang);
      await page.waitForFunction((l) => document.documentElement.lang === l, {}, lang);
      expect(await page.$eval('#dossier-font-inc', (e) => [e.getAttribute('aria-label'), (e as HTMLElement).title])).toEqual([t('dossierFontInc', lang), t('dossierFontInc', lang)]);
      expect(await page.$eval('.dossier-font-label', (e) => e.textContent)).toBe(t('dossierTextSizeLabel', lang));
      expect(await page.$$eval('[data-dossier-lang]', (list) => [...new Set(list.filter((e) => !(e as HTMLElement).hidden).map((e) => (e as HTMLElement).dataset.dossierLang))])).toEqual([lang]);
    }
  });
});

describe('dictionary: from the word in the text to its entry', () => {
  beforeEach(open('#/dictionary'));

  it('declined, conjugated, joined and negated words lead to their headword', async () => {
    const HEADWORD: Record<string, string> = {
      'dhammānaṃ': 'dhamma', 'dhammehi': 'dhamma', 'vedanānaṃ': 'vedanā', 'vedanāya': 'vedanā', 'jhānaṃ': 'jhāna', 'jātiyā': 'jāti',
      'ārammaṇe': 'ārammaṇa', 'paccayena': 'paccaya', 'paccayo': 'paccaya', 'hetū': 'hetu', 'samādhissa': 'samādhi', 'bhikkhūnaṃ': 'bhikkhu',
      'rūpāni': 'rūpa', 'saññino': 'saññī', 'arahato': 'arahant', 'cetasikehi': 'cetasika', 'navahi': 'nava', 'uppajjanti': 'uppajjati',
      'hotīti': 'hoti', 'natthīti': 'natthi', 'nakusalo': 'nakusala', 'nevadassanena': 'nevadassana', 'kāyaviññāṇaṃ': 'kāyaviññāṇa', 'maggaphalāni': 'maggaphala',
    };
    await page.waitForFunction((hint) => document.querySelector('#dict-results')!.textContent === hint, {}, t('typeToSearch', 'en'));
    const found = await page.evaluate((words) => {
      const input = document.querySelector<HTMLInputElement>('#dict-search')!;
      return Object.fromEntries(words.map((word) => {
        input.value = word;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return [word, document.querySelector('#dict-results .dict-entry .headword')?.firstChild?.textContent?.trim()];
      }));
    }, Object.keys(HEADWORD));
    expect(found).toEqual(HEADWORD);
  });
});
