import { localDayString } from "./study-engine.js";
import { mergeConfusionLogs, recordConfusion, sanitizeConfusionLog, spreadConfusables } from "./confusion-engine.js";
import type {
  CheckpointResult,
  ConfidenceLevel,
  TimingStat,
  VerseDaily,
  VerseExerciseLevel,
  VerseItem,
  VerseQuestProgress,
  VerseState,
} from "./verse-quest-types.js";

const DAY_MS = 86_400_000;
const RETRY_MS = 10 * 60_000;
export const PASS_ACCURACY = 0.9;
export const DEFAULT_DAILY_GOAL = 12;
export const MAX_INTERVAL_DAYS = 180;
/** Days until the verse is due after passing exercise k (index k); k = 1 re-appears later the same session. */
export const LADDER_DAYS: readonly number[] = [0, 0, 1, 3, 7, 14];
export const MASTERED_INTERVAL_DAYS = 14;
export const XP_BASE: Readonly<Record<VerseExerciseLevel, number>> = { 1: 8, 2: 12, 3: 20, 4: 30, 5: 50 };
export const GOAL_BONUS_XP = 50;
export const BOSS_WIN_XP = 200;
export const BOSS_PASS_RATIO = 0.8;
export const BOSS_SIZE = 10;

export type Rng = () => number;

// ── Bank ────────────────────────────────────────────────────────────────────

export function parseVerseBank(raw: unknown): readonly VerseItem[] | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== 1 || !Array.isArray(obj.verses) || obj.verses.length === 0) return null;
  const out: VerseItem[] = [];
  for (const v of obj.verses as unknown[]) {
    if (!v || typeof v !== "object") return null;
    const r = v as Record<string, unknown>;
    const t = r.t as Record<string, unknown> | undefined;
    if (
      typeof r.n !== "number" ||
      typeof r.c !== "number" ||
      !Array.isArray(r.p) ||
      r.p.length === 0 ||
      !r.p.every((l) => typeof l === "string") ||
      !t ||
      typeof t.pt !== "string" ||
      typeof t.en !== "string" ||
      typeof t.es !== "string"
    ) {
      return null;
    }
    out.push({ n: r.n, chapter: r.c, lines: r.p as string[], tr: { pt: t.pt, en: t.en, es: t.es } });
  }
  return out;
}

// ── Text handling (diacritic-tolerant comparison) ───────────────────────────

/** Words of a line without punctuation, diacritics kept (what the learner must reproduce). */
export function wordsOf(text: string): string[] {
  return text
    .split(/\s+/)
    .map((w) => w.replace(/[;,.:!?()"'’“”‘—–-]+/g, ""))
    .filter((w) => w.length > 0);
}

export function foldWord(word: string): string {
  return word.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function verseWords(verse: VerseItem): string[] {
  return verse.lines.flatMap((l) => wordsOf(l));
}

export type WordStatus = "exact" | "tolerant" | "wrong" | "missing";

export interface WordDiff {
  readonly expected: string;
  readonly got: string;
  readonly status: WordStatus;
}

export interface TypedEvaluation {
  readonly diffs: readonly WordDiff[];
  readonly total: number;
  readonly matched: number;
  readonly exactMatches: number;
  readonly accuracy: number;
  readonly passed: boolean;
  readonly exactAll: boolean;
}

/** Aligns the typed text with the expected words (LCS on folded words) so one missing word does not wreck the rest. */
export function evaluateTyped(expected: readonly string[], typedRaw: string): TypedEvaluation {
  const typed = wordsOf(typedRaw);
  const n = expected.length;
  const m = typed.length;
  const fe = expected.map(foldWord);
  const ft = typed.map(foldWord);
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i]![j] = fe[i] === ft[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }
  // Backtrack the LCS into matched (expected, typed) index pairs.
  const pairs: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (fe[i] === ft[j]) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      i++;
    } else {
      j++;
    }
  }
  // Between two matches, leftover typed words are paired in order with the leftover expected ones (wrong), the rest is missing.
  const diffs: WordDiff[] = [];
  let ei = 0;
  let tj = 0;
  const fillGap = (eEnd: number, tEnd: number): void => {
    while (ei < eEnd) {
      const got = tj < tEnd ? typed[tj++]! : "";
      diffs.push({ expected: expected[ei]!, got, status: got ? "wrong" : "missing" });
      ei++;
    }
    tj = tEnd;
  };
  for (const [pi, pj] of pairs) {
    fillGap(pi, pj);
    diffs.push({ expected: expected[pi]!, got: typed[pj]!, status: expected[pi] === typed[pj] ? "exact" : "tolerant" });
    ei = pi + 1;
    tj = pj + 1;
  }
  fillGap(n, m);
  const matched = diffs.filter((d) => d.status === "exact" || d.status === "tolerant").length;
  const exactMatches = diffs.filter((d) => d.status === "exact").length;
  const accuracy = n === 0 ? 0 : matched / n;
  return {
    diffs,
    total: n,
    matched,
    exactMatches,
    accuracy,
    passed: accuracy >= PASS_ACCURACY,
    exactAll: n > 0 && exactMatches === n && m === n,
  };
}

// ── Exercises ───────────────────────────────────────────────────────────────

export interface MeaningExercise {
  readonly level: 1;
  readonly verseN: number;
  /** Verse numbers whose translation is offered (shuffled); the right one is `verseN`. */
  readonly optionVerseNs: readonly number[];
}

export interface Cloze2Exercise {
  readonly level: 2;
  readonly verseN: number;
  /** Flat word indexes (in verseWords order) that are hidden, ascending. */
  readonly hidden: readonly number[];
  readonly optionWords: readonly string[];
}

export interface TypedExercise {
  readonly level: 3 | 4 | 5;
  readonly verseN: number;
  /** Words shown to the learner (flat indexes) — everything else must be typed. */
  readonly shown: readonly number[];
  readonly hidden: readonly number[];
}

export type VerseExercise = MeaningExercise | Cloze2Exercise | TypedExercise;

function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

function pickDistinct<T>(pool: readonly T[], count: number, rng: Rng): T[] {
  return shuffle(pool, rng).slice(0, count);
}

/** Letters only, without marks or case: two texts that read the same to a learner compare equal. */
function foldText(text: string): string {
  return text.normalize("NFD").replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase();
}

/** Refrains share their Pāli or a translation; offering one as a wrong answer would mark a right choice wrong. */
function isSameMeaning(a: VerseItem, b: VerseItem): boolean {
  return (
    foldText(a.lines.join("")) === foldText(b.lines.join("")) ||
    foldText(a.tr.pt) === foldText(b.tr.pt) ||
    foldText(a.tr.en) === foldText(b.tr.en) ||
    foldText(a.tr.es) === foldText(b.tr.es)
  );
}

export function exerciseLevelFor(state: VerseState | undefined): VerseExerciseLevel {
  const next = (state?.level ?? 0) + 1;
  return (next > 5 ? 5 : next) as VerseExerciseLevel;
}

export function buildExercise(
  bank: readonly VerseItem[],
  verseN: number,
  level: VerseExerciseLevel,
  rng: Rng = Math.random
): VerseExercise {
  const verse = bank.find((v) => v.n === verseN)!;
  const words = verseWords(verse);
  if (level === 1) {
    const sameChapter = bank.filter((v) => v.chapter === verse.chapter && v.n !== verseN);
    const others = sameChapter.length >= 3 ? sameChapter : bank.filter((v) => v.n !== verseN);
    const options = [verse];
    for (const v of shuffle(others, rng)) {
      if (options.length === 4) break;
      if (!options.some((o) => isSameMeaning(o, v))) options.push(v);
    }
    return { level: 1, verseN, optionVerseNs: shuffle(options.map((v) => v.n), rng) };
  }
  const idx = words.map((_, i) => i);
  if (level === 2) {
    const long = idx.filter((i) => foldWord(words[i]!).length >= 4);
    const pool = long.length >= 2 ? long : idx;
    // A word said twice in the verse is hidden once: two gaps with one shared chip could never both be filled.
    const seen = new Set<string>();
    const hidden = shuffle(pool, rng)
      .filter((i) => {
        const key = foldWord(words[i]!);
        return seen.has(key) ? false : (seen.add(key), true);
      })
      .slice(0, 2)
      .sort((a, b) => a - b);
    const correct = hidden.map((i) => words[i]!);
    const chapterWords = new Set<string>();
    for (const v of bank) {
      if (v.chapter === verse.chapter) for (const w of verseWords(v)) chapterWords.add(w);
    }
    const forbidden = new Set(words.map(foldWord));
    const pool2 = [...chapterWords].filter((w) => !forbidden.has(foldWord(w)));
    const distractors = pickDistinct(pool2, 3, rng);
    return { level: 2, verseN, hidden, optionWords: shuffle([...new Set([...correct, ...distractors])], rng) };
  }
  if (level === 3) {
    const count = Math.max(1, Math.ceil(words.length / 2));
    const hidden = pickDistinct(idx, count, rng).sort((a, b) => a - b);
    return { level: 3, verseN, hidden, shown: idx.filter((i) => !hidden.includes(i)) };
  }
  if (level === 4) {
    const firstLineLen = wordsOf(verse.lines[0]!).length;
    const shown = idx.filter((i) => i < firstLineLen);
    return { level: 4, verseN, shown, hidden: idx.filter((i) => i >= firstLineLen) };
  }
  return { level: 5, verseN, shown: [0], hidden: idx.filter((i) => i > 0) };
}

export interface ExerciseResult {
  readonly passed: boolean;
  /** 0..1; for typed exercises the share of words matched. */
  readonly accuracy: number;
  readonly exact: boolean;
  readonly diffs?: readonly WordDiff[];
}

export function evaluateMeaning(ex: MeaningExercise, chosenVerseN: number): ExerciseResult {
  const ok = chosenVerseN === ex.verseN;
  return { passed: ok, accuracy: ok ? 1 : 0, exact: ok };
}

export function evaluateCloze2(bank: readonly VerseItem[], ex: Cloze2Exercise, chosen: readonly string[]): ExerciseResult {
  const words = verseWords(bank.find((v) => v.n === ex.verseN)!);
  const right = ex.hidden.filter((wi, k) => chosen[k] === words[wi]).length;
  const accuracy = right / ex.hidden.length;
  return { passed: right === ex.hidden.length, accuracy, exact: right === ex.hidden.length };
}

export function evaluateTypedExercise(bank: readonly VerseItem[], ex: TypedExercise, typed: string): ExerciseResult {
  const words = verseWords(bank.find((v) => v.n === ex.verseN)!);
  const expected = ex.hidden.map((i) => words[i]!);
  const ev = evaluateTyped(expected, typed);
  return { passed: ev.passed, accuracy: ev.accuracy, exact: ev.exactAll, diffs: ev.diffs };
}

/** True when `needle` appears as a contiguous run inside `hay`. */
function containsRun(hay: readonly string[], needle: readonly string[]): boolean {
  if (needle.length === 0 || needle.length > hay.length) return false;
  for (let i = 0; i + needle.length <= hay.length; i++) {
    if (needle.every((w, k) => hay[i + k] === w)) return true;
  }
  return false;
}

/**
 * A typed answer that is really another verse: at least 3 words that run
 * contiguously inside a different verse and not inside this one.
 */
export function typedConfusionTarget(bank: readonly VerseItem[], verseN: number, typed: string): number | undefined {
  const typedW = wordsOf(typed).map(foldWord);
  if (typedW.length < 3) return undefined;
  const own = bank.find((v) => v.n === verseN);
  if (own && containsRun(verseWords(own).map(foldWord), typedW)) return undefined;
  for (const v of bank) {
    if (v.n !== verseN && containsRun(verseWords(v).map(foldWord), typedW)) return v.n;
  }
  return undefined;
}

/**
 * A wrong word in a cloze that belongs to another verse of the same chapter.
 * Distractors come from the chapter, so the owner is found by the word itself.
 */
export function clozeConfusionTarget(bank: readonly VerseItem[], ex: Cloze2Exercise, chosen: readonly string[]): number | undefined {
  const verse = bank.find((v) => v.n === ex.verseN);
  if (!verse) return undefined;
  const words = verseWords(verse);
  const ownFolded = new Set(words.map(foldWord));
  for (let k = 0; k < ex.hidden.length; k++) {
    const pick = chosen[k];
    if (pick === undefined || pick === words[ex.hidden[k]!]) continue;
    if (ownFolded.has(foldWord(pick))) continue;
    const owner = bank.find((v) => v.n !== ex.verseN && v.chapter === verse.chapter && verseWords(v).includes(pick));
    if (owner) return owner.n;
  }
  return undefined;
}

// ── Progress model ──────────────────────────────────────────────────────────

export function createEmptyVerseQuest(now: number = Date.now()): VerseQuestProgress {
  return {
    xp: 0,
    streakDays: 0,
    bestStreakDays: 0,
    lastDay: "",
    goal: DEFAULT_DAILY_GOAL,
    daily: { day: localDayString(now), practiced: 0, newStarted: 0, xp: 0, goalMet: false },
    verses: {},
    confusions: {},
    badges: [],
    bossWins: [],
    bestCombo: 0,
    totalAnswers: 0,
    totalCorrect: 0,
    calibration: { sure: { n: 0, correct: 0 }, unsure: { n: 0, correct: 0 }, guess: { n: 0, correct: 0 } },
    timing: {},
    tetrads: {},
    checkpoints: {},
  };
}

export function isMastered(state: VerseState | undefined): boolean {
  return !!state && state.level >= 5 && state.intervalDays >= MASTERED_INTERVAL_DAYS;
}

export function isDue(state: VerseState | undefined, now: number): boolean {
  return !!state && state.level >= 1 && state.dueAt <= now;
}

export function applyVerseOutcome(
  prev: VerseState | undefined,
  level: VerseExerciseLevel,
  result: ExerciseResult,
  now: number
): VerseState {
  const base: VerseState = prev ?? { level: 0, intervalDays: 0, dueAt: now, lapses: 0, attempts: 0, correct: 0, lastAt: now };
  const attempts = base.attempts + 1;
  if (result.passed) {
    const reached = Math.max(base.level, level);
    const atTop = level === 5 && base.level >= 5;
    const intervalDays = atTop
      ? Math.min(MAX_INTERVAL_DAYS, Math.max(MASTERED_INTERVAL_DAYS, Math.round(base.intervalDays * 2.2)))
      : LADDER_DAYS[reached]!;
    return {
      level: reached,
      intervalDays,
      dueAt: intervalDays === 0 ? now + RETRY_MS : now + intervalDays * DAY_MS,
      lapses: base.lapses,
      attempts,
      correct: base.correct + 1,
      lastAt: now,
    };
  }
  const close = result.accuracy >= 0.7;
  const dropped = close || level < 3 ? base.level : Math.max(0, base.level - 1);
  return {
    level: dropped,
    intervalDays: 0,
    dueAt: now + RETRY_MS,
    lapses: base.lapses + (close ? 0 : 1),
    attempts,
    correct: base.correct,
    lastAt: now,
  };
}

// ── XP, levels, streaks, badges ─────────────────────────────────────────────

export function xpForLevel(level: number): number {
  return 50 * level * (level - 1);
}

export interface PlayerLevel {
  readonly level: number;
  readonly intoLevel: number;
  readonly toNext: number;
}

export function playerLevel(xp: number): PlayerLevel {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  return { level, intoLevel: xp - xpForLevel(level), toNext: xpForLevel(level + 1) - xp };
}

export function comboMultiplier(combo: number): number {
  return Math.min(2, 1 + 0.1 * combo);
}

export function computeXp(level: VerseExerciseLevel, result: ExerciseResult, combo: number): number {
  if (!result.passed) return 0;
  const exactBonus = result.exact && level >= 3 ? 1.2 : 1;
  return Math.round(XP_BASE[level] * result.accuracy * exactBonus * comboMultiplier(combo));
}

function rolloverDaily(progress: VerseQuestProgress, now: number): VerseQuestProgress {
  const today = localDayString(now);
  if (progress.daily.day === today) return progress;
  const fresh: VerseDaily = { day: today, practiced: 0, newStarted: 0, xp: 0, goalMet: false };
  return { ...progress, daily: fresh };
}

function previousDay(now: number): string {
  const d = new Date(now);
  d.setDate(d.getDate() - 1);
  return localDayString(d.getTime());
}

export interface AnswerOutcome {
  readonly progress: VerseQuestProgress;
  readonly xpGained: number;
  readonly newCombo: number;
  readonly newBadges: readonly string[];
  readonly goalJustMet: boolean;
  readonly leveledUp: boolean;
}

export interface AnswerMeta {
  readonly confidence: ConfidenceLevel;
  readonly ms: number;
  /** Verse the learner picked instead, for a wrong meaning choice. */
  readonly confusedWith?: number;
}

export function recordVerseAnswer(
  bank: readonly VerseItem[],
  progress0: VerseQuestProgress,
  verseN: number,
  level: VerseExerciseLevel,
  result: ExerciseResult,
  combo: number,
  now: number = Date.now(),
  meta?: AnswerMeta
): AnswerOutcome {
  const progress = rolloverDaily(progress0, now);
  const key = String(verseN);
  const prev = progress.verses[key];
  const state = applyVerseOutcome(prev, level, result, now);
  const gained = computeXp(level, result, combo);
  const newCombo = result.passed ? combo + 1 : 0;

  const firstToday = progress.lastDay !== localDayString(now);
  const streakDays = firstToday
    ? progress.lastDay === previousDay(now)
      ? progress.streakDays + 1
      : 1
    : progress.streakDays;
  const practiced = progress.daily.practiced + 1;
  const goalJustMet = !progress.daily.goalMet && practiced >= progress.goal;
  const bonus = goalJustMet ? GOAL_BONUS_XP : 0;
  const xp = progress.xp + gained + bonus;

  let next: VerseQuestProgress = {
    ...progress,
    xp,
    streakDays,
    bestStreakDays: Math.max(progress.bestStreakDays, streakDays),
    lastDay: localDayString(now),
    daily: {
      day: progress.daily.day,
      practiced,
      newStarted: progress.daily.newStarted + (prev === undefined ? 1 : 0),
      xp: progress.daily.xp + gained + bonus,
      goalMet: progress.daily.goalMet || goalJustMet,
    },
    verses: { ...progress.verses, [key]: state },
    bestCombo: Math.max(progress.bestCombo, newCombo),
    totalAnswers: progress.totalAnswers + 1,
    totalCorrect: progress.totalCorrect + (result.passed ? 1 : 0),
  };
  if (meta) next = recordMetrics(next, String(level), meta, result.passed);
  if (meta?.confusedWith !== undefined && !result.passed) {
    next = { ...next, confusions: recordConfusion(next.confusions, `verse:${verseN}`, `verse:${meta.confusedWith}`) };
  }
  const earned = newlyEarnedBadges(bank, next);
  if (earned.length > 0) next = { ...next, badges: [...next.badges, ...earned] };
  return {
    progress: next,
    xpGained: gained + bonus,
    newCombo,
    newBadges: earned,
    goalJustMet,
    leveledUp: playerLevel(xp).level > playerLevel(progress.xp).level,
  };
}

export function masteredCount(progress: VerseQuestProgress): number {
  return Object.values(progress.verses).filter(isMastered).length;
}

export function chapterVerses(bank: readonly VerseItem[], chapter: number): readonly VerseItem[] {
  return bank.filter((v) => v.chapter === chapter);
}

export interface ChapterStatus {
  readonly chapter: number;
  readonly total: number;
  readonly started: number;
  readonly atLevel3: number;
  readonly mastered: number;
  /** 0–3 stars: ★ half at exercise 3+, ★★ all at exercise 3+, ★★★ all mastered. */
  readonly stars: 0 | 1 | 2 | 3;
}

export function chapterStatus(bank: readonly VerseItem[], progress: VerseQuestProgress, chapter: number): ChapterStatus {
  const vs = chapterVerses(bank, chapter);
  const st = vs.map((v) => progress.verses[String(v.n)]);
  const total = vs.length;
  const started = st.filter((s) => s !== undefined && s.level >= 1).length;
  const atLevel3 = st.filter((s) => s !== undefined && s.level >= 3).length;
  const mastered = st.filter(isMastered).length;
  const stars = total > 0 && mastered === total ? 3 : total > 0 && atLevel3 === total ? 2 : atLevel3 * 2 >= total && total > 0 ? 1 : 0;
  return { chapter, total, started, atLevel3, mastered, stars };
}

export const BADGE_RULES: readonly { readonly id: string; readonly test: (p: VerseQuestProgress, bank: readonly VerseItem[]) => boolean }[] = [
  { id: "first_verse", test: (p) => Object.values(p.verses).some((s) => s.level >= 1) },
  { id: "mastered_10", test: (p) => masteredCount(p) >= 10 },
  { id: "mastered_100", test: (p) => masteredCount(p) >= 100 },
  { id: "mastered_500", test: (p) => masteredCount(p) >= 500 },
  { id: "mastered_all", test: (p, bank) => bank.length > 0 && masteredCount(p) >= bank.length },
  { id: "streak_7", test: (p) => p.bestStreakDays >= 7 },
  { id: "streak_30", test: (p) => p.bestStreakDays >= 30 },
  { id: "streak_100", test: (p) => p.bestStreakDays >= 100 },
  { id: "combo_10", test: (p) => p.bestCombo >= 10 },
  { id: "boss_first", test: (p) => p.bossWins.length >= 1 },
  { id: "boss_all", test: (p, bank) => new Set(bank.map((v) => v.chapter)).size > 0 && p.bossWins.length >= new Set(bank.map((v) => v.chapter)).size },
];

export function newlyEarnedBadges(bank: readonly VerseItem[], progress: VerseQuestProgress): string[] {
  const have = new Set(progress.badges);
  const out = BADGE_RULES.filter((r) => !have.has(r.id) && r.test(progress, bank)).map((r) => r.id);
  for (const ch of new Set(bank.map((v) => v.chapter))) {
    const id = `chapter_${ch}`;
    const s = chapterStatus(bank, progress, ch);
    if (!have.has(id) && s.total > 0 && s.mastered === s.total) out.push(id);
  }
  return out;
}

// ── Sessions ────────────────────────────────────────────────────────────────

export interface SessionItem {
  readonly verseN: number;
  readonly level: VerseExerciseLevel;
}

function interleaveByChapter(items: readonly VerseItem[]): VerseItem[] {
  const groups = new Map<number, VerseItem[]>();
  for (const v of items) {
    const g = groups.get(v.chapter);
    if (g) g.push(v);
    else groups.set(v.chapter, [v]);
  }
  const queues = [...groups.values()];
  const out: VerseItem[] = [];
  while (queues.some((q) => q.length > 0)) {
    for (const q of queues) {
      const v = q.shift();
      if (v) out.push(v);
    }
  }
  return out;
}

export interface SessionOptions {
  readonly size?: number;
  readonly chapter?: number | null;
  readonly newLimit?: number;
}

/** Due reviews first (most overdue, interleaved across chapters), then new verses in text order. */
export function buildDailySession(
  bank: readonly VerseItem[],
  progress0: VerseQuestProgress,
  now: number = Date.now(),
  options: SessionOptions = {}
): SessionItem[] {
  const progress = rolloverDaily(progress0, now);
  const size = options.size ?? 20;
  const pool = options.chapter == null ? bank : bank.filter((v) => v.chapter === options.chapter);
  const due = pool
    .filter((v) => isDue(progress.verses[String(v.n)], now))
    .sort((a, b) => progress.verses[String(a.n)]!.dueAt - progress.verses[String(b.n)]!.dueAt);
  const items: SessionItem[] = interleaveByChapter(due)
    .slice(0, size)
    .map((v) => ({ verseN: v.n, level: exerciseLevelFor(progress.verses[String(v.n)]) }));
  const room = size - items.length;
  const allowance = Math.max(0, (options.newLimit ?? progress.goal) - progress.daily.newStarted);
  const fresh = pool.filter((v) => progress.verses[String(v.n)] === undefined).slice(0, Math.min(room, allowance));
  for (const v of fresh) items.push({ verseN: v.n, level: 1 });
  return spreadConfusables(items, (it) => `verse:${it.verseN}`, progress.confusions);
}

export function isBossUnlocked(bank: readonly VerseItem[], progress: VerseQuestProgress, chapter: number): boolean {
  return chapterStatus(bank, progress, chapter).stars >= 1;
}

/** Boss and checkpoint questions alternate exercise levels 4 and 5 by position. */
function withAlternatingLevels(verses: readonly VerseItem[]): SessionItem[] {
  return verses.map((v, i) => ({ verseN: v.n, level: (i % 2 === 0 ? 4 : 5) as VerseExerciseLevel }));
}

export function buildBossSession(
  bank: readonly VerseItem[],
  progress: VerseQuestProgress,
  chapter: number,
  rng: Rng = Math.random
): SessionItem[] {
  const vs = chapterVerses(bank, chapter).filter((v) => (progress.verses[String(v.n)]?.level ?? 0) >= 1);
  return withAlternatingLevels(spreadConfusables(pickDistinct(vs, BOSS_SIZE, rng), (v) => `verse:${v.n}`, progress.confusions));
}

export function bossVictory(correct: number, total: number): boolean {
  return total > 0 && correct / total >= BOSS_PASS_RATIO;
}

/** Days in a row up to today; a streak whose last day is before yesterday is already broken. */
export function currentStreak(progress: VerseQuestProgress, now: number = Date.now()): number {
  return progress.lastDay === localDayString(now) || progress.lastDay === previousDay(now) ? progress.streakDays : 0;
}

export function recordBossResult(
  bank: readonly VerseItem[],
  progress: VerseQuestProgress,
  chapter: number,
  correct: number,
  total: number
): { readonly progress: VerseQuestProgress; readonly won: boolean; readonly newBadges: readonly string[] } {
  const won = bossVictory(correct, total);
  if (!won) return { progress, won, newBadges: [] };
  const firstWin = !progress.bossWins.includes(chapter);
  let next: VerseQuestProgress = {
    ...progress,
    xp: progress.xp + (firstWin ? BOSS_WIN_XP : Math.round(BOSS_WIN_XP / 4)),
    bossWins: firstWin ? [...progress.bossWins, chapter] : progress.bossWins,
  };
  const earned = newlyEarnedBadges(bank, next);
  if (earned.length > 0) next = { ...next, badges: [...next.badges, ...earned] };
  return { progress: next, won, newBadges: earned };
}

// ── Calibration and timing ──────────────────────────────────────────────────

/** Adds one answer to the confidence calibration and the response-time record of its exercise kind. */
export function recordMetrics(
  progress: VerseQuestProgress,
  kind: string,
  meta: AnswerMeta,
  passed: boolean
): VerseQuestProgress {
  const c = progress.calibration[meta.confidence];
  const t: TimingStat = progress.timing[kind] ?? { n: 0, ms: 0 };
  return {
    ...progress,
    calibration: {
      ...progress.calibration,
      [meta.confidence]: { n: c.n + 1, correct: c.correct + (passed ? 1 : 0) },
    },
    timing: { ...progress.timing, [kind]: { n: t.n + 1, ms: t.ms + Math.max(0, Math.round(meta.ms)) } },
  };
}

/** Share of "sure" answers that were wrong: the hypercorrection signal the learner should watch. */
export function sureErrorRate(progress: VerseQuestProgress): number | null {
  const sure = progress.calibration.sure;
  return sure.n === 0 ? null : (sure.n - sure.correct) / sure.n;
}

/** Mean response time in seconds for an exercise kind, or null before any answer. */
export function meanSeconds(progress: VerseQuestProgress, kind: string): number | null {
  const t = progress.timing[kind];
  return !t || t.n === 0 ? null : t.ms / t.n / 1000;
}

// ── Checkpoints (plan §5) ───────────────────────────────────────────────────

export interface CheckpointDef {
  readonly id: "A" | "B";
  readonly fromChapter: number;
  readonly toChapter: number;
}

/** A: chapters 1–13 (week 13). B: the whole treatise (week 22). */
export const CHECKPOINTS: readonly CheckpointDef[] = [
  { id: "A", fromChapter: 1, toChapter: 13 },
  { id: "B", fromChapter: 0, toChapter: 24 },
];
export const CHECKPOINT_PASS = 0.9;
/** Share of the range that must reach exercise 3 before the test is open. */
export const CHECKPOINT_READY = 0.9;

export function checkpointVerses(bank: readonly VerseItem[], cp: CheckpointDef): readonly VerseItem[] {
  return bank.filter((v) => v.chapter >= cp.fromChapter && v.chapter <= cp.toChapter);
}

export function checkpointReadiness(
  bank: readonly VerseItem[],
  progress: VerseQuestProgress,
  cp: CheckpointDef
): { readonly reached: number; readonly total: number; readonly ready: boolean } {
  const vs = checkpointVerses(bank, cp);
  const reached = vs.filter((v) => (progress.verses[String(v.n)]?.level ?? 0) >= 3).length;
  return { reached, total: vs.length, ready: vs.length > 0 && reached / vs.length >= CHECKPOINT_READY };
}

export function buildCheckpointSession(
  bank: readonly VerseItem[],
  progress: VerseQuestProgress,
  cp: CheckpointDef,
  rng: Rng = Math.random
): SessionItem[] {
  const vs = checkpointVerses(bank, cp).filter((v) => (progress.verses[String(v.n)]?.level ?? 0) >= 3);
  return withAlternatingLevels(spreadConfusables(pickDistinct(vs, BOSS_SIZE, rng), (v) => `verse:${v.n}`, progress.confusions));
}

export function recordCheckpointResult(
  progress: VerseQuestProgress,
  cp: CheckpointDef,
  correct: number,
  total: number,
  now: number = Date.now()
): { readonly progress: VerseQuestProgress; readonly result: CheckpointResult } {
  const score = total === 0 ? 0 : correct / total;
  const result: CheckpointResult = { passed: score >= CHECKPOINT_PASS, score, at: now };
  return { progress: { ...progress, checkpoints: { ...progress.checkpoints, [cp.id]: result } }, result };
}

// ── Persistence helpers ─────────────────────────────────────────────────────

function int(v: unknown, max = Number.MAX_SAFE_INTEGER): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0;
}

export function sanitizeVerseQuest(raw: unknown, now: number = Date.now()): VerseQuestProgress {
  const empty = createEmptyVerseQuest(now);
  if (!raw || typeof raw !== "object") return empty;
  const o = raw as Record<string, unknown>;
  const verses: Record<string, VerseState> = {};
  if (o.verses && typeof o.verses === "object") {
    for (const [k, v] of Object.entries(o.verses as Record<string, unknown>)) {
      if (!/^\d{1,4}$/.test(k) || !v || typeof v !== "object") continue;
      const s = v as Record<string, unknown>;
      const attempts = int(s.attempts);
      verses[k] = {
        level: int(s.level, 5),
        intervalDays: int(s.intervalDays, MAX_INTERVAL_DAYS),
        dueAt: int(s.dueAt),
        lapses: int(s.lapses),
        attempts,
        correct: Math.min(int(s.correct), attempts),
        lastAt: int(s.lastAt),
      };
    }
  }
  const d = o.daily && typeof o.daily === "object" ? (o.daily as Record<string, unknown>) : {};
  const streakDays = int(o.streakDays);
  const goal = int(o.goal, 200);
  return {
    xp: int(o.xp),
    streakDays,
    bestStreakDays: Math.max(int(o.bestStreakDays), streakDays),
    lastDay: typeof o.lastDay === "string" ? o.lastDay.slice(0, 10) : "",
    goal: goal >= 1 ? goal : DEFAULT_DAILY_GOAL,
    daily: {
      day: typeof d.day === "string" ? d.day.slice(0, 10) : empty.daily.day,
      practiced: int(d.practiced),
      newStarted: int(d.newStarted),
      xp: int(d.xp),
      goalMet: d.goalMet === true,
    },
    verses,
    badges: Array.isArray(o.badges) ? [...new Set(o.badges.filter((b): b is string => typeof b === "string").map((b) => b.slice(0, 40)))] : [],
    bossWins: Array.isArray(o.bossWins) ? [...new Set(o.bossWins.map((c) => int(c, 99)))] : [],
    bestCombo: int(o.bestCombo),
    totalAnswers: int(o.totalAnswers),
    totalCorrect: Math.min(int(o.totalCorrect), int(o.totalAnswers)),
    calibration: sanitizeCalibration(o.calibration),
    timing: sanitizeTiming(o.timing),
    tetrads: sanitizeStates(o.tetrads, /^[A-Za-z0-9_]{1,24}:(top|right|bottom|left)$/),
    checkpoints: sanitizeCheckpoints(o.checkpoints),
    confusions: sanitizeConfusionLog(o.confusions),
  };
}

function sanitizeCalibration(raw: unknown): VerseQuestProgress["calibration"] {
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const one = (k: string) => {
    const r = src[k] && typeof src[k] === "object" ? (src[k] as Record<string, unknown>) : {};
    const n = int(r.n);
    return { n, correct: Math.min(int(r.correct), n) };
  };
  return { sure: one("sure"), unsure: one("unsure"), guess: one("guess") };
}

function sanitizeTiming(raw: unknown): Record<string, TimingStat> {
  const out: Record<string, TimingStat> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^(tetrad|[1-5])$/.test(k) || !v || typeof v !== "object") continue;
    const r = v as Record<string, unknown>;
    out[k] = { n: int(r.n), ms: int(r.ms) };
  }
  return out;
}

function sanitizeStates(raw: unknown, keyOk: RegExp): Record<string, VerseState> {
  const out: Record<string, VerseState> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!keyOk.test(k) || !v || typeof v !== "object") continue;
    const s = v as Record<string, unknown>;
    const attempts = int(s.attempts);
    out[k] = {
      level: int(s.level, 5),
      intervalDays: int(s.intervalDays, MAX_INTERVAL_DAYS),
      dueAt: int(s.dueAt),
      lapses: int(s.lapses),
      attempts,
      correct: Math.min(int(s.correct), attempts),
      lastAt: int(s.lastAt),
    };
  }
  return out;
}

function sanitizeCheckpoints(raw: unknown): Record<string, CheckpointResult> {
  const out: Record<string, CheckpointResult> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (k !== "A" && k !== "B") continue;
    if (!v || typeof v !== "object") continue;
    const r = v as Record<string, unknown>;
    const score = typeof r.score === "number" && Number.isFinite(r.score) ? Math.min(1, Math.max(0, r.score)) : 0;
    out[k] = { passed: r.passed === true, score, at: int(r.at) };
  }
  return out;
}

/** `newer` wins for streak/daily/goal; counters and unions never shrink; per verse the most recently practised state wins. */
export function mergeVerseQuest(newer: VerseQuestProgress, older: VerseQuestProgress): VerseQuestProgress {
  const verses: Record<string, VerseState> = { ...older.verses };
  for (const [k, s] of Object.entries(newer.verses)) {
    const o = verses[k];
    verses[k] = !o || s.lastAt >= o.lastAt ? s : o;
  }
  return {
    ...newer,
    xp: Math.max(newer.xp, older.xp),
    bestStreakDays: Math.max(newer.bestStreakDays, older.bestStreakDays),
    verses,
    badges: [...new Set([...newer.badges, ...older.badges])],
    bossWins: [...new Set([...newer.bossWins, ...older.bossWins])],
    bestCombo: Math.max(newer.bestCombo, older.bestCombo),
    totalAnswers: Math.max(newer.totalAnswers, older.totalAnswers),
    totalCorrect: Math.max(newer.totalCorrect, older.totalCorrect),
    calibration: {
      sure: maxStat(newer.calibration.sure, older.calibration.sure),
      unsure: maxStat(newer.calibration.unsure, older.calibration.unsure),
      guess: maxStat(newer.calibration.guess, older.calibration.guess),
    },
    timing: mergeTiming(newer.timing, older.timing),
    tetrads: mergeStates(newer.tetrads, older.tetrads),
    checkpoints: { ...older.checkpoints, ...newer.checkpoints },
    confusions: mergeConfusionLogs(older.confusions, newer.confusions),
  };
}

function maxStat(a: { n: number; correct: number }, b: { n: number; correct: number }) {
  return a.n >= b.n ? a : b;
}

function mergeTiming(a: Readonly<Record<string, TimingStat>>, b: Readonly<Record<string, TimingStat>>): Record<string, TimingStat> {
  const out: Record<string, TimingStat> = { ...b };
  for (const [k, v] of Object.entries(a)) {
    const o = out[k];
    out[k] = !o || v.n >= o.n ? v : o;
  }
  return out;
}

function mergeStates(a: Readonly<Record<string, VerseState>>, b: Readonly<Record<string, VerseState>>): Record<string, VerseState> {
  const out: Record<string, VerseState> = { ...b };
  for (const [k, v] of Object.entries(a)) {
    const o = out[k];
    out[k] = !o || v.lastAt >= o.lastAt ? v : o;
  }
  return out;
}
