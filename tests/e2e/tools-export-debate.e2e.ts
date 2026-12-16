import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import type { Page } from 'puppeteer';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CanonicalScenarios } from '../../src/ai-feature/debate-scenarios.js';
import {
  assertSiteServed,
  DESKTOP,
  launchBrowser,
  openSite,
  PHONE,
  type LaunchedBrowser,
  type PageSession,
  type Viewport,
} from './helpers.js';

/**
 * E2E: Export panel (#panel-export) and Debate (#btn-toggle-interlocutor / #interlocutor-container).
 * Expected values come from data/manifest.json, src/ai-feature/debate-scenarios.ts (data module, read-only import),
 * and literals from src/i18n.ts / src/ontology/kathavatthu_logic.ts.
 */

const ROOT = join(__dirname, '..', '..');

// ───────────────────────── Manifest (independent source) ─────────────────────────

interface Toc {
  id: number;
  rend: string;
  text: string;
}
interface Work {
  id: string;
  title: string;
  languages?: string[];
  parts: Record<string, { label: string; files: string[]; toc?: Toc[] }>;
}
const manifest = JSON.parse(readFileSync(join(ROOT, 'data/manifest.json'), 'utf8')) as { groups: Record<string, Work[]> };
const GROUP_ORDER = ['abhidhamma', 'outros', 'visuddhimagga', 'comentarios'];
const GROUP_LABEL_EN: Record<string, string> = {
  abhidhamma: 'Abhidhamma Piṭaka',
  outros: 'Other Abhidhamma Texts',
  visuddhimagga: 'Visuddhimagga',
  comentarios: 'Contemporary Commentaries',
};
const allWorks: Array<{ group: string; work: Work }> = [];
for (const g of GROUP_ORDER) for (const w of manifest.groups[g] ?? []) allWorks.push({ group: g, work: w });
const workById = (id: string): Work => {
  const w = allWorks.find((x) => x.work.id === id)?.work;
  if (!w) throw new Error(`work ${id}`);
  return w;
};
const chaptersOf = (w: Work, part: string): Toc[] => (w.parts[part]!.toc ?? []).filter((t) => t.rend === 'chapter');
const PART_ORDER = ['mula', 'nidanakatha', 'attha', 'tika', 'anutika', 'texto'];

const CANONICAL_LANGS: Array<[string, string]> = [
  ['en', 'English only'],
  ['pali+en', 'Pāli + English'],
  ['pali+en+pt', 'Pāli + English + Portuguese'],
  ['pt', 'Portuguese only'],
  ['pali+pt', 'Pāli + Portuguese'],
  ['es', 'Spanish only'],
  ['pali+es', 'Pāli + Spanish'],
  ['pali+en+es', 'Pāli + English + Spanish'],
];
const COMMENTARY_LANGS_NO_ES: Array<[string, string]> = [
  ['en', 'English (Formatted Original)'],
  ['pali+pt', 'Bilingual: English – Portuguese'],
  ['pt', 'Portuguese (Monolingual)'],
];
const COMMENTARY_LANGS_ES: Array<[string, string]> = [
  ['en', 'English (Formatted Original)'],
  ['pali+pt', 'Bilingual: English – Portuguese'],
  ['pali+es', 'Bilingual: English – Spanish'],
  ['pt', 'Portuguese (Monolingual)'],
  ['es', 'Spanish (Monolingual)'],
];

// ───────────────────────── ZIP reader (EPUB inspection) ─────────────────────────

function readZip(buf: Buffer): Map<string, Buffer> {
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('not a zip: no end-of-central-directory');
  const n = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const m = new Map<string, Buffer>();
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad central directory');
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const lho = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nlen).toString('utf8');
    const lnlen = buf.readUInt16LE(lho + 26);
    const lxlen = buf.readUInt16LE(lho + 28);
    const start = lho + 30 + lnlen + lxlen;
    const data = buf.subarray(start, start + csize);
    m.set(name, method === 0 ? Buffer.from(data) : inflateRawSync(data));
    p += 46 + nlen + xlen + clen;
  }
  return m;
}

// ───────────────────────── Download / popup capture ─────────────────────────

interface Downloaded {
  filename: string;
  bytes: Buffer;
}
interface DownloadCapture {
  /** Number of downloads that have started so far. */
  started: () => number;
  wait: (timeoutMs?: number) => Promise<Downloaded>;
  stop: () => Promise<void>;
}

async function captureDownloads(browserHandle: LaunchedBrowser, page: Page): Promise<DownloadCapture> {
  const dir = mkdtempSync(join(tmpdir(), 'abhi-dl-'));
  const sess = await browserHandle.browser.target().createCDPSession();
  const begun: Array<{ guid: string; name: string }> = [];
  const done = new Set<string>();
  const consumed = new Set<string>();
  sess.on('Browser.downloadWillBegin', (e: { guid: string; suggestedFilename: string }) =>
    begun.push({ guid: e.guid, name: e.suggestedFilename }),
  );
  sess.on('Browser.downloadProgress', (e: { guid: string; state: string }) => {
    if (e.state === 'completed') done.add(e.guid);
  });
  await sess.send('Browser.setDownloadBehavior', {
    behavior: 'allowAndName',
    downloadPath: dir,
    browserContextId: page.browserContext().id,
    eventsEnabled: true,
  });
  return {
    started: () => begun.length,
    wait: async (timeoutMs = 120000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        const d = begun.find((b) => done.has(b.guid) && !consumed.has(b.guid));
        if (d) {
          consumed.add(d.guid);
          return { filename: d.name, bytes: readFileSync(join(dir, d.guid)) };
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      throw new Error(`no completed download within ${timeoutMs}ms (started: ${begun.length}, files: ${readdirSync(dir).length})`);
    },
    stop: async () => {
      try {
        await sess.detach();
      } finally {
        rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
      }
    },
  };
}

// ───────────────────────── Shared helpers ─────────────────────────

let launched: LaunchedBrowser;
beforeAll(async () => {
  await assertSiteServed();
  launched = await launchBrowser();
});
afterAll(async () => {
  await launched?.close();
});

interface Ctx extends PageSession {
  downloads: DownloadCapture;
}

async function withSite(
  fn: (c: Ctx) => Promise<void>,
  opts: { viewport?: Viewport; hash?: string; beforeNav?: never } = {},
): Promise<void> {
  const s = await openSite(launched.browser, opts);
  const downloads = await captureDownloads(launched, s.page);
  try {
    await fn({ ...s, downloads });
  } finally {
    await downloads.stop();
    await s.dispose();
  }
}

function noErrors(s: PageSession): void {
  expect(s.pageErrors).toEqual([]);
  expect(s.consoleErrors).toEqual([]);
  expect(s.httpErrors).toEqual([]);
}

async function openPanel(page: Page, panel: string): Promise<void> {
  await page.click(`.rail-btn[data-panel="${panel}"]`);
  await page.waitForFunction((id) => document.getElementById(id)?.classList.contains('active') === true, {}, `panel-${panel}`);
}

async function setLang(page: Page, lang: 'en' | 'pt' | 'es'): Promise<void> {
  await openPanel(page, 'settings');
  await page.select('#setting-lang', lang);
  await page.waitForFunction((l) => document.documentElement.lang === l, {}, lang);
}

async function selectOptions(page: Page, sel: string): Promise<Array<{ value: string; text: string; disabled: boolean }>> {
  return page.$eval(sel, (e) =>
    Array.from((e as HTMLSelectElement).options).map((o) => ({ value: o.value, text: o.textContent ?? '', disabled: o.disabled })),
  );
}

async function checkedParts(page: Page): Promise<string[]> {
  return page.$$eval('#export-parts input[type=checkbox]', (els) =>
    els.filter((e) => (e as HTMLInputElement).checked).map((e) => (e as HTMLInputElement).value),
  );
}

async function isDisplayed(page: Page, sel: string): Promise<boolean> {
  return page.$eval(sel, (e) => getComputedStyle(e).display !== 'none');
}

const STATUS = '#export-panel-body > div:last-child';

/** Open Export, select work, leave only the given parts checked. */
async function prepare(page: Page, workId: string, parts: string[] | null): Promise<void> {
  await openPanel(page, 'export');
  await page.select('#export-work', workId);
  await page.waitForFunction((n) => document.querySelectorAll('#export-parts input').length === n, {}, Object.keys(workById(workId).parts).length);
  if (parts) {
    for (const key of Object.keys(workById(workId).parts)) {
      const want = parts.includes(key);
      const is = await page.$eval(`#export-parts input[value="${key}"]`, (e) => (e as HTMLInputElement).checked);
      if (want !== is) await page.click(`#export-parts input[value="${key}"]`);
    }
  }
}

async function waitIdle(page: Page): Promise<void> {
  await page.waitForFunction(
    () =>
      !(document.getElementById('export-btn-pdf') as HTMLButtonElement).disabled &&
      !(document.getElementById('export-btn-epub') as HTMLButtonElement).disabled,
    { timeout: 120000 },
  );
}

async function exportEpub(c: Ctx): Promise<{ dl: Downloaded; zip: Map<string, Buffer> }> {
  await c.page.click('#export-btn-epub');
  const dl = await c.downloads.wait();
  await waitIdle(c.page);
  return { dl, zip: readZip(dl.bytes) };
}

const entryText = (zip: Map<string, Buffer>, name: string): string => {
  const b = zip.get(name);
  if (!b) throw new Error(`zip entry missing: ${name} (have: ${[...zip.keys()].join(', ')})`);
  return b.toString('utf8');
};

async function overflowingDescendants(page: Page, rootSelector: string): Promise<string[]> {
  return page.evaluate((sel) => {
    const root = document.querySelector(sel);
    if (!root) return ['<root missing>'];
    const bad: string[] = [];
    for (const el of Array.from(root.querySelectorAll('*'))) {
      const r = (el as HTMLElement).getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.right > window.innerWidth + 1) bad.push(`${el.tagName}#${(el as HTMLElement).id}.${(el as HTMLElement).className} right=${r.right}`);
    }
    return bad;
  }, rootSelector);
}

// ═════════════════════════════════ EXPORT ═════════════════════════════════

describe('Export panel', () => {
  describe('controls and dependent options', () => {
    it('fresh load: lists all controls with the full-collection option selected, parts/chapters hidden, both buttons enabled', async () => {
      await withSite(async (c) => {
        await openPanel(c.page, 'export');
        expect(await c.page.$eval('#panel-export h2', (e) => e.textContent)).toBe('Export');
        const opts = await selectOptions(c.page, '#export-work');
        expect(opts[0]).toEqual({ value: 'all_works', text: '📚 Full Collection (All Texts)', disabled: false });
        expect(opts[1]!.disabled).toBe(true);
        const rest = opts.slice(2);
        expect(rest.map((o) => o.value)).toEqual(allWorks.map((w) => w.work.id));
        expect(rest.map((o) => o.text)).toEqual(allWorks.map((w) => `${GROUP_LABEL_EN[w.group]}: ${w.work.title}`));
        // One option per manifest work: the count follows the corpus (it was a hard-coded 21 before works were added).
        expect(rest.length).toBe(allWorks.length);
        expect(allWorks.length).toBeGreaterThanOrEqual(21);
        expect(await c.page.$eval('#export-work', (e) => (e as HTMLSelectElement).value)).toBe('all_works');
        expect(await isDisplayed(c.page, '#export-parts')).toBe(false);
        expect(await isDisplayed(c.page, '#export-chapters')).toBe(false);
        expect(await selectOptions(c.page, '#export-lang')).toEqual(
          CANONICAL_LANGS.map(([value, text]) => ({ value, text, disabled: false })),
        );
        expect(await c.page.$eval('#export-btn-pdf', (e) => [e.textContent, (e as HTMLButtonElement).disabled])).toEqual(['Export PDF', false]);
        expect(await c.page.$eval('#export-btn-epub', (e) => [e.textContent, (e as HTMLButtonElement).disabled])).toEqual(['Export EPUB', false]);
        expect(await c.page.$eval(STATUS, (e) => e.textContent)).toBe('');
        noErrors(c);
      });
    });

    it('selecting a work lists its parts in canonical order, all checked, with part labels; several parts selected hide the chapter range', async () => {
      const w = workById('dhatukatha');
      const keys = PART_ORDER.filter((k) => k in w.parts);
      await withSite(async (c) => {
        await prepare(c.page, 'dhatukatha', null);
        expect(await c.page.$$eval('#export-parts input', (e) => e.map((x) => (x as HTMLInputElement).value))).toEqual(keys);
        expect(await checkedParts(c.page)).toEqual(keys);
        expect(await c.page.$$eval('#export-parts label', (e) => e.map((x) => x.textContent))).toEqual(['Mūla', 'Aṭṭhakathā', 'Ṭīkā', 'Anuṭīkā']);
        expect(await isDisplayed(c.page, '#export-parts')).toBe(true);
        expect(await isDisplayed(c.page, '#export-chapters')).toBe(false);
        noErrors(c);
      });
    });

    it('leaving exactly one part checked shows chapter From/To filled from the manifest TOC (All + every chapter), To defaults to the last chapter', async () => {
      const chapters = chaptersOf(workById('dhatukatha'), 'mula');
      expect(chapters.length).toBe(15);
      await withSite(async (c) => {
        await prepare(c.page, 'dhatukatha', ['mula']);
        expect(await isDisplayed(c.page, '#export-chapters')).toBe(true);
        const expected = [{ value: '', text: 'All', disabled: false }, ...chapters.map((ch, i) => ({ value: String(i), text: ch.text.slice(0, 60), disabled: false }))];
        expect(await selectOptions(c.page, '#export-from')).toEqual(expected);
        expect(await selectOptions(c.page, '#export-to')).toEqual(expected);
        expect(await c.page.$eval('#export-from', (e) => (e as HTMLSelectElement).selectedIndex)).toBe(0);
        expect(await c.page.$eval('#export-to', (e) => (e as HTMLSelectElement).selectedIndex)).toBe(chapters.length);
        // re-checking a second part hides the range again; unchecking it brings it back
        await c.page.click('#export-parts input[value="attha"]');
        await c.page.waitForFunction(() => getComputedStyle(document.getElementById('export-chapters')!).display === 'none');
        await c.page.click('#export-parts input[value="attha"]');
        await c.page.waitForFunction(() => getComputedStyle(document.getElementById('export-chapters')!).display !== 'none');
        noErrors(c);
      });
    });

    it('switching to the part of another work rebuilds the chapter lists (kathavatthu "attha" has 33 chapters)', async () => {
      const chapters = chaptersOf(workById('kathavatthu'), 'attha');
      expect(chapters.length).toBe(33);
      await withSite(async (c) => {
        await prepare(c.page, 'kathavatthu', ['attha']);
        const from = await selectOptions(c.page, '#export-from');
        expect(from.length).toBe(34);
        expect(from[1]!.text).toBe(chapters[0]!.text.slice(0, 60));
        expect(from[33]!.text).toBe(chapters[32]!.text.slice(0, 60));
        expect(await c.page.$eval('#export-to', (e) => (e as HTMLSelectElement).selectedIndex)).toBe(33);
      });
    });

    it('no part checked hides the chapter range', async () => {
      await withSite(async (c) => {
        await prepare(c.page, 'puggalapannatti', []);
        expect(await checkedParts(c.page)).toEqual([]);
        expect(await isDisplayed(c.page, '#export-chapters')).toBe(false);
      });
    });

    it('a work with a single part ("abhidhammatthasangaha": mula only) shows the range immediately with its 18 chapters', async () => {
      const chapters = chaptersOf(workById('abhidhammatthasangaha'), 'mula');
      expect(chapters.length).toBe(18);
      await withSite(async (c) => {
        await prepare(c.page, 'abhidhammatthasangaha', null);
        expect(await checkedParts(c.page)).toEqual(['mula']);
        expect(await isDisplayed(c.page, '#export-chapters')).toBe(true);
        expect((await selectOptions(c.page, '#export-from')).length).toBe(19);
      });
    });

    it('commentary works switch the language options: no-Spanish work -> 3 options; Spanish-capable work -> 5; canonical -> 8; selection is kept when still valid, otherwise mapped from the reader mode', async () => {
      expect(workById('buddhism-in-daily-life').languages).toBeUndefined();
      expect(workById('lessons-in-abhidhamma').languages).toContain('es');
      await withSite(async (c) => {
        await openPanel(c.page, 'export');
        await c.page.select('#export-work', 'vibhanga');
        await c.page.select('#export-lang', 'pali+es');
        expect(await selectOptions(c.page, '#export-lang')).toEqual(CANONICAL_LANGS.map(([value, text]) => ({ value, text, disabled: false })));

        await c.page.select('#export-work', 'buddhism-in-daily-life');
        expect(await selectOptions(c.page, '#export-lang')).toEqual(COMMENTARY_LANGS_NO_ES.map(([value, text]) => ({ value, text, disabled: false })));
        // "pali+es" is gone -> falls back to the reader's commentary mode (en+pt -> pali+pt)
        expect(await c.page.$eval('#export-lang', (e) => (e as HTMLSelectElement).value)).toBe('pali+pt');

        await c.page.select('#export-work', 'lessons-in-abhidhamma');
        expect(await selectOptions(c.page, '#export-lang')).toEqual(COMMENTARY_LANGS_ES.map(([value, text]) => ({ value, text, disabled: false })));
        expect(await c.page.$eval('#export-lang', (e) => (e as HTMLSelectElement).value)).toBe('pali+pt');

        await c.page.select('#export-lang', 'es');
        await c.page.select('#export-work', 'vibhanga');
        expect(await selectOptions(c.page, '#export-lang')).toEqual(CANONICAL_LANGS.map(([value, text]) => ({ value, text, disabled: false })));
        expect(await c.page.$eval('#export-lang', (e) => (e as HTMLSelectElement).value)).toBe('es');
        noErrors(c);
      });
    });

    it('going back to "Full Collection" hides parts and chapters again and restores the canonical language list', async () => {
      await withSite(async (c) => {
        await prepare(c.page, 'dhatukatha', ['mula']);
        expect(await isDisplayed(c.page, '#export-chapters')).toBe(true);
        await c.page.select('#export-work', 'all_works');
        await c.page.waitForFunction(() => getComputedStyle(document.getElementById('export-parts')!).display === 'none');
        expect(await isDisplayed(c.page, '#export-chapters')).toBe(false);
        expect((await selectOptions(c.page, '#export-lang')).length).toBe(8);
      });
    });
  });

  describe('pre-selection of the reader work', () => {
    it('opening Export while reading Vibhaṅga pre-selects "vibhanga"', async () => {
      await withSite(
        async (c) => {
          await c.page.waitForSelector('.seg');
          await openPanel(c.page, 'export');
          expect(await c.page.$eval('#export-work', (e) => (e as HTMLSelectElement).value)).toBe('vibhanga');
          expect(await c.page.$$eval('#export-parts input', (e) => e.map((x) => (x as HTMLInputElement).value))).toEqual(['mula', 'attha', 'tika']);
          noErrors(c);
        },
        { hash: '#/tipitaka/vibhanga/mula/0' },
      );
    });

    it('after opening a work from the tree, Export shows that work', async () => {
      await withSite(async (c) => {
        for (const h of await c.page.$$('#tree .node-label:not(.leaf)')) {
          if (((await h.evaluate((e) => e.textContent)) ?? '').includes('Dhātukathā')) await h.click();
        }
        await c.page.click('.node-label.leaf[data-work-id="dhatukatha"][data-part-key="mula"]');
        await c.page.waitForSelector('.seg');
        await openPanel(c.page, 'export');
        expect(await c.page.$eval('#export-work', (e) => (e as HTMLSelectElement).value)).toBe('dhatukatha');
      });
    });

    it('with nothing open the default is the full collection', async () => {
      await withSite(async (c) => {
        await openPanel(c.page, 'export');
        expect(await c.page.$eval('#export-work', (e) => (e as HTMLSelectElement).value)).toBe('all_works');
      });
    });

    it('changing the UI language rebuilds the panel translated (PT) and keeps the reader work selected', async () => {
      await withSite(
        async (c) => {
          await c.page.waitForSelector('.seg');
          await setLang(c.page, 'pt');
          await openPanel(c.page, 'export');
          await c.page.waitForFunction(() => document.getElementById('export-btn-epub')?.textContent === 'Exportar EPUB');
          expect(await c.page.$eval('#export-btn-pdf', (e) => e.textContent)).toBe('Exportar PDF');
          expect(await c.page.$eval('#panel-export h2', (e) => e.textContent)).toBe('Exportar');
          expect((await selectOptions(c.page, '#export-work'))[0]!.text).toBe('📚 Coleção Completa (Todos os Textos)');
          expect(await c.page.$eval('#export-work', (e) => (e as HTMLSelectElement).value)).toBe('vibhanga');
          expect((await selectOptions(c.page, '#export-lang'))[1]!.text).toBe('Pāli + Inglês');
          noErrors(c);
        },
        { hash: '#/tipitaka/vibhanga/mula/0' },
      );
    });
  });

  describe('EPUB generation (real download)', () => {
    it('single work, all parts: downloads "puggalapannatti.epub" (>0 bytes, "PK\\x03\\x04" signature) with a valid EPUB structure', async () => {
      await withSite(async (c) => {
        await prepare(c.page, 'puggalapannatti', null);
        const { dl, zip } = await exportEpub(c);
        expect(dl.filename).toBe('puggalapannatti.epub');
        expect(dl.bytes.length).toBeGreaterThan(100_000);
        expect([...dl.bytes.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
        const names = [...zip.keys()];
        expect(names[0]).toBe('mimetype');
        expect(entryText(zip, 'mimetype')).toBe('application/epub+zip');
        for (const n of ['META-INF/container.xml', 'OEBPS/content.opf', 'OEBPS/toc.ncx', 'OEBPS/nav.xhtml', 'OEBPS/style.css', 'OEBPS/glossary.xhtml']) {
          expect(names).toContain(n);
        }
        for (const part of Object.keys(workById('puggalapannatti').parts)) expect(names).toContain(`OEBPS/part_${part}.xhtml`);
        expect(entryText(zip, 'OEBPS/content.opf')).toContain('Puggalapaññatti');
        noErrors(c);
      });
    });

    it('only the checked part is packaged: mula only -> part_mula.xhtml present, attha/tika/anutika absent', async () => {
      await withSite(async (c) => {
        await prepare(c.page, 'puggalapannatti', ['mula']);
        const { zip } = await exportEpub(c);
        const names = [...zip.keys()];
        expect(names).toContain('OEBPS/part_mula.xhtml');
        for (const p of ['attha', 'tika', 'anutika']) expect(names).not.toContain(`OEBPS/part_${p}.xhtml`);
        noErrors(c);
      });
    });

    it('hyphenated work id gives a hyphenated file name ("the-buddhas-path.epub")', async () => {
      await withSite(async (c) => {
        await prepare(c.page, 'the-buddhas-path', null);
        const { dl } = await exportEpub(c);
        expect(dl.filename).toBe('the-buddhas-path.epub');
        expect([...dl.bytes.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
        noErrors(c);
      });
    });

    it('language mode controls the lines packaged: "Pāli + English" has pali+en lines; "Portuguese only" has only pt lines', async () => {
      await withSite(async (c) => {
        await prepare(c.page, 'dhatukatha', ['mula']);
        await c.page.select('#export-lang', 'pali+en');
        const a = await exportEpub(c);
        const ta = entryText(a.zip, 'OEBPS/part_mula.xhtml');
        expect(ta).toContain('class="line pali"');
        expect(ta).toContain('class="line en"');
        expect(ta).not.toContain('class="line pt"');

        await c.page.select('#export-lang', 'pt');
        const b = await exportEpub(c);
        const tb = entryText(b.zip, 'OEBPS/part_mula.xhtml');
        expect(tb).toContain('class="line pt"');
        expect(tb).not.toContain('class="line pali"');
        expect(tb).not.toContain('class="line en"');
        noErrors(c);
      });
    });

    describe('chapter range', () => {
      const chapterText = (i: number): string => chaptersOf(workById('dhatukatha'), 'mula')[i]!.text;
      it('no range (All..last) packages every chapter, first (Uddeso) and last (14. Cuddasamanayo)', async () => {
        await withSite(async (c) => {
          await prepare(c.page, 'dhatukatha', ['mula']);
          await c.page.select('#export-lang', 'pali+en');
          const { zip, dl } = await exportEpub(c);
          const t = entryText(zip, 'OEBPS/part_mula.xhtml');
          expect(t).toContain(chapterText(0));
          expect(t).toContain(chapterText(14));
          // keep size for comparison in the next test via closure-free re-run
          expect(dl.bytes.length).toBeGreaterThan(0);
        });
      });

      it('From=1 To=1 packages only "1. Paṭhamanayo" and neither Uddeso nor "2. Dutiyanayo", and the file is smaller than the full part', async () => {
        await withSite(async (c) => {
          await prepare(c.page, 'dhatukatha', ['mula']);
          await c.page.select('#export-lang', 'pali+en');
          const full = await exportEpub(c);
          await c.page.select('#export-from', '1');
          await c.page.select('#export-to', '1');
          const { zip, dl } = await exportEpub(c);
          const t = entryText(zip, 'OEBPS/part_mula.xhtml');
          expect(t).toContain(chapterText(1));
          expect(t).not.toContain(chapterText(0));
          expect(t).not.toContain(chapterText(2));
          expect(t).not.toContain(chapterText(14));
          expect(dl.bytes.length).toBeLessThan(full.dl.bytes.length);
          noErrors(c);
        });
      });

      it('From=All To=1 starts at the beginning: contains Uddeso and Paṭhamanayo, not Dutiyanayo', async () => {
        await withSite(async (c) => {
          await prepare(c.page, 'dhatukatha', ['mula']);
          await c.page.select('#export-lang', 'pali+en');
          await c.page.select('#export-to', '1');
          const { zip } = await exportEpub(c);
          const t = entryText(zip, 'OEBPS/part_mula.xhtml');
          expect(t).toContain(chapterText(0));
          expect(t).toContain(chapterText(1));
          expect(t).not.toContain(chapterText(2));
        });
      });

      it('inverted range (From=3 > To=2) is NOT rejected: the bounds are swapped, so chapters 2..3 are exported and the download happens', async () => {
        await withSite(async (c) => {
          await prepare(c.page, 'dhatukatha', ['mula']);
          await c.page.select('#export-lang', 'pali+en');
          await c.page.select('#export-from', '3');
          await c.page.select('#export-to', '2');
          const { zip, dl } = await exportEpub(c);
          expect(dl.filename).toBe('dhatukatha.epub');
          const t = entryText(zip, 'OEBPS/part_mula.xhtml');
          expect(t).toContain(chapterText(2));
          expect(t).toContain(chapterText(3));
          expect(t).not.toContain(chapterText(1));
          expect(t).not.toContain(chapterText(4));
          expect(await c.page.$eval(STATUS, (e) => e.textContent)).toBe('');
          noErrors(c);
        });
      });
    });

    it('while building, both buttons are disabled and a progress message is shown; afterwards both are re-enabled and the status is empty', async () => {
      await withSite(async (c) => {
        await prepare(c.page, 'puggalapannatti', null);
        await c.page.click('#export-btn-epub');
        const progress = await c.page.waitForFunction(
          () => {
            const pdf = document.getElementById('export-btn-pdf') as HTMLButtonElement;
            const epub = document.getElementById('export-btn-epub') as HTMLButtonElement;
            const st = document.querySelector('#export-panel-body > div:last-child')?.textContent ?? '';
            return pdf.disabled && epub.disabled && st !== '' ? st : false;
          },
          { polling: 'raf', timeout: 60000 },
        );
        expect(['Building…', 'Embedding Pāḷi typeface (Gentium Book Plus 13pt)…', 'Generating EPUB 3…']).toContain(await progress.jsonValue());
        const dl = await c.downloads.wait();
        expect(dl.filename).toBe('puggalapannatti.epub');
        await waitIdle(c.page);
        expect(await c.page.$eval(STATUS, (e) => e.textContent)).toBe('');
        noErrors(c);
      });
    });
  });

  describe('PDF export (print window)', () => {
    it('"Export PDF" opens a blob: window with a printable HTML document (NOT a %PDF file), titled with work and part, containing the Pāli text', async () => {
      await withSite(async (c) => {
        await prepare(c.page, 'puggalapannatti', ['mula']);
        await c.page.select('#export-lang', 'pali+en');
        const ctx = c.page.browserContext();
        const [target] = await Promise.all([ctx.waitForTarget((t) => t.url().startsWith('blob:'), { timeout: 60000 }), c.page.click('#export-btn-pdf')]);
        const popup = (await target.page())!;
        await popup.waitForFunction(() => document.readyState === 'complete');
        expect(popup.url().startsWith('blob:http://localhost')).toBe(true);
        expect(await popup.title()).toBe('Puggalapaññatti — Mūla (Root Text)');
        const html = await popup.content();
        expect(html.startsWith('<!DOCTYPE html>') || html.startsWith('<html')).toBe(true);
        expect(html).not.toContain('%PDF-');
        expect(await popup.evaluate(() => document.contentType)).toBe('text/html');
        expect(html).toContain('Puggalapaññatti');
        expect(html).toContain('lang="pi"');
        expect(html).toContain('lang="en"');
        await popup.close();
        await waitIdle(c.page);
        expect(await c.page.$eval(STATUS, (e) => e.textContent)).toBe('');
        expect(c.downloads.started()).toBe(0);
        noErrors(c);
      });
    });

    it('PDF honours the chapter range: Dhātukathā mula From=1 To=1 contains "1. Paṭhamanayo" and not "2. Dutiyanayo"', async () => {
      const ch = chaptersOf(workById('dhatukatha'), 'mula');
      await withSite(async (c) => {
        await prepare(c.page, 'dhatukatha', ['mula']);
        await c.page.select('#export-lang', 'pali+en');
        await c.page.select('#export-from', '1');
        await c.page.select('#export-to', '1');
        const ctx = c.page.browserContext();
        const [target] = await Promise.all([ctx.waitForTarget((t) => t.url().startsWith('blob:'), { timeout: 60000 }), c.page.click('#export-btn-pdf')]);
        const popup = (await target.page())!;
        await popup.waitForFunction(() => document.readyState === 'complete');
        const html = await popup.content();
        expect(html).toContain(ch[1]!.text);
        expect(html).not.toContain(ch[2]!.text);
        expect(html).not.toContain(ch[0]!.text);
        await popup.close();
        noErrors(c);
      });
    });

    it('when the pop-up is blocked the app downloads a .html file instead and alerts the translated message', async () => {
      const s = await openSite(launched.browser, {});
      const downloads = await captureDownloads(launched, s.page);
      try {
        const dialogs: string[] = [];
        s.page.on('dialog', (d) => {
          dialogs.push(d.message());
          void d.accept();
        });
        await s.page.evaluate(() => {
          // Simulate a pop-up blocker (observation setup only; the app logic is exercised by real clicks).
          (window as unknown as { open: () => null }).open = () => null;
        });
        await prepare(s.page, 'puggalapannatti', ['mula']);
        await s.page.click('#export-btn-pdf');
        const dl = await downloads.wait();
        expect(dl.filename).toBe('puggalapaatti_mla_root_text.html');
        expect(dl.bytes.length).toBeGreaterThan(100_000);
        expect(dl.bytes.subarray(0, 100).toString('utf8').toLowerCase()).toContain('<!doctype html');
        expect(dialogs).toEqual([
          'Pop-up blocked. The HTML file has been downloaded — open it in your browser and press Ctrl+P (or ⌘+P) to save as PDF.',
        ]);
        expect(s.pageErrors).toEqual([]);
        expect(s.consoleErrors).toEqual([]);
      } finally {
        await downloads.stop();
        await s.dispose();
      }
    });
  });

  describe('validation and failure states', () => {
    it('no part checked: both buttons only show "Select at least one part." — nothing is downloaded and no window opens', async () => {
      await withSite(async (c) => {
        await prepare(c.page, 'puggalapannatti', []);
        const before = (await c.page.browserContext().pages()).length;
        await c.page.click('#export-btn-epub');
        await c.page.waitForFunction(() => document.querySelector('#export-panel-body > div:last-child')?.textContent === 'Select at least one part.');
        await c.page.click('#export-btn-pdf');
        expect(await c.page.$eval(STATUS, (e) => e.textContent)).toBe('Select at least one part.');
        expect(await c.page.$eval('#export-btn-epub', (e) => (e as HTMLButtonElement).disabled)).toBe(false);
        expect(await c.page.$eval('#export-btn-pdf', (e) => (e as HTMLButtonElement).disabled)).toBe(false);
        await new Promise((r) => setTimeout(r, 800));
        expect(c.downloads.started()).toBe(0);
        expect((await c.page.browserContext().pages()).length).toBe(before);
        noErrors(c);
      });
    });

    it('a failing data request shows "Export failed. See console.", re-enables the buttons and downloads nothing', async () => {
      const s = await openSite(launched.browser, {});
      const downloads = await captureDownloads(launched, s.page);
      try {
        await prepare(s.page, 'puggalapannatti', ['mula']);
        await s.page.setRequestInterception(true);
        s.page.on('request', (req) => {
          if (req.url().includes('/data/works/puggalapannatti/')) void req.abort('failed');
          else void req.continue();
        });
        await s.page.click('#export-btn-epub');
        await s.page.waitForFunction(() => document.querySelector('#export-panel-body > div:last-child')?.textContent === 'Export failed. See console.');
        await waitIdle(s.page);
        expect(downloads.started()).toBe(0);
        expect(s.httpErrors.some((e) => e.startsWith('failed') && e.includes('/data/works/puggalapannatti/'))).toBe(true);
      } finally {
        await downloads.stop();
        await s.dispose();
      }
    });
  });

  describe('Full collection export', () => {
    it('Full Collection + "Portuguese only": EPUB is downloaded as "Abhidhamma_Colecao_Completa.epub" with a valid zip signature and mimetype', async () => {
      await withSite(async (c) => {
        await openPanel(c.page, 'export');
        await c.page.select('#export-lang', 'pt');
        await c.page.click('#export-btn-epub');
        await c.page.waitForFunction(
          () => (document.getElementById('export-btn-epub') as HTMLButtonElement).disabled === true,
          { polling: 'raf', timeout: 30000 },
        );
        const dl = await c.downloads.wait(280000);
        expect(dl.filename).toBe('Abhidhamma_Colecao_Completa.epub');
        expect(dl.bytes.length).toBeGreaterThan(1_000_000);
        expect([...dl.bytes.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
        const zip = readZip(dl.bytes);
        expect(entryText(zip, 'mimetype')).toBe('application/epub+zip');
        expect([...zip.keys()].filter((k) => k.endsWith('.xhtml')).length).toBeGreaterThan(40);
        await waitIdle(c.page);
        expect(await c.page.$eval(STATUS, (e) => e.textContent)).toBe('');
        noErrors(c);
      });
    }, 300000);
  });

  describe('Viewport', () => {
    for (const [name, vp] of [
      ['PHONE 375px', PHONE],
      ['DESKTOP 1280px', DESKTOP],
    ] as const) {
      it(`${name}: Export panel (work with chapter range visible) does not overflow horizontally`, async () => {
        await withSite(
          async (c) => {
            await prepare(c.page, 'kathavatthu', ['mula']);
            expect(await isDisplayed(c.page, '#export-chapters')).toBe(true);
            expect(await c.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
            expect(await overflowingDescendants(c.page, '#panel-export')).toEqual([]);
            noErrors(c);
          },
          { viewport: vp },
        );
      });
    }
  });
});

// ═════════════════════════════════ DEBATE ═════════════════════════════════

const EN = {
  open: '💬 Debate',
  close: '❌ Close Debate',
  title: 'Abhidhammika Interlocutor',
  subtitle: 'Select a scenario from the Canonical Debate Simulator.',
  selectDefault: '-- Choose a scenario --',
  submit: 'Submit Argument',
  analyzing: 'Analyzing Logic…',
};
const VERDICT_EN: Record<string, string> = {
  puggala_vada: 'Paṭiññāvirodho (Contradicting the Proposition)',
  kāla_vada: 'Paṭiññāvirodho (Contradicting the Proposition)',
  sassata_vada: 'Apasiddhantaraṃ (Deviation from Doctrine)',
  ekacca_sassata_vada: 'Apasiddhantaraṃ (Deviation from Doctrine)',
  amara_vikkhepa_vada: 'Vikkhepo (Evasion) / Appaṭibhā (Inability to reply)',
  adhicca_samuppanna_vada: 'Paṭiññāvirodho (Contradicting the Proposition)',
  vipaka_citta: 'Asambandhatthaṃ (The Incoherent)',
};
const BTN = '#btn-toggle-interlocutor';
const BOX = '#interlocutor-container';

async function openDebate(page: Page): Promise<void> {
  await page.click(BTN);
  await page.waitForFunction(() => document.querySelector('#interlocutor-container .interlocutor-panel') !== null);
}
const btnText = (page: Page): Promise<string | null> => page.$eval(BTN, (e) => e.textContent);
const ariaExpanded = (page: Page): Promise<string | null> => page.$eval(BTN, (e) => e.getAttribute('aria-expanded'));
const boxDisplay = (page: Page): Promise<string> => page.$eval(BOX, (e) => (e as HTMLElement).style.display);

describe('Debate (Interlocutor)', () => {
  describe('open / close', () => {
    it('initial state: closed ("💬 Debate"), aria-expanded=false, container hidden and empty, module not downloaded yet', async () => {
      await withSite(async (c) => {
        expect(await btnText(c.page)).toBe(EN.open);
        expect(await ariaExpanded(c.page)).toBe('false');
        expect(await boxDisplay(c.page)).toBe('none');
        expect(await c.page.$eval(BOX, (e) => e.children.length)).toBe(0);
        expect(await c.page.$eval(BTN, (e) => e.getAttribute('aria-label'))).toBe('Toggle Canonical Debate');
        const loaded = await c.page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.includes('ai-feature/ui.js')));
        expect(loaded).toEqual([]);
        noErrors(c);
      });
    });

    it('first click lazy-loads js/ai-feature/ui.js, shows the container, label "❌ Close Debate", aria-expanded=true', async () => {
      await withSite(async (c) => {
        await c.page.click(BTN);
        await c.page.waitForFunction(() => document.getElementById('btn-toggle-interlocutor')?.getAttribute('aria-expanded') === 'true');
        expect(await btnText(c.page)).toBe(EN.close);
        expect(await boxDisplay(c.page)).toBe('block');
        expect(await c.page.$eval(BOX, (e) => getComputedStyle(e).display)).toBe('block');
        const loaded = await c.page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.includes('ai-feature/ui.js')));
        expect(loaded.length).toBe(1);
        expect(await c.page.$eval(`${BOX} h2`, (e) => e.textContent)).toBe(EN.title);
        noErrors(c);
      });
    });

    it('second click closes: label back to "💬 Debate", aria-expanded=false, container display none', async () => {
      await withSite(async (c) => {
        await openDebate(c.page);
        await c.page.click(BTN);
        await c.page.waitForFunction(() => document.getElementById('btn-toggle-interlocutor')?.getAttribute('aria-expanded') === 'false');
        expect(await btnText(c.page)).toBe(EN.open);
        expect(await boxDisplay(c.page)).toBe('none');
        expect(await c.page.$eval(BOX, (e) => getComputedStyle(e).display)).toBe('none');
        noErrors(c);
      });
    });

    it('reopening does not reload the module and keeps the panel state (selected scenario survives a close/open cycle)', async () => {
      await withSite(async (c) => {
        await openDebate(c.page);
        await c.page.select('#scenario-select', 'sassata_vada');
        await c.page.click(BTN);
        await c.page.waitForFunction(() => document.getElementById('interlocutor-container')!.style.display === 'none');
        await c.page.click(BTN);
        await c.page.waitForFunction(() => document.getElementById('interlocutor-container')!.style.display === 'block');
        expect(await c.page.$eval('#scenario-select', (e) => (e as HTMLSelectElement).value)).toBe('sassata_vada');
        expect(await c.page.$$eval(`${BOX} .interlocutor-panel`, (e) => e.length)).toBe(1);
        const loaded = await c.page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.includes('ai-feature/ui.js')));
        expect(loaded.length).toBe(1);
      });
    });
  });

  describe('language of the interface', () => {
    for (const [lang, open, close, aria, title, def] of [
      ['pt', '💬 Debate', '❌ Fechar Debate', 'Alternar Simulador de Debate Canônico', 'Simulador de Debate Abhidhamma', '-- Escolha um cenário --'],
      ['es', '💬 Debate', '❌ Cerrar Debate', 'Alternar Simulador de Debate Canónico', 'Simulador de Debate Abhidhamma', '-- Elige un escenario --'],
    ] as const) {
      it(`${lang}: while closed the aria-label is translated; while open the button label and the panel (title, default option, scenario titles) switch language`, async () => {
        await withSite(async (c) => {
          await setLang(c.page, lang);
          expect(await btnText(c.page)).toBe(open);
          expect(await c.page.$eval(BTN, (e) => e.getAttribute('aria-label'))).toBe(aria);
          await openDebate(c.page);
          expect(await btnText(c.page)).toBe(close);
          expect(await c.page.$eval(`${BOX} h2`, (e) => e.textContent)).toBe(title);
          const opts = await selectOptions(c.page, '#scenario-select');
          expect(opts[0]).toEqual({ value: '', text: def, disabled: true });
          expect(opts.slice(1).map((o) => o.text)).toEqual(CanonicalScenarios.map((s) => `${s.source}: ${s.title[lang]}`));
          noErrors(c);
        });
      });
    }

    it('switching language while the debate is OPEN updates the button to the translated "close" label and re-renders the panel in the new language', async () => {
      await withSite(async (c) => {
        await openDebate(c.page);
        expect(await btnText(c.page)).toBe(EN.close);
        await setLang(c.page, 'pt');
        await c.page.waitForFunction(() => document.getElementById('btn-toggle-interlocutor')?.textContent === '❌ Fechar Debate');
        await c.page.waitForFunction(() => document.querySelector('#interlocutor-container h2')?.textContent === 'Simulador de Debate Abhidhamma');
        expect(await ariaExpanded(c.page)).toBe('true');
        expect(await boxDisplay(c.page)).toBe('block');
        noErrors(c);
      });
    });
  });

  describe('scenario list and selection', () => {
    it('panel renders title, subtitle, label, a disabled default option plus all 7 canonical scenarios ("source: title"), submit disabled and claim/refutation hidden', async () => {
      expect(CanonicalScenarios.map((s) => s.id)).toEqual([
        'puggala_vada',
        'kāla_vada',
        'sassata_vada',
        'ekacca_sassata_vada',
        'amara_vikkhepa_vada',
        'adhicca_samuppanna_vada',
        'vipaka_citta',
      ]);
      await withSite(async (c) => {
        await openDebate(c.page);
        expect(await c.page.$eval(`${BOX} h2`, (e) => e.textContent)).toBe(EN.title);
        expect(await c.page.$eval(`${BOX} .interlocutor-panel > p`, (e) => e.textContent?.trim())).toBe(EN.subtitle);
        expect(await c.page.$eval('label[for="scenario-select"]', (e) => e.textContent)).toBe('Select a scenario:');
        const opts = await selectOptions(c.page, '#scenario-select');
        expect(opts[0]).toEqual({ value: '', text: EN.selectDefault, disabled: true });
        expect(opts.slice(1)).toEqual(CanonicalScenarios.map((s) => ({ value: s.id, text: `${s.source}: ${s.title.en}`, disabled: false })));
        expect(await c.page.$eval('#scenario-select', (e) => (e as HTMLSelectElement).value)).toBe('');
        expect(await c.page.$eval('#interlocutor-submit', (e) => [(e as HTMLButtonElement).disabled, e.textContent?.trim()])).toEqual([true, EN.submit]);
        expect(await isDisplayed(c.page, '#claim-display')).toBe(false);
        expect(await isDisplayed(c.page, '#refutation-display')).toBe(false);
        noErrors(c);
      });
    });

    for (const sc of CanonicalScenarios) {
      it(`scenario "${sc.id}": selecting shows the quoted English claim and enables submit`, async () => {
        await withSite(async (c) => {
          await openDebate(c.page);
          await c.page.select('#scenario-select', sc.id);
          await c.page.waitForFunction(() => getComputedStyle(document.getElementById('claim-display')!).display !== 'none');
          expect(await c.page.$eval('#claim-text', (e) => e.textContent)).toBe(`"${sc.claimText.en}"`);
          expect(await c.page.$eval('#interlocutor-submit', (e) => (e as HTMLButtonElement).disabled)).toBe(false);
          expect(await isDisplayed(c.page, '#refutation-display')).toBe(false);
          noErrors(c);
        });
      });
    }

    it('claim text follows the UI language (PT) when a scenario is selected', async () => {
      const sc = CanonicalScenarios[0]!;
      await withSite(async (c) => {
        await setLang(c.page, 'pt');
        await openDebate(c.page);
        await c.page.select('#scenario-select', sc.id);
        await c.page.waitForFunction(() => getComputedStyle(document.getElementById('claim-display')!).display !== 'none');
        expect(await c.page.$eval('#claim-text', (e) => e.textContent)).toBe(`"${sc.claimText.pt}"`);
      });
    });
  });

  describe('submission, refutation and the interlocutor-submit event', () => {
    for (const sc of CanonicalScenarios) {
      it(`scenario "${sc.id}": submit -> analysing state -> verdict "${VERDICT_EN[sc.id]}" with context, meta-logic, paradox and syllogism`, async () => {
        await withSite(async (c) => {
          const logs: Array<{ text: string; detail: unknown }> = [];
          c.page.on('console', async (m) => {
            if (m.type() === 'log' && m.text().startsWith('[Interlocutor Event Caught by App]')) {
              const args = m.args();
              logs.push({ text: m.text(), detail: args[1] ? await args[1].jsonValue() : null });
            }
          });
          await openDebate(c.page);
          await c.page.select('#scenario-select', sc.id);
          await c.page.click('#interlocutor-submit');
          // transient feedback state
          expect(await c.page.$eval('#interlocutor-submit', (e) => [e.textContent?.trim(), (e as HTMLButtonElement).disabled])).toEqual([EN.analyzing, true]);
          expect(await isDisplayed(c.page, '#refutation-display')).toBe(false);
          await c.page.waitForFunction(() => getComputedStyle(document.getElementById('refutation-display')!).display !== 'none', { timeout: 10000 });

          expect(await c.page.$eval('#refutation-verdict', (e) => e.textContent)).toBe(VERDICT_EN[sc.id]);
          const history = await c.page.$eval('#refutation-history', (e) => (e as HTMLElement).innerText);
          expect(history).toContain(`Opponent School: ${sc.opponentSchool!.en}`);
          expect(history).toContain(sc.commentaryContext!.en);
          expect(await c.page.$eval('#refutation-metalogic', (e) => e.textContent)).toBe(sc.metaLogic!.en);
          const paradox = await c.page.$eval('#refutation-paradox', (e) => e.textContent ?? '');
          expect(paradox.length).toBeGreaterThan(20);
          expect(paradox).not.toContain('Pending heuristic evaluation');
          const logic = await c.page.$eval('#refutation-logic', (e) => (e as HTMLElement).innerText);
          expect(logic).not.toContain('Pending formal syllogism');
          expect(logic).toMatch(/Paṭiññā|Anuloma/);
          expect(logic.length).toBeGreaterThan(60);
          expect(await c.page.$eval('#interlocutor-submit', (e) => [e.textContent?.trim(), (e as HTMLButtonElement).disabled])).toEqual([EN.submit, false]);
          // pedagogical block is hidden until requested
          expect(await isDisplayed(c.page, '#pedagogical-display')).toBe(false);
          expect(await isDisplayed(c.page, '#btn-elaborate')).toBe(true);

          // event observed by the app's own listener (console.log with the CustomEvent detail)
          for (let i = 0; i < 100 && logs.length === 0; i++) await new Promise((r) => setTimeout(r, 50));
          expect(logs.length).toBe(1);
          expect(logs[0]!.detail).toEqual({ claim: sc.claimText.en, scenarioId: sc.id });
          noErrors(c);
        });
      });
    }

    it('the event is a bubbling CustomEvent "interlocutor-submit" with detail {claim, scenarioId} (observed by a passive document listener)', async () => {
      const sc = CanonicalScenarios[4]!;
      await withSite(async (c) => {
        await openDebate(c.page);
        await c.page.evaluate(() => {
          (window as unknown as { __ev: unknown[] }).__ev = [];
          document.addEventListener('interlocutor-submit', (e) => {
            const ce = e as CustomEvent;
            (window as unknown as { __ev: unknown[] }).__ev.push({ detail: ce.detail, bubbles: ce.bubbles, type: ce.type });
          });
        });
        await c.page.select('#scenario-select', sc.id);
        await c.page.click('#interlocutor-submit');
        await c.page.waitForFunction(() => getComputedStyle(document.getElementById('refutation-display')!).display !== 'none', { timeout: 10000 });
        const ev = await c.page.evaluate(() => (window as unknown as { __ev: unknown[] }).__ev);
        expect(ev).toEqual([{ detail: { claim: sc.claimText.en, scenarioId: sc.id }, bubbles: true, type: 'interlocutor-submit' }]);
      });
    });

    it('submit in PT: analysing label "Analisando lógica…", verdict and claim in Portuguese, event claim in Portuguese', async () => {
      const sc = CanonicalScenarios[0]!;
      await withSite(async (c) => {
        await setLang(c.page, 'pt');
        await openDebate(c.page);
        await c.page.select('#scenario-select', sc.id);
        await c.page.click('#interlocutor-submit');
        expect(await c.page.$eval('#interlocutor-submit', (e) => e.textContent?.trim())).toBe('Analisando lógica…');
        await c.page.waitForFunction(() => getComputedStyle(document.getElementById('refutation-display')!).display !== 'none', { timeout: 10000 });
        expect(await c.page.$eval('#refutation-verdict', (e) => e.textContent)).toBe('Paṭiññāvirodho (Contradição à Proposição)');
        expect(await c.page.$eval('#interlocutor-submit', (e) => e.textContent?.trim())).toBe('Enviar Argumento');
        expect(await c.page.$eval('#refutation-metalogic', (e) => e.textContent)).toBe(sc.metaLogic!.pt);
        noErrors(c);
      });
    });

    it('with no scenario chosen the submit button is disabled: clicking it does nothing (no refutation, no event)', async () => {
      await withSite(async (c) => {
        await openDebate(c.page);
        await c.page.evaluate(() => {
          (window as unknown as { __n: number }).__n = 0;
          document.addEventListener('interlocutor-submit', () => ((window as unknown as { __n: number }).__n += 1));
        });
        await c.page.click('#interlocutor-submit');
        await new Promise((r) => setTimeout(r, 1300));
        expect(await isDisplayed(c.page, '#refutation-display')).toBe(false);
        expect(await c.page.evaluate(() => (window as unknown as { __n: number }).__n)).toBe(0);
      });
    });

    it('"Elaborate" reveals the pedagogical analogy/breakdown (non-placeholder) and hides itself', async () => {
      await withSite(async (c) => {
        await openDebate(c.page);
        await c.page.select('#scenario-select', 'puggala_vada');
        await c.page.click('#interlocutor-submit');
        await c.page.waitForFunction(() => getComputedStyle(document.getElementById('refutation-display')!).display !== 'none', { timeout: 10000 });
        await c.page.click('#btn-elaborate');
        expect(await isDisplayed(c.page, '#pedagogical-display')).toBe(true);
        expect(await isDisplayed(c.page, '#btn-elaborate')).toBe(false);
        const analogy = await c.page.$eval('#pedagogical-analogy', (e) => e.textContent ?? '');
        expect(analogy.length).toBeGreaterThan(30);
        expect(analogy).not.toBe('N/A');
        const breakdown = await c.page.$eval('#pedagogical-breakdown', (e) => e.textContent ?? '');
        expect(breakdown).not.toBe('N/A');
        expect(breakdown.length).toBeGreaterThan(30);
        noErrors(c);
      });
    });

    it('choosing another scenario after a result hides the refutation and pedagogical block and restores the submit label', async () => {
      await withSite(async (c) => {
        await openDebate(c.page);
        await c.page.select('#scenario-select', 'puggala_vada');
        await c.page.click('#interlocutor-submit');
        await c.page.waitForFunction(() => getComputedStyle(document.getElementById('refutation-display')!).display !== 'none', { timeout: 10000 });
        await c.page.click('#btn-elaborate');
        await c.page.select('#scenario-select', 'vipaka_citta');
        expect(await isDisplayed(c.page, '#refutation-display')).toBe(false);
        expect(await isDisplayed(c.page, '#pedagogical-display')).toBe(false);
        expect(await isDisplayed(c.page, '#btn-elaborate')).toBe(true);
        expect(await c.page.$eval('#claim-text', (e) => e.textContent)).toBe(`"${CanonicalScenarios[6]!.claimText.en}"`);
        expect(await c.page.$eval('#interlocutor-submit', (e) => [e.textContent?.trim(), (e as HTMLButtonElement).disabled])).toEqual([EN.submit, false]);
      });
    });

    it('changing scenario while analysing cancels the pending answer: the old verdict never appears and submit is usable again', async () => {
      await withSite(async (c) => {
        await openDebate(c.page);
        await c.page.select('#scenario-select', 'puggala_vada');
        await c.page.click('#interlocutor-submit');
        await c.page.select('#scenario-select', 'sassata_vada');
        await new Promise((r) => setTimeout(r, 1500));
        expect(await isDisplayed(c.page, '#refutation-display')).toBe(false);
        expect(await c.page.$eval('#refutation-verdict', (e) => e.textContent)).toBe('');
        expect(await c.page.$eval('#interlocutor-submit', (e) => [e.textContent?.trim(), (e as HTMLButtonElement).disabled])).toEqual([EN.submit, false]);
        noErrors(c);
      });
    });
  });

  describe('Viewport', () => {
    for (const [name, vp] of [
      ['PHONE 375px', PHONE],
      ['DESKTOP 1280px', DESKTOP],
    ] as const) {
      it(`${name}: open debate panel and toggle button stay inside the viewport, no horizontal document overflow (also with a result displayed)`, async () => {
        await withSite(
          async (c) => {
            await openDebate(c.page);
            const check = async (): Promise<void> => {
              const r = await c.page.evaluate(() => {
                const box = document.getElementById('interlocutor-container')!.getBoundingClientRect();
                const btn = document.getElementById('btn-toggle-interlocutor')!.getBoundingClientRect();
                return {
                  box: { l: box.left, r: box.right, t: box.top, b: box.bottom },
                  btn: { l: btn.left, r: btn.right, t: btn.top, b: btn.bottom },
                  iw: window.innerWidth,
                  ih: window.innerHeight,
                  sw: document.documentElement.scrollWidth,
                  boxScrollW: document.getElementById('interlocutor-container')!.scrollWidth,
                  boxClientW: document.getElementById('interlocutor-container')!.clientWidth,
                };
              });
              expect(r.box.l).toBeGreaterThanOrEqual(0);
              expect(r.box.t).toBeGreaterThanOrEqual(0);
              expect(r.box.r).toBeLessThanOrEqual(r.iw);
              expect(r.box.b).toBeLessThanOrEqual(r.ih);
              expect(r.btn.l).toBeGreaterThanOrEqual(0);
              expect(r.btn.r).toBeLessThanOrEqual(r.iw);
              expect(r.btn.b).toBeLessThanOrEqual(r.ih);
              expect(r.sw).toBeLessThanOrEqual(r.iw);
              expect(r.boxScrollW).toBeLessThanOrEqual(r.boxClientW);
            };
            await check();
            await c.page.select('#scenario-select', 'sassata_vada');
            await c.page.click('#interlocutor-submit');
            await c.page.waitForFunction(() => getComputedStyle(document.getElementById('refutation-display')!).display !== 'none', { timeout: 10000 });
            await c.page.click('#btn-elaborate');
            await check();
            noErrors(c);
          },
          { viewport: vp },
        );
      });
    }
  });
});
