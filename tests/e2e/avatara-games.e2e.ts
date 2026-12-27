import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Page } from 'puppeteer';
import { getAvataraStrings } from '../../src/abhidhammavatara/i18n.js';
import type { AvataraDataset, AvataraGameMode, AvataraLang } from '../../src/abhidhammavatara/types.js';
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
 * Games tab of Study Abhidhammāvatāra (#/study-abhidhammavatara/game): the lobby (four modes, chapter filter,
 * history), a match in each mode (Gāthā Forge, Ekavidhādi Matrix, Codanā Arena, Lakkhaṇa & Upamā) with correct,
 * partial and wrong answers, the summary, persistence, languages and small screens.
 *
 * Correct answers come from data/srs/abhidhammavatara_dataset.json. On a fresh profile the match queue is the
 * dataset order filtered by chapter (game-engine.ts selectGameQueue breaks ties by dataset index), so the test
 * knows which challenge is on screen. Each test also checks the on-screen text against that challenge.
 */

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const DATASET = JSON.parse(fs.readFileSync(REPO + 'data/srs/abhidhammavatara_dataset.json', 'utf8')) as AvataraDataset;
const GAME_HASH = '#/study-abhidhammavatara/game';
const SETTINGS_KEY = 'atp.settings.v1';
const ROOT = '#reader-avatara';
const MODES: AvataraGameMode[] = ['gatha_forge', 'ekavidhadi_matrix', 'codana_arena', 'lakkhana_upama'];
/** Chapter 10 has challenges in all four modes; chapter 16 only in the Gāthā Forge. */
const ALL_MODES_CHAPTER = 10;
const FORGE_ONLY_CHAPTER = 16;

const POOL = {
  gatha_forge: DATASET.games.gathaForge,
  ekavidhadi_matrix: DATASET.games.ekavidhadiMatrix,
  codana_arena: DATASET.games.codanaArena,
  lakkhana_upama: DATASET.games.lakkhanaUpama,
} as const;
const queueOf = <M extends AvataraGameMode>(mode: M, ch: number) => (POOL[mode] as ReadonlyArray<(typeof POOL)[M][number]>).filter((c) => c.chapter === ch).slice(0, 6);

let launched: LaunchedBrowser;
beforeAll(async () => {
  await assertSiteServed();
  launched = await launchBrowser();
});
afterAll(async () => {
  await launched?.close();
});

async function openGames(o: { lang?: AvataraLang; viewport?: Viewport } = {}): Promise<PageSession> {
  const s = await openSite(launched.browser, { viewport: o.viewport, hash: GAME_HASH, waitForTree: false });
  await s.page.evaluate((k, l) => localStorage.setItem(k, JSON.stringify({ translationLang: l, uiLang: l })), SETTINGS_KEY, o.lang ?? 'en');
  await s.page.reload({ waitUntil: 'load' });
  await waitLobby(s.page);
  return s;
}

const waitLobby = (page: Page) => page.waitForSelector(`${ROOT} [data-game-chapter-filter]`, { visible: true });

function noErrors(s: PageSession): void {
  expect(s.pageErrors).toEqual([]);
  expect(s.consoleErrors).toEqual([]);
  expect(s.httpErrors).toEqual([]);
}

const norm = (t: string | null | undefined): string => (t ?? '').replace(/\s+/g, ' ').trim();
const texts = (page: Page, sel: string): Promise<string[]> =>
  page.$$eval(`${ROOT} ${sel}`, (els) => els.map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim()));
const text = async (page: Page, sel: string): Promise<string> => norm(await page.$eval(`${ROOT} ${sel}`, (e) => e.textContent));

/** Clicks a button and waits for the view to redraw (every click re-renders the arena). */
async function clickAndRedraw(page: Page, selector: string): Promise<void> {
  const before = await page.$(`${ROOT} .av-game-shell`);
  await page.click(`${ROOT} ${selector}`);
  await page.waitForFunction((root, old) => document.querySelector(`${root} .av-game-shell`) !== old, {}, ROOT, before);
}

async function startMatch(page: Page, mode: AvataraGameMode, chapter: number | 'all'): Promise<void> {
  await page.select(`${ROOT} [data-game-chapter-filter]`, String(chapter));
  await page.click(`${ROOT} [data-play-mode="${mode}"]`);
  await page.waitForSelector(`${ROOT} .av-arena-card`, { visible: true });
}

/** Picks a Gāthā Forge token by its exact text (tokens are Pāli, so no CSS-selector escaping). */
async function pickToken(page: Page, token: string): Promise<void> {
  const before = await page.$(`${ROOT} .av-game-shell`);
  await page.evaluate(
    (root, tok) => [...document.querySelectorAll<HTMLButtonElement>(`${root} [data-gatha-token]`)].find((b) => b.dataset.gathaToken === tok)!.click(),
    ROOT,
    token,
  );
  await page.waitForFunction((root, old) => document.querySelector(`${root} .av-game-shell`) !== old, {}, ROOT, before);
}

const submitDisabled = (page: Page) => page.$eval(`${ROOT} [data-action="submit-answer"]`, (b) => (b as HTMLButtonElement).disabled);
const feedback = (page: Page) => page.$eval(`${ROOT} .av-feedback-box`, (b) => ({ correct: b.classList.contains('is-correct'), title: (b.querySelector('.av-feedback-title')?.textContent ?? '').replace(/\s+/g, ' ').trim() }));

async function finishFromLastChallenge(page: Page): Promise<void> {
  await page.click(`${ROOT} [data-action="next-challenge"]`);
  await page.waitForSelector(`${ROOT} .av-summary-card`, { visible: true });
}

describe('Games tab: lobby', () => {
  it('lists the four modes with names, descriptions and challenge counts from the dataset, zeroed stats and no history', async () => {
    const s = await openGames();
    try {
      const str = getAvataraStrings('en');
      expect(await s.page.$$eval(`${ROOT} .av-game-mode-card`, (c) => c.map((x) => (x as HTMLElement).dataset.mode))).toEqual(MODES);
      expect(await texts(s.page, '.av-game-mode-card h3')).toEqual(MODES.map((m) => str.gameModeNames[m]));
      expect(await texts(s.page, '.av-mode-desc')).toEqual(MODES.map((m) => str.gameModeDescriptions[m]));
      expect(await texts(s.page, '.av-game-mode-card .av-badge')).toEqual(MODES.map((m) => `${POOL[m].length} ${POOL[m].length === 1 ? str.gameChallengeSingular : str.gameChallengePlural}`));
      for (const m of MODES) {
        expect(await texts(s.page, `.av-game-mode-card[data-mode="${m}"] .av-mode-stats strong`)).toEqual(['0', `0/${POOL[m].length}`, '0%', '0']);
      }
      expect(await s.page.$(`${ROOT} .av-history-section`)).toBeNull();
      expect(await texts(s.page, '[data-game-chapter-filter] option')).toEqual([
        str.gameChapterFilterAll,
        ...DATASET.chapters.map((c) => `${c.chapter}. ${c.paliSubhead} — ${c.title.en}`),
      ]);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('the chapter filter recounts every mode and disables the modes that have nothing in that chapter', async () => {
    const s = await openGames();
    try {
      await s.page.select(`${ROOT} [data-game-chapter-filter]`, String(FORGE_ONLY_CHAPTER));
      for (const m of MODES) {
        const n = POOL[m].filter((c) => c.chapter === FORGE_ONLY_CHAPTER).length;
        expect(norm(await s.page.$eval(`${ROOT} .av-game-mode-card[data-mode="${m}"] .av-badge`, (e) => e.textContent))).toMatch(new RegExp(`^${n} `));
        expect(await s.page.$eval(`${ROOT} [data-play-mode="${m}"]`, (b) => (b as HTMLButtonElement).disabled)).toBe(n === 0);
      }
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

describe('Games tab: Gāthā Forge', () => {
  it('needs every token and a ṭīkā choice before submitting; "clear" empties the tokens; a fully right answer scores', async () => {
    const s = await openGames();
    try {
      const str = getAvataraStrings('en');
      const [c1, c2] = queueOf('gatha_forge', ALL_MODES_CHAPTER);
      await startMatch(s.page, 'gatha_forge', ALL_MODES_CHAPTER);
      expect(await text(s.page, '.av-transl-hint')).toBe(norm(c1!.translation.en));
      expect(await texts(s.page, '.av-match-hud .av-badge')).toEqual([`📜 ${str.gameModeNames.gatha_forge}`, `Pariccheda ${ALL_MODES_CHAPTER}`, '1/2', '🏆 0']);
      expect(await submitDisabled(s.page)).toBe(true);

      await pickToken(s.page, c1!.missingTokens[0]!);
      expect(await s.page.$(`${ROOT} [data-gatha-clear]`)).not.toBeNull();
      await clickAndRedraw(s.page, '[data-gatha-clear]');
      expect(await s.page.$(`${ROOT} .av-token-pill.is-selected`)).toBeNull();

      for (const tok of c1!.missingTokens) await pickToken(s.page, tok);
      expect(await submitDisabled(s.page)).toBe(true); // ṭīkā not chosen yet
      await clickAndRedraw(s.page, `[data-gatha-tika="${c1!.correctTikaIndex}"]`);
      expect(await submitDisabled(s.page)).toBe(false);
      await clickAndRedraw(s.page, '[data-action="submit-answer"]');

      const fb = await feedback(s.page);
      expect(fb.correct).toBe(true);
      expect(fb.title).toContain(str.gameCorrectFeedback);
      expect(fb.title).toMatch(/\(\+\d+ pts\)$/);
      // Line breaks in the gāthā are rendered as <br>, which textContent drops.
      expect(await text(s.page, '.av-gatha-preview')).toBe(norm(c1!.paliGatha.replace(/\n/g, '')));
      expect(await text(s.page, '.av-feedback-detail')).toBe(norm(c1!.explanation.en));
      expect(await text(s.page, '[data-action="next-challenge"]')).toBe(str.gameNextBtn);

      // Second challenge: right tokens, wrong ṭīkā → partial, counted as not correct.
      await clickAndRedraw(s.page, '[data-action="next-challenge"]');
      expect(await text(s.page, '.av-transl-hint')).toBe(norm(c2!.translation.en));
      for (const tok of c2!.missingTokens) await pickToken(s.page, tok);
      const wrongTika = c2!.correctTikaIndex === 0 ? 1 : 0;
      await clickAndRedraw(s.page, `[data-gatha-tika="${wrongTika}"]`);
      await clickAndRedraw(s.page, '[data-action="submit-answer"]');
      expect((await feedback(s.page)).correct).toBe(false);
      expect(await s.page.$eval(`${ROOT} [data-gatha-tika="${c2!.correctTikaIndex}"]`, (b) => b.classList.contains('is-right-opt'))).toBe(true);
      expect(await s.page.$eval(`${ROOT} [data-gatha-tika="${wrongTika}"]`, (b) => b.classList.contains('is-wrong-opt'))).toBe(true);
      expect(await text(s.page, '[data-action="next-challenge"]')).toBe(str.gameFinishBtn);

      await finishFromLastChallenge(s.page);
      expect(await texts(s.page, '.av-summary-card .av-kpi-val')).toEqual([expect.stringMatching(/^\d+$/), '1/2 (50%)', expect.stringMatching(/^🔥 \d+$/)]);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

describe('Games tab: single-choice modes and the Codanā Arena', () => {
  it('Ekavidhādi Matrix: the right option scores, is marked, and reveals the numerical formula', async () => {
    const s = await openGames();
    try {
      const [c] = queueOf('ekavidhadi_matrix', ALL_MODES_CHAPTER);
      await startMatch(s.page, 'ekavidhadi_matrix', ALL_MODES_CHAPTER);
      expect(await text(s.page, '.av-arena-prompt')).toBe(norm(c!.prompt.en));
      // shown in a shuffled order: in the data the right answer comes first
      expect((await texts(s.page, '[data-single-choice]')).sort()).toEqual(c!.options.map((o) => norm(o.en)).sort());
      await clickAndRedraw(s.page, `[data-single-choice="${c!.correctIndex}"]`);
      await clickAndRedraw(s.page, '[data-action="submit-answer"]');
      expect((await feedback(s.page)).correct).toBe(true);
      expect(await text(s.page, '.av-formula-box code')).toBe(c!.numericalFormula);
      await finishFromLastChallenge(s.page);
      expect((await texts(s.page, '.av-summary-card .av-kpi-val'))[1]).toBe('1/1 (100%)');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('Lakkhaṇa & Upamā: a wrong option is marked wrong and the right one is shown', async () => {
    const s = await openGames();
    try {
      const [c] = queueOf('lakkhana_upama', ALL_MODES_CHAPTER);
      await startMatch(s.page, 'lakkhana_upama', ALL_MODES_CHAPTER);
      const wrong = c!.correctIndex === 0 ? 1 : 0;
      await clickAndRedraw(s.page, `[data-single-choice="${wrong}"]`);
      await clickAndRedraw(s.page, '[data-action="submit-answer"]');
      const fb = await feedback(s.page);
      expect(fb.correct).toBe(false);
      expect(fb.title).toContain(getAvataraStrings('en').gameWrongFeedback);
      expect(await s.page.$eval(`${ROOT} [data-single-choice="${c!.correctIndex}"]`, (b) => b.classList.contains('is-right-opt'))).toBe(true);
      expect(await s.page.$eval(`${ROOT} [data-single-choice="${wrong}"]`, (b) => b.classList.contains('is-wrong-opt'))).toBe(true);
      expect(await s.page.$$eval(`${ROOT} [data-single-choice]`, (bs) => bs.every((b) => (b as HTMLButtonElement).disabled))).toBe(true);
      await finishFromLastChallenge(s.page);
      expect((await texts(s.page, '.av-summary-card .av-kpi-val'))[1]).toBe('0/1 (0%)');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('Codanā Arena: both steps are required; a right diagnosis with a wrong refutation is not correct', async () => {
    const s = await openGames();
    try {
      const [c] = queueOf('codana_arena', ALL_MODES_CHAPTER);
      await startMatch(s.page, 'codana_arena', ALL_MODES_CHAPTER);
      expect(await text(s.page, '.av-arena-prompt')).toBe(`⚖️ ${norm(c!.debateTitle.en)}`);
      await clickAndRedraw(s.page, `[data-codana-fallacy="${c!.correctFallacyIndex}"]`);
      expect(await submitDisabled(s.page)).toBe(true);
      const wrong = c!.correctRefutationIndex === 0 ? 1 : 0;
      await clickAndRedraw(s.page, `[data-codana-refutation="${wrong}"]`);
      await clickAndRedraw(s.page, '[data-action="submit-answer"]');
      expect((await feedback(s.page)).correct).toBe(false);
      expect(await text(s.page, '.av-feedback-detail')).toBe(norm(c!.tikaAuthority.en));
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('Codanā Arena: right diagnosis and right refutation is correct', async () => {
    const s = await openGames();
    try {
      const [c] = queueOf('codana_arena', ALL_MODES_CHAPTER);
      await startMatch(s.page, 'codana_arena', ALL_MODES_CHAPTER);
      await clickAndRedraw(s.page, `[data-codana-fallacy="${c!.correctFallacyIndex}"]`);
      await clickAndRedraw(s.page, `[data-codana-refutation="${c!.correctRefutationIndex}"]`);
      await clickAndRedraw(s.page, '[data-action="submit-answer"]');
      expect((await feedback(s.page)).correct).toBe(true);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

describe('Games tab: summary, history and persistence', () => {
  it('a finished match is listed in the history and counted in the mode stats, also after a reload', async () => {
    const s = await openGames();
    try {
      const str = getAvataraStrings('en');
      const [c] = queueOf('ekavidhadi_matrix', ALL_MODES_CHAPTER);
      await startMatch(s.page, 'ekavidhadi_matrix', ALL_MODES_CHAPTER);
      await clickAndRedraw(s.page, `[data-single-choice="${c!.correctIndex}"]`);
      await clickAndRedraw(s.page, '[data-action="submit-answer"]');
      await finishFromLastChallenge(s.page);
      const score = Number((await texts(s.page, '.av-summary-card .av-kpi-val'))[0]);
      expect(score).toBeGreaterThan(0);

      await s.page.click(`${ROOT} .av-summary-card [data-action="back-lobby"]`);
      await waitLobby(s.page);
      const row = await texts(s.page, '.av-history-table tr:first-child td');
      expect(row.slice(0, 4)).toEqual([`🔢 ${str.gameModeNames.ekavidhadi_matrix}`, `Pariccheda ${ALL_MODES_CHAPTER}`, String(score), '1/1 (100%)']);

      await s.page.reload({ waitUntil: 'load' });
      await waitLobby(s.page);
      expect(await texts(s.page, '.av-history-table tr:first-child td')).toEqual(row);
      const stats = await texts(s.page, '.av-game-mode-card[data-mode="ekavidhadi_matrix"] .av-mode-stats strong');
      expect(stats[0]).toBe(String(score));
      expect(stats[2]).toBe('100%');
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('"play" on the summary starts a new match of the same mode; "back to lobby" mid-match abandons it', async () => {
    const s = await openGames();
    try {
      const [c] = queueOf('lakkhana_upama', ALL_MODES_CHAPTER);
      await startMatch(s.page, 'lakkhana_upama', ALL_MODES_CHAPTER);
      await clickAndRedraw(s.page, `[data-single-choice="${c!.correctIndex}"]`);
      await clickAndRedraw(s.page, '[data-action="submit-answer"]');
      await finishFromLastChallenge(s.page);
      await s.page.click(`${ROOT} [data-action="replay-mode"]`);
      await s.page.waitForSelector(`${ROOT} .av-arena-card`, { visible: true });
      expect((await texts(s.page, '.av-match-hud .av-badge')).slice(2)).toEqual(['1/1', '🏆 0']);

      await s.page.click(`${ROOT} .av-subnav [data-action="back-lobby"]`);
      await waitLobby(s.page);
      // The abandoned match is not recorded: only the finished one is in the history.
      expect(await s.page.$$eval(`${ROOT} .av-history-table tr`, (r) => r.length)).toBe(1);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });

  it('the "all chapters" scope plays a 6-challenge match from the whole pool', async () => {
    const s = await openGames();
    try {
      await startMatch(s.page, 'gatha_forge', 'all');
      expect((await texts(s.page, '.av-match-hud .av-badge'))[2]).toBe(`1/${Math.min(6, POOL.gatha_forge.length)}`);
      expect((await texts(s.page, '.av-match-hud .av-badge'))[1]).toBe(`Pariccheda ${POOL.gatha_forge[0]!.chapter}`);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});

describe('Games tab: languages and small screens', () => {
  for (const lang of ['pt', 'es'] as const) {
    it(`[${lang}] lobby and arena follow the language`, async () => {
      const s = await openGames({ lang });
      try {
        const str = getAvataraStrings(lang);
        expect(await text(s.page, '.av-game-lobby-head h2')).toBe(str.gameLobbyTitle);
        expect(await texts(s.page, '.av-game-mode-card h3')).toEqual(MODES.map((m) => str.gameModeNames[m]));
        const [c] = queueOf('ekavidhadi_matrix', ALL_MODES_CHAPTER);
        await startMatch(s.page, 'ekavidhadi_matrix', ALL_MODES_CHAPTER);
        expect(await text(s.page, '.av-arena-prompt')).toBe(norm(c!.prompt[lang]));
        expect(await text(s.page, '[data-action="submit-answer"]')).toBe(str.gameSubmitBtn);
        noErrors(s);
      } finally {
        await s.dispose();
      }
    });
  }

  it('PHONE 375px: lobby, Gāthā Forge arena with feedback, and summary never overflow horizontally', async () => {
    const s = await openGames({ viewport: PHONE });
    try {
      const overflow = () => s.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(await overflow()).toBeLessThanOrEqual(0);
      const [c1] = queueOf('gatha_forge', FORGE_ONLY_CHAPTER);
      await startMatch(s.page, 'gatha_forge', FORGE_ONLY_CHAPTER);
      expect(await overflow()).toBeLessThanOrEqual(0);
      for (const tok of c1!.missingTokens) await pickToken(s.page, tok);
      await clickAndRedraw(s.page, `[data-gatha-tika="${c1!.correctTikaIndex}"]`);
      await clickAndRedraw(s.page, '[data-action="submit-answer"]');
      expect(await overflow()).toBeLessThanOrEqual(0);
      noErrors(s);
    } finally {
      await s.dispose();
    }
  });
});
