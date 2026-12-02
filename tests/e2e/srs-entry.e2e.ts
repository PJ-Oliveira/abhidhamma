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
 * Area 1 — SRS entry: rail button, 3-item menu, tab bar, deep links, browser history.
 * Expected texts come from src/i18n.ts (EN block) and index.html, not from the rendered output.
 */

type Mode = 'vocab' | 'abhidhamma' | 'mnemonic';

const EN = {
  vocabTitle: 'Pāli Memorization',
  abhiTitle: 'Abhidhamma SRS',
  mnemTitle: 'Mnemonic Lab',
  vocabDesc: 'Vocabulary flashcards & canonical terms (SM-2)',
  abhiDesc: 'Anki flashcards of Abhidhammatthasaṅgaha (Bricks → House)',
  mnemDesc: 'N-ary decompression (9 Chapters · 89/121) & Periodic Table (72/82)',
  vocabShort: 'Pāli',
  abhiShort: 'Abhidhamma',
  mnemShort: 'Mnemonic Lab',
};

const HASH_OF: Record<Mode, string> = { vocab: '#/srs', abhidhamma: '#/srs/abhidhamma', mnemonic: '#/srs/mnemonic' };
const MODES: Mode[] = ['vocab', 'abhidhamma', 'mnemonic'];

interface SrsView {
  hash: string;
  overlay: string;
  panelSrsActive: boolean;
  railActive: string[];
  readerHeader: string;
  readerContent: string;
  menuActive: string[];
  tabActive: string[];
  tabSelected: Record<string, string | null>;
  display: Record<Mode, string>;
  sideCollapsed: boolean;
}

async function readView(page: Page): Promise<SrsView> {
  return page.evaluate(() => {
    const d = (id: string) => (document.getElementById(id) as HTMLElement).style.display;
    const mode = (b: Element) => (b as HTMLElement).dataset.srsMode as string;
    const sel: Record<string, string | null> = {};
    document.querySelectorAll('.srs-tab-btn').forEach((b) => (sel[mode(b)] = b.getAttribute('aria-selected')));
    return {
      hash: location.hash,
      overlay: d('reader-srs'),
      panelSrsActive: document.getElementById('panel-srs')!.classList.contains('active'),
      railActive: [...document.querySelectorAll('.rail-btn.active')].map((b) => (b as HTMLElement).dataset.panel as string),
      readerHeader: d('reader-header'),
      readerContent: d('content'),
      menuActive: [...document.querySelectorAll('.srs-menu-item.active')].map(mode),
      tabActive: [...document.querySelectorAll('.srs-tab-btn.active')].map(mode),
      tabSelected: sel,
      display: { vocab: d('srs-full-body'), abhidhamma: d('srs-abhidhamma-main'), mnemonic: d('srs-mnemonic-main') },
      sideCollapsed: document.getElementById('side-panel')!.classList.contains('collapsed'),
    };
  });
}

function expectMode(v: SrsView, mode: Mode): void {
  expect(v.overlay).toBe('flex');
  expect(v.panelSrsActive).toBe(true);
  expect(v.railActive).toEqual(['srs']);
  expect(v.readerHeader).toBe('none');
  expect(v.readerContent).toBe('none');
  expect(v.menuActive).toEqual([mode]);
  expect(v.tabActive).toEqual([mode]);
  for (const m of MODES) {
    expect(v.tabSelected[m], `aria-selected of ${m}`).toBe(m === mode ? 'true' : 'false');
    expect(v.display[m], `display of ${m}`).toBe(m === mode ? 'flex' : 'none');
  }
  expect(v.hash).toBe(HASH_OF[mode]);
}

async function waitMode(page: Page, mode: Mode): Promise<void> {
  const id = { vocab: 'srs-full-body', abhidhamma: 'srs-abhidhamma-main', mnemonic: 'srs-mnemonic-main' }[mode];
  await page.waitForFunction((i) => (document.getElementById(i) as HTMLElement).style.display === 'flex', {}, id);
}

/** Opens the (collapsed) side panel by really dragging the resizer, as a user would. */
async function dragSidePanelOpen(page: Page): Promise<void> {
  const box = await page.evaluate(() => {
    const b = document.getElementById('panel-resizer')!.getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + 120 };
  });
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y, { steps: 4 });
  await page.mouse.move(box.x + 300, box.y, { steps: 4 });
  await page.mouse.up();
  await page.waitForFunction(() => !document.getElementById('side-panel')!.classList.contains('collapsed'));
}

function expectClean(s: PageSession): void {
  expect(s.pageErrors).toEqual([]);
  expect(s.consoleErrors).toEqual([]);
  expect(s.httpErrors).toEqual([]);
}

describe('SRS entry (area 1)', () => {
  let launched: LaunchedBrowser;
  beforeAll(async () => {
    await assertSiteServed();
    launched = await launchBrowser();
  });
  afterAll(async () => {
    await launched?.close();
  });

  describe('rail button opens the SRS panel', () => {
    it('before clicking, the SRS overlay is hidden and the reader is visible', async () => {
      const s = await openSite(launched.browser);
      try {
        const v = await readView(s.page);
        expect(v.overlay).toBe('none');
        expect(v.panelSrsActive).toBe(false);
        expect(v.railActive).not.toContain('srs');
        expectClean(s);
      } finally {
        await s.dispose();
      }
    });

    it('clicking rail "SRS" shows the overlay, vocab mode, #/srs and the 3 menu items in order with exact titles/descriptions', async () => {
      const s = await openSite(launched.browser);
      try {
        await s.page.click('.rail-btn[data-panel="srs"]');
        await waitMode(s.page, 'vocab');
        expectMode(await readView(s.page), 'vocab');

        const items = await s.page.evaluate(() =>
          [...document.querySelectorAll('.srs-menu-item')].map((b) => ({
            mode: (b as HTMLElement).dataset.srsMode,
            title: b.querySelector('.srs-item-title')!.textContent,
            desc: b.querySelector('.srs-item-desc')!.textContent,
          })),
        );
        expect(items).toEqual([
          { mode: 'vocab', title: EN.vocabTitle, desc: EN.vocabDesc },
          { mode: 'abhidhamma', title: EN.abhiTitle, desc: EN.abhiDesc },
          { mode: 'mnemonic', title: EN.mnemTitle, desc: EN.mnemDesc },
        ]);
        expect(await s.page.$eval('#panel-srs h2', (e) => e.textContent)).toBe(EN.vocabTitle);
        expectClean(s);
      } finally {
        await s.dispose();
      }
    });

    it('rail button has the "active" class and side panel collapses in favour of the full-screen SRS area', async () => {
      const s = await openSite(launched.browser);
      try {
        await s.page.click('.rail-btn[data-panel="srs"]');
        await waitMode(s.page, 'vocab');
        await s.page.waitForFunction(() => document.getElementById('side-panel')!.classList.contains('collapsed'));
        expect(await s.page.$eval('.rail-btn[data-panel="srs"]', (b) => b.classList.contains('active'))).toBe(true);
        expect(await s.page.$$eval('.rail-btn.active', (l) => l.length)).toBe(1);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('the tab bar (.srs-top-bar) switches modes on desktop', () => {
    it('tab labels (full names) are exactly the i18n titles', async () => {
      const s = await openSite(launched.browser, { viewport: DESKTOP });
      try {
        await s.page.click('.rail-btn[data-panel="srs"]');
        await waitMode(s.page, 'vocab');
        const labels = await s.page.$$eval('.srs-tab-btn', (bs) => bs.map((b) => (b as HTMLElement).innerText.replace(/\s+/g, ' ').trim()));
        expect(labels).toEqual([`📖 ${EN.vocabTitle}`, `🏛 ${EN.abhiTitle}`, `🧮 ${EN.mnemTitle}`]);
        expect(await s.page.$eval('.srs-top-bar', (e) => e.getAttribute('role'))).toBe('tablist');
        expect(await s.page.$eval('.srs-top-bar', (e) => e.getAttribute('aria-label'))).toBe('SRS Mode Selection');
      } finally {
        await s.dispose();
      }
    });

    for (const mode of MODES) {
      it(`clicking the "${mode}" tab sets active/aria-selected/display/hash exactly for that mode`, async () => {
        const s = await openSite(launched.browser);
        try {
          await s.page.click('.rail-btn[data-panel="srs"]');
          await waitMode(s.page, 'vocab');
          // go somewhere else first so that "vocab" is also a real transition
          await s.page.click('.srs-tab-btn[data-srs-mode="mnemonic"]');
          await waitMode(s.page, 'mnemonic');
          await s.page.click(`.srs-tab-btn[data-srs-mode="${mode}"]`);
          await waitMode(s.page, mode);
          expectMode(await readView(s.page), mode);
          expectClean(s);
        } finally {
          await s.dispose();
        }
      });
    }

    it('cycling vocab → abhidhamma → mnemonic → vocab keeps exactly one visible area at every step', async () => {
      const s = await openSite(launched.browser);
      try {
        await s.page.click('.rail-btn[data-panel="srs"]');
        for (const mode of ['abhidhamma', 'mnemonic', 'vocab'] as Mode[]) {
          await s.page.click(`.srs-tab-btn[data-srs-mode="${mode}"]`);
          await waitMode(s.page, mode);
          const v = await readView(s.page);
          expectMode(v, mode);
          expect(Object.values(v.display).filter((x) => x === 'flex')).toHaveLength(1);
        }
        expectClean(s);
      } finally {
        await s.dispose();
      }
    });

    it('each mode renders its own content when its tab is opened', async () => {
      const s = await openSite(launched.browser);
      try {
        await s.page.click('.rail-btn[data-panel="srs"]');
        await s.page.waitForSelector('#srs-full-body .srs-card', { visible: true });
        await s.page.click('.srs-tab-btn[data-srs-mode="abhidhamma"]');
        await s.page.waitForSelector('#srs-abhidhamma-main .abhi-chapter-card', { visible: true });
        expect(await s.page.$$eval('#srs-abhidhamma-main .abhi-chapter-card', (l) => l.length)).toBe(10);
        await s.page.click('.srs-tab-btn[data-srs-mode="mnemonic"]');
        await s.page.waitForSelector('#srs-mnemonic-main .mnem-title', { visible: true });
        expect(await s.page.$eval('#srs-mnemonic-main .mnem-title', (e) => e.textContent)).toBe('🧮 Abhidhammatthasaṅgaha Mnemonic Lab');
        expectClean(s);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('the 3-item menu (.srs-menu-item) in the side panel', () => {
    for (const mode of ['abhidhamma', 'mnemonic', 'vocab'] as Mode[]) {
      it(`reopening the side panel and clicking the "${mode}" menu item selects that mode and collapses the panel again`, async () => {
        const s = await openSite(launched.browser);
        try {
          await s.page.click('.rail-btn[data-panel="srs"]');
          await waitMode(s.page, 'vocab');
          if (mode === 'vocab') {
            await s.page.click('.srs-tab-btn[data-srs-mode="mnemonic"]');
            await waitMode(s.page, 'mnemonic');
          }
          await dragSidePanelOpen(s.page);
          await s.page.click(`.srs-menu-item[data-srs-mode="${mode}"]`);
          await waitMode(s.page, mode);
          const v = await readView(s.page);
          expectMode(v, mode);
          await s.page.waitForFunction(() => document.getElementById('side-panel')!.classList.contains('collapsed'));
          expectClean(s);
        } finally {
          await s.dispose();
        }
      });
    }
  });

  describe('direct URL loads the right mode', () => {
    for (const mode of MODES) {
      it(`opening ${HASH_OF[mode]} shows "${mode}" immediately (no click)`, async () => {
        const s = await openSite(launched.browser, { hash: HASH_OF[mode] });
        try {
          await waitMode(s.page, mode);
          expectMode(await readView(s.page), mode);
          expectClean(s);
        } finally {
          await s.dispose();
        }
      });
    }

    it('#/tools/mnemonic (legacy alias) opens the Mnemonic Lab', async () => {
      const s = await openSite(launched.browser, { hash: '#/tools/mnemonic' });
      try {
        await waitMode(s.page, 'mnemonic');
        const v = await readView(s.page);
        expect(v.display).toEqual({ vocab: 'none', abhidhamma: 'none', mnemonic: 'flex' });
        expect(v.menuActive).toEqual(['mnemonic']);
        expect(v.tabActive).toEqual(['mnemonic']);
        expect(v.overlay).toBe('flex');
      } finally {
        await s.dispose();
      }
    });

    it('assigning location.hash (deep-link navigation inside the SPA) switches the mode', async () => {
      const s = await openSite(launched.browser, { hash: '#/srs' });
      try {
        await waitMode(s.page, 'vocab');
        await s.page.evaluate(() => {
          location.hash = '#/srs/abhidhamma';
        });
        await waitMode(s.page, 'abhidhamma');
        expectMode(await readView(s.page), 'abhidhamma');
        await s.page.evaluate(() => {
          location.hash = '#/srs/mnemonic';
        });
        await waitMode(s.page, 'mnemonic');
        expectMode(await readView(s.page), 'mnemonic');
      } finally {
        await s.dispose();
      }
    });
  });

  describe('browser back button restores the previous mode', () => {
    for (const mode of ['abhidhamma', 'mnemonic'] as Mode[]) {
      it(`${mode} → leave SRS via the rail → goBack restores "${mode}" with hash ${HASH_OF[mode]}`, async () => {
        const s = await openSite(launched.browser);
        try {
          await s.page.click('.rail-btn[data-panel="srs"]');
          await s.page.click(`.srs-tab-btn[data-srs-mode="${mode}"]`);
          await waitMode(s.page, mode);
          await s.page.click('.rail-btn[data-panel="dictionary"]');
          await s.page.waitForFunction(() => document.getElementById('reader-srs')!.style.display === 'none');
          expect((await readView(s.page)).hash).toBe('#/dictionary');
          await s.page.goBack();
          await waitMode(s.page, mode);
          expectMode(await readView(s.page), mode);
          expectClean(s);
        } finally {
          await s.dispose();
        }
      });
    }

    it('vocab → rail Settings → goBack restores vocab at #/srs; goForward returns to settings', async () => {
      const s = await openSite(launched.browser);
      try {
        await s.page.click('.rail-btn[data-panel="srs"]');
        await waitMode(s.page, 'vocab');
        await s.page.click('.rail-btn[data-panel="settings"]');
        await s.page.waitForFunction(() => document.getElementById('reader-srs')!.style.display === 'none');
        await s.page.goBack();
        await waitMode(s.page, 'vocab');
        expectMode(await readView(s.page), 'vocab');
        await s.page.goForward();
        await s.page.waitForFunction(() => document.getElementById('reader-srs')!.style.display === 'none');
        const v = await readView(s.page);
        expect(v.hash).toBe('#/settings');
        expect(v.railActive).toEqual(['settings']);
      } finally {
        await s.dispose();
      }
    });

    it('deep link #/srs/mnemonic → rail Dictionary → goBack lands on mnemonic again', async () => {
      const s = await openSite(launched.browser, { hash: '#/srs/mnemonic' });
      try {
        await waitMode(s.page, 'mnemonic');
        await s.page.click('.rail-btn[data-panel="dictionary"]');
        await s.page.waitForFunction(() => document.getElementById('reader-srs')!.style.display === 'none');
        await s.page.goBack();
        await waitMode(s.page, 'mnemonic');
        expectMode(await readView(s.page), 'mnemonic');
      } finally {
        await s.dispose();
      }
    });
  });

  describe('responsive entry (PHONE 375px)', () => {
    it('on a phone the tab bar is inside the viewport, shows the short labels, and switches modes', async () => {
      const s = await openSite(launched.browser, { viewport: PHONE });
      try {
        await s.page.click('.rail-btn[data-panel="srs"]');
        await waitMode(s.page, 'vocab');
        const labels = await s.page.$$eval('.srs-tab-btn', (bs) => bs.map((b) => (b as HTMLElement).innerText.replace(/\s+/g, ' ').trim()));
        expect(labels).toEqual([`📖 ${EN.vocabShort}`, `🏛 ${EN.abhiShort}`, `🧮 ${EN.mnemShort}`]);
        for (const mode of MODES) {
          await s.page.click(`.srs-tab-btn[data-srs-mode="${mode}"]`);
          await waitMode(s.page, mode);
          expectMode(await readView(s.page), mode);
        }
        const rects = await s.page.$$eval('.srs-tab-btn', (bs) => bs.map((b) => b.getBoundingClientRect().toJSON()));
        for (const r of rects) {
          expect(r.left).toBeGreaterThanOrEqual(0);
          expect(r.right).toBeLessThanOrEqual(PHONE.width);
          expect(r.width).toBeGreaterThan(0);
        }
        expectClean(s);
      } finally {
        await s.dispose();
      }
    });

    it('PHONE: deep link to each mode loads that mode and the document does not overflow horizontally', async () => {
      for (const mode of MODES) {
        const s = await openSite(launched.browser, { viewport: PHONE, hash: HASH_OF[mode] });
        try {
          await waitMode(s.page, mode);
          expectMode(await readView(s.page), mode);
          const o = await s.page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
          expect(o.sw).toBeLessThanOrEqual(o.iw);
          expectClean(s);
        } finally {
          await s.dispose();
        }
      }
    });
  });
});
