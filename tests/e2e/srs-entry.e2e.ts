import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Page } from 'puppeteer';
import {
  assertSiteServed,
  DESKTOP,
  launchBrowser,
  openSite,
  PHONE,
  type LaunchedBrowser,
  type PageSession,
} from './helpers.js';

/**
 * SRS entry: rail button, side-panel menu, tab bar, deep links and browser history.
 *
 * The SRS area hosts ONE mode: the Abhi-Saṅgaha Mnemonic Lab. The older "vocab" (Pāli memorization) and
 * "abhidhamma" (card deck) modes were retired when Study Abhidhammāvatāra was added; their deep links
 * (#/srs, #/srs/vocab, #/srs/abhidhamma) must keep working and land on the Lab without errors.
 *
 * Expected texts come from src/i18n.ts (EN block) and index.html, not from the rendered output.
 */

const EN = {
  title: 'Abhi-Saṅgaha Mnemonic Lab',
  desc: 'N-ary decompression (9 Chapters · 89/121) & Periodic Table (72/82)',
  short: 'Abhi-Saṅgaha Mnemonic Lab',
};

let launched: LaunchedBrowser;
beforeAll(async () => {
  await assertSiteServed();
  launched = await launchBrowser();
});
afterAll(async () => {
  await launched?.close();
});

/** Opens the site in English; the page is reloaded once when the browser's own language is not English. */
async function open(opts: Parameters<typeof openSite>[1] = {}): Promise<PageSession> {
  const s = await openSite(launched.browser, opts);
  if (!/^en/i.test(await s.page.evaluate(() => navigator.language))) {
    await s.page.evaluate(() => localStorage.setItem('atp.settings.v1', JSON.stringify({ translationLang: 'en', uiLang: 'en' })));
    await s.page.reload();
    await s.page.waitForSelector('.node-label.leaf');
  }
  return s;
}

function noErrors(s: PageSession): void {
  expect(s.pageErrors).toEqual([]);
  expect(s.consoleErrors.filter((e) => !e.includes('Service Worker'))).toEqual([]);
  expect(s.httpErrors).toEqual([]);
}

interface SrsView {
  hash: string;
  overlay: string;
  readerContent: string;
  readerHeader: string;
  railActive: string[];
  panelSrsActive: boolean;
  collapsed: boolean;
  mnemonicMain: string | null;
  retiredViews: Array<string | null>;
  tabs: Array<[string | undefined, boolean, string | null]>;
  menu: Array<[string | undefined, boolean]>;
}

const readView = (page: Page): Promise<SrsView> =>
  page.evaluate(() => {
    const display = (id: string): string | null => {
      const el = document.getElementById(id);
      return el ? getComputedStyle(el).display : null;
    };
    return {
      hash: location.hash,
      overlay: display('reader-srs') ?? '',
      readerContent: display('content') ?? '',
      readerHeader: display('reader-header') ?? '',
      railActive: [...document.querySelectorAll<HTMLElement>('.rail-btn.active')].map((b) => b.dataset.panel ?? ''),
      panelSrsActive: document.getElementById('panel-srs')?.classList.contains('active') ?? false,
      collapsed: document.getElementById('side-panel')?.classList.contains('collapsed') ?? false,
      mnemonicMain: display('srs-mnemonic-main'),
      retiredViews: ['srs-full-body', 'srs-abhidhamma-main'].map(display),
      tabs: [...document.querySelectorAll<HTMLElement>('.srs-tab-btn')].map((b) => [b.dataset.srsMode, b.classList.contains('active'), b.getAttribute('aria-selected')] as [string | undefined, boolean, string | null]),
      menu: [...document.querySelectorAll<HTMLElement>('.srs-menu-item')].map((b) => [b.dataset.srsMode, b.classList.contains('active')] as [string | undefined, boolean]),
    };
  });

const waitLab = (page: Page): Promise<unknown> =>
  page.waitForFunction(() => getComputedStyle(document.getElementById('srs-mnemonic-main')!).display === 'flex');

describe('SRS entry from the rail', () => {
  it('before clicking, the SRS overlay is hidden and the reader is visible', async () => {
    const s = await open();
    try {
      const v = await readView(s.page);
      expect(v.overlay).toBe('none');
      expect(v.readerContent).toBe('block');
      expect(v.railActive).toEqual(['tipitaka']);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('clicking the SRS rail button shows the Lab full-screen, activates the button and collapses the side panel', async () => {
    const s = await open();
    try {
      await s.page.click('.rail-btn[data-panel="srs"]');
      await waitLab(s.page);
      const v = await readView(s.page);
      expect(v.overlay).toBe('flex');
      expect(v.readerContent).toBe('none');
      expect(v.readerHeader).toBe('none');
      expect(v.railActive).toEqual(['srs']);
      expect(v.panelSrsActive).toBe(true);
      expect(v.collapsed).toBe(true);
      expect(v.hash).toBe('#/srs');
      expect(await s.page.$eval('#srs-mnemonic-main .mnem-title', (e) => e.textContent)).toBe(`🧮 ${EN.title}`);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('the side-panel menu has exactly one item, the Lab, with its title and description from i18n', async () => {
    const s = await open();
    try {
      await s.page.click('.rail-btn[data-panel="srs"]');
      await s.page.click('.rail-btn[data-panel="settings"]');
      await s.page.click('.rail-btn[data-panel="srs"]');
      const items = await s.page.$$eval('#panel-srs .srs-menu-item', (els) =>
        els.map((e) => ({
          mode: (e as HTMLElement).dataset.srsMode,
          title: e.querySelector('.srs-item-title')?.textContent,
          desc: e.querySelector('.srs-item-desc')?.textContent,
          active: e.classList.contains('active'),
        })),
      );
      expect(items).toEqual([{ mode: 'mnemonic', title: EN.title, desc: EN.desc, active: true }]);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('the tab bar has one selected Lab tab with the full label, and no vocab or Abhidhamma tab exists', async () => {
    const s = await open({ hash: '#/srs' });
    try {
      await waitLab(s.page);
      const tab = await s.page.$eval('.srs-tab-btn', (b) => ({
        mode: (b as HTMLElement).dataset.srsMode,
        role: b.getAttribute('role'),
        selected: b.getAttribute('aria-selected'),
        full: b.querySelector('.label-full')?.textContent,
        short: b.querySelector('.label-short')?.textContent,
      }));
      expect(tab).toEqual({ mode: 'mnemonic', role: 'tab', selected: 'true', full: EN.title, short: EN.short });
      expect(await s.page.$$('.srs-tab-btn')).toHaveLength(1);
      expect(await s.page.$('[data-srs-mode="vocab"], [data-srs-mode="abhidhamma"]')).toBeNull();
      expect(await s.page.$eval('.srs-top-bar', (n) => n.getAttribute('role'))).toBe('tablist');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

describe('SRS deep links, including the retired modes', () => {
  for (const hash of ['#/srs', '#/srs/mnemonic', '#/tools/mnemonic', '#/srs/vocab', '#/srs/abhidhamma']) {
    it(`opening ${hash} lands on the Lab with no retired view in the page and no errors`, async () => {
      const s = await open({ hash });
      try {
        await waitLab(s.page);
        const v = await readView(s.page);
        expect(v.hash).toBe(hash);
        expect(v.overlay).toBe('flex');
        expect(v.railActive).toEqual(['srs']);
        expect(v.mnemonicMain).toBe('flex');
        expect(v.retiredViews).toEqual([null, null]);
        expect(v.tabs).toEqual([['mnemonic', true, 'true']]);
        expect(v.menu).toEqual([['mnemonic', true]]);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });
  }

  it('assigning location.hash inside the app switches to the Lab without a reload', async () => {
    const s = await open();
    try {
      await s.page.evaluate(() => {
        location.hash = '#/srs/abhidhamma';
      });
      await waitLab(s.page);
      const v = await readView(s.page);
      expect(v.hash).toBe('#/srs/abhidhamma');
      expect(v.railActive).toEqual(['srs']);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

describe('SRS and the browser history', () => {
  it('SRS → rail Settings → goBack restores the Lab at #/srs; goForward returns to Settings', async () => {
    const s = await open({ hash: '#/srs' });
    try {
      await waitLab(s.page);
      await s.page.click('.rail-btn[data-panel="settings"]');
      await s.page.waitForFunction(() => document.getElementById('panel-settings')!.classList.contains('active'));
      await s.page.goBack();
      await waitLab(s.page);
      expect((await readView(s.page)).hash).toBe('#/srs');
      await s.page.goForward();
      await s.page.waitForFunction(() => document.getElementById('panel-settings')!.classList.contains('active'));
      expect((await readView(s.page)).hash).toBe('#/settings');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('Lab deep link → rail Dictionary → goBack lands on the Lab again', async () => {
    const s = await open({ hash: '#/srs/mnemonic' });
    try {
      await waitLab(s.page);
      await s.page.click('.rail-btn[data-panel="dictionary"]');
      await s.page.waitForFunction(() => document.getElementById('panel-dictionary')!.classList.contains('active'));
      await s.page.goBack();
      await waitLab(s.page);
      const v = await readView(s.page);
      expect(v.hash).toBe('#/srs/mnemonic');
      expect(v.overlay).toBe('flex');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('leaving SRS through the rail hides the overlay and brings the reader back', async () => {
    const s = await open({ hash: '#/srs' });
    try {
      await waitLab(s.page);
      await s.page.click('.rail-btn[data-panel="tipitaka"]');
      await s.page.waitForFunction(() => getComputedStyle(document.getElementById('reader-srs')!).display === 'none');
      const v = await readView(s.page);
      expect(v.readerContent).toBe('block');
      expect(v.railActive).toEqual(['tipitaka']);
      expect(v.hash).toBe('#/tipitaka');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

describe('SRS entry on a phone (375px)', () => {
  it('the tab bar sits inside the viewport and the page does not overflow horizontally', async () => {
    const s = await open({ viewport: PHONE, hash: '#/srs' });
    try {
      await waitLab(s.page);
      const m = await s.page.evaluate(() => {
        const bar = document.querySelector('.srs-top-bar')!.getBoundingClientRect();
        const tab = document.querySelector('.srs-tab-btn')!.getBoundingClientRect();
        return { barRight: bar.right, tabRight: tab.right, tabLeft: tab.left, doc: document.documentElement.scrollWidth, inner: window.innerWidth };
      });
      expect(m.barRight).toBeLessThanOrEqual(m.inner + 1);
      expect(m.tabLeft).toBeGreaterThanOrEqual(0);
      expect(m.tabRight).toBeLessThanOrEqual(m.inner + 1);
      expect(m.doc).toBeLessThanOrEqual(m.inner);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  for (const hash of ['#/srs', '#/srs/vocab', '#/srs/abhidhamma']) {
    it(`${hash} loads the Lab and the document does not overflow horizontally`, async () => {
      const s = await open({ viewport: PHONE, hash });
      try {
        await waitLab(s.page);
        expect(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });
  }

  it('on a desktop window the same link keeps the full tab label visible', async () => {
    const s = await open({ viewport: DESKTOP, hash: '#/srs' });
    try {
      await waitLab(s.page);
      const visible = await s.page.$eval('.srs-tab-btn .label-full', (e) => getComputedStyle(e).display !== 'none');
      expect(visible).toBe(true);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});
