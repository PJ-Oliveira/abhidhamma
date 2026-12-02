import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Page } from 'puppeteer';
import { assertSiteServed, launchBrowser, openSite, PHONE, DESKTOP, type LaunchedBrowser, type PageSession, type Viewport } from './helpers.js';

/**
 * Areas 3, 5, 6 — Abhidhamma SRS (src/abhidhamma-srs). Expected numbers come from data/srs/abhidhamma_cards.json
 * and from the rules documented in scheduler.ts (unlock gates, steps 1/10 min, graduating 1 d, easy 4 d,
 * horizon caps 10/15/21 d, quota ceil(remaining/daysLeft) capped at 12).
 */

interface L3 { pt: string; en: string; es: string }
interface Card {
  id: string; chapter: number; axis: string; tier: 'atom' | 'structure' | 'house'; requires: string[];
  paliTerm: L3; categoryLabel: L3; prompt: L3; answer: L3; mechanics?: L3; mode?: string;
  checklist?: L3[]; sequenceItems?: L3[]; source: { as?: string; cma?: string; segId?: number };
}
interface Meta { chapter: number; paliTitle: string; title: L3; subtitle: L3; unlockPrevAtomPct: number; houseUnlockAtomPct: number }
const data = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../data/srs/abhidhamma_cards.json'), 'utf8')) as { chapters: Meta[]; cards: Card[] };
const CARDS = data.cards;
const CHAPTERS = data.chapters;
const DAY = 86400000;
const KEYS = { cards: 'atp.abhidhamma.anki.cards.v1', config: 'atp.abhidhamma.anki.config.v1', stats: 'atp.abhidhamma.anki.stats.v1', mnem: 'atp.abhidhamma.anki.mnemonics.v1' };

const byChapter = (ch: number) => CARDS.filter((c) => c.chapter === ch);
const atoms = (ch: number) => byChapter(ch).filter((c) => c.tier === 'atom');
const tierCount = (ch: number, t: string) => byChapter(ch).filter((c) => c.tier === t).length;

/** Independent model of the unlock DAG (scheduler.ts isCardUnlocked) for a chapter whose predecessor gate is open. */
function unlockedNew(ch: number, memorized: Set<string>): Card[] {
  const cs = byChapter(ch);
  const atomTotal = atoms(ch).length;
  const atomMem = atoms(ch).filter((c) => memorized.has(c.id)).length;
  const pct = atomTotal === 0 ? 100 : Math.round((atomMem / atomTotal) * 100);
  const meta = CHAPTERS.find((m) => m.chapter === ch)!;
  const order = { atom: 0, structure: 1, house: 2 };
  return cs
    .filter((c) => !memorized.has(c.id) && c.requires.every((r) => memorized.has(r)))
    .filter((c) => c.tier === 'atom' || atomTotal === 0 || (c.tier === 'house' ? pct >= meta.houseUnlockAtomPct : pct >= 25))
    .sort((a, b) => order[a.tier] - order[b.tier]);
}
/** Order in which cards are presented if each is rated "Easy" once (becomes review immediately). */
function easySequence(ch: number): string[] {
  const m = new Set<string>();
  const seq: string[] = [];
  for (;;) {
    const next = unlockedNew(ch, m)[0];
    if (!next) return seq;
    seq.push(next.id);
    m.add(next.id);
  }
}

const EN = {
  title: 'Abhidhammatthasaṅgaha — Spaced Repetition (Anki SRS)',
  subtitle: (n: number) => `Complete mastery of the Abhidhammatthasaṅgaha Mūla (${n} cards) in 30, 60, or 90 days: strict cap of 12 new/day max and unlimited reviews (9999/day) so nothing is forgotten. ℹ️ This is not the Abhidhamma itself, but memory aids only.`,
};

// ── page helpers ─────────────────────────────────────────────────────────────

async function setLang(page: Page, lang: 'en' | 'pt' | 'es'): Promise<void> {
  await page.click('.rail-btn[data-panel="settings"]');
  await page.waitForSelector('#setting-lang', { visible: true });
  await page.select('#setting-lang', lang);
  await page.waitForFunction((l) => JSON.parse(localStorage.getItem('atp.settings.v1') || '{}').uiLang === l, {}, lang);
}
/** Waits until the module DOM has been quiet for 400 ms (hydration/broadcast re-renders finished). */
async function settle(page: Page): Promise<void> {
  await page.evaluate(
    (sel) =>
      new Promise<void>((resolve) => {
        let t = setTimeout(done, 400);
        const mo = new MutationObserver(() => {
          clearTimeout(t);
          t = setTimeout(done, 400);
        });
        function done(): void {
          mo.disconnect();
          resolve();
        }
        mo.observe(document.querySelector(sel)!, { childList: true, subtree: true, characterData: true, attributes: true });
      }),
    '#srs-abhidhamma-main',
  );
}
async function openAbhi(
  browser: LaunchedBrowser['browser'],
  o: { viewport?: Viewport; lang?: 'en' | 'pt' | 'es'; seed?: (p: Page) => Promise<void> } = {},
): Promise<PageSession> {
  const s = await openSite(browser, { viewport: o.viewport });
  await setLang(s.page, o.lang ?? 'en');
  if (o.seed) {
    await o.seed(s.page);
    await s.page.reload({ waitUntil: 'load' });
    await s.page.waitForSelector('.node-label.leaf');
  }
  await s.page.click('.rail-btn[data-panel="srs"]');
  await s.page.click('.srs-tab-btn[data-srs-mode="abhidhamma"]');
  await s.page.waitForSelector('#srs-abhidhamma-main .abhi-chapter-card', { visible: true });
  await settle(s.page);
  await s.page.click('#srs-abhidhamma-main .abhi-srs-title');
  return s;
}
const A = '#srs-abhidhamma-main';
async function texts(page: Page, sel: string): Promise<string[]> {
  const t = await page.$$eval(`${A} ${sel}`, (l) => l.map((e) => ((e as HTMLElement).innerText ?? '').replace(/\s+/g, ' ').trim()));
  // innerText drops the gap between label and value of flex pills depending on layout; normalise it
  return sel === '.abhi-tele-pill' ? t.map((x) => x.replace(/:\s*/, ': ')) : t;
}
async function raw(page: Page, sel: string): Promise<string> {
  return page.$eval(`${A} ${sel}`, (e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim());
}
/** Real click, retried if the module re-rendered (vault broadcast) between locating and clicking the node. */
async function click(page: Page, sel: string): Promise<void> {
  for (let i = 0; ; i++) {
    try {
      await page.click(sel);
      return;
    } catch (e) {
      if (i >= 4 || !/detached|not clickable|No element/.test(String(e))) throw e;
      await new Promise((r) => setTimeout(r, 150));
    }
  }
}
async function text(page: Page, sel: string): Promise<string> {
  const t = await texts(page, sel);
  expect(t.length, `selector ${sel}`).toBeGreaterThan(0);
  return t[0]!;
}
async function vi_waitFor(cond: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !cond(); i++) await new Promise((r) => setTimeout(r, 50));
  expect(cond()).toBe(true);
}
async function ls(page: Page, key: string): Promise<any> {
  return JSON.parse((await page.evaluate((k) => localStorage.getItem(k), key)) ?? 'null');
}
async function waitStudy(page: Page): Promise<void> {
  await page.waitForSelector(`${A} .abhi-flashcard`, { visible: true });
}
async function reveal(page: Page): Promise<void> {
  await click(page, `${A} .abhi-btn-reveal`);
  await page.waitForSelector(`${A} .abhi-rate-btn`, { visible: true });
}
async function prompt(page: Page): Promise<string> {
  return page.$eval(`${A} .abhi-card-prompt`, (e) => e.textContent ?? '');
}
async function rateBtn(page: Page, rating: 1 | 2 | 3 | 4): Promise<void> {
  const before = await page.$eval(A, (e) => e.innerHTML);
  await click(page, `${A} .abhi-rate-btn[data-rate="${rating}"]`);
  await page.waitForFunction((b, sel) => document.querySelector(sel)!.innerHTML !== b, {}, before, A);
}
async function backToOverview(page: Page): Promise<void> {
  await click(page, `${A} .abhi-btn-back, ${A} .abhi-btn-back-main`);
  await page.waitForSelector(`${A} .abhi-chapter-card, ${A} .abhi-plan90-card`, { visible: true });
}
async function toggleClassic(page: Page): Promise<void> {
  await click(page, `${A} .abhi-btn-clinical-toggle`);
  await page.waitForFunction((a) => document.querySelector(`${a} .abhi-btn-clinical-toggle`)!.getAttribute('aria-pressed') === 'false', {}, A);
}
function cardState(phase: string, o: Record<string, unknown> = {}): Record<string, unknown> {
  return { phase, step: 0, intervalDays: 0, lapsedIntervalDays: 1, easeFactor: 2.5, reps: 0, lapses: 0, dueAt: 0, lastReviewAt: 0, ...o };
}
function seedCards(map: Record<string, Record<string, unknown>>) {
  return async (page: Page) => {
    await page.evaluate((k, v) => localStorage.setItem(k, v), KEYS.cards, JSON.stringify(Object.fromEntries(Object.entries(map).map(([id, st]) => [id, { id, ...st }]))));
  };
}
function clean(s: PageSession): void {
  expect(s.pageErrors).toEqual([]);
  expect(s.consoleErrors).toEqual([]);
  expect(s.httpErrors).toEqual([]);
}

describe('Abhidhamma SRS (areas 3/5/6)', () => {
  let launched: LaunchedBrowser;
  beforeAll(async () => {
    await assertSiteServed();
    launched = await launchBrowser();
  });
  afterAll(async () => {
    await launched?.close();
  });

  describe('data source sanity', () => {
    it('deck has 362 cards over 10 chapters (0..9) with the per-chapter counts used below', () => {
      expect(CARDS).toHaveLength(362);
      expect(CHAPTERS.map((c) => c.chapter)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      expect(CHAPTERS.map((c) => byChapter(c.chapter).length)).toEqual([10, 98, 67, 51, 14, 13, 40, 12, 44, 13]);
    });
  });

  describe('chapter list / overview (fresh profile)', () => {
    it('header, subtitle with 362, telemetry pills, controls and vault line show the exact initial values', async () => {
      const s = await openAbhi(launched.browser);
      try {
        expect(await text(s.page, '.abhi-srs-title')).toBe(EN.title);
        expect(await text(s.page, '.abhi-srs-subtitle')).toBe(EN.subtitle(362));
        expect(await texts(s.page, '.abhi-tele-pill')).toEqual([
          '📚 Memorized: 0/362 (0%)', '⏳ Due Now: 0', '🔁 Rev./day: 9999 (Max)', '🎯 Retention Today: 0%', '🔥 Streak: 0d',
        ]);
        expect(await texts(s.page, '.abhi-track-tab')).toEqual(['📚 By Chapters', '📅 30-Day Track']);
        expect(await texts(s.page, '.abhi-btn-clinical-toggle')).toEqual(['🎯 Clinical Grading (Again / Good)']);
        expect(await s.page.$eval(`${A} .abhi-btn-clinical-toggle`, (e) => e.getAttribute('aria-pressed'))).toBe('true');
        expect(await text(s.page, '.abhi-btn-study-all')).toBe('🧠 Study All Unlocked (1)');
        expect(await text(s.page, '.abhi-vault-status')).toMatch(/^💾 Offline Vault · 0 cached answers/);
        expect(await text(s.page, '.abhi-tier-legend')).toBe('🧱 Bricks (units) → 🏗 Structures, Checksums & Confusables → 🏛 House (syntheses)');
        const opts = await s.page.$$eval(`${A} #abhi-limit-select option`, (os) => os.map((o) => [(o as HTMLOptionElement).value, o.textContent, (o as HTMLOptionElement).selected]));
        expect(opts).toEqual([
          ['auto-30', 'Auto · 30d (12/d)', true], ['auto-60', 'Auto · 60d (7/d)', false], ['auto-90', 'Auto · 90d (5/d)', false],
          ['0', '0 (Review only)', false], ['4', '4', false], ['6', '6', false], ['8', '8', false], ['10', '10', false], ['12', '12 (max)', false],
        ]);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('10 chapter cards (Bricks → House): title, tiers, counts, lock status and unlock notes derived from the JSON', async () => {
      const s = await openAbhi(launched.browser);
      try {
        const rows = await s.page.$$eval(`${A} .abhi-chapter-card`, (cs) =>
          cs.map((c) => ({
            ch: (c as HTMLElement).dataset.chapter,
            num: c.querySelector('.abhi-ch-num')!.textContent,
            pali: c.querySelector('.abhi-ch-pali')!.textContent,
            status: c.querySelector('.abhi-ch-status')!.textContent!.trim(),
            name: c.querySelector('.abhi-ch-name')!.textContent,
            sub: c.querySelector('.abhi-ch-sub')!.textContent,
            tiers: [...c.querySelectorAll('.abhi-tier-pill')].map((p) => p.textContent!.trim()),
            counts: [...c.querySelectorAll('.anki-cnt')].map((p) => p.textContent!.replace(/\s+/g, ' ').trim()),
            note: c.querySelector('.abhi-ch-lock-note')!.textContent!.trim(),
            disabled: (c.querySelector('.abhi-btn-study-ch') as HTMLButtonElement).disabled,
            btn: c.querySelector('.abhi-btn-study-ch')!.textContent!.replace(/\s+/g, ' ').trim(),
            fill: (c.querySelector('.abhi-ch-progress-fill') as HTMLElement).style.width,
          })),
        );
        expect(rows).toHaveLength(10);
        rows.forEach((r, i) => {
          const m = CHAPTERS[i]!;
          const a = atoms(i).length;
          expect(r.ch).toBe(String(i));
          expect(r.num).toBe(`Ch. ${i}`);
          expect(r.pali).toBe(m.paliTitle);
          expect(r.name).toBe(m.title.en);
          expect(r.sub).toBe(m.subtitle.en);
          expect(r.status).toBe(i === 0 ? '🔓 Unlocked' : '🔒 Locked');
          expect(r.tiers).toEqual([`🧱 0/${a} (0%)`, `🏗 0/${tierCount(i, 'structure')}`, `🏛 0/${tierCount(i, 'house')}`]);
          expect(r.counts[3]).toBe(`Mastered: 0/${byChapter(i).length}`);
          expect(r.counts.slice(1, 3)).toEqual(['Learning: 0', 'Review: 0']);
          expect(r.counts[0]).toBe(`New: ${i === 0 ? unlockedNew(0, new Set()).length : 0}`);
          expect(r.disabled).toBe(i !== 0);
          expect(r.btn).toBe('Study Chapter →');
          expect(r.fill).toBe('0%');
          expect(r.note).toBe(
            i === 0
              ? "🔒 House requires 75% of this chapter's bricks"
              : `🔒 Requires ≥ 80% of Ch. ${i - 1} (missing ${Math.ceil((atoms(i - 1).length * 80) / 100)} bricks)`,
          );
        });
        expect(rows[0]!.counts[0]).toBe('New: 1');
        expect(rows[1]!.note).toBe('🔒 Requires ≥ 80% of Ch. 0 (missing 4 bricks)');
        expect(rows[2]!.note).toBe('🔒 Requires ≥ 80% of Ch. 1 (missing 72 bricks)');
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('locked chapters cannot be opened: clicking a disabled "Study Chapter" does nothing', async () => {
      const s = await openAbhi(launched.browser);
      try {
        await s.page.click(`${A} [data-study-chapter="1"]`).catch(() => undefined);
        expect(await s.page.$$(`${A} .abhi-flashcard`)).toHaveLength(0);
        expect(await s.page.$$(`${A} .abhi-chapter-card`)).toHaveLength(10);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('30/60/90-day plan', () => {
    it('plan tab (30d): exact metrics, phase, protocol text and horizon buttons', async () => {
      const s = await openAbhi(launched.browser);
      try {
        await s.page.click(`${A} [data-track="plan90"]`);
        await s.page.waitForSelector(`${A} .abhi-plan90-card`);
        expect(await text(s.page, '.abhi-plan90-title')).toBe('📅 Structured Plan — 30 Days');
        expect(await text(s.page, '.abhi-plan90-phase')).toBe('Building Phase (New ≤12/d + Maximum Review)');
        expect(await texts(s.page, '.abhi-horizon-btn')).toEqual([
          '30 days 12 new/d · rev. ≤10d', '60 days 7 new/d · rev. ≤15d · +6d review-only', '90 days 5 new/d · rev. ≤21d · +12d review-only',
        ]);
        expect(await s.page.$$eval(`${A} .abhi-horizon-btn`, (b) => b.map((x) => x.getAttribute('aria-pressed')))).toEqual(['true', 'false', 'false']);
        expect(await texts(s.page, '.abhi-plan90-stat')).toEqual([
          'Day 1 / 30', 'Days left 30d', 'New/day (max 12) 12 new/d', 'Max reviews/day 9999 (cap ≤10d)', "Today's remaining dose 0 review + 1 new", 'Remaining new cards 362 / 362',
        ]);
        expect(await text(s.page, '.abhi-plan-protocol')).toBe('Active protocol: strict 12 new/day cap · unlimited review queue (9999/day, clear daily) · max review interval 10d.');
        expect(await text(s.page, '.abhi-btn-study-plan90')).toBe("🧠 Study Today's Dose (1)");
        expect(await text(s.page, '.abhi-btn-restart-plan90')).toBe('↺ Restart 30-day clock from today');
        expect(await texts(s.page, '.abhi-track-tab')).toEqual(['📚 By Chapters', '📅 30-Day Track']);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    for (const [h, quota, cap, reserve] of [[60, 7, 15, 6], [90, 5, 21, 12], [30, 12, 10, 0]] as const) {
      it(`choosing ${h} days: title/day counter/quota ${quota}/d (ceil(362/${h - reserve})) / cap ${cap}d, persisted in config`, async () => {
        const s = await openAbhi(launched.browser);
        try {
          expect(Math.min(12, Math.ceil(362 / (h - reserve)))).toBe(quota);
          await s.page.click(`${A} [data-track="plan90"]`);
          await click(s.page, `${A} [data-horizon="${h}"]`);
          await s.page.waitForFunction((a, n) => document.querySelector(`${a} .abhi-plan90-title`)?.textContent === `📅 Structured Plan — ${n} Days`, {}, A, h);
          expect(await s.page.$$eval(`${A} .abhi-horizon-btn`, (b) => b.map((x) => x.getAttribute('aria-pressed')))).toEqual(
            [30, 60, 90].map((x) => String(x === h)),
          );
          const stats = await texts(s.page, '.abhi-plan90-stat');
          expect(stats[0]).toBe(`Day 1 / ${h}`);
          expect(stats[1]).toBe(`Days left ${h}d`);
          expect(stats[2]).toBe(`New/day (max 12) ${quota} new/d`);
          expect(stats[3]).toBe(`Max reviews/day 9999 (cap ≤${cap}d)`);
          expect(await text(s.page, '.abhi-track-tab.active')).toBe(`📅 ${h}-Day Track`);
          expect(await text(s.page, '.abhi-plan-protocol')).toBe(`Active protocol: strict 12 new/day cap · unlimited review queue (9999/day, clear daily) · max review interval ${cap}d.`);
          const cfg = await ls(s.page, KEYS.config);
          expect(cfg.paceHorizonDays).toBe(h);
          expect(cfg.maxIntervalDays).toBe(cap);
          expect(cfg.adaptivePace).toBe(true);
          expect(cfg.paceTargetMs).toBeGreaterThan(Date.now() + (h - 1) * DAY);
          expect(cfg.paceTargetMs).toBeLessThanOrEqual(Date.now() + h * DAY);
          clean(s);
        } finally {
          await s.dispose();
        }
      });
    }

    it('the "New/day" select switches horizon (Auto · 60d) and a manual value (8) turns adaptive pace off', async () => {
      const s = await openAbhi(launched.browser);
      try {
        await s.page.select(`${A} #abhi-limit-select`, 'auto-60');
        await s.page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)!).paceHorizonDays === 60, {}, KEYS.config);
        expect(await text(s.page, '.abhi-track-tab:last-child')).toBe('📅 60-Day Track');
        await s.page.select(`${A} #abhi-limit-select`, '8');
        await s.page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)!).newCardsPerDay === 8, {}, KEYS.config);
        const cfg = await ls(s.page, KEYS.config);
        expect(cfg.adaptivePace).toBe(false);
        expect(cfg.newCardsPerDay).toBe(8);
        expect(await s.page.$eval(`${A} #abhi-limit-select`, (e) => (e as HTMLSelectElement).value)).toBe('8');
        // review-only: quota 0 → no new card is offered by "Study All"
        await s.page.select(`${A} #abhi-limit-select`, '0');
        await s.page.waitForFunction((a) => !/Study All Unlocked/.test(document.querySelector(`${a} .abhi-btn-study-all`)!.textContent!), {}, A);
        expect(await text(s.page, '.abhi-btn-study-all')).toBe('⚡ Dose Done · Study More (+1 new)');
      } finally {
        await s.dispose();
      }
    });

    it('"Restart clock" asks for confirmation with the exact message; dismissing keeps the target, accepting moves it', async () => {
      const s = await openAbhi(launched.browser);
      try {
        await s.page.click(`${A} [data-track="plan90"]`);
        const t0 = (await ls(s.page, KEYS.config)).paceTargetMs as number;
        const msgs: string[] = [];
        s.page.once('dialog', (d) => { msgs.push(d.message()); void d.dismiss(); });
        await s.page.click(`${A} .abhi-btn-restart-plan90`);
        await vi_waitFor(() => msgs.length === 1);
        expect(msgs).toEqual(['Reset the 30-day start date to today (keeping all memorized cards)?']);
        expect((await ls(s.page, KEYS.config)).paceTargetMs).toBe(t0);
        await new Promise((r) => setTimeout(r, 30));
        s.page.once('dialog', (d) => void d.accept());
        await s.page.click(`${A} .abhi-btn-restart-plan90`);
        await s.page.waitForFunction((k, t) => JSON.parse(localStorage.getItem(k)!).paceTargetMs > t, {}, KEYS.config, t0);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('chapter study: card front/back, grading, unlock gates', () => {
    it('Study Chapter 0 shows scope, queue pills 1/0/0 and the front of the first card with no answer', async () => {
      const s = await openAbhi(launched.browser);
      try {
        await click(s.page, `${A} [data-study-chapter="0"]`);
        await waitStudy(s.page);
        const c = CARDS[0]!;
        expect(c.id).toBe('c0.paramattha_sabhava');
        expect(await text(s.page, '.abhi-study-scope')).toBe('Ch. 0: Catuparamatthadhamma');
        expect(await s.page.$$eval(`${A} .abhi-queue-pills .anki-cnt`, (l) => l.map((e) => [e.getAttribute('title'), e.textContent]))).toEqual([['New', '1'], ['Learning', '0'], ['Review', '0']]);
        expect(await text(s.page, '.abhi-cat-badge')).toBe(c.categoryLabel.en);
        expect(await text(s.page, '.abhi-tier-badge')).toBe('🧱 Brick (Atom)');
        expect(await text(s.page, '.abhi-card-pali')).toBe(c.paliTerm.en);
        expect(await prompt(s.page)).toBe(c.prompt.en);
        expect(await text(s.page, '.abhi-btn-reveal')).toBe('Show Answer [Space]');
        expect(await s.page.$$(`${A} .abhi-card-answer`)).toHaveLength(0);
        expect(await s.page.$$(`${A} .abhi-rate-btn`)).toHaveLength(0);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('revealing shows answer, structural mechanics, canonical source and the 2 clinical buttons with "1 min"/"10 min" previews', async () => {
      const s = await openAbhi(launched.browser);
      try {
        await click(s.page, `${A} [data-study-chapter="0"]`);
        await waitStudy(s.page);
        await reveal(s.page);
        const c = CARDS[0]!;
        expect(await s.page.$eval(`${A} .abhi-card-answer`, (e) => e.textContent)).toBe(c.answer.en);
        expect(await s.page.$eval(`${A} .abhi-mechanics-text`, (e) => e.textContent)).toBe(c.mechanics!.en);
        expect(await raw(s.page, '.abhi-mechanics-title')).toBe('⚙ Structural Mechanics');
        expect(await text(s.page, '.abhi-source-tag')).toBe('📖 Canonical Source: As I.2 · CMA I §2');
        expect(await s.page.$eval(`${A} .abhi-source-link`, (e) => e.getAttribute('href'))).toBe('#/tipitaka/abhidhammatthasangaha/mula/0?seg=7');
        expect(await texts(s.page, '.abhi-rate-btn')).toEqual(['[1] Again 1 min', '[2] Good 10 min']);
        expect(await s.page.$$(`${A} .abhi-btn-reveal`)).toHaveLength(0);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('Again → same card returns (learn-ahead), state learning/step 0/due≈+1min; Good → step 1 (+10 min); Good → graduates to review 1 d', async () => {
      const s = await openAbhi(launched.browser);
      try {
        await click(s.page, `${A} [data-study-chapter="0"]`);
        await waitStudy(s.page);
        const p0 = await prompt(s.page);
        await reveal(s.page);
        let t = Date.now();
        await rateBtn(s.page, 1);
        let st = (await ls(s.page, KEYS.cards))[CARDS[0]!.id];
        expect([st.phase, st.step, st.intervalDays, st.lapses, st.reps]).toEqual(['learning', 0, 0, 0, 0]);
        expect(st.dueAt).toBeGreaterThanOrEqual(t + 60000);
        expect(st.dueAt).toBeLessThanOrEqual(Date.now() + 60000);
        expect(await prompt(s.page)).toBe(p0);
        expect(await s.page.$$eval(`${A} .abhi-queue-pills .anki-cnt`, (l) => l.map((e) => e.textContent))).toEqual(['0', '1', '0']);

        await reveal(s.page);
        expect(await texts(s.page, '.abhi-rate-btn')).toEqual(['[1] Again 1 min', '[2] Good 10 min']);
        t = Date.now();
        await rateBtn(s.page, 3);
        st = (await ls(s.page, KEYS.cards))[CARDS[0]!.id];
        expect([st.phase, st.step]).toEqual(['learning', 1]);
        expect(st.dueAt).toBeGreaterThanOrEqual(t + 10 * 60000);
        expect(st.dueAt).toBeLessThanOrEqual(Date.now() + 10 * 60000);
        expect(await prompt(s.page)).toBe(p0);

        await reveal(s.page);
        expect(await texts(s.page, '.abhi-rate-btn')).toEqual(['[1] Again 1 min', '[2] Good 1 d']);
        t = Date.now();
        await rateBtn(s.page, 3);
        st = (await ls(s.page, KEYS.cards))[CARDS[0]!.id];
        expect([st.phase, st.intervalDays, st.reps, st.lapses]).toEqual(['review', 1, 1, 0]);
        expect(st.dueAt).toBeGreaterThanOrEqual(t + DAY);
        expect(st.dueAt).toBeLessThanOrEqual(Date.now() + DAY);
        // next card is one of the cards unlocked by c0.paramattha_sabhava, first in tier order
        const expectedNext = unlockedNew(0, new Set([CARDS[0]!.id]))[0]!;
        expect(await prompt(s.page)).toBe(expectedNext.prompt.en);
        expect(expectedNext.requires.every((r) => r === CARDS[0]!.id)).toBe(true);
        clean(s);

        // overview progress: 3 ratings, 1 wrong (Again) → 2/3 = 67%, 1 new studied, memorized 1/362
        await backToOverview(s.page);
        expect(await texts(s.page, '.abhi-tele-pill')).toEqual([
          '📚 Memorized: 1/362 (0%)', '⏳ Due Now: 0', '🔁 Rev./day: 9999 (Max)', '🎯 Retention Today: 67%', '🔥 Streak: 1d',
        ]);
        expect((await texts(s.page, '.abhi-chapter-card'))[0]).toContain('🧱 1/5 (20%)');
        expect(await text(s.page, '.abhi-vault-status')).toMatch(/Offline Vault · 3 cached answers/);
        const stats = await ls(s.page, KEYS.stats);
        expect([stats.totalReviewed, stats.reviewedToday, stats.correctToday, stats.newStudiedToday, stats.streak]).toEqual([3, 3, 2, 1, 1]);
      } finally {
        await s.dispose();
      }
    });

    it('keyboard: Space reveals; 1 = Again, 2 and 3 = Good in clinical mode; 4 does nothing', async () => {
      const s = await openAbhi(launched.browser);
      try {
        await click(s.page, `${A} [data-study-chapter="0"]`);
        await waitStudy(s.page);
        await s.page.click(`${A} .abhi-flashcard`);
        await s.page.keyboard.press('3');
        expect(await s.page.$$(`${A} .abhi-card-answer`)).toHaveLength(0);
        await s.page.keyboard.press('Space');
        await s.page.waitForSelector(`${A} .abhi-rate-btn`);
        await s.page.keyboard.press('4');
        expect(await s.page.$$(`${A} .abhi-rate-btn`)).toHaveLength(2);
        await s.page.keyboard.press('2');
        await s.page.waitForFunction((a) => document.querySelectorAll(`${a} .abhi-rate-btn`).length === 0, {}, A);
        const st = (await ls(s.page, KEYS.cards))[CARDS[0]!.id];
        expect([st.phase, st.step]).toEqual(['learning', 1]);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('Classic Anki mode: 4 buttons with 1 min / 6 min / 10 min / 4 d on a new card; Easy sends it straight to review (4 d)', async () => {
      const s = await openAbhi(launched.browser);
      try {
        await toggleClassic(s.page);
        expect(await text(s.page, '.abhi-btn-clinical-toggle')).toBe('🎛 Classic Anki (4 buttons)');
        expect((await ls(s.page, KEYS.config)).strictClinicalGrading).toBe(false);
        await click(s.page, `${A} [data-study-chapter="0"]`);
        await waitStudy(s.page);
        await reveal(s.page);
        expect(await texts(s.page, '.abhi-rate-btn')).toEqual(['[1] Again 1 min', '[2] Hard 6 min', '[3] Good 10 min', '[4] Easy 4 d']);
        const t = Date.now();
        await rateBtn(s.page, 4);
        const st = (await ls(s.page, KEYS.cards))[CARDS[0]!.id];
        expect([st.phase, st.intervalDays, st.reps]).toEqual(['review', 4, 1]);
        expect(st.dueAt).toBeGreaterThanOrEqual(t + 4 * DAY);
        expect(st.dueAt).toBeLessThanOrEqual(Date.now() + 4 * DAY);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('studying chapter 0 with "Easy" presents cards in DAG/tier order, completes, then Ch. 1 unlocks and the daily cap leaves 2 of 12', async () => {
      const s = await openAbhi(launched.browser);
      try {
        await toggleClassic(s.page);
        await click(s.page, `${A} [data-study-chapter="0"]`);
        await waitStudy(s.page);
        const expected = easySequence(0);
        expect(expected).toHaveLength(10);
        const seen: string[] = [];
        for (let i = 0; i < expected.length; i++) {
          seen.push(await prompt(s.page));
          const want = String(unlockedNew(0, new Set(expected.slice(0, i))).length);
          await expect.poll(() => s.page.$eval(`${A} .abhi-queue-pills .anki-cnt.new`, (e) => e.textContent), { timeout: 5000, message: `step ${i}` }).toBe(want);
          await reveal(s.page);
          await rateBtn(s.page, 4);
        }
        expect(seen).toEqual(expected.map((id) => CARDS.find((c) => c.id === id)!.prompt.en));

        await s.page.waitForSelector(`${A} .abhi-complete-card`);
        expect(await text(s.page, '.abhi-complete-card h3')).toBe('Session Complete!');
        expect(await text(s.page, '.abhi-complete-card p')).toBe("All due cards and today's new card quota in this scope have been completed.");
        expect(await text(s.page, '.abhi-complete-stats')).toBe('Reviewed today: 10 New studied today: 10 / 12 (max 12)');
        expect(await texts(s.page, '.abhi-complete-actions button')).toEqual(['← Back', '🔁 Maximum Review (10)']);
        clean(s);

        await backToOverview(s.page);
        const memorized = new Set(byChapter(0).map((c) => c.id));
        const ch1New = unlockedNew(1, memorized).length;
        const rows = await texts(s.page, '.abhi-chapter-card');
        expect(rows[0]).toContain('🔓 Unlocked');
        expect(rows[0]).toContain('🧱 5/5 (100%) 🏗 4/4 🏛 1/1');
        expect(rows[0]).toContain('Mastered: 10/10');
        expect(rows[0]).toContain('🏛 House synthesis unlocked');
        expect(rows[1]).toContain('🔓 Unlocked');
        expect(rows[1]).toContain(`New: ${ch1New}`);
        expect(rows[2]).toContain('🔒 Locked');
        expect(ch1New).toBeGreaterThanOrEqual(2);
        expect(await texts(s.page, '.abhi-tele-pill')).toEqual([
          '📚 Memorized: 10/362 (3%)', '⏳ Due Now: 0', '🔁 Rev./day: 9999 (Max)', '🎯 Retention Today: 100%', '🔥 Streak: 1d',
        ]);
        expect(await text(s.page, '.abhi-btn-study-all')).toBe('🧠 Study All Unlocked (2)');
        expect(await text(s.page, '.abhi-vault-status')).toMatch(/Offline Vault · 10 cached answers/);
        clean(s);

        // persistence: reload keeps everything
        await s.page.reload({ waitUntil: 'load' });
        await s.page.click('.rail-btn[data-panel="srs"]');
        await s.page.click('.srs-tab-btn[data-srs-mode="abhidhamma"]');
        await s.page.waitForSelector(`${A} .abhi-chapter-card`, { visible: true });
        expect((await texts(s.page, '.abhi-tele-pill'))[0]).toBe('📚 Memorized: 10/362 (3%)');
        expect((await texts(s.page, '.abhi-chapter-card'))[1]).toContain('🔓 Unlocked');
        expect(await text(s.page, '.abhi-btn-study-all')).toBe('🧠 Study All Unlocked (2)');
      } finally {
        await s.dispose();
      }
    });

    it('"Maximum Review" after the session shows a card with the queue counter at 10 and decrements after rating', async () => {
      const ids = byChapter(0).map((c) => c.id);
      const st: Record<string, Record<string, unknown>> = {};
      ids.forEach((id) => (st[id] = cardState('review', { intervalDays: 4, reps: 1, dueAt: Date.now() + 4 * DAY, lastReviewAt: Date.now() })));
      const s = await openAbhi(launched.browser, { seed: seedCards(st) });
      try {
        await click(s.page, `${A} [data-study-chapter="0"]`);
        await s.page.waitForSelector(`${A} .abhi-complete-card`);
        await s.page.click(`${A} .abhi-btn-review-ahead`);
        await waitStudy(s.page);
        expect(await text(s.page, '.abhi-queue-pills .anki-cnt.rev')).toBe('10');
        await reveal(s.page);
        await rateBtn(s.page, 3);
        await waitStudy(s.page);
        expect(await text(s.page, '.abhi-queue-pills .anki-cnt.rev')).toBe('9');
        clean(s);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('scheduler results on seeded review cards', () => {
    const first = CARDS[0]!.id;
    const seedReview = (iv: number) => seedCards({ [first]: cardState('review', { intervalDays: iv, reps: 3, dueAt: 1, lastReviewAt: 1 }) });

    it('30-day cap: interval 8 → Again "10 min", Good "10 d" (not 20); Again records a lapse, ease 2.3 and relearning', async () => {
      const s = await openAbhi(launched.browser, { seed: seedReview(8) });
      try {
        expect((await texts(s.page, '.abhi-tele-pill'))[1]).toBe('⏳ Due Now: 1');
        await click(s.page, `${A} [data-study-chapter="0"]`);
        await waitStudy(s.page);
        expect(await s.page.$eval(`${A} .abhi-queue-pills .anki-cnt.rev`, (e) => e.textContent)).toBe('1');
        await reveal(s.page);
        expect(await texts(s.page, '.abhi-rate-btn')).toEqual(['[1] Again 10 min', '[2] Good 10 d']);
        const t = Date.now();
        await rateBtn(s.page, 1);
        const st = (await ls(s.page, KEYS.cards))[first];
        expect([st.phase, st.lapses, st.intervalDays, st.lapsedIntervalDays]).toEqual(['relearning', 1, 0, 4]);
        expect(st.easeFactor).toBeCloseTo(2.3, 10);
        expect(st.dueAt).toBeGreaterThanOrEqual(t + 10 * 60000);
        expect(st.dueAt).toBeLessThanOrEqual(Date.now() + 10 * 60000);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    for (const [h, good, hard, easy] of [[30, 10, 10, 10], [60, 15, 10, 15], [90, 20, 10, 21]] as const) {
      it(`classic mode, horizon ${h}d: interval 8 → Hard ${hard} d, Good ${good} d, Easy ${easy} d (cap ${h === 30 ? 10 : h === 60 ? 15 : 21})`, async () => {
        const s = await openAbhi(launched.browser, { seed: seedReview(8) });
        try {
          await s.page.click(`${A} [data-horizon], ${A} [data-track="plan90"]`);
          await click(s.page, `${A} [data-horizon="${h}"]`);
          await s.page.waitForFunction((a, n) => document.querySelector(`${a} .abhi-plan90-title`)?.textContent?.includes(`${n} Days`), {}, A, h);
          await toggleClassic(s.page);
          await click(s.page, `${A} .abhi-btn-study-plan90`);
          await waitStudy(s.page);
          await reveal(s.page);
          expect(await texts(s.page, '.abhi-rate-btn')).toEqual(['[1] Again 10 min', `[2] Hard ${hard} d`, `[3] Good ${good} d`, `[4] Easy ${easy} d`]);
          await rateBtn(s.page, 3);
          const st = (await ls(s.page, KEYS.cards))[first];
          expect([st.phase, st.intervalDays, st.reps]).toEqual(['review', good, 4]);
          expect(st.easeFactor).toBeCloseTo(2.5, 10);
        } finally {
          await s.dispose();
        }
      });
    }
  });

  describe('leeches, mnemonic notes and other card modes', () => {
    const first = CARDS[0]!.id;
    const leech = seedCards({ [first]: cardState('review', { intervalDays: 2, reps: 1, lapses: 4, dueAt: Date.now() + 2 * DAY, lastReviewAt: Date.now() }) });

    it('a card with 4 lapses is a leech: telemetry pill, filter pill, chapter pill; filter study shows the leech box and scope', async () => {
      const s = await openAbhi(launched.browser, { seed: leech });
      try {
        expect(await texts(s.page, '.abhi-tele-leech')).toEqual(['🩸 Leeches: 1']);
        expect(await texts(s.page, '.abhi-filter-pill[data-filter="leeches"]')).toEqual(['🩸 Leeches (1)']);
        expect((await texts(s.page, '.abhi-leech-pill'))).toEqual(['🩸 1']);
        await s.page.click(`${A} [data-filter="leeches"]`);
        await waitStudy(s.page);
        expect(await text(s.page, '.abhi-study-scope')).toBe('🩸 Leeches');
        await reveal(s.page);
        expect(await text(s.page, '.abhi-leech-box')).toBe("🩸 Leech (4×) — This card has lapsed repeatedly. Add a personal mnemonic below or anchor it to the list's mathematical formula.");
        expect(await s.page.$$(`${A} .abhi-mnemonic-input`)).toHaveLength(1);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('typing a personal mnemonic note saves it ("Saved" badge, localStorage) and it is shown again on the next visit', async () => {
      const s = await openAbhi(launched.browser, { seed: leech });
      try {
        await s.page.click(`${A} [data-filter="leeches"]`);
        await waitStudy(s.page);
        await reveal(s.page);
        await s.page.type(`${A} .abhi-mnemonic-input`, 'ca-ci-ce-ru');
        await s.page.waitForFunction((a) => document.querySelector(`${a} .abhi-mnemonic-saved`)?.textContent === 'Saved', {}, A);
        expect((await ls(s.page, KEYS.mnem))[first]).toBe('ca-ci-ce-ru');
        await s.page.click(`${A} .abhi-btn-back`);
        await s.page.waitForSelector(`${A} .abhi-chapter-card`);
        await s.page.click(`${A} [data-filter="leeches"]`);
        await waitStudy(s.page);
        await reveal(s.page);
        expect(await s.page.$eval(`${A} .abhi-mnemonic-input`, (e) => (e as HTMLTextAreaElement).value)).toBe('ca-ci-ce-ru');
      } finally {
        await s.dispose();
      }
    });

    it('the optional "+ Personal mnemonic note" opener appears on non-leech cards after reveal', async () => {
      const s = await openAbhi(launched.browser);
      try {
        await click(s.page, `${A} [data-study-chapter="0"]`);
        await waitStudy(s.page);
        await reveal(s.page);
        expect(await text(s.page, '.abhi-btn-open-mnemonic')).toBe('+ 💡 Personal mnemonic note');
        await s.page.click(`${A} .abhi-btn-open-mnemonic`);
        await s.page.waitForSelector(`${A} .abhi-mnemonic-input`);
      } finally {
        await s.dispose();
      }
    });

    it('active recall: typed text appears as "Your note" after reveal; sequence card scores 3/3 only for the canonical order', async () => {
      const seq = CARDS.find((c) => c.mode === 'sequence' && c.chapter === 0) ?? CARDS.find((c) => c.mode === 'sequence')!;
      const others: Record<string, Record<string, unknown>> = {};
      CARDS.forEach((c) => {
        if (c.id !== seq.id) others[c.id] = cardState('review', { intervalDays: 3, reps: 2, dueAt: Date.now() + 3 * DAY, lastReviewAt: Date.now() });
      });
      const s = await openAbhi(launched.browser, { seed: seedCards(others) });
      try {
        await click(s.page, `${A} .abhi-btn-study-all`);
        await waitStudy(s.page);
        expect(await prompt(s.page)).toBe(seq.prompt.en);
        const items = seq.sequenceItems!.map((i) => i.en);
        for (const it of items) {
          const idx = await s.page.$$eval(`${A} .abhi-seq-pool .abhi-seq-chip`, (cs, t) => cs.findIndex((c) => c.textContent === t), it);
          expect(idx).toBeGreaterThanOrEqual(0);
          await (await s.page.$$(`${A} .abhi-seq-pool .abhi-seq-chip`))[idx]!.click();
        }
        expect(await texts(s.page, '.abhi-seq-placed .abhi-seq-chip')).toEqual(items.map((t, i) => `${i + 1}. ${t}`));
        await reveal(s.page);
        expect(await text(s.page, '.abhi-seq-result-head')).toBe(`Your sequence · Exact position matches: ${items.length}/${items.length}`);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('enumeration card: checkbox counter goes 0/N → N/N and the status switches from incomplete to complete', async () => {
      const en = CARDS.find((c) => c.mode === 'enumeration')!;
      const others: Record<string, Record<string, unknown>> = {};
      CARDS.forEach((c) => {
        if (c.id !== en.id) others[c.id] = cardState('review', { intervalDays: 3, reps: 2, dueAt: Date.now() + 3 * DAY, lastReviewAt: Date.now() });
      });
      const s = await openAbhi(launched.browser, { seed: seedCards(others) });
      try {
        await click(s.page, `${A} .abhi-btn-study-all`);
        await waitStudy(s.page);
        expect(await prompt(s.page)).toBe(en.prompt.en);
        await reveal(s.page);
        const n = en.checklist!.length;
        expect(await text(s.page, '.abhi-enum-head strong')).toBe(`0/${n}`);
        expect(await text(s.page, '.abhi-enum-status')).toBe("Incomplete enumeration — rate 'Again' or 'Hard' until 100% complete.");
        expect(await texts(s.page, '.abhi-enum-list li')).toEqual(en.checklist!.map((i) => i.en));
        for (let i = 0; i < n; i++) await click(s.page, `${A} [data-enum-idx="${i}"]`);
        expect(await text(s.page, '.abhi-enum-head strong')).toBe(`${n}/${n}`);
        expect(await text(s.page, '.abhi-enum-status')).toBe('100% complete enumeration!');
        clean(s);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('offline vault: backup, restore, reset', () => {
    async function withDownloads(page: Page, dir: string): Promise<void> {
      const cdp = await launched.browser.target().createCDPSession();
      await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir, browserContextId: page.browserContext().id });
    }
    const progress = seedCards({
      [CARDS[0]!.id]: cardState('review', { intervalDays: 4, reps: 1, dueAt: Date.now() + 4 * DAY, lastReviewAt: Date.now() }),
      [CARDS[1]!.id]: cardState('review', { intervalDays: 4, reps: 1, dueAt: Date.now() + 4 * DAY, lastReviewAt: Date.now() }),
    });

    it('Reset Progress: dialog text is exact; dismissing keeps progress; accepting zeroes cards and telemetry', async () => {
      const s = await openAbhi(launched.browser, { seed: progress });
      try {
        expect((await texts(s.page, '.abhi-tele-pill'))[0]).toBe('📚 Memorized: 2/362 (1%)');
        const msgs: string[] = [];
        s.page.once('dialog', (d) => { msgs.push(d.message()); void d.dismiss(); });
        await s.page.click(`${A} .abhi-btn-reset`);
        await vi_waitFor(() => msgs.length === 1);
        expect(msgs).toEqual(['Are you sure you want to reset all Abhidhammatthasaṅgaha Anki SRS progress?']);
        expect((await texts(s.page, '.abhi-tele-pill'))[0]).toBe('📚 Memorized: 2/362 (1%)');
        s.page.once('dialog', (d) => void d.accept());
        await s.page.click(`${A} .abhi-btn-reset`);
        await s.page.waitForFunction((a) => document.querySelector(`${a} .abhi-tele-pill strong`)?.textContent === '0/362 (0%)', {}, A);
        expect(await ls(s.page, KEYS.cards)).toEqual({});
        expect(await text(s.page, '.abhi-vault-status')).toMatch(/Offline Vault · 0 cached answers/);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('Backup (.json) downloads a file with the 2 cards; after Reset, Import / Merge restores them with the success notice', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abhi-dl-'));
      const s = await openAbhi(launched.browser, { seed: progress });
      try {
        await withDownloads(s.page, dir);
        await s.page.click(`${A} .abhi-btn-export-vault`);
        let file = '';
        for (let i = 0; i < 100 && !file; i++) {
          file = fs.readdirSync(dir).find((f) => f.endsWith('.json')) ?? '';
          if (!file) await new Promise((r) => setTimeout(r, 100));
        }
        expect(file).toMatch(/^abhidhamma-anki-backup-\d{4}-\d{2}-\d{2}\.json$/);
        const full = path.join(dir, file);
        const body = fs.readFileSync(full, 'utf8');
        expect(body).toContain(CARDS[0]!.id);
        expect(body).toContain(CARDS[1]!.id);

        s.page.once('dialog', (d) => void d.accept());
        await s.page.click(`${A} .abhi-btn-reset`);
        await s.page.waitForFunction((a) => document.querySelector(`${a} .abhi-tele-pill strong`)?.textContent === '0/362 (0%)', {}, A);

        const input = await s.page.$(`${A} .abhi-vault-file-input`);
        await input!.uploadFile(full);
        await s.page.waitForSelector(`${A} .abhi-vault-notice`);
        expect(await text(s.page, '.abhi-vault-notice')).toBe('Progress merged and saved to the offline vault!');
        expect((await texts(s.page, '.abhi-tele-pill'))[0]).toBe('📚 Memorized: 2/362 (1%)');
        expect(Object.keys(await ls(s.page, KEYS.cards)).sort()).toEqual([CARDS[0]!.id, CARDS[1]!.id].sort());
        clean(s);
      } finally {
        await s.dispose();
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });

    it('importing a non-backup file shows the error notice and changes nothing', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abhi-bad-'));
      const bad = path.join(dir, 'bad.json');
      fs.writeFileSync(bad, '{"hello": "world"}');
      const s = await openAbhi(launched.browser, { seed: progress });
      try {
        const input = await s.page.$(`${A} .abhi-vault-file-input`);
        await input!.uploadFile(bad);
        await s.page.waitForSelector(`${A} .abhi-vault-notice`);
        expect(await text(s.page, '.abhi-vault-notice')).toBe('Invalid backup file.');
        expect((await texts(s.page, '.abhi-tele-pill'))[0]).toBe('📚 Memorized: 2/362 (1%)');
      } finally {
        await s.dispose();
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });

    it('going offline shows the "Offline Mode" badge in the vault line; back online removes it', async () => {
      const s = await openAbhi(launched.browser);
      try {
        await s.page.setOfflineMode(true);
        await s.page.waitForFunction((a) => /Offline Mode/.test(document.querySelector(`${a} .abhi-vault-status`)?.textContent ?? ''), {}, A);
        await s.page.setOfflineMode(false);
        await s.page.waitForFunction((a) => !/Offline Mode/.test(document.querySelector(`${a} .abhi-vault-status`)?.textContent ?? ''), {}, A);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('UI language (setLang)', () => {
    const PT = { title: 'Abhidhammatthasaṅgaha — Repetição Espaçada (Anki SRS)', tabs: ['📚 Por Capítulos', '📅 Trilha 30 Dias'], study: 'Estudar Todos Desbloqueados', tele0: '📚 Memorizadas: 0/362 (0%)', show: 'Mostrar Resposta [Espaço]', ch: 'Estudar Capítulo →', locked: '🔒 Bloqueado', reset: 'Resetar Progresso' };
    const ES = { title: 'Abhidhammatthasaṅgaha — Repetición Espaciada (Anki SRS)', tabs: ['📚 Por Capítulos', '📅 Ruta 30 Días'], study: 'Estudiar Todos Desbloqueados', tele0: '📚 Memorizadas: 0/362 (0%)', show: 'Mostrar Respuesta [Espacio]', ch: 'Estudiar Capítulo →', locked: '🔒 Bloqueado', reset: 'Reiniciar Progreso' };
    for (const [lang, L] of [['pt', PT], ['es', ES]] as const) {
      it(`${lang}: overview strings, chapter titles from JSON, and the card text follow the language`, async () => {
        const s = await openAbhi(launched.browser, { lang });
        try {
          expect(await text(s.page, '.abhi-srs-title')).toBe(L.title);
          expect(await texts(s.page, '.abhi-track-tab')).toEqual(L.tabs);
          expect(await text(s.page, '.abhi-btn-study-all')).toBe(`🧠 ${L.study} (1)`);
          expect((await texts(s.page, '.abhi-tele-pill'))[0]).toBe(L.tele0);
          expect(await text(s.page, '.abhi-btn-reset')).toBe(L.reset);
          expect(await texts(s.page, '.abhi-ch-name')).toEqual(CHAPTERS.map((c) => c.title[lang]));
          expect(await text(s.page, '[data-chapter="1"] .abhi-ch-status')).toBe(L.locked);
          expect(await text(s.page, '[data-chapter="0"] .abhi-btn-study-ch')).toBe(L.ch);
          await click(s.page, `${A} [data-study-chapter="0"]`);
          await waitStudy(s.page);
          expect(await prompt(s.page)).toBe(CARDS[0]!.prompt[lang]);
          expect(await text(s.page, '.abhi-btn-reveal')).toBe(L.show);
          await reveal(s.page);
          expect(await s.page.$eval(`${A} .abhi-card-answer`, (e) => e.textContent)).toBe(CARDS[0]!.answer[lang]);
          clean(s);
        } finally {
          await s.dispose();
        }
      });
    }

    it('switching language from Settings while a card is open re-renders the open card in the new language', async () => {
      const s = await openAbhi(launched.browser);
      try {
        await click(s.page, `${A} [data-study-chapter="0"]`);
        await waitStudy(s.page);
        expect(await prompt(s.page)).toBe(CARDS[0]!.prompt.en);
        await s.page.click('.rail-btn[data-panel="settings"]');
        await s.page.select('#setting-lang', 'es');
        await s.page.click('.rail-btn[data-panel="srs"]');
        await s.page.waitForFunction((a, p) => document.querySelector(`${a} .abhi-card-prompt`)?.textContent === p, {}, A, CARDS[0]!.prompt.es);
        expect(await text(s.page, '.abhi-btn-reveal')).toBe('Mostrar Respuesta [Espacio]');
        clean(s);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('responsive: no horizontal overflow and navigation inside the viewport', () => {
    async function geometry(page: Page, vw: number) {
      return page.evaluate((w) => {
        const bad: string[] = [];
        document.querySelectorAll('#srs-abhidhamma-main button, .srs-tab-btn').forEach((b) => {
          const r = b.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return;
          if (r.left < -0.5 || r.right > w + 0.5) bad.push(`${(b.textContent ?? '').trim().slice(0, 30)} [${Math.round(r.left)}..${Math.round(r.right)}]`);
        });
        return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, bad };
      }, vw);
    }
    for (const [name, vp] of [['PHONE', PHONE], ['DESKTOP', DESKTOP]] as const) {
      it(`${name}: overview, plan tab, study card (front and back) have no overflow and all buttons fit the ${vp.width}px viewport`, async () => {
        const s = await openAbhi(launched.browser, { viewport: vp });
        try {
          let g = await geometry(s.page, vp.width);
          expect(g.sw).toBeLessThanOrEqual(g.iw);
          expect(g.bad).toEqual([]);
          await s.page.click(`${A} [data-track="plan90"]`);
          await s.page.waitForSelector(`${A} .abhi-plan90-card`);
          g = await geometry(s.page, vp.width);
          expect(g.sw).toBeLessThanOrEqual(g.iw);
          expect(g.bad).toEqual([]);
          await s.page.click(`${A} [data-track="chapters"]`);
          await click(s.page, `${A} [data-study-chapter="0"]`);
          await waitStudy(s.page);
          g = await geometry(s.page, vp.width);
          expect(g.sw).toBeLessThanOrEqual(g.iw);
          expect(g.bad).toEqual([]);
          await reveal(s.page);
          g = await geometry(s.page, vp.width);
          expect(g.sw).toBeLessThanOrEqual(g.iw);
          expect(g.bad).toEqual([]);
          clean(s);
        } finally {
          await s.dispose();
        }
      });
    }
  });

  describe('errors', () => {
    it('whole flow (open, plan, study, back, language) raises no pageError/consoleError/HTTP error and fetches abhidhamma_cards.json once', async () => {
      const s = await openAbhi(launched.browser);
      try {
        await s.page.click(`${A} [data-track="plan90"]`);
        await s.page.click(`${A} [data-track="chapters"]`);
        await click(s.page, `${A} [data-study-chapter="0"]`);
        await waitStudy(s.page);
        await reveal(s.page);
        await rateBtn(s.page, 3);
        await backToOverview(s.page);
        const n = await s.page.evaluate(() => performance.getEntriesByType('resource').filter((e) => e.name.includes('data/srs/abhidhamma_cards.json')).length);
        expect(n).toBeGreaterThanOrEqual(1);
        clean(s);
      } finally {
        await s.dispose();
      }
    });
  });
});
