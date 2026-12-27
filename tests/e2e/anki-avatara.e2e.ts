import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Page } from 'puppeteer';
import {
  assertSiteServed,
  launchBrowser,
  openSite,
  PHONE,
  type LaunchedBrowser,
  type PageSession,
  type Viewport,
} from './helpers.js';

/**
 * Anki mode of Study Abhidhammāvatāra (one card per verse, Pāli on the front, translation on the back), including
 * the key-word hints shown on the front of each card.
 *
 * Expected values come from data/srs/abhidhammavatara_verses.json and data/srs/abhidhammavatara_hints.json, not
 * from the rendered output, so a change in either file is caught here.
 */

type Lang = 'pt' | 'en' | 'es';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const readJson = <T>(rel: string): T => JSON.parse(fs.readFileSync(REPO + rel, 'utf8')) as T;

interface Verse { n: number; c: number; p: string[]; t: Record<Lang, string> }
interface Hint { line: number; word: string; gloss: Record<Lang, string> }
const VERSES = readJson<{ verses: Verse[] }>('data/srs/abhidhammavatara_verses.json').verses;
const HINTS = new Map(readJson<{ verses: Array<{ n: number; hints: Hint[] }> }>('data/srs/abhidhammavatara_hints.json').verses.map((v) => [v.n, v.hints]));
const VERSE = new Map(VERSES.map((v) => [v.n, v]));
const CHAPTERS = [...new Set(VERSES.map((v) => v.c))].sort((a, b) => a - b);

const SETTINGS_KEY = 'atp.settings.v1';
const ANKI_KEY = 'abhidhammavatara.anki.v1';
const ANKI_HASH = '#/study-abhidhammavatara/anki';

const STRINGS: Record<Lang, { hints: string; reveal: string; rate: string[]; prologue: string; verse: (n: number) => string; done: RegExp }> = {
  en: { hints: 'Key words', reveal: 'Show translation', rate: ['Again', 'Hard', 'Good', 'Easy'], prologue: 'Prologue', verse: (n) => `Verse ${n}`, done: /^\d+ cards reviewed\.$/ },
  pt: { hints: 'Palavras-chave', reveal: 'Mostrar tradução', rate: ['Errei', 'Difícil', 'Bom', 'Fácil'], prologue: 'Prólogo', verse: (n) => `Verso ${n}`, done: /^\d+ cartões avaliados\.$/ },
  es: { hints: 'Palabras clave', reveal: 'Mostrar traducción', rate: ['Fallé', 'Difícil', 'Bien', 'Fácil'], prologue: 'Prólogo', verse: (n) => `Verso ${n}`, done: /^\d+ tarjetas evaluadas\.$/ },
};

let launched: LaunchedBrowser;
beforeAll(async () => {
  await assertSiteServed();
  launched = await launchBrowser();
});
afterAll(async () => {
  await launched?.close();
});

interface OpenOpts { lang?: Lang; viewport?: Viewport; blockHints?: boolean }

/** Opens the Anki tab with the requested UI language (set before the app boots, so no flash of another language). */
async function openAnki(o: OpenOpts = {}): Promise<PageSession> {
  const lang = o.lang ?? 'en';
  const s = await openSite(launched.browser, { viewport: o.viewport, hash: ANKI_HASH, waitForTree: false });
  await s.page.evaluate((k, l) => localStorage.setItem(k, JSON.stringify({ translationLang: l, uiLang: l })), SETTINGS_KEY, lang);
  if (o.blockHints) {
    await s.page.setRequestInterception(true);
    s.page.on('request', (r) => (r.url().endsWith('abhidhammavatara_hints.json') ? void r.abort() : void r.continue()));
  }
  await s.page.reload({ waitUntil: 'load' });
  await s.page.waitForSelector('.av-anki [data-anki-start]', { visible: true });
  return s;
}

/** Console/page errors that matter. A blocked hints request is allowed to log its own network failure. */
function noErrors(s: PageSession, opts: { allowNetworkFailure?: boolean } = {}): void {
  expect(s.pageErrors).toEqual([]);
  expect(s.consoleErrors.filter((e) => !(opts.allowNetworkFailure && /Failed to load resource/.test(e)))).toEqual([]);
  if (!opts.allowNetworkFailure) expect(s.httpErrors).toEqual([]);
}

const norm = (t: string | null | undefined): string => (t ?? '').replace(/\s+/g, ' ').trim();
const startChapter = async (page: Page, ch: number | 'all'): Promise<void> => {
  await page.click(`[data-anki-start="${ch}"]`);
  await page.waitForSelector('.av-anki-pali', { visible: true });
};

interface CardView {
  verseNo: number;
  pali: string[];
  hints: string[];
  hintLabel: string | null;
  translationShown: boolean;
}
const readCard = (page: Page): Promise<CardView> =>
  page.evaluate(() => {
    const top = document.querySelector('.av-anki-top span')!.textContent ?? '';
    const lines = (document.querySelector('.av-anki-pali')!.innerHTML.split(/<br\s*\/?>/i)).map((h) => {
      const d = document.createElement('div');
      d.innerHTML = h;
      // the hover meanings are not part of the verse text
      d.querySelectorAll('.pali-alts').forEach((n) => n.remove());
      return (d.textContent ?? '').trim();
    });
    return {
      verseNo: Number(/(\d+)/.exec(top)![1]),
      pali: lines,
      hints: [...document.querySelectorAll('.av-anki-hints li')].map((li) => (li.textContent ?? '').replace(/\s+/g, ' ').trim()),
      hintLabel: document.querySelector('.av-anki-hints-label')?.textContent ?? null,
      translationShown: !!document.querySelector('.av-anki-translation'),
    };
  });

const expectedHints = (n: number, lang: Lang): string[] => (HINTS.get(n) ?? []).map((h) => `${h.word} ${h.gloss[lang]}`);

describe('Anki overview', () => {
  it('shows one card per verse, one study button per chapter plus today\'s session, and no errors', async () => {
    const s = await openAnki();
    try {
      const total = await s.page.$$eval('.av-anki-stat strong', (els) => els.map((e) => e.textContent));
      expect(total[0]).toBe(String(VERSES.length));
      expect(await s.page.$$eval('.av-chapter-card', (c) => c.length)).toBe(CHAPTERS.length);
      expect(await s.page.$$eval('[data-anki-start]', (b) => b.length)).toBe(CHAPTERS.length + 1);
      expect(norm(await s.page.$eval('.av-anki-head h2', (e) => e.textContent))).toBe('Anki — Abhidhammāvatāra');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('caps new cards per day and offers today\'s session with that many cards', async () => {
    const s = await openAnki();
    try {
      const label = norm(await s.page.$eval('[data-anki-start="all"]', (e) => e.textContent));
      const count = Number(/\((\d+)\)/.exec(label)![1]);
      expect(count).toBeGreaterThan(0);
      expect(count).toBeLessThanOrEqual(VERSES.length);
      expect(norm(await s.page.$eval('.av-anki-note', (e) => e.textContent))).toMatch(/new cards per day/);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

describe('Anki card front: Pāli and key-word hints', () => {
  for (const lang of ['en', 'pt', 'es'] as const) {
    it(`[${lang}] the front shows the verse's Pāli and its hints in ${lang}, with the translation still hidden`, async () => {
      const s = await openAnki({ lang });
      try {
        await startChapter(s.page, 0);
        // hints come from their own file and are added to the card as soon as it arrives
        await s.page.waitForSelector('.av-anki-hints');
        const card = await readCard(s.page);
        const verse = VERSE.get(card.verseNo)!;
        expect(verse.c).toBe(0);
        expect(card.pali).toEqual(verse.p);
        expect(card.hints).toEqual(expectedHints(card.verseNo, lang));
        expect(card.hints.length).toBeGreaterThan(0);
        expect(card.hintLabel).toBe(STRINGS[lang].hints);
        expect(card.translationShown).toBe(false);
        expect(norm(await s.page.$eval('[data-anki-reveal]', (e) => e.textContent))).toBe(STRINGS[lang].reveal);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });
  }

  it('a Pāli word never opens the dictionary; once the learner opens it, a word is searched there', async () => {
    const s = await openAnki();
    try {
      await startChapter(s.page, 0);
      const word = await s.page.$eval('.av-anki-pali .pali-word', (e) => (e as HTMLElement).dataset.word!);
      await s.page.click('.av-anki-pali .pali-word');
      await new Promise((r) => setTimeout(r, 300));
      expect(await s.page.$eval('#side-panel', (e) => e.classList.contains('collapsed'))).toBe(true);
      await s.page.click('.rail-btn[data-panel="dictionary"]');
      await s.page.waitForFunction(() => document.getElementById('panel-dictionary')?.classList.contains('active'));
      expect(await s.page.$eval('#reader-avatara', (e) => (e as HTMLElement).style.display)).toBe('flex');
      await s.page.click('.av-anki-pali .pali-word');
      await s.page.waitForFunction(() => (document.getElementById('dict-search') as HTMLInputElement).value !== '');
      expect(await s.page.$eval('#dict-search', (e) => (e as HTMLInputElement).value.toLowerCase())).toContain(word.toLowerCase().slice(0, 3));
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

describe('Anki study flow', () => {
  it('reveal shows the translation and the four ratings; rating moves on and the whole prologue shows its own hints', async () => {
    const s = await openAnki();
    try {
      await startChapter(s.page, 0);
      const seen = new Set<number>();
      for (let guard = 0; guard < 40 && (await s.page.$('[data-anki-reveal]')); guard++) {
        const card = await readCard(s.page);
        seen.add(card.verseNo);
        expect(card.hints).toEqual(expectedHints(card.verseNo, 'en'));
        await s.page.click('[data-anki-reveal]');
        await s.page.waitForSelector('.av-anki-translation', { visible: true });
        expect(norm(await s.page.$eval('.av-anki-translation', (e) => e.textContent))).toBe(norm(VERSE.get(card.verseNo)!.t.en));
        expect(await s.page.$$eval('.av-anki-rate span', (b) => b.map((x) => x.textContent))).toEqual(STRINGS.en.rate);
        // hints stay visible after the reveal
        expect((await readCard(s.page)).hints).toEqual(expectedHints(card.verseNo, 'en'));
        await s.page.click('[data-anki-rate="4"]');
      }
      expect(await s.page.$eval('.av-anki-done p', (e) => e.textContent)).toMatch(STRINGS.en.done);
      expect(seen.size).toBe(VERSES.filter((v) => v.c === 0).length);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('progress is saved to localStorage and survives a reload (chapter shows consolidated cards)', async () => {
    const s = await openAnki();
    try {
      await startChapter(s.page, 0);
      await s.page.click('[data-anki-reveal]');
      await s.page.click('[data-anki-rate="4"]');
      const saved = await s.page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null') as { version: number; cards: Record<string, unknown> } | null, ANKI_KEY);
      expect(saved?.version).toBe(1);
      expect(Object.keys(saved!.cards)).toHaveLength(1);
      await s.page.reload({ waitUntil: 'load' });
      await s.page.waitForSelector('.av-anki [data-anki-start]', { visible: true });
      const after = await s.page.evaluate((k) => Object.keys((JSON.parse(localStorage.getItem(k)!) as { cards: object }).cards).length, ANKI_KEY);
      expect(after).toBe(1);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('leaving a session with the exit button returns to the chapter list', async () => {
    const s = await openAnki();
    try {
      await startChapter(s.page, 0);
      await s.page.click('[data-anki-exit]');
      await s.page.waitForSelector('.av-chapter-grid', { visible: true });
      expect(await s.page.$('.av-anki-pali')).toBeNull();
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

describe('Anki when the hints file cannot be loaded', () => {
  it('still studies normally: the card shows no hint box, reveal and rating work', async () => {
    const s = await openAnki({ blockHints: true });
    try {
      await startChapter(s.page, 0);
      const card = await readCard(s.page);
      expect(card.pali).toEqual(VERSE.get(card.verseNo)!.p);
      expect(card.hints).toEqual([]);
      expect(await s.page.$('.av-anki-hints')).toBeNull();
      await s.page.click('[data-anki-reveal]');
      await s.page.waitForSelector('.av-anki-translation', { visible: true });
      await s.page.click('[data-anki-rate="3"]');
      noErrors(s, { allowNetworkFailure: true });
    } finally {
      await s.dispose();
    }
  });
});

describe('Anki on small screens', () => {
  it('PHONE 375px: hints and card fit the viewport, nothing overflows horizontally', async () => {
    const s = await openAnki({ viewport: PHONE });
    try {
      await startChapter(s.page, 0);
      await s.page.waitForSelector('.av-anki-hints', { visible: true });
      const m = await s.page.evaluate(() => {
        const box = document.querySelector('.av-anki-hints')!.getBoundingClientRect();
        const bad: string[] = [];
        for (const el of document.querySelectorAll('.av-anki *')) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.right > window.innerWidth + 1) bad.push(`${el.tagName}.${(el as HTMLElement).className}`);
        }
        return { left: box.left, right: box.right, doc: document.documentElement.scrollWidth, inner: window.innerWidth, bad };
      });
      expect(m.left).toBeGreaterThanOrEqual(0);
      expect(m.right).toBeLessThanOrEqual(m.inner + 1);
      expect(m.doc).toBeLessThanOrEqual(m.inner);
      expect(m.bad).toEqual([]);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});
