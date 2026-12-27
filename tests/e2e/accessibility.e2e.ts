/** Checks every screen against the WCAG 2.2 A and AA rules of axe-core, in each language and on a phone. */
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Page } from 'puppeteer';
import { assertSiteServed, BASE_URL, DESKTOP, launchBrowser, openSite, PHONE, sleep, type LaunchedBrowser, type PageSession, type Viewport } from './helpers.js';

const AXE = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const LAB = '#srs-mnemonic-main';
const AV = '#reader-avatara';

/** Clicks an element that must be there, wherever it is on the page. */
const press = (page: Page, selector: string): Promise<void> => page.$eval(selector, (e) => (e as HTMLElement).click());
const type = async (page: Page, selector: string, text: string): Promise<void> => {
  await page.$eval(selector, (e, v) => { (e as HTMLInputElement).value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, text);
};
const lab = (...clicks: string[]) => async (page: Page): Promise<void> => {
  await page.waitForSelector(`${LAB} .mnem-title`, { visible: true });
  await sleep(500);
  for (const c of clicks) await press(page, `${LAB} ${c}`);
};
const avatara = (ready: string, ...clicks: string[]) => async (page: Page): Promise<void> => {
  await page.waitForSelector(`${AV} ${ready}`, { visible: true });
  for (const c of clicks) {
    await page.waitForSelector(`${AV} ${c}`);
    await press(page, `${AV} ${c}`);
    await sleep(150);
  }
};

interface Screen { name: string; hash: string; open?: (page: Page) => Promise<void> }
const SCREENS: Screen[] = [
  { name: 'welcome', hash: '#/tipitaka' },
  { name: 'canonical text', hash: '#/tipitaka/dhammasangani/mula/0', open: async (p) => void (await p.waitForSelector('#content .seg')) },
  { name: 'text with notes', hash: '#/tipitaka/dhammasangani/attha/0', open: async (p) => void (await p.waitForSelector('#content .seg')) },
  {
    name: 'chapter list open', hash: '#/tipitaka/dhammasangani/mula/0', open: async (p) => {
      await p.waitForSelector('#content .seg');
      await press(p, '#chapter-nav button');
    },
  },
  { name: 'modern book', hash: '#/tipitaka/abhidhamma-in-daily-life/texto/0', open: async (p) => void (await p.waitForSelector('#content .seg')) },
  { name: 'dossier', hash: '#/dossier/sukkhavipassaka', open: async (p) => void (await p.waitForSelector('.dossier-passage-card')) },
  {
    name: 'dictionary', hash: '#/dictionary?q=kusala', open: async (p) => void (await p.waitForSelector('#dict-results > *')),
  },
  { name: 'search', hash: '#/search', open: async (p) => { await type(p, '#search-input', 'kusala'); await p.waitForSelector('#search-results [role="button"], #search-results button, #search-results li', { timeout: 20000 }); } },
  { name: 'history', hash: '#/history' },
  { name: 'export', hash: '#/export' },
  { name: 'settings', hash: '#/settings' },
  { name: 'debate', hash: '#/tipitaka', open: async (p) => {
    await press(p, '#btn-toggle-interlocutor');
    await p.waitForSelector('#interlocutor-container select');
  } },
  { name: 'Lab, chapter 1', hash: '#/srs/mnemonic', open: lab() },
  { name: 'Lab, chapter 1 question', hash: '#/srs/mnemonic', open: lab('[data-bin-mode="challenge"]', '#mnem-bin-verify') },
  { name: 'Lab, chapter 7 answered', hash: '#/srs/mnemonic', open: lab('[data-bin-chapter="7"]', '#mnem-nary-verify') },
  { name: 'Lab, decoding', hash: '#/srs/mnemonic', open: lab('[data-nary-drill="reverse"]', '[data-reverse-choice]') },
  { name: 'Lab, synthesis', hash: '#/srs/mnemonic', open: lab('[data-nary-drill="synthesis"]', '[data-syn-choice]') },
  { name: 'Lab, elements', hash: '#/srs/mnemonic', open: lab('[data-pillar="periodic"]') },
  { name: 'Lab, alchemy', hash: '#/srs/mnemonic', open: lab('[data-pillar="periodic"]', '[data-per-mode="alchemy"]', '[data-chem-macro="aku4"]', '[data-chem-macro="sob19"]', '#mnem-chem-verify') },
  { name: 'Abhidhammāvatāra, study map', hash: '#/study-abhidhammavatara/study', open: avatara('[data-action="start-global-srs"]') },
  { name: 'Abhidhammāvatāra, chapter', hash: '#/study-abhidhammavatara/study', open: avatara('[data-action="start-global-srs"]', '[data-action="open-chapter"]') },
  { name: 'Abhidhammāvatāra, card', hash: '#/study-abhidhammavatara/study', open: avatara('[data-action="start-global-srs"]', '[data-action="start-global-srs"]', '[data-action="reveal-card"]') },
  { name: 'Abhidhammāvatāra, games', hash: '#/study-abhidhammavatara/game', open: avatara('[data-play-mode]') },
  ...['gatha-forge', 'matrix', 'lakkhana', 'codana'].map((_, i) => ({
    name: `Abhidhammāvatāra, game ${i + 1}`, hash: '#/study-abhidhammavatara/game', open: async (p: Page) => {
      await p.waitForSelector(`${AV} [data-play-mode]`);
      await p.$$eval(`${AV} [data-play-mode]`, (list, n) => (list[n] as HTMLElement).click(), i);
      await sleep(200);
    },
  })),
  { name: 'Abhidhammāvatāra, quest', hash: '#/study-abhidhammavatara/quest', open: avatara('.av-body-mount > *') },
  { name: 'Abhidhammāvatāra, synthesis', hash: '#/study-abhidhammavatara/synthesis', open: avatara('.av-body-mount > *') },
  { name: 'Abhidhammāvatāra, cards', hash: '#/study-abhidhammavatara/anki', open: avatara('.av-body-mount > *') },
];

async function violations(page: Page): Promise<string[]> {
  await page.evaluate(AXE);
  return page.evaluate(async () => {
    const result = await (window as any).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'], resultTypes: ['violations'] });
    return result.violations.flatMap((v: any) => v.nodes.map((n: any) => `${v.id}: ${n.target.join(' ')} | ${n.failureSummary.split('\n')[1]?.trim()} | ${n.html.slice(0, 120)}`));
  });
}

describe('accessibility', () => {
  let launched: LaunchedBrowser;
  beforeAll(async () => {
    await assertSiteServed();
    launched = await launchBrowser();
  });
  afterAll(async () => {
    await launched?.close();
  });

  const RUNS: { lang: 'en' | 'pt' | 'es'; viewport: Viewport; size: string }[] = [
    { lang: 'en', viewport: DESKTOP, size: 'desktop' },
    { lang: 'pt', viewport: PHONE, size: 'phone' },
    { lang: 'es', viewport: DESKTOP, size: 'desktop' },
  ];
  for (const { lang, viewport, size } of RUNS) {
    describe(`${lang}, ${size}`, () => {
      let s: PageSession;
      beforeAll(async () => {
        s = await openSite(launched.browser, { viewport });
        await s.page.evaluate((l) => localStorage.setItem('atp.settings.v1', JSON.stringify({ uiLang: l, translationLang: l })), lang);
      });
      afterAll(async () => {
        await s.dispose();
      });
      for (const screen of SCREENS) {
        it(screen.name, async () => {
          await s.page.goto('about:blank');
          await s.page.goto(BASE_URL + screen.hash, { waitUntil: 'load' });
          await s.page.waitForSelector('.node-label.leaf');
          await screen.open?.(s.page);
          await sleep(350); // animations end
          expect(await violations(s.page)).toEqual([]);
          expect([s.pageErrors, s.consoleErrors, s.httpErrors]).toEqual([[], [], []]);
        });
      }
    });
  }
});
