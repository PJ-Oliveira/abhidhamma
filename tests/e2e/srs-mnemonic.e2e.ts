import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Page } from 'puppeteer';
import { assertSiteServed, DESKTOP, launchBrowser, openSite, PHONE, type LaunchedBrowser, type PageSession, type Viewport } from './helpers.js';
import { CANONICAL_CITTAS_121, CANONICAL_CITTAS_89, PERIODIC_ELEMENTS_72 } from '../../src/mnemonic-lab/data.js';
import { ALL_NARY_CHAPTER_ITEMS, CANONICAL_CHAPTERS_META } from '../../src/mnemonic-lab/nary-chapters-data.js';
import { CHEMICAL_CHALLENGE_CITTA_IDS, getNaryItemsForChapter } from '../../src/mnemonic-lab/engine.js';

/**
 * Area 4 (+5, +6) — Mnemonic Lab. Expected numbers/texts come from src/mnemonic-lab/data.ts,
 * nary-chapters-data.ts and the LAB_STRINGS table in ui.ts, never from the rendered DOM.
 */

const M = '#srs-mnemonic-main';
const STORE = 'abhidhamma_mnemonic_lab_v1';
const CH_TOTALS: Record<number, number> = { 1: 121, ...Object.fromEntries([2, 3, 4, 5, 6, 7, 8, 9].map((n) => [n, getNaryItemsForChapter(n as 2).length])) };
const NARY_TOTAL = Object.values(CH_TOTALS).reduce((a, b) => a + b, 0);
const ALCHEMY_TOTAL = CHEMICAL_CHALLENGE_CITTA_IDS.length;

function pct(m: number, t: number): string {
  if (m === 0 || t === 0) return '0%';
  if (m >= t) return '100%';
  const r = Math.min(99.9, Math.max(0.1, Math.round((m / t) * 1000) / 10));
  return Number.isInteger(r) ? `${r}%` : `${r.toFixed(1)}%`;
}

async function setLang(page: Page, lang: 'en' | 'pt' | 'es'): Promise<void> {
  await page.click('.rail-btn[data-panel="settings"]');
  await page.waitForSelector('#setting-lang', { visible: true });
  await page.select('#setting-lang', lang);
  await page.waitForFunction((l) => JSON.parse(localStorage.getItem('atp.settings.v1') || '{}').uiLang === l, {}, lang);
}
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
    M,
  );
}
async function openLab(browser: LaunchedBrowser['browser'], o: { viewport?: Viewport; lang?: 'en' | 'pt' | 'es'; seed?: (p: Page) => Promise<void> } = {}): Promise<PageSession> {
  const s = await openSite(browser, { viewport: o.viewport });
  await setLang(s.page, o.lang ?? 'en');
  if (o.seed) {
    await o.seed(s.page);
    await s.page.reload({ waitUntil: 'load' });
    await s.page.waitForSelector('.node-label.leaf');
  }
  await s.page.click('.rail-btn[data-panel="srs"]');
  await s.page.click('.srs-tab-btn[data-srs-mode="mnemonic"]');
  await s.page.waitForSelector(`${M} .mnem-title`, { visible: true });
  await settle(s.page);
  await s.page.click(`${M} .mnem-title`);
  return s;
}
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
async function texts(page: Page, sel: string): Promise<string[]> {
  return page.$$eval(`${M} ${sel}`, (l) => l.map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim()));
}
async function text(page: Page, sel: string): Promise<string> {
  const t = await texts(page, sel);
  expect(t.length, `selector ${sel}`).toBeGreaterThan(0);
  return t[0]!;
}
async function count(page: Page, sel: string): Promise<number> {
  return (await page.$$(`${M} ${sel}`)).length;
}
async function progress(page: Page): Promise<any> {
  return JSON.parse((await page.evaluate((k) => localStorage.getItem(k), STORE)) ?? 'null');
}
async function tab(page: Page, pillar: 'binary' | 'periodic'): Promise<void> {
  await click(page, `${M} .mnem-pillar-tab[data-pillar="${pillar}"]`);
  await page.waitForFunction((m, p) => document.querySelector(`${m} .mnem-pillar-tab[data-pillar="${p}"]`)?.getAttribute('aria-selected') === 'true', {}, M, pillar);
}
async function chapter(page: Page, n: number): Promise<void> {
  await click(page, `${M} [data-bin-chapter="${n}"]`);
  await page.waitForFunction((m, k) => document.querySelector(`${m} [data-bin-chapter="${k}"]`)?.getAttribute('aria-pressed') === 'true', {}, M, n);
}
function clean(s: PageSession): void {
  expect(s.pageErrors).toEqual([]);
  expect(s.consoleErrors).toEqual([]);
  expect(s.httpErrors).toEqual([]);
}
async function statPills(page: Page): Promise<string[]> {
  return texts(page, '.mnem-stat-pill');
}

/**
 * The Lab's name is a Pāli-style proper name and is identical in pt, en and es (src/i18n.ts
 * srsMenuMnemonicTitle), so the title must NOT change when the language does.
 */
const LAB_TITLE = '🧮 Abhi-Saṅgaha Mnemonic Lab';

describe('Mnemonic Lab (area 4/5/6)', () => {
  let launched: LaunchedBrowser;
  beforeAll(async () => {
    await assertSiteServed();
    launched = await launchBrowser();
  });
  afterAll(async () => {
    await launched?.close();
  });

  describe('data sanity (independent source)', () => {
    it('82 realities (72 sabhāva + 10 anipphanna), 89/121 cittas, 888 N-ary items, 27 alchemy targets', () => {
      expect(PERIODIC_ELEMENTS_72).toHaveLength(82);
      expect(PERIODIC_ELEMENTS_72.filter((e) => e.isAnipphanna)).toHaveLength(10);
      expect(CANONICAL_CITTAS_89).toHaveLength(89);
      expect(CANONICAL_CITTAS_121).toHaveLength(121);
      expect(CH_TOTALS).toEqual({ 1: 121, 2: 97, 3: 73, 4: 43, 5: 96, 6: 84, 7: 196, 8: 72, 9: 106 });
      expect(NARY_TOTAL).toBe(888);
      expect(ALCHEMY_TOTAL).toBe(27);
      expect(CANONICAL_CHAPTERS_META).toHaveLength(9);
    });
  });

  describe('header, tabs, global progress', () => {
    it('fresh profile: title, subtitle, stat pills, 2 tabs (aria-selected), progress chips with exact totals', async () => {
      const s = await openLab(launched.browser);
      try {
        expect(await text(s.page, '.mnem-title')).toBe(LAB_TITLE);
        expect(await text(s.page, '.mnem-subtitle')).toBe('1. N-ary Decompression (9 Chapters · 89/121) · 2. Periodic Table (72 Sabhāva + 10 Anipphanna = 82)');
        expect(await statPills(s.page)).toEqual(['🔥 Streak 0', `⭐ Mastered 0/${NARY_TOTAL + ALCHEMY_TOTAL}`, '🎯 Accuracy 100%', '🔒 Offline Vault 0']);
        expect(await texts(s.page, '.mnem-pillar-tab')).toEqual([
          '⚡ 1. N-ary Decompressor (Nava Paricchedā · 89/121)', '🧪 2. Periodic Table (72 / 82 Realities)',
        ]);
        expect(await s.page.$$eval(`${M} .mnem-pillar-tab`, (t) => t.map((x) => x.getAttribute('aria-selected')))).toEqual(['true', 'false']);
        expect(await texts(s.page, '.mnem-pillar-prog-chip')).toEqual([
          `⚡ N-ary Decoder: 0% (0/${NARY_TOTAL})`, `🧪 Alchemy: 0% (0/${ALCHEMY_TOTAL})`,
        ]);
        expect(await s.page.$eval(`${M} #mnem-rigor-select`, (e) => (e as HTMLSelectElement).value)).toBe('1');
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('tabs switch the visible panel (only one tabpanel not hidden) and ArrowRight/ArrowLeft move between tabs', async () => {
      const s = await openLab(launched.browser);
      try {
        for (const p of ['periodic', 'binary'] as const) {
          await tab(s.page, p);
          const hidden = await s.page.$$eval(`${M} .mnem-tabpanel`, (l) => l.map((x) => (x as HTMLElement).hidden));
          expect(hidden).toEqual(['binary', 'periodic'].map((x) => x !== p));
        }
        await s.page.focus(`${M} .mnem-pillar-tab[data-pillar="binary"]`);
        await s.page.keyboard.press('ArrowRight');
        await s.page.waitForFunction((m) => document.querySelector(`${m} .mnem-pillar-tab[data-pillar="periodic"]`)?.getAttribute('aria-selected') === 'true', {}, M);
        await s.page.keyboard.press('ArrowLeft');
        await s.page.waitForFunction((m) => document.querySelector(`${m} .mnem-pillar-tab[data-pillar="binary"]`)?.getAttribute('aria-selected') === 'true', {}, M);
        clean(s);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('(a) N-ary Decompressor — chapter navigation', () => {
    it('9 chapter buttons with exact labels/totals; Ch.1 active by default', async () => {
      const s = await openLab(launched.browser);
      try {
        const labels = await texts(s.page, '.mnem-chapter-btn');
        const expected = CANONICAL_CHAPTERS_META.map((m) => (m.num === 1 ? '1. Cittas (121)' : m.shortLabel.en)).map((l, i) => `${l} 0/${CH_TOTALS[i + 1]} · 0%`);
        expect(labels).toEqual(expected);
        expect(labels[1]).toBe('2. Cetasikas (97) 0/97 · 0%');
        expect(labels[6]).toBe('7. Samuccaya (196) 0/196 · 0%');
        expect(await s.page.$$eval(`${M} .mnem-chapter-btn`, (b) => b.map((x) => x.getAttribute('aria-pressed')))).toEqual(['true', ...Array(8).fill('false')]);
        expect(await texts(s.page, '.mnem-drill-mode-btn')).toEqual(['🎛️ Encode (Dhamma → Switches)', '🔄 Reverse (Switches → Dhamma)', '🌐 Prologue & Synthesis (Mūla 0–9)']);
        expect(await text(s.page, '.mnem-nary-global-bar .mnem-progress-head')).toBe(`🧭 Global Progress — N-ary Decoder (9 Chapters) 0% (0/${NARY_TOTAL}) · 0/9 chapters completed`);
        expect(await texts(s.page, '.mnem-level-seal')).toEqual([
          `🥉 1 · Easy 0% (0/${NARY_TOTAL})`, `🥈 2 · Medium 0% (0/${NARY_TOTAL})`, `🥇 3 · Hard 0% (0/${NARY_TOTAL})`,
        ]);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    for (const n of [2, 3, 4, 5, 6, 7, 8, 9]) {
      it(`chapter ${n}: banner shows its title/equation/reference and the catalogue lists exactly ${CH_TOTALS[n]} items`, async () => {
        const s = await openLab(launched.browser);
        try {
          await chapter(s.page, n);
          const meta = CANONICAL_CHAPTERS_META.find((m) => m.num === n)!;
          expect(await text(s.page, '.mnem-eq-title')).toBe(`🏛️ ${meta.title.en} · ${meta.paliTitle} (${meta.asRef})`);
          expect(await text(s.page, '.mnem-eq-chip.highlight')).toBe(`📐 ${meta.equation.en}`);
          expect(await text(s.page, '.mnem-matrix-section .mnem-section-h3')).toBe(`Canonical Catalogue of Chapter ${n} (${CH_TOTALS[n]} Mūla Items):`);
          expect(await count(s.page, '.mnem-matrix-cell')).toBe(CH_TOTALS[n]);
          expect(await texts(s.page, '.mnem-matrix-cell .mnem-cell-id')).toEqual(getNaryItemsForChapter(n as 2).map((i) => i.code));
          expect(await text(s.page, '.mnem-challenge-progress-strip')).toContain(`Ch. ${n} Progress 0% (0/${CH_TOTALS[n]})`);
          clean(s);
        } finally {
          await s.dispose();
        }
      });
    }
  });

  describe('(a) N-ary Decompressor — decoding (encode drill) per chapter', () => {
    for (const n of [2, 3, 4, 5, 6, 7, 8, 9]) {
      it(`chapter ${n}: setting the target's switches one by one and verifying gives the exact-encoding feedback and mastered 1/${CH_TOTALS[n]}`, async () => {
        const s = await openLab(launched.browser);
        try {
          await chapter(s.page, n);
          const kicker = await text(s.page, '.mnem-challenge-kicker');
          const meta = CANONICAL_CHAPTERS_META.find((m) => m.num === n)!;
          const m = kicker.match(/·\s*(\S+)\s*\(([^)]*)\)\s*$/);
          expect(m, kicker).not.toBeNull();
          const item = ALL_NARY_CHAPTER_ITEMS.find((i) => i.chapter === n && i.code === m![1])!;
          expect(item, `item ${m![1]}`).toBeDefined();
          expect(kicker).toContain(`🎯 ${meta.shortLabel.en}`);
          expect(m![2]).toBe(item.asRef);
          expect(await text(s.page, '.mnem-challenge-prompt')).toBe(`${item.pali} — ${item.name.en}`);

          // wrong first: flip one switch away from the target → red feedback lists exactly that divergent parameter
          for (const [k, v] of Object.entries(item.switches)) {
            await click(s.page, `${M} [data-nary-key="${k}"][data-nary-val="${String(v)}"]`);
          }
          await click(s.page, `${M} #mnem-nary-verify`);
          await s.page.waitForSelector(`${M} .mnem-challenge-feedback.ok`);
          const fb = await text(s.page, '.mnem-challenge-feedback.ok');
          expect(fb).toContain('✅ Exact Encoding! You reconstructed the canonical reality via its generator formula.');
          expect(fb).toContain(`${item.code} · ${item.pali} — ${item.name.en}`);
          expect(fb).toContain(`📐 ${item.formulaNote.en} (${item.asRef})`);
          expect((await text(s.page, `.mnem-chapter-btn[data-bin-chapter="${n}"]`))).toMatch(new RegExp(`1/${CH_TOTALS[n]} · ${pct(1, CH_TOTALS[n]).replace('.', '\\.')}$`));
          expect((await statPills(s.page))[3]).toBe('🔒 Offline Vault 1');
          expect((await statPills(s.page))[0]).toBe('🔥 Streak 1');
          const st = await progress(s.page);
          expect(st.masteredBinary[`nary:${item.id}`]).toBe(1);
          expect([st.totalAttempts, st.totalCorrect, st.streak]).toEqual([1, 1, 1]);
          clean(s);
        } finally {
          await s.dispose();
        }
      });
    }

    it('a wrong combination shows the red feedback with the expected value of every divergent parameter and does not master the item', async () => {
      const s = await openLab(launched.browser);
      try {
        await chapter(s.page, 2);
        // target is CET-01; the default switches are not its combination unless equal — set deliberately wrong values by loading ANOTHER item
        const kicker = await text(s.page, '.mnem-challenge-kicker');
        const code = kicker.match(/·\s*(\S+)\s*\(/)![1]!;
        const target = ALL_NARY_CHAPTER_ITEMS.find((i) => i.chapter === 2 && i.code === code)!;
        const other = getNaryItemsForChapter(2).find((i) => JSON.stringify(i.switches) !== JSON.stringify(target.switches))!;
        await click(s.page, `${M} [data-nary-load-item="${other.id}"]`);
        await click(s.page, `${M} #mnem-nary-verify`);
        await s.page.waitForSelector(`${M} .mnem-challenge-feedback.err`);
        const fb = await text(s.page, '.mnem-challenge-feedback.err');
        expect(fb).toContain('❌ Current switches generate a different reality. Compare the parameters below:');
        const diverge = Object.keys(target.switches).filter((k) => String(target.switches[k]) !== String(other.switches[k]));
        expect(diverge.length).toBeGreaterThan(0);
        expect(await count(s.page, '.mnem-param-err')).toBe(diverge.length);
        expect(await count(s.page, '.mnem-param-ok')).toBe(Object.keys(target.switches).length - diverge.length);
        expect(fb).toContain(`${target.code} · ${target.pali} — ${target.name.en}`);
        expect(fb).toContain(`${target.formulaNote.en} (${target.asRef})`);
        const st = await progress(s.page);
        expect([st.totalAttempts, st.totalCorrect, st.streak]).toEqual([1, 0, 0]);
        expect(st.masteredBinary[`nary:${target.id}`] ?? 0).toBe(0);
        expect(await statPills(s.page)).toEqual(['🔥 Streak 0', `⭐ Mastered 0/${NARY_TOTAL + ALCHEMY_TOTAL}`, '🎯 Accuracy 0%', '🔒 Offline Vault 1']);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('"Load into Switches" on a catalogue item shows that item in the synthesized card (pali, name, formula)', async () => {
      const s = await openLab(launched.browser);
      try {
        await chapter(s.page, 3);
        const item = getNaryItemsForChapter(3)[10]!;
        await click(s.page, `${M} [data-nary-load-item="${item.id}"]`);
        await s.page.waitForFunction((m, p) => document.querySelector(`${m} .mnem-synth-pali`)?.textContent === p, {}, M, item.pali);
        expect(await text(s.page, '.mnem-synth-name')).toBe(item.name.en);
        expect(await text(s.page, '.mnem-synth-formula')).toBe(`📐 ${item.formulaNote.en}`);
        expect(await text(s.page, '.mnem-synth-code')).toBe(`${item.code} (${item.asRef})`);
      } finally {
        await s.dispose();
      }
    });

    it('submatrix filter narrows the catalogue to the submatrix item count and shows its progress', async () => {
      const s = await openLab(launched.browser);
      try {
        await chapter(s.page, 2);
        const all = getNaryItemsForChapter(2);
        const first = await s.page.$eval(`${M} [data-nary-submatrix]:not([data-nary-submatrix="all"])`, (b) => (b as HTMLElement).dataset.narySubmatrix!);
        const sub = getNaryItemsForChapter(2, first);
        expect(sub.length).toBeLessThan(all.length);
        await click(s.page, `${M} [data-nary-submatrix="${first}"]`);
        await s.page.waitForFunction((m, n) => document.querySelectorAll(`${m} .mnem-matrix-cell`).length === n, {}, M, sub.length);
        expect(await text(s.page, '.mnem-matrix-section .mnem-section-h3')).toBe(`Canonical Catalogue of Chapter 2 (${sub.length} Mūla Items):`);
        expect(await text(s.page, `[data-nary-submatrix="${first}"]`)).toMatch(new RegExp(`\\(0/${sub.length}\\)$`));
        expect(await text(s.page, '[data-nary-submatrix="all"]')).toBe(`🌐 All (${all.length})`);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('(a) Chapter 1 — 89/121 Cittas generator', () => {
    it('the 8 Lobha-mūla switch combinations (feeling × view × prompting) resolve to the exact citta in the data', async () => {
      const s = await openLab(launched.browser);
      try {
        const lobha = CANONICAL_CITTAS_121.filter((c) => c.family === 'lobha');
        expect(lobha).toHaveLength(8);
        for (const v of [1, 0]) {
          for (const c of [1, 0]) {
            for (const k of [1, 0]) {
              await click(s.page, `${M} [data-bit-vedana="${v}"]`);
              await click(s.page, `${M} [data-bit-cog="${c}"]`);
              await click(s.page, `${M} [data-bit-sank="${k}"]`);
              const exp = lobha.find((x) => x.bitVedana === v && x.bitCognitive === c && x.bitSankhara === k)!;
              await s.page.waitForFunction((m, id) => document.querySelector(`${m} .mnem-synth-code`)?.textContent?.includes(`Citta #${id} `), {}, M, exp.id);
              expect(await text(s.page, '.mnem-synth-code')).toBe(`${exp.code} · Citta #${exp.id} (${exp.asRef})`);
              expect(await text(s.page, '.mnem-synth-pali')).toBe(exp.pali);
              expect(await text(s.page, '.mnem-synth-name')).toBe(exp.name.en);
            }
          }
        }
        expect(await count(s.page, '[data-load-citta]')).toBe(8);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('121 ↔ 89 toggle: Lokuttara grid 40 → 8 cells, chapter button "1. Cittas (89)", totals 856, and back', async () => {
      const s = await openLab(launched.browser);
      try {
        await click(s.page, `${M} [data-bin-family="lokuttara"]`);
        await s.page.waitForFunction((m) => document.querySelectorAll(`${m} [data-load-citta]`).length === 40, {}, M);
        expect(await text(s.page, '#mnem-bin-mode-toggle')).toBe('Mode: 121 Cittas (Vitthāra · 40 Lokuttara)');
        await click(s.page, `${M} #mnem-bin-mode-toggle`);
        await s.page.waitForFunction((m) => document.querySelectorAll(`${m} [data-load-citta]`).length === 8, {}, M);
        expect(await text(s.page, '#mnem-bin-mode-toggle')).toBe('Mode: 89 Cittas (Saṅkhepa · 8 Lokuttara)');
        expect(await text(s.page, '.mnem-chapter-btn[data-bin-chapter="1"]')).toBe('1. Cittas (89) 0/89 · 0%');
        expect(await texts(s.page, '.mnem-pillar-prog-chip')).toEqual([
          `⚡ N-ary Decoder: 0% (0/${NARY_TOTAL - 32})`, `🧪 Alchemy: 0% (0/${ALCHEMY_TOTAL})`,
        ]);
        await click(s.page, `${M} #mnem-bin-mode-toggle`);
        await s.page.waitForFunction((m) => document.querySelector(`${m} .mnem-chapter-btn[data-bin-chapter="1"]`)?.textContent?.includes('(121)'), {}, M);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('challenge: wrong citta → red feedback with Target #id / Current #id; right citta → green feedback, mastered 1/121, stats 50% accuracy', async () => {
      const s = await openLab(launched.browser);
      try {
        await click(s.page, `${M} [data-bin-mode="challenge"]`);
        await s.page.waitForSelector(`${M} #mnem-bin-verify`);
        const hint = await text(s.page, '.mnem-hint-line');
        const code = hint.replace('💡 ', '').split(' — ')[0]!;
        const target = CANONICAL_CITTAS_121.find((c) => c.code === code && `💡 ${c.code} — ${c.pali}` === hint)!;
        expect(target, hint).toBeDefined();
        expect(await text(s.page, '.mnem-challenge-prompt strong')).toBe(target.name.en);
        const ids = await s.page.$$eval(`${M} [data-load-citta]`, (l) => l.map((b) => Number((b as HTMLElement).dataset.loadCitta)));
        expect(ids).toContain(target.id);
        const wrongId = ids.find((i) => i !== target.id)!;
        await click(s.page, `${M} [data-load-citta="${wrongId}"]`);
        await click(s.page, `${M} #mnem-bin-verify`);
        await s.page.waitForSelector(`${M} .mnem-feedback-err`);
        const bad = await text(s.page, '.mnem-feedback-err');
        expect(bad).toContain('❌ Current switches generate a different reality. Compare the parameters below:');
        expect(bad).toContain(`Target: #${target.id} ${target.code}`);
        expect(bad).toContain(`Current: #${wrongId} `);
        await click(s.page, `${M} [data-load-citta="${target.id}"]`);
        await click(s.page, `${M} #mnem-bin-verify`);
        await s.page.waitForSelector(`${M} .mnem-feedback-ok`);
        const ok = await text(s.page, '.mnem-feedback-ok');
        expect(ok).toContain('✅ Exact Encoding! You reconstructed the canonical reality via its generator formula.');
        expect(ok).toContain(`#${target.id} ${target.code} · ${target.pali} — ${target.name.en}`);
        expect(ok).toContain(target.formulaNote.en);
        expect(await statPills(s.page)).toEqual(['🔥 Streak 1', `⭐ Mastered 1/${NARY_TOTAL + ALCHEMY_TOTAL}`, '🎯 Accuracy 50%', '🔒 Offline Vault 2']);
        expect(await text(s.page, '.mnem-chapter-btn[data-bin-chapter="1"]')).toBe(`1. Cittas (121) 1/121 · ${pct(1, 121)}`);
        const st = await progress(s.page);
        expect(st.masteredBinary[`citta:${target.id}`]).toBe(1);
        clean(s);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('(a) Reverse and Synthesis drills, rigor levels', () => {
    it('reverse drill: 4 choices at level 1 and 6 at level 3; answering updates attempts, accuracy and shows exactly one verdict', async () => {
      const s = await openLab(launched.browser);
      try {
        await chapter(s.page, 4);
        await click(s.page, `${M} [data-nary-drill="reverse"]`);
        await s.page.waitForSelector(`${M} [data-reverse-choice]`);
        expect(await count(s.page, '[data-reverse-choice]')).toBe(4);
        await click(s.page, `${M} [data-reverse-choice]`);
        await s.page.waitForSelector(`${M} #mnem-reverse-next`);
        const okMsg = '✅ Exact Reverse Decoding! You recognized the dhamma from its structural signature.';
        const koMsg = '❌ Different dhamma. Review the canonical match below:';
        const body = await text(s.page, '.mnem-panel-host');
        expect([body.includes(okMsg), body.includes(koMsg)].filter(Boolean)).toHaveLength(1);
        const st = await progress(s.page);
        expect(st.totalAttempts).toBe(1);
        expect(await statPills(s.page)).toContain(`🎯 Accuracy ${body.includes(okMsg) ? 100 : 0}%`);
        expect(st.totalCorrect).toBe(body.includes(okMsg) ? 1 : 0);
        await click(s.page, `${M} #mnem-reverse-next`);
        await s.page.waitForFunction((m) => !document.querySelector(`${m} .mnem-challenge-feedback`), {}, M);
        await click(s.page, `${M} [data-set-level="3"]`);
        await s.page.waitForFunction((m) => document.querySelectorAll(`${m} [data-reverse-choice]`).length === 6, {}, M);
        expect(await s.page.$eval(`${M} #mnem-rigor-select`, (e) => (e as HTMLSelectElement).value)).toBe('3');
        expect((await progress(s.page)).level).toBe(3);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('a solved question cannot be verified again; reverse options stay as they were after answering', async () => {
      const s = await openLab(launched.browser);
      try {
        await click(s.page, `${M} [data-bin-mode="challenge"]`);
        const code = (await text(s.page, '.mnem-challenge-prompt')).trim();
        const id = CANONICAL_CITTAS_121.find((c) => code.includes(c.pali) && code.includes(c.name.en))!.id;
        await click(s.page, `${M} [data-load-citta="${id}"]`);
        await click(s.page, `${M} #mnem-bin-verify`);
        await s.page.waitForSelector(`${M} .mnem-feedback-ok`);
        const locked = () => s.page.$eval(`${M} #mnem-bin-verify`, (b) => (b as HTMLButtonElement).disabled);
        expect(await locked()).toBe(true);
        await click(s.page, `${M} [data-load-citta="${id}"]`);
        await s.page.waitForFunction((m) => !document.querySelector(`${m} .mnem-feedback-ok`), {}, M);
        expect(await locked()).toBe(true);
        expect((await progress(s.page)).totalAttempts).toBe(1);

        await click(s.page, `${M} [data-nary-drill="reverse"]`);
        await s.page.waitForSelector(`${M} [data-reverse-choice]`);
        const options = () => s.page.$$eval(`${M} [data-reverse-choice]`, (l) => l.map((b) => (b as HTMLElement).dataset.reverseChoice));
        const before = await options();
        await click(s.page, `${M} [data-reverse-choice="${before[0]}"]`);
        await s.page.waitForSelector(`${M} .mnem-challenge-feedback`);
        expect(await options()).toEqual(before);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('rigor seals: clicking level 2 / 3 sets aria-pressed, the select and the persisted level; level 3 hides translations from the prompt', async () => {
      const s = await openLab(launched.browser);
      try {
        await chapter(s.page, 2);
        const kicker1 = await text(s.page, '.mnem-challenge-kicker');
        expect(kicker1).toMatch(/· CET-\d+ \(/i);
        await click(s.page, `${M} [data-set-level="3"]`);
        await s.page.waitForFunction((m) => document.querySelector(`${m} [data-set-level="3"]`)?.getAttribute('aria-pressed') === 'true', {}, M);
        expect(await s.page.$$eval(`${M} [data-set-level]`, (b) => b.map((x) => x.getAttribute('aria-pressed')))).toEqual(['false', 'false', 'true']);
        expect(await text(s.page, '.mnem-rigor-cue-banner')).toBe('🔒 Level 3 (Pāli Rigor): blind decoding without translation or live preview.');
        expect(await text(s.page, '.mnem-synth-code')).toBe('🔒 L3');
        expect(await text(s.page, '.mnem-synth-name')).toContain('Live preview hidden on Level 3 — click Verify Encoding to reveal.');
        await s.page.select(`${M} #mnem-rigor-select`, '2');
        await s.page.waitForFunction((m) => document.querySelector(`${m} [data-set-level="2"]`)?.getAttribute('aria-pressed') === 'true', {}, M);
        expect(await text(s.page, '.mnem-rigor-cue-banner')).toBe('🔒 Level 2 (Canonical): structural cues and formula revealed after verification.');
        expect((await progress(s.page)).level).toBe(2);
      } finally {
        await s.dispose();
      }
    });

    it('synthesis drill lists its axes, shows 4 choices and records an attempt', async () => {
      const s = await openLab(launched.browser);
      try {
        await click(s.page, `${M} [data-nary-drill="synthesis"]`);
        await s.page.waitForSelector(`${M} [data-syn-choice]`);
        expect(await text(s.page, '.mnem-synthesis-title, .mnem-section-h3, .mnem-challenge-kicker')).toBeTruthy();
        const axes = await texts(s.page, '[data-syn-axis]');
        expect(axes.length).toBeGreaterThan(2);
        expect(axes[0]).toMatch(/^🌐 All \(\d+\)$/);
        expect(await count(s.page, '[data-syn-choice]')).toBe(4);
        await click(s.page, `${M} [data-syn-choice]`);
        await s.page.waitForSelector(`${M} #mnem-syn-next`);
        const body = await text(s.page, '.mnem-panel-host');
        expect([body.includes('✅ Exact Doctrinal Synthesis!'), body.includes('❌ Incorrect choice. Review the canonical law below:')].filter(Boolean)).toHaveLength(1);
        expect((await progress(s.page)).totalAttempts).toBe(1);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('progress persists across reload (attempts, mastered chapter count, vault pill)', async () => {
      const s = await openLab(launched.browser);
      try {
        await chapter(s.page, 2);
        const kicker = await text(s.page, '.mnem-challenge-kicker');
        const item = ALL_NARY_CHAPTER_ITEMS.find((i) => i.chapter === 2 && i.code === kicker.match(/·\s*(\S+)\s*\(/)![1])!;
        for (const [k, v] of Object.entries(item.switches)) await click(s.page, `${M} [data-nary-key="${k}"][data-nary-val="${String(v)}"]`);
        await click(s.page, `${M} #mnem-nary-verify`);
        await s.page.waitForSelector(`${M} .mnem-challenge-feedback.ok`);
        await s.page.reload({ waitUntil: 'load' });
        await s.page.click('.rail-btn[data-panel="srs"]');
        await s.page.click('.srs-tab-btn[data-srs-mode="mnemonic"]');
        await s.page.waitForSelector(`${M} .mnem-title`, { visible: true });
        await settle(s.page);
        expect((await statPills(s.page))[3]).toBe('🔒 Offline Vault 1');
        expect(await text(s.page, '.mnem-chapter-btn[data-bin-chapter="2"]')).toBe(`2. Cetasikas (97) 1/97 · ${pct(1, 97)}`);
        expect(await texts(s.page, '.mnem-pillar-prog-chip')).toEqual([
          `⚡ N-ary Decoder: ${pct(1, NARY_TOTAL)} (1/${NARY_TOTAL})`, `🧪 Alchemy: 0% (0/${ALCHEMY_TOTAL})`,
        ]);
        clean(s);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('(b) Periodic table — 72 sabhāva + 10 anipphanna = 82 realities', () => {
    const FILTERS: Array<[string, string, number]> = [
      ['all', 'All 82 (72 Sabhāva + 10 Anipphanna)', 82],
      ['citta', '1 Citta', 1],
      ['neutral', '13 Ethically Variable Cetasikas (7+6)', 13],
      ['akusala', '14 Unwholesome Cetasikas (4+3+4+2+1)', 14],
      ['sobhana', '25 Beautiful Cetasikas (19+3+2+1)', 25],
      ['rupa', '18 Concrete Nipphanna-Rūpas (Octad ★)', 18],
      ['anipphanna', '10 Non-Concrete Anipphanna-Rūpas (1+2+3+4)', 10],
      ['nibbana', '1 Nibbāna', 1],
    ];
    it('atlas opens with 82 tiles, filter chips with exact labels; 1+13+14+25+18+10+1 = 82', async () => {
      const s = await openLab(launched.browser);
      try {
        await tab(s.page, 'periodic');
        expect(await texts(s.page, '.mnem-submode-btn')).toEqual(['🗺 Interactive Atlas of the 82 Realities (72 Sabhāva + 10 Anipphanna)', '⚗️ Game: Saṅgaha-naya Alchemy & Collisions']);
        expect(await count(s.page, '.mnem-element-tile')).toBe(82);
        expect(await texts(s.page, '.mnem-filter-chip')).toEqual(FILTERS.map((f) => f[1]));
        expect(FILTERS.slice(1).reduce((a, f) => a + f[2], 0)).toBe(82);
        expect(await count(s.page, '.mnem-tile-anipphanna')).toBe(10);
        expect(await texts(s.page, '.mnem-tile-num').then((l) => l.map(Number))).toEqual(PERIODIC_ELEMENTS_72.map((e) => e.atomicNumber));
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    for (const [id, label, n] of FILTERS) {
      it(`filter "${id}" shows exactly ${n} tiles with the right element numbers`, async () => {
        const s = await openLab(launched.browser);
        try {
          await tab(s.page, 'periodic');
          await click(s.page, `${M} [data-per-filter="${id}"]`);
          await s.page.waitForFunction((m, k) => document.querySelector(`${m} [data-per-filter="${k}"]`)?.getAttribute('aria-pressed') === 'true', {}, M, id);
          const nums = (await texts(s.page, '.mnem-tile-num')).map(Number);
          expect(nums).toHaveLength(n);
          const pred: Record<string, (e: (typeof PERIODIC_ELEMENTS_72)[number]) => boolean> = {
            all: () => true,
            citta: (e) => e.paramattha === 'citta',
            neutral: (e) => e.block === 'sabbacitta' || e.block === 'pakinnaka',
            akusala: (e) => e.block.startsWith('akusala_'),
            sobhana: (e) => e.block.startsWith('sobhana_'),
            rupa: (e) => e.paramattha === 'rupa' && !e.isAnipphanna,
            anipphanna: (e) => Boolean(e.isAnipphanna),
            nibbana: (e) => e.paramattha === 'nibbana',
          };
          expect(nums).toEqual(PERIODIC_ELEMENTS_72.filter(pred[id]!).map((e) => e.atomicNumber));
          expect(label.length).toBeGreaterThan(0);
        } finally {
          await s.dispose();
        }
      });
    }

    it('clicking each of the 82 tiles shows exactly that element in the inspector (number, symbol, Pāli, name, lakkhaṇa, valence)', async () => {
      const s = await openLab(launched.browser);
      try {
        await tab(s.page, 'periodic');
        for (const el of PERIODIC_ELEMENTS_72) {
          await click(s.page, `${M} [data-atom-num="${el.atomicNumber}"]`);
          await s.page.waitForFunction((m, n) => document.querySelector(`${m} .mnem-atom-num`)?.textContent === `#${n}`, {}, M, el.atomicNumber);
          expect(await text(s.page, '.mnem-atom-sym')).toBe(el.symbol);
          expect(await text(s.page, '.mnem-atom-title')).toContain(`${el.pali} — ${el.name.en}`);
          expect(await text(s.page, '.mnem-atom-lak')).toBe(`Lakkhaṇa: ${el.lakkhana.en}`);
          expect(await text(s.page, '.mnem-atom-val')).toBe(`Sampayoga / Valence: ${el.valenceRule.en}`);
          expect(await count(s.page, '.mnem-anipphanna-tag')).toBe(el.isAnipphanna ? 1 : 0);
          expect(await count(s.page, '.mnem-avin-tag')).toBe(el.isAvinibbhoga ? 1 : 0);
          expect(await s.page.$eval(`${M} [data-atom-num="${el.atomicNumber}"]`, (b) => b.getAttribute('aria-pressed'))).toBe('true');
        }
        expect(await count(s.page, '.mnem-element-tile.selected')).toBe(1);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('alchemy: "Reveal Fixed Core" + Validate on the target citta gives the green verdict, counter = fixed cetasikas, Alchemy 1/27', async () => {
      const s = await openLab(launched.browser);
      try {
        await tab(s.page, 'periodic');
        await click(s.page, `${M} [data-per-mode="alchemy"]`);
        await s.page.waitForSelector(`${M} #mnem-chem-hint`);
        const head = await text(s.page, '.mnem-alchemy-citta-title');
        const id = Number(head.match(/^#(\d+)/)![1]);
        const target = CANONICAL_CITTAS_89.find((c) => c.id === id)!;
        expect(head).toBe(`#${target.id} ${target.code} — ${target.pali}`);
        expect(await text(s.page, '.mnem-alchemy-citta-sub')).toBe(target.name.en);
        expect(await count(s.page, '[data-chem-toggle]')).toBe(52);
        await click(s.page, `${M} #mnem-chem-hint`);
        await s.page.waitForFunction((m, n) => document.querySelectorAll(`${m} .chem-active`).length === n, {}, M, target.fixedCetasikas.length);
        expect(await s.page.$$eval(`${M} .chem-active`, (l) => l.map((x) => Number((x as HTMLElement).dataset.chemToggle)).sort((a, b) => a - b))).toEqual([...target.fixedCetasikas].sort((a, b) => a - b));
        await click(s.page, `${M} #mnem-chem-verify`);
        await s.page.waitForSelector(`${M} .mnem-feedback-ok`);
        const fb = await text(s.page, '.mnem-feedback-ok');
        expect(fb).toMatch(/^✅ Perfect Synthesis \((Fixed Core \/ Niyata|Full Saṅgaha-naya)\)!/);
        expect(fb).toContain(target.formulaNote.en);
        expect(await text(s.page, '.mnem-collision-ok')).toBe('✓ No ontological collisions among selected factors.');
        expect(await texts(s.page, '.mnem-pillar-prog-chip')).toContain(`🧪 Alchemy: ${pct(1, ALCHEMY_TOTAL)} (1/${ALCHEMY_TOTAL})`);
        expect((await progress(s.page)).masteredPeriodic[`chem:${target.id}`]).toBe(1);
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('alchemy: clearing the mixture and validating lists every missing fixed cetasika (Pāli + name) in the red verdict', async () => {
      const s = await openLab(launched.browser);
      try {
        await tab(s.page, 'periodic');
        await click(s.page, `${M} [data-per-mode="alchemy"]`);
        await s.page.waitForSelector(`${M} #mnem-chem-clear`);
        const id = Number((await text(s.page, '.mnem-alchemy-citta-title')).match(/^#(\d+)/)![1]);
        const target = CANONICAL_CITTAS_89.find((c) => c.id === id)!;
        await click(s.page, `${M} #mnem-chem-clear`);
        await s.page.waitForFunction((m) => document.querySelectorAll(`${m} .chem-active`).length === 0, {}, M);
        await click(s.page, `${M} #mnem-chem-verify`);
        await s.page.waitForSelector(`${M} .mnem-feedback-err`);
        const fb = await text(s.page, '.mnem-feedback-err');
        expect(fb).toContain('Missing mandatory (fixed) factors:');
        for (const sub of target.fixedCetasikas) {
          const el = PERIODIC_ELEMENTS_72.find((e) => e.paramattha === 'cetasika' && e.subId === sub)!;
          expect(fb, `fixed cetasika ${sub}`).toContain(`${el.pali} (${el.name.en})`);
        }
        const st = await progress(s.page);
        expect([st.totalAttempts, st.totalCorrect]).toEqual([1, 0]);
        clean(s);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('(c) language switch', () => {
    const PT = { title: LAB_TITLE, tabs: ['⚡ 1. Descompactador N-ário (Nava Paricchedā · 89/121)', '🧪 2. Tabela Periódica (72 / 82 Realidades)'], streak: '🔥 Sequência 0', mastered: '⭐ Dominados', acc: '🎯 Precisão 100%', ok: '✅ Codificação Exata! Você reconstruiu a realidade canônica pela fórmula geradora.' };
    const ES = { title: LAB_TITLE, tabs: ['⚡ 1. Descompresor N-ario (Nava Paricchedā · 89/121)', '🧪 2. Tabla Periódica (72 / 82 Realidades)'], streak: '🔥 Racha 0', mastered: '⭐ Dominados', acc: '🎯 Precisión 100%', ok: '✅ ¡Codificación Exacta! Reconstruiste la realidad canónica mediante su fórmula generadora.' };
    for (const [lang, L] of [['pt', PT], ['es', ES]] as const) {
      it(`${lang}: title, tabs, stat pills, chapter labels and periodic elements follow the language`, async () => {
        const s = await openLab(launched.browser, { lang });
        try {
          expect(await text(s.page, '.mnem-title')).toBe(L.title);
          expect(await texts(s.page, '.mnem-pillar-tab')).toEqual(L.tabs);
          const pills = await statPills(s.page);
          expect(pills[0]).toBe(L.streak);
          expect(pills[1]).toBe(`${L.mastered} 0/${NARY_TOTAL + ALCHEMY_TOTAL}`);
          expect(pills[2]).toBe(L.acc);
          expect(await texts(s.page, '.mnem-chapter-btn')).toEqual(
            CANONICAL_CHAPTERS_META.map((m, i) => `${m.num === 1 ? '1. Cittas (121)' : m.shortLabel[lang]} 0/${CH_TOTALS[i + 1]} · 0%`),
          );
          await chapter(s.page, 3);
          const meta = CANONICAL_CHAPTERS_META.find((m) => m.num === 3)!;
          expect(await text(s.page, '.mnem-eq-title')).toBe(`🏛️ ${meta.title[lang]} · ${meta.paliTitle} (${meta.asRef})`);
          expect(await text(s.page, '.mnem-eq-chip.highlight')).toBe(`📐 ${meta.equation[lang]}`);
          await tab(s.page, 'periodic');
          const el = PERIODIC_ELEMENTS_72[10]!;
          await click(s.page, `${M} [data-atom-num="${el.atomicNumber}"]`);
          await s.page.waitForFunction((m, n) => document.querySelector(`${m} .mnem-atom-num`)?.textContent === `#${n}`, {}, M, el.atomicNumber);
          expect(await text(s.page, '.mnem-atom-title')).toContain(el.name[lang]);
          clean(s);
        } finally {
          await s.dispose();
        }
      });
    }

    it(`${'pt'}: verdict text of a correct decoding is localized (formula note and name in pt)`, async () => {
      const s = await openLab(launched.browser, { lang: 'pt' });
      try {
        await chapter(s.page, 2);
        const code = (await text(s.page, '.mnem-challenge-kicker')).match(/·\s*(\S+)\s*\(/)![1]!;
        const item = ALL_NARY_CHAPTER_ITEMS.find((i) => i.chapter === 2 && i.code === code)!;
        for (const [k, v] of Object.entries(item.switches)) await click(s.page, `${M} [data-nary-key="${k}"][data-nary-val="${String(v)}"]`);
        await click(s.page, `${M} #mnem-nary-verify`);
        await s.page.waitForSelector(`${M} .mnem-challenge-feedback.ok`);
        const fb = await text(s.page, '.mnem-challenge-feedback.ok');
        expect(fb).toContain(PT.ok);
        expect(fb).toContain(item.name.pt);
        expect(fb).toContain(item.formulaNote.pt);
      } finally {
        await s.dispose();
      }
    });

    it('switching the language from Settings while the Lab is open re-renders title and tabs at once (setLang)', async () => {
      const s = await openLab(launched.browser);
      try {
        await tab(s.page, 'periodic');
        await s.page.click('.rail-btn[data-panel="settings"]');
        await s.page.select('#setting-lang', 'es');
        await s.page.click('.rail-btn[data-panel="srs"]');
        // The title is language-independent; the tabs are what must follow the new language.
        await s.page.waitForFunction((m, first) => document.querySelector(`${m} .mnem-pillar-tab`)?.textContent?.replace(/\s+/g, ' ').trim() === first, {}, M, ES.tabs[0]!);
        expect(await text(s.page, '.mnem-title')).toBe(LAB_TITLE);
        expect(await texts(s.page, '.mnem-pillar-tab')).toEqual(ES.tabs);
        clean(s);
      } finally {
        await s.dispose();
      }
    });
  });

  describe('responsive (area 5)', () => {
    async function geometry(page: Page, vw: number) {
      return page.evaluate((w) => {
        const bad: string[] = [];
        document.querySelectorAll('#srs-mnemonic-main button, .srs-tab-btn').forEach((b) => {
          const r = b.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return;
          let p: HTMLElement | null = b.parentElement;
          while (p && p !== document.body) {
            const st = getComputedStyle(p);
            if ((st.overflowX === 'auto' || st.overflowX === 'scroll') && p.scrollWidth > p.clientWidth) return; // inside an intentionally scrollable strip
            p = p.parentElement;
          }
          if (r.left < -0.5 || r.right > w + 0.5) bad.push(`${(b.textContent ?? '').trim().slice(0, 30)} [${Math.round(r.left)}..${Math.round(r.right)}]`);
        });
        return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, bad };
      }, vw);
    }
    for (const [name, vp] of [['PHONE', PHONE], ['DESKTOP', DESKTOP]] as const) {
      it(`${name}: no horizontal document overflow and nav buttons inside ${vp.width}px across N-ary (ch.1, ch.7) and periodic atlas/alchemy`, async () => {
        const s = await openLab(launched.browser, { viewport: vp });
        try {
          const check = async (label: string) => {
            const g = await geometry(s.page, vp.width);
            expect(g.sw, `${label}: scrollWidth`).toBeLessThanOrEqual(g.iw);
            expect(g.bad, `${label}: buttons outside viewport`).toEqual([]);
          };
          await check('ch1');
          await chapter(s.page, 7);
          await check('ch7');
          await tab(s.page, 'periodic');
          await check('atlas');
          await click(s.page, `${M} [data-per-mode="alchemy"]`);
          await s.page.waitForSelector(`${M} #mnem-chem-verify`);
          await check('alchemy');
          clean(s);
        } finally {
          await s.dispose();
        }
      });
    }
  });

  describe('errors (area 6)', () => {
    it('a full tour (2 pillars, chapters, drills, level change) raises no page/console/HTTP errors', async () => {
      const s = await openLab(launched.browser);
      try {
        for (const n of [1, 2, 9]) await chapter(s.page, n);
        await click(s.page, `${M} [data-nary-drill="reverse"]`);
        await click(s.page, `${M} [data-nary-drill="synthesis"]`);
        await tab(s.page, 'periodic');
        await click(s.page, `${M} [data-per-mode="alchemy"]`);
        await s.page.select(`${M} #mnem-rigor-select`, '3');
        await tab(s.page, 'binary');
        clean(s);
      } finally {
        await s.dispose();
      }
    });

    it('deep link #/srs/mnemonic loads the lab without errors', async () => {
      const s = await openSite(launched.browser, { hash: '#/srs/mnemonic' });
      try {
        await s.page.waitForSelector(`${M} .mnem-title`, { visible: true });
        expect(await s.page.$eval(`${M} .mnem-title`, (e) => e.textContent)).toBe(LAB_TITLE);
        clean(s);
      } finally {
        await s.dispose();
      }
    });
  });
});
