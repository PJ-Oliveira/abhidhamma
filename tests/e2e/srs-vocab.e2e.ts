import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Page } from 'puppeteer';
import { assertSiteServed, launchBrowser, openSite, type LaunchedBrowser, type PageSession } from './helpers.js';

/**
 * Area 2 — vocabulary SM-2 mode (src/srs.ts).
 * Expected values come from data/srs/vocabulary.json and from the SM-2 formulas documented in srs.ts:
 *   fail (q<3): repetitions=0, interval=1            pass: reps0→1d, reps1→6d, else round(interval*EF), reps+1
 *   EF' = max(1.3, EF + 0.1 - (5-q)(0.08+(5-q)0.02))      buttons: Again=0, Hard=3, Good=4, Easy=5   queue limit = 20
 */

interface VCard {
  id: string;
  h: string;
  pos: string;
  freq: number;
  en: string;
  pt: string;
  es: string;
  usage: string;
  grammar: string;
  root?: string;
  rank: number;
}
const vocabFile = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../data/srs/vocabulary.json'), 'utf8')) as {
  meta: { count: number };
  cards: VCard[];
};
const BY_RANK = [...vocabFile.cards].sort((a, b) => a.rank - b.rank);
const DAY = 86400000;

const LABELS = {
  en: { ratings: ['Again', 'Hard', 'Good', 'Easy'], freq: 'Frequency', tap: 'Tap to reveal', complete: 'Session complete! 🎉', reviewed: 'Reviewed today', retention: 'Retention' },
  pt: { ratings: ['Novamente', 'Difícil', 'Bom', 'Fácil'], freq: 'Frequência', tap: 'Toque para revelar', complete: 'Sessão concluída! 🎉', reviewed: 'Revisados hoje', retention: 'Retenção' },
  es: { ratings: ['Otra vez', 'Difícil', 'Bien', 'Fácil'], freq: 'Frecuencia', tap: 'Toca para revelar', complete: '¡Sesión completa! 🎉', reviewed: 'Revisados hoy', retention: 'Retención' },
} as const;

const QUALITY = { again: 0, hard: 3, good: 4, easy: 5 } as const;
function ef(prev: number, q: number): number {
  return Math.max(1.3, prev + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
}

interface StoredCard {
  id: string;
  interval: number;
  repetitions: number;
  easeFactor: number;
  nextReview: number;
  lastReview: number;
}

// ── page helpers ─────────────────────────────────────────────────────────────

async function setLang(page: Page, lang: 'en' | 'pt' | 'es'): Promise<void> {
  await page.click('.rail-btn[data-panel="settings"]');
  await page.waitForSelector('#setting-lang', { visible: true });
  await page.select('#setting-lang', lang);
  await page.waitForFunction((l) => JSON.parse(localStorage.getItem('atp.settings.v1') || '{}').uiLang === l, {}, lang);
}

async function openVocab(
  browser: LaunchedBrowser['browser'],
  lang: 'en' | 'pt' | 'es' = 'en',
  beforeSrs?: (page: Page) => Promise<void>,
  opts: { expectCard?: boolean } = {},
): Promise<PageSession> {
  const s = await openSite(browser);
  await setLang(s.page, lang);
  if (beforeSrs) {
    await beforeSrs(s.page);
    await s.page.reload({ waitUntil: 'load' });
    await s.page.waitForSelector('.node-label.leaf');
  }
  await s.page.click('.rail-btn[data-panel="srs"]');
  if (opts.expectCard === false) await s.page.waitForSelector('#srs-full-body .srs-empty', { visible: true });
  else await s.page.waitForSelector('#srs-full-body .srs-headword', { visible: true });
  // The app ignores shortcuts while a BUTTON has focus (the rail button just clicked): click a neutral spot like a user would.
  await s.page.click('#srs-full-body .srs-stats');
  return s;
}

interface VocabView {
  stats: string[];
  progress: string;
  barWidth: string;
  headword: string;
  pos: string;
  freq: string;
  tap: string;
  frontDisplay: string;
  backDisplay: string;
  ratingsDisplay: string;
  ratingLabels: string[];
  cardDisplay: string;
  emptyDisplay: string;
  emptyText: string;
}
async function view(page: Page): Promise<VocabView> {
  return page.evaluate(() => {
    const q = (s: string) => document.querySelector(`#srs-full-body ${s}`) as HTMLElement | null;
    const txt = (s: string) => (q(s)?.textContent ?? '').trim();
    return {
      stats: [...document.querySelectorAll('#srs-full-body .srs-stat')].map((e) => (e.textContent ?? '').trim()),
      progress: txt('.srs-progress-text'),
      barWidth: q('.srs-progress-bar')!.style.width,
      headword: txt('.srs-front .srs-headword'),
      pos: txt('.srs-front .srs-pos'),
      freq: txt('.srs-front .srs-freq'),
      tap: txt('.srs-front .srs-tap'),
      frontDisplay: q('.srs-front')!.style.display,
      backDisplay: q('.srs-back')!.style.display,
      ratingsDisplay: q('.srs-ratings')!.style.display,
      ratingLabels: [...document.querySelectorAll('#srs-full-body .srs-ratings .srs-btn')].map((e) => (e.textContent ?? '').trim()),
      cardDisplay: q('.srs-card')!.style.display,
      emptyDisplay: q('.srs-empty')!.style.display,
      emptyText: (q('.srs-empty')?.innerText ?? '').replace(/\s+/g, ' ').trim(),
    };
  });
}
async function stored(page: Page): Promise<Map<string, StoredCard>> {
  const raw = await page.evaluate(() => localStorage.getItem('atp.srs.v1'));
  return new Map((JSON.parse(raw ?? '[]') as StoredCard[]).map((c) => [c.id, c]));
}
async function storedStats(page: Page): Promise<Record<string, number | string>> {
  return JSON.parse((await page.evaluate(() => localStorage.getItem('atp.srs.stats.v1'))) ?? '{}');
}
async function waitProgress(page: Page, text: string): Promise<void> {
  await page.waitForFunction((t) => document.querySelector('#srs-full-body .srs-progress-text')?.textContent === t, {}, text);
}
async function flipByClick(page: Page): Promise<void> {
  await page.click('#srs-full-body .srs-card');
  await page.waitForFunction(() => (document.querySelector('#srs-full-body .srs-ratings') as HTMLElement).style.display === 'flex');
}
async function rate(page: Page, grade: keyof typeof QUALITY): Promise<void> {
  await page.click(`#srs-full-body .srs-btn-${grade}`);
}
function expectClean(s: PageSession): void {
  expect(s.pageErrors).toEqual([]);
  expect(s.consoleErrors).toEqual([]);
  expect(s.httpErrors).toEqual([]);
}
function seed(cards: VCard[], mk: (c: VCard, i: number) => Partial<StoredCard>): string {
  return JSON.stringify(
    cards.map((c, i) => ({ id: c.id, interval: 6, repetitions: 2, easeFactor: 2.5, nextReview: 1, lastReview: 1, ...mk(c, i) })),
  );
}

describe('vocabulary SRS (area 2)', () => {
  let launched: LaunchedBrowser;
  beforeAll(async () => {
    await assertSiteServed();
    launched = await launchBrowser();
  });
  afterAll(async () => {
    await launched?.close();
  });

  describe('data source sanity (vocabulary.json)', () => {
    it('has 780 cards with unique ranks 1..780 so "queue = first 20 by rank" is checkable', () => {
      expect(vocabFile.meta.count).toBe(780);
      expect(vocabFile.cards).toHaveLength(780);
      expect(BY_RANK.map((c) => c.rank)).toEqual(Array.from({ length: 780 }, (_, i) => i + 1));
      expect(BY_RANK[0]!.h).toBe('ti');
      expect(BY_RANK[1]!.h).toBe('na');
    });
  });

  describe('initial state', () => {
    it('fresh profile: stats 📚0 🎯0% 🔥0d, progress "0 / 20" (width 0%), front of rank-1 card, back/ratings hidden', async () => {
      const s = await openVocab(launched.browser);
      try {
        const v = await view(s.page);
        const c = BY_RANK[0]!;
        expect(v.stats).toEqual(['📚 0', '🎯 0%', '🔥 0d']);
        expect(v.progress).toBe('0 / 20');
        expect(v.barWidth).toBe('0%');
        expect(v.headword).toBe(c.h);
        expect(v.pos).toBe(c.pos);
        expect(v.freq).toBe(`Frequency: ${c.freq.toLocaleString('en-US')}`);
        expect(v.tap).toBe('Tap to reveal');
        expect(v.frontDisplay).toBe('block');
        expect(v.backDisplay).toBe('none');
        expect(v.ratingsDisplay).toBe('none');
        expect(v.cardDisplay).toBe('block');
        expect(v.emptyDisplay).toBe('none');
        expect(await s.page.evaluate(() => localStorage.getItem('atp.srs.v1'))).toBeNull();
        expectClean(s);
      } finally {
        await s.dispose();
      }
    });

    it('loads vocabulary.json exactly once with HTTP 200', async () => {
      const s = await openSite(launched.browser);
      try {
        const resp = await s.page.evaluate(async () => {
          const names = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.includes('data/srs/vocabulary.json'));
          return names.length;
        });
        expect(resp).toBe(1);
        expect(s.httpErrors).toEqual([]);
      } finally {
        await s.dispose();
      }
    });

    it('the queue is the 20 lowest-rank cards: reloading after rating card k moves to rank k+1 (skips rated), still 20 long', async () => {
      const s = await openVocab(launched.browser);
      try {
        await flipByClick(s.page);
        await rate(s.page, 'good');
        await waitProgress(s.page, '1 / 20');
        await s.page.reload({ waitUntil: 'load' });
        await s.page.click('.rail-btn[data-panel="srs"]');
        await s.page.waitForSelector('#srs-full-body .srs-headword', { visible: true });
        const v = await view(s.page);
        expect(v.headword).toBe(BY_RANK[1]!.h);
        expect(v.progress).toBe('0 / 20');
        expect(v.stats[0]).toBe('📚 1');
      } finally {
        await s.dispose();
      }
    });
  });

  describe('revealing the answer', () => {
    it('clicking the card hides the front, shows the back with meaning(en)/grammar/usage and the 4 rating buttons', async () => {
      const s = await openVocab(launched.browser);
      try {
        await flipByClick(s.page);
        const c = BY_RANK[0]!;
        const v = await view(s.page);
        expect(v.frontDisplay).toBe('none');
        expect(v.backDisplay).toBe('block');
        expect(v.ratingsDisplay).toBe('flex');
        expect(v.ratingLabels).toEqual(['Again', 'Hard', 'Good', 'Easy']);
        const back = await s.page.$eval('#srs-full-body .srs-back', (b) => ({
          headword: b.querySelector('.srs-headword')!.textContent,
          meaning: b.querySelector('.srs-meaning')!.textContent,
          grammar: b.querySelector('.srs-grammar')?.textContent ?? null,
          root: b.querySelector('.srs-root')?.textContent ?? null,
          usage: b.querySelector('.srs-usage')?.textContent ?? null,
        }));
        expect(back).toEqual({ headword: c.h, meaning: c.en, grammar: c.grammar, root: null, usage: c.usage });
        expect(v.progress).toBe('0 / 20');
        expectClean(s);
      } finally {
        await s.dispose();
      }
    });

    it('a card with a root (rank 3 "atthi") shows "√ root" on the back', async () => {
      const s = await openVocab(launched.browser);
      try {
        for (let i = 0; i < 2; i++) {
          await flipByClick(s.page);
          await rate(s.page, 'good');
          await waitProgress(s.page, `${i + 1} / 20`);
        }
        await flipByClick(s.page);
        const c = BY_RANK[2]!;
        expect(c.h).toBe('atthi');
        expect(await s.page.$eval('#srs-full-body .srs-back .srs-root', (e) => e.textContent)).toBe(`√ ${c.root}`);
      } finally {
        await s.dispose();
      }
    });

    it('Space and Enter reveal the answer (keyboard); rating keys do nothing before reveal', async () => {
      const s = await openVocab(launched.browser);
      try {
        await s.page.keyboard.press('3');
        expect((await view(s.page)).progress).toBe('0 / 20');
        expect((await view(s.page)).backDisplay).toBe('none');
        await s.page.keyboard.press('Space');
        await s.page.waitForFunction(() => (document.querySelector('#srs-full-body .srs-back') as HTMLElement).style.display === 'block');
        await s.page.keyboard.press('3'); // rate Good
        await waitProgress(s.page, '1 / 20');
        await s.page.keyboard.press('Enter');
        await s.page.waitForFunction(() => (document.querySelector('#srs-full-body .srs-back') as HTMLElement).style.display === 'block');
        expect((await view(s.page)).headword).toBe(BY_RANK[1]!.h);
        expectClean(s);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('rating a card — SM-2 effects (first review of a new card)', () => {
    for (const grade of ['again', 'hard', 'good', 'easy'] as const) {
      it(`"${grade}" (q=${QUALITY[grade]}): progress 1/20, next card = rank 2, stored interval/repetitions/EF follow SM-2, stats updated`, async () => {
        const s = await openVocab(launched.browser);
        try {
          await flipByClick(s.page);
          const before = Date.now();
          await rate(s.page, grade);
          await waitProgress(s.page, '1 / 20');
          const q = QUALITY[grade];
          const v = await view(s.page);
          expect(v.barWidth).toBe('5%');
          expect(v.headword).toBe(BY_RANK[1]!.h);
          expect(v.backDisplay).toBe('none');
          expect(v.ratingsDisplay).toBe('none');
          expect(v.stats).toEqual(['📚 1', `🎯 ${q >= 3 ? 100 : 0}%`, '🔥 1d']);

          const st = (await stored(s.page)).get(BY_RANK[0]!.id)!;
          expect(st.interval).toBe(1);
          expect(st.repetitions).toBe(q >= 3 ? 1 : 0);
          expect(st.easeFactor).toBeCloseTo(ef(2.5, q), 10);
          expect(st.nextReview).toBeGreaterThanOrEqual(before + DAY);
          expect(st.nextReview).toBeLessThanOrEqual(Date.now() + DAY);
          expect(st.lastReview).toBeGreaterThanOrEqual(before);

          const stats = await storedStats(s.page);
          expect(stats.totalReviewed).toBe(1);
          expect(stats.totalToday).toBe(1);
          expect(stats.correctToday).toBe(q >= 3 ? 1 : 0);
          expect(stats.streak).toBe(1);
          expectClean(s);
        } finally {
          await s.dispose();
        }
      });
    }

    it('EF values for the 4 grades are exactly 1.7 / 2.36 / 2.5 / 2.6 (hand-computed from the SM-2 formula)', () => {
      expect(ef(2.5, 0)).toBeCloseTo(1.7, 10);
      expect(ef(2.5, 3)).toBeCloseTo(2.36, 10);
      expect(ef(2.5, 4)).toBeCloseTo(2.5, 10);
      expect(ef(2.5, 5)).toBeCloseTo(2.6, 10);
    });

    it('keyboard 1/2/3/4 map to Again/Hard/Good/Easy; counter, retention (3/4 = 75%) and stored EF follow', async () => {
      const s = await openVocab(launched.browser);
      try {
        const keys: Array<[string, number]> = [['1', 0], ['2', 3], ['3', 4], ['4', 5]];
        for (let i = 0; i < keys.length; i++) {
          await s.page.keyboard.press('Space');
          await s.page.waitForFunction(() => (document.querySelector('#srs-full-body .srs-ratings') as HTMLElement).style.display === 'flex');
          await s.page.keyboard.press(keys[i]![0]);
          await waitProgress(s.page, `${i + 1} / 20`);
        }
        const map = await stored(s.page);
        keys.forEach(([, q], i) => {
          const st = map.get(BY_RANK[i]!.id)!;
          expect(st.easeFactor, `EF of rank ${i + 1}`).toBeCloseTo(ef(2.5, q), 10);
          expect(st.repetitions).toBe(q >= 3 ? 1 : 0);
        });
        const v = await view(s.page);
        expect(v.stats).toEqual(['📚 4', '🎯 75%', '🔥 1d']);
        expect(v.barWidth).toBe('20%');
        expectClean(s);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('algorithm on already-learned cards (seeded, overdue) — right vs wrong answers', () => {
    it('overdue cards come first, in file order, before new cards; not-yet-due cards are excluded', async () => {
      const due = BY_RANK.slice(2, 6); // ranks 3..6
      const future = BY_RANK[0]!; // rank 1 learned and due tomorrow
      const s = await openVocab(launched.browser, 'en', async (page) => {
        await page.evaluate(
          (a, b) => {
            localStorage.setItem('atp.srs.v1', JSON.stringify([...JSON.parse(a), ...JSON.parse(b)]));
          },
          seed(due, () => ({})),
          seed([future], () => ({ nextReview: Date.now() + 5 * DAY, lastReview: Date.now() })),
        );
      });
      try {
        const v = await view(s.page);
        expect(v.progress).toBe('0 / 20');
        expect(v.stats[0]).toBe('📚 5');
        const seen: string[] = [];
        for (let i = 0; i < 20; i++) {
          seen.push((await view(s.page)).headword);
          await s.page.keyboard.press('Space');
          await s.page.waitForFunction(() => (document.querySelector('#srs-full-body .srs-ratings') as HTMLElement).style.display === 'flex');
          await s.page.keyboard.press('3');
          if (i < 19) await waitProgress(s.page, `${i + 1} / 20`);
        }
        const expected = [...due, ...BY_RANK.filter((c) => !due.includes(c) && c !== future).slice(0, 16)].map((c) => c.h);
        expect(seen).toEqual(expected);
        expect(seen).not.toContain(future.h);
        expectClean(s);
      } finally {
        await s.dispose();
      }
    });

    it('Good on reps=2/interval=6/EF=2.5 → interval round(6×2.5)=15, reps 3, EF 2.5; Again → reps 0, interval 1, EF 1.7', async () => {
      const cards = BY_RANK.slice(0, 2);
      const s = await openVocab(launched.browser, 'en', async (page) => {
        await page.evaluate((a) => localStorage.setItem('atp.srs.v1', a), seed(cards, () => ({})));
      });
      try {
        await flipByClick(s.page);
        const t0 = Date.now();
        await rate(s.page, 'good');
        await waitProgress(s.page, '1 / 20');
        await flipByClick(s.page);
        await rate(s.page, 'again');
        await waitProgress(s.page, '2 / 20');
        const map = await stored(s.page);
        const good = map.get(cards[0]!.id)!;
        expect(good.interval).toBe(15);
        expect(good.repetitions).toBe(3);
        expect(good.easeFactor).toBeCloseTo(2.5, 10);
        expect(good.nextReview).toBeGreaterThanOrEqual(t0 + 15 * DAY);
        expect(good.nextReview).toBeLessThanOrEqual(Date.now() + 15 * DAY);
        const bad = map.get(cards[1]!.id)!;
        expect(bad.interval).toBe(1);
        expect(bad.repetitions).toBe(0);
        expect(bad.easeFactor).toBeCloseTo(1.7, 10);
        expect(bad.nextReview).toBeLessThanOrEqual(Date.now() + DAY);
        expectClean(s);
      } finally {
        await s.dispose();
      }
    });

    it('second repetition (reps=1) gives interval 6; Hard/Easy keep passing math (reps=2, interval 6×EF)', async () => {
      const cards = BY_RANK.slice(0, 3);
      const s = await openVocab(launched.browser, 'en', async (page) => {
        await page.evaluate((a) => localStorage.setItem('atp.srs.v1', a), seed(cards, (_c, i) => (i === 0 ? { interval: 1, repetitions: 1 } : { interval: 6, repetitions: 2 })));
      });
      try {
        for (const [i, g] of (['good', 'hard', 'easy'] as const).entries()) {
          await flipByClick(s.page);
          await rate(s.page, g);
          await waitProgress(s.page, `${i + 1} / 20`);
        }
        const map = await stored(s.page);
        const a = map.get(cards[0]!.id)!;
        expect([a.interval, a.repetitions]).toEqual([6, 2]);
        expect(a.easeFactor).toBeCloseTo(2.5, 10);
        const b = map.get(cards[1]!.id)!;
        expect([b.interval, b.repetitions]).toEqual([15, 3]);
        expect(b.easeFactor).toBeCloseTo(2.36, 10);
        const c = map.get(cards[2]!.id)!;
        expect([c.interval, c.repetitions]).toEqual([15, 3]);
        expect(c.easeFactor).toBeCloseTo(2.6, 10);
        expectClean(s);
      } finally {
        await s.dispose();
      }
    });

    it('EF never drops below 1.3 (Again at EF 1.3 stays 1.3) and Easy at 1.3 gives 1.4', async () => {
      const cards = BY_RANK.slice(0, 2);
      const s = await openVocab(launched.browser, 'en', async (page) => {
        await page.evaluate((a) => localStorage.setItem('atp.srs.v1', a), seed(cards, () => ({ easeFactor: 1.3 })));
      });
      try {
        await flipByClick(s.page);
        await rate(s.page, 'again');
        await waitProgress(s.page, '1 / 20');
        await flipByClick(s.page);
        await rate(s.page, 'easy');
        await waitProgress(s.page, '2 / 20');
        const map = await stored(s.page);
        expect(map.get(cards[0]!.id)!.easeFactor).toBeCloseTo(1.3, 10);
        expect(map.get(cards[1]!.id)!.easeFactor).toBeCloseTo(1.4, 10);
        expect(map.get(cards[1]!.id)!.interval).toBe(Math.round(6 * 1.3));
      } finally {
        await s.dispose();
      }
    });
  });

  describe('end of session', () => {
    it('after 20 ratings the card disappears and "Session complete! 🎉" shows Reviewed today: 20 / Retention: 95% (1 Again of 20)', async () => {
      const s = await openVocab(launched.browser);
      try {
        for (let i = 0; i < 20; i++) {
          await s.page.keyboard.press('Space');
          await s.page.waitForFunction(() => (document.querySelector('#srs-full-body .srs-ratings') as HTMLElement).style.display === 'flex');
          await s.page.keyboard.press(i === 7 ? '1' : '3');
          if (i < 19) await waitProgress(s.page, `${i + 1} / 20`);
        }
        await s.page.waitForFunction(() => (document.querySelector('#srs-full-body .srs-empty') as HTMLElement).style.display === 'block');
        const v = await view(s.page);
        expect(v.cardDisplay).toBe('none');
        expect(v.ratingsDisplay).toBe('none');
        expect(v.progress).toBe('20 / 20');
        expect(v.barWidth).toBe('100%');
        expect(v.emptyText).toBe('✅ Session complete! 🎉 Reviewed today: 20 Retention: 95%');
        expect(v.stats).toEqual(['📚 20', '🎯 95%', '🔥 1d']);
        const stats = await storedStats(s.page);
        expect([stats.totalReviewed, stats.totalToday, stats.correctToday, stats.streak]).toEqual([20, 20, 19, 1]);
        expect((await stored(s.page)).size).toBe(20);
        // keys after the end of the queue must not crash or change anything
        await s.page.keyboard.press('Space');
        await s.page.keyboard.press('3');
        expect((await view(s.page)).progress).toBe('20 / 20');
        expectClean(s);
      } finally {
        await s.dispose();
      }
    });

    it('when no card is due and none is new, the session starts already complete ("0 / 0", Reviewed today: 0)', async () => {
      const s = await openVocab(launched.browser, 'en', async (page) => {
        await page.evaluate((a) => localStorage.setItem('atp.srs.v1', a), seed(BY_RANK, () => ({ nextReview: Date.now() + 9 * DAY, lastReview: Date.now() })));
      }, { expectCard: false });
      try {
        const v = await view(s.page);
        expect(v.progress).toBe('0 / 0');
        expect(v.barWidth).toBe('0%');
        expect(v.emptyDisplay).toBe('block');
        expect(v.cardDisplay).toBe('none');
        expect(v.emptyText).toBe('✅ Session complete! 🎉 Reviewed today: 0 Retention: 0%');
        expect(v.stats[0]).toBe('📚 780');
      } finally {
        await s.dispose();
      }
    });
  });

  describe('persistence across reloads (localStorage)', () => {
    it('progress, learned count, retention and streak survive a reload; the next queue continues at rank 21', async () => {
      const s = await openVocab(launched.browser);
      try {
        for (let i = 0; i < 20; i++) {
          await s.page.keyboard.press('Space');
          await s.page.waitForFunction(() => (document.querySelector('#srs-full-body .srs-ratings') as HTMLElement).style.display === 'flex');
          await s.page.keyboard.press('4');
          if (i < 19) await waitProgress(s.page, `${i + 1} / 20`);
        }
        await s.page.waitForFunction(() => (document.querySelector('#srs-full-body .srs-empty') as HTMLElement).style.display === 'block');
        await s.page.reload({ waitUntil: 'load' });
        await s.page.click('.rail-btn[data-panel="srs"]');
        await s.page.waitForSelector('#srs-full-body .srs-headword', { visible: true });
        await s.page.click('#srs-full-body .srs-stats');
        const v = await view(s.page);
        expect(v.stats).toEqual(['📚 20', '🎯 100%', '🔥 1d']);
        expect(v.headword).toBe(BY_RANK[20]!.h);
        expect(v.progress).toBe('0 / 20');
        expect((await stored(s.page)).size).toBe(20);
        expect((await storedStats(s.page)).totalReviewed).toBe(20);
        expectClean(s);
      } finally {
        await s.dispose();
      }
    });

    it('corrupted localStorage (invalid JSON) is ignored: app starts clean with no errors', async () => {
      const s = await openVocab(launched.browser, 'en', async (page) => {
        await page.evaluate(() => {
          localStorage.setItem('atp.srs.v1', '{not json');
          localStorage.setItem('atp.srs.stats.v1', 'null');
        });
      });
      try {
        const v = await view(s.page);
        expect(v.stats).toEqual(['📚 0', '🎯 0%', '🔥 0d']);
        expect(v.headword).toBe('ti');
        expect(s.pageErrors).toEqual([]);
      } finally {
        await s.dispose();
      }
    });

    it('streak resets to 0 when the last session was not yesterday/today, and keeps counting when it was yesterday', async () => {
      const dayStr = (offset: number): string => {
        const d = new Date();
        d.setDate(d.getDate() + offset);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      };
      const mk = (last: string) => async (page: Page) => {
        await page.evaluate(
          (l) => localStorage.setItem('atp.srs.stats.v1', JSON.stringify({ totalReviewed: 50, streak: 7, lastSessionDate: l, correctToday: 9, totalToday: 10 })),
          last,
        );
      };
      const old = await openVocab(launched.browser, 'en', mk(dayStr(-3)));
      try {
        expect((await view(old.page)).stats).toEqual(['📚 0', '🎯 0%', '🔥 0d']);
      } finally {
        await old.dispose();
      }
      const yest = await openVocab(launched.browser, 'en', mk(dayStr(-1)));
      try {
        // streak 7 kept, but "today" counters are reset
        expect((await view(yest.page)).stats).toEqual(['📚 0', '🎯 0%', '🔥 7d']);
        await flipByClick(yest.page);
        await rate(yest.page, 'good');
        await waitProgress(yest.page, '1 / 20');
        expect((await view(yest.page)).stats).toEqual(['📚 1', '🎯 100%', '🔥 8d']);
      } finally {
        await yest.dispose();
      }
      const today = await openVocab(launched.browser, 'en', mk(dayStr(0)));
      try {
        // same-day: counters kept (9/10 = 90%), streak kept
        expect((await view(today.page)).stats).toEqual(['📚 0', '🎯 90%', '🔥 7d']);
      } finally {
        await today.dispose();
      }
    });
  });

  describe('UI language', () => {
    for (const lang of ['pt', 'es'] as const) {
      it(`${lang}: front/back/rating labels and the card meaning follow the language (setLang)`, async () => {
        const s = await openVocab(launched.browser, lang);
        try {
          const L = LABELS[lang];
          const c = BY_RANK[0]!;
          const v = await view(s.page);
          expect(v.tap).toBe(L.tap);
          expect(v.freq).toMatch(new RegExp(`^${L.freq}: 53[.,]240$`));
          await flipByClick(s.page);
          const v2 = await view(s.page);
          expect(v2.ratingLabels).toEqual([...L.ratings]);
          expect(await s.page.$eval('#srs-full-body .srs-meaning', (e) => e.textContent)).toBe(c[lang]);
          expectClean(s);
        } finally {
          await s.dispose();
        }
      });
    }

    it('switching language while the answer is revealed keeps it revealed and re-renders the meaning/labels', async () => {
      const s = await openVocab(launched.browser, 'en');
      try {
        await flipByClick(s.page);
        const c = BY_RANK[0]!;
        expect(await s.page.$eval('#srs-full-body .srs-meaning', (e) => e.textContent)).toBe(c.en);
        await s.page.click('.rail-btn[data-panel="settings"]');
        await s.page.select('#setting-lang', 'pt');
        await s.page.click('.rail-btn[data-panel="srs"]');
        await s.page.waitForFunction((m) => document.querySelector('#srs-full-body .srs-meaning')?.textContent === m, {}, c.pt);
        const v = await view(s.page);
        expect(v.backDisplay).toBe('block');
        expect(v.ratingsDisplay).toBe('flex');
        expect(v.ratingLabels).toEqual([...LABELS.pt.ratings]);
        expect(v.progress).toBe('0 / 20');
        expectClean(s);
      } finally {
        await s.dispose();
      }
    });

    it('the completion text is localized (pt) after finishing the queue', async () => {
      const s = await openVocab(launched.browser, 'pt', async (page) => {
        await page.evaluate((a) => localStorage.setItem('atp.srs.v1', a), seed(BY_RANK, () => ({ nextReview: Date.now() + 9 * DAY, lastReview: Date.now() })));
      }, { expectCard: false });
      try {
        const v = await view(s.page);
        expect(v.emptyText).toBe(`✅ ${LABELS.pt.complete} ${LABELS.pt.reviewed}: 0 ${LABELS.pt.retention}: 0%`);
      } finally {
        await s.dispose();
      }
    });
  });
});
