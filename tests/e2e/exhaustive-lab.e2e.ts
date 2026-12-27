/** Presses every control of the Mnemonic Lab in the three languages, and checks what each one must do. */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Page } from 'puppeteer';
import { assertSiteServed, launchBrowser, openSite, type LaunchedBrowser, type PageSession } from './helpers.js';
import { CANONICAL_CITTAS_121, CANONICAL_CITTAS_89 } from '../../src/mnemonic-lab/data.js';
import { CHEMICAL_CHALLENGE_CITTA_IDS, getNaryItemsForChapter } from '../../src/mnemonic-lab/engine.js';
import { MULA_SYNTHESIS_ITEMS } from '../../src/mnemonic-lab/chapters/ch0-synthesis.js';

const M = '#srs-mnemonic-main';
const LANGS = ['en', 'pt', 'es'] as const;
type Lang = (typeof LANGS)[number];

/** Opens the Lab with the language already saved, and adds small helpers to the page. */
async function openLab(launched: LaunchedBrowser, lang: Lang): Promise<PageSession> {
  const s = await openSite(launched.browser);
  await s.page.evaluate((l) => {
    localStorage.setItem('atp.settings.v1', JSON.stringify({ ...JSON.parse(localStorage.getItem('atp.settings.v1') ?? '{}'), uiLang: l, translationLang: l }));
  }, lang);
  await s.page.goto('about:blank');
  await s.page.evaluateOnNewDocument((m) => {
    const w = window as any;
    w.q = (sel: string) => [...document.querySelectorAll<HTMLElement>(`${m} ${sel}`)];
    w.press = (sel: string) => {
      const [button] = w.q(sel);
      if (!button) throw new Error(`not on the page: ${sel}`);
      button.click();
    };
    // Words that only appear when a label or a value is missing.
    w.leak = () => /\b(?:undefined|NaN|null)\b|\[object/.exec(document.querySelector(m)!.textContent!)?.[0] ?? null;
  }, M);
  await s.page.goto(new URL('#/srs/mnemonic', process.env.E2E_BASE_URL ?? 'http://localhost:8765/').href, { waitUntil: 'load' });
  await s.page.waitForSelector(`${M} .mnem-title`, { visible: true });
  await new Promise((r) => setTimeout(r, 600)); // the saved progress is read, and the panel drawn again
  return s;
}
function clean(s: PageSession): void {
  expect([s.pageErrors, s.consoleErrors, s.httpErrors]).toEqual([[], [], []]);
}

describe('Mnemonic Lab, every control', () => {
  let launched: LaunchedBrowser;
  let page: Page;
  let s: PageSession;
  beforeAll(async () => {
    await assertSiteServed();
    launched = await launchBrowser();
  });
  afterAll(async () => {
    await launched?.close();
  });

  for (const lang of LANGS) {
    describe(lang, () => {
      beforeAll(async () => {
        s = await openLab(launched, lang);
        page = s.page;
      });
      afterAll(async () => {
        await s.dispose();
      });

      for (const chapter of [2, 3, 4, 5, 6, 7, 8, 9] as const) {
        it(`chapter ${chapter}: every item of the catalogue loads into the switches and shows its own card`, async () => {
          const cards = await page.evaluate((n) => {
            const w = window as any;
            w.press(`[data-bin-chapter="${n}"]`);
            const ids = w.q('[data-nary-load-item]').map((b: HTMLElement) => b.dataset.naryLoadItem);
            return ids.map((id: string) => {
              w.press(`[data-nary-load-item="${id}"]`);
              return { id, text: w.q('.mnem-synthesized-card')[0]?.textContent ?? '', leak: w.leak() };
            });
          }, chapter);
          const items = getNaryItemsForChapter(chapter);
          expect(cards.map((c: any) => c.id).sort()).toEqual(items.map((i) => i.id).sort());
          const wrong = cards.filter((c: any) => {
            const item = items.find((i) => i.id === c.id)!;
            return c.leak || !c.text.includes(item.pali) || !c.text.includes(item.name[lang]);
          });
          expect(wrong.map((c: any) => [c.id, c.leak, c.text.replace(/\s+/g, ' ').slice(0, 200)])).toEqual([]);
        });

        // The switches do not depend on the language, so each chapter is swept in one.
        if (LANGS[chapter % 3] !== lang) continue;
        it(`chapter ${chapter}: from the first item of each group, every option of every switch can be chosen`, async () => {
          const items = getNaryItemsForChapter(chapter);
          const first = [...new Map(items.map((i) => [JSON.stringify(Object.values(i.switches).slice(0, 2)), i.id])).values()];
          const problems = await page.evaluate(
            (n, ids) => {
              const w = window as any;
              w.press(`[data-bin-chapter="${n}"]`);
              const found = new Set<string>();
              for (const id of ids) {
                w.press(`[data-nary-load-item="${id}"]`);
                const options = w.q('[data-nary-key]').map((b: HTMLElement) => [b.dataset.naryKey, b.dataset.naryVal]);
                for (const [key, val] of options) {
                  w.press(`[data-nary-load-item="${id}"]`);
                  w.press(`[data-nary-key="${key}"][data-nary-val="${val}"]`);
                  const at = `${id} ${key}=${val}`;
                  const chosen = w.q(`[data-nary-key="${key}"][data-nary-val="${val}"]`)[0];
                  if (chosen?.getAttribute('aria-pressed') !== 'true') found.add(`${at}: not chosen`);
                  for (const k of new Set<string>(w.q('[data-nary-key]').map((b: HTMLElement) => b.dataset.naryKey))) {
                    const on = w.q(`[data-nary-key="${k}"][aria-pressed="true"]`).length;
                    if (on !== 1) found.add(`${at}: ${on} values on for ${k}`);
                  }
                  const leak = w.leak();
                  if (leak) found.add(`${at}: ${leak}`);
                }
              }
              return [...found];
            },
            chapter,
            first,
          );
          expect(problems).toEqual([]);
        });
      }

      it('chapter 1: each of the 121 and of the 89 cittas loads into the switches and shows its own card', async () => {
        for (const cittas of [CANONICAL_CITTAS_121, CANONICAL_CITTAS_89]) {
          const cards = await page.evaluate((size) => {
            const w = window as any;
            w.press('[data-bin-chapter="1"]');
            if (!w.q('[data-bin-chapter="1"]')[0].textContent.includes(`(${size})`)) w.press('#mnem-bin-mode-toggle');
            const families = w.q('[data-bin-family]').map((b: HTMLElement) => b.dataset.binFamily);
            return families.flatMap((family: string) => {
              w.press(`[data-bin-family="${family}"]`);
              const ids = w.q('[data-load-citta]').map((b: HTMLElement) => b.dataset.loadCitta);
              return ids.map((id: string) => {
                w.press(`[data-load-citta="${id}"]`);
                return { id: Number(id), text: w.q('.mnem-synthesized-card')[0].textContent, leak: w.leak() };
              });
            });
          }, cittas.length);
          expect(cards.map((c: any) => c.id).sort((a: number, b: number) => a - b)).toEqual(cittas.map((c) => c.id));
          const wrong = cards.filter((c: any) => {
            const citta = cittas.find((i) => i.id === c.id)!;
            return c.leak || !c.text.includes(citta.pali) || !c.text.includes(citta.name[lang]);
          });
          expect(wrong).toEqual([]);
        }
      });

      it('chapter 1: every switch of every family can be chosen, alone and with the target aligned', async () => {
        const problems = await page.evaluate(() => {
          const w = window as any;
          const KEYS = ['bin-family', 'bin-jati', 'bit-vedana', 'bit-cog', 'bit-sank', 'bit-moha', 'ahetuka-sub', 'ahetuka-slot', 'bin-jhana', 'bin-arupa', 'bin-magga'];
          const selectors = () => KEYS.flatMap((k) => w.q(`[data-${k}]`).map((b: HTMLElement) => `[data-${k}="${b.getAttribute(`data-${k}`)}"]`));
          const found: string[] = [];
          const used = new Set<string>();
          w.press('[data-bin-chapter="1"]');
          w.press('[data-bin-mode="challenge"]');
          for (let pass = 0; pass < 2; pass++) {
            const families = selectors().filter((x: string) => x.startsWith('[data-bin-family'));
            for (const family of families) {
              w.press(family);
              used.add('[data-bin-family');
              for (const sel of selectors()) {
                // another family has other switches; some groups are only there for another choice
                if (sel.startsWith('[data-bin-family') || !w.q(sel)[0]) continue;
                w.press(sel);
                used.add(sel.split('=')[0]);
                if (!w.q(sel)[0]?.classList.contains('active')) found.push(`${family} ${sel}: not chosen`);
                if (w.leak()) found.push(`${family} ${sel}: ${w.leak()}`);
              }
            }
            // the last family is not the one of the target, so the page offers to go there
            if (w.q('#mnem-bin-align-family')[0]) w.press('#mnem-bin-align-family');
            w.press('#mnem-bin-autoalign-toggle');
          }
          for (const scope of w.q('[data-bin-scope]').map((b: HTMLElement) => b.dataset.binScope)) {
            w.press(`[data-bin-scope="${scope}"]`);
            w.press('#mnem-bin-next');
            if (w.leak()) found.push(`scope ${scope}: ${w.leak()}`);
          }
          w.press('[data-bin-scope="all"]');
          w.press('[data-bin-mode="explore"]');
          return { found, unused: KEYS.filter((k) => !used.has(`[data-${k}`)) };
        });
        expect(problems).toEqual({ found: [], unused: [] });
      });

      it('decoding: in each chapter and at each level a right and a wrong answer are both told apart', async () => {
        const result = await page.evaluate(() => {
          const w = window as any;
          const seen: Record<string, number> = { right: 0, wrong: 0 };
          const found: string[] = [];
          w.press('[data-nary-drill="reverse"]');
          for (const level of [1, 2, 3]) {
            w.press(`[data-set-level="${level}"]`);
            for (let ch = 1; ch <= 9; ch++) {
              w.press(`[data-bin-chapter="${ch}"]`);
              for (let turn = 0; turn < 6; turn++) {
                const choices = w.q('[data-reverse-choice]').map((b: HTMLElement) => b.dataset.reverseChoice);
                if (new Set(choices).size !== choices.length) found.push(`${level}/${ch}: repeated choice`);
                w.press(`[data-reverse-choice="${choices[turn % choices.length]}"]`);
                const right = w.q('.mnem-challenge-feedback.ok').length;
                const wrong = w.q('.mnem-challenge-feedback.err').length;
                if (right + wrong !== 1) found.push(`${level}/${ch}: ${right} right, ${wrong} wrong`);
                seen[right ? 'right' : 'wrong']!++;
                if (w.leak()) found.push(`${level}/${ch}: ${w.leak()}`);
                w.press('#mnem-reverse-next');
              }
            }
          }
          w.press('[data-set-level="1"]');
          return { found, seen };
        });
        expect(result.found).toEqual([]);
        expect(result.seen.right! + result.seen.wrong!).toBe(3 * 9 * 6);
        expect(Math.min(result.seen.right!, result.seen.wrong!)).toBeGreaterThan(0);
      });

      it('synthesis: each group asks only its own questions, and has an answer for each', async () => {
        const asked = await page.evaluate(() => {
          const w = window as any;
          w.press('[data-nary-drill="synthesis"]');
          return w.q('[data-syn-axis]').map((b: HTMLElement) => b.dataset.synAxis).map((axis: string) => {
            if (w.q(`[data-syn-axis="${axis}"]`)[0].getAttribute('aria-pressed') !== 'true') w.press(`[data-syn-axis="${axis}"]`);
            const answers: string[] = [];
            let leak = null;
            for (let turn = 0; turn < 8; turn++) {
              const choices = w.q('[data-syn-choice]');
              choices[turn % choices.length].click();
              answers.push(w.q('[data-syn-choice].is-correct')[0]?.dataset.synChoice);
              leak ??= w.leak();
              w.press('#mnem-syn-next');
            }
            return { axis, answers, leak };
          });
        });
        expect(asked.length).toBeGreaterThan(2);
        for (const { axis, answers, leak } of asked) {
          expect(leak).toBeNull();
          for (const id of answers) {
            const item = MULA_SYNTHESIS_ITEMS.find((i) => i.id === id);
            expect(item, `${axis}: ${id}`).toBeDefined();
            if (axis !== 'all') expect(item!.axis).toBe(axis);
          }
        }
      });

      it('alchemy: the fixed core solves each of the cittas; blocks go in and out; an impossible mixture is explained', async () => {
        const total = CHEMICAL_CHALLENGE_CITTA_IDS.length;
        const result = await page.evaluate((n) => {
          const w = window as any;
          const found: string[] = [];
          const on = () => w.q('[data-chem-toggle][aria-pressed="true"]').length;
          w.press('.mnem-pillar-tab[data-pillar="periodic"]');
          w.press('[data-per-mode="alchemy"]');
          w.press('#mnem-chem-clear');
          const macros: Record<string, number> = {};
          for (const macro of ['univ7', 'pak6', 'aku4', 'sob19', 'vir3']) {
            w.press(`[data-chem-macro="${macro}"]`);
            macros[macro] = on();
            w.press(`[data-chem-macro="${macro}"]`);
            if (on() !== 0) found.push(`${macro} stays`);
          }
          for (const tile of w.q('[data-chem-toggle]').map((b: HTMLElement) => b.dataset.chemToggle)) w.press(`[data-chem-toggle="${tile}"]`);
          macros.all = on();
          w.press('#mnem-chem-verify');
          if (w.q('.mnem-collision-item').length === 0) found.push('everything together is not explained');
          if (w.leak()) found.push(w.leak());
          w.press('[data-chem-toggle="1"]');
          if (on() !== macros.all - 1) found.push('one element cannot be taken out');
          const solved = new Set<string>();
          for (let i = 0; i < n; i++) {
            w.press('#mnem-chem-hint');
            w.press('#mnem-chem-verify');
            solved.add(w.q('.mnem-alchemy-citta-title')[0]?.textContent ?? '');
            if (w.leak()) found.push(`target ${i}: ${w.leak()}`);
            w.press('#mnem-chem-next');
          }
          return { found, macros, solved: solved.size, mastered: Object.keys(JSON.parse(localStorage.getItem('abhidhamma_mnemonic_lab_v1')!).masteredPeriodic).length };
        }, total);
        expect(result).toEqual({ found: [], macros: { univ7: 7, pak6: 6, aku4: 4, sob19: 19, vir3: 3, all: 52 }, solved: total, mastered: total });
      });

      it('no uncaught error, console error or failed request', () => clean(s));
    });
  }

  it('the progress goes out in a backup and comes back into an empty browser; a wrong file changes nothing', async () => {
    const PROGRESS = 'abhidhamma_mnemonic_lab_v1';
    const from = await openLab(launched, 'en');
    const saved = await from.page.evaluate(async (key) => {
      const w = window as any;
      w.press('.mnem-pillar-tab[data-pillar="periodic"]');
      w.press('[data-per-mode="alchemy"]');
      w.press('#mnem-chem-hint');
      w.press('#mnem-chem-verify');
      const link = new Promise<HTMLAnchorElement>((resolve) => {
        HTMLAnchorElement.prototype.click = function () { resolve(this); };
      });
      w.press('#mnem-vault-export');
      const a = await link;
      return { name: a.download, text: await (await fetch(a.href)).text(), mastered: JSON.parse(localStorage.getItem(key)!).masteredPeriodic };
    }, PROGRESS);
    expect(saved.name).toMatch(/^abhidhamma-vault-backup-\d{4}-\d\d-\d\d\.json$/);
    expect(Object.keys(saved.mastered)).toHaveLength(1);
    clean(from);
    await from.dispose();

    const to = await openLab(launched, 'en');
    try {
      const upload = async (text: string) => {
        const message = new Promise<string>((resolve) => to.page.once('dialog', (d) => { resolve(d.message()); void d.accept(); }));
        const [chooser] = await Promise.all([to.page.waitForFileChooser(), to.page.click(`${M} #mnem-vault-import`)]);
        await chooser.accept([path.join(folder, text)]);
        return message;
      };
      const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'abhi-backup-'));
      fs.writeFileSync(path.join(folder, 'good.json'), saved.text);
      fs.writeFileSync(path.join(folder, 'bad.json'), '{"not":"a backup"');
      const mastered = () => to.page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').masteredPeriodic ?? {}, PROGRESS);
      const bad = await upload('bad.json');
      expect(await mastered()).toEqual({});
      const good = await upload('good.json');
      expect(good).not.toBe(bad);
      expect(await mastered()).toEqual(saved.mastered);
      await to.page.reload({ waitUntil: 'load' });
      await to.page.waitForSelector(`${M} .mnem-title`, { visible: true });
      expect(await mastered()).toEqual(saved.mastered);
      fs.rmSync(folder, { recursive: true });
      clean(to);
    } finally {
      await to.dispose();
    }
  });
});
