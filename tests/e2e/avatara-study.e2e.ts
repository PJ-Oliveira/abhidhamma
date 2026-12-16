import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Page } from 'puppeteer';
import { getAvataraStrings } from '../../src/abhidhammavatara/i18n.js';
import type { AvataraDataset, AvataraLang } from '../../src/abhidhammavatara/types.js';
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
 * Study tab of Study Abhidhammāvatāra (#/study-abhidhammavatara/study): chapter map with act and dimension filters,
 * chapter reader (Mūla / Purāṇa-ṭīkā / Abhinava-ṭīkā excerpts, read toggle, notes), the SRS review of study cards,
 * and the jump to the Games tab.
 *
 * Expected values come from data/srs/abhidhammavatara_dataset.json and src/abhidhammavatara/i18n.ts.
 * Progress is stored in IndexedDB, so "survives a reload" checks are real persistence checks.
 */

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const DATASET = JSON.parse(fs.readFileSync(REPO + 'data/srs/abhidhammavatara_dataset.json', 'utf8')) as AvataraDataset;
const STUDY_HASH = '#/study-abhidhammavatara/study';
const SETTINGS_KEY = 'atp.settings.v1';
const ROOT = '#reader-avatara';

const unitsOf = (ch: number) => DATASET.units.filter((u) => u.chapter === ch).sort((a, b) => a.order - b.order);
const cardsOf = (ch: number) => DATASET.cards.filter((c) => c.chapter === ch);

let launched: LaunchedBrowser;
beforeAll(async () => {
  await assertSiteServed();
  launched = await launchBrowser();
});
afterAll(async () => {
  await launched?.close();
});

/** Opens the Study tab in the given UI language (set before the app boots). */
async function openStudy(o: { lang?: AvataraLang; viewport?: Viewport } = {}): Promise<PageSession> {
  const s = await openSite(launched.browser, { viewport: o.viewport, hash: STUDY_HASH, waitForTree: false });
  await s.page.evaluate((k, l) => localStorage.setItem(k, JSON.stringify({ translationLang: l, uiLang: l })), SETTINGS_KEY, o.lang ?? 'en');
  await s.page.reload({ waitUntil: 'load' });
  await waitMap(s.page);
  return s;
}

const waitMap = (page: Page) => page.waitForSelector(`${ROOT} .av-study-shell [data-action="start-global-srs"]`, { visible: true });

function noErrors(s: PageSession): void {
  expect(s.pageErrors).toEqual([]);
  expect(s.consoleErrors).toEqual([]);
  expect(s.httpErrors).toEqual([]);
}

const norm = (t: string | null | undefined): string => (t ?? '').replace(/\s+/g, ' ').trim();
const texts = (page: Page, sel: string): Promise<string[]> =>
  page.$$eval(`${ROOT} ${sel}`, (els) => els.map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim()));
const text = async (page: Page, sel: string): Promise<string> => norm(await page.$eval(`${ROOT} ${sel}`, (e) => e.textContent));
const kpis = (page: Page) => texts(page, '.av-kpi-strip .av-kpi-val');

async function openChapter(page: Page, ch: number): Promise<void> {
  await page.click(`${ROOT} [data-action="open-chapter"][data-chapter="${ch}"]`);
  await page.waitForSelector(`${ROOT} .av-chapter-banner`, { visible: true });
}

describe('Study tab: chapter map', () => {
  it('shows the KPI strip for a fresh profile, every act and every chapter with its titles from the dataset', async () => {
    const s = await openStudy();
    try {
      const totalCards = DATASET.cards.length;
      expect(await kpis(s.page)).toEqual([`0/${DATASET.units.length}`, `0/${totalCards}`, String(totalCards), '🔥 0d']);
      expect(await texts(s.page, '.av-act-title')).toEqual(DATASET.acts.map((a) => a.title.en));
      expect(await s.page.$$eval(`${ROOT} .av-study-shell .av-chapter-card`, (c) => c.map((x) => Number((x as HTMLElement).dataset.chapter)))).toEqual(
        DATASET.acts.flatMap((a) => DATASET.chapters.filter((c) => c.act === a.id).map((c) => c.chapter)),
      );
      expect(await texts(s.page, '.av-study-shell .av-chapter-title')).toEqual(
        DATASET.acts.flatMap((a) => DATASET.chapters.filter((c) => c.act === a.id).map((c) => c.title.en)),
      );
      // Every chapter starts with all its cards due and nothing read.
      const first = DATASET.chapters[0]!;
      expect(await texts(s.page, `.av-chapter-card[data-chapter="${first.chapter}"] .av-chapter-metrics span`)).toEqual([
        `📖 0/${unitsOf(first.chapter).length}`,
        `🧠 0/${cardsOf(first.chapter).length}`,
        `⏳ ${cardsOf(first.chapter).length}`,
      ]);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('the act filter keeps only the chosen act and its chapters; "all" brings everything back', async () => {
    const s = await openStudy();
    try {
      const act = DATASET.acts[1]!;
      await s.page.select(`${ROOT} select[data-filter="act"]`, act.id);
      expect(await texts(s.page, '.av-act-title')).toEqual([act.title.en]);
      expect(await s.page.$$eval(`${ROOT} .av-study-shell .av-chapter-card`, (c) => c.length)).toBe(DATASET.chapters.filter((c) => c.act === act.id).length);
      await s.page.select(`${ROOT} select[data-filter="act"]`, 'all');
      expect(await texts(s.page, '.av-act-title')).toHaveLength(DATASET.acts.length);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('the filters offer every act and the four study dimensions, with labels from i18n', async () => {
    const s = await openStudy();
    try {
      const str = getAvataraStrings('en');
      expect(await texts(s.page, 'select[data-filter="act"] option')).toEqual([str.studyAllActs, ...DATASET.acts.map((a) => a.title.en)]);
      expect(await texts(s.page, 'select[data-filter="dimension"] option')).toEqual([
        str.studyAllDimensions,
        ...(['mula_gatha', 'tetrad_simile', 'numerical_method', 'tika_bridge'] as const).map((d) => str.studyDimensionLabels[d]),
      ]);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

describe('Study tab: chapter reader', () => {
  it('opens a chapter with its banner, key features and one unit per exegetical unit, each with its three layers', async () => {
    const s = await openStudy();
    try {
      const ch = DATASET.chapters[0]!;
      await openChapter(s.page, ch.chapter);
      expect(await text(s.page, '.av-chapter-banner h2')).toBe(`${ch.paliSubhead} — ${ch.title.en}`);
      expect(await texts(s.page, '.av-feature-pill')).toEqual(ch.keyFeatures.map((f) => `✦ ${f.en}`));
      const units = unitsOf(ch.chapter);
      expect(await s.page.$$eval(`${ROOT} .av-unit-card`, (u) => u.map((x) => (x as HTMLElement).dataset.unitId))).toEqual(units.map((u) => u.id));
      expect(await texts(s.page, '.av-unit-card h3')).toEqual(units.map((u) => u.title.en));
      const u0 = units[0]!;
      const layers = await texts(s.page, `.av-unit-card[data-unit-id="${u0.id}"] .av-layer-tag`);
      const str = getAvataraStrings('en');
      expect(layers).toEqual([str.studyLayerMula, ...(u0.puranaExcerpt ? [str.studyLayerPurana] : []), ...(u0.abhinavaExcerpt ? [str.studyLayerAbhinava] : [])]);
      expect(await text(s.page, `.av-unit-card[data-unit-id="${u0.id}"] .av-layer-mula .av-seg-ref`)).toBe(`§${u0.mulaExcerpt.segId}`);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('marking a unit as read updates its button, the chapter metrics and the KPI strip, and survives a reload', async () => {
    const s = await openStudy();
    try {
      const ch = DATASET.chapters[0]!.chapter;
      const u0 = unitsOf(ch)[0]!;
      const str = getAvataraStrings('en');
      await openChapter(s.page, ch);
      const btn = `${ROOT} [data-action="toggle-read"][data-unit-id="${u0.id}"]`;
      expect(norm(await s.page.$eval(btn, (b) => b.textContent))).toBe(str.studyMarkRead);
      await s.page.click(btn);
      await s.page.waitForFunction((sel, want) => document.querySelector(sel)?.textContent?.trim() === want, {}, btn, str.studyMarkedRead);
      expect(await s.page.$eval(`${ROOT} .av-unit-card[data-unit-id="${u0.id}"]`, (c) => c.classList.contains('is-read'))).toBe(true);

      await s.page.reload({ waitUntil: 'load' });
      await waitMap(s.page);
      expect((await kpis(s.page))[0]).toBe(`1/${DATASET.units.length}`);
      expect((await texts(s.page, `.av-chapter-card[data-chapter="${ch}"] .av-chapter-metrics span`))[0]).toBe(`📖 1/${unitsOf(ch).length}`);

      // Toggling again marks it unread.
      await openChapter(s.page, ch);
      await s.page.click(btn);
      await s.page.waitForFunction((sel, want) => document.querySelector(sel)?.textContent?.trim() === want, {}, btn, str.studyMarkRead);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('a saved note shows the "saved" pill, is counted on the map and is still there after a reload', async () => {
    const s = await openStudy();
    try {
      const ch = DATASET.chapters[0]!.chapter;
      const u0 = unitsOf(ch)[0]!;
      const note = 'Citta: cognizing the object — E2E note';
      await openChapter(s.page, ch);
      await s.page.type(`${ROOT} textarea[data-note-input="${u0.id}"]`, note);
      await s.page.click(`${ROOT} [data-action="save-note"][data-unit-id="${u0.id}"]`);
      await s.page.waitForSelector(`${ROOT} .av-saved-pill`, { visible: true });
      expect(await text(s.page, '.av-saved-pill')).toBe(getAvataraStrings('en').studyNoteSaved);

      await s.page.click(`${ROOT} [data-action="back-map"]`);
      await waitMap(s.page);
      expect(await texts(s.page, `.av-chapter-card[data-chapter="${ch}"] .av-chapter-metrics span`)).toContain('📝 1');

      await s.page.reload({ waitUntil: 'load' });
      await waitMap(s.page);
      await openChapter(s.page, ch);
      expect(await s.page.$eval(`${ROOT} textarea[data-note-input="${u0.id}"]`, (t) => (t as HTMLTextAreaElement).value)).toBe(note);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('a note with markup is stored and shown as plain text, never as HTML', async () => {
    const s = await openStudy();
    try {
      const ch = DATASET.chapters[0]!.chapter;
      const u0 = unitsOf(ch)[0]!;
      await openChapter(s.page, ch);
      await s.page.type(`${ROOT} textarea[data-note-input="${u0.id}"]`, '<img src=x onerror="window.__pwned=1">');
      await s.page.click(`${ROOT} [data-action="save-note"][data-unit-id="${u0.id}"]`);
      await s.page.waitForSelector(`${ROOT} .av-saved-pill`, { visible: true });
      expect(await s.page.$(`${ROOT} .av-note-editor img`)).toBeNull();
      expect(await s.page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

describe('Study tab: SRS review of study cards', () => {
  it('chapter SRS shows the chapter\'s cards in order, reveals the answer with sources, and rating moves to the next card', async () => {
    const s = await openStudy();
    try {
      const ch = DATASET.chapters[0]!.chapter;
      const cards = cardsOf(ch);
      const str = getAvataraStrings('en');
      await s.page.click(`${ROOT} [data-action="chapter-srs"][data-chapter="${ch}"]`);
      await s.page.waitForSelector(`${ROOT} .av-srs-card`, { visible: true });
      expect(await text(s.page, '.av-subnav .av-badge')).toBe(`Pariccheda ${ch} · 1 / ${cards.length}`);
      const prompt = await text(s.page, '.av-srs-prompt');
      const card = cards.find((c) => c.prompt.en === prompt)!;
      expect(card).toBeDefined();
      expect(await text(s.page, '.av-srs-term')).toBe(card.paliTerm);
      expect(await s.page.$(`${ROOT} .av-srs-answer`)).toBeNull();

      await s.page.click(`${ROOT} [data-action="reveal-card"]`);
      await s.page.waitForSelector(`${ROOT} .av-srs-answer`, { visible: true });
      expect(await text(s.page, '.av-srs-answer')).toBe(norm(card.answer.en));
      expect(await text(s.page, '.av-srs-refs')).toContain(`Mūla §${card.sourceSegIds.mula}`);
      expect(await texts(s.page, '[data-rate]')).toEqual([str.studyRateAgain, str.studyRateHard, str.studyRateGood, str.studyRateEasy]);

      await s.page.click(`${ROOT} [data-rate="3"]`);
      await s.page.waitForFunction((root, want) => document.querySelector(`${root} .av-subnav .av-badge`)?.textContent?.replace(/\s+/g, ' ').trim() === want, {}, ROOT, `Pariccheda ${ch} · 2 / ${cards.length}`);
      expect(await text(s.page, '.av-srs-prompt')).not.toBe(prompt);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('rating every card of a chapter ends with the "no cards due" screen and the map shows none due there', async () => {
    const s = await openStudy();
    try {
      const ch = DATASET.chapters[0]!.chapter;
      const str = getAvataraStrings('en');
      await s.page.click(`${ROOT} [data-action="chapter-srs"][data-chapter="${ch}"]`);
      for (let guard = 0; guard < 20 && (await s.page.$(`${ROOT} [data-action="reveal-card"]`)); guard++) {
        await s.page.click(`${ROOT} [data-action="reveal-card"]`);
        await s.page.waitForSelector(`${ROOT} [data-rate="4"]`, { visible: true });
        await s.page.click(`${ROOT} [data-rate="4"]`);
        await s.page.waitForFunction((root) => !document.querySelector(`${root} [data-rate]`), {}, ROOT);
      }
      await s.page.waitForSelector(`${ROOT} .av-empty-card`, { visible: true });
      expect(await text(s.page, '.av-empty-card p')).toBe(str.studyNoDueCards);
      await s.page.click(`${ROOT} [data-action="back-map"]`);
      await waitMap(s.page);
      expect((await texts(s.page, `.av-chapter-card[data-chapter="${ch}"] .av-chapter-metrics span`))[2]).toBe('⏳ 0');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('the dimension filter limits the global SRS session to cards of that dimension', async () => {
    const s = await openStudy();
    try {
      const str = getAvataraStrings('en');
      await s.page.select(`${ROOT} select[data-filter="dimension"]`, 'tetrad_simile');
      await s.page.click(`${ROOT} [data-action="start-global-srs"]`);
      await s.page.waitForSelector(`${ROOT} .av-srs-card`, { visible: true });
      const expected = DATASET.cards.filter((c) => c.dimension === 'tetrad_simile').length;
      expect(await text(s.page, '.av-subnav .av-badge')).toBe(`1 / ${expected}`);
      for (let i = 0; i < 3; i++) {
        expect(await text(s.page, '.av-srs-card-meta .av-badge-dim')).toBe(str.studyDimensionLabels.tetrad_simile);
        await s.page.click(`${ROOT} [data-action="reveal-card"]`);
        await s.page.click(`${ROOT} [data-rate="3"]`);
        await s.page.waitForSelector(`${ROOT} [data-action="reveal-card"]`, { visible: true });
      }
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

describe('Study tab: navigation', () => {
  it('"back to map" leaves the chapter reader and the SRS view', async () => {
    const s = await openStudy();
    try {
      const ch = DATASET.chapters[0]!.chapter;
      await openChapter(s.page, ch);
      await s.page.click(`${ROOT} [data-action="start-chapter-srs"]`);
      await s.page.waitForSelector(`${ROOT} .av-srs-card`, { visible: true });
      await s.page.click(`${ROOT} [data-action="back-map"]`);
      await waitMap(s.page);
      expect(await s.page.$(`${ROOT} .av-srs-card`)).toBeNull();
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  for (const from of ['map', 'chapter'] as const) {
    it(`the games button on the ${from} opens the Games tab filtered to that chapter`, async () => {
      const s = await openStudy();
      try {
        const ch = 10;
        if (from === 'map') {
          await s.page.click(`${ROOT} [data-action="chapter-game"][data-chapter="${ch}"]`);
        } else {
          await openChapter(s.page, ch);
          await s.page.click(`${ROOT} [data-action="jump-chapter-game"]`);
        }
        await s.page.waitForSelector(`${ROOT} [data-game-chapter-filter]`, { visible: true });
        expect(await s.page.$eval(`${ROOT} [data-game-chapter-filter]`, (e) => (e as HTMLSelectElement).value)).toBe(String(ch));
        expect(await s.page.$eval(`${ROOT} [data-av-tab="game"]`, (b) => b.getAttribute('aria-selected'))).toBe('true');
        expect(await s.page.evaluate(() => location.hash)).toBe('#/study-abhidhammavatara/game');
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });
  }
});

describe('Study tab: languages and small screens', () => {
  for (const lang of ['pt', 'es'] as const) {
    it(`[${lang}] the map, the chapter reader and the SRS follow the language`, async () => {
      const s = await openStudy({ lang });
      try {
        const str = getAvataraStrings(lang);
        const ch = DATASET.chapters[0]!;
        expect(await text(s.page, '.av-section-heading h2')).toBe(str.studyOverviewTitle);
        expect(await texts(s.page, '.av-act-title')).toEqual(DATASET.acts.map((a) => a.title[lang]));
        await openChapter(s.page, ch.chapter);
        expect(await text(s.page, '.av-chapter-banner h2')).toBe(`${ch.paliSubhead} — ${ch.title[lang]}`);
        expect(await text(s.page, '[data-action="back-map"]')).toBe(str.studyBackToMap);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });
  }

  it('PHONE 375px: map, chapter reader and SRS card never overflow horizontally', async () => {
    const s = await openStudy({ viewport: PHONE });
    try {
      const overflow = () => s.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(await overflow()).toBeLessThanOrEqual(0);
      await openChapter(s.page, DATASET.chapters[0]!.chapter);
      expect(await overflow()).toBeLessThanOrEqual(0);
      await s.page.click(`${ROOT} [data-action="start-chapter-srs"]`);
      await s.page.waitForSelector(`${ROOT} .av-srs-card`, { visible: true });
      await s.page.click(`${ROOT} [data-action="reveal-card"]`);
      await s.page.waitForSelector(`${ROOT} [data-rate]`, { visible: true });
      expect(await overflow()).toBeLessThanOrEqual(0);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});
