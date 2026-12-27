import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from 'puppeteer';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
import { t } from '../../src/i18n.js';

/**
 * E2E: Dictionary panel (#panel-dictionary) and global Search panel (#panel-search).
 *
 * Expected values come from the SOURCE DATA on disk (data/dictionary/*.json,
 * data/works/**) and from literals taken from src/i18n.ts, never from a
 * previous run of the UI.
 */

const ROOT = join(__dirname, '..', '..');
const readJson = <T>(rel: string): T => JSON.parse(readFileSync(join(ROOT, rel), 'utf8')) as T;

// ───────────────────────── Source-data models ─────────────────────────

interface Sense {
  id: string;
  en: string;
  pt: string;
  es: string;
  pos?: string;
}
interface CoreEntry {
  h: string;
  freq: number;
  pct: number;
  senses: Sense[];
}
interface CommonEntry {
  h: string;
  pos?: string;
  en: string;
  pt: string;
  es: string;
  freq?: number;
}
interface Hit {
  workId: string;
  partKey: string;
  chunk: number;
  segId: number;
  snippet: string;
}

const core = readJson<{ entries: CoreEntry[] }>('data/dictionary/pali_core.json').entries;
const common = readJson<{ entries: CommonEntry[] }>('data/dictionary/common_pali.json').entries;
const altForms = (h: string): string[] => h.split('/').map((s) => s.trim().toLowerCase());
const coreHeads = new Set<string>();
for (const e of core) {
  coreHeads.add(e.h.toLowerCase());
  for (const a of altForms(e.h)) coreHeads.add(a);
}
const commonOnly = common.filter((e) => !altForms(e.h).some((f) => coreHeads.has(f)));
const coreByH = (h: string): CoreEntry => {
  const e = core.find((x) => x.h.toLowerCase() === h);
  if (!e) throw new Error(`core entry not found: ${h}`);
  return e;
};

/** Independent re-statement of the documented listing rules (prefix match, exact first, freq desc, caps 60/40). */
function expectedDictHeadwords(query: string, resolvedHeadword: string | null): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (h: string): void => {
    const k = h.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    out.push(h);
  };
  if (resolvedHeadword) push(resolvedHeadword);
  core
    .filter((e) => e.h.toLowerCase().startsWith(query))
    .sort((a, b) => {
      const ax = a.h.toLowerCase() === query ? 1 : 0;
      const bx = b.h.toLowerCase() === query ? 1 : 0;
      if (ax !== bx) return bx - ax;
      return b.freq - a.freq;
    })
    .slice(0, 60)
    .forEach((e) => push(e.h));
  commonOnly
    .filter((e) => altForms(e.h).some((f) => f.startsWith(query)))
    .sort((a, b) => (b.freq ?? 0) - (a.freq ?? 0))
    .slice(0, 40)
    .forEach((e) => push(e.h));
  return out;
}

// Search. The expected hits come from the texts themselves, not from the index files.
interface Doc { hit: Hit; lower: string; folded: string }
const foldText = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '');
let docs: Doc[] | null = null;
function allDocs(): Doc[] {
  if (docs) return docs;
  docs = [];
  const manifest = readJson<{ groups: Record<string, Array<{ id: string; parts: Record<string, { files: string[] }> }>> }>('data/manifest.json');
  const plain = (s?: string): string => (s ?? '').replace(/<[^>]*>/g, '').normalize('NFC').replace(/\s+/g, ' ').trim();
  for (const work of Object.values(manifest.groups).flat()) {
    for (const [partKey, part] of Object.entries(work.parts)) {
      part.files.forEach((file, chunk) => {
        for (const seg of readJson<Array<{ id: number; pali: string; en: string; pt: string; es: string }>>(`data/works/${work.id}/${file}`)) {
          const texts = [seg.pali, seg.pt, seg.en, seg.es].map(plain);
          const snippet = [...(texts.find(Boolean) ?? '')].slice(0, 90).join('');
          if (!snippet) continue;
          const lower = texts.join(' ').toLowerCase();
          docs!.push({ hit: { workId: work.id, partKey, chunk, segId: seg.id, snippet }, lower, folded: foldText(lower) });
        }
      });
    }
  }
  return docs;
}

const searched = new Map<string, { hits: Hit[]; total: number }>();
/** Every word must be there (or, failing that, as many as possible); exact words first, then without diacritics, then beginnings. */
function expectedResults(query: string): { hits: Hit[]; total: number } {
  const known = searched.get(query);
  if (known) return known;
  const words = [...new Set(query.trim().normalize('NFC').toLowerCase().split(/\s+/))];
  const found: Array<{ hit: Hit; words: number; rank: number }> = [];
  for (const { hit, lower, folded } of allDocs()) {
    const ranks: number[] = [];
    for (const word of words) {
      const bare = foldText(word);
      if (!folded.includes(bare)) continue;
      let best = 4;
      for (const w of lower.match(/\p{L}{2,}/gu) ?? []) {
        const b = foldText(w);
        best = Math.min(best, w === word ? 0 : b === bare ? 1 : w.startsWith(word) ? 2 : b.startsWith(bare) ? 3 : 4);
      }
      if (best < 4) ranks.push(best);
    }
    if (ranks.length) found.push({ hit, words: ranks.length, rank: ranks.reduce((a, b) => a + b, 0) });
  }
  const complete = found.filter((f) => f.words === words.length);
  const ranked = (complete.length ? complete : found).sort((a, b) => b.words - a.words || a.rank - b.rank);
  const results = { hits: ranked.slice(0, 50).map((f) => f.hit), total: ranked.length };
  searched.set(query, results);
  return results;
}
const workTitle = (id: string): string =>
  Object.values(readJson<{ groups: Record<string, Array<{ id: string; title: string }>> }>('data/manifest.json').groups)
    .flat()
    .find((w) => w.id === id)!.title;
const partLabel = (partKey: string): string => t(`part_${partKey}`, 'en');
const expectedSearch = (query: string): Hit[] => expectedResults(query).hits;

// ───────────────────────── i18n literals (src/i18n.ts) ─────────────────────────

const MSG = {
  en: { type: 'Type to search.', none: 'No results found.', loading: 'Loading…' },
  pt: { type: 'Digite para pesquisar.', none: 'Nenhum resultado encontrado.', loading: 'Carregando…' },
  es: { type: 'Escribe para buscar.', none: 'No se encontraron resultados.', loading: 'Cargando…' },
} as const;

// ───────────────────────── Page helpers ─────────────────────────

async function openPanel(page: Page, panel: string): Promise<void> {
  await page.click(`.rail-btn[data-panel="${panel}"]`);
  await page.waitForFunction((id) => document.getElementById(id)?.classList.contains('active') === true, {}, `panel-${panel}`);
}

async function setLang(page: Page, lang: 'en' | 'pt' | 'es'): Promise<void> {
  await openPanel(page, 'settings');
  await page.select('#setting-lang', lang);
  await page.waitForFunction((l) => document.documentElement.lang === l, {}, lang);
}

async function clearInput(page: Page, selector: string): Promise<void> {
  await page.click(selector, { count: 3 });
  await page.keyboard.press('Backspace');
}

async function typeDict(page: Page, text: string): Promise<void> {
  await clearInput(page, '#dict-search');
  if (text) await page.type('#dict-search', text);
}

async function dictHeadwords(page: Page): Promise<string[]> {
  return page.$$eval('#dict-results .dict-entry .headword', (els) =>
    els.map((e) => (e.firstChild?.textContent ?? '').trim()),
  );
}

async function waitDictHint(page: Page, text: string): Promise<void> {
  await page.waitForFunction(
    (tx) => document.querySelector('#dict-results .dict-hint')?.textContent === tx,
    {},
    text,
  );
}

async function waitDictFirst(page: Page, headword: string): Promise<void> {
  await page.waitForFunction(
    (h) => {
      const el = document.querySelector('#dict-results .dict-entry .headword');
      return (el?.firstChild?.textContent ?? '').trim() === h;
    },
    {},
    headword,
  );
}

async function searchSnippets(page: Page): Promise<string[]> {
  return page.$$eval('#search-results .side-item', (els) => els.map((e) => e.firstChild?.textContent ?? ''));
}

async function waitSearchDone(page: Page): Promise<void> {
  // Settled = hits are listed, or the explicit "no results" message is shown.
  // (The pre-typing "Type to search." state must NOT count: the 250ms debounce has not fired yet.)
  await page.waitForFunction(() => {
    const root = document.getElementById('search-results');
    if (!root) return false;
    if (root.querySelector('.side-item')) return true;
    const p = root.querySelector('.side-empty');
    return Boolean(p) && ['No results found.', 'Nenhum resultado encontrado.', 'No se encontraron resultados.'].includes(p!.textContent ?? '');
  });
}

async function typeSearch(page: Page, text: string): Promise<void> {
  await clearInput(page, '#search-input');
  if (text) await page.type('#search-input', text);
}

function noErrors(s: PageSession): void {
  expect(s.pageErrors).toEqual([]);
  expect(s.consoleErrors).toEqual([]);
  expect(s.httpErrors).toEqual([]);
}

/** Elements (visible) inside `rootSelector` whose right edge is past the viewport. */
async function overflowingDescendants(page: Page, rootSelector: string): Promise<string[]> {
  return page.evaluate((sel) => {
    const root = document.querySelector(sel);
    if (!root) return ['<root missing>'];
    const bad: string[] = [];
    for (const el of Array.from(root.querySelectorAll('*'))) {
      const r = (el as HTMLElement).getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.right > window.innerWidth + 1) bad.push(`${el.tagName}.${(el as HTMLElement).className} right=${r.right}`);
    }
    return bad;
  }, rootSelector);
}

// ───────────────────────── Suite ─────────────────────────

let launched: LaunchedBrowser;
beforeAll(async () => {
  await assertSiteServed();
  launched = await launchBrowser();
});
afterAll(async () => {
  await launched?.close();
});

async function withSite(
  fn: (s: PageSession) => Promise<void>,
  opts: { viewport?: Viewport; hash?: string; waitForTree?: boolean } = {},
): Promise<void> {
  const s = await openSite(launched.browser, opts);
  try {
    await fn(s);
  } finally {
    await s.dispose();
  }
}

describe('Dictionary panel', () => {
  describe('initial state and known terms', () => {
    it('opening the Dictionary rail button activates the panel and shows the "Type to search." hint', async () => {
      await withSite(async (s) => {
        await openPanel(s.page, 'dictionary');
        await waitDictHint(s.page, MSG.en.type);
        expect(await s.page.$$eval('#dict-results .dict-entry', (e) => e.length)).toBe(0);
        expect(await s.page.$eval('#dict-search', (e) => (e as HTMLInputElement).value)).toBe('');
        expect(await s.page.$eval('#dict-search', (e) => e.getAttribute('placeholder'))).toBe('Search a Pāli word…');
        expect(await s.page.$eval('.rail-btn[data-panel="dictionary"]', (e) => e.classList.contains('active'))).toBe(true);
        expect(await s.page.$eval('.rail-btn[data-panel="tipitaka"]', (e) => e.classList.contains('active'))).toBe(false);
        noErrors(s);
      });
    });

    it('"citta": lists exactly the headwords the dictionary data prescribes, citta first, with badge "9297× · 0.49%"', async () => {
      const entry = coreByH('citta');
      expect(entry.freq).toBe(9297);
      await withSite(async (s) => {
        await setLang(s.page, 'en');
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', 'citta');
        await waitDictFirst(s.page, 'citta');
        const expected = expectedDictHeadwords('citta', 'citta');
        expect(expected.length).toBeGreaterThan(10);
        await s.page.waitForFunction(
          (n) => document.querySelectorAll('#dict-results .dict-entry').length === n,
          {},
          expected.length,
        );
        expect(await dictHeadwords(s.page)).toEqual(expected);
        const badge = await s.page.$eval('#dict-results .dict-entry .headword .pos', (e) => e.textContent);
        expect(badge).toBe(`${entry.freq}× · ${entry.pct.toFixed(2)}%`);
        // Entry is the "core" renderer (has sense list), not the simple one.
        expect(await s.page.$eval('#dict-results .dict-entry', (e) => e.classList.contains('dict-entry-core'))).toBe(true);
        noErrors(s);
      });
    });

    it('"citta": first entry shows every sense gloss in English, with sense ids and POS from the data', async () => {
      const entry = coreByH('citta');
      await withSite(async (s) => {
        await setLang(s.page, 'en');
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', 'citta');
        await waitDictFirst(s.page, 'citta');
        const glosses = await s.page.$$eval('#dict-results .dict-entry:first-child .dict-sense .meaning', (e) =>
          e.map((x) => x.textContent),
        );
        expect(glosses).toEqual(entry.senses.map((x) => x.en));
        expect(glosses[0]).toBe('mind; heart');
        const ids = await s.page.$$eval('#dict-results .dict-entry:first-child .dict-sense-id', (e) =>
          e.map((x) => x.textContent),
        );
        expect(ids).toEqual(entry.senses.map((x) => x.id));
        const fields = await s.page.$$eval('#dict-results .dict-entry:first-child > .dict-field', (e) =>
          e.map((x) => x.textContent),
        );
        expect(fields).toContain('Occurrences in corpus: 9297');
        expect(fields).toContain('% of corpus: 0.49%');
      });
    });

    it('"kusala": first entry is kusala with the data-source English gloss of sense 1', async () => {
      const entry = coreByH('kusala');
      await withSite(async (s) => {
        await setLang(s.page, 'en');
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', 'kusala');
        await waitDictFirst(s.page, 'kusala');
        const first = await s.page.$eval('#dict-results .dict-entry .dict-sense .meaning', (e) => e.textContent);
        expect(first).toBe(entry.senses[0]!.en);
        expect(first).toBe(
          'healthy; beneficial; useful; good; wholesome; kammically profitable',
        );
        noErrors(s);
      });
    });

    it('common_pali.json is fully shadowed by pali_core.json: every rendered entry (e.g. for "ca") uses the core renderer', async () => {
      // Data fact that justifies the expectation: no common entry survives the core-headword filter.
      expect(commonOnly.length).toBe(0);
      await withSite(async (s) => {
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', 'ca');
        await waitDictFirst(s.page, 'ca');
        const flags = await s.page.$$eval('#dict-results .dict-entry', (els) => els.map((e) => e.classList.contains('dict-entry-core')));
        expect(flags.length).toBeGreaterThan(5);
        expect(flags.every((f) => f)).toBe(true);
        noErrors(s);
      });
    });
  });

  describe('inflected forms and normalization (behaviour of the code, not an ideal)', () => {
    it('inflected form "kusalānaṃ" (not a headword) resolves to the lemma kusala as the FIRST entry', async () => {
      expect(core.some((e) => e.h.toLowerCase() === 'kusalānaṃ')).toBe(false);
      await withSite(async (s) => {
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', 'kusalānaṃ');
        await waitDictFirst(s.page, 'kusala');
        expect((await dictHeadwords(s.page))[0]).toBe('kusala');
        noErrors(s);
      });
    });

    it('surface form "sammāsambuddhassa" resolves via the forms table to its target headword "sammāsambuddha" (data/dictionary/pali_core.json forms)', async () => {
      const forms = readJson<{ forms: Record<string, string> }>('data/dictionary/pali_core.json').forms;
      expect(forms['sammāsambuddhassa']).toBe('sammāsambuddha');
      expect(core.some((e) => e.h.toLowerCase() === 'sammāsambuddhassa')).toBe(false);
      await withSite(async (s) => {
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', 'sammāsambuddhassa');
        await waitDictFirst(s.page, 'sammāsambuddha');
        noErrors(s);
      });
    });

    it('upper-case input and surrounding spaces are normalised: "  KUSALA " behaves like "kusala"', async () => {
      await withSite(async (s) => {
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', '  KUSALA ');
        await waitDictFirst(s.page, 'kusala');
        const expected = expectedDictHeadwords('kusala', 'kusala');
        await s.page.waitForFunction(
          (n) => document.querySelectorAll('#dict-results .dict-entry').length === n,
          {},
          expected.length,
        );
        expect(await dictHeadwords(s.page)).toEqual(expected);
        // the hash query is the normalised (trimmed, lower-cased) query
        expect(await s.page.evaluate(() => location.hash)).toBe('#/dictionary?q=kusala');
      });
    });

    it('diacritic query "saṅkhāra" finds the entry; the decomposed (NFD) spelling is normalised to the same result', async () => {
      const entry = coreByH('saṅkhāra');
      await withSite(async (s) => {
        await setLang(s.page, 'en');
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', 'saṅkhāra');
        await waitDictFirst(s.page, 'saṅkhāra');
        const gloss = await s.page.$eval('#dict-results .dict-entry .dict-sense .meaning', (e) => e.textContent);
        expect(gloss).toBe(entry.senses[0]!.en);
        const nfc = await dictHeadwords(s.page);

        await typeDict(s.page, 'saṅkhāra'.normalize('NFD'));
        await waitDictFirst(s.page, 'saṅkhāra');
        expect(await dictHeadwords(s.page)).toEqual(nfc);
        noErrors(s);
      });
    });

    it('ASCII-only "sankhara" is NOT folded to "saṅkhāra": the dictionary does no diacritic folding and shows the empty state', async () => {
      // Source-data check that justifies the expectation: no headword/form equals or is prefixed by the ASCII spelling.
      expect(core.some((e) => e.h.toLowerCase().startsWith('sankhara'))).toBe(false);
      expect(commonOnly.some((e) => altForms(e.h).some((f) => f.startsWith('sankhara')))).toBe(false);
      await withSite(async (s) => {
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', 'sankhara');
        await waitDictHint(s.page, MSG.en.none);
        expect(await s.page.$$eval('#dict-results .dict-entry', (e) => e.length)).toBe(0);
        noErrors(s);
      });
    });

    it('single-letter query "a" lists prefix matches capped by the dictionary limits (60 core + up to 40 common) in the prescribed order', async () => {
      const expected = expectedDictHeadwords('a', null);
      expect(expected.length).toBeGreaterThanOrEqual(60);
      expect(expected.length).toBeLessThanOrEqual(100);
      await withSite(async (s) => {
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', 'a');
        await s.page.waitForFunction(
          (n) => document.querySelectorAll('#dict-results .dict-entry').length === n,
          {},
          expected.length,
        );
        expect(await dictHeadwords(s.page)).toEqual(expected);
        noErrors(s);
      });
    });

    it('punctuation in the query is stripped: "kusala," and "(kusala)" give the same first entry', async () => {
      await withSite(async (s) => {
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', 'kusala,');
        await waitDictFirst(s.page, 'kusala');
        const a = await dictHeadwords(s.page);
        await typeDict(s.page, '(kusala)');
        await waitDictFirst(s.page, 'kusala');
        expect(await dictHeadwords(s.page)).toEqual(a);
        // the URL keeps the cleaned query without punctuation
        expect(await s.page.evaluate(() => location.hash)).toBe('#/dictionary?q=kusala');
      });
    });
  });

  describe('empty state and clearing', () => {
    it('unknown term "qxzqxz" shows the translated empty state (EN) and zero entries', async () => {
      await withSite(async (s) => {
        await setLang(s.page, 'en');
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', 'qxzqxz');
        await waitDictHint(s.page, 'No results found.');
        expect(await s.page.$$eval('#dict-results .dict-entry', (e) => e.length)).toBe(0);
        noErrors(s);
      });
    });

    it('clearing the search after a hit restores the "Type to search." hint, removes all entries and drops ?q= from the URL', async () => {
      await withSite(async (s) => {
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', 'citta');
        await waitDictFirst(s.page, 'citta');
        expect(await s.page.evaluate(() => location.hash)).toBe('#/dictionary?q=citta');
        await clearInput(s.page, '#dict-search');
        await waitDictHint(s.page, MSG.en.type);
        expect(await s.page.$$eval('#dict-results .dict-entry', (e) => e.length)).toBe(0);
        expect(await s.page.evaluate(() => location.hash)).toBe('#/dictionary');
        noErrors(s);
      });
    });

    it('typing a hit after an empty-state replaces the hint with entries (no stale hint left)', async () => {
      await withSite(async (s) => {
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', 'qxzqxz');
        await waitDictHint(s.page, MSG.en.none);
        await typeDict(s.page, 'kusala');
        await waitDictFirst(s.page, 'kusala');
        expect(await s.page.$$eval('#dict-results .dict-hint', (e) => e.length)).toBe(0);
      });
    });
  });

  describe('language of the interface', () => {
    for (const lang of ['pt', 'es'] as const) {
      it(`switching language to ${lang}: gloss of "citta" and the hint/empty texts follow the selected language`, async () => {
        const entry = coreByH('citta');
        await withSite(async (s) => {
          await setLang(s.page, lang);
          await openPanel(s.page, 'dictionary');
          await waitDictHint(s.page, MSG[lang].type);
          await s.page.type('#dict-search', 'citta');
          await waitDictFirst(s.page, 'citta');
          const glosses = await s.page.$$eval('#dict-results .dict-entry:first-child .dict-sense .meaning', (e) =>
            e.map((x) => x.textContent),
          );
          expect(glosses).toEqual(entry.senses.map((x) => x[lang]));
          await typeDict(s.page, 'qxzqxz');
          await waitDictHint(s.page, MSG[lang].none);
          noErrors(s);
        });
      });
    }

    it('changing the language while results are on screen re-renders them (EN gloss -> PT gloss) without retyping', async () => {
      const entry = coreByH('kusala');
      await withSite(async (s) => {
        await setLang(s.page, 'en');
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', 'kusala');
        await waitDictFirst(s.page, 'kusala');
        expect(await s.page.$eval('#dict-results .dict-entry .dict-sense .meaning', (e) => e.textContent)).toBe(
          entry.senses[0]!.en,
        );
        await setLang(s.page, 'pt');
        await openPanel(s.page, 'dictionary');
        await s.page.waitForFunction(
          (g) => document.querySelector('#dict-results .dict-entry .dict-sense .meaning')?.textContent === g,
          {},
          entry.senses[0]!.pt,
        );
        expect(await s.page.$eval('#dict-search', (e) => (e as HTMLInputElement).value)).toBe('kusala');
      });
    });
  });

  describe('interaction: URL, keys, click, reader integration', () => {
    it('typing updates the URL to #/dictionary?q=<term> (URL-encoded for diacritics)', async () => {
      await withSite(async (s) => {
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', 'saṅkhāra');
        await waitDictFirst(s.page, 'saṅkhāra');
        expect(await s.page.evaluate(() => location.hash)).toBe(`#/dictionary?q=${encodeURIComponent('saṅkhāra')}`);
      });
    });

    it('a deep link #/dictionary?q=kusala opens the Dictionary panel and looks the word up', async () => {
      await withSite(
        async (s) => {
          await waitDictFirst(s.page, 'kusala');
          expect(await s.page.$eval('#panel-dictionary', (e) => e.classList.contains('active'))).toBe(true);
          expect(await s.page.$eval('#dict-search', (e) => (e as HTMLInputElement).value)).toBe('kusala');
          noErrors(s);
        },
        { hash: '#/dictionary?q=kusala' },
      );
    });

    it('Enter has no handler: pressing Enter leaves value, results and URL untouched', async () => {
      await withSite(async (s) => {
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', 'citta');
        await waitDictFirst(s.page, 'citta');
        const before = await s.page.$eval('#dict-results', (e) => e.innerHTML);
        await s.page.keyboard.press('Enter');
        await s.page.keyboard.press('Escape');
        expect(await s.page.$eval('#dict-results', (e) => e.innerHTML)).toBe(before);
        expect(await s.page.$eval('#dict-search', (e) => (e as HTMLInputElement).value)).toBe('citta');
        expect(await s.page.evaluate(() => location.hash)).toBe('#/dictionary?q=citta');
        noErrors(s);
      });
    });

    it('clicking a result opens no detail view in the panel: no dialog/bottom-sheet appears and the list is unchanged (entries are inline cards)', async () => {
      await withSite(async (s) => {
        await openPanel(s.page, 'dictionary');
        await s.page.type('#dict-search', 'citta');
        await waitDictFirst(s.page, 'citta');
        const before = await s.page.$eval('#dict-results', (e) => e.innerHTML);
        await s.page.click('#dict-results .dict-entry .headword');
        await s.page.hover('#dict-results .dict-entry:nth-child(2)');
        expect(await s.page.$$eval('[role="dialog"], .bottom-sheet, .term-bottom-sheet', (e) => e.length)).toBe(0);
        expect(await s.page.$eval('#dict-results', (e) => e.innerHTML)).toBe(before);
        expect(await s.page.$eval('#selection-popover', (e) => e.classList.contains('hidden'))).toBe(true);
        noErrors(s);
      });
    });

    it('clicking a Pāli word in the reader ("sammāsambuddhassa") switches to the Dictionary panel, fills the input and shows its lemma "sammāsambuddha"', async () => {
      await withSite(
        async (s) => {
          await s.page.waitForSelector('.pali-word[data-word="sammāsambuddhassa"]');
          expect(await s.page.$eval('#panel-dictionary', (e) => e.classList.contains('active'))).toBe(false);
          await s.page.click('.pali-word[data-word="sammāsambuddhassa"]');
          await s.page.waitForFunction(() => document.getElementById('panel-dictionary')?.classList.contains('active') === true);
          expect(await s.page.$eval('#dict-search', (e) => (e as HTMLInputElement).value)).toBe('sammāsambuddhassa');
          await waitDictFirst(s.page, 'sammāsambuddha');
          expect(await s.page.$eval('.rail-btn[data-panel="dictionary"]', (e) => e.classList.contains('active'))).toBe(true);
          noErrors(s);
        },
        { hash: '#/tipitaka/dhatukatha/mula/0', waitForTree: true },
      );
    });
  });
});

describe('Global search panel', () => {
  describe('initial and empty states', () => {
    it('opening Search shows "Type to search." and no hits', async () => {
      await withSite(async (s) => {
        await openPanel(s.page, 'search');
        await s.page.waitForFunction(
          (tx) => document.querySelector('#search-results .side-empty')?.textContent === tx,
          {},
          MSG.en.type,
        );
        expect(await searchSnippets(s.page)).toEqual([]);
        expect(await s.page.$eval('#search-input', (e) => e.getAttribute('placeholder'))).toBe(
          'Search Pāli, EN, PT or ES…',
        );
        noErrors(s);
      });
    });

    it('query without hits ("qqzzxx") shows the translated "No results found." and zero items', async () => {
      expect(expectedSearch('qqzzxx')).toEqual([]);
      await withSite(async (s) => {
        await openPanel(s.page, 'search');
        await s.page.type('#search-input', 'qqzzxx');
        await s.page.waitForFunction(
          (tx) => document.querySelector('#search-results .side-empty')?.textContent === tx,
          {},
          MSG.en.none,
        );
        expect(await searchSnippets(s.page)).toEqual([]);
        noErrors(s);
      });
    });

    it('whitespace-only input keeps the "Type to search." state; punctuation-only ("!!!") yields "No results found." and does not throw', async () => {
      await withSite(async (s) => {
        await openPanel(s.page, 'search');
        await s.page.type('#search-input', '   ');
        await s.page.waitForFunction(
          (tx) => document.querySelector('#search-results .side-empty')?.textContent === tx,
          {},
          MSG.en.type,
        );
        await typeSearch(s.page, '!!!');
        await s.page.waitForFunction(
          (tx) => document.querySelector('#search-results .side-empty')?.textContent === tx,
          {},
          MSG.en.none,
        );
        expect(await searchSnippets(s.page)).toEqual([]);
        noErrors(s);
      });
    });

    it('clearing the box after hits returns to "Type to search." and removes every hit', async () => {
      await withSite(async (s) => {
        await openPanel(s.page, 'search');
        await s.page.type('#search-input', 'kusala');
        await waitSearchDone(s.page);
        expect((await searchSnippets(s.page)).length).toBe(50);
        await clearInput(s.page, '#search-input');
        await s.page.waitForFunction(
          (tx) => document.querySelector('#search-results .side-empty')?.textContent === tx,
          {},
          MSG.en.type,
        );
        expect(await searchSnippets(s.page)).toEqual([]);
        noErrors(s);
      });
    });
  });

  describe('hits and ranking', () => {
    it('"kusala": exactly 50 hits (the cap), those of the texts in order of relevance, and the total is shown', async () => {
      const expected = expectedSearch('kusala');
      expect(expected.length).toBe(50);
      await withSite(async (s) => {
        await openPanel(s.page, 'search');
        await s.page.type('#search-input', 'kusala');
        await waitSearchDone(s.page);
        expect(await searchSnippets(s.page)).toEqual(expected.map((h) => h.snippet));
        expect(await s.page.$eval('#search-results .side-count', (e) => e.textContent)).toBe(
          `Showing 50 of ${expectedResults('kusala').total.toLocaleString('en')} results. Add a word to narrow them down.`,
        );
        noErrors(s);
      });
    });

    it('every hit says which book and part it comes from', async () => {
      const places = expectedSearch('kusala').map((h) => `${workTitle(h.workId)} — ${partLabel(h.partKey)}`);
      await withSite(async (s) => {
        await openPanel(s.page, 'search');
        await s.page.type('#search-input', 'kusala');
        await waitSearchDone(s.page);
        const items = await s.page.$$eval('#search-results .side-item', (els) =>
          els.map((e) => ({ place: e.querySelector('.meta')?.textContent, role: e.getAttribute('role'), tab: e.getAttribute('tabindex') })),
        );
        expect(items.length).toBe(50);
        expect(items.map((it) => it.place)).toEqual(places);
        for (const it of items) {
          expect(it.role).toBe('button');
          expect(it.tab).toBe('0');
        }
      });
    });

    it('prefix search "nānākkhaṇ" finds every word that begins with it', async () => {
      const expected = expectedSearch('nānākkhaṇ');
      expect(expected.length).toBeGreaterThan(0);
      await withSite(async (s) => {
        await openPanel(s.page, 'search');
        await s.page.type('#search-input', 'nānākkhaṇ');
        await waitSearchDone(s.page);
        expect(await searchSnippets(s.page)).toEqual(expected.map((h) => h.snippet));
        noErrors(s);
      });
    });

    it('multi-word query "kusala citta" finds the segments that have both words', async () => {
      const expected = expectedSearch('kusala citta');
      expect(expected.length).toBeGreaterThan(0);
      await withSite(async (s) => {
        await openPanel(s.page, 'search');
        await s.page.type('#search-input', 'kusala citta');
        await waitSearchDone(s.page);
        expect(await searchSnippets(s.page)).toEqual(expected.map((h) => h.snippet));
        noErrors(s);
      });
    });

    it('single-letter query "k" does not break: returns words beginning with k', async () => {
      const expected = expectedSearch('k');
      expect(expected.length).toBe(50);
      await withSite(async (s) => {
        await openPanel(s.page, 'search');
        await s.page.type('#search-input', 'k');
        await waitSearchDone(s.page);
        expect(await searchSnippets(s.page)).toEqual(expected.map((h) => h.snippet));
        noErrors(s);
      });
    });

    it('queries are case-insensitive and trimmed: "  KUSALA " gives the same list as "kusala"', async () => {
      const expected = expectedSearch('kusala').map((h) => h.snippet);
      await withSite(async (s) => {
        await openPanel(s.page, 'search');
        await s.page.type('#search-input', '  KUSALA ');
        await waitSearchDone(s.page);
        expect(await searchSnippets(s.page)).toEqual(expected);
      });
    });

    for (const [label, q] of [
      ['English', 'consciousness'],
      ['Portuguese', 'consciência'],
      ['Spanish', 'conciencia'],
      ['Pāli with diacritics', 'ñāṇa'],
      ['Pāli typed without diacritics', 'patisandhivinnana'],
    ] as const) {
      it(`index covers ${label}: "${q}" returns the segments that contain it (Pāli snippets shown)`, async () => {
        const expected = expectedSearch(q);
        expect(expected.length).toBeGreaterThan(0);
        await withSite(async (s) => {
          await openPanel(s.page, 'search');
          await s.page.type('#search-input', q);
          await waitSearchDone(s.page);
          expect(await searchSnippets(s.page)).toEqual(expected.map((h) => h.snippet));
          noErrors(s);
        });
      });
    }

    it('fast typing then replacing the query: stale results are discarded and the final state is the empty state', async () => {
      await withSite(async (s) => {
        await openPanel(s.page, 'search');
        await s.page.type('#search-input', 'kusala');
        await clearInput(s.page, '#search-input');
        await s.page.type('#search-input', 'qqzzxx');
        await s.page.waitForFunction(
          (tx) => document.querySelector('#search-results .side-empty')?.textContent === tx,
          {},
          MSG.en.none,
        );
        // give any late (stale) response time to wrongly overwrite the list
        await new Promise((r) => setTimeout(r, 700));
        expect(await searchSnippets(s.page)).toEqual([]);
        expect(await s.page.$eval('#search-results .side-empty', (e) => e.textContent)).toBe(MSG.en.none);
      });
    });
  });

  describe('opening a hit', () => {
    it('clicking the first "kusalā dhammā" hit navigates to dhammasangani/mula/0 and flashes segment 6 (.seg-flash)', async () => {
      const hit = expectedSearch('kusalā dhammā')[0]!;
      expect(hit).toMatchObject({ workId: 'dhammasangani', partKey: 'mula', chunk: 0, segId: 6 });
      await withSite(async (s) => {
        await openPanel(s.page, 'search');
        await s.page.type('#search-input', 'kusalā dhammā');
        await waitSearchDone(s.page);
        await s.page.click('#search-results .side-item');
        await s.page.waitForFunction(
          (id) => document.querySelector('.seg.seg-flash')?.getAttribute('data-seg-id') === String(id),
          {},
          hit.segId,
        );
        expect(await s.page.evaluate(() => location.hash)).toBe('#/search/dhammasangani/mula/0');
        expect(await s.page.$$eval('.seg.seg-flash', (e) => e.length)).toBe(1);
        expect((await s.page.$eval('.seg.seg-flash', (e) => e.getAttribute('data-pali')))!.startsWith(hit.snippet)).toBe(true);
        expect(await s.page.$eval('#breadcrumb', (e) => (e as HTMLElement).innerText)).toBe(
          'Abhidhamma Piṭaka › Dhammasaṅgaṇī',
        );
        // the reader tree marks the opened work/part as active
        expect(
          await s.page.$$eval('.node-label.leaf-active', (e) => e.map((x) => `${x.getAttribute('data-work-id')}/${x.getAttribute('data-part-key')}`)),
        ).toEqual(['dhammasangani/mula']);
        noErrors(s);
      });
    });

    it('clicking a hit located in a later chunk of another work (Paṭṭhāna chunk 17) opens that chunk and flashes the exact segment', async () => {
      const hit = expectedSearch('nānākkhaṇika').find((h) => h.workId === 'patthana' && h.chunk === 17);
      expect(hit).toBeDefined();
      const index = expectedSearch('nānākkhaṇika').indexOf(hit!);
      await withSite(async (s) => {
        await openPanel(s.page, 'search');
        await s.page.type('#search-input', 'nānākkhaṇika');
        await waitSearchDone(s.page);
        const items = await s.page.$$('#search-results .side-item');
        expect(items.length).toBe(expectedSearch('nānākkhaṇika').length);
        await items[index]!.click();
        await s.page.waitForFunction(
          (id) => document.querySelector('.seg.seg-flash')?.getAttribute('data-seg-id') === String(id),
          {},
          hit!.segId,
        );
        expect(await s.page.evaluate(() => location.hash)).toBe(`#/search/${hit!.workId}/${hit!.partKey}/${hit!.chunk}`);
        expect((await s.page.$eval('.seg.seg-flash', (e) => e.getAttribute('data-pali')))!.startsWith(hit!.snippet)).toBe(true);
        expect(await s.page.$eval('#breadcrumb', (e) => (e as HTMLElement).innerText)).toContain('Paṭṭhāna');
        noErrors(s);
      });
    });

    it('opening a second hit after a first one moves the flash to the new segment (no leftover flash on the old one)', async () => {
      const exp = expectedSearch('kusala');
      const second = exp[1]!;
      await withSite(async (s) => {
        await openPanel(s.page, 'search');
        await s.page.type('#search-input', 'kusala');
        await waitSearchDone(s.page);
        await s.page.click('#search-results .side-item:nth-of-type(1)');
        await s.page.waitForFunction(() => document.querySelector('.seg.seg-flash') !== null);
        await s.page.click('#search-results .side-item:nth-of-type(2)');
        await s.page.waitForFunction(
          (id) => Array.from(document.querySelectorAll('.seg.seg-flash')).every((e) => e.getAttribute('data-seg-id') === String(id)) &&
            document.querySelectorAll('.seg.seg-flash').length === 1,
          {},
          second.segId,
        );
        expect((await s.page.$eval('.seg.seg-flash', (e) => e.getAttribute('data-pali')))!.startsWith(second.snippet)).toBe(true);
      });
    });

    it('keyboard activation: focusing a hit and pressing Enter opens it like a click', async () => {
      const hit = expectedSearch('kusala')[0]!;
      await withSite(async (s) => {
        await openPanel(s.page, 'search');
        await s.page.type('#search-input', 'kusala');
        await waitSearchDone(s.page);
        await s.page.focus('#search-results .side-item');
        await s.page.keyboard.press('Enter');
        await s.page.waitForFunction(
          (id) => document.querySelector('.seg.seg-flash')?.getAttribute('data-seg-id') === String(id),
          {},
          hit.segId,
        );
        noErrors(s);
      });
    });

    it('on a phone viewport opening a hit collapses the side panel so the text is visible', async () => {
      await withSite(
        async (s) => {
          await openPanel(s.page, 'search');
          await s.page.type('#search-input', 'kusala');
          await waitSearchDone(s.page);
          expect(await s.page.$eval('#side-panel', (e) => e.classList.contains('collapsed'))).toBe(false);
          await s.page.click('#search-results .side-item');
          await s.page.waitForFunction(() => document.querySelector('.seg.seg-flash') !== null);
          await s.page.waitForFunction(() => document.getElementById('side-panel')?.classList.contains('collapsed') === true);
          expect(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
          noErrors(s);
        },
        { viewport: PHONE },
      );
    });
  });

  describe('language of the interface', () => {
    for (const lang of ['pt', 'es'] as const) {
      it(`${lang}: placeholder-state and no-results messages are translated`, async () => {
        await withSite(async (s) => {
          await setLang(s.page, lang);
          await openPanel(s.page, 'search');
          await s.page.waitForFunction(
            (tx) => document.querySelector('#search-results .side-empty')?.textContent === tx,
            {},
            MSG[lang].type,
          );
          await s.page.type('#search-input', 'qqzzxx');
          await s.page.waitForFunction(
            (tx) => document.querySelector('#search-results .side-empty')?.textContent === tx,
            {},
            MSG[lang].none,
          );
          noErrors(s);
        });
      });
    }

    it('changing language while the empty state is shown re-translates it (EN -> PT) without retyping', async () => {
      await withSite(async (s) => {
        await openPanel(s.page, 'search');
        await s.page.type('#search-input', 'qqzzxx');
        await s.page.waitForFunction(
          (tx) => document.querySelector('#search-results .side-empty')?.textContent === tx,
          {},
          MSG.en.none,
        );
        await setLang(s.page, 'pt');
        await openPanel(s.page, 'search');
        await s.page.waitForFunction(
          (tx) => document.querySelector('#search-results .side-empty')?.textContent === tx,
          {},
          MSG.pt.none,
        );
      });
    });
  });
});

describe('Viewport: dictionary and search panels do not overflow horizontally', () => {
  for (const [name, vp] of [
    ['PHONE 375px', PHONE],
    ['DESKTOP 1280px', DESKTOP],
  ] as const) {
    it(`${name}: Dictionary panel with long results keeps the document within the viewport`, async () => {
      await withSite(
        async (s) => {
          await openPanel(s.page, 'dictionary');
          await s.page.type('#dict-search', 'citta');
          await waitDictFirst(s.page, 'citta');
          expect(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
          expect(await overflowingDescendants(s.page, '#panel-dictionary')).toEqual([]);
          noErrors(s);
        },
        { viewport: vp },
      );
    });

    it(`${name}: Search panel with 50 hits keeps the document within the viewport`, async () => {
      await withSite(
        async (s) => {
          await openPanel(s.page, 'search');
          await s.page.type('#search-input', 'kusala');
          await waitSearchDone(s.page);
          expect((await searchSnippets(s.page)).length).toBe(50);
          expect(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
          expect(await overflowingDescendants(s.page, '#panel-search')).toEqual([]);
          noErrors(s);
        },
        { viewport: vp },
      );
    });
  }
});
