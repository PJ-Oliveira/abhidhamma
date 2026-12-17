/**
 * Rigorous unit tests for src/srs.ts (legacy vocabulary SM-2 panel).
 * The module keeps a module-level vocabulary cache, so every panel test loads a fresh copy via vi.resetModules().
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const NOW = new Date(2026, 5, 15, 12, 0, 0).getTime(); // local noon, 2026-06-15
const DAY = 86_400_000;
const TODAY = '2026-06-15';

interface V { id: string; h: string; pos?: string | null; freq?: number; vibFreq?: number; en: string; pt: string; es: string; usage?: string; grammar?: string; root?: string; rank: number }
const vocab = (id: string, rank: number, over: Partial<V> = {}): V => ({
  id, h: `head-${id}`, pos: 'n', freq: 5, vibFreq: 1, en: `en-${id}`, pt: `pt-${id}`, es: `es-${id}`, usage: '', grammar: '', rank, ...over,
});

const state = (id: string, over: Record<string, number | string> = {}) => ({ id, interval: 6, repetitions: 2, easeFactor: 2.5, nextReview: NOW - 1000, lastReview: NOW - 7 * DAY, ...over });

let overlays: HTMLElement[] = [];

async function mount(cards: V[] | 'http-error' | 'network-error' | Promise<unknown>, opts: { overlayDisplay?: string; noOverlay?: boolean } = {}) {
  vi.resetModules();
  const fetchMock = vi.fn(() => {
    if (cards === 'network-error') return Promise.reject(new Error('down'));
    if (cards === 'http-error') return Promise.resolve({ ok: false, status: 500 });
    if (cards instanceof Promise) return cards;
    return Promise.resolve({ ok: true, json: async () => ({ meta: { count: cards.length }, cards }) });
  });
  vi.stubGlobal('fetch', fetchMock);
  const mod = await import('../../src/srs.js');
  const stateMod = await import('../../src/state.js');
  const i18n = await import('../../src/i18n.js');
  const overlay = document.createElement('div');
  overlay.id = 'reader-srs';
  overlay.style.display = opts.overlayDisplay ?? 'flex';
  const container = document.createElement('div');
  overlay.appendChild(container);
  if (opts.noOverlay) document.body.appendChild(container);
  else document.body.appendChild(overlay);
  overlays.push(overlay);
  mod.initSrsPanel(container);
  return { mod, settings: stateMod.settings, t: i18n.t, container, overlay, fetchMock };
}
const flush = () => new Promise<void>((r) => setTimeout(r, 0));
const q = <T extends HTMLElement = HTMLElement>(c: HTMLElement, s: string) => c.querySelector<T>(s)!;
const saved = () => JSON.parse(localStorage.getItem('atp.srs.v1') ?? '[]') as Array<Record<string, number | string>>;
const savedStats = () => JSON.parse(localStorage.getItem('atp.srs.stats.v1') ?? 'null');
const key = (k: string, init: KeyboardEventInit = {}, target: EventTarget = document) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }));

beforeEach(() => {
  localStorage.clear();
  overlays = [];
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
});
afterEach(() => {
  // Detach panels: their document-level keydown listeners ignore hidden overlays.
  for (const o of overlays) o.style.display = 'none';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('sm2 (hand-computed SM-2)', () => {
  const card = (over: Partial<{ interval: number; repetitions: number; easeFactor: number }> = {}) => ({
    id: 'c', interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0, lastReview: 0, ...over,
  });
  // EF' = EF + (0.1 - (5-q)(0.08 + (5-q)0.02)): q5 -> +0.10, q4 -> 0, q3 -> -0.14, q2 -> -0.32, q0 -> -0.80
  it('first pass: interval 1 day, repetitions 1; ease change per quality', async () => {
    const { sm2 } = await import('../../src/srs.js');
    const g4 = sm2(card(), 4);
    expect(g4).toMatchObject({ id: 'c', interval: 1, repetitions: 1, lastReview: NOW, nextReview: NOW + DAY });
    expect(g4.easeFactor).toBeCloseTo(2.5, 10);
    expect(sm2(card(), 5).easeFactor).toBeCloseTo(2.6, 10);
    expect(sm2(card(), 3).easeFactor).toBeCloseTo(2.36, 10);
  });
  it('second pass: 6 days; third pass: round(interval * ease) using the OLD ease', async () => {
    const { sm2 } = await import('../../src/srs.js');
    const second = sm2(card({ repetitions: 1, interval: 1 }), 4);
    expect(second).toMatchObject({ interval: 6, repetitions: 2, nextReview: NOW + 6 * DAY });
    const third = sm2(card({ repetitions: 2, interval: 6 }), 5);
    expect(third.interval).toBe(15); // 6 * 2.5 (old EF), not 6 * 2.6
    expect(third.repetitions).toBe(3);
    expect(third.nextReview).toBe(NOW + 15 * DAY);
    expect(third.easeFactor).toBeCloseTo(2.6, 10);
    expect(sm2(card({ repetitions: 3, interval: 10, easeFactor: 1.3 }), 4).interval).toBe(13); // round(13.0)
    expect(sm2(card({ repetitions: 3, interval: 7, easeFactor: 2.3 }), 4).interval).toBe(16); // round(16.1)
  });
  it('failure (quality<3) resets repetitions and interval to 1 and lowers ease by 0.8 (q0) / 0.32 (q2)', async () => {
    const { sm2 } = await import('../../src/srs.js');
    const f0 = sm2(card({ repetitions: 5, interval: 40 }), 0);
    expect(f0).toMatchObject({ interval: 1, repetitions: 0, nextReview: NOW + DAY });
    expect(f0.easeFactor).toBeCloseTo(1.7, 10);
    expect(sm2(card({ repetitions: 5, interval: 40 }), 2).easeFactor).toBeCloseTo(2.18, 10);
  });
  it('ease never drops below 1.3', async () => {
    const { sm2 } = await import('../../src/srs.js');
    expect(sm2(card({ easeFactor: 1.4 }), 0).easeFactor).toBe(1.3);
    expect(sm2(card({ easeFactor: 1.3 }), 3).easeFactor).toBe(1.3);
  });
});

describe('loadStats / saveStats', () => {
  it('defaults, valid, coerced and corrupt payloads', async () => {
    const { loadStats, saveStats } = await import('../../src/srs.js');
    const empty = { totalReviewed: 0, streak: 0, lastSessionDate: '', correctToday: 0, totalToday: 0 };
    expect(loadStats()).toEqual(empty);
    localStorage.setItem('atp.srs.stats.v1', 'null');
    expect(loadStats()).toEqual(empty);
    localStorage.setItem('atp.srs.stats.v1', '9');
    expect(loadStats()).toEqual(empty);
    localStorage.setItem('atp.srs.stats.v1', '{bad');
    expect(loadStats()).toEqual(empty);
    localStorage.setItem('atp.srs.stats.v1', JSON.stringify({ totalReviewed: 'x', streak: 3, lastSessionDate: 20260101, correctToday: 1e999, totalToday: 4 }));
    expect(loadStats()).toEqual({ totalReviewed: 0, streak: 3, lastSessionDate: '', correctToday: 0, totalToday: 4 });
    saveStats({ totalReviewed: 7, streak: 2, lastSessionDate: '2026-01-01', correctToday: 1, totalToday: 2 });
    expect(loadStats()).toEqual({ totalReviewed: 7, streak: 2, lastSessionDate: '2026-01-01', correctToday: 1, totalToday: 2 });
  });
  it('saveStats swallows storage errors without altering stored data', async () => {
    const { loadStats, saveStats } = await import('../../src/srs.js');
    saveStats({ totalReviewed: 1, streak: 1, lastSessionDate: 'a', correctToday: 0, totalToday: 0 });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    saveStats({ totalReviewed: 99, streak: 9, lastSessionDate: 'b', correctToday: 0, totalToday: 0 });
    vi.restoreAllMocks();
    expect(loadStats().totalReviewed).toBe(1);
  });
});

describe('panel: loading, empty and error states', () => {
  it('shows the localized loading text before the vocabulary resolves, then the first card', async () => {
    let release!: (v: unknown) => void;
    const pending = new Promise((r) => { release = r; });
    const { container, t, settings } = await mount(pending);
    expect(q(container, '.srs-front').textContent).toBe(t('srsLoading', settings.uiLang));
    expect(q(container, '.srs-card').style.display).toBe('block');
    expect(q(container, '.srs-ratings').style.display).toBe('none');
    release({ ok: true, json: async () => ({ cards: [vocab('a', 1)] }) });
    await flush();
    expect(q(container, '.srs-headword').textContent).toBe('head-a');
  });
  it('HTTP error, network error or an empty deck -> "no data" message and the card hidden', async () => {
    for (const src of ['http-error', 'network-error', [] as V[]] as const) {
      const { container, t, settings } = await mount(src);
      await flush();
      expect(q(container, '.srs-empty').textContent).toBe(t('srsNoData', settings.uiLang));
      expect(q(container, '.srs-empty').style.display).toBe('block');
      expect(q(container, '.srs-card').style.display).toBe('none');
    }
  });
  it('the vocabulary is fetched once per module instance and cached for later panels', async () => {
    const { mod, container, fetchMock } = await mount([vocab('a', 1)]);
    await flush();
    const second = document.createElement('div');
    document.body.appendChild(second);
    mod.initSrsPanel(second);
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('data/srs/vocabulary.json');
    expect(q(second, '.srs-headword').textContent).toBe('head-a');
    expect(q(container, '.srs-headword').textContent).toBe('head-a');
  });
  it('everything already reviewed (no due, no new) goes straight to the completion screen', async () => {
    localStorage.setItem('atp.srs.v1', JSON.stringify([state('a', { nextReview: NOW + 3 * DAY })]));
    const { container, t, settings } = await mount([vocab('a', 1)]);
    await flush();
    expect(q(container, '.srs-card').style.display).toBe('none');
    expect(q(container, '.srs-empty').textContent).toContain(t('srsComplete', settings.uiLang));
    expect(q(container, '.srs-progress-text').textContent).toBe('0 / 0');
    expect(q(container, '.srs-progress-bar').style.width).toBe('0%');
  });
});

describe('panel: queue construction (getDueCards)', () => {
  it('due cards first (stored order), then new cards by ascending rank; not-yet-due cards are excluded', async () => {
    localStorage.setItem('atp.srs.v1', JSON.stringify([state('due'), state('future', { nextReview: NOW + DAY })]));
    const cards = [vocab('n2', 20), vocab('future', 1), vocab('n1', 10), vocab('due', 99)];
    const { container } = await mount(cards);
    await flush();
    expect(q(container, '.srs-progress-text').textContent).toBe('0 / 3'); // due + n1 + n2
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) {
      seen.push(q(container, '.srs-headword').textContent!);
      q(container, '.srs-card').click();
      q<HTMLButtonElement>(container, '.srs-btn-good').click();
    }
    expect(seen).toEqual(['head-due', 'head-n1', 'head-n2']);
  });
  it('the daily limit is 20 cards; with 25 new cards only the 20 lowest ranks are queued', async () => {
    const cards = Array.from({ length: 25 }, (_, i) => vocab(`c${i}`, 25 - i)); // c24 has rank 1
    const { container } = await mount(cards);
    await flush();
    expect(q(container, '.srs-progress-text').textContent).toBe('0 / 20');
    expect(q(container, '.srs-headword').textContent).toBe('head-c24');
  });
  it('due cards alone can fill the limit so no new cards are appended', async () => {
    const due = Array.from({ length: 20 }, (_, i) => state(`d${i}`));
    localStorage.setItem('atp.srs.v1', JSON.stringify(due));
    const cards = [...due.map((d, i) => vocab(d.id, 100 + i)), vocab('new', 1)];
    const { container } = await mount(cards);
    await flush();
    expect(q(container, '.srs-progress-text').textContent).toBe('0 / 20');
    expect(q(container, '.srs-headword').textContent).toBe('head-d0');
  });
  it('21 due cards are cut to the limit of 20', async () => {
    const due = Array.from({ length: 21 }, (_, i) => state(`d${i}`));
    localStorage.setItem('atp.srs.v1', JSON.stringify(due));
    const { container } = await mount(due.map((d, i) => vocab(d.id, i)));
    await flush();
    expect(q(container, '.srs-progress-text').textContent).toBe('0 / 20');
  });
  it('corrupt or non-array stored state is ignored (all cards new)', async () => {
    for (const bad of ['{"a":1}', '{bad', '"str"']) {
      localStorage.setItem('atp.srs.v1', bad);
      const { container } = await mount([vocab('a', 1), vocab('b', 2)]);
      await flush();
      expect(q(container, '.srs-progress-text').textContent).toBe('0 / 2');
      expect(q(container, '.srs-stats').textContent).toContain('📚 0');
    }
  });
});

describe('panel: stats bar and streak roll-over', () => {
  const put = (over: Record<string, unknown>) => localStorage.setItem('atp.srs.stats.v1', JSON.stringify({ totalReviewed: 10, streak: 5, lastSessionDate: TODAY, correctToday: 3, totalToday: 4, ...over }));
  it('same day keeps streak and retention (3/4 = 75%)', async () => {
    put({});
    const { container, t, settings } = await mount([vocab('a', 1)]);
    await flush();
    const text = q(container, '.srs-stats').textContent!;
    expect(text).toContain('🎯 75%');
    expect(text).toContain(`🔥 5${t('srsDays', settings.uiLang)}`);
    expect(q(container, '.srs-stats').querySelectorAll('.srs-stat')[0]!.getAttribute('title')).toBe(t('srsLearned', settings.uiLang));
  });
  it('yesterday keeps the streak but resets the daily counters', async () => {
    put({ lastSessionDate: '2026-06-14' });
    const { container } = await mount([vocab('a', 1)]);
    await flush();
    expect(q(container, '.srs-stats').textContent).toContain('🎯 0%');
    expect(q(container, '.srs-stats').textContent).toContain('🔥 5');
  });
  it('older than yesterday resets the streak too', async () => {
    put({ lastSessionDate: '2026-06-10' });
    const { container } = await mount([vocab('a', 1)]);
    await flush();
    expect(q(container, '.srs-stats').textContent).toContain('🔥 0');
    expect(q(container, '.srs-stats').textContent).toContain('🎯 0%');
  });
  it('the "learned" counter equals the number of stored card states', async () => {
    localStorage.setItem('atp.srs.v1', JSON.stringify([state('a', { nextReview: NOW + DAY }), state('b', { nextReview: NOW + DAY }), state('c', { nextReview: NOW + DAY })]));
    const { container } = await mount([vocab('a', 1), vocab('n', 2)]);
    await flush();
    expect(q(container, '.srs-stats').textContent).toContain('📚 3');
  });
});

describe('panel: card faces', () => {
  it('front shows headword, pos, formatted frequency and the localized tap hint; back is hidden', async () => {
    const { container, t, settings } = await mount([vocab('a', 1, { pos: 'noun', freq: 7 })]);
    await flush();
    expect(q(container, '.srs-front .srs-headword').textContent).toBe('head-a');
    expect(q(container, '.srs-pos').textContent).toBe('noun');
    expect(q(container, '.srs-freq').textContent).toBe(`${t('srsFreq', settings.uiLang)}: 7`);
    expect(q(container, '.srs-tap').textContent).toBe(t('srsTapToReveal', settings.uiLang));
    expect(q(container, '.srs-back').style.display).toBe('none');
    expect(q(container, '.srs-front').style.display).toBe('block');
  });
  it('missing freq prints 0 and missing/null pos is empty; HTML is escaped everywhere', async () => {
    const { container } = await mount([vocab('a', 1, { h: '<b>x</b> & "q"', pos: null, freq: undefined, usage: '<i>u</i>', grammar: '<g>', root: '<r>' })]);
    await flush();
    expect(q(container, '.srs-freq').textContent).toMatch(/: 0$/);
    expect(q(container, '.srs-pos').textContent).toBe('');
    expect(q(container, '.srs-headword').textContent).toBe('<b>x</b> & "q"');
    expect(container.querySelector('.srs-front b')).toBeNull();
    expect(q(container, '.srs-grammar').textContent).toBe('<g>');
    expect(q(container, '.srs-root').textContent).toBe('√ <r>');
    expect(q(container, '.srs-usage').innerHTML).toBe('&lt;i&gt;u&lt;/i&gt;');
  });
  it('back shows grammar/root/usage only when present', async () => {
    const full = await mount([vocab('a', 1, { grammar: 'masc', root: 'bhū', usage: 'ex' })]);
    await flush();
    expect(q(full.container, '.srs-grammar').textContent).toBe('masc');
    expect(q(full.container, '.srs-root').textContent).toBe('√ bhū');
    expect(q(full.container, '.srs-usage').textContent).toBe('ex');
    const bare = await mount([vocab('a', 1)]);
    await flush();
    expect(bare.container.querySelector('.srs-grammar')).toBeNull();
    expect(bare.container.querySelector('.srs-root')).toBeNull();
    expect(bare.container.querySelector('.srs-usage')).toBeNull();
  });
  it('meaning follows the translation language: es (if present), es without text -> pt, en, pt', async () => {
    const { container, settings, mod } = await mount([vocab('a', 1), vocab('b', 2, { es: '' })]);
    await flush();
    void mod;
    const meaning = () => q(container, '.srs-meaning').textContent;
    settings.translationLang = 'es';
    window.dispatchEvent(new Event('languageChanged'));
    expect(meaning()).toBe('es-a');
    settings.translationLang = 'en';
    window.dispatchEvent(new Event('languageChanged'));
    expect(meaning()).toBe('en-a');
    settings.translationLang = 'pt';
    window.dispatchEvent(new Event('languageChanged'));
    expect(meaning()).toBe('pt-a');
    // advance to card b (es empty) with es selected -> falls back to pt
    q(container, '.srs-card').click();
    q<HTMLButtonElement>(container, '.srs-btn-good').click();
    settings.translationLang = 'es';
    window.dispatchEvent(new Event('languageChanged'));
    expect(meaning()).toBe('pt-b');
  });
});

describe('panel: flipping and rating', () => {
  it('clicking the card flips it (back + rating bar visible); a second click is a no-op', async () => {
    const { container } = await mount([vocab('a', 1)]);
    await flush();
    q(container, '.srs-card').click();
    expect(q(container, '.srs-front').style.display).toBe('none');
    expect(q(container, '.srs-back').style.display).toBe('block');
    expect(q(container, '.srs-ratings').style.display).toBe('flex');
    q(container, '.srs-card').click();
    expect(q(container, '.srs-ratings').style.display).toBe('flex');
  });
  it('the four buttons rate 0/3/4/5 with localized labels and persist SM-2 results', async () => {
    const cases: Array<[string, number, number, number]> = [
      // button, repetitions, interval, ease
      ['.srs-btn-again', 0, 1, 1.7],
      ['.srs-btn-hard', 1, 1, 2.36],
      ['.srs-btn-good', 1, 1, 2.5],
      ['.srs-btn-easy', 1, 1, 2.6],
    ];
    for (const [sel, reps, interval, ease] of cases) {
      localStorage.clear();
      const { container, t, settings } = await mount([vocab('a', 1), vocab('b', 2)]);
      await flush();
      const labels = [...container.querySelectorAll('.srs-ratings button')].map((b) => b.textContent);
      expect(labels).toEqual(['srsAgain', 'srsHard', 'srsGood', 'srsEasy'].map((k) => t(k, settings.uiLang)));
      q(container, '.srs-card').click();
      q<HTMLButtonElement>(container, sel).click();
      const s = saved();
      expect(s).toHaveLength(1);
      expect(s[0]).toMatchObject({ id: 'a', repetitions: reps, interval, lastReview: NOW, nextReview: NOW + interval * DAY });
      expect(s[0]!.easeFactor as number).toBeCloseTo(ease, 10);
    }
  });
  it('stats after rating: Again does not count as correct; Hard/Good/Easy do; streak +1 only for the first review of the day', async () => {
    const { container } = await mount([vocab('a', 1), vocab('b', 2), vocab('c', 3), vocab('d', 4)]);
    await flush();
    const rate = (sel: string) => { q(container, '.srs-card').click(); q<HTMLButtonElement>(container, sel).click(); };
    rate('.srs-btn-again');
    expect(savedStats()).toEqual({ totalReviewed: 1, streak: 1, lastSessionDate: TODAY, correctToday: 0, totalToday: 1 });
    rate('.srs-btn-hard');
    expect(savedStats()).toEqual({ totalReviewed: 2, streak: 1, lastSessionDate: TODAY, correctToday: 1, totalToday: 2 });
    rate('.srs-btn-good');
    rate('.srs-btn-easy');
    expect(savedStats()).toEqual({ totalReviewed: 4, streak: 1, lastSessionDate: TODAY, correctToday: 3, totalToday: 4 });
    expect(q(container, '.srs-stats').textContent).toContain('🎯 75%');
  });
  it('streak is not incremented when the day already has reviews', async () => {
    localStorage.setItem('atp.srs.stats.v1', JSON.stringify({ totalReviewed: 10, streak: 5, lastSessionDate: TODAY, correctToday: 3, totalToday: 4 }));
    const { container } = await mount([vocab('a', 1)]);
    await flush();
    q(container, '.srs-card').click();
    q<HTMLButtonElement>(container, '.srs-btn-good').click();
    expect(savedStats()).toEqual({ totalReviewed: 11, streak: 5, lastSessionDate: TODAY, correctToday: 4, totalToday: 5 });
  });
  it('progress advances (1/2 -> 50%) and the next card is shown unflipped', async () => {
    const { container } = await mount([vocab('a', 1), vocab('b', 2)]);
    await flush();
    q(container, '.srs-card').click();
    q<HTMLButtonElement>(container, '.srs-btn-good').click();
    expect(q(container, '.srs-progress-text').textContent).toBe('1 / 2');
    expect(q(container, '.srs-progress-bar').style.width).toBe('50%');
    expect(q(container, '.srs-headword').textContent).toBe('head-b');
    expect(q(container, '.srs-ratings').style.display).toBe('none');
    expect(q(container, '.srs-front').style.display).toBe('block');
    expect(q(container, '.srs-stats').textContent).toContain('📚 1');
  });
  it('finishing the queue shows the completion card with today\'s totals and retention', async () => {
    const { container, t, settings } = await mount([vocab('a', 1), vocab('b', 2)]);
    await flush();
    q(container, '.srs-card').click();
    q<HTMLButtonElement>(container, '.srs-btn-good').click();
    q(container, '.srs-card').click();
    q<HTMLButtonElement>(container, '.srs-btn-again').click();
    const empty = q(container, '.srs-empty');
    expect(empty.style.display).toBe('block');
    expect(q(container, '.srs-card').style.display).toBe('none');
    expect(q(container, '.srs-ratings').style.display).toBe('none');
    expect(empty.querySelector('.srs-complete-text')!.textContent).toBe(t('srsComplete', settings.uiLang));
    expect(empty.querySelector('.srs-complete-stats')!.textContent).toContain(`${t('srsReviewedToday', settings.uiLang)}: 2`);
    expect(empty.querySelector('.srs-complete-stats')!.textContent).toContain(`${t('srsRetention', settings.uiLang)}: 50%`);
    expect(q(container, '.srs-progress-text').textContent).toBe('2 / 2');
    expect(q(container, '.srs-progress-bar').style.width).toBe('100%');
  });
  it('rating buttons clicked after completion do nothing (no extra review is recorded)', async () => {
    const { container } = await mount([vocab('a', 1)]);
    await flush();
    q(container, '.srs-card').click();
    q<HTMLButtonElement>(container, '.srs-btn-good').click();
    const before = localStorage.getItem('atp.srs.stats.v1');
    q<HTMLButtonElement>(container, '.srs-btn-easy').click();
    expect(localStorage.getItem('atp.srs.stats.v1')).toBe(before);
    expect(saved()).toHaveLength(1);
    q(container, '.srs-card').click(); // flipCard guard: queue exhausted
    expect(q(container, '.srs-ratings').style.display).toBe('none');
  });
  it('an existing card keeps its history: Good on repetitions=2, interval=6 gives 15 days', async () => {
    localStorage.setItem('atp.srs.v1', JSON.stringify([state('a')]));
    const { container } = await mount([vocab('a', 1)]);
    await flush();
    q(container, '.srs-card').click();
    q<HTMLButtonElement>(container, '.srs-btn-good').click();
    expect(saved()[0]).toMatchObject({ id: 'a', interval: 15, repetitions: 3, nextReview: NOW + 15 * DAY });
  });
  it('storage failures do not block the session (progress continues, nothing is persisted)', async () => {
    const { container } = await mount([vocab('a', 1), vocab('b', 2)]);
    await flush();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    q(container, '.srs-card').click();
    q<HTMLButtonElement>(container, '.srs-btn-good').click();
    vi.restoreAllMocks();
    expect(q(container, '.srs-headword').textContent).toBe('head-b');
    expect(q(container, '.srs-progress-text').textContent).toBe('1 / 2');
    expect(localStorage.getItem('atp.srs.v1')).toBeNull();
  });
});

describe('panel: keyboard shortcuts', () => {
  const setup = async (cards = [vocab('a', 1), vocab('b', 2)]) => { const m = await mount(cards); await flush(); return m; };
  const flipped = (c: HTMLElement) => q(c, '.srs-ratings').style.display === 'flex';

  it('Space and Enter flip an unflipped card and prevent the default action; other keys do not', async () => {
    const { container } = await setup();
    key('x');
    expect(flipped(container)).toBe(false);
    const ev = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    document.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(flipped(container)).toBe(true);
    const second = await setup();
    key('Enter');
    expect(flipped(second.container)).toBe(true);
  });
  it('1/2/3/4 rate Again/Hard/Good/Easy on a flipped card; other keys do nothing', async () => {
    const table: Array<[string, number, number]> = [['1', 0, 1.7], ['2', 1, 2.36], ['3', 1, 2.5], ['4', 1, 2.6]];
    for (const [k, reps, ease] of table) {
      localStorage.clear();
      const { container } = await setup();
      key(' ');
      key('5');
      key(' '); // flipped + non-rating key
      expect(saved()).toHaveLength(0);
      expect(flipped(container)).toBe(true);
      key(k);
      expect(saved()[0]).toMatchObject({ id: 'a', repetitions: reps });
      expect(saved()[0]!.easeFactor as number).toBeCloseTo(ease, 10);
      expect(q(container, '.srs-headword').textContent).toBe('head-b');
    }
  });
  it('digits do nothing before the card is flipped', async () => {
    await setup();
    key('3');
    expect(saved()).toHaveLength(0);
  });
  it('ignored when the overlay is missing or hidden, or the container is hidden', async () => {
    const none = await mount([vocab('a', 1)], { noOverlay: true });
    await flush();
    key(' ');
    expect(flipped(none.container)).toBe(false);
    const hidden = await setup();
    hidden.overlay.style.display = 'none';
    key(' ');
    expect(flipped(hidden.container)).toBe(false);
    hidden.overlay.style.display = 'flex';
    hidden.container.style.display = 'none';
    key(' ');
    expect(flipped(hidden.container)).toBe(false);
  });
  it('ignored with Ctrl/Meta/Alt modifiers', async () => {
    const { container } = await setup();
    for (const mod of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) key(' ', mod);
    expect(flipped(container)).toBe(false);
    key(' ');
    expect(flipped(container)).toBe(true);
    for (const mod of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) key('1', mod);
    expect(saved()).toHaveLength(0);
  });
  it('ignored when typing in form controls, buttons, links or contenteditable regions', async () => {
    const { container, overlay } = await setup();
    for (const tag of ['input', 'textarea', 'select', 'button', 'a']) {
      const el = document.createElement(tag);
      overlay.appendChild(el);
      key(' ', {}, el);
      expect(flipped(container)).toBe(false);
    }
    const ce = document.createElement('div');
    Object.defineProperty(ce, 'isContentEditable', { value: true });
    overlay.appendChild(ce);
    key(' ', {}, ce);
    expect(flipped(container)).toBe(false);
    // a plain div target is NOT ignored
    const plain = document.createElement('div');
    overlay.appendChild(plain);
    key(' ', {}, plain);
    expect(flipped(container)).toBe(true);
  });
  it('after the last card is rated, keys no longer flip or rate', async () => {
    const { container } = await setup([vocab('a', 1)]);
    key(' ');
    key('3');
    expect(saved()).toHaveLength(1);
    key(' ');
    key('3');
    expect(flipped(container)).toBe(false);
    expect(saved()).toHaveLength(1);
    expect(savedStats()!.totalReviewed).toBe(1);
  });
});

describe('panel: languageChanged re-rendering', () => {
  it('relabels rating buttons and the stats tooltips in the new UI language', async () => {
    const { container, settings, t } = await mount([vocab('a', 1)]);
    await flush();
    settings.uiLang = 'es';
    window.dispatchEvent(new Event('languageChanged'));
    expect([...container.querySelectorAll('.srs-ratings button')].map((b) => b.textContent)).toEqual(['srsAgain', 'srsHard', 'srsGood', 'srsEasy'].map((k) => t(k, 'es')));
    expect(q(container, '.srs-freq').textContent).toContain(t('srsFreq', 'es'));
    expect(q(container, '.srs-stat').getAttribute('title')).toBe(t('srsLearned', 'es'));
  });
  it('keeps a flipped card flipped and an unflipped card unflipped', async () => {
    const { container, settings } = await mount([vocab('a', 1)]);
    await flush();
    settings.uiLang = 'en';
    window.dispatchEvent(new Event('languageChanged'));
    expect(q(container, '.srs-ratings').style.display).toBe('none');
    expect(q(container, '.srs-front').style.display).toBe('block');
    q(container, '.srs-card').click();
    window.dispatchEvent(new Event('languageChanged'));
    expect(q(container, '.srs-ratings').style.display).toBe('flex');
    expect(q(container, '.srs-back').style.display).toBe('block');
  });
  it('re-renders the completion screen and the no-data message in the new language', async () => {
    const done = await mount([vocab('a', 1)]);
    await flush();
    q(done.container, '.srs-card').click();
    q<HTMLButtonElement>(done.container, '.srs-btn-good').click();
    done.settings.uiLang = 'en';
    window.dispatchEvent(new Event('languageChanged'));
    expect(q(done.container, '.srs-complete-text').textContent).toBe(done.t('srsComplete', 'en'));

    const nodata = await mount('http-error');
    await flush();
    nodata.settings.uiLang = 'es';
    window.dispatchEvent(new Event('languageChanged'));
    expect(q(nodata.container, '.srs-empty').textContent).toBe(nodata.t('srsNoData', 'es'));
  });
  it('ignores a click on the card once the deck is finished', async () => {
    const { container } = await mount([vocab('a', 1)]);
    await flush();
    q(container, '.srs-card').click();
    q<HTMLButtonElement>(container, '.srs-btn-good').click();
    expect(q(container, '.srs-complete-text').textContent).toBeTruthy();
    q(container, '.srs-card').click();
    expect(q(container, '.srs-complete-text').textContent).toBeTruthy();
  });
  it('re-renders the loading placeholder while the deck is still loading', async () => {
    const pending = new Promise(() => {});
    const { container, settings, t } = await mount(pending);
    settings.uiLang = 'en';
    window.dispatchEvent(new Event('languageChanged'));
    expect(q(container, '.srs-front').textContent).toBe(t('srsLoading', 'en'));
  });
});
