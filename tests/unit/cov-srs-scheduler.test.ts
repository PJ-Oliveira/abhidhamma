/**
 * Rigorous unit tests for src/abhidhamma-srs/scheduler.ts.
 * Every expected number below is derived by hand from the documented SM-2 / Anki rules
 * (comments show the arithmetic), never copied from the implementation output.
 * All timestamps are built from LOCAL noon so that local-day comparisons are timezone-safe.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  buildEarlyReviewQueue,
  buildProgressiveCloze,
  buildStudyQueue,
  computeAllChapterProgress,
  computeDailyNewQuota,
  computePacePlanSummary,
  computePlan90Summary,
  computeProportionalExtraBatch,
  countDueCards,
  countLeeches,
  createInitialAnkiCardState,
  createInitialAnkiStats,
  DAY_MS,
  DEFAULT_ANKI_CONFIG,
  DEFAULT_LEARN_AHEAD_MS,
  defaultClozeStage,
  ensurePaceTarget,
  formatIntervalDuration,
  getMaxIntervalForHorizon,
  getReserveDaysForHorizon,
  interleaveByChapter,
  isCardMemorized,
  isCardUnlocked,
  isLeech,
  isRecitationCard,
  isReviewDue,
  loadAnkiCardStates,
  loadAnkiConfig,
  loadAnkiStats,
  loadMnemonicNotes,
  localDayString,
  MINUTE_MS,
  normalizeAnkiConfig,
  normalizeHorizonDays,
  previewAnkiIntervals,
  previousLocalDayString,
  saveAnkiCardStates,
  saveAnkiConfig,
  saveAnkiStats,
  saveMnemonicNote,
  scheduleAnkiCard,
  setPaceHorizon,
  STORAGE_CONFIG_KEY,
  STORAGE_MNEMONICS_KEY,
  STORAGE_STATES_KEY,
  STORAGE_STATS_KEY,
} from '../../src/abhidhamma-srs/scheduler.js';
import type {
  AbhidhammaCard,
  AbhidhammaChapterMeta,
  AnkiCardState,
  AnkiConfig,
  AnkiStats,
} from '../../src/abhidhamma-srs/types.js';

const NOW = new Date(2026, 5, 15, 12, 0, 0).getTime(); // 2026-06-15 12:00 local
const L = (s: string) => ({ pt: `${s} PT`, en: `${s} EN`, es: `${s} ES` });

function mkCard(id: string, chapter: number, tier: AbhidhammaCard['tier'] = 'atom', extra: Partial<AbhidhammaCard> = {}): AbhidhammaCard {
  return {
    id,
    chapter,
    axis: 'citta',
    tier,
    requires: [],
    paliTerm: id,
    categoryLabel: L('cat'),
    prompt: L('p'),
    answer: L('a'),
    source: {},
    ...extra,
  } as AbhidhammaCard;
}
function mkChapter(chapter: number, unlockPrevAtomPct: number, houseUnlockAtomPct: number): AbhidhammaChapterMeta {
  return { chapter, paliTitle: `Pali ${chapter}`, title: L('t'), subtitle: L('s'), unlockPrevAtomPct, houseUnlockAtomPct };
}
function st(id: string, over: Partial<AnkiCardState> = {}): AnkiCardState {
  return { ...createInitialAnkiCardState(id), ...over };
}
const stats0: AnkiStats = { totalReviewed: 0, reviewedToday: 0, correctToday: 0, newStudiedToday: 0, streak: 0, lastSessionDate: localDayString(NOW) };
const cfg = (over: Partial<AnkiConfig> = {}): AnkiConfig => ({ ...DEFAULT_ANKI_CONFIG, ...over });
/** Horizon-90 config: max interval cap is 21 instead of the 10 of the default horizon 30. */
const cfg90 = (over: Partial<AnkiConfig> = {}): AnkiConfig => cfg({ paceHorizonDays: 90, maxIntervalDays: 21, ...over });

describe('horizon helpers & constants', () => {
  it('normalizeHorizonDays keeps 30/60/90 and falls back to 30 for anything else', () => {
    expect(normalizeHorizonDays(30)).toBe(30);
    expect(normalizeHorizonDays(60)).toBe(60);
    expect(normalizeHorizonDays(90)).toBe(90);
    expect(normalizeHorizonDays(45)).toBe(30);
    expect(normalizeHorizonDays('60')).toBe(30);
    expect(normalizeHorizonDays(undefined)).toBe(30);
  });
  it('reserve days are 0/6/12 and max intervals 10/15/21 for 30/60/90', () => {
    expect([30, 60, 90].map((h) => getReserveDaysForHorizon(h as 30 | 60 | 90))).toEqual([0, 6, 12]);
    expect([30, 60, 90].map((h) => getMaxIntervalForHorizon(h as 30 | 60 | 90))).toEqual([10, 15, 21]);
  });
  it('exposes the time constants used by the scheduler', () => {
    expect(MINUTE_MS).toBe(60000);
    expect(DAY_MS).toBe(86400000);
    expect(DEFAULT_LEARN_AHEAD_MS).toBe(20 * 60000);
  });
});

describe('normalizeAnkiConfig / setPaceHorizon / ensurePaceTarget', () => {
  it('returns the documented defaults for undefined and null input', () => {
    expect(normalizeAnkiConfig()).toEqual(DEFAULT_ANKI_CONFIG);
    expect(normalizeAnkiConfig(null)).toEqual(DEFAULT_ANKI_CONFIG);
    expect(DEFAULT_ANKI_CONFIG.learningStepsMin).toEqual([1, 10]);
    expect(DEFAULT_ANKI_CONFIG.maxIntervalDays).toBe(10);
  });
  it('clamps newCardsPerDay into [0,12] with floor, and replaces non-finite by 12', () => {
    expect(normalizeAnkiConfig({ newCardsPerDay: 7.9 }).newCardsPerDay).toBe(7);
    expect(normalizeAnkiConfig({ newCardsPerDay: 99 }).newCardsPerDay).toBe(12);
    expect(normalizeAnkiConfig({ newCardsPerDay: -5 }).newCardsPerDay).toBe(0);
    expect(normalizeAnkiConfig({ newCardsPerDay: NaN }).newCardsPerDay).toBe(12);
    expect(normalizeAnkiConfig({ newCardsPerDay: Infinity }).newCardsPerDay).toBe(12);
  });
  it('clamps maxIntervalDays to [1, horizon cap]; non-positive / non-finite use the horizon default', () => {
    // horizon 60 -> default cap 15
    expect(normalizeAnkiConfig({ paceHorizonDays: 60, maxIntervalDays: 100 }).maxIntervalDays).toBe(15);
    expect(normalizeAnkiConfig({ paceHorizonDays: 60, maxIntervalDays: 3.7 }).maxIntervalDays).toBe(3);
    expect(normalizeAnkiConfig({ paceHorizonDays: 60, maxIntervalDays: 0 }).maxIntervalDays).toBe(15);
    expect(normalizeAnkiConfig({ paceHorizonDays: 60, maxIntervalDays: -2 }).maxIntervalDays).toBe(15);
    expect(normalizeAnkiConfig({ paceHorizonDays: 60, maxIntervalDays: NaN }).maxIntervalDays).toBe(15);
    expect(normalizeAnkiConfig({ paceHorizonDays: 60, maxIntervalDays: Infinity }).maxIntervalDays).toBe(15);
    // 0.5 is positive+finite -> floor 0 -> max(1, ...) = 1
    expect(normalizeAnkiConfig({ maxIntervalDays: 0.5 }).maxIntervalDays).toBe(1);
  });
  it('sanitises extraNewCount, strictClinicalGrading, maxReviewsPerDay and invalid horizons', () => {
    expect(normalizeAnkiConfig({ extraNewCount: 2.9 }).extraNewCount).toBe(2);
    expect(normalizeAnkiConfig({ extraNewCount: -3 }).extraNewCount).toBe(0);
    expect(normalizeAnkiConfig({ extraNewCount: NaN }).extraNewCount).toBe(0);
    expect(normalizeAnkiConfig({ strictClinicalGrading: false }).strictClinicalGrading).toBe(false);
    expect(normalizeAnkiConfig({}).strictClinicalGrading).toBe(true);
    expect(normalizeAnkiConfig({ maxReviewsPerDay: 5 }).maxReviewsPerDay).toBe(9999);
    expect(normalizeAnkiConfig({ paceHorizonDays: 45 as never }).paceHorizonDays).toBe(30);
  });
  it('setPaceHorizon sets target = now + horizon days, adaptive on, and the horizon interval cap', () => {
    const c = setPaceHorizon(cfg({ adaptivePace: false }), 60, NOW);
    expect(c.adaptivePace).toBe(true);
    expect(c.paceHorizonDays).toBe(60);
    expect(c.paceTargetMs).toBe(NOW + 60 * DAY_MS);
    expect(c.maxIntervalDays).toBe(15);
    const bad = setPaceHorizon(cfg(), 45 as never, NOW);
    expect(bad.paceHorizonDays).toBe(30);
    expect(bad.paceTargetMs).toBe(NOW + 30 * DAY_MS);
    const dflt = setPaceHorizon(cfg(), 90);
    expect(dflt.paceTargetMs).toBeGreaterThan(Date.now() + 89 * DAY_MS);
  });
  it('ensurePaceTarget initialises the target only when adaptive and unset (idempotent)', () => {
    expect(ensurePaceTarget(cfg({ adaptivePace: false, paceTargetMs: 0 }), NOW).paceTargetMs).toBe(0);
    expect(ensurePaceTarget(cfg({ adaptivePace: true, paceTargetMs: 12345 }), NOW).paceTargetMs).toBe(12345);
    const first = ensurePaceTarget(cfg({ adaptivePace: true, paceTargetMs: 0, paceHorizonDays: 60 }), NOW);
    expect(first.paceTargetMs).toBe(NOW + 60 * DAY_MS);
    expect(ensurePaceTarget(first, NOW + 5 * DAY_MS).paceTargetMs).toBe(NOW + 60 * DAY_MS);
    expect(ensurePaceTarget(cfg({ adaptivePace: true, paceTargetMs: 0 })).paceTargetMs).toBeGreaterThan(Date.now() + 29 * DAY_MS);
  });
});

describe('initial state factories & local-day helpers', () => {
  it('createInitialAnkiCardState uses the config starting ease', () => {
    const s = createInitialAnkiCardState('x');
    expect(s).toEqual({ id: 'x', phase: 'new', step: 0, intervalDays: 0, lapsedIntervalDays: 1, easeFactor: 2.5, reps: 0, lapses: 0, dueAt: 0, lastReviewAt: 0 });
    expect(createInitialAnkiCardState('y', cfg({ startingEase: 2.1 })).easeFactor).toBe(2.1);
  });
  it('localDayString / previousLocalDayString are zero-padded calendar days (month & year rollover)', () => {
    expect(localDayString(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05');
    expect(localDayString(new Date(2026, 10, 30, 0, 1).getTime())).toBe('2026-11-30');
    expect(previousLocalDayString(new Date(2026, 2, 1, 12).getTime())).toBe('2026-02-28');
    expect(previousLocalDayString(new Date(2026, 0, 1, 12).getTime())).toBe('2025-12-31');
    expect(previousLocalDayString(new Date(2028, 2, 1, 12).getTime())).toBe('2028-02-29'); // leap year
  });
  describe('createInitialAnkiStats default argument', () => {
    afterEach(() => vi.useRealTimers());
    it('defaults lastSessionDate to the current local day', () => {
      vi.useFakeTimers();
      vi.setSystemTime(NOW);
      expect(createInitialAnkiStats()).toEqual({ totalReviewed: 0, reviewedToday: 0, correctToday: 0, newStudiedToday: 0, streak: 0, lastSessionDate: '2026-06-15' });
      expect(createInitialAnkiStats('2020-02-02').lastSessionDate).toBe('2020-02-02');
    });
  });
});

describe('localStorage persistence', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('loadAnkiCardStates: missing / null / non-object / corrupt -> {}; valid -> parsed', () => {
    expect(loadAnkiCardStates()).toEqual({});
    localStorage.setItem(STORAGE_STATES_KEY, 'null');
    expect(loadAnkiCardStates()).toEqual({});
    localStorage.setItem(STORAGE_STATES_KEY, '5');
    expect(loadAnkiCardStates()).toEqual({});
    localStorage.setItem(STORAGE_STATES_KEY, '{bad');
    expect(loadAnkiCardStates()).toEqual({});
    saveAnkiCardStates({ a: st('a', { reps: 4 }) });
    expect(JSON.parse(localStorage.getItem(STORAGE_STATES_KEY)!).a.reps).toBe(4);
    expect(loadAnkiCardStates().a?.reps).toBe(4);
  });
  it('saveAnkiCardStates swallows quota errors and leaves earlier data untouched', () => {
    saveAnkiCardStates({ a: st('a', { reps: 1 }) });
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    saveAnkiCardStates({ a: st('a', { reps: 9 }) });
    expect(spy).toHaveBeenCalledWith(STORAGE_STATES_KEY, expect.any(String));
    spy.mockRestore();
    expect(loadAnkiCardStates().a?.reps).toBe(1);
  });

  it('loadAnkiStats: same-day payload keeps counters and coalesces invalid ones to 0', () => {
    localStorage.setItem(
      STORAGE_STATS_KEY,
      JSON.stringify({ totalReviewed: 10, reviewedToday: 'x', correctToday: 3, newStudiedToday: null, streak: 4, lastSessionDate: '2026-06-15' })
    );
    expect(loadAnkiStats(NOW)).toEqual({ totalReviewed: 10, reviewedToday: 0, correctToday: 3, newStudiedToday: 0, streak: 4, lastSessionDate: '2026-06-15' });
    // non-finite numbers are coalesced as well
    localStorage.setItem(STORAGE_STATS_KEY, '{"totalReviewed":1e999,"lastSessionDate":"2026-06-15"}');
    expect(loadAnkiStats(NOW).totalReviewed).toBe(0);
  });
  it('loadAnkiStats: yesterday keeps streak, rolls the daily counters to 0, keeps totalReviewed', () => {
    localStorage.setItem(
      STORAGE_STATS_KEY,
      JSON.stringify({ totalReviewed: 50, reviewedToday: 9, correctToday: 8, newStudiedToday: 5, streak: 6, lastSessionDate: '2026-06-14' })
    );
    expect(loadAnkiStats(NOW)).toEqual({ totalReviewed: 50, reviewedToday: 0, correctToday: 0, newStudiedToday: 0, streak: 6, lastSessionDate: '2026-06-15' });
  });
  it('loadAnkiStats: older than yesterday resets streak; missing fields default to 0', () => {
    localStorage.setItem(STORAGE_STATS_KEY, JSON.stringify({ totalReviewed: 50, streak: 6, lastSessionDate: '2026-06-10' }));
    expect(loadAnkiStats(NOW)).toEqual({ totalReviewed: 50, reviewedToday: 0, correctToday: 0, newStudiedToday: 0, streak: 0, lastSessionDate: '2026-06-15' });
    localStorage.setItem(STORAGE_STATS_KEY, JSON.stringify({ lastSessionDate: '2026-06-14' }));
    expect(loadAnkiStats(NOW)).toEqual({ totalReviewed: 0, reviewedToday: 0, correctToday: 0, newStudiedToday: 0, streak: 0, lastSessionDate: '2026-06-15' });
    localStorage.setItem(STORAGE_STATS_KEY, JSON.stringify({ streak: 3 }));
    expect(loadAnkiStats(NOW).streak).toBe(0);
  });
  it('loadAnkiStats: missing / null / scalar / corrupt payload -> fresh stats for today', () => {
    const fresh = { totalReviewed: 0, reviewedToday: 0, correctToday: 0, newStudiedToday: 0, streak: 0, lastSessionDate: '2026-06-15' };
    expect(loadAnkiStats(NOW)).toEqual(fresh);
    localStorage.setItem(STORAGE_STATS_KEY, 'null');
    expect(loadAnkiStats(NOW)).toEqual(fresh);
    localStorage.setItem(STORAGE_STATS_KEY, '7');
    expect(loadAnkiStats(NOW)).toEqual(fresh);
    localStorage.setItem(STORAGE_STATS_KEY, '{bad');
    expect(loadAnkiStats(NOW)).toEqual(fresh);
  });
  it('loadAnkiStats default nowMs uses the real clock; saveAnkiStats round-trips and swallows errors', () => {
    const today = localDayString(Date.now());
    saveAnkiStats({ totalReviewed: 2, reviewedToday: 2, correctToday: 1, newStudiedToday: 1, streak: 1, lastSessionDate: today });
    expect(loadAnkiStats()).toEqual({ totalReviewed: 2, reviewedToday: 2, correctToday: 1, newStudiedToday: 1, streak: 1, lastSessionDate: today });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    saveAnkiStats({ totalReviewed: 99, reviewedToday: 0, correctToday: 0, newStudiedToday: 0, streak: 0, lastSessionDate: today });
    vi.restoreAllMocks();
    expect(loadAnkiStats().totalReviewed).toBe(2);
  });

  it('loadAnkiConfig: missing -> the DEFAULT object; valid -> normalized; corrupt -> default; null -> defaults', () => {
    expect(loadAnkiConfig()).toBe(DEFAULT_ANKI_CONFIG);
    localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify({ newCardsPerDay: 99, paceHorizonDays: 60 }));
    const c = loadAnkiConfig();
    expect(c.newCardsPerDay).toBe(12);
    expect(c.paceHorizonDays).toBe(60);
    expect(c.maxIntervalDays).toBe(10); // default 10, clamped to horizon cap 15 -> stays 10
    localStorage.setItem(STORAGE_CONFIG_KEY, '{bad');
    expect(loadAnkiConfig()).toBe(DEFAULT_ANKI_CONFIG);
    localStorage.setItem(STORAGE_CONFIG_KEY, 'null');
    expect(loadAnkiConfig()).toEqual(DEFAULT_ANKI_CONFIG);
  });
  it('saveAnkiConfig stores the NORMALIZED config and swallows quota errors', () => {
    saveAnkiConfig(cfg({ newCardsPerDay: 99, extraNewCount: -4 }));
    const stored = JSON.parse(localStorage.getItem(STORAGE_CONFIG_KEY)!);
    expect(stored.newCardsPerDay).toBe(12);
    expect(stored.extraNewCount).toBe(0);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    saveAnkiConfig(cfg({ newCardsPerDay: 1 }));
    vi.restoreAllMocks();
    expect(JSON.parse(localStorage.getItem(STORAGE_CONFIG_KEY)!).newCardsPerDay).toBe(12);
  });

  it('mnemonic notes: load tolerates missing/scalar/corrupt; save trims, deletes on blank, survives quota errors', () => {
    expect(loadMnemonicNotes()).toEqual({});
    localStorage.setItem(STORAGE_MNEMONICS_KEY, '123');
    expect(loadMnemonicNotes()).toEqual({});
    localStorage.setItem(STORAGE_MNEMONICS_KEY, 'null');
    expect(loadMnemonicNotes()).toEqual({});
    localStorage.setItem(STORAGE_MNEMONICS_KEY, '{bad');
    expect(loadMnemonicNotes()).toEqual({});
    localStorage.clear();
    expect(saveMnemonicNote('a', '  hook  ')).toEqual({ a: 'hook' });
    expect(saveMnemonicNote('b', 'two')).toEqual({ a: 'hook', b: 'two' });
    expect(JSON.parse(localStorage.getItem(STORAGE_MNEMONICS_KEY)!)).toEqual({ a: 'hook', b: 'two' });
    expect(saveMnemonicNote('a', '   ')).toEqual({ b: 'two' });
    expect(loadMnemonicNotes()).toEqual({ b: 'two' });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(saveMnemonicNote('c', 'three')).toEqual({ b: 'two', c: 'three' });
    vi.restoreAllMocks();
    expect(loadMnemonicNotes()).toEqual({ b: 'two' });
  });
});

describe('leech / recitation / due predicates', () => {
  it('isRecitationCard depends only on axis === recitation', () => {
    expect(isRecitationCard(mkCard('a', 1, 'atom', { axis: 'recitation' }))).toBe(true);
    expect(isRecitationCard(mkCard('a', 1, 'atom', { axis: 'citta', mode: 'cloze_pali' }))).toBe(false);
  });
  it('isLeech uses lapses >= threshold (default 4); undefined is never a leech', () => {
    expect(isLeech(undefined)).toBe(false);
    expect(isLeech(st('a', { lapses: 3 }))).toBe(false);
    expect(isLeech(st('a', { lapses: 4 }))).toBe(true);
    expect(isLeech(st('a', { lapses: 2 }), 2)).toBe(true);
  });
  it('countLeeches counts states at/above the threshold', () => {
    const states = { a: st('a', { lapses: 4 }), b: st('b', { lapses: 9 }), c: st('c', { lapses: 1 }) };
    expect(countLeeches(states)).toBe(2);
    expect(countLeeches(states, 9)).toBe(1);
    expect(countLeeches({})).toBe(0);
  });
  it('isReviewDue: new/undefined never due; learning needs dueAt<=now; review is due for the whole local day', () => {
    expect(isReviewDue(undefined, NOW)).toBe(false);
    expect(isReviewDue(st('a'), NOW)).toBe(false);
    expect(isReviewDue(st('a', { phase: 'learning', dueAt: NOW }), NOW)).toBe(true);
    expect(isReviewDue(st('a', { phase: 'learning', dueAt: NOW + 1 }), NOW)).toBe(false);
    expect(isReviewDue(st('a', { phase: 'relearning', dueAt: NOW + 3 * 3600_000 }), NOW)).toBe(false); // same day but later: still waits
    expect(isReviewDue(st('a', { phase: 'review', dueAt: NOW - 1 }), NOW)).toBe(true);
    expect(isReviewDue(st('a', { phase: 'review', dueAt: NOW + 3 * 3600_000 }), NOW)).toBe(true); // 15:00 same day -> due
    expect(isReviewDue(st('a', { phase: 'review', dueAt: NOW + 13 * 3600_000 }), NOW)).toBe(false); // 01:00 next day
    expect(isReviewDue(st('a', { phase: 'review', dueAt: NOW + 5 * DAY_MS }), NOW)).toBe(false);
  });
  it('isReviewDue default nowMs uses the real clock', () => {
    expect(isReviewDue(st('a', { phase: 'learning', dueAt: Date.now() - 1000 }))).toBe(true);
    expect(isReviewDue(st('a', { phase: 'learning', dueAt: Date.now() + 3600_000 }))).toBe(false);
  });
  it('countDueCards counts only due cards of the given list', () => {
    const cards = [mkCard('a', 1), mkCard('b', 1), mkCard('c', 1), mkCard('d', 1)];
    const states = {
      a: st('a', { phase: 'review', dueAt: NOW - 1 }),
      b: st('b', { phase: 'review', dueAt: NOW + 4 * DAY_MS }),
      c: st('c', { phase: 'learning', dueAt: NOW - 1 }),
    };
    expect(countDueCards(cards, states, NOW)).toBe(2);
    const t = Date.now();
    expect(countDueCards(cards, { a: st('a', { phase: 'review', dueAt: t - 1000 }), b: st('b', { phase: 'review', dueAt: t + 5 * DAY_MS }) })).toBe(1); // default clock
  });
  it('isCardMemorized is true only for the review phase', () => {
    expect(isCardMemorized(undefined)).toBe(false);
    expect(isCardMemorized(st('a'))).toBe(false);
    expect(isCardMemorized(st('a', { phase: 'learning' }))).toBe(false);
    expect(isCardMemorized(st('a', { phase: 'relearning' }))).toBe(false);
    expect(isCardMemorized(st('a', { phase: 'review' }))).toBe(true);
  });
});

describe('computeDailyNewQuota', () => {
  const newCards = (n: number, prefix = 'n') => Array.from({ length: n }, (_, i) => mkCard(`${prefix}${i}`, 1));

  it('manual mode: newCardsPerDay (+ extra for TODAY only), capped at 12', () => {
    const cards = newCards(50);
    const manual = cfg({ adaptivePace: false, newCardsPerDay: 5 });
    expect(computeDailyNewQuota(cards, {}, stats0, manual, NOW)).toBe(5);
    expect(computeDailyNewQuota(cards, {}, stats0, { ...manual, extraNewDate: '2026-06-15', extraNewCount: 3 }, NOW)).toBe(8);
    expect(computeDailyNewQuota(cards, {}, stats0, { ...manual, extraNewDate: '2026-06-14', extraNewCount: 3 }, NOW)).toBe(5);
    expect(computeDailyNewQuota(cards, {}, stats0, { ...manual, extraNewDate: '2026-06-15', extraNewCount: 12 }, NOW)).toBe(12); // 5+12 capped
  });
  it('adaptive but target not initialised (paceTargetMs<=0) behaves as manual', () => {
    expect(computeDailyNewQuota(newCards(50), {}, stats0, cfg({ adaptivePace: true, paceTargetMs: 0, newCardsPerDay: 4 }), NOW)).toBe(4);
  });
  it('adaptive: remaining new cards spread over the days left (ceil)', () => {
    // horizon 30, reserve 0, target in 30 d: base = ceil(60/30) = 2
    const c30 = cfg({ adaptivePace: true, paceTargetMs: NOW + 30 * DAY_MS });
    expect(computeDailyNewQuota(newCards(60), {}, stats0, c30, NOW)).toBe(2);
    // already studied 3 new today are added back: ceil((60+3)/30) = ceil(2.1) = 3
    expect(computeDailyNewQuota(newCards(60), {}, { ...stats0, newStudiedToday: 3 }, c30, NOW)).toBe(3);
    // clamp to PACE_MAX_NEW=12: ceil(1000/30) = 34 -> 12
    expect(computeDailyNewQuota(newCards(1000), {}, stats0, c30, NOW)).toBe(12);
    // clamp to PACE_MIN_NEW=1: ceil(1/30) = 1
    expect(computeDailyNewQuota(newCards(1), {}, stats0, c30, NOW)).toBe(1);
    // studied cards (non-new) are not "remaining": 4 new + 2 review -> ceil(4/30) = 1
    const mixed = [...newCards(4), mkCard('r1', 1), mkCard('r2', 1)];
    expect(computeDailyNewQuota(mixed, { r1: st('r1', { phase: 'review', dueAt: NOW + 9 * DAY_MS }), r2: st('r2', { phase: 'learning', dueAt: NOW + 9 * DAY_MS }) }, stats0, c30, NOW)).toBe(1);
  });
  it('adaptive: zero remaining new cards -> quota 0 (even with extra configured)', () => {
    const c = cfg({ adaptivePace: true, paceTargetMs: NOW + 30 * DAY_MS, extraNewDate: '2026-06-15', extraNewCount: 5 });
    expect(computeDailyNewQuota([mkCard('r', 1)], { r: st('r', { phase: 'review', dueAt: NOW + DAY_MS * 9 }) }, stats0, c, NOW)).toBe(0);
    expect(computeDailyNewQuota([], {}, stats0, c, NOW)).toBe(0);
  });
  it('adaptive: inside the reserve window the quota is spread over the TOTAL days left', () => {
    // horizon 90 (reserve 12), target in 10 d -> msLeft = 10d-12d < 0; totalDaysLeft = ceil(10) = 10; base = ceil(50/10) = 5
    const c = cfg90({ adaptivePace: true, paceTargetMs: NOW + 10 * DAY_MS });
    expect(computeDailyNewQuota(newCards(50), {}, stats0, c, NOW)).toBe(5);
    // target already in the past: totalDaysLeft = max(1, ceil(-5)) = 1; base = min(12, 50) = 12
    expect(computeDailyNewQuota(newCards(50), {}, stats0, cfg90({ adaptivePace: true, paceTargetMs: NOW - 5 * DAY_MS }), NOW)).toBe(12);
    // reserve respected when time remains: target in 42 d, reserve 12 -> daysLeft 30 -> ceil(60/30) = 2
    expect(computeDailyNewQuota(newCards(60), {}, stats0, cfg90({ adaptivePace: true, paceTargetMs: NOW + 42 * DAY_MS }), NOW)).toBe(2);
  });
  it('adaptive: corrupted negative newStudiedToday can drive the base to 0 (defensive branch), extra still added', () => {
    // remaining 3, newStudiedToday -3 -> ceil(0/30) = 0 -> base 0
    const c = cfg({ adaptivePace: true, paceTargetMs: NOW + 30 * DAY_MS });
    expect(computeDailyNewQuota(newCards(3), {}, { ...stats0, newStudiedToday: -3 }, c, NOW)).toBe(0);
    expect(computeDailyNewQuota(newCards(3), {}, { ...stats0, newStudiedToday: -3 }, { ...c, extraNewDate: '2026-06-15', extraNewCount: 2 }, NOW)).toBe(2);
  });
  it('adaptive: backlog of due reviews throttles the new quota (x0.8 >=120, x0.6 >=200, x0.4 >=300)', () => {
    // 300 new cards over 30 d -> base ceil(300/30) = 10
    const c = cfg({ adaptivePace: true, paceTargetMs: NOW + 30 * DAY_MS });
    const build = (due: number) => {
      const cards = [...newCards(300), ...Array.from({ length: due }, (_, i) => mkCard(`d${i}`, 1))];
      const states: Record<string, AnkiCardState> = {};
      for (let i = 0; i < due; i++) states[`d${i}`] = st(`d${i}`, { phase: 'review', dueAt: NOW - 1000 });
      return computeDailyNewQuota(cards, states, stats0, c, NOW);
    };
    expect(build(119)).toBe(10); // no throttle
    expect(build(120)).toBe(8); // ceil(10*0.8)
    expect(build(199)).toBe(8);
    expect(build(200)).toBe(6); // ceil(10*0.6)
    expect(build(299)).toBe(6);
    expect(build(300)).toBe(4); // ceil(10*0.4)
  });
  it('adaptive: extra cards for today are added after throttling and the total is capped at 12', () => {
    const c = cfg({ adaptivePace: true, paceTargetMs: NOW + 30 * DAY_MS, extraNewDate: '2026-06-15', extraNewCount: 4 });
    // 300 new / 30 d = 10; +4 = 14 -> 12
    expect(computeDailyNewQuota(newCards(300), {}, stats0, c, NOW)).toBe(12);
    // 60 new -> base 2 ; +4 = 6
    expect(computeDailyNewQuota(newCards(60), {}, stats0, c, NOW)).toBe(6);
  });
  it('default nowMs uses the real clock (manual path)', () => {
    expect(computeDailyNewQuota([], {}, stats0, cfg({ adaptivePace: false, newCardsPerDay: 3 }))).toBe(3);
  });
});

describe('computePlan90Summary', () => {
  const cards10 = Array.from({ length: 10 }, (_, i) => mkCard(`k${i}`, 1));
  const base = (): Record<string, AnkiCardState> => ({
    k0: st('k0', { phase: 'review', dueAt: NOW - 1000 }), // memorized + due
    k1: st('k1', { phase: 'review', dueAt: NOW + 5 * DAY_MS }), // memorized
    k2: st('k2', { phase: 'review', dueAt: NOW + 5 * DAY_MS }), // memorized
    k3: st('k3', { phase: 'learning', dueAt: NOW - 1 }), // due, not memorized
    // k4..k9 new
  });

  it('computes day / remaining / counts / progress for a fresh 30-day plan', () => {
    const s = computePlan90Summary(cards10, base(), stats0, cfg({ adaptivePace: false, paceTargetMs: 0 }), NOW);
    // target = NOW+30d -> start = NOW -> elapsed 0 -> day 1; daysRemaining = 30
    expect(s.currentDay).toBe(1);
    expect(s.totalDays).toBe(30);
    expect(s.reserveDays).toBe(0);
    expect(s.maxIntervalDays).toBe(10);
    expect(s.daysRemaining).toBe(30);
    expect(s.totalCards).toBe(10);
    expect(s.memorizedCards).toBe(3);
    expect(s.remainingNewCards).toBe(6);
    expect(s.dueNowCount).toBe(2); // k0 review due + k3 learning due
    expect(s.isConsolidationPhase).toBe(false);
    expect(s.dailyNewTarget).toBe(1); // ceil(6/30)
    expect(s.newRemainingToday).toBe(1); // min(6, 1-0)
    expect(s.progressPct).toBe(30); // round(3/10*100)
  });
  it('newRemainingToday never goes below zero once the dose is exceeded', () => {
    const s = computePlan90Summary(cards10, base(), { ...stats0, newStudiedToday: 5 }, cfg({ paceTargetMs: 0 }), NOW);
    // quota = ceil((6+5)/30) = 1 ; 1-5 = -4 -> 0
    expect(s.dailyNewTarget).toBe(1);
    expect(s.newRemainingToday).toBe(0);
  });
  it('is in consolidation inside the reserve window (60d: reserve 6, 5 days left)', () => {
    const s = computePlan90Summary(cards10, base(), stats0, cfg({ paceHorizonDays: 60, maxIntervalDays: 15, adaptivePace: true, paceTargetMs: NOW + 5 * DAY_MS }), NOW);
    expect(s.reserveDays).toBe(6);
    expect(s.daysRemaining).toBe(5);
    expect(s.isConsolidationPhase).toBe(true);
    // start = target-60d = NOW-55d -> elapsed 55 -> day 56
    expect(s.currentDay).toBe(56);
    const out = computePlan90Summary(cards10, base(), stats0, cfg({ paceHorizonDays: 60, adaptivePace: true, paceTargetMs: NOW + 7 * DAY_MS }), NOW);
    expect(out.daysRemaining).toBe(7);
    expect(out.isConsolidationPhase).toBe(false); // 7 > 6
  });
  it('is in consolidation when no new cards remain; empty deck reports 100% and 0 remaining', () => {
    const allDone: Record<string, AnkiCardState> = {};
    for (const c of cards10) allDone[c.id] = st(c.id, { phase: 'review', dueAt: NOW + 3 * DAY_MS });
    const s = computePlan90Summary(cards10, allDone, stats0, cfg(), NOW);
    expect(s.remainingNewCards).toBe(0);
    expect(s.isConsolidationPhase).toBe(true);
    expect(s.progressPct).toBe(100);
    expect(s.dailyNewTarget).toBe(0);
    expect(s.newRemainingToday).toBe(0);
    const empty = computePlan90Summary([], {}, stats0, cfg(), NOW);
    expect(empty.totalCards).toBe(0);
    expect(empty.progressPct).toBe(100);
    expect(empty.isConsolidationPhase).toBe(true);
  });
  it('clamps currentDay to totalDays, daysRemaining to 0 and elapsed to 0 on out-of-range clocks', () => {
    const late = computePlan90Summary(cards10, base(), stats0, cfg({ adaptivePace: true, paceTargetMs: NOW - 3 * DAY_MS }), NOW);
    expect(late.currentDay).toBe(30); // elapsed 33 -> min(30, 34)
    expect(late.daysRemaining).toBe(0);
    const early = computePlan90Summary(cards10, base(), stats0, cfg({ adaptivePace: true, paceTargetMs: NOW + 40 * DAY_MS }), NOW);
    expect(early.currentDay).toBe(1); // start in the future -> elapsed 0
    expect(early.daysRemaining).toBe(40);
  });
  it('default nowMs uses the real clock and computePacePlanSummary is the same function', () => {
    expect(computePacePlanSummary).toBe(computePlan90Summary);
    const s = computePlan90Summary(cards10, {}, stats0, cfg());
    expect(s.currentDay).toBe(1);
    expect(s.remainingNewCards).toBe(10);
  });
});

describe('interleaveByChapter', () => {
  it('round-robins chapters in ascending order preserving within-chapter order', () => {
    const items = [
      { chapter: 2, id: 'a' },
      { chapter: 1, id: 'b' },
      { chapter: 2, id: 'c' },
      { chapter: 1, id: 'd' },
      { chapter: 3, id: 'e' },
    ];
    // buckets: 1:[b,d] 2:[a,c] 3:[e] -> b a e | d c
    expect(interleaveByChapter(items).map((x) => x.id)).toEqual(['b', 'a', 'e', 'd', 'c']);
    expect(interleaveByChapter([])).toEqual([]);
    expect(interleaveByChapter([{ chapter: 5, id: 'x' }]).map((x) => x.id)).toEqual(['x']);
  });
});

describe('buildProgressiveCloze', () => {
  it('empty / whitespace-only text -> empty string for every stage', () => {
    for (const stage of [1, 2, 3] as const) {
      expect(buildProgressiveCloze('', stage)).toBe('');
      expect(buildProgressiveCloze('   \n ', stage)).toBe('');
    }
  });
  it('stage 3 shows the first one/two words, trailing punctuation stripped, and the word count', () => {
    expect(buildProgressiveCloze('Namo tassa bhagavato arahato sammāsambuddhassa', 3)).toBe('Namo tassa … [5]');
    expect(buildProgressiveCloze('Namo', 3)).toBe('Namo … [1]');
    expect(buildProgressiveCloze('ca, ti', 3)).toBe('ca … [2]'); // cueLen = min(2, max(1, 2-1)) = 1, "ca," -> "ca"
    expect(buildProgressiveCloze('a / b c', 3)).toBe('a b … [3]'); // slash excluded from the count
    expect(buildProgressiveCloze('Ab, cd; ef', 3)).toBe('Ab, cd … [3]'); // only the TRAILING punctuation is stripped
  });
  it('stage 2 keeps only the first letter of each multi-letter word, preserving punctuation, "/" and short tokens', () => {
    expect(buildProgressiveCloze('Namo tassa', 2)).toBe('N… t…');
    expect(buildProgressiveCloze('a / ...', 2)).toBe('a / ...');
    expect(buildProgressiveCloze('"Tassa, ca-ti. 123', 2)).toBe('"T…, c…. 123');
    expect(buildProgressiveCloze('ṅāṇa Sāmi', 2)).toBe('ṅ… S…');
  });
  it('stage 1 masks every odd-position content word of >=5 letters (never the first word or "/")', () => {
    // idx: 0 Namo(keep) 1 tassa(5, odd -> mask) 2 bhagavato(even keep) 3 arahato(7, odd -> mask) 4 keep
    expect(buildProgressiveCloze('Namo tassa bhagavato arahato sammāsambuddhassa', 1)).toBe('Namo _____ bhagavato _____ sammāsambuddhassa');
    // trailing punctuation is retained after the mask; short odd word (ca=2 letters) is kept
    expect(buildProgressiveCloze('Namo tassa, ca va', 1)).toBe('Namo _____, ca va');
    // idx 2 ("tassa") is even -> not masked by the rule; the "at least one blank" fallback blanks the LAST token
    expect(buildProgressiveCloze('a / tassa', 1)).toBe('a / _____');
  });
  it('stage 1 guarantees at least one blank in short phrases, keeping trailing punctuation of the last token', () => {
    expect(buildProgressiveCloze('ca ti.', 1)).toBe('ca _____.');
    expect(buildProgressiveCloze('ca ti', 1)).toBe('ca _____');
    expect(buildProgressiveCloze('ca', 1)).toBe('ca'); // single token: nothing to blank
  });
});

describe('defaultClozeStage', () => {
  it('maps reps to stage: <=0 -> 1, 1 -> 2, >=2 -> 3; undefined -> 1', () => {
    expect(defaultClozeStage(undefined)).toBe(1);
    expect(defaultClozeStage(st('a', { reps: 0 }))).toBe(1);
    expect(defaultClozeStage(st('a', { reps: -2 }))).toBe(1);
    expect(defaultClozeStage(st('a', { reps: 1 }))).toBe(2);
    expect(defaultClozeStage(st('a', { reps: 2 }))).toBe(3);
    expect(defaultClozeStage(st('a', { reps: 40 }))).toBe(3);
  });
});

describe('scheduleAnkiCard — new / learning', () => {
  const min = (m: number) => NOW + m * MINUTE_MS;
  it('Again -> learning step 0, due in first step (1 min), no interval', () => {
    const r = scheduleAnkiCard(st('a'), 1, NOW);
    expect(r).toMatchObject({ phase: 'learning', step: 0, intervalDays: 0, dueAt: min(1), lastReviewAt: NOW, reps: 0 });
  });
  it('Hard on step 0 with >=2 steps -> average of first two steps: round((1+10)/2)=6 min', () => {
    const r = scheduleAnkiCard(st('a'), 2, NOW);
    expect(r).toMatchObject({ phase: 'learning', step: 0, dueAt: min(6) });
  });
  it('Hard keeps the current step delay when on step>0 (10 min) or with a single step', () => {
    expect(scheduleAnkiCard(st('a', { phase: 'learning', step: 1 }), 2, NOW)).toMatchObject({ phase: 'learning', step: 1, dueAt: min(10) });
    expect(scheduleAnkiCard(st('a'), 2, NOW, cfg({ learningStepsMin: [5] }))).toMatchObject({ step: 0, dueAt: min(5) });
  });
  it('Hard average has a floor of 1 minute: steps [1,1] -> round(1)=1', () => {
    expect(scheduleAnkiCard(st('a'), 2, NOW, cfg({ learningStepsMin: [1, 1] })).dueAt).toBe(min(1));
  });
  it('Good on a NEW card moves to step 1 (10 min); on learning step 1 it graduates to 1 day', () => {
    const s1 = scheduleAnkiCard(st('a'), 3, NOW);
    expect(s1).toMatchObject({ phase: 'learning', step: 1, intervalDays: 0, dueAt: min(10), reps: 0 });
    const grad = scheduleAnkiCard(s1, 3, NOW);
    expect(grad).toMatchObject({ phase: 'review', step: 0, intervalDays: 1, reps: 1, dueAt: NOW + DAY_MS, lastReviewAt: NOW });
  });
  it('Good on learning step 0 (not new) advances to step 1', () => {
    expect(scheduleAnkiCard(st('a', { phase: 'learning', step: 0 }), 3, NOW)).toMatchObject({ phase: 'learning', step: 1, dueAt: min(10) });
  });
  it('Good with a single learning step graduates immediately; graduating interval is capped by maxIntervalDays', () => {
    expect(scheduleAnkiCard(st('a'), 3, NOW, cfg({ learningStepsMin: [5] }))).toMatchObject({ phase: 'review', intervalDays: 1, dueAt: NOW + DAY_MS });
    // graduatingIntervalDays 20, cap 10 -> 10
    expect(scheduleAnkiCard(st('a'), 3, NOW, cfg({ learningStepsMin: [5], graduatingIntervalDays: 20 }))).toMatchObject({ intervalDays: 10, dueAt: NOW + 10 * DAY_MS });
    // graduating interval 0 -> floor of 1 day
    expect(scheduleAnkiCard(st('a'), 3, NOW, cfg({ learningStepsMin: [5], graduatingIntervalDays: 0 })).intervalDays).toBe(1);
  });
  it('Easy graduates immediately with the easy interval (4 d), capped by the horizon cap', () => {
    expect(scheduleAnkiCard(st('a'), 4, NOW)).toMatchObject({ phase: 'review', step: 0, intervalDays: 4, reps: 1, dueAt: NOW + 4 * DAY_MS });
    expect(scheduleAnkiCard(st('a'), 4, NOW, cfg({ easyIntervalDays: 30 }))).toMatchObject({ intervalDays: 10, dueAt: NOW + 10 * DAY_MS });
    expect(scheduleAnkiCard(st('a'), 4, NOW, cfg90({ easyIntervalDays: 30 }))).toMatchObject({ intervalDays: 21 });
  });
  it('empty step lists fall back to [1,10] learning steps', () => {
    const c = cfg({ learningStepsMin: [] });
    expect(scheduleAnkiCard(st('a'), 1, NOW, c).dueAt).toBe(min(1));
    expect(scheduleAnkiCard(st('a'), 3, NOW, c)).toMatchObject({ phase: 'learning', step: 1, dueAt: min(10) });
  });
  it('out-of-range step is clamped into the step list (7 -> last step, -3 -> first step)', () => {
    // step 7 clamps to 1: Hard keeps 10 min and step 1
    expect(scheduleAnkiCard(st('a', { phase: 'learning', step: 7 }), 2, NOW)).toMatchObject({ step: 1, dueAt: min(10) });
    // step -3 clamps to 0: Hard = 6 min
    expect(scheduleAnkiCard(st('a', { phase: 'learning', step: -3 }), 2, NOW)).toMatchObject({ step: 0, dueAt: min(6) });
  });
  it('null entries inside persisted step lists fall back to defaults (corrupted-config resilience)', () => {
    const nulls = cfg({ learningStepsMin: [null as unknown as number] });
    expect(scheduleAnkiCard(st('a'), 1, NOW, nulls).dueAt).toBe(min(1)); // step0Min null -> 1
    expect(scheduleAnkiCard(st('a'), 2, NOW, nulls).dueAt).toBe(min(1)); // single step, stepCurrMin null -> step0Min 1
    const second = cfg({ learningStepsMin: [5, null as unknown as number] });
    expect(scheduleAnkiCard(st('a'), 2, NOW, second).dueAt).toBe(min(8)); // round((5+10)/2)=round(7.5)=8
    expect(scheduleAnkiCard(st('a'), 3, NOW, second)).toMatchObject({ step: 1, dueAt: min(10) }); // nextMin null -> 10
  });
});

describe('scheduleAnkiCard — review', () => {
  const rev = (over: Partial<AnkiCardState> = {}) =>
    st('r', { phase: 'review', intervalDays: 5, easeFactor: 2.5, reps: 3, lapses: 0, dueAt: NOW - 1000, lastReviewAt: NOW - 5 * DAY_MS, ...over });

  it('Again lapses: ease -0.20, lapses+1, lapsed interval = round(5*0.5)=3, relearning due in 10 min', () => {
    const r = scheduleAnkiCard(rev(), 1, NOW);
    expect(r).toMatchObject({ phase: 'relearning', step: 0, intervalDays: 0, lapsedIntervalDays: 3, easeFactor: 2.3, lapses: 1, reps: 3, dueAt: NOW + 10 * MINUTE_MS, lastReviewAt: NOW });
  });
  it('Again floors ease at minEase 1.3 and floors the lapsed interval at 1 day', () => {
    expect(scheduleAnkiCard(rev({ easeFactor: 1.4 }), 1, NOW).easeFactor).toBe(1.3); // 1.2 -> 1.3
    expect(scheduleAnkiCard(rev({ easeFactor: 2.5 }), 1, NOW, cfg({ minEase: 2.4 })).easeFactor).toBe(2.4);
    // interval 0 -> base 1 -> round(0.5)=1
    expect(scheduleAnkiCard(rev({ intervalDays: 0 }), 1, NOW).lapsedIntervalDays).toBe(1);
  });
  it('Again lapsed interval is capped by the horizon cap (30*... -> 10)', () => {
    // interval 10, multiplier 3 -> 30 -> cap 10
    expect(scheduleAnkiCard(rev({ intervalDays: 10 }), 1, NOW, cfg({ lapseIntervalMultiplier: 3 })).lapsedIntervalDays).toBe(10);
    expect(scheduleAnkiCard(rev({ intervalDays: 10 }), 1, NOW, cfg90({ lapseIntervalMultiplier: 3 })).lapsedIntervalDays).toBe(21);
  });
  it('relearning step list empty -> fallback 10 min, null entry -> 10 min', () => {
    expect(scheduleAnkiCard(rev(), 1, NOW, cfg({ relearningStepsMin: [] })).dueAt).toBe(NOW + 10 * MINUTE_MS);
    expect(scheduleAnkiCard(rev(), 1, NOW, cfg({ relearningStepsMin: [null as unknown as number] })).dueAt).toBe(NOW + 10 * MINUTE_MS);
    expect(scheduleAnkiCard(rev(), 1, NOW, cfg({ relearningStepsMin: [3] })).dueAt).toBe(NOW + 3 * MINUTE_MS);
  });

  it('Hard: ease -0.15, interval = max(base+1, round(base*1.2)); 5 -> max(6,6)=6', () => {
    const r = scheduleAnkiCard(rev(), 2, NOW);
    expect(r).toMatchObject({ phase: 'review', step: 0, intervalDays: 6, easeFactor: 2.35, reps: 4, dueAt: NOW + 6 * DAY_MS, lastReviewAt: NOW });
  });
  it('Hard guarantees +1 day on short intervals (1 -> max(2, round(1.2)=1) = 2), caps at 10 and floors ease', () => {
    expect(scheduleAnkiCard(rev({ intervalDays: 1 }), 2, NOW).intervalDays).toBe(2);
    expect(scheduleAnkiCard(rev({ intervalDays: 9 }), 2, NOW).intervalDays).toBe(10); // max(10, round(10.8)=11) -> cap 10
    expect(scheduleAnkiCard(rev({ easeFactor: 1.35 }), 2, NOW).easeFactor).toBe(1.3); // 1.2 -> floor 1.3
  });
  it('Good: interval = max(base+1, round(base*ease)), ease unchanged; capped by horizon (10 vs 21)', () => {
    // 5*2.5 = 12.5 -> round 13
    const capped = scheduleAnkiCard(rev(), 3, NOW);
    expect(capped).toMatchObject({ phase: 'review', intervalDays: 10, easeFactor: 2.5, reps: 4, dueAt: NOW + 10 * DAY_MS });
    const wide = scheduleAnkiCard(rev(), 3, NOW, cfg90());
    expect(wide).toMatchObject({ intervalDays: 13, easeFactor: 2.5, dueAt: NOW + 13 * DAY_MS });
    // ease 1.3 on interval 1 -> max(2, round(1.3)=1) = 2
    expect(scheduleAnkiCard(rev({ intervalDays: 1, easeFactor: 1.3 }), 3, NOW).intervalDays).toBe(2);
  });
  it('Easy: interval uses OLD ease * 1.3 (5*2.5*1.3 = 16.25 -> 16), ease +0.15 after; capped', () => {
    const wide = scheduleAnkiCard(rev(), 4, NOW, cfg90());
    expect(wide).toMatchObject({ intervalDays: 16, easeFactor: 2.65, reps: 4, dueAt: NOW + 16 * DAY_MS });
    expect(scheduleAnkiCard(rev(), 4, NOW).intervalDays).toBe(10); // cap
    // minimum +2 days: interval 1, ease 1.3 -> max(3, round(1.69)=2) = 3
    expect(scheduleAnkiCard(rev({ intervalDays: 1, easeFactor: 1.3 }), 4, NOW).intervalDays).toBe(3);
  });
  it('a review due later the SAME local day is not "early" and uses the normal interval', () => {
    // dueAt 15:00 today, lastReviewAt 5 days ago -> normal Good path: 13 (cap 21)
    const r = scheduleAnkiCard(rev({ dueAt: NOW + 3 * 3600_000 }), 3, NOW, cfg90());
    expect(r.intervalDays).toBe(13);
    expect(r.dueAt).toBe(NOW + 13 * DAY_MS);
  });
  it('a future-day review with lastReviewAt=0 or dueAt<=lastReviewAt is not "early"', () => {
    const noLast = scheduleAnkiCard(rev({ dueAt: NOW + 5 * DAY_MS, lastReviewAt: 0 }), 3, NOW, cfg90());
    expect(noLast.intervalDays).toBe(13);
    const inverted = scheduleAnkiCard(rev({ dueAt: NOW + 5 * DAY_MS, lastReviewAt: NOW + 6 * DAY_MS }), 3, NOW, cfg90());
    expect(inverted.intervalDays).toBe(13);
  });

  describe('early review (due on a future day): proportional reinforcement', () => {
    // interval 10, ease 2.5, last review 4d ago, due in 6d -> span 10d, elapsedRatio = 4/10 = 0.4
    const early = (over: Partial<AnkiCardState> = {}) =>
      rev({ intervalDays: 10, dueAt: NOW + 6 * DAY_MS, lastReviewAt: NOW - 4 * DAY_MS, ...over });

    it('Again still lapses', () => {
      expect(scheduleAnkiCard(early(), 1, NOW, cfg90())).toMatchObject({ phase: 'relearning', lapses: 1, lapsedIntervalDays: 5 });
    });
    it('Hard: ease -0.05 only, interval unchanged, due pushed to at least now+base', () => {
      const r = scheduleAnkiCard(early(), 2, NOW, cfg90());
      // dueAt = max(NOW+6d, NOW+10d) = NOW+10d ; interval stays 10
      expect(r).toMatchObject({ phase: 'review', intervalDays: 10, easeFactor: 2.45, reps: 4, dueAt: NOW + 10 * DAY_MS, lastReviewAt: NOW });
      // never shortens an existing later due date
      const later = scheduleAnkiCard(early({ dueAt: NOW + 30 * DAY_MS, lastReviewAt: NOW - 5 * DAY_MS }), 2, NOW, cfg90());
      expect(later.dueAt).toBe(NOW + 30 * DAY_MS);
      // ease floor
      expect(scheduleAnkiCard(early({ easeFactor: 1.32 }), 2, NOW, cfg90()).easeFactor).toBe(1.3);
    });
    it('Good: interval grows by the elapsed fraction of the full step, ease unchanged', () => {
      // fullNext = cap21(max(11, round(25)=25)) = 21 ; next = cap(max(10, round(10 + 11*0.4 = 14.4) = 14)) = 14
      const r = scheduleAnkiCard(early(), 3, NOW, cfg90());
      expect(r).toMatchObject({ phase: 'review', intervalDays: 14, easeFactor: 2.5, reps: 4, dueAt: NOW + 14 * DAY_MS });
    });
    it('Easy: same proportional growth with a +0.05*ratio ease bump (2.5 + 0.02 = 2.52)', () => {
      // fullNext = cap21(max(12, round(10*2.65*1.3 = 34.45) = 34)) = 21 ; next = 14
      const r = scheduleAnkiCard(early(), 4, NOW, cfg90());
      expect(r).toMatchObject({ intervalDays: 14, easeFactor: 2.52, reps: 4, dueAt: NOW + 14 * DAY_MS });
    });
    it('never shortens: when the old due date is later than now+next, it is kept', () => {
      const r = scheduleAnkiCard(early({ dueAt: NOW + 40 * DAY_MS, lastReviewAt: NOW - 4 * DAY_MS }), 3, NOW, cfg90());
      // ratio = 4/44 -> next = cap21(max(10, round(10 + 11*4/44 = 11) = 11)) = 11 ; dueAt = max(NOW+40d, NOW+11d) keeps the old date
      expect(r.dueAt).toBe(NOW + 40 * DAY_MS);
      expect(r.intervalDays).toBe(11);
    });
    it('a lastReviewAt in the future yields ratio 0: interval unchanged at the base', () => {
      const r = scheduleAnkiCard(early({ lastReviewAt: NOW + DAY_MS }), 3, NOW, cfg90());
      expect(r.intervalDays).toBe(10);
    });
  });
});

describe('scheduleAnkiCard — relearning', () => {
  const rl = (over: Partial<AnkiCardState> = {}) => st('l', { phase: 'relearning', step: 0, lapsedIntervalDays: 3, reps: 5, lapses: 1, easeFactor: 2.3, ...over });
  const min = (m: number) => NOW + m * MINUTE_MS;

  it('Again stays in relearning at step 0 with the first relearning step (10 min)', () => {
    expect(scheduleAnkiCard(rl({ step: 0 }), 1, NOW)).toMatchObject({ phase: 'relearning', step: 0, intervalDays: 0, dueAt: min(10), lapses: 1 });
    expect(scheduleAnkiCard(rl(), 1, NOW, cfg({ relearningStepsMin: [] })).dueAt).toBe(min(10));
    expect(scheduleAnkiCard(rl(), 1, NOW, cfg({ relearningStepsMin: [null as unknown as number] })).dueAt).toBe(min(10));
  });
  it('Hard delays by max(step+1, round(step*1.5)): 10 -> 15, 1 -> 2, 20 -> 30', () => {
    expect(scheduleAnkiCard(rl(), 2, NOW)).toMatchObject({ phase: 'relearning', step: 0, dueAt: min(15) });
    expect(scheduleAnkiCard(rl(), 2, NOW, cfg({ relearningStepsMin: [1] })).dueAt).toBe(min(2));
    expect(scheduleAnkiCard(rl(), 2, NOW, cfg({ relearningStepsMin: [20] })).dueAt).toBe(min(30));
    expect(scheduleAnkiCard(rl(), 2, NOW, cfg({ relearningStepsMin: [null as unknown as number] })).dueAt).toBe(min(15)); // null -> 10 -> 15
  });
  it('Good on the last relearning step graduates to review with the lapsed interval (3 d)', () => {
    expect(scheduleAnkiCard(rl(), 3, NOW)).toMatchObject({ phase: 'review', step: 0, intervalDays: 3, reps: 6, dueAt: NOW + 3 * DAY_MS });
    // lapsed 30 is capped to 10 / 21
    expect(scheduleAnkiCard(rl({ lapsedIntervalDays: 30 }), 3, NOW).intervalDays).toBe(10);
    expect(scheduleAnkiCard(rl({ lapsedIntervalDays: 30 }), 3, NOW, cfg90()).intervalDays).toBe(21);
  });
  it('multi-step relearning advances step by step: [10,30] -> 30 min, then graduates', () => {
    const c = cfg({ relearningStepsMin: [10, 30] });
    const s1 = scheduleAnkiCard(rl(), 3, NOW, c);
    expect(s1).toMatchObject({ phase: 'relearning', step: 1, intervalDays: 0, dueAt: min(30) });
    expect(scheduleAnkiCard(s1, 3, NOW, c)).toMatchObject({ phase: 'review', intervalDays: 3 });
    // null next step falls back to 10 min
    expect(scheduleAnkiCard(rl(), 3, NOW, cfg({ relearningStepsMin: [10, null as unknown as number] }))).toMatchObject({ step: 1, dueAt: min(10) });
  });
  it('step is clamped into the list (5 -> last step)', () => {
    // list [10]: currentStep 0 -> Good graduates
    expect(scheduleAnkiCard(rl({ step: 5 }), 3, NOW).phase).toBe('review');
    expect(scheduleAnkiCard(rl({ step: -2 }), 2, NOW).step).toBe(0);
  });
  it('Easy returns to review with max(4, lapsed+1) days (3->4, 7->8, 1->4) capped by horizon', () => {
    expect(scheduleAnkiCard(rl({ lapsedIntervalDays: 3 }), 4, NOW)).toMatchObject({ phase: 'review', intervalDays: 4, reps: 6, dueAt: NOW + 4 * DAY_MS });
    expect(scheduleAnkiCard(rl({ lapsedIntervalDays: 7 }), 4, NOW).intervalDays).toBe(8);
    expect(scheduleAnkiCard(rl({ lapsedIntervalDays: 1 }), 4, NOW).intervalDays).toBe(4);
    expect(scheduleAnkiCard(rl({ lapsedIntervalDays: 20 }), 4, NOW).intervalDays).toBe(10);
  });
  it('default nowMs / config arguments are used when omitted', () => {
    const before = Date.now();
    const r = scheduleAnkiCard(st('a'), 1);
    expect(r.lastReviewAt).toBeGreaterThanOrEqual(before);
    expect(r.dueAt - r.lastReviewAt).toBe(MINUTE_MS);
  });
});

describe('formatIntervalDuration / previewAnkiIntervals', () => {
  it('formats minutes, hours, days with rounding boundaries (language independent)', () => {
    expect(formatIntervalDuration(0, 'en')).toBe('1 min'); // floor of 1 minute
    expect(formatIntervalDuration(-5000, 'en')).toBe('1 min');
    expect(formatIntervalDuration(30 * MINUTE_MS, 'pt')).toBe('30 min');
    expect(formatIntervalDuration(59.6 * MINUTE_MS, 'en')).toBe('1 h'); // mins round to 60 -> hours = round(0.99)=1
    expect(formatIntervalDuration(90 * MINUTE_MS, 'en')).toBe('2 h'); // round(1.5)=2
    expect(formatIntervalDuration(5 * 3600_000, 'es')).toBe('5 h');
    expect(formatIntervalDuration(23.6 * 3600_000, 'en')).toBe('1 d'); // hours round to 24 -> days round(0.98)=1
    expect(formatIntervalDuration(29 * DAY_MS, 'en')).toBe('29 d');
  });
  it('formats months per language: pt "m", en "mo", es "mes" (exactly 1) / "meses"', () => {
    expect(formatIntervalDuration(29.6 * DAY_MS, 'pt')).toBe('1 m'); // days=30 -> months=1
    expect(formatIntervalDuration(29.6 * DAY_MS, 'en')).toBe('1 mo');
    expect(formatIntervalDuration(29.6 * DAY_MS, 'es')).toBe('1 mes');
    // 45 d -> 1.5 months
    expect(formatIntervalDuration(45 * DAY_MS, 'pt')).toBe('1.5 m');
    expect(formatIntervalDuration(45 * DAY_MS, 'en')).toBe('1.5 mo');
    expect(formatIntervalDuration(45 * DAY_MS, 'es')).toBe('1.5 meses');
    // 364 d -> round(364/30*10)/10 = round(121.33)/10 = 12.1 (still < 365 d)
    expect(formatIntervalDuration(364 * DAY_MS, 'en')).toBe('12.1 mo');
  });
  it('formats years per language: pt/es "a", en "y"', () => {
    expect(formatIntervalDuration(365 * DAY_MS, 'en')).toBe('1 y');
    expect(formatIntervalDuration(365 * DAY_MS, 'pt')).toBe('1 a');
    expect(formatIntervalDuration(400 * DAY_MS, 'es')).toBe('1.1 a'); // round(400/365*10)=round(10.96)=11 -> 1.1
    expect(formatIntervalDuration(730 * DAY_MS, 'en')).toBe('2 y');
  });
  it('previewAnkiIntervals shows exactly the due delta of each rating', () => {
    expect(previewAnkiIntervals(st('a'), 'en', NOW, DEFAULT_ANKI_CONFIG)).toEqual({ 1: '1 min', 2: '6 min', 3: '10 min', 4: '4 d' });
    const review = st('r', { phase: 'review', intervalDays: 5, easeFactor: 2.5, reps: 3, dueAt: NOW - 1000, lastReviewAt: NOW - 5 * DAY_MS });
    expect(previewAnkiIntervals(review, 'pt', NOW, DEFAULT_ANKI_CONFIG)).toEqual({ 1: '10 min', 2: '6 d', 3: '10 d', 4: '10 d' });
    expect(previewAnkiIntervals(review, 'en', NOW, cfg90())).toEqual({ 1: '10 min', 2: '6 d', 3: '13 d', 4: '16 d' });
    expect(previewAnkiIntervals(st('a'), 'en')[1]).toBe('1 min'); // defaults for now/config
  });
});

describe('computeAllChapterProgress & isCardUnlocked', () => {
  const chapters = [mkChapter(2, 50, 80), mkChapter(1, 0, 50)]; // intentionally unsorted
  const cards: AbhidhammaCard[] = [
    mkCard('a1', 1), mkCard('a2', 1), mkCard('a3', 1), mkCard('a4', 1),
    mkCard('s1', 1, 'structure'),
    mkCard('h1', 1, 'house'),
    mkCard('r1', 1, 'atom', { axis: 'recitation' }),
    mkCard('b1', 2), mkCard('b2', 2, 'house'),
    mkCard('x1', 3), // chapter without meta
  ];
  const states = (): Record<string, AnkiCardState> => ({
    a1: st('a1', { phase: 'review', dueAt: NOW + 3 * DAY_MS }),
    a2: st('a2', { phase: 'review', dueAt: NOW - 1, lapses: 4 }), // memorized, due, leech
    a3: st('a3', { phase: 'learning', dueAt: NOW - 1 }),
    s1: st('s1', { phase: 'relearning', dueAt: NOW - 1 }),
    h1: st('h1', { phase: 'review', dueAt: NOW + 3 * DAY_MS }),
    r1: st('r1', { phase: 'review', dueAt: NOW - 1 }),
  });

  it('counts tiers, recitation, leeches, mastery and due/new counters per chapter (hand-computed)', () => {
    const m = computeAllChapterProgress(chapters, cards, states(), NOW);
    expect([...m.keys()]).toEqual([1, 2]); // chapter 3 has no meta -> not reported; sorted ascending
    const c1 = m.get(1)!;
    // atoms: a1,a2 memorized of 4 ; structure 0/1 ; house 1/1 ; recitation 1/1 ; 7 cards ; memorized 2+0+1+1 = 4
    expect(c1).toMatchObject({
      unlocked: true, totalCards: 7, atomTotal: 4, atomMemorized: 2, atomMasteryPct: 50,
      structureTotal: 1, structureMemorized: 0, houseTotal: 1, houseMemorized: 1, recitationTotal: 1, recitationMemorized: 1,
      leechCount: 1, totalMemorized: 4, totalMasteryPct: 57, lockedRemainingPrevAtoms: 0,
    });
    expect(c1.houseUnlocked).toBe(true); // 50% >= 50%
    expect(c1.newAvailableCount).toBe(1); // a4 (atom)
    expect(c1.learningDueCount).toBe(2); // a3 learning + s1 relearning
    expect(c1.reviewDueCount).toBe(2); // a2 + r1 (a1/h1 not due)
  });
  it('unlocks the next chapter when ceil(prevAtoms*pct/100) atoms are memorized; reports new cards honouring tier gates', () => {
    const m = computeAllChapterProgress(chapters, cards, states(), NOW);
    const c2 = m.get(2)!;
    // required = ceil(4*50/100) = 2 ; memorized 2 -> unlocked, remaining 0
    expect(c2.unlocked).toBe(true);
    expect(c2.lockedRemainingPrevAtoms).toBe(0);
    expect(c2).toMatchObject({ atomTotal: 1, atomMemorized: 0, atomMasteryPct: 0, houseTotal: 1, totalMasteryPct: 0, houseUnlocked: false });
    expect(c2.newAvailableCount).toBe(1); // b1 atom yes ; b2 house needs 80% -> no
  });
  it('keeps the next chapter locked and reports how many previous atoms are missing', () => {
    const s = states();
    delete s.a2; // only a1 memorized -> 1 < 2
    const m = computeAllChapterProgress(chapters, cards, s, NOW);
    const c2 = m.get(2)!;
    expect(c2.unlocked).toBe(false);
    expect(c2.lockedRemainingPrevAtoms).toBe(1);
    expect(c2.newAvailableCount).toBe(0);
    expect(c2.learningDueCount).toBe(0);
    expect(c2.houseUnlocked).toBe(false);
  });
  it('a locked chapter keeps later chapters locked even if their own threshold is 0', () => {
    const chs = [mkChapter(1, 0, 50), mkChapter(2, 100, 80), mkChapter(3, 0, 80)];
    const cs = [mkCard('a', 1), mkCard('b', 2), mkCard('c', 3)];
    const m = computeAllChapterProgress(chs, cs, {}, NOW);
    expect(m.get(1)!.unlocked).toBe(true);
    expect(m.get(2)!.unlocked).toBe(false); // needs 100% of 1 atom
    expect(m.get(3)!.unlocked).toBe(false); // required 0 but prev locked
  });
  it('chapter without cards reports 100% mastery and unlocks successors with 0 required atoms', () => {
    const chs = [mkChapter(1, 0, 50), mkChapter(2, 50, 50)];
    const m = computeAllChapterProgress(chs, [mkCard('b', 2)], {}, NOW);
    expect(m.get(1)).toMatchObject({ totalCards: 0, atomMasteryPct: 100, totalMasteryPct: 100, houseUnlocked: true });
    expect(m.get(2)!.unlocked).toBe(true); // ceil(0*50/100) = 0
  });
  it('cards in unknown phases are not counted as due or memorized; leech inside an unknown phase still counts as leech', () => {
    const chs = [mkChapter(1, 0, 50)];
    const cs = [mkCard('a', 1), mkCard('b', 1)];
    const bogus = { ...st('a'), phase: 'suspended' as never, lapses: 5, dueAt: NOW - 1 };
    const m = computeAllChapterProgress(chs, cs, { a: bogus }, NOW).get(1)!;
    expect(m).toMatchObject({ atomMemorized: 0, learningDueCount: 0, reviewDueCount: 0, newAvailableCount: 1, leechCount: 1 });
  });
  it('default nowMs is the real clock', () => {
    const m = computeAllChapterProgress([mkChapter(1, 0, 50)], [mkCard('a', 1)], { a: st('a', { phase: 'learning', dueAt: Date.now() - 5000 }) });
    expect(m.get(1)!.learningDueCount).toBe(1);
  });

  describe('isCardUnlocked', () => {
    const chapterCards = [mkCard('a1', 1), mkCard('a2', 1), mkCard('a3', 1), mkCard('a4', 1), mkCard('s', 1, 'structure'), mkCard('h', 1, 'house')];
    const meta = mkChapter(1, 0, 75);
    const mem = (ids: string[]) => Object.fromEntries(ids.map((i) => [i, st(i, { phase: 'review' })]));
    it('returns false for a locked chapter regardless of the card', () => {
      expect(isCardUnlocked(chapterCards[0]!, chapterCards, meta, {}, false)).toBe(false);
    });
    it('requires every explicit prerequisite to be memorized', () => {
      const withReq = mkCard('q', 1, 'atom', { requires: ['a1', 'a2'] });
      expect(isCardUnlocked(withReq, chapterCards, meta, mem(['a1']), true)).toBe(false);
      expect(isCardUnlocked(withReq, chapterCards, meta, mem(['a1', 'a2']), true)).toBe(true);
    });
    it('atoms and recitation cards need no atom ratio', () => {
      expect(isCardUnlocked(chapterCards[0]!, chapterCards, meta, {}, true)).toBe(true);
      expect(isCardUnlocked(mkCard('rr', 1, 'house', { axis: 'recitation' }), chapterCards, meta, {}, true)).toBe(true);
    });
    it('structure cards need >=25% of the chapter atoms; house cards need the chapter houseUnlockAtomPct', () => {
      const struct = chapterCards[4]!;
      const house = chapterCards[5]!;
      expect(isCardUnlocked(struct, chapterCards, meta, {}, true)).toBe(false); // 0%
      expect(isCardUnlocked(struct, chapterCards, meta, mem(['a1']), true)).toBe(true); // 25%
      expect(isCardUnlocked(house, chapterCards, meta, mem(['a1', 'a2']), true)).toBe(false); // 50% < 75
      expect(isCardUnlocked(house, chapterCards, meta, mem(['a1', 'a2', 'a3']), true)).toBe(true); // 75%
    });
    it('structure/house cards are unlocked when the chapter has no atoms at all (or only recitation atoms)', () => {
      const noAtoms = [mkCard('s', 1, 'structure'), mkCard('h', 1, 'house'), mkCard('rec', 1, 'atom', { axis: 'recitation' })];
      expect(isCardUnlocked(noAtoms[0]!, noAtoms, meta, {}, true)).toBe(true);
      expect(isCardUnlocked(noAtoms[1]!, noAtoms, meta, {}, true)).toBe(true);
    });
  });
});

describe('buildStudyQueue', () => {
  const chapters = [mkChapter(1, 0, 50), mkChapter(2, 50, 80)];
  const unlimited = cfg({ adaptivePace: false, newCardsPerDay: 12 });
  const ids = (xs: readonly AbhidhammaCard[]) => xs.map((c) => c.id);

  it('orders learning by due time, reviews interleaved by chapter, then new cards (chapter, non-recitation first, tier)', () => {
    const cards = [
      mkCard('l1', 1), mkCard('l2', 1), mkCard('r1', 1), mkCard('r2', 1), mkCard('r3', 2),
      mkCard('nh', 1, 'house'), mkCard('ns', 1, 'structure'), mkCard('na', 1), mkCard('nrec', 1, 'atom', { axis: 'recitation' }), mkCard('nb', 2),
    ];
    const states: Record<string, AnkiCardState> = {
      l1: st('l1', { phase: 'learning', dueAt: NOW - 1000 }),
      l2: st('l2', { phase: 'relearning', dueAt: NOW - 5000 }),
      r1: st('r1', { phase: 'review', dueAt: NOW - 3000 }),
      r2: st('r2', { phase: 'review', dueAt: NOW - 2000 }),
      r3: st('r3', { phase: 'review', dueAt: NOW - 4000 }),
    };
    // chapter 2 needs ceil(5 atoms... chapter-1 atoms: l1,l2,r1,r2,na,nrec? (nrec is recitation -> not atom) => atoms l1,l2,r1,r2,na = 5 ; required = ceil(5*50/100) = 3 ; memorized r1,r2 = 2 -> chapter 2 LOCKED
    const q = buildStudyQueue(chapters, cards, states, stats0, unlimited, null, NOW);
    expect(ids(q.dueLearning)).toEqual(['l2', 'l1']); // sorted by dueAt asc
    expect(ids(q.dueReview)).toEqual(['r1', 'r2']); // r3 is in the locked chapter 2
    // house needs 50% atoms (2/5=40% -> no); structure needs 25% (yes)
    // new: chapter 1, non-recitation first: na(atom), ns(structure); recitation 'nrec' last
    expect(ids(q.newUnlocked)).toEqual(['na', 'ns', 'nrec']);
    expect(ids(q.queue)).toEqual(['l2', 'l1', 'r1', 'r2', 'na', 'ns', 'nrec']);
    expect(q.learnAhead).toEqual([]);
  });
  it('interleaves due reviews across unlocked chapters and sorts new cards by chapter then tier', () => {
    const cards = [mkCard('a', 1), mkCard('b', 1), mkCard('c', 2), mkCard('d', 2), mkCard('e', 2, 'structure'), mkCard('f', 2)];
    const states: Record<string, AnkiCardState> = {
      a: st('a', { phase: 'review', dueAt: NOW - 4000 }),
      b: st('b', { phase: 'review', dueAt: NOW - 3000 }),
      c: st('c', { phase: 'review', dueAt: NOW - 2000 }),
      d: st('d', { phase: 'review', dueAt: NOW - 1000 }),
    };
    // chapter1: atoms a,b memorized (2/2) -> ch2 unlocked
    const q = buildStudyQueue(chapters, cards, states, stats0, unlimited, null, NOW);
    expect(ids(q.dueReview)).toEqual(['a', 'c', 'b', 'd']); // ch1[a,b] x ch2[c,d]
    // new in ch2: atom f (e structure needs >=25% of ch2 atoms: c,d memorized of c,d,f = 66% ok) -> f(atom) before e(structure)
    expect(ids(q.newUnlocked)).toEqual(['f', 'e']);
  });
  it('scopeChapter restricts everything to that chapter', () => {
    const cards = [mkCard('a', 1), mkCard('b', 2)];
    const states = { a: st('a', { phase: 'review', dueAt: NOW - 1 }), b: st('b', { phase: 'review', dueAt: NOW - 1 }) };
    expect(ids(buildStudyQueue(chapters, cards, states, stats0, unlimited, 2, NOW).queue)).toEqual(['b']);
    expect(ids(buildStudyQueue(chapters, cards, states, stats0, unlimited, 1, NOW).queue)).toEqual(['a']);
  });
  it('concepts filter drops recitation cards; recitation filter keeps only them', () => {
    const cards = [mkCard('c1', 1), mkCard('rc', 1, 'atom', { axis: 'recitation' })];
    const states = { c1: st('c1', { phase: 'review', dueAt: NOW - 1 }), rc: st('rc', { phase: 'learning', dueAt: NOW - 1 }) };
    const concepts = buildStudyQueue(chapters, cards, states, stats0, unlimited, null, NOW, 'concepts');
    expect(ids(concepts.queue)).toEqual(['c1']);
    const rec = buildStudyQueue(chapters, cards, states, stats0, unlimited, null, NOW, 'recitation');
    expect(ids(rec.queue)).toEqual(['rc']);
    expect(ids(rec.dueLearning)).toEqual(['rc']);
  });
  it('leeches filter: only leech cards, reviewable immediately even if not due, no new/learning split, sorted by dueAt', () => {
    const cards = [mkCard('x', 1), mkCard('y', 1), mkCard('z', 1), mkCard('w', 1)];
    const states: Record<string, AnkiCardState> = {
      x: st('x', { phase: 'review', lapses: 5, dueAt: NOW + 9 * DAY_MS }), // far future, still included
      y: st('y', { phase: 'learning', lapses: 4, dueAt: NOW + 3_600_000 }),
      z: st('z', { phase: 'review', lapses: 1, dueAt: NOW - 1 }), // not a leech
      w: { ...st('w', { phase: 'review', lapses: 7 }), dueAt: undefined as unknown as number }, // corrupt: missing dueAt -> treated as now
    };
    const q = buildStudyQueue(chapters, cards, states, stats0, unlimited, null, NOW, 'leeches');
    // sorted by dueAt asc: w (=NOW), y (NOW+1h), x (NOW+9d)
    expect(ids(q.dueReview)).toEqual(['w', 'y', 'x']);
    expect(q.newUnlocked).toEqual([]);
    expect(q.dueLearning).toEqual([]);
    expect(ids(q.queue)).toEqual(['w', 'y', 'x']);
  });
  it('learn-ahead: learning cards due within 20 min surface only when nothing else is queued', () => {
    const cards = [mkCard('p', 1), mkCard('q', 1), mkCard('far', 1)];
    const states: Record<string, AnkiCardState> = {
      p: st('p', { phase: 'learning', dueAt: NOW + 15 * MINUTE_MS }),
      q: st('q', { phase: 'learning', dueAt: NOW + 5 * MINUTE_MS }),
      far: st('far', { phase: 'learning', dueAt: NOW + 21 * MINUTE_MS }), // beyond the 20-minute window
    };
    const none = cfg({ adaptivePace: false, newCardsPerDay: 0 });
    const q = buildStudyQueue(chapters, cards, states, stats0, none, null, NOW);
    expect(ids(q.learnAhead)).toEqual(['q', 'p']);
    expect(ids(q.queue)).toEqual(['q', 'p']);
    expect(q.dueLearning).toEqual([]);
    // with a new card available the queue is NOT padded with learn-ahead cards
    const q2 = buildStudyQueue(chapters, [...cards, mkCard('n', 1)], states, stats0, unlimited, null, NOW);
    expect(ids(q2.queue)).toEqual(['n']);
    expect(ids(q2.learnAhead)).toEqual(['q', 'p']);
  });
  it('a review card in an unknown phase is ignored entirely', () => {
    const bogus = { ...st('b'), phase: 'frozen' as never };
    const q = buildStudyQueue(chapters, [mkCard('b', 1)], { b: bogus }, stats0, unlimited, null, NOW);
    expect(q.queue).toEqual([]);
  });
  it('caps new cards by the remaining daily quota (quota - newStudiedToday, at most 12)', () => {
    const cards = Array.from({ length: 20 }, (_, i) => mkCard(`n${i}`, 1));
    const c5 = cfg({ adaptivePace: false, newCardsPerDay: 5 });
    expect(buildStudyQueue(chapters, cards, {}, stats0, c5, null, NOW).newUnlocked).toHaveLength(5);
    expect(buildStudyQueue(chapters, cards, {}, { ...stats0, newStudiedToday: 3 }, c5, null, NOW).newUnlocked).toHaveLength(2);
    expect(buildStudyQueue(chapters, cards, {}, { ...stats0, newStudiedToday: 9 }, c5, null, NOW).newUnlocked).toHaveLength(0);
    expect(buildStudyQueue(chapters, cards, {}, stats0, cfg({ adaptivePace: false, newCardsPerDay: 99 }), null, NOW).newUnlocked).toHaveLength(12);
  });
  it('default arguments (config, scope, nowMs, filterMode) behave as manual/all with the real clock', () => {
    const q = buildStudyQueue(chapters, [mkCard('n', 1)], {}, stats0);
    expect(ids(q.queue)).toEqual(['n']);
  });
  it('cards whose chapter has no metadata are skipped', () => {
    const q = buildStudyQueue(chapters, [mkCard('orphan', 9)], {}, stats0, unlimited, null, NOW);
    expect(q.queue).toEqual([]);
  });
});

describe('buildEarlyReviewQueue', () => {
  const chapters = [mkChapter(1, 0, 50), mkChapter(2, 100, 50)];
  it('lists only studied cards of unlocked chapters, most fragile first, interleaved by chapter', () => {
    const cards = [mkCard('new', 1), mkCard('a', 1), mkCard('b', 1), mkCard('c', 1), mkCard('z', 2)];
    const states: Record<string, AnkiCardState> = {
      // score = (phase review ? 10 : 0) + daysUntilDue - ((3-ease)*4 + lapses*2)
      a: st('a', { phase: 'review', easeFactor: 2.5, lapses: 0, dueAt: NOW + 2 * DAY_MS }), // 10+2-(2+0)=10
      b: st('b', { phase: 'review', easeFactor: 2.0, lapses: 2, dueAt: NOW + 2 * DAY_MS }), // 10+2-(4+4)=4
      c: st('c', { phase: 'learning', easeFactor: 2.5, lapses: 0, dueAt: NOW - 5000 }), // 0+0-2=-2
      z: st('z', { phase: 'review', dueAt: NOW + DAY_MS }), // chapter 2 locked (needs 100% of ch1 atoms)
    };
    const q = buildEarlyReviewQueue(chapters, cards, states, null, 10, NOW);
    expect(q.map((x) => x.id)).toEqual(['c', 'b', 'a']);
  });
  it('honours scopeChapter and the limit (at least 1)', () => {
    const cards = [mkCard('a', 1), mkCard('b', 1), mkCard('c', 1)];
    const states: Record<string, AnkiCardState> = {
      a: st('a', { phase: 'review', dueAt: NOW + 5 * DAY_MS }),
      b: st('b', { phase: 'review', dueAt: NOW + 1 * DAY_MS }),
      c: st('c', { phase: 'review', dueAt: NOW + 3 * DAY_MS }),
    };
    // scores: a=10+5-2=13 ; b=10+1-2=9 ; c=10+3-2=11
    expect(buildEarlyReviewQueue(chapters, cards, states, 1, 2, NOW).map((x) => x.id)).toEqual(['b', 'c']);
    expect(buildEarlyReviewQueue(chapters, cards, states, 1, 0, NOW).map((x) => x.id)).toEqual(['b']);
    expect(buildEarlyReviewQueue(chapters, cards, states, 2, 5, NOW)).toEqual([]);
  });
  it('ties on score are broken by the earlier due date; default args apply when omitted', () => {
    const cards = [mkCard('a', 1), mkCard('b', 1)];
    // Both overdue (daysUntilDue clamps to 0): identical score 10-2=8 -> earlier dueAt first
    const states = {
      a: st('a', { phase: 'review', dueAt: NOW - 2000 }),
      b: st('b', { phase: 'review', dueAt: NOW - 9000 }),
    };
    expect(buildEarlyReviewQueue(chapters, cards, states, null, 10, NOW).map((x) => x.id)).toEqual(['b', 'a']);
    expect(buildEarlyReviewQueue(chapters, cards, states).map((x) => x.id)).toEqual(['b', 'a']);
  });
});

describe('computeProportionalExtraBatch', () => {
  const chapters = [mkChapter(1, 0, 50)];
  const newCards = (n: number) => Array.from({ length: n }, (_, i) => mkCard(`n${i}`, 1));

  it('extra new = min(unlocked new, remaining cap, 6) and hasMoreNew/hasReviewable flags', () => {
    const r = computeProportionalExtraBatch(chapters, newCards(20), {}, null, NOW, stats0);
    expect(r).toEqual({ extraNew: 6, earlyReviews: 0, hasMoreNew: true, hasReviewable: false });
    // remaining cap = 12 - 9 = 3
    expect(computeProportionalExtraBatch(chapters, newCards(20), {}, null, NOW, { ...stats0, newStudiedToday: 9 }).extraNew).toBe(3);
    // 4 unlocked new < 6
    expect(computeProportionalExtraBatch(chapters, newCards(4), {}, null, NOW, stats0).extraNew).toBe(4);
  });
  it('cap exhausted (12 studied today) -> no extra new and hasMoreNew false', () => {
    const r = computeProportionalExtraBatch(chapters, newCards(5), {}, null, NOW, { ...stats0, newStudiedToday: 12 });
    expect(r).toMatchObject({ extraNew: 0, hasMoreNew: false });
    const over = computeProportionalExtraBatch(chapters, newCards(5), {}, null, NOW, { ...stats0, newStudiedToday: 30 });
    expect(over).toMatchObject({ extraNew: 0, hasMoreNew: false });
  });
  it('without stats the full cap of 12 is available; with nothing unlocked extraNew is 0', () => {
    expect(computeProportionalExtraBatch(chapters, newCards(20), {}, null, NOW).extraNew).toBe(6);
    expect(computeProportionalExtraBatch(chapters, [], {}, null, NOW)).toEqual({ extraNew: 0, earlyReviews: 0, hasMoreNew: false, hasReviewable: false });
  });
  it('counts studied cards as early reviews and reduces extra new to 3 when >=20 fragile cards exist', () => {
    const studied = Array.from({ length: 20 }, (_, i) => mkCard(`s${i}`, 1));
    const states: Record<string, AnkiCardState> = {};
    for (const c of studied) states[c.id] = st(c.id, { phase: 'learning' }); // phase !== review -> fragile
    const r = computeProportionalExtraBatch(chapters, [...studied, ...newCards(10)], states, null, NOW, stats0);
    expect(r).toEqual({ extraNew: 3, earlyReviews: 20, hasMoreNew: true, hasReviewable: true });
    // 19 fragile -> still 6
    const r19 = computeProportionalExtraBatch(chapters, [...studied.slice(0, 19), ...newCards(10)], Object.fromEntries(studied.slice(0, 19).map((c) => [c.id, states[c.id]!])), null, NOW, stats0);
    expect(r19.extraNew).toBe(6);
  });
  it('fragility rules: lapses>=2, ease<2.1 or non-review phase; healthy review cards are not fragile', () => {
    // 20 healthy review cards -> not fragile -> extraNew 6 ; if lapses>=2 they become fragile -> 3 ; ease 2.0 -> 3
    const studied = Array.from({ length: 20 }, (_, i) => mkCard(`s${i}`, 1));
    const mk = (over: Partial<AnkiCardState>) => Object.fromEntries(studied.map((c) => [c.id, st(c.id, { phase: 'review', ...over })]));
    const run = (states: Record<string, AnkiCardState>) => computeProportionalExtraBatch(chapters, [...studied, ...newCards(10)], states, null, NOW, stats0).extraNew;
    expect(run(mk({}))).toBe(6);
    expect(run(mk({ lapses: 2 }))).toBe(3);
    expect(run(mk({ lapses: 1 }))).toBe(6);
    expect(run(mk({ easeFactor: 2.0 }))).toBe(3);
    expect(run(mk({ easeFactor: 2.1 }))).toBe(6);
  });
  it('scopeChapter limits counting; locked chapters contribute nothing', () => {
    const chs = [mkChapter(1, 0, 50), mkChapter(2, 100, 50)];
    const cards = [mkCard('a', 1), mkCard('b', 2)];
    const r2 = computeProportionalExtraBatch(chs, cards, {}, 2, NOW, stats0);
    expect(r2.hasMoreNew).toBe(false); // chapter 2 locked (needs 100% of ch1)
    const r1 = computeProportionalExtraBatch(chs, cards, {}, 1, NOW, stats0);
    expect(r1).toMatchObject({ extraNew: 1, hasMoreNew: true });
  });
  it('default nowMs is the real clock', () => {
    expect(computeProportionalExtraBatch(chapters, newCards(2), {}).extraNew).toBe(2);
  });
});
