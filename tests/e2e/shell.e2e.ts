import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Page } from 'puppeteer';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { t } from '../../src/i18n.js';
import {
  assertSiteServed,
  BASE_URL,
  DESKTOP,
  launchBrowser,
  openSite,
  PHONE,
  TABLET,
  type LaunchedBrowser,
  type PageSession,
  type Viewport,
} from './helpers.js';

/**
 * E2E: shell (icon rail, side panel, resizer), hash routing, PWA install/offline, responsiveness
 * and the debate toggle. Expected values come from data/manifest.json, data/works/*, src/i18n.ts
 * and index.html — never from the app's own output.
 */

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const readJson = <T>(rel: string): T => JSON.parse(fs.readFileSync(REPO + rel, 'utf8')) as T;

interface PartEntry {
  label: string;
  files: string[];
  toc: Array<{ id: number; rend: string; text: string; chunk?: number }>;
}
interface WorkEntry {
  id: string;
  title: string;
  languages?: string[];
  parts: Record<string, PartEntry>;
}
const manifest = readJson<{ groups: Record<string, WorkEntry[]> }>('data/manifest.json');
const WORKS: WorkEntry[] = Object.values(manifest.groups).flat();
const work = (id: string): WorkEntry => {
  const w = WORKS.find((x) => x.id === id);
  if (!w) throw new Error(`obra ${id} não existe no manifest`);
  return w;
};
const chunkFirstId = (workId: string, file: string): number =>
  readJson<Array<{ id: number }>>(`data/works/${workId}/${file}`)[0]!.id;
const chunkIds = (workId: string, file: string): number[] =>
  readJson<Array<{ id: number }>>(`data/works/${workId}/${file}`).map((s) => s.id);

const APP_CACHE_NAME = /APP_OFFLINE_CACHE_NAME = "([^"]+)"/.exec(
  fs.readFileSync(REPO + 'src/abhidhamma-srs/offline-store.ts', 'utf8'),
)![1]!;

const RAIL_PANELS = ['tipitaka', 'dictionary', 'history', 'search', 'settings', 'export', 'srs'] as const;
const railBtn = (p: string): string => `.rail-btn[data-panel="${p}"]`;

let launched: LaunchedBrowser;
beforeAll(async () => {
  await assertSiteServed();
  launched = await launchBrowser();
});
afterAll(async () => {
  await launched?.close();
});

/** Opens the site in English (the default if the machine locale is en-*; otherwise seeds it). */
async function openEn(opts: { viewport?: Viewport; hash?: string } = {}): Promise<PageSession> {
  const s = await openSite(launched.browser, opts);
  const nav = await s.page.evaluate(() => navigator.language);
  if (!/^en/i.test(nav)) {
    await s.page.evaluate(() =>
      localStorage.setItem('atp.settings.v1', JSON.stringify({ translationLang: 'en', uiLang: 'en', commentaryMode: 'en+pt' })),
    );
    await s.page.reload();
    await s.page.waitForSelector('.node-label.leaf');
  }
  return s;
}

function noErrors(s: PageSession): void {
  expect(s.pageErrors).toEqual([]);
  expect(s.consoleErrors).toEqual([]);
  expect(s.httpErrors).toEqual([]);
}

interface ShellState {
  active: string[];
  panels: string[];
  collapsed: boolean;
  spW: number;
  cssW: string;
  btn: string;
  hash: string;
  panelW: string | null;
}
const shellState = (page: Page): Promise<ShellState> =>
  page.evaluate(() => {
    const sp = document.getElementById('side-panel')!;
    return {
      active: [...document.querySelectorAll<HTMLElement>('.rail-btn.active')].map((b) => b.dataset.panel ?? ''),
      panels: [...document.querySelectorAll('.panel.active')].map((p) => p.id),
      collapsed: sp.classList.contains('collapsed'),
      spW: sp.getBoundingClientRect().width,
      cssW: document.documentElement.style.getPropertyValue('--panel-w'),
      btn: document.getElementById('panel-collapse')!.textContent ?? '',
      hash: location.hash,
      panelW: localStorage.getItem('panelW'),
    };
  });

/** Waits (by condition, not by sleeping) for the side panel's rendered width to reach `w` px. */
const waitPanelWidth = (page: Page, w: number): Promise<unknown> =>
  page.waitForFunction(
    (target) => Math.abs(document.getElementById('side-panel')!.getBoundingClientRect().width - target) < 0.5,
    {},
    w,
  );

/** Waits until the panel's rendered width has caught up with the inline --panel-w (end of the CSS transition). */
const waitPanelSettled = (page: Page): Promise<unknown> =>
  page.waitForFunction(() => {
    const cssW = parseFloat(document.documentElement.style.getPropertyValue('--panel-w'));
    return Math.abs(document.getElementById('side-panel')!.getBoundingClientRect().width - cssW) < 0.5;
  });

const waitFirstSeg = (page: Page, id: number): Promise<unknown> =>
  page.waitForFunction(
    (want) => document.querySelector('#content .seg')?.getAttribute('data-seg-id') === String(want),
    {},
    id,
  );

const disp = (page: Page, sel: string): Promise<string> =>
  page.evaluate((s) => getComputedStyle(document.querySelector(s)!).display, sel);

async function openLeaf(page: Page, workId: string, partKey: string): Promise<void> {
  const w = work(workId);
  const leafSel = `.node-label.leaf[data-work-id="${workId}"][data-part-key="${partKey}"]`;
  const leafVisible = await page.evaluate((sel) => {
    const leaf = document.querySelector<HTMLElement>(sel);
    return !!leaf && leaf.offsetParent !== null;
  }, leafSel);
  if (!leafVisible) {
    const label = await page.evaluateHandle(
      (title) =>
        [...document.querySelectorAll<HTMLElement>('#tree .node-label:not(.leaf)')].find(
          (n) => n.querySelector('span:not(.caret)')?.textContent === title,
        ) ?? null,
      w.title,
    );
    const el = label.asElement();
    if (!el) throw new Error(`nó da obra ${w.title} não encontrado`);
    await el.click();
    if (Object.keys(w.parts).length === 1) {
      // Single-part works open straight from the work label.
      await waitFirstSeg(page, chunkFirstId(workId, w.parts[partKey]!.files[0]!));
      return;
    }
  }
  await page.click(leafSel);
  await waitFirstSeg(page, chunkFirstId(workId, w.parts[partKey]!.files[0]!));
}

// ---------------------------------------------------------------------------------------------
describe('1. Rail: 7 buttons, panel switching, .active, aria-*, collapse by active click', () => {
  it('renders exactly 7 rail buttons in order with data-panel, aria-label, title and visible label from i18n (en)', async () => {
    const s = await openEn();
    try {
      const rows = await s.page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('#icon-rail .rail-btn')].map((b) => ({
          panel: b.dataset.panel,
          aria: b.getAttribute('aria-label'),
          title: b.getAttribute('title'),
          lbl: b.querySelector('.lbl')?.textContent,
          iconHidden: b.querySelector('.icon')?.getAttribute('aria-hidden'),
          tag: b.tagName,
        })),
      );
      const keys: Array<[string, string, string]> = [
        ['tipitaka', 'navTipitaka', 'navTipitaka'],
        ['dictionary', 'navDictionary', 'navDictionary'],
        ['history', 'navHistory', 'navHistory'],
        ['search', 'navSearch', 'navSearch'],
        ['settings', 'navSettingsTitle', 'navSettings'],
        ['export', 'navExport', 'navExport'],
        ['srs', 'navSrs', 'navSrs'],
      ];
      expect(rows).toEqual(
        keys.map(([panel, ariaKey, lblKey]) => ({
          panel,
          aria: t(ariaKey, 'en'),
          title: t(ariaKey, 'en'),
          lbl: t(lblKey, 'en'),
          iconHidden: 'true',
          tag: 'BUTTON',
        })),
      );
      expect(await s.page.$eval('#icon-rail', (n) => n.getAttribute('aria-label'))).toBe('Main navigation');
      expect(await s.page.$eval('#icon-rail', (n) => n.tagName)).toBe('NAV');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('initial state: Tipiṭaka active, only #panel-tipitaka visible, panel expanded 320px, collapse button shows ‹', async () => {
    const s = await openEn();
    try {
      const st = await shellState(s.page);
      expect(st.active).toEqual(['tipitaka']);
      expect(st.panels).toEqual(['panel-tipitaka']);
      expect(st.collapsed).toBe(false);
      expect(st.spW).toBe(320);
      expect(st.btn).toBe('‹');
      for (const p of RAIL_PANELS) {
        expect(await disp(s.page, `#panel-${p}`)).toBe(p === 'tipitaka' ? 'block' : 'none');
      }
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  const PANEL_TITLE: Record<string, string> = {
    tipitaka: 'navTipitaka',
    dictionary: 'dictPanelTitle',
    history: 'navHistory',
    search: 'navSearch',
    settings: 'navSettingsTitle',
    export: 'exportPanelTitle',
    srs: 'srsPanelTitle',
  };
  for (const target of RAIL_PANELS.filter((p) => p !== 'tipitaka')) {
    it(`clicking the "${target}" rail button activates it alone, shows only its panel and updates the hash`, async () => {
      const s = await openEn();
      try {
        await s.page.click(railBtn(target));
        const st = await shellState(s.page);
        expect(st.active).toEqual([target]);
        expect(st.panels).toEqual([`panel-${target}`]);
        expect(st.hash).toBe(`#/${target}`);
        for (const p of RAIL_PANELS) {
          expect(await disp(s.page, `#panel-${p}`)).toBe(p === target ? 'block' : 'none');
        }
        expect(await s.page.$eval(`#panel-${target} h2`, (h) => h.textContent)).toBe(t(PANEL_TITLE[target]!, 'en'));
        if (target === 'srs') {
          // The SRS view is fullscreen: the side panel gets out of the way and the reader overlay shows.
          expect(st.collapsed).toBe(true);
          expect(await disp(s.page, '#reader-srs')).toBe('flex');
          expect(await disp(s.page, '#content')).toBe('none');
          expect(await disp(s.page, '#reader-header')).toBe('none');
          expect(await disp(s.page, '#toc-nav')).toBe('none');
        } else {
          expect(st.collapsed).toBe(false);
          await waitPanelSettled(s.page);
          expect((await shellState(s.page)).spW).toBeGreaterThanOrEqual(240);
          expect(await disp(s.page, '#reader-srs')).toBe('none');
          expect(await disp(s.page, '#content')).toBe('block');
        }
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });
  }

  it('a rail button is operable by keyboard (focus + Enter / Space)', async () => {
    const s = await openEn();
    try {
      await s.page.focus(railBtn('history'));
      await s.page.keyboard.press('Enter');
      expect((await shellState(s.page)).active).toEqual(['history']);
      await s.page.focus(railBtn('search'));
      await s.page.keyboard.press('Space');
      const st = await shellState(s.page);
      expect(st.active).toEqual(['search']);
      expect(st.panels).toEqual(['panel-search']);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('switching panels never changes the active state of any other button (exactly one .active across a full tour)', async () => {
    const s = await openEn();
    try {
      for (const p of ['settings', 'export', 'history', 'dictionary', 'search', 'tipitaka']) {
        await s.page.click(railBtn(p));
        const st = await shellState(s.page);
        expect(st.active).toEqual([p]);
        expect(st.panels).toEqual([`panel-${p}`]);
      }
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('clicking the already-active button collapses the panel: class, ›, panelW saved, --panel-w 0px, width 0; button stays active', async () => {
    const s = await openEn();
    try {
      await s.page.click(railBtn('settings'));
      await waitPanelSettled(s.page);
      const before = await shellState(s.page);
      await s.page.click(railBtn('settings'));
      let st = await shellState(s.page);
      expect(st.collapsed).toBe(true);
      expect(st.btn).toBe('›');
      expect(st.panelW).toBe(String(Math.round(before.spW)));
      expect(st.active).toEqual(['settings']);
      await s.page.waitForFunction(() => document.documentElement.style.getPropertyValue('--panel-w') === '0px');
      await waitPanelWidth(s.page, 0);
      expect(await disp(s.page, '#panel-settings')).toBe('block');

      // Clicking the same (active, collapsed) button again re-expands at the saved width.
      await s.page.click(railBtn('settings'));
      await waitPanelWidth(s.page, before.spW);
      st = await shellState(s.page);
      expect(st.collapsed).toBe(false);
      expect(st.btn).toBe('‹');
      expect(st.cssW).toBe(`${Math.round(before.spW)}px`);
      expect(st.hash).toBe('#/settings');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  // Confirmed inconsistency (see report): CSS default is clamp(240px,30vw,320px) = 320px at 1280px, but
  // doExpand() falls back to 280px when nothing is stored, so the first panel switch shrinks the panel.
  it.fails('BUG: the first rail switch keeps the default panel width (320px at 1280px)', async () => {
    const s = await openEn();
    try {
      const initial = (await shellState(s.page)).spW;
      await s.page.click(railBtn('dictionary'));
      await waitPanelSettled(s.page);
      expect((await shellState(s.page)).spW).toBe(initial);
    } finally {
      await s.dispose();
    }
  });

  it('while collapsed, clicking a DIFFERENT rail button expands the panel and shows that panel', async () => {
    const s = await openEn();
    try {
      await s.page.click(railBtn('tipitaka')); // active -> collapse
      await waitPanelWidth(s.page, 0);
      await s.page.click(railBtn('history'));
      await waitPanelWidth(s.page, 320);
      const st = await shellState(s.page);
      expect(st.collapsed).toBe(false);
      expect(st.active).toEqual(['history']);
      expect(st.panels).toEqual(['panel-history']);
      expect(st.btn).toBe('‹');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('collapse via #panel-collapse (‹ → ›) and re-expand (› → ‹); aria-label/title are the i18n "Collapse panel"', async () => {
    const s = await openEn();
    try {
      expect(await s.page.$eval('#panel-collapse', (b) => [b.getAttribute('aria-label'), b.getAttribute('title'), b.tagName])).toEqual([
        t('collapsePanel', 'en'),
        t('collapsePanel', 'en'),
        'BUTTON',
      ]);
      await s.page.click('#panel-collapse');
      let st = await shellState(s.page);
      expect(st.collapsed).toBe(true);
      expect(st.btn).toBe('›');
      await waitPanelWidth(s.page, 0);
      await s.page.click('#panel-collapse');
      await waitPanelWidth(s.page, 320);
      st = await shellState(s.page);
      expect(st.collapsed).toBe(false);
      expect(st.btn).toBe('‹');
      expect(st.cssW).toBe('320px');
      // The active panel/button were not disturbed by collapsing and expanding.
      expect(st.active).toEqual(['tipitaka']);
      expect(st.panels).toEqual(['panel-tipitaka']);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('#side-panel-close is hidden on desktop (display:none) and has the i18n aria-label/title', async () => {
    const s = await openEn();
    try {
      expect(await disp(s.page, '#side-panel-close')).toBe('none');
      expect(await s.page.$eval('#side-panel-close', (b) => [b.getAttribute('aria-label'), b.getAttribute('title'), b.textContent])).toEqual([
        t('closePanel', 'en'),
        t('closePanel', 'en'),
        '✕',
      ]);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('#side-panel-close is visible at tablet width and closes the drawer; rail click re-opens it', async () => {
    const s = await openEn({ viewport: TABLET });
    try {
      expect(await disp(s.page, '#side-panel-close')).toBe('flex'); // inline-flex, blockified by float:right
      expect(await s.page.$eval('#side-panel', (n) => getComputedStyle(n).position)).toBe('fixed');
      await s.page.click('#side-panel-close');
      let st = await shellState(s.page);
      expect(st.collapsed).toBe(true);
      expect(st.btn).toBe('›');
      expect(await disp(s.page, '#side-panel')).toBe('none');
      expect(st.panelW).toBe('320');
      await s.page.click(railBtn('history'));
      st = await shellState(s.page);
      expect(st.collapsed).toBe(false);
      expect(await disp(s.page, '#side-panel')).toBe('block');
      expect(st.active).toEqual(['history']);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('saved width below MIN (120) is ignored on load and clamped to 120 when the panel is expanded', async () => {
    const s = await openEn();
    try {
      await s.page.evaluate(() => localStorage.setItem('panelW', '100'));
      await s.page.reload();
      await s.page.waitForSelector('.node-label.leaf');
      expect(await s.page.evaluate(() => document.documentElement.style.getPropertyValue('--panel-w'))).toBe('');
      expect((await shellState(s.page)).spW).toBe(320);
      await s.page.click(railBtn('dictionary')); // switchPanel -> doExpand with saved=100 -> max(120, 100)
      await waitPanelWidth(s.page, 120);
      expect((await shellState(s.page)).cssW).toBe('120px');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('saved width (>=120) is applied on load; expanding after collapse uses the stored value', async () => {
    const s = await openEn();
    try {
      await s.page.evaluate(() => localStorage.setItem('panelW', '260'));
      await s.page.reload();
      await s.page.waitForSelector('.node-label.leaf');
      expect((await shellState(s.page)).cssW).toBe('260px');
      expect((await shellState(s.page)).spW).toBe(260);
      await s.page.click('#panel-collapse');
      await waitPanelWidth(s.page, 0);
      expect((await shellState(s.page)).panelW).toBe('260');
      await s.page.click('#panel-collapse');
      await waitPanelWidth(s.page, 260);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

// ---------------------------------------------------------------------------------------------
describe('2. Resizer #panel-resizer (mousedown/mousemove/mouseup)', () => {
  async function resizerCenter(page: Page): Promise<{ x: number; y: number }> {
    return page.evaluate(() => {
      const r = document.getElementById('panel-resizer')!.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: 400 };
    });
  }

  /** Real mouse drag; waits for the panel to reach `expectWidth` (CSS transition) before releasing. */
  async function drag(page: Page, dx: number, expectWidth: number): Promise<void> {
    const c = await resizerCenter(page);
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    const steps = 6;
    for (let i = 1; i <= steps; i++) await page.mouse.move(c.x + (dx * i) / steps, c.y);
    await waitPanelWidth(page, expectWidth);
    await page.mouse.up();
  }

  it('dragging right by 100px widens the panel 320 → 420; persists panelW; body cursor is col-resize only while dragging', async () => {
    const s = await openEn();
    try {
      const c = await resizerCenter(s.page);
      await s.page.mouse.move(c.x, c.y);
      await s.page.mouse.down();
      expect(await s.page.evaluate(() => [document.body.style.cursor, document.body.style.userSelect])).toEqual(['col-resize', 'none']);
      await s.page.mouse.move(c.x + 100, c.y);
      await waitPanelWidth(s.page, 420);
      await s.page.mouse.up();
      expect(await s.page.evaluate(() => [document.body.style.cursor, document.body.style.userSelect])).toEqual(['', '']);
      const st = await shellState(s.page);
      expect(st.cssW).toBe('420px');
      expect(st.panelW).toBe('420');
      expect(st.collapsed).toBe(false);
      expect(st.btn).toBe('‹');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('dragging left by 100px narrows the panel 320 → 220 and persists it across a reload', async () => {
    const s = await openEn();
    try {
      await drag(s.page, -100, 220);
      expect((await shellState(s.page)).panelW).toBe('220');
      await s.page.reload();
      await s.page.waitForSelector('.node-label.leaf');
      const st = await shellState(s.page);
      expect(st.cssW).toBe('220px');
      expect(st.spW).toBe(220);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('is clamped to MAX 450 even if the pointer goes much further', async () => {
    const s = await openEn();
    try {
      await drag(s.page, 600, 450);
      const st = await shellState(s.page);
      expect(st.cssW).toBe('450px');
      expect(st.panelW).toBe('450');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('width between 60 and 119 is applied while dragging but NOT persisted (MIN 120 for storage)', async () => {
    const s = await openEn();
    try {
      await drag(s.page, -230, 90);
      const st = await shellState(s.page);
      expect(st.cssW).toBe('90px');
      expect(st.collapsed).toBe(false);
      expect(st.panelW).toBeNull();
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('boundary: exactly 60px is kept (no snap), 59px snaps to 0 and collapses', async () => {
    const s = await openEn();
    try {
      await drag(s.page, -260, 60);
      let st = await shellState(s.page);
      expect(st.cssW).toBe('60px');
      expect(st.collapsed).toBe(false);
      expect(st.btn).toBe('‹');
    } finally {
      await s.dispose();
    }
    const s2 = await openEn();
    try {
      await drag(s2.page, -261, 0);
      const st = await shellState(s2.page);
      expect(st.cssW).toBe('0px');
      expect(st.collapsed).toBe(true);
      expect(st.btn).toBe('›');
      expect(st.panelW).toBeNull();
      noErrors(s2);
    } finally {
      await s2.dispose();
    }
  });

  it('dragging far left snaps to 0: collapsed class, › button, --panel-w 0px, nothing stored', async () => {
    const s = await openEn();
    try {
      await drag(s.page, -300, 0);
      const st = await shellState(s.page);
      expect(st).toMatchObject({ collapsed: true, btn: '›', cssW: '0px', panelW: null, spW: 0 });
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('dragging the handle of a collapsed panel re-opens it (collapsed → 200px, saved)', async () => {
    const s = await openEn();
    try {
      await s.page.click('#panel-collapse');
      await s.page.waitForFunction(() => document.documentElement.style.getPropertyValue('--panel-w') === '0px');
      await waitPanelWidth(s.page, 0);
      await drag(s.page, 200, 200);
      const st = await shellState(s.page);
      expect(st).toMatchObject({ collapsed: false, btn: '‹', cssW: '200px', panelW: '200' });
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('mousemove without mousedown does nothing, and after mouseup further moves no longer resize', async () => {
    const s = await openEn();
    try {
      const c = await resizerCenter(s.page);
      await s.page.mouse.move(c.x, c.y);
      await s.page.mouse.move(c.x + 150, c.y);
      expect((await shellState(s.page)).spW).toBe(320);
      expect((await shellState(s.page)).cssW).not.toBe('470px');
      await drag(s.page, 50, 370);
      await s.page.mouse.move(c.x + 300, c.y);
      await s.page.mouse.move(c.x + 20, c.y);
      expect((await shellState(s.page)).spW).toBe(370);
      expect((await shellState(s.page)).cssW).toBe('370px');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('the resizer is not rendered at tablet width (display:none)', async () => {
    const s = await openEn({ viewport: TABLET });
    try {
      expect(await disp(s.page, '#panel-resizer')).toBe('none');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

// ---------------------------------------------------------------------------------------------
describe('11. Hash routing', () => {
  const dhs = work('dhammasangani');

  it('#/tipitaka/<work>/<part>/<n> loads that exact chunk: indicator, first segment, tab, tree leaf, breadcrumb', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/1' });
    try {
      await waitFirstSeg(s.page, chunkFirstId('dhammasangani', dhs.parts.mula!.files[1]!));
      const r = await s.page.evaluate(() => ({
        ind: document.getElementById('chunk-indicator')!.textContent,
        crumb: document.getElementById('breadcrumb')!.textContent,
        tab: document.querySelector('#part-tabs .part-tab.active')!.textContent,
        leaf: [...document.querySelectorAll<HTMLElement>('.leaf-active')].map((n) => `${n.dataset.workId}/${n.dataset.partKey}`),
        hash: location.hash,
        prev: (document.getElementById('prev-chunk') as HTMLButtonElement).disabled,
        next: (document.getElementById('next-chunk') as HTMLButtonElement).disabled,
        segCount: document.querySelectorAll('#content .seg').length,
      }));
      expect(r).toEqual({
        ind: `2 / ${dhs.parts.mula!.files.length}`,
        crumb: `${t('groupTitle_abhidhamma', 'en')} › ${dhs.title}`,
        tab: t('part_mula', 'en'),
        leaf: ['dhammasangani/mula'],
        hash: '#/tipitaka/dhammasangani/mula/1',
        prev: false,
        next: false,
        segCount: chunkIds('dhammasangani', dhs.parts.mula!.files[1]!).length,
      });
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('?seg=N scrolls the segment into view and flashes it (.seg-flash), which is removed ~1.6s later', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0?seg=100' });
    try {
      await s.page.waitForSelector('.seg[data-seg-id="100"].seg-flash');
      const inView = await s.page.evaluate(() => {
        const r = document.querySelector('.seg[data-seg-id="100"]')!.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= window.innerHeight;
      });
      expect(inView).toBe(true);
      expect(await s.page.evaluate(() => document.querySelectorAll('.seg-flash').length)).toBe(1);
      await s.page.waitForFunction(() => document.querySelectorAll('.seg-flash').length === 0, { timeout: 5000 });
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('hashchange to another ?seg in the SAME chunk flashes the new segment without reloading the text', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await s.page.evaluate(() => {
        (window as unknown as { __marker: string }).__marker = 'same-dom';
        document.querySelector('#content .seg')!.setAttribute('data-keep', '1');
      });
      await s.page.goto(BASE_URL + '#/tipitaka/dhammasangani/mula/0?seg=200');
      await s.page.waitForSelector('.seg[data-seg-id="200"].seg-flash');
      expect(await s.page.evaluate(() => document.querySelector('#content .seg')!.getAttribute('data-keep'))).toBe('1');
      const inView = await s.page.evaluate(() => {
        const r = document.querySelector('.seg[data-seg-id="200"]')!.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= window.innerHeight;
      });
      expect(inView).toBe(true);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('hashchange to a different chunk (+?seg) loads that chunk and flashes the target', async () => {
    const files = dhs.parts.mula!.files;
    const ids2 = chunkIds('dhammasangani', files[2]!);
    const target = ids2[Math.floor(ids2.length / 2)]!;
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await s.page.goto(BASE_URL + `#/tipitaka/dhammasangani/mula/2?seg=${target}`);
      await waitFirstSeg(s.page, ids2[0]!);
      await s.page.waitForSelector(`.seg[data-seg-id="${target}"].seg-flash`);
      expect(await s.page.$eval('#chunk-indicator', (n) => n.textContent)).toBe(`3 / ${files.length}`);
      expect(await s.page.evaluate(() => location.hash)).toBe('#/tipitaka/dhammasangani/mula/2');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('?seg for a segment that is not in the chunk does not break anything (no flash, no errors)', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0?seg=99999999' });
    try {
      await waitFirstSeg(s.page, 1);
      expect(await s.page.evaluate(() => document.querySelectorAll('.seg-flash').length)).toBe(0);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('#/dossier/sukkhavipassaka?p=N opens the dossier and flashes passage N; a later ?p=M in the same dossier flashes M', async () => {
    const s = await openEn({ hash: '#/dossier/sukkhavipassaka?p=3' });
    try {
      await s.page.waitForSelector('.dossier-passage-card[data-passage-num="3"].seg-flash');
      const r = await s.page.evaluate(() => ({
        crumb: document.getElementById('breadcrumb')!.textContent,
        leaf: [...document.querySelectorAll<HTMLElement>('.leaf-active')].map((n) => n.dataset.dossierId),
        mode: document.getElementById('content')!.classList.contains('dossier-content-mode'),
        toc: getComputedStyle(document.getElementById('toc-nav')!).display,
        hash: location.hash,
      }));
      expect(r).toEqual({
        crumb: `${t('groupTitle_dossiers', 'en')} › Sukkhavipassaka & Paññāvimutta`,
        leaf: ['sukkhavipassaka'],
        mode: true,
        toc: 'none',
        hash: '#/dossier/sukkhavipassaka', // updateHash() canonicalises the route (drops ?p)
      });
      await s.page.waitForFunction(() => document.querySelectorAll('.seg-flash').length === 0, { timeout: 5000 });
      await s.page.goto(BASE_URL + '#/dossier/sukkhavipassaka?p=5');
      await s.page.waitForSelector('.dossier-passage-card[data-passage-num="5"].seg-flash');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  for (const [hash, panel] of [
    ['#/history', 'history'],
    ['#/search', 'search'],
    ['#/settings', 'settings'],
    ['#/export', 'export'],
    ['#/dictionary', 'dictionary'],
  ] as const) {
    it(`deep link ${hash} opens the ${panel} panel with its rail button active`, async () => {
      const s = await openEn({ hash });
      try {
        await s.page.waitForFunction((p) => document.querySelector(`.rail-btn[data-panel="${p}"]`)?.classList.contains('active'), {}, panel);
        const st = await shellState(s.page);
        expect(st.active).toEqual([panel]);
        expect(st.panels).toEqual([`panel-${panel}`]);
        expect(st.hash).toBe(hash);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });
  }

  it('hashchange between panels switches the visible panel (history → settings → tipitaka)', async () => {
    const s = await openEn();
    try {
      await s.page.goto(BASE_URL + '#/settings');
      await s.page.waitForFunction(() => document.getElementById('panel-settings')!.classList.contains('active'));
      expect((await shellState(s.page)).active).toEqual(['settings']);
      await s.page.goto(BASE_URL + '#/history');
      await s.page.waitForFunction(() => document.getElementById('panel-history')!.classList.contains('active'));
      expect((await shellState(s.page)).active).toEqual(['history']);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  const SRS_ROUTES: Array<{ hash: string; mode: 'vocab' | 'abhidhamma' | 'mnemonic'; main: string }> = [
    { hash: '#/srs', mode: 'vocab', main: 'srs-full-body' },
    { hash: '#/srs/abhidhamma', mode: 'abhidhamma', main: 'srs-abhidhamma-main' },
    { hash: '#/srs/mnemonic', mode: 'mnemonic', main: 'srs-mnemonic-main' },
    { hash: '#/tools/mnemonic', mode: 'mnemonic', main: 'srs-mnemonic-main' },
  ];
  for (const r of SRS_ROUTES) {
    it(`deep link ${r.hash} opens the SRS overlay in "${r.mode}" mode, hides the reader and collapses the side panel`, async () => {
      const s = await openEn({ hash: r.hash });
      try {
        await s.page.waitForFunction((id) => getComputedStyle(document.getElementById(id)!).display === 'flex', {}, r.main);
        const v = await s.page.evaluate(() => ({
          overlay: getComputedStyle(document.getElementById('reader-srs')!).display,
          content: getComputedStyle(document.getElementById('content')!).display,
          header: getComputedStyle(document.getElementById('reader-header')!).display,
          panels: ['srs-full-body', 'srs-abhidhamma-main', 'srs-mnemonic-main'].map((id) => getComputedStyle(document.getElementById(id)!).display),
          tabs: [...document.querySelectorAll<HTMLElement>('.srs-tab-btn')].map((b) => [b.dataset.srsMode, b.classList.contains('active'), b.getAttribute('aria-selected')]),
          menu: [...document.querySelectorAll<HTMLElement>('.srs-menu-item')].map((b) => [b.dataset.srsMode, b.classList.contains('active')]),
          hash: location.hash,
        }));
        const order = ['vocab', 'abhidhamma', 'mnemonic'];
        expect(v.overlay).toBe('flex');
        expect(v.content).toBe('none');
        expect(v.header).toBe('none');
        expect(v.panels).toEqual(order.map((m) => (m === r.mode ? 'flex' : 'none')));
        expect(v.tabs).toEqual(order.map((m) => [m, m === r.mode, m === r.mode ? 'true' : 'false']));
        expect(v.menu).toEqual(order.map((m) => [m, m === r.mode]));
        expect(v.hash).toBe(r.hash);
        const st = await shellState(s.page);
        expect(st.active).toEqual(['srs']);
        expect(st.collapsed).toBe(true);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });
  }

  it('clicking the SRS mode tabs rewrites the hash (#/srs/mnemonic, #/srs/abhidhamma, #/srs) and swaps the visible view', async () => {
    const s = await openEn({ hash: '#/srs' });
    try {
      await s.page.click('.srs-tab-btn[data-srs-mode="mnemonic"]');
      await s.page.waitForFunction(() => getComputedStyle(document.getElementById('srs-mnemonic-main')!).display === 'flex');
      expect(await s.page.evaluate(() => location.hash)).toBe('#/srs/mnemonic');
      expect(await disp(s.page, '#srs-full-body')).toBe('none');
      await s.page.click('.srs-tab-btn[data-srs-mode="abhidhamma"]');
      await s.page.waitForFunction(() => getComputedStyle(document.getElementById('srs-abhidhamma-main')!).display === 'flex');
      expect(await s.page.evaluate(() => location.hash)).toBe('#/srs/abhidhamma');
      expect(await disp(s.page, '#srs-mnemonic-main')).toBe('none');
      await s.page.click('.srs-tab-btn[data-srs-mode="vocab"]');
      await s.page.waitForFunction(() => getComputedStyle(document.getElementById('srs-full-body')!).display === 'flex');
      expect(await s.page.evaluate(() => location.hash)).toBe('#/srs');
      expect(await s.page.$$eval('.srs-tab-btn', (bs) => bs.map((b) => b.getAttribute('aria-selected')))).toEqual(['true', 'false', 'false']);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('leaving SRS through the rail brings the reader back and hides the overlay (hash #/tipitaka)', async () => {
    const s = await openEn({ hash: '#/srs/mnemonic' });
    try {
      await s.page.click(railBtn('tipitaka'));
      const st = await shellState(s.page);
      expect(st.active).toEqual(['tipitaka']);
      expect(st.hash).toBe('#/tipitaka');
      expect(await disp(s.page, '#reader-srs')).toBe('none');
      expect(await disp(s.page, '#content')).toBe('block');
      expect(await disp(s.page, '#reader-header')).toBe('flex');
      expect(st.collapsed).toBe(false);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('browser Back/Forward move between texts opened from the tree', async () => {
    const s = await openEn();
    try {
      await openLeaf(s.page, 'dhammasangani', 'mula');
      const firstA = chunkFirstId('dhammasangani', dhs.parts.mula!.files[0]!);
      const vib = work('vibhanga');
      await openLeaf(s.page, 'vibhanga', 'mula');
      const firstB = chunkFirstId('vibhanga', vib.parts.mula!.files[0]!);
      expect(await s.page.evaluate(() => location.hash)).toBe('#/tipitaka/vibhanga/mula/0');
      await s.page.goBack();
      await waitFirstSeg(s.page, firstA);
      expect(await s.page.evaluate(() => [location.hash, document.getElementById('breadcrumb')!.textContent])).toEqual([
        '#/tipitaka/dhammasangani/mula/0',
        `${t('groupTitle_abhidhamma', 'en')} › ${dhs.title}`,
      ]);
      expect(await s.page.$$eval('.leaf-active', (ns) => ns.map((n) => (n as HTMLElement).dataset.workId))).toEqual(['dhammasangani']);
      await s.page.goForward();
      await waitFirstSeg(s.page, firstB);
      expect(await s.page.evaluate(() => location.hash)).toBe('#/tipitaka/vibhanga/mula/0');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('browser Back after chunk navigation returns to the previous chunk', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await s.page.click('#next-chunk');
      await waitFirstSeg(s.page, chunkFirstId('dhammasangani', dhs.parts.mula!.files[1]!));
      await s.page.goBack();
      await waitFirstSeg(s.page, 1);
      expect(await s.page.$eval('#chunk-indicator', (n) => n.textContent)).toBe(`1 / ${dhs.parts.mula!.files.length}`);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('browser Back between panels re-activates the previous panel', async () => {
    const s = await openEn();
    try {
      await s.page.click(railBtn('history'));
      await s.page.click(railBtn('settings'));
      expect((await shellState(s.page)).hash).toBe('#/settings');
      await s.page.goBack();
      await s.page.waitForFunction(() => document.getElementById('panel-history')!.classList.contains('active'));
      expect((await shellState(s.page)).active).toEqual(['history']);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  describe('invalid / odd hashes never hang the app', () => {
    const lastChunk = dhs.parts.mula!.files.length;
    const cases: Array<{ name: string; hash: string; indicator?: string; finalHash?: string }> = [
      { name: 'chunk index beyond the end is clamped to the last chunk', hash: '#/tipitaka/dhammasangani/mula/99', indicator: `${lastChunk} / ${lastChunk}`, finalHash: `#/tipitaka/dhammasangani/mula/${lastChunk - 1}` },
      { name: 'non-numeric chunk index falls back to the first chunk', hash: '#/tipitaka/dhammasangani/mula/abc', indicator: `1 / ${lastChunk}`, finalHash: '#/tipitaka/dhammasangani/mula/0' },
      { name: 'negative chunk index is clamped to the first chunk', hash: '#/tipitaka/dhammasangani/mula/-5', indicator: `1 / ${lastChunk}`, finalHash: '#/tipitaka/dhammasangani/mula/0' },
    ];
    for (const c of cases) {
      it(c.name, async () => {
        const s = await openEn({ hash: c.hash });
        try {
          await s.page.waitForSelector('#content .seg');
          expect(await s.page.$eval('#chunk-indicator', (n) => n.textContent)).toBe(c.indicator);
          expect(await s.page.evaluate(() => location.hash)).toBe(c.finalHash);
          expect(await s.page.evaluate(() => document.querySelectorAll('#content .loading').length)).toBe(0);
          noErrors(s);
        } finally {
          await s.dispose();
        }
      });
    }

    for (const hash of [
      '#/tipitaka/does-not-exist/mula/0',
      '#/tipitaka/dhammasangani/nope/0',
      '#/dossier/does-not-exist',
      '#/tipitaka/dhammasangani/mula',
      '#/totally-unknown',
      '#/',
      '#',
    ]) {
      it(`${hash} neither throws nor sticks on "Loading…", and the tree still opens a text afterwards`, async () => {
        const s = await openEn({ hash });
        try {
          // Give the async init chain a chance to settle by waiting until the tree is interactive.
          await s.page.waitForSelector('.node-label:not(.leaf)');
          const content = await s.page.evaluate(() => document.getElementById('content')!.textContent!.trim());
          expect(content).not.toBe(t('loading', 'en'));
          expect(await s.page.evaluate(() => document.querySelectorAll('#content .loading').length)).toBe(0);
          await openLeaf(s.page, 'dhammasangani', 'mula');
          expect(await s.page.$eval('#chunk-indicator', (n) => n.textContent)).toBe(`1 / ${lastChunk}`);
          noErrors(s);
        } finally {
          await s.dispose();
        }
      });
    }

    it('#/ or a hash with no route shows the welcome screen', async () => {
      const s = await openEn({ hash: '#/totally-unknown' });
      try {
        await s.page.waitForSelector('#content .welcome');
        expect(await s.page.$eval('#content .welcome-text', (n) => n.textContent)).toBe(t('welcomeBody', 'en'));
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });

    it('?seg=abc (non numeric) is ignored; the text still loads without flash', async () => {
      const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0?seg=abc' });
      try {
        await waitFirstSeg(s.page, 1);
        expect(await s.page.evaluate(() => document.querySelectorAll('.seg-flash').length)).toBe(0);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });
  });
});

// ---------------------------------------------------------------------------------------------
describe('12. PWA install container and offline cache', () => {
  /** Installs a MutationObserver recording every distinct label the install button shows. */
  async function recordButtonStates(page: Page): Promise<void> {
    await page.evaluate(() => {
      const w = window as unknown as { __btnStates: string[] };
      const btn = document.getElementById('btn-install-pwa')!;
      w.__btnStates = [btn.textContent!.trim()];
      new MutationObserver(() => {
        const txt = btn.textContent!.trim();
        if (w.__btnStates[w.__btnStates.length - 1] !== txt) w.__btnStates.push(txt);
      }).observe(btn, { childList: true, subtree: true, characterData: true });
    });
  }

  const allDataUrls = (): string[] => {
    const urls: string[] = [];
    for (const w of WORKS) for (const p of Object.values(w.parts)) for (const f of p.files) urls.push(`/data/works/${w.id}/${f}`);
    return urls;
  };

  async function verifyOfflineRun(page: Page): Promise<void> {
    await page.waitForFunction(() => document.getElementById('btn-install-pwa')!.textContent!.includes('Offline 100%'), { timeout: 240000 });
    const states = await page.evaluate(() => (window as unknown as { __btnStates: string[] }).__btnStates);
    const pcts = states.map((x) => /Offline \((\d+)%\)/.exec(x)?.[1]).filter((x): x is string => x !== undefined).map(Number);
    expect(pcts.length).toBeGreaterThan(0);
    expect([...pcts].sort((a, b) => a - b)).toEqual(pcts); // progress never goes backwards
    expect(pcts.every((p) => p >= 0 && p < 100)).toBe(true);
    expect(states[states.length - 1]).toContain('✅ Offline 100%');
    expect(await page.$eval('#btn-install-pwa', (b) => (b as HTMLButtonElement).disabled)).toBe(true);

    const cached = await page.evaluate(async (name) => {
      const c = await caches.open(name);
      return (await c.keys()).map((r) => new URL(r.url).pathname);
    }, APP_CACHE_NAME);
    for (const u of ['/', '/index.html', '/css/style.css', '/data/manifest.json', '/js/app.js', '/js/i18n.js', '/data/dossiers/sukkhavipassaka.html', ...allDataUrls()]) {
      const base = new URL(BASE_URL).pathname.replace(/\/$/, '');
      expect(cached).toContain(base + u);
    }

    // After the 3.5s "done" state the button goes back to its original label and is enabled.
    await page.waitForFunction(
      () => {
        const b = document.getElementById('btn-install-pwa') as HTMLButtonElement;
        return !b.disabled && b.textContent!.trim() === '📲 Offline App';
      },
      { timeout: 15000 },
    );
  }

  it('in Chrome (beforeinstallprompt supported) the install container is hidden until the browser offers installation', async () => {
    const s = await openEn();
    try {
      expect(await s.page.evaluate(() => 'onbeforeinstallprompt' in window)).toBe(true);
      expect(await disp(s.page, '#pwa-install-container')).toBe('none');
      expect(await s.page.$eval('#btn-install-pwa', (b) => b.textContent!.trim())).toBe(`📲 ${t('pwaInstallBtn', 'en')}`);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('a beforeinstallprompt event shows the container; accepting the prompt hides it and does NOT start the offline cache', async () => {
    const s = await openEn();
    try {
      await s.page.evaluate(() => {
        const w = window as unknown as { __prompted: number };
        w.__prompted = 0;
        const ev = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => void; userChoice: Promise<{ outcome: string }> };
        ev.prompt = () => { w.__prompted++; };
        ev.userChoice = Promise.resolve({ outcome: 'accepted' });
        window.dispatchEvent(ev);
      });
      expect(await disp(s.page, '#pwa-install-container')).toBe('block');
      await s.page.click('#btn-install-pwa');
      await s.page.waitForFunction(() => getComputedStyle(document.getElementById('pwa-install-container')!).display === 'none');
      expect(await s.page.evaluate(() => (window as unknown as { __prompted: number }).__prompted)).toBe(1);
      expect(await s.page.evaluate(() => (window as unknown as { __deferredPwaPrompt: unknown }).__deferredPwaPrompt)).toBeNull();
      expect(
        await s.page.evaluate(async (name) => {
          const c = await caches.open(name);
          return (await c.keys()).filter((r) => r.url.includes('/data/works/')).length;
        }, APP_CACHE_NAME),
      ).toBe(0);
      expect(await s.page.$eval('#btn-install-pwa', (b) => (b as HTMLButtonElement).disabled)).toBe(false);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('dismissing the install prompt falls back to the offline cache: progress is monotonic, ends in "Offline 100%", cache holds every corpus file, then the button resets', async () => {
    const s = await openEn();
    try {
      await s.page.evaluate(() => {
        const ev = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => void; userChoice: Promise<{ outcome: string }> };
        ev.prompt = () => undefined;
        ev.userChoice = Promise.resolve({ outcome: 'dismissed' });
        window.dispatchEvent(ev);
      });
      await recordButtonStates(s.page);
      await s.page.click('#btn-install-pwa');
      await verifyOfflineRun(s.page);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('browsers without beforeinstallprompt (Safari/Firefox): container is shown and the button runs the offline cache directly', async () => {
    const s = await openEn();
    try {
      await s.page.evaluateOnNewDocument(() => {
        delete (Window.prototype as unknown as Record<string, unknown>)['onbeforeinstallprompt'];
        delete (window as unknown as Record<string, unknown>)['onbeforeinstallprompt'];
      });
      await s.page.reload();
      await s.page.waitForSelector('.node-label.leaf');
      expect(await s.page.evaluate(() => 'onbeforeinstallprompt' in window)).toBe(false);
      expect(await disp(s.page, '#pwa-install-container')).toBe('block');
      await recordButtonStates(s.page);
      await s.page.click('#btn-install-pwa');
      await verifyOfflineRun(s.page);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

// ---------------------------------------------------------------------------------------------
describe('13. Responsiveness (<= 860px drawer behaviour, no horizontal overflow)', () => {
  const dhs = work('dhammasangani');
  const phoneOrTablet: Array<[string, Viewport]> = [
    ['PHONE 375', PHONE],
    ['TABLET 820', TABLET],
    ['860 (upper bound)', { width: 860, height: 900 }],
  ];

  for (const [name, vp] of phoneOrTablet) {
    it(`${name}: drawer is open at start, and picking a work collapses it (class, ›, --panel-w 0px, display none)`, async () => {
      const s = await openEn({ viewport: vp });
      try {
        expect((await shellState(s.page)).collapsed).toBe(false);
        expect(await disp(s.page, '#side-panel')).toBe('block');
        await openLeaf(s.page, 'dhammasangani', 'mula');
        await s.page.waitForFunction(() => document.getElementById('side-panel')!.classList.contains('collapsed'));
        const st = await shellState(s.page);
        expect(st.cssW).toBe('0px');
        expect(st.btn).toBe('›');
        expect(await disp(s.page, '#side-panel')).toBe('none');
        expect(await s.page.$eval('#chunk-indicator', (n) => n.textContent)).toBe(`1 / ${dhs.parts.mula!.files.length}`);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });
  }

  it('861px is the desktop layout: the panel stays open after picking a work', async () => {
    const s = await openEn({ viewport: { width: 861, height: 900 } });
    try {
      await openLeaf(s.page, 'dhammasangani', 'mula');
      await s.page.waitForFunction(() => document.querySelector('#chunk-indicator')!.textContent !== '');
      const st = await shellState(s.page);
      expect(st.collapsed).toBe(false);
      expect(await disp(s.page, '#panel-resizer')).toBe('block');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('PHONE: opening the dossier from the tree collapses the drawer', async () => {
    const s = await openEn({ viewport: PHONE });
    try {
      await s.page.click('.node-label.leaf.dossier-leaf[data-dossier-id="sukkhavipassaka"]');
      await s.page.waitForSelector('#content .dossier-root');
      await s.page.waitForFunction(() => document.getElementById('side-panel')!.classList.contains('collapsed'));
      expect(await disp(s.page, '#side-panel')).toBe('none');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('PHONE: deep link to a text loads it and leaves the drawer collapsed', async () => {
    const s = await openEn({ viewport: PHONE, hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await s.page.waitForFunction(() => document.getElementById('side-panel')!.classList.contains('collapsed'));
      expect(await disp(s.page, '#side-panel')).toBe('none');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('TABLET: a same-chunk ?seg hashchange collapses the re-opened drawer and flashes the segment', async () => {
    const s = await openEn({ viewport: TABLET, hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await s.page.waitForFunction(() => document.getElementById('side-panel')!.classList.contains('collapsed'));
      await s.page.click(railBtn('history'));
      expect((await shellState(s.page)).collapsed).toBe(false);
      await s.page.goto(BASE_URL + '#/tipitaka/dhammasangani/mula/0?seg=30');
      await s.page.waitForSelector('.seg[data-seg-id="30"].seg-flash');
      expect((await shellState(s.page)).collapsed).toBe(true);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('PHONE: the rail becomes a bottom bar and every rail button is reachable and switches the panel', async () => {
    const s = await openEn({ viewport: PHONE });
    try {
      const geo = await s.page.evaluate(() => {
        const r = document.getElementById('icon-rail')!.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, height: r.height, w: r.width, vh: window.innerHeight };
      });
      expect(geo.bottom).toBe(geo.vh);
      expect(geo.height).toBe(60);
      expect(geo.w).toBe(375);
      for (const p of ['history', 'search', 'settings', 'export', 'dictionary']) {
        await s.page.click(railBtn(p));
        const st = await shellState(s.page);
        expect(st.active).toEqual([p]);
        expect(st.panels).toEqual([`panel-${p}`]);
        expect(st.collapsed).toBe(false);
      }
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  // ---- no horizontal overflow on the main screens ----
  type Screen = { name: string; setup: (page: Page) => Promise<void> };
  const screens: Screen[] = [
    { name: 'welcome + tree', setup: async () => undefined },
    { name: 'Dictionary panel', setup: (p) => p.click(railBtn('dictionary')) },
    { name: 'History panel', setup: (p) => p.click(railBtn('history')) },
    { name: 'Search panel', setup: (p) => p.click(railBtn('search')) },
    { name: 'Settings panel', setup: (p) => p.click(railBtn('settings')) },
    { name: 'Export panel', setup: (p) => p.click(railBtn('export')) },
    { name: 'text (Dhammasaṅgaṇī Mūla)', setup: (p) => openLeaf(p, 'dhammasangani', 'mula') },
    { name: 'commentary text with version tabs', setup: (p) => openLeaf(p, 'lessons-in-abhidhamma', 'texto') },
    { name: 'text with chapter dropdown open', setup: async (p) => { await openLeaf(p, 'dhammasangani', 'mula'); await p.click('.chapter-nav-btn'); await p.waitForSelector('.chapter-nav-list:not([hidden])'); } },
    { name: 'dossier', setup: async (p) => { await p.click('.node-label.leaf.dossier-leaf'); await p.waitForSelector('#content .dossier-root'); } },
    { name: 'SRS vocab', setup: async (p) => { await p.goto(BASE_URL + '#/srs'); await p.waitForFunction(() => getComputedStyle(document.getElementById('reader-srs')!).display === 'flex'); } },
    { name: 'SRS abhidhamma', setup: async (p) => { await p.goto(BASE_URL + '#/srs/abhidhamma'); await p.waitForFunction(() => getComputedStyle(document.getElementById('srs-abhidhamma-main')!).display === 'flex'); } },
    { name: 'SRS mnemonic', setup: async (p) => { await p.goto(BASE_URL + '#/srs/mnemonic'); await p.waitForFunction(() => getComputedStyle(document.getElementById('srs-mnemonic-main')!).display === 'flex'); } },
  ];
  const viewports: Array<[string, Viewport]> = [
    ['DESKTOP 1280', DESKTOP],
    ['TABLET 820', TABLET],
    ['PHONE 375', PHONE],
  ];
  for (const [vpName, vp] of viewports) {
    describe(`no horizontal overflow @ ${vpName}`, () => {
      for (const sc of screens) {
        it(sc.name, async () => {
          const s = await openEn({ viewport: vp });
          try {
            await sc.setup(s.page);
            const m = await s.page.evaluate(() => ({
              doc: document.documentElement.scrollWidth,
              body: document.body.scrollWidth,
              inner: window.innerWidth,
            }));
            expect(m.doc).toBeLessThanOrEqual(m.inner);
            expect(m.body).toBeLessThanOrEqual(m.inner);
            noErrors(s);
          } finally {
            await s.dispose();
          }
        });
      }
    });
  }

  // Confirmed layout bug (see report): on desktop/tablet #app is a grid with `height:100vh` but no
  // constrained row, so a long text makes the rail, side panel and reader as tall as the whole text;
  // the prev/next bar is then thousands of px below the fold. `it.fails` flips to red once fixed.
  it.fails('BUG: with a long text open, the prev/next bar (#toc-nav) stays inside the viewport at DESKTOP', async () => {
    const s = await openEn({ viewport: DESKTOP, hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      const r = await s.page.evaluate(() => {
        const b = document.getElementById('toc-nav')!.getBoundingClientRect();
        return { bottom: b.bottom, vh: window.innerHeight };
      });
      expect(r.bottom).toBeLessThanOrEqual(r.vh);
    } finally {
      await s.dispose();
    }
  });
});

// ---------------------------------------------------------------------------------------------
describe('14. Debate toggle #btn-toggle-interlocutor (open/close only)', () => {
  it('starts closed (label, aria-expanded=false, container hidden) with the i18n aria-label', async () => {
    const s = await openEn();
    try {
      const v = await s.page.evaluate(() => {
        const b = document.getElementById('btn-toggle-interlocutor')!;
        return [b.textContent, b.getAttribute('aria-expanded'), b.getAttribute('aria-label'), getComputedStyle(document.getElementById('interlocutor-container')!).display];
      });
      expect(v).toEqual([t('debate_btn_open', 'en'), 'false', t('debateToggleAria', 'en'), 'none']);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('click opens (label "Close Debate", aria-expanded=true, container visible) and click again closes it', async () => {
    const s = await openEn();
    try {
      await s.page.click('#btn-toggle-interlocutor');
      await s.page.waitForFunction(() => document.getElementById('btn-toggle-interlocutor')!.getAttribute('aria-expanded') === 'true');
      expect(await s.page.$eval('#btn-toggle-interlocutor', (b) => b.textContent)).toBe(t('debate_btn_close', 'en'));
      expect(await disp(s.page, '#interlocutor-container')).toBe('block');
      await s.page.click('#btn-toggle-interlocutor');
      await s.page.waitForFunction(() => document.getElementById('btn-toggle-interlocutor')!.getAttribute('aria-expanded') === 'false');
      expect(await s.page.$eval('#btn-toggle-interlocutor', (b) => b.textContent)).toBe(t('debate_btn_open', 'en'));
      expect(await disp(s.page, '#interlocutor-container')).toBe('none');
      // Re-opening works the second time too (module already loaded).
      await s.page.click('#btn-toggle-interlocutor');
      await s.page.waitForFunction(() => document.getElementById('btn-toggle-interlocutor')!.getAttribute('aria-expanded') === 'true');
      expect(await disp(s.page, '#interlocutor-container')).toBe('block');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('the label follows the UI language when the debate is open (Spanish: "Cerrar Debate")', async () => {
    const s = await openEn();
    try {
      await s.page.click('#btn-toggle-interlocutor');
      await s.page.waitForFunction(() => document.getElementById('btn-toggle-interlocutor')!.getAttribute('aria-expanded') === 'true');
      await s.page.click(railBtn('settings'));
      await s.page.select('#setting-lang', 'es');
      await s.page.waitForFunction((txt) => document.getElementById('btn-toggle-interlocutor')!.textContent === txt, {}, t('debate_btn_close', 'es'));
      expect(await s.page.$eval('#btn-toggle-interlocutor', (b) => b.getAttribute('aria-label'))).toBe(t('debateToggleAria', 'es'));
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});
