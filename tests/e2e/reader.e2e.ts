import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Page } from 'puppeteer';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { t } from '../../src/i18n.js';
import {
  assertSiteServed,
  BASE_URL,
  expandTreeAncestors,
  launchBrowser,
  openSite,
  PHONE,
  type LaunchedBrowser,
  type PageSession,
  type Viewport,
} from './helpers.js';

/**
 * E2E: tree, part tabs, chunk navigation, chapter dropdown, commentary version tabs, reading settings,
 * language, persistence, history/bookmarks, text selection and note tooltip.
 * Expected values come from data/manifest.json, data/works/**, data/dossiers/*, src/i18n.ts.
 */

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const readJson = <T>(rel: string): T => JSON.parse(fs.readFileSync(REPO + rel, 'utf8')) as T;

interface TocEntry { id: number | string; rend: string; text: string; chunk: number }
interface PartEntry { label: string; files: string[]; toc: TocEntry[] }
interface WorkEntry { id: string; title: string; author?: string; emphasis?: string; languages?: string[]; parts: Record<string, PartEntry> }
interface Seg { id: number | string; rend: string; paranum: string | number | null; pali: string; en: string; pt: string; es: string; notes?: string[] }

const manifest = readJson<{ groups: Record<string, WorkEntry[]> }>('data/manifest.json');
const GROUP_ORDER = ['abhidhamma', 'outros', 'visuddhimagga', 'comentarios'];
/** Emphasis levels under each author in Contemporary Commentaries, in the order src/tree.ts renders them. */
const EMPHASIS_ORDER = ['vipassana', 'abhidhamma'];
/** Authors of Contemporary Commentaries in order of first appearance in the manifest. */
const COMMENTARY_AUTHORS = [...new Set((manifest.groups.comentarios ?? []).map((w) => w.author).filter((a): a is string => !!a))];
const WORKS: Array<WorkEntry & { group: string }> = Object.entries(manifest.groups).flatMap(([g, ws]) => ws.map((w) => ({ ...w, group: g })));
const work = (id: string): WorkEntry & { group: string } => {
  const w = WORKS.find((x) => x.id === id);
  if (!w) throw new Error(`obra ${id} ausente do manifest`);
  return w;
};
const chunkCache = new Map<string, Seg[]>();
const readChunk = (workId: string, file: string): Seg[] => {
  const k = `${workId}/${file}`;
  if (!chunkCache.has(k)) chunkCache.set(k, readJson<Seg[]>(`data/works/${workId}/${file}`));
  return chunkCache.get(k)!;
};
const chunkOf = (workId: string, partKey: string, i: number): Seg[] => readChunk(workId, work(workId).parts[partKey]!.files[i]!);
const firstId = (workId: string, partKey: string, i = 0): number | string => chunkOf(workId, partKey, i)[0]!.id;
/**
 * Chapter target chunk. Segment ids are NOT unique across the chunks of a part in this corpus (e.g. Paṭṭhāna ids
 * restart), so the oracle is the manifest's `chunk` field, sanity-checked against the data file it points to.
 */
const chapterChunk = (workId: string, partKey: string, ch: TocEntry): number => {
  const file = work(workId).parts[partKey]!.files[ch.chunk]!;
  if (!readChunk(workId, file).some((x) => String(x.id) === String(ch.id))) throw new Error(`capítulo ${ch.id} não está em ${file}`);
  return ch.chunk;
};
const strip = (h: string | null | undefined): string => (h ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const norm = (h: string | null | undefined): string => (h ?? '').replace(/\s+/g, ' ').trim();
const railBtn = (p: string): string => `.rail-btn[data-panel="${p}"]`;
const SETTINGS_KEY = 'atp.settings.v1';

let launched: LaunchedBrowser;
beforeAll(async () => {
  await assertSiteServed();
  launched = await launchBrowser();
});
afterAll(async () => {
  await launched?.close();
});

async function openEn(opts: { viewport?: Viewport; hash?: string } = {}): Promise<PageSession> {
  const s = await openSite(launched.browser, opts);
  const nav = await s.page.evaluate(() => navigator.language);
  if (!/^en/i.test(nav)) {
    await s.page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ translationLang: 'en', uiLang: 'en', commentaryMode: 'en+pt' })), SETTINGS_KEY);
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
const waitFirstSeg = (page: Page, id: number | string): Promise<unknown> =>
  page.waitForFunction((want) => document.querySelector('#content .seg')?.getAttribute('data-seg-id') === String(want), {}, id);
const disp = (page: Page, sel: string): Promise<string> => page.evaluate((s) => getComputedStyle(document.querySelector(s)!).display, sel);
const stored = (page: Page, key: string): Promise<Record<string, unknown>> =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}') as Record<string, unknown>, key);

/** Clicks a rail button and waits for the drawer width transition to finish (the layout shifts while it animates). */
async function openPanel(page: Page, panel: string): Promise<void> {
  await page.click(railBtn(panel));
  if (panel === 'srs') return;
  await page.waitForFunction(() => {
    const css = parseFloat(document.documentElement.style.getPropertyValue('--panel-w'));
    const w = document.getElementById('side-panel')!.getBoundingClientRect().width;
    return Number.isNaN(css) || Math.abs(w - css) < 0.5;
  });
}

async function openLeaf(page: Page, workId: string, partKey: string): Promise<void> {
  const w = work(workId);
  const leafSel = `.node-label.leaf[data-work-id="${workId}"][data-part-key="${partKey}"]`;
  const visible = await page.evaluate((sel) => {
    const l = document.querySelector<HTMLElement>(sel);
    return !!l && l.offsetParent !== null;
  }, leafSel);
  if (!visible) {
    const label = await page.evaluateHandle(
      (title) =>
        [...document.querySelectorAll<HTMLElement>('#tree .node-label:not(.leaf)')].find((n) => n.querySelector('span:not(.caret)')?.textContent === title) ?? null,
      w.title,
    );
    const el = label.asElement();
    if (!el) throw new Error(`nó ${w.title} não encontrado`);
    // Commentary works sit under collapsed Author → Emphasis nodes: open those first.
    await expandTreeAncestors(page, el);
    await el.click();
    if (Object.keys(w.parts).length === 1) {
      await waitFirstSeg(page, firstId(workId, partKey));
      return;
    }
  }
  await page.click(leafSel);
  await waitFirstSeg(page, firstId(workId, partKey));
}

interface DomSeg {
  id: string;
  rend: string;
  dataPali: string;
  cls: string;
  badge: string | null;
  pali: string;
  transl: string;
  paliShown: boolean;
  translShown: boolean;
  bookmarkIn: string | null;
  commentary: string | undefined;
}
const readSegs = (page: Page): Promise<DomSeg[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('#content .seg')].map((d) => {
      const pl = d.querySelector('.pali-line')!;
      const tl = d.querySelector('.translation-line')!;
      const paliSpan = pl.querySelector(':scope > span:not(.paranum-badge)');
      const tclone = tl.cloneNode(true) as HTMLElement;
      tclone.querySelectorAll('.bookmark-toggle').forEach((b) => b.remove());
      const bm = d.querySelector('.bookmark-toggle');
      return {
        id: d.dataset.segId ?? '',
        rend: d.dataset.rend ?? '',
        dataPali: d.dataset.pali ?? '',
        cls: d.className,
        badge: pl.querySelector('.paranum-badge')?.textContent ?? null,
        pali: paliSpan?.textContent ?? '',
        transl: tclone.textContent ?? '',
        paliShown: getComputedStyle(pl).display !== 'none',
        translShown: getComputedStyle(tl).display !== 'none',
        bookmarkIn: bm ? (bm.closest('.pali-line') ? 'pali' : 'translation') : null,
        commentary: d.dataset.commentary,
      };
    }),
  );

/** Drag-selects characters [from,to) of the first long-enough text node under `selector` with the real mouse. */
async function dragSelect(page: Page, selector: string, from: number, to: number): Promise<void> {
  const pos = await page.evaluate(
    (sel, a, b) => {
      const el = document.querySelector(sel)!;
      el.scrollIntoView({ block: 'center' });
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode() as Text | null;
      while (node && (node.nodeValue ?? '').length < b) node = walker.nextNode() as Text | null;
      if (!node) throw new Error(`nenhum nó de texto com ${b}+ caracteres em ${sel}`);
      const r = document.createRange();
      r.setStart(node, a);
      r.setEnd(node, b);
      const rect = r.getBoundingClientRect();
      return { x1: rect.left + 1, x2: rect.right - 1, y: rect.top + rect.height / 2 };
    },
    selector,
    from,
    to,
  );
  await page.mouse.move(pos.x1, pos.y);
  await page.mouse.down();
  await page.mouse.move(pos.x2, pos.y, { steps: 6 });
  await page.mouse.up();
}

// ---------------------------------------------------------------------------------------------
describe('3. Tree (#tree)', () => {
  it('lists groups in the app order with translated titles, every manifest work in order, and every part as a leaf (labels from i18n)', async () => {
    const s = await openEn();
    try {
      const dom = await s.page.evaluate(() =>
        [...document.querySelectorAll('#tree > ul > li')].map((g) => ({
          title: g.querySelector(':scope > .group-title')!.textContent,
          works: [...g.querySelectorAll(':scope > ul > li')].map((li) => ({
            label: li.querySelector(':scope > .node-label span:not(.caret)')?.textContent ?? li.querySelector(':scope > .node-label')!.textContent,
            leaves: [...li.querySelectorAll(':scope > ul > li > .node-label.leaf')].map((l) => [(l as HTMLElement).dataset.workId, (l as HTMLElement).dataset.partKey, l.textContent]),
          })),
        })),
      );
      const expected = [
        ...GROUP_ORDER.map((g) => ({
          title: t(`groupTitle_${g}`, 'en'),
          // Contemporary Commentaries lists authors at the top level (works nest below Author → Emphasis).
          works:
            g === 'comentarios'
              ? COMMENTARY_AUTHORS.map((a) => ({ label: a, leaves: [] }))
              : manifest.groups[g]!.map((w) => ({
                  label: w.title,
                  leaves: Object.keys(w.parts).map((k) => [w.id, k, t(`part_${k}`, 'en') || w.parts[k]!.label]),
                })),
        })),
        { title: t('groupTitle_dossiers', 'en'), works: [{ label: 'Sukkhavipassaka & Paññāvimutta', leaves: [] }] },
      ];
      expect(dom.length).toBe(expected.length);
      expect(dom.slice(0, 4)).toEqual(expected.slice(0, 4));
      expect(dom[4]!.title).toBe(expected[4]!.title);
      expect(dom[4]!.works.map((w) => w.label)).toEqual(['Sukkhavipassaka & Paññāvimutta']);
      // Every part of every work is a leaf somewhere in the tree, including the ones nested under authors.
      const leafCount = await s.page.$$eval('#tree .node-label.leaf[data-work-id]', (l) => l.length);
      expect(leafCount).toBe(WORKS.reduce((n, w) => n + Object.keys(w.parts).length, 0));
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('nests Contemporary Commentaries as Author → Emphasis → Work, every level collapsed until opened', async () => {
    const s = await openEn();
    try {
      const authorNodes = await s.page.evaluate(() => {
        const group = [...document.querySelectorAll('#tree > ul > li')].find((g) => g.querySelector(':scope > .group-title')?.textContent === 'Contemporary Commentaries')!;
        return [...group.querySelectorAll(':scope > ul > li')].map((author) => ({
          author: author.querySelector(':scope > .node-label span:not(.caret)')!.textContent,
          open: (author.querySelector(':scope > ul') as HTMLElement).style.display !== 'none',
          emphases: [...author.querySelectorAll(':scope > ul > li')].map((e) => ({
            label: e.querySelector(':scope > .node-label span:not(.caret)')!.textContent,
            works: [...e.querySelectorAll(':scope > ul > li')].map((w) => w.querySelector(':scope > .node-label span:not(.caret)')?.textContent ?? w.querySelector(':scope > .node-label')!.textContent),
          })),
        }));
      });
      const commentaries = manifest.groups.comentarios!;
      expect(authorNodes.map((a) => a.author)).toEqual(COMMENTARY_AUTHORS);
      expect(authorNodes.every((a) => a.open === false)).toBe(true);
      authorNodes.forEach((node, i) => {
        const mine = commentaries.filter((w) => w.author === COMMENTARY_AUTHORS[i]);
        const expectedEmphases = EMPHASIS_ORDER.filter((e) => mine.some((w) => w.emphasis === e));
        expect(node.emphases.map((e) => e.label)).toEqual(expectedEmphases.map((e) => t(`emphasis_${e}`, 'en')));
        node.emphases.forEach((e, j) => {
          expect(e.works).toEqual(mine.filter((w) => w.emphasis === expectedEmphases[j]).map((w) => w.title));
        });
      });
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('starts fully collapsed: all part lists hidden, no caret open, no active leaf, welcome shown', async () => {
    const s = await openEn();
    try {
      const r = await s.page.evaluate(() => ({
        shownLists: [...document.querySelectorAll<HTMLElement>('#tree li > ul > li > ul')].filter((u) => u.style.display !== 'none').length,
        carets: document.querySelectorAll('.caret.open').length,
        active: document.querySelectorAll('.leaf-active').length,
        welcome: !!document.querySelector('#content .welcome'),
        carets0: [...document.querySelectorAll('.caret')].every((c) => c.textContent === '▸'),
      }));
      expect(r).toEqual({ shownLists: 0, carets: 0, active: 0, welcome: true, carets0: true });
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('clicking a multi-part work toggles its parts (caret .open) without opening any text; second click collapses', async () => {
    const s = await openEn();
    try {
      const label = '#tree .node-label:not(.leaf)';
      const info = () =>
        s.page.evaluate(() => {
          const l = document.querySelector('#tree .node-label:not(.leaf)')!;
          const ul = l.parentElement!.querySelector('ul')!;
          return { display: ul.style.display, caret: l.querySelector('.caret')!.classList.contains('open'), welcome: !!document.querySelector('#content .welcome'), hash: location.hash };
        });
      await s.page.click(label);
      expect(await info()).toEqual({ display: 'block', caret: true, welcome: true, hash: '' });
      await s.page.click(label);
      expect(await info()).toEqual({ display: 'none', caret: false, welcome: true, hash: '' });
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('expanding a second work does not collapse the first (no accordion)', async () => {
    const s = await openEn();
    try {
      const labels = await s.page.$$('#tree .node-label:not(.leaf)');
      await labels[0]!.click();
      await labels[1]!.click();
      expect(await s.page.evaluate(() => [...document.querySelectorAll('#tree .caret')].slice(0, 3).map((c) => c.classList.contains('open')))).toEqual([true, true, false]);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('a single-part work (Abhidhammatthasaṅgaha) opens immediately from its label; clicking again only collapses', async () => {
    const s = await openEn();
    try {
      await openLeaf(s.page, 'abhidhammatthasangaha', 'mula');
      expect(await s.page.evaluate(() => location.hash)).toBe('#/tipitaka/abhidhammatthasangaha/mula/0');
      const w = work('abhidhammatthasangaha');
      const label = await s.page.evaluateHandle(() => [...document.querySelectorAll<HTMLElement>('#tree .node-label:not(.leaf)')].find((n) => n.textContent!.includes('Abhidhammatthasaṅgaha'))!);
      await (label.asElement() as import('puppeteer').ElementHandle<HTMLElement>).click();
      expect(await s.page.evaluate(() => document.querySelector<HTMLElement>('.leaf[data-work-id="abhidhammatthasangaha"]')!.offsetParent === null)).toBe(true);
      // content untouched
      expect(await s.page.$eval('#chunk-indicator', (n) => n.textContent)).toBe(`1 / ${w.parts.mula!.files.length}`);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('marks exactly one active leaf, moving it (and expanding its branch) when another text is opened', async () => {
    const s = await openEn();
    try {
      await openLeaf(s.page, 'dhammasangani', 'attha');
      const act = () => s.page.$$eval('.leaf-active', (ns) => ns.map((n) => `${(n as HTMLElement).dataset.workId}/${(n as HTMLElement).dataset.partKey}`));
      expect(await act()).toEqual(['dhammasangani/attha']);
      await openLeaf(s.page, 'vibhanga', 'tika');
      expect(await act()).toEqual(['vibhanga/tika']);
      // the first work stays expanded, the second branch is expanded and its caret open
      expect(await s.page.evaluate(() => [...document.querySelectorAll('#tree .caret')].slice(0, 2).map((c) => c.classList.contains('open')))).toEqual([true, true]);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('tree nodes are keyboard-operable (role=button, tabindex=0; Enter expands, Space opens a part)', async () => {
    const s = await openEn();
    try {
      const attrs = await s.page.evaluate(() => {
        const l = document.querySelector('#tree .node-label')!;
        return [l.getAttribute('role'), l.getAttribute('tabindex')];
      });
      expect(attrs).toEqual(['button', '0']);
      await s.page.focus('#tree .node-label:not(.leaf)');
      await s.page.keyboard.press('Enter');
      expect(await s.page.evaluate(() => document.querySelector('#tree .caret')!.classList.contains('open'))).toBe(true);
      await s.page.focus('.node-label.leaf[data-work-id="dhammasangani"][data-part-key="tika"]');
      await s.page.keyboard.press('Space');
      await waitFirstSeg(s.page, firstId('dhammasangani', 'tika'));
      expect(await s.page.evaluate(() => location.hash)).toBe('#/tipitaka/dhammasangani/tika/0');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  describe('every work/part leaf opens the right text (manifest + data/works as oracle)', () => {
    for (const w of WORKS) {
      for (const partKey of Object.keys(w.parts)) {
        it(`${w.id} / ${partKey}`, async () => {
          const part = w.parts[partKey]!;
          const s = await openEn();
          try {
            await openLeaf(s.page, w.id, partKey);
            const segs = chunkOf(w.id, partKey, 0);
            const isComm = w.group === 'comentarios';
            const ui = await s.page.evaluate(() => ({
              hash: location.hash,
              ind: document.getElementById('chunk-indicator')!.textContent,
              crumb: document.getElementById('breadcrumb')!.textContent,
              active: [...document.querySelectorAll<HTMLElement>('.leaf-active')].map((n) => `${n.dataset.workId}/${n.dataset.partKey}`),
              tabs: [...document.querySelectorAll('#part-tabs .part-tab')].map((b) => [b.textContent, b.classList.contains('active')]),
              toc: getComputedStyle(document.getElementById('toc-nav')!).display,
              chapBtn: document.querySelector('#chapter-nav .chapter-nav-btn')?.textContent ?? null,
              chapHidden: document.getElementById('chapter-nav')!.hidden,
              chapItems: [...document.querySelectorAll('#chapter-nav .chapter-nav-list li')].map((li) => [li.querySelector('.chap-num')!.textContent, li.querySelector('.chap-text')!.textContent]),
              hist: JSON.parse(localStorage.getItem('atp.history.v1')!)[0],
            }));
            expect(ui.hash).toBe(`#/tipitaka/${w.id}/${partKey}/0`);
            expect(ui.ind).toBe(`1 / ${part.files.length}`);
            expect(ui.crumb).toBe(`${t(`groupTitle_${w.group}`, 'en')} › ${w.title}`);
            expect(ui.active).toEqual([`${w.id}/${partKey}`]);
            expect(ui.toc).toBe('flex');
            if (isComm) {
              expect(ui.tabs.map((x) => x[0])).toEqual(
                (w.languages?.includes('es') ? ['verEn', 'verEnPt', 'verEnEs', 'verPt', 'verEs'] : ['verEn', 'verEnPt', 'verPt']).map((k) => t(k, 'en')),
              );
              expect(ui.tabs.filter((x) => x[1]).map((x) => x[0])).toEqual([t('verEnPt', 'en')]);
            } else {
              expect(ui.tabs).toEqual(Object.keys(w.parts).map((k) => [t(`part_${k}`, 'en') || w.parts[k]!.label, k === partKey]));
            }
            expect(ui.hist).toMatchObject({ workId: w.id, partKey, chunk: 0, title: `${w.title} — ${t(`part_${partKey}`, 'en')}` });

            // chapter dropdown: count + labels come from the manifest toc
            const chapters = part.toc.filter((e) => e.rend === 'chapter');
            expect(ui.chapHidden).toBe(false);
            expect(ui.chapBtn).toContain(String(chapters.length));
            expect(ui.chapItems.map((x) => x[0])).toEqual(chapters.map((_, i) => `${i + 1}.`));
            if (!isComm) {
              expect(ui.chapItems.map((x) => x[1])).toEqual(chapters.map((c) => c.text.replace(/^\d+\.\s*/, '')));
            }

            // every segment of the first chunk is rendered with the corpus text
            const dom = await readSegs(s.page);
            expect(dom.map((d) => d.id)).toEqual(segs.map((x) => String(x.id)));
            expect(dom.map((d) => d.rend)).toEqual(segs.map((x) => x.rend));
            expect(dom.map((d) => d.dataPali)).toEqual(segs.map((x) => x.pali || ''));
            expect(dom.map((d) => d.badge)).toEqual(segs.map((x) => (x.paranum ? String(x.paranum) : null)));
            expect(dom.map((d) => norm(d.pali))).toEqual(segs.map((x) => strip(x.pali)));
            expect(dom.map((d) => norm(d.transl))).toEqual(segs.map((x) => strip(isComm ? x.pt : x.en)));
            noErrors(s);
          } finally {
            await s.dispose();
          }
        });
      }
    }
  });

  it('dossier leaf opens the Sukkhavipassaka dossier: breadcrumb, hash, active leaf, dossier mode, prev/next bar hidden, no part tabs', async () => {
    const s = await openEn();
    try {
      await s.page.click('.node-label.leaf.dossier-leaf[data-dossier-id="sukkhavipassaka"]');
      await s.page.waitForSelector('#content .dossier-root');
      const r = await s.page.evaluate(() => ({
        hash: location.hash,
        crumb: document.getElementById('breadcrumb')!.textContent,
        active: [...document.querySelectorAll<HTMLElement>('.leaf-active')].map((n) => n.dataset.dossierId ?? `${n.dataset.workId}`),
        mode: document.getElementById('content')!.classList.contains('dossier-content-mode'),
        toc: getComputedStyle(document.getElementById('toc-nav')!).display,
        tabs: document.querySelectorAll('#part-tabs .part-tab').length,
        cards: document.querySelectorAll('#content .dossier-passage-card[data-passage-num]').length,
      }));
      const html = fs.readFileSync(REPO + 'data/dossiers/sukkhavipassaka.html', 'utf8');
      const expectedCards = (html.match(/class="dossier-passage-card"[^>]*data-passage-num="\d+"/g) ?? []).length;
      expect(expectedCards).toBe(55);
      expect(r).toEqual({
        hash: '#/dossier/sukkhavipassaka',
        crumb: `${t('groupTitle_dossiers', 'en')} › Sukkhavipassaka & Paññāvimutta`,
        active: ['sukkhavipassaka'],
        mode: true,
        toc: 'none',
        tabs: 0,
        cards: expectedCards,
      });
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('dossier chapter dropdown lists all passages; picking one closes the list and flashes that passage', async () => {
    const s = await openEn({ hash: '#/dossier/sukkhavipassaka' });
    try {
      await s.page.waitForSelector('#chapter-nav .chapter-nav-btn');
      expect(await s.page.$eval('#chapter-nav', (n) => (n as HTMLElement).hidden)).toBe(false);
      expect(await s.page.$eval('.chapter-nav-btn', (b) => b.textContent)).toContain('55');
      await s.page.click('.chapter-nav-btn');
      const items = await s.page.$$eval('.chapter-nav-list li .chap-num', (ns) => ns.map((n) => n.textContent));
      expect(items).toEqual(Array.from({ length: 55 }, (_, i) => `${i + 1}.`));
      await s.page.click('.chapter-nav-list li:nth-child(10)');
      await s.page.waitForSelector('.dossier-passage-card[data-passage-num="10"].seg-flash');
      expect(await s.page.$eval('.chapter-nav-list', (n) => (n as HTMLElement).hidden)).toBe(true);
      expect(await s.page.$eval('.chapter-nav-btn', (n) => n.getAttribute('aria-expanded'))).toBe('false');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('opening a text after a dossier restores the reader chrome (prev/next bar, no dossier mode) and clears the dossier leaf', async () => {
    const s = await openEn({ hash: '#/dossier/sukkhavipassaka' });
    try {
      await s.page.waitForSelector('#content .dossier-root');
      await openLeaf(s.page, 'dhammasangani', 'mula');
      const r = await s.page.evaluate(() => ({
        mode: document.getElementById('content')!.classList.contains('dossier-content-mode'),
        toc: getComputedStyle(document.getElementById('toc-nav')!).display,
        dossierActive: document.querySelectorAll('.dossier-leaf.leaf-active').length,
        root: document.querySelectorAll('#content .dossier-root').length,
        crumb: document.getElementById('breadcrumb')!.textContent,
      }));
      expect(r).toEqual({ mode: false, toc: 'flex', dossierActive: 0, root: 0, crumb: `${t('groupTitle_abhidhamma', 'en')} › Dhammasaṅgaṇī` });
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

// ---------------------------------------------------------------------------------------------
describe('4. Part tabs (#part-tabs)', () => {
  it('Dhammasaṅgaṇī: 4 tabs (Mūla, Aṭṭhakathā, Ṭīkā, Anuṭīkā); clicking each loads that part, moves .active, the leaf and the hash', async () => {
    const s = await openEn();
    try {
      await openLeaf(s.page, 'dhammasangani', 'mula');
      for (const [i, partKey] of ['attha', 'tika', 'anutika', 'mula'].entries()) {
        const label = t(`part_${partKey}`, 'en');
        const tab = await s.page.evaluateHandle((txt) => [...document.querySelectorAll<HTMLElement>('#part-tabs .part-tab')].find((b) => b.textContent === txt)!, label);
        await (tab.asElement() as import('puppeteer').ElementHandle<HTMLElement>).click();
        await waitFirstSeg(s.page, firstId('dhammasangani', partKey));
        const r = await s.page.evaluate(() => ({
          active: [...document.querySelectorAll('#part-tabs .part-tab.active')].map((b) => b.textContent),
          leaf: [...document.querySelectorAll<HTMLElement>('.leaf-active')].map((n) => n.dataset.partKey),
          hash: location.hash,
          ind: document.getElementById('chunk-indicator')!.textContent,
        }));
        expect(r, `step ${i} (${partKey})`).toEqual({
          active: [label],
          leaf: [partKey],
          hash: `#/tipitaka/dhammasangani/${partKey}/0`,
          ind: `1 / ${work('dhammasangani').parts[partKey]!.files.length}`,
        });
      }
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('switching tabs while on chunk 2 returns to chunk 0 of the new part', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/2' });
    try {
      await waitFirstSeg(s.page, firstId('dhammasangani', 'mula', 2));
      const tab = await s.page.evaluateHandle((txt) => [...document.querySelectorAll<HTMLElement>('#part-tabs .part-tab')].find((b) => b.textContent === txt)!, t('part_attha', 'en'));
      await (tab.asElement() as import('puppeteer').ElementHandle<HTMLElement>).click();
      await waitFirstSeg(s.page, firstId('dhammasangani', 'attha', 0));
      expect(await s.page.$eval('#chunk-indicator', (n) => n.textContent)).toBe('1 / 3');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('a single-part work shows exactly one tab, active', async () => {
    const s = await openEn({ hash: '#/tipitaka/abhidhammatthasangaha/mula/0' });
    try {
      await waitFirstSeg(s.page, firstId('abhidhammatthasangaha', 'mula'));
      expect(await s.page.$$eval('#part-tabs .part-tab', (bs) => bs.map((b) => [b.textContent, b.classList.contains('active')]))).toEqual([[t('part_mula', 'en'), true]]);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('Visuddhimagga has a Nidānakathā tab with its translated label; part tabs are empty on the welcome screen', async () => {
    const s = await openEn();
    try {
      expect(await s.page.$$eval('#part-tabs .part-tab', (b) => b.length)).toBe(0);
      await openLeaf(s.page, 'visuddhimagga', 'nidanakatha');
      expect(await s.page.$$eval('#part-tabs .part-tab', (bs) => bs.map((b) => [b.textContent, b.classList.contains('active')]))).toEqual([
        [t('part_mula', 'en'), false],
        [t('part_tika', 'en'), false],
        [t('part_nidanakatha', 'en'), true],
      ]);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

// ---------------------------------------------------------------------------------------------
describe('5. Chunk navigation, chapter dropdown and commentary version tabs', () => {
  describe('#prev-chunk / #next-chunk / #chunk-indicator', () => {
    it('walks Dhammasaṅgaṇī Mūla (3 chunks): exact "n / 3", disabled state at both ends, correct first segment and hash', async () => {
      const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
      try {
        await waitFirstSeg(s.page, 1);
        const st = () =>
          s.page.evaluate(() => ({
            ind: document.getElementById('chunk-indicator')!.textContent,
            prev: (document.getElementById('prev-chunk') as HTMLButtonElement).disabled,
            next: (document.getElementById('next-chunk') as HTMLButtonElement).disabled,
            hash: location.hash,
          }));
        expect(await st()).toEqual({ ind: '1 / 3', prev: true, next: false, hash: '#/tipitaka/dhammasangani/mula/0' });
        await s.page.click('#next-chunk');
        await waitFirstSeg(s.page, firstId('dhammasangani', 'mula', 1));
        expect(await st()).toEqual({ ind: '2 / 3', prev: false, next: false, hash: '#/tipitaka/dhammasangani/mula/1' });
        await s.page.click('#next-chunk');
        await waitFirstSeg(s.page, firstId('dhammasangani', 'mula', 2));
        expect(await st()).toEqual({ ind: '3 / 3', prev: false, next: true, hash: '#/tipitaka/dhammasangani/mula/2' });
        expect(await s.page.evaluate(() => document.querySelectorAll('#content .seg').length)).toBe(chunkOf('dhammasangani', 'mula', 2).length);
        // clicking the disabled button does nothing
        await s.page.click('#next-chunk');
        expect(await st()).toEqual({ ind: '3 / 3', prev: false, next: true, hash: '#/tipitaka/dhammasangani/mula/2' });
        await s.page.click('#prev-chunk');
        await waitFirstSeg(s.page, firstId('dhammasangani', 'mula', 1));
        await s.page.click('#prev-chunk');
        await waitFirstSeg(s.page, 1);
        expect(await st()).toEqual({ ind: '1 / 3', prev: true, next: false, hash: '#/tipitaka/dhammasangani/mula/0' });
        await s.page.click('#prev-chunk');
        expect(await st()).toEqual({ ind: '1 / 3', prev: true, next: false, hash: '#/tipitaka/dhammasangani/mula/0' });
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });

    it('a single-chunk part (Dhātukathā Mūla) shows "1 / 1" with both buttons disabled', async () => {
      const s = await openEn({ hash: '#/tipitaka/dhatukatha/mula/0' });
      try {
        await waitFirstSeg(s.page, firstId('dhatukatha', 'mula'));
        expect(
          await s.page.evaluate(() => [
            document.getElementById('chunk-indicator')!.textContent,
            (document.getElementById('prev-chunk') as HTMLButtonElement).disabled,
            (document.getElementById('next-chunk') as HTMLButtonElement).disabled,
          ]),
        ).toEqual(['1 / 1', true, true]);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });

    it('the prev/next buttons carry the i18n title and aria-label; the indicator is empty on the welcome screen', async () => {
      const s = await openEn();
      try {
        expect(await s.page.$eval('#chunk-indicator', (n) => n.textContent)).toBe('');
        expect(await s.page.evaluate(() => ['prev-chunk', 'next-chunk'].map((id) => [document.getElementById(id)!.getAttribute('title'), document.getElementById(id)!.getAttribute('aria-label'), document.getElementById(id)!.textContent]))).toEqual([
          [t('prev', 'en'), t('prev', 'en'), '‹'],
          [t('next', 'en'), t('next', 'en'), '›'],
        ]);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });

    const multi = WORKS.flatMap((w) => Object.entries(w.parts).filter(([, p]) => p.files.length > 1).map(([k, p]) => ({ w, k, n: p.files.length })));
    for (const { w, k, n } of multi) {
      it(`${w.id}/${k} (${n} chunks): next → 2 / ${n}, prev → 1 / ${n}; content matches each chunk file`, async () => {
        const s = await openEn({ hash: `#/tipitaka/${w.id}/${k}/0` });
        try {
          await waitFirstSeg(s.page, firstId(w.id, k, 0));
          await s.page.click('#next-chunk');
          await waitFirstSeg(s.page, firstId(w.id, k, 1));
          expect(await s.page.$eval('#chunk-indicator', (x) => x.textContent)).toBe(`2 / ${n}`);
          expect(await s.page.evaluate(() => location.hash)).toBe(`#/tipitaka/${w.id}/${k}/1`);
          const ids = (await readSegs(s.page)).map((d) => d.id);
          expect(ids).toEqual(chunkOf(w.id, k, 1).map((x) => String(x.id)));
          expect(await s.page.$eval('#prev-chunk', (x) => (x as HTMLButtonElement).disabled)).toBe(false);
          await s.page.click('#prev-chunk');
          await waitFirstSeg(s.page, firstId(w.id, k, 0));
          expect(await s.page.$eval('#chunk-indicator', (x) => x.textContent)).toBe(`1 / ${n}`);
          noErrors(s);
        } finally {
          await s.dispose();
        }
      });
    }
  });

  describe('#chapter-nav dropdown', () => {
    it('is hidden on the welcome screen', async () => {
      const s = await openEn();
      try {
        expect(await s.page.$eval('#chapter-nav', (n) => (n as HTMLElement).hidden)).toBe(true);
        expect(await s.page.$$eval('#chapter-nav > *', (n) => n.length)).toBe(0);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });

    it('opens and closes by its button (aria-expanded, .open, list hidden) and closes on an outside click', async () => {
      const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
      try {
        await waitFirstSeg(s.page, 1);
        const st = () =>
          s.page.evaluate(() => {
            const b = document.querySelector('.chapter-nav-btn')!;
            return [b.getAttribute('aria-expanded'), b.classList.contains('open'), (document.querySelector('.chapter-nav-list') as HTMLElement).hidden];
          });
        expect(await st()).toEqual(['false', false, true]);
        await s.page.click('.chapter-nav-btn');
        expect(await st()).toEqual(['true', true, false]);
        expect(await s.page.$$eval('.chapter-nav-list li', (l) => l.length)).toBe(5);
        await s.page.click('.chapter-nav-btn');
        expect(await st()).toEqual(['false', false, true]);
        await s.page.click('.chapter-nav-btn');
        expect(await st()).toEqual(['true', true, false]);
        await s.page.click('#breadcrumb'); // outside click
        expect(await st()).toEqual(['false', false, true]);
        await s.page.click('.chapter-nav-btn');
        await s.page.click('#content .seg'); // click inside the text also closes
        expect(await st()).toEqual(['false', false, true]);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });

    it('lists the 5 chapters of Dhammasaṅgaṇī Mūla; each item loads the chunk that contains its segment, flashes it and closes the list', async () => {
      const part = work('dhammasangani').parts.mula!;
      const chapters = part.toc.filter((e) => e.rend === 'chapter');
      expect(chapters.length).toBe(5);
      for (const [i, ch] of chapters.entries()) {
        const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
        try {
          await waitFirstSeg(s.page, 1);
          await s.page.click('.chapter-nav-btn');
          await s.page.click(`.chapter-nav-list li:nth-child(${i + 1})`);
          const wantChunk = chapterChunk('dhammasangani', 'mula', ch);
          await s.page.waitForSelector(`.seg[data-seg-id="${ch.id}"].seg-flash`);
          expect(await s.page.$eval('#chunk-indicator', (n) => n.textContent)).toBe(`${wantChunk + 1} / ${part.files.length}`);
          expect(await s.page.evaluate(() => location.hash)).toBe(`#/tipitaka/dhammasangani/mula/${wantChunk}`);
          expect(await s.page.$eval('.chapter-nav-list', (n) => (n as HTMLElement).hidden)).toBe(true);
          expect(await s.page.$eval('.chapter-nav-btn', (n) => n.getAttribute('aria-expanded'))).toBe('false');
          const inView = await s.page.evaluate((id) => {
            const r = document.querySelector(`.seg[data-seg-id="${id}"]`)!.getBoundingClientRect();
            return r.top >= 0 && r.bottom <= window.innerHeight;
          }, ch.id);
          expect(inView).toBe(true);
          noErrors(s);
        } finally {
          await s.dispose();
        }
      }
    });

    it('Paṭṭhāna Mūla (76 chapters over 31 chunks): first, a middle and the last chapter land in the chunk that holds them', async () => {
      const part = work('patthana').parts.mula!;
      const chapters = part.toc.filter((e) => e.rend === 'chapter');
      expect(chapters.length).toBe(76);
      for (const i of [0, 37, 75]) {
        const ch = chapters[i]!;
        const s = await openEn({ hash: '#/tipitaka/patthana/mula/0' });
        try {
          await waitFirstSeg(s.page, firstId('patthana', 'mula', 0));
          expect(await s.page.$eval('.chapter-nav-btn', (b) => b.textContent)).toContain('76');
          await s.page.click('.chapter-nav-btn');
          await s.page.click(`.chapter-nav-list li:nth-child(${i + 1})`);
          const wantChunk = chapterChunk('patthana', 'mula', ch);
          await s.page.waitForSelector(`.seg[data-seg-id="${ch.id}"].seg-flash`);
          expect(await s.page.$eval('#chunk-indicator', (n) => n.textContent)).toBe(`${wantChunk + 1} / 31`);
          noErrors(s);
        } finally {
          await s.dispose();
        }
      }
    });

    it('the dropdown stays inside the viewport on a phone', async () => {
      const s = await openEn({ viewport: PHONE, hash: '#/tipitaka/dhammasangani/mula/0' });
      try {
        await waitFirstSeg(s.page, 1);
        await s.page.click('.chapter-nav-btn');
        const r = await s.page.evaluate(() => {
          const b = document.querySelector('.chapter-nav-list')!.getBoundingClientRect();
          return { left: b.left, right: b.right, vw: window.innerWidth, width: b.width };
        });
        expect(r.width).toBeGreaterThan(0);
        expect(r.left).toBeGreaterThanOrEqual(0);
        expect(r.right).toBeLessThanOrEqual(r.vw);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('commentary version tabs (group "comentarios")', () => {
    const lessons = work('lessons-in-abhidhamma');
    const lessonSegs = chunkOf('lessons-in-abhidhamma', 'texto', 0);
    type Mode = 'en' | 'en+pt' | 'en+es' | 'pt' | 'es';
    const MODES: Array<{ mode: Mode; label: string; pali: boolean; transl: boolean; translKey: 'pt' | 'es' | null; labelKey: string }> = [
      { mode: 'en', label: 'verEn', pali: true, transl: false, translKey: null, labelKey: 'settingShowPT' },
      { mode: 'en+pt', label: 'verEnPt', pali: true, transl: true, translKey: 'pt', labelKey: 'settingShowPT' },
      { mode: 'en+es', label: 'verEnEs', pali: true, transl: true, translKey: 'es', labelKey: 'settingShowES' },
      { mode: 'pt', label: 'verPt', pali: false, transl: true, translKey: 'pt', labelKey: 'settingShowPT' },
      { mode: 'es', label: 'verEs', pali: false, transl: true, translKey: 'es', labelKey: 'settingShowES' },
    ];

    it('Lessons in Abhidhamma (ES supported) has 5 tabs; default is "English · Portuguese"; every tab changes visible content exactly as the corpus dictates', async () => {
      const s = await openEn({ hash: '#/tipitaka/lessons-in-abhidhamma/texto/0' });
      try {
        await waitFirstSeg(s.page, lessonSegs[0]!.id);
        expect(await s.page.$$eval('#part-tabs .part-tab', (bs) => bs.map((b) => [(b as HTMLElement).dataset.versionMode, b.classList.contains('version-tab'), b.classList.contains('active')]))).toEqual([
          ['en', true, false],
          ['en+pt', true, true],
          ['en+es', true, false],
          ['pt', true, false],
          ['es', true, false],
        ]);
        for (const m of MODES) {
          await s.page.click(`#part-tabs .part-tab[data-version-mode="${m.mode}"]`);
          await s.page.waitForFunction((mode) => document.querySelector('#part-tabs .part-tab.active')?.getAttribute('data-version-mode') === mode, {}, m.mode);
          const dom = await readSegs(s.page);
          expect(dom.length, m.mode).toBe(lessonSegs.length);
          const exp = lessonSegs.map((x) => {
            const tr = m.translKey === null ? '' : strip(m.translKey === 'es' ? x.es || x.pt : x.pt);
            return { id: x.id, pali: m.pali ? strip(x.pali) : null, tr, noPali: !m.pali, noTransl: !m.transl || m.mode === 'en' };
          });
          expect(dom.map((d) => ({ id: d.id, noPali: d.cls.includes('no-pali'), noTransl: d.cls.includes('no-translation') })), m.mode).toEqual(exp.map((e) => ({ id: String(e.id), noPali: e.noPali, noTransl: e.noTransl })));
          expect(dom.every((d) => d.commentary === 'true'), m.mode).toBe(true);
          // visible text
          expect(dom.map((d) => (d.paliShown ? norm(d.pali) : null)), m.mode).toEqual(exp.map((e) => e.pali));
          expect(dom.map((d) => (d.translShown ? norm(d.transl) : '')), m.mode).toEqual(exp.map((e) => (m.mode === 'en' ? '' : e.tr)));
          // title of the tab = i18n
          expect(await s.page.$eval('#part-tabs .part-tab.active', (b) => b.textContent)).toBe(t(m.label, 'en'));
          // checkboxes + labels reflect the mode
          const cb = await s.page.evaluate(() => ({
            pali: (document.getElementById('setting-show-pali') as HTMLInputElement).checked,
            tr: (document.getElementById('setting-show-translation') as HTMLInputElement).checked,
            paliLbl: document.getElementById('label-show-pali')!.textContent,
            trLbl: document.getElementById('label-show-translation')!.textContent,
          }));
          expect(cb, m.mode).toEqual({ pali: m.pali, tr: m.transl, paliLbl: t('settingShowOriginal', 'en'), trLbl: t(m.labelKey, 'en') });
          expect((await stored(s.page, SETTINGS_KEY)).commentaryMode).toBe(m.mode);
        }
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });

    it('chapter dropdown labels follow the version mode (en: original; en+pt: "orig · pt"; pt: translation only)', async () => {
      const chapters = lessons.parts.texto!.toc.filter((e) => e.rend === 'chapter');
      const segById = new Map(lessonSegs.map((x) => [String(x.id), x]));
      const s = await openEn({ hash: '#/tipitaka/lessons-in-abhidhamma/texto/0' });
      try {
        await waitFirstSeg(s.page, lessonSegs[0]!.id);
        const labels = () => s.page.$$eval('.chapter-nav-list li .chap-text', (ns) => ns.map((n) => n.textContent));
        const orig = (c: TocEntry) => c.text.replace(/^\d+\.\s*/, '');
        const ptOf = (c: TocEntry) => strip(segById.get(String(c.id))!.pt).replace(/^\d+\.\s*/, '');
        expect(await labels()).toEqual(chapters.map((c) => (ptOf(c) && ptOf(c).toLowerCase() !== orig(c).toLowerCase() ? `${orig(c)} · ${ptOf(c)}` : orig(c))));
        await s.page.click('#part-tabs .part-tab[data-version-mode="en"]');
        await s.page.waitForFunction(() => document.querySelector('#part-tabs .part-tab.active')?.getAttribute('data-version-mode') === 'en');
        expect(await labels()).toEqual(chapters.map(orig));
        await s.page.click('#part-tabs .part-tab[data-version-mode="pt"]');
        await s.page.waitForFunction(() => document.querySelector('#part-tabs .part-tab.active')?.getAttribute('data-version-mode') === 'pt');
        expect(await labels()).toEqual(chapters.map((c) => ptOf(c) || orig(c)));
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });

    it('Buddhism in Daily Life, once announced as bilingual, offers all five versions', async () => {
      const s = await openEn({ hash: '#/tipitaka/buddhism-in-daily-life/texto/0' });
      try {
        await waitFirstSeg(s.page, firstId('buddhism-in-daily-life', 'texto'));
        expect(await s.page.$$eval('#part-tabs .part-tab', (bs) => bs.map((b) => [(b as HTMLElement).dataset.versionMode, b.textContent, b.classList.contains('active')]))).toEqual([
          ['en', t('verEn', 'en'), false],
          ['en+pt', t('verEnPt', 'en'), true],
          ['en+es', t('verEnEs', 'en'), false],
          ['pt', t('verPt', 'en'), false],
          ['es', t('verEs', 'en'), false],
        ]);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });

    it('the chosen version persists across reload and across commentary works', async () => {
      const s = await openEn({ hash: '#/tipitaka/lessons-in-abhidhamma/texto/0' });
      try {
        await waitFirstSeg(s.page, lessonSegs[0]!.id);
        await s.page.click('#part-tabs .part-tab[data-version-mode="pt"]');
        await s.page.waitForFunction(() => document.querySelector('#part-tabs .part-tab.active')?.getAttribute('data-version-mode') === 'pt');
        await s.page.reload();
        await s.page.waitForSelector('#part-tabs .part-tab.active');
        expect(await s.page.$eval('#part-tabs .part-tab.active', (b) => (b as HTMLElement).dataset.versionMode)).toBe('pt');
        await openLeaf(s.page, 'buddhism-in-daily-life', 'texto');
        expect(await s.page.$eval('#part-tabs .part-tab.active', (b) => (b as HTMLElement).dataset.versionMode)).toBe('pt');
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });

    it('commentary checkboxes drive the mode: untick Original → pt, untick translation → en, re-tick → en+pt; the last one cannot be removed', async () => {
      const s = await openEn({ hash: '#/tipitaka/lessons-in-abhidhamma/texto/0' });
      try {
        await waitFirstSeg(s.page, lessonSegs[0]!.id);
        await openPanel(s.page, 'settings');
        const mode = () => s.page.$eval('#part-tabs .part-tab.active', (b) => (b as HTMLElement).dataset.versionMode);
        await s.page.click('#setting-show-pali');
        expect(await mode()).toBe('pt');
        await s.page.click('#setting-show-pali');
        expect(await mode()).toBe('en+pt');
        await s.page.click('#setting-show-translation');
        expect(await mode()).toBe('en');
        // en only: unticking the original would leave nothing, so translation is switched on instead
        await s.page.click('#setting-show-pali');
        expect(await mode()).toBe('pt');
        expect(await s.page.evaluate(() => [(document.getElementById('setting-show-pali') as HTMLInputElement).checked, (document.getElementById('setting-show-translation') as HTMLInputElement).checked])).toEqual([false, true]);
        await s.page.click('#setting-show-translation'); // would leave nothing → original switched on
        expect(await mode()).toBe('en');
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });
  });
});

// ---------------------------------------------------------------------------------------------
describe('6. Reading: Pāli / translation toggles, font size, language', () => {
  const dhs = chunkOf('dhammasangani', 'mula', 0);

  it('settings panel defaults: both checkboxes ticked, language select = en, three languages offered, labels from i18n', async () => {
    const s = await openEn();
    try {
      await openPanel(s.page, 'settings');
      const r = await s.page.evaluate(() => ({
        pali: (document.getElementById('setting-show-pali') as HTMLInputElement).checked,
        tr: (document.getElementById('setting-show-translation') as HTMLInputElement).checked,
        lang: (document.getElementById('setting-lang') as HTMLSelectElement).value,
        opts: [...document.querySelectorAll<HTMLOptionElement>('#setting-lang option')].map((o) => [o.value, o.textContent]),
        labels: [document.getElementById('label-show-pali')!.textContent, document.getElementById('label-show-translation')!.textContent],
        font: [document.getElementById('font-dec')!.getAttribute('aria-label'), document.getElementById('font-inc')!.getAttribute('aria-label'), document.getElementById('font-dec')!.textContent, document.getElementById('font-inc')!.textContent],
        scale: document.documentElement.style.getPropertyValue('--font-scale'),
      }));
      expect(r).toEqual({
        pali: true,
        tr: true,
        lang: 'en',
        opts: [['pt', 'Português'], ['en', 'English'], ['es', 'Español']],
        labels: [t('settingShowPali', 'en'), t('settingShowTranslation', 'en')],
        font: [t('fontDecrease', 'en'), t('fontIncrease', 'en'), 'A−', 'A+'],
        scale: '1',
      });
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('renders every segment with the English translation and Pāli by default (non-commentary)', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      const dom = await readSegs(s.page);
      expect(dom.length).toBe(dhs.length);
      expect(dom.map((d) => d.cls)).toEqual(dhs.map(() => 'seg'));
      expect(dom.map((d) => norm(d.transl))).toEqual(dhs.map((x) => strip(x.en)));
      expect(dom.every((d) => d.paliShown)).toBe(true);
      expect(dom.map((d) => d.translShown)).toEqual(dhs.map((x) => !!x.en));
      expect(dom.every((d) => d.bookmarkIn === 'pali')).toBe(true);
      expect(dom.find((d) => d.id === '6')!.badge).toBe('1');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('unticking "Show Pāli" hides every Pāli line (.no-pali), keeps translations, moves bookmark buttons to the translation line; ticking restores', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await openPanel(s.page, 'settings');
      await s.page.click('#setting-show-pali');
      let dom = await readSegs(s.page);
      expect(dom.every((d) => d.cls === 'seg no-pali' && !d.paliShown)).toBe(true);
      expect(dom.every((d) => d.translShown)).toBe(true);
      expect(dom.every((d) => d.bookmarkIn === 'translation')).toBe(true);
      expect(dom.map((d) => norm(d.transl))).toEqual(dhs.map((x) => strip(x.en)));
      expect((await stored(s.page, SETTINGS_KEY)).showPali).toBe(false);
      expect(await s.page.$eval('#setting-show-pali', (c) => (c as HTMLInputElement).checked)).toBe(false);
      await s.page.click('#setting-show-pali');
      dom = await readSegs(s.page);
      expect(dom.every((d) => d.cls === 'seg' && d.paliShown)).toBe(true);
      expect((await stored(s.page, SETTINGS_KEY)).showPali).toBe(true);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('unticking "Show translation" hides every translation line (.no-translation) and keeps Pāli; ticking restores', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await openPanel(s.page, 'settings');
      await s.page.click('#setting-show-translation');
      let dom = await readSegs(s.page);
      expect(dom.every((d) => d.cls === 'seg no-translation' && !d.translShown && d.paliShown)).toBe(true);
      expect((await stored(s.page, SETTINGS_KEY)).showTranslation).toBe(false);
      await s.page.click('#setting-show-translation');
      dom = await readSegs(s.page);
      expect(dom.every((d) => d.cls === 'seg')).toBe(true);
      expect((await stored(s.page, SETTINGS_KEY)).showTranslation).toBe(true);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('hiding the second line brings the first one back; the choice applies to the next chunk too', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await openPanel(s.page, 'settings');
      await s.page.click('#setting-show-pali');
      expect((await readSegs(s.page)).some((d) => d.paliShown)).toBe(false);
      await s.page.click('#setting-show-translation');
      const onlyPali = async () => (await readSegs(s.page)).every((d) => d.cls === 'seg no-translation' && d.paliShown && !d.translShown);
      expect(await onlyPali()).toBe(true);
      expect(await s.page.$eval('#setting-show-pali', (e) => (e as HTMLInputElement).checked)).toBe(true);
      await s.page.click('#next-chunk');
      await waitFirstSeg(s.page, firstId('dhammasangani', 'mula', 1));
      expect(await onlyPali()).toBe(true);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  describe('font size (#font-inc / #font-dec)', () => {
    const scale = (page: Page) => page.evaluate(() => document.documentElement.style.getPropertyValue('--font-scale'));
    const size = (page: Page) => stored(page, SETTINGS_KEY).then((x) => x.fontSize);

    it('A+ raises the size one point at a time up to the limit 28 and stops there; --font-scale = size/17 and the real font-size grows', async () => {
      const s = await openEn();
      try {
        await openPanel(s.page, 'settings');
        const base = await s.page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
        await s.page.click('#font-inc');
        expect(await size(s.page)).toBe(18);
        expect(parseFloat(await scale(s.page))).toBeCloseTo(18 / 17, 10);
        for (let i = 0; i < 10; i++) await s.page.click('#font-inc');
        expect(await size(s.page)).toBe(28);
        expect(parseFloat(await scale(s.page))).toBeCloseTo(28 / 17, 10);
        await s.page.click('#font-inc');
        await s.page.click('#font-inc');
        expect(await size(s.page)).toBe(28);
        expect(parseFloat(await scale(s.page))).toBeCloseTo(28 / 17, 10);
        const big = await s.page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
        expect(big / base).toBeCloseTo(28 / 17, 3);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });

    it('A− lowers the size one point at a time down to the limit 12 and stops there', async () => {
      const s = await openEn();
      try {
        await openPanel(s.page, 'settings');
        await s.page.click('#font-dec');
        expect(await size(s.page)).toBe(16);
        for (let i = 0; i < 4; i++) await s.page.click('#font-dec');
        expect(await size(s.page)).toBe(12);
        expect(parseFloat(await scale(s.page))).toBeCloseTo(12 / 17, 10);
        await s.page.click('#font-dec');
        await s.page.click('#font-dec');
        expect(await size(s.page)).toBe(12);
        expect(parseFloat(await scale(s.page))).toBeCloseTo(12 / 17, 10);
        // and it can go back up from the floor
        await s.page.click('#font-inc');
        expect(await size(s.page)).toBe(13);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });

    it('the font size actually changes the rendered text size of a segment', async () => {
      const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
      try {
        await waitFirstSeg(s.page, 1);
        const fs0 = await s.page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.seg[data-seg-id="6"] .translation-line')!).fontSize));
        await openPanel(s.page, 'settings');
        for (let i = 0; i < 5; i++) await s.page.click('#font-inc');
        const fs1 = await s.page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.seg[data-seg-id="6"] .translation-line')!).fontSize));
        expect(fs1).toBeGreaterThan(fs0);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('language (#setting-lang)', () => {
    for (const lang of ['pt', 'es'] as const) {
      it(`switching to ${lang}: html lang, select value, UI strings, tree, breadcrumb and the text translation all change`, async () => {
        const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
        try {
          await waitFirstSeg(s.page, 1);
          await openPanel(s.page, 'settings');
          await s.page.select('#setting-lang', lang);
          await s.page.waitForFunction((l) => document.documentElement.lang === l, {}, lang);
          const r = await s.page.evaluate(() => ({
            select: (document.getElementById('setting-lang') as HTMLSelectElement).value,
            rail: [...document.querySelectorAll('.rail-btn')].map((b) => b.getAttribute('aria-label') ?? b.getAttribute('title')),
            lbl: [...document.querySelectorAll('.rail-btn .lbl')].map((b) => b.textContent),
            groups: [...document.querySelectorAll('#tree .group-title')].map((g) => g.textContent),
            crumb: document.getElementById('breadcrumb')!.textContent,
            active: [...document.querySelectorAll<HTMLElement>('.leaf-active')].map((n) => `${n.dataset.workId}/${n.dataset.partKey}`),
            labels: [document.getElementById('label-show-pali')!.textContent, document.getElementById('label-show-translation')!.textContent],
            h2: document.querySelector('#panel-settings h2')!.textContent,
            collapse: document.getElementById('panel-collapse')!.getAttribute('aria-label'),
            prev: document.getElementById('prev-chunk')!.getAttribute('title'),
            stored: JSON.parse(localStorage.getItem('atp.settings.v1')!),
          }));
          expect(r.select).toBe(lang);
          // The rail ends with the Abhi-Avatāra entry (its aria-label is the long title, its visible label the short one).
          expect(r.rail).toEqual(['navTipitaka', 'navDictionary', 'navHistory', 'navSearch', 'navSettingsTitle', 'navExport', 'navSrs', 'navAvataraTitle'].map((k) => t(k, lang)));
          expect(r.lbl).toEqual(['navTipitaka', 'navDictionary', 'navHistory', 'navSearch', 'navSettings', 'navExport', 'navSrs', 'navAvatara'].map((k) => t(k, lang)));
          expect(r.groups).toEqual([...GROUP_ORDER, 'dossiers'].map((g) => t(`groupTitle_${g}`, lang)));
          expect(r.crumb).toBe(`${t('groupTitle_abhidhamma', lang)} › Dhammasaṅgaṇī`);
          expect(r.active).toEqual(['dhammasangani/mula']);
          expect(r.labels).toEqual([t('settingShowPali', lang), t('settingShowTranslation', lang)]);
          expect(r.h2).toBe(t('navSettingsTitle', lang));
          expect(r.collapse).toBe(t('collapsePanel', lang));
          expect(r.prev).toBe(t('prev', lang));
          expect(r.stored).toMatchObject({ translationLang: lang, uiLang: lang });
          expect(r.groups[0]).not.toBe(t('groupTitle_outros', 'en'));
          // the content is re-rendered in the new language
          const dom = await readSegs(s.page);
          expect(dom.map((d) => norm(d.transl))).toEqual(dhs.map((x) => strip(lang === 'pt' ? x.pt : x.es)));
          expect(await s.page.evaluate(() => document.querySelector('.seg[data-seg-id="6"] .bookmark-toggle')!.getAttribute('title'))).toBe(t('bookmarkParagraph', lang));
          noErrors(s);
        } finally {
          await s.dispose();
        }
      });
    }

    it('switching back to English restores English UI and translations; welcome text is localised too', async () => {
      const s = await openEn();
      try {
        await openPanel(s.page, 'settings');
        await s.page.select('#setting-lang', 'pt');
        await s.page.waitForFunction((txt) => document.querySelector('#content .welcome-text')!.textContent === txt, {}, t('welcomeBody', 'pt'));
        expect(await s.page.evaluate(() => document.documentElement.lang)).toBe('pt');
        await s.page.select('#setting-lang', 'en');
        await s.page.waitForFunction((txt) => document.querySelector('#content .welcome-text')!.textContent === txt, {}, t('welcomeBody', 'en'));
        expect(await s.page.evaluate(() => document.documentElement.lang)).toBe('en');
        expect(await s.page.$$eval('#tree .group-title', (g) => g.map((x) => x.textContent))).toEqual([...GROUP_ORDER, 'dossiers'].map((g) => t(`groupTitle_${g}`, 'en')));
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });

    it('commentary content follows the language: Spanish selects the Spanish version tab and es text', async () => {
      const lessonSegs = chunkOf('lessons-in-abhidhamma', 'texto', 0);
      const s = await openEn({ hash: '#/tipitaka/lessons-in-abhidhamma/texto/0' });
      try {
        await waitFirstSeg(s.page, lessonSegs[0]!.id);
        await openPanel(s.page, 'settings');
        await s.page.select('#setting-lang', 'es');
        await s.page.waitForFunction(() => document.querySelector('#part-tabs .part-tab.active')?.getAttribute('data-version-mode') === 'en+es');
        expect(await s.page.$eval('#part-tabs .part-tab.active', (b) => b.textContent)).toBe(t('verEnEs', 'es'));
        expect((await readSegs(s.page)).map((d) => norm(d.transl))).toEqual(lessonSegs.map((x) => strip(x.es || x.pt)));
        await s.page.select('#setting-lang', 'pt');
        await s.page.waitForFunction(() => document.querySelector('#part-tabs .part-tab.active')?.getAttribute('data-version-mode') === 'en+pt');
        expect((await readSegs(s.page)).map((d) => norm(d.transl))).toEqual(lessonSegs.map((x) => strip(x.pt)));
        expect(await s.page.$eval('#label-show-translation', (n) => n.textContent)).toBe(t('settingShowPT', 'pt'));
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });

    it('Buddhism in Daily Life is read in Spanish when the language is Spanish', async () => {
      const segs = chunkOf('buddhism-in-daily-life', 'texto', 0);
      const s = await openEn({ hash: '#/tipitaka/buddhism-in-daily-life/texto/0' });
      try {
        await waitFirstSeg(s.page, segs[0]!.id);
        await openPanel(s.page, 'settings');
        await s.page.select('#setting-lang', 'es');
        await s.page.waitForFunction((txt) => document.querySelector('#part-tabs .part-tab')?.textContent === txt, {}, t('verEn', 'es'));
        expect(await s.page.$$eval('#part-tabs .part-tab', (bs) => bs.map((b) => [(b as HTMLElement).dataset.versionMode, b.classList.contains('active')]))).toEqual([['en', false], ['en+pt', false], ['en+es', true], ['pt', false], ['es', false]]);
        expect((await readSegs(s.page)).map((d) => norm(d.transl))).toEqual(segs.map((x) => strip(x.es)));
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });

    it('tree leaf for single-part commentaries is translated ("Text" → "Texto") when the language changes', async () => {
      const s = await openEn();
      try {
        const leaf = () => s.page.$eval('.node-label.leaf[data-work-id="dhamma-now"][data-part-key="texto"]', (n) => n.textContent);
        expect(await leaf()).toBe('Text');
        await openPanel(s.page, 'settings');
        await s.page.select('#setting-lang', 'pt');
        await s.page.waitForFunction(() => document.querySelector('.node-label.leaf[data-work-id="dhamma-now"][data-part-key="texto"]')!.textContent === 'Texto');
        expect(await leaf()).toBe(t('part_texto', 'pt'));
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });
  });
});

// ---------------------------------------------------------------------------------------------
describe('7. Persisted settings survive a reload', () => {
  it('language, font size and both checkboxes are restored after reload (and stored in localStorage)', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await openPanel(s.page, 'settings');
      await s.page.select('#setting-lang', 'es');
      for (let i = 0; i < 3; i++) await s.page.click('#font-inc');
      await s.page.click('#setting-show-translation');
      expect(await stored(s.page, SETTINGS_KEY)).toMatchObject({ translationLang: 'es', uiLang: 'es', fontSize: 20, showPali: true, showTranslation: false });

      await s.page.reload();
      await waitFirstSeg(s.page, 1);
      await openPanel(s.page, 'settings');
      const r = await s.page.evaluate(() => ({
        lang: (document.getElementById('setting-lang') as HTMLSelectElement).value,
        html: document.documentElement.lang,
        scale: document.documentElement.style.getPropertyValue('--font-scale'),
        pali: (document.getElementById('setting-show-pali') as HTMLInputElement).checked,
        tr: (document.getElementById('setting-show-translation') as HTMLInputElement).checked,
        labels: [document.getElementById('label-show-pali')!.textContent, document.getElementById('label-show-translation')!.textContent],
        group: document.querySelector('#tree .group-title')!.textContent,
      }));
      expect(r.lang).toBe('es');
      expect(r.html).toBe('es');
      expect(parseFloat(r.scale)).toBeCloseTo(20 / 17, 10);
      expect(r.pali).toBe(true);
      expect(r.tr).toBe(false);
      expect(r.labels).toEqual([t('settingShowPali', 'es'), t('settingShowTranslation', 'es')]);
      expect(r.group).toBe(t('groupTitle_abhidhamma', 'es'));
      const dom = await readSegs(s.page);
      expect(dom.every((d) => d.paliShown && !d.translShown)).toBe(true);
      expect(await stored(s.page, SETTINGS_KEY)).toMatchObject({ translationLang: 'es', fontSize: 20, showPali: true, showTranslation: false });
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('corrupt settings JSON in localStorage does not break the app (defaults are used)', async () => {
    const s = await openEn();
    try {
      await s.page.evaluate((k) => localStorage.setItem(k, '{not json'), SETTINGS_KEY);
      await s.page.reload();
      await s.page.waitForSelector('.node-label.leaf');
      expect(await s.page.$eval('#setting-lang', (n) => ['pt', 'en', 'es'].includes((n as HTMLSelectElement).value))).toBe(true);
      expect(await s.page.evaluate(() => document.documentElement.style.getPropertyValue('--font-scale'))).toBe('1');
      expect(s.pageErrors).toEqual([]);
    } finally {
      await s.dispose();
    }
  });
});

// ---------------------------------------------------------------------------------------------
describe('8. History (#history-list) and bookmarks (#bookmark-list)', () => {
  const dhs = chunkOf('dhammasangani', 'mula', 0);
  const seg6 = dhs.find((x) => x.id === 6)!;
  const seg7 = dhs.find((x) => x.id === 7)!;
  const seg15 = dhs.find((x) => x.id === 15)!;

  it('shows translated empty states (en/pt/es) when there is no history and no bookmarks', async () => {
    const s = await openEn();
    try {
      await openPanel(s.page, 'history');
      expect(await s.page.$$eval('#history-list .side-empty', (n) => n.map((x) => x.textContent))).toEqual([t('emptyHistory', 'en')]);
      expect(await s.page.$$eval('#bookmark-list .side-empty', (n) => n.map((x) => x.textContent))).toEqual([t('emptyBookmarks', 'en')]);
      expect(await s.page.$eval('#panel-history h3', (n) => n.textContent)).toBe(t('bookmarksTitle', 'en'));
      for (const lang of ['pt', 'es'] as const) {
        await openPanel(s.page, 'settings');
        await s.page.select('#setting-lang', lang);
        await s.page.waitForFunction((l) => document.documentElement.lang === l, {}, lang);
        await openPanel(s.page, 'history');
        expect(await s.page.$$eval('#history-list .side-empty', (n) => n.map((x) => x.textContent))).toEqual([t('emptyHistory', lang)]);
        expect(await s.page.$$eval('#bookmark-list .side-empty', (n) => n.map((x) => x.textContent))).toEqual([t('emptyBookmarks', lang)]);
        expect(await s.page.$eval('#panel-history h3', (n) => n.textContent)).toBe(t('bookmarksTitle', lang));
      }
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('opening texts adds entries (most recent first, "Work — Part"); same work/part/chunk is not duplicated; different chunk is a new entry', async () => {
    const s = await openEn();
    try {
      await openLeaf(s.page, 'dhammasangani', 'mula');
      await openLeaf(s.page, 'vibhanga', 'attha');
      await s.page.click('#next-chunk');
      await waitFirstSeg(s.page, firstId('vibhanga', 'attha', 1));
      await openLeaf(s.page, 'dhammasangani', 'mula'); // re-open first one → moves to top, no duplicate
      await openPanel(s.page, 'history');
      expect(await s.page.$$eval('#history-list .side-item', (n) => n.map((x) => x.textContent))).toEqual([
        'Dhammasaṅgaṇī — Mūla',
        'Vibhaṅga — Aṭṭhakathā',
        'Vibhaṅga — Aṭṭhakathā',
      ]);
      expect((await stored(s.page, 'atp.history.v1')) as unknown as Array<{ workId: string; chunk: number }>).toMatchObject([
        { workId: 'dhammasangani', partKey: 'mula', chunk: 0 },
        { workId: 'vibhanga', partKey: 'attha', chunk: 1 },
        { workId: 'vibhanga', partKey: 'attha', chunk: 0 },
      ]);
      expect(await s.page.$$eval('#history-list .side-empty', (n) => n.length)).toBe(0);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('clicking a history entry reopens exactly that work/part/chunk', async () => {
    const s = await openEn();
    try {
      await openLeaf(s.page, 'vibhanga', 'mula');
      await s.page.click('#next-chunk');
      await waitFirstSeg(s.page, firstId('vibhanga', 'mula', 1));
      await openLeaf(s.page, 'dhammasangani', 'tika');
      await openPanel(s.page, 'history');
      const items = await s.page.$$('#history-list .side-item');
      expect(items.length).toBe(3);
      await items[1]!.click(); // the Vibhaṅga Mūla chunk 2 entry
      await waitFirstSeg(s.page, firstId('vibhanga', 'mula', 1));
      expect(await s.page.$eval('#chunk-indicator', (n) => n.textContent)).toBe(`2 / ${work('vibhanga').parts.mula!.files.length}`);
      expect(await s.page.evaluate(() => location.hash)).toMatch(/\/vibhanga\/mula\/1$/);
      expect(await s.page.$$eval('.leaf-active', (n) => n.map((x) => (x as HTMLElement).dataset.workId))).toEqual(['vibhanga']);
      expect(await s.page.$eval('#breadcrumb', (n) => n.textContent)).toBe(`${t('groupTitle_abhidhamma', 'en')} › Vibhaṅga`);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('a history entry is operable from the keyboard (role=button, Enter)', async () => {
    const s = await openEn();
    try {
      await openLeaf(s.page, 'dhammasangani', 'mula');
      await openLeaf(s.page, 'dhammasangani', 'attha');
      await openPanel(s.page, 'history');
      expect(await s.page.$eval('#history-list .side-item', (n) => [n.getAttribute('role'), n.getAttribute('tabindex')])).toEqual(['button', '0']);
      await s.page.focus('#history-list .side-item:nth-child(2)');
      await s.page.keyboard.press('Enter');
      await waitFirstSeg(s.page, firstId('dhammasangani', 'mula'));
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('history survives a reload and is capped at 50 entries (newest first)', async () => {
    const s = await openEn();
    try {
      await s.page.evaluate(() =>
        localStorage.setItem(
          'atp.history.v1',
          JSON.stringify(Array.from({ length: 60 }, (_, i) => ({ workId: `seed${i}`, partKey: 'mula', chunk: 0, title: `Seed ${i}`, ts: i }))),
        ),
      );
      await s.page.reload();
      await s.page.waitForSelector('.node-label.leaf');
      await openLeaf(s.page, 'dhammasangani', 'mula');
      const hist = (await stored(s.page, 'atp.history.v1')) as unknown as Array<{ title: string }>;
      expect(hist.length).toBe(50);
      expect(hist[0]!.title).toBe('Dhammasaṅgaṇī — Mūla');
      expect(hist[49]!.title).toBe('Seed 48');
      await s.page.reload();
      await s.page.waitForSelector('.node-label.leaf');
      await openPanel(s.page, 'history');
      const items = await s.page.$$eval('#history-list .side-item', (n) => n.map((x) => x.textContent));
      expect(items.length).toBe(50);
      expect(items[0]).toBe('Dhammasaṅgaṇī — Mūla');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('every segment has a bookmark toggle (☆); clicking it stars it (★), lists the snippet, and clicking again removes it (empty state returns)', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      expect(await s.page.$$eval('#content .seg .bookmark-toggle', (b) => b.length)).toBe(dhs.length);
      expect(await s.page.$eval('.seg[data-seg-id="6"] .bookmark-toggle', (b) => [b.textContent, b.getAttribute('title')])).toEqual(['☆', t('bookmarkParagraph', 'en')]);
      await s.page.click('.seg[data-seg-id="6"] .bookmark-toggle');
      expect(await s.page.$eval('.seg[data-seg-id="6"] .bookmark-toggle', (b) => b.textContent)).toBe('★');
      expect(await stored(s.page, 'atp.bookmarks.v1')).toMatchObject([{ workId: 'dhammasangani', partKey: 'mula', segId: 6, chunk: 0, snippet: seg6.pali.slice(0, 80) }]);
      await openPanel(s.page, 'history');
      expect(await s.page.$$eval('#bookmark-list .side-item', (n) => n.map((x) => x.textContent))).toEqual([seg6.pali.slice(0, 80)]);
      expect(await s.page.$$eval('#bookmark-list .side-empty', (n) => n.length)).toBe(0);
      await openPanel(s.page, 'tipitaka');
      await s.page.click('.seg[data-seg-id="6"] .bookmark-toggle');
      expect(await s.page.$eval('.seg[data-seg-id="6"] .bookmark-toggle', (b) => b.textContent)).toBe('☆');
      expect(await s.page.evaluate(() => JSON.parse(localStorage.getItem('atp.bookmarks.v1')!))).toEqual([]);
      await openPanel(s.page, 'history');
      expect(await s.page.$$eval('#bookmark-list .side-empty', (n) => n.map((x) => x.textContent))).toEqual([t('emptyBookmarks', 'en')]);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('bookmarks are listed newest first, survive reload (★ restored) and clicking one opens the text and flashes the segment', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await s.page.click('.seg[data-seg-id="6"] .bookmark-toggle');
      await s.page.click('.seg[data-seg-id="7"] .bookmark-toggle');
      await s.page.reload();
      await waitFirstSeg(s.page, 1);
      expect(await s.page.$$eval('.seg .bookmark-toggle', (bs) => bs.filter((b) => b.textContent === '★').length)).toBe(2);
      expect(await s.page.$eval('.seg[data-seg-id="6"] .bookmark-toggle', (b) => b.textContent)).toBe('★');
      expect(await s.page.$eval('.seg[data-seg-id="8"] .bookmark-toggle', (b) => b.textContent)).toBe('☆');
      await openPanel(s.page, 'history');
      expect(await s.page.$$eval('#bookmark-list .side-item', (n) => n.map((x) => x.textContent))).toEqual([seg7.pali.slice(0, 80), seg6.pali.slice(0, 80)]);
      // open a different chunk, then jump back through the bookmark
      await s.page.click('#next-chunk');
      await waitFirstSeg(s.page, firstId('dhammasangani', 'mula', 1));
      await s.page.click('#bookmark-list .side-item:nth-child(2)'); // seg 6
      await waitFirstSeg(s.page, 1);
      await s.page.waitForSelector('.seg[data-seg-id="6"].seg-flash');
      expect(await s.page.$eval('#chunk-indicator', (n) => n.textContent)).toBe('1 / 3');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('the bookmark toggle also works when Pāli is hidden (button lives in the translation line)', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await openPanel(s.page, 'settings');
      await s.page.click('#setting-show-pali');
      await s.page.click('.seg[data-seg-id="6"] .translation-line .bookmark-toggle');
      expect(await s.page.$eval('.seg[data-seg-id="6"] .translation-line .bookmark-toggle', (b) => b.textContent)).toBe('★');
      expect((await stored(s.page, 'atp.bookmarks.v1')) as unknown as unknown[]).toHaveLength(1);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('bookmarking a segment does not open the selection popover nor switch to the dictionary', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await s.page.click('.seg[data-seg-id="6"] .bookmark-toggle');
      expect(await s.page.$eval('#selection-popover', (p) => p.classList.contains('hidden'))).toBe(true);
      expect(await s.page.$eval('.rail-btn.active', (b) => (b as HTMLElement).dataset.panel)).toBe('tipitaka');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  // Segment ids repeat across chunks of the same part: Paṭṭhāna mula/0 and mula/4 both contain ids 1..219.
  it('bookmarking segment 1 of Paṭṭhāna chunk 1 does not star the unrelated segment 1 of chunk 5', async () => {
    const dup = chunkOf('patthana', 'mula', 4).filter((x, i) => i > 600 && String(x.id) === '1');
    expect(dup.length).toBe(1);
    const s = await openEn({ hash: '#/tipitaka/patthana/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await s.page.click('.seg[data-seg-id="1"] .bookmark-toggle');
      await s.page.goto(BASE_URL + '#/tipitaka/patthana/mula/4');
      await s.page.waitForFunction(() => document.getElementById('chunk-indicator')!.textContent === '5 / 31');
      await s.page.waitForSelector('.seg[data-seg-id="1"] .bookmark-toggle'); // the indicator changes before the text is drawn
      const stars = await s.page.$$eval('.seg[data-seg-id="1"] .bookmark-toggle', (b) => b.map((x) => x.textContent));
      expect(stars).toEqual(['☆']);
    } finally {
      await s.dispose();
    }
  });

  it('bookmark snippet of a segment with a footnote marker shows plain text, not raw HTML', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await s.page.click('.seg[data-seg-id="15"] .bookmark-toggle');
      await openPanel(s.page, 'history');
      const text = await s.page.$eval('#bookmark-list .side-item', (n) => n.textContent);
      expect(text).toBe(strip(seg15.pali).slice(0, 80));
    } finally {
      await s.dispose();
    }
  });
});

// ---------------------------------------------------------------------------------------------
describe('9. Text selection (selection.ts)', () => {
  const dhs = chunkOf('dhammasangani', 'mula', 0);
  const seg6 = dhs.find((x) => x.id === 6)!;
  const lessonSegs = chunkOf('lessons-in-abhidhamma', 'texto', 0);
  // a plain-text commentary paragraph with distinct English / Portuguese text
  const commSeg = lessonSegs.find((x) => x.rend === 'bodytext' && !/</.test(x.pali + x.pt + x.es) && x.pali.length > 80 && x.pt !== x.pali)!;

  it('single click on a Pāli word highlights it, opens the Dictionary panel with that word in #dict-search and does NOT show the popover', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await s.page.click('.seg[data-seg-id="6"] .pali-word[data-word="kusalā"]');
      const r = await s.page.evaluate(() => ({
        selected: [...document.querySelectorAll('.pali-word-selected')].map((n) => n.textContent),
        active: [...document.querySelectorAll<HTMLElement>('.rail-btn.active')].map((b) => b.dataset.panel),
        panel: [...document.querySelectorAll('.panel.active')].map((p) => p.id),
        dict: (document.getElementById('dict-search') as HTMLInputElement).value,
        popover: document.getElementById('selection-popover')!.classList.contains('hidden'),
      }));
      expect(r).toEqual({ selected: ['kusalā'], active: ['dictionary'], panel: ['panel-dictionary'], dict: 'kusalā', popover: true });
      // clicking another word moves the highlight
      await s.page.click('.seg[data-seg-id="6"] .pali-word[data-word="dhammā"]');
      expect(await s.page.$$eval('.pali-word-selected', (n) => n.map((x) => x.textContent))).toEqual(['dhammā']);
      expect(await s.page.$eval('#dict-search', (n) => (n as HTMLInputElement).value)).toBe('dhammā');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('clicking a Pāli word while the side panel is collapsed re-opens it on the Dictionary', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await s.page.click('#panel-collapse');
      await s.page.waitForFunction(() => document.getElementById('side-panel')!.getBoundingClientRect().width === 0);
      await s.page.click('.seg[data-seg-id="6"] .pali-word[data-word="Ka"]');
      const r = await s.page.evaluate(() => ({
        collapsed: document.getElementById('side-panel')!.classList.contains('collapsed'),
        btn: document.getElementById('panel-collapse')!.textContent,
        css: document.documentElement.style.getPropertyValue('--panel-w'),
        dict: (document.getElementById('dict-search') as HTMLInputElement).value,
      }));
      expect(r).toEqual({ collapsed: false, btn: '‹', css: '320px', dict: 'Ka' });
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('double-click (native word selection) of a Pāli word behaves the same: dictionary + highlight, no popover', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await s.page.click('.seg[data-seg-id="6"] .pali-word[data-word="akusalā"], .seg[data-seg-id="7"] .pali-word[data-word="akusalā"]', { count: 2 });
      expect(await s.page.$eval('#dict-search', (n) => (n as HTMLInputElement).value)).toBe('akusalā');
      expect(await s.page.$$eval('.pali-word-selected', (n) => n.map((x) => x.textContent))).toEqual(['akusalā']);
      expect(await s.page.$eval('#selection-popover', (p) => p.classList.contains('hidden'))).toBe(true);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('selecting translation text opens the popover with label "↔ Pāli", the segment Pāli, a close button and a copy-link button; × closes it', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await dragSelect(s.page, '.seg[data-seg-id="6"] .translation-line', 0, 12);
      await s.page.waitForFunction(() => !document.getElementById('selection-popover')!.classList.contains('hidden'));
      const r = await s.page.evaluate(() => {
        const p = document.getElementById('selection-popover')!;
        const rect = p.getBoundingClientRect();
        return {
          label: p.querySelector('.sp-header span')!.textContent,
          text: p.querySelector('.sp-text')!.innerHTML,
          buttons: [...p.querySelectorAll('.sp-header button')].map((b) => [b.className, b.getAttribute('aria-label')]),
          dict: p.querySelectorAll('.sp-dict-section').length,
          inView: rect.left >= 0 && rect.top >= 0 && rect.right <= window.innerWidth && rect.bottom <= window.innerHeight,
          width: rect.width,
        };
      });
      expect(r.label).toBe(t('selectionPaliLabel', 'en'));
      expect(r.text).toBe(seg6.pali);
      expect(r.buttons).toEqual([['sp-link-btn', t('copyLink', 'en')], ['sp-close', t('close', 'en')]]);
      expect(r.dict).toBe(0);
      expect(r.inView).toBe(true);
      expect(r.width).toBeGreaterThan(0);
      // the dictionary tab is NOT hijacked by a translation selection
      expect(await s.page.$eval('.rail-btn.active', (b) => (b as HTMLElement).dataset.panel)).toBe('tipitaka');
      await s.page.click('#selection-popover .sp-close');
      expect(await s.page.$eval('#selection-popover', (p) => p.classList.contains('hidden'))).toBe(true);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('popover copy-link button writes <origin><path>#/…?seg=<id> to the clipboard and shows ✓', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await s.page.browserContext().overridePermissions(new URL(BASE_URL).origin, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']);
      await waitFirstSeg(s.page, 1);
      await dragSelect(s.page, '.seg[data-seg-id="6"] .translation-line', 0, 12);
      await s.page.waitForFunction(() => !document.getElementById('selection-popover')!.classList.contains('hidden'));
      await s.page.click('#selection-popover .sp-link-btn');
      await s.page.waitForFunction(() => document.querySelector('#selection-popover .sp-link-btn')!.textContent === '✓');
      const clip = await s.page.evaluate(() => navigator.clipboard.readText());
      expect(clip).toBe(`${new URL(BASE_URL).origin}${new URL(BASE_URL).pathname}#/tipitaka/dhammasangani/mula/0?seg=6`);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('mousedown outside the text/popover/panels (e.g. on the breadcrumb) clears the popover; clicking blank space in the text also clears it', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      const open = async () => {
        await dragSelect(s.page, '.seg[data-seg-id="6"] .translation-line', 0, 12);
        await s.page.waitForFunction(() => !document.getElementById('selection-popover')!.classList.contains('hidden'));
      };
      const hidden = () => s.page.$eval('#selection-popover', (p) => p.classList.contains('hidden'));
      await open();
      await s.page.click('#breadcrumb');
      expect(await hidden()).toBe(true);
      await open();
      // blank area: the content's left padding
      const pt = await s.page.evaluate(() => {
        const c = document.getElementById('content')!.getBoundingClientRect();
        return { x: c.left + 4, y: Math.min(window.innerHeight - 20, 300) };
      });
      await s.page.mouse.click(pt.x, pt.y);
      expect(await hidden()).toBe(true);
      // clicking inside the side panel / rail does NOT clear it
      await open();
      await s.page.click('#icon-rail .rail-btn[data-panel="history"]');
      expect(await hidden()).toBe(false);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('re-rendering the text (e.g. toggling "Show translation") clears the popover', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      await dragSelect(s.page, '.seg[data-seg-id="6"] .translation-line', 0, 12);
      await s.page.waitForFunction(() => !document.getElementById('selection-popover')!.classList.contains('hidden'));
      await openPanel(s.page, 'settings');
      await s.page.click('#setting-show-pali');
      expect(await s.page.$eval('#selection-popover', (p) => p.classList.contains('hidden'))).toBe(true);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('commentary: selecting English text shows "↔ Translation" with the Portuguese text and no dictionary section', async () => {
    const s = await openEn({ hash: '#/tipitaka/lessons-in-abhidhamma/texto/0' });
    try {
      await waitFirstSeg(s.page, lessonSegs[0]!.id);
      await dragSelect(s.page, `.seg[data-seg-id="${commSeg.id}"] .pali-line > span:not(.paranum-badge)`, 0, 14);
      await s.page.waitForFunction(() => !document.getElementById('selection-popover')!.classList.contains('hidden'));
      const r = await s.page.evaluate(() => ({
        label: document.querySelector('#selection-popover .sp-header span')!.textContent,
        text: document.querySelector('#selection-popover .sp-text')!.textContent,
        dict: document.querySelectorAll('#selection-popover .sp-dict-section').length,
        rail: (document.querySelector('.rail-btn.active') as HTMLElement).dataset.panel,
      }));
      expect(r.label).toBe(t('selectionTranslLabel', 'en'));
      expect(norm(r.text)).toBe(strip(commSeg.pt));
      expect(r.dict).toBe(0);
      expect(r.rail).toBe('tipitaka');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('commentary: selecting the translation shows "↔ English (original)" with the original paragraph', async () => {
    const s = await openEn({ hash: '#/tipitaka/lessons-in-abhidhamma/texto/0' });
    try {
      await waitFirstSeg(s.page, lessonSegs[0]!.id);
      await dragSelect(s.page, `.seg[data-seg-id="${commSeg.id}"] .translation-line`, 0, 14);
      await s.page.waitForFunction(() => !document.getElementById('selection-popover')!.classList.contains('hidden'));
      expect(await s.page.$eval('#selection-popover .sp-header span', (n) => n.textContent)).toBe(t('selectionOriginalLabel', 'en'));
      expect(norm(await s.page.$eval('#selection-popover .sp-text', (n) => n.textContent))).toBe(strip(commSeg.pali));
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('commentary in English-only version: the counterpart of the selected English is the empty marker "—"', async () => {
    const s = await openEn({ hash: '#/tipitaka/lessons-in-abhidhamma/texto/0' });
    try {
      await waitFirstSeg(s.page, lessonSegs[0]!.id);
      await s.page.click('#part-tabs .part-tab[data-version-mode="en"]');
      await s.page.waitForFunction(() => document.querySelector('#part-tabs .part-tab.active')?.getAttribute('data-version-mode') === 'en');
      await dragSelect(s.page, `.seg[data-seg-id="${commSeg.id}"] .pali-line > span:not(.paranum-badge)`, 0, 14);
      await s.page.waitForFunction(() => !document.getElementById('selection-popover')!.classList.contains('hidden'));
      expect(await s.page.$eval('#selection-popover .sp-text', (n) => [n.textContent, n.classList.contains('sp-empty')])).toEqual(['—', true]);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('commentary: a plain click (no explicit selection) never opens the popover', async () => {
    const s = await openEn({ hash: '#/tipitaka/lessons-in-abhidhamma/texto/0' });
    try {
      await waitFirstSeg(s.page, lessonSegs[0]!.id);
      await s.page.click(`.seg[data-seg-id="${commSeg.id}"] .translation-line`);
      expect(await s.page.$eval('#selection-popover', (p) => p.classList.contains('hidden'))).toBe(true);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

// ---------------------------------------------------------------------------------------------
describe('10. Note tooltip (#note-tooltip)', () => {
  const dhs = chunkOf('dhammasangani', 'mula', 0);
  const seg15 = dhs.find((x) => x.id === 15)!;
  const seg391 = dhs.find((x) => x.id === 391)!;

  const tip = (page: Page) =>
    page.evaluate(() => {
      const el = document.getElementById('note-tooltip')!;
      const r = el.getBoundingClientRect();
      return { hidden: el.classList.contains('hidden'), text: el.textContent, left: r.left, top: r.top, right: r.right, bottom: r.bottom, vw: window.innerWidth, vh: window.innerHeight, visibility: el.style.visibility };
    });

  it('starts hidden; hovering a footnote marker shows the exact note text; moving the mouse away hides it', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      expect((await tip(s.page)).hidden).toBe(true);
      await s.page.hover('.seg[data-seg-id="15"] .var-note');
      const shown = await tip(s.page);
      expect(shown.hidden).toBe(false);
      expect(shown.text).toBe(seg15.notes![0]);
      expect(shown.visibility).toBe('');
      expect(shown.left).toBeGreaterThanOrEqual(8);
      expect(shown.right).toBeLessThanOrEqual(shown.vw - 8);
      expect(shown.top).toBeGreaterThanOrEqual(8);
      expect(shown.bottom).toBeLessThanOrEqual(shown.vh - 8);
      await s.page.mouse.move(200, 400);
      expect((await tip(s.page)).hidden).toBe(true);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('a segment with several notes: each marker shows its own note (data-note index → notes[index])', async () => {
    expect(seg391.notes!.length).toBe(6);
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      for (const i of [0, 3, 5]) {
        await s.page.hover(`.seg[data-seg-id="391"] .var-note[data-note="${i}"]`);
        expect((await tip(s.page)).text, `note ${i}`).toBe(seg391.notes![i]);
        await s.page.mouse.move(200, 400);
        expect((await tip(s.page)).hidden).toBe(true);
      }
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('on a phone the tooltip is kept inside the viewport horizontally and vertically for every note of a segment', async () => {
    const s = await openEn({ viewport: PHONE, hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      for (const i of [0, 1, 2, 3, 4, 5]) {
        const sel = `.seg[data-seg-id="391"] .var-note[data-note="${i}"]`;
        await s.page.evaluate((q) => document.querySelector(q)!.scrollIntoView({ block: i % 2 ? 'end' : 'start' }), sel).catch(() => undefined);
        await s.page.evaluate((q, idx) => document.querySelector(q)!.scrollIntoView({ block: idx % 2 ? 'end' : 'start' }), sel, i);
        await s.page.hover(sel);
        const r = await tip(s.page);
        expect(r.hidden, `note ${i}`).toBe(false);
        expect(r.text).toBe(seg391.notes![i]);
        expect(r.left, `note ${i} left`).toBeGreaterThanOrEqual(8 - 0.5);
        expect(r.right, `note ${i} right`).toBeLessThanOrEqual(r.vw - 8 + 0.5);
        expect(r.top, `note ${i} top`).toBeGreaterThanOrEqual(8 - 0.5);
        expect(r.bottom, `note ${i} bottom`).toBeLessThanOrEqual(r.vh - 8 + 0.5);
        await s.page.mouse.move(2, 2);
      }
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('the tooltip flips above the pointer when the marker is near the bottom of the viewport', async () => {
    const s = await openEn({ hash: '#/tipitaka/dhammasangani/mula/0' });
    try {
      await waitFirstSeg(s.page, 1);
      const sel = '.seg[data-seg-id="15"] .var-note';
      // without the bar under the text, a marker can be at the very bottom of the window
      await s.page.evaluate((q) => {
        document.getElementById('toc-nav')!.style.display = 'none';
        document.querySelector(q)!.scrollIntoView({ block: 'end' });
      }, sel);
      await s.page.hover(sel);
      const pos = await s.page.evaluate((q) => {
        const r = document.querySelector(q)!.getBoundingClientRect();
        return { y: r.top + r.height / 2, vh: window.innerHeight };
      }, sel);
      const r = await tip(s.page);
      expect(r.bottom).toBeLessThanOrEqual(pos.vh - 8 + 0.5);
      expect(r.hidden).toBe(false);
      // it ended up above the marker, never below the viewport
      expect(r.top).toBeLessThan(pos.y);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

});
