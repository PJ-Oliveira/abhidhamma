import type { AvataraLang } from "./types.js";

/** One verse of the Abhidhammāvatāra (vv. 1–1416); chapter 0 = prologue (vv. 1–7). */
export interface VerseItem {
  readonly n: number;
  readonly chapter: number;
  /** Pāli lines (usually 2; each holds two pādas). */
  readonly lines: readonly string[];
  readonly tr: Readonly<Record<AvataraLang, string>>;
}

/** The five exercises, easiest to hardest. */
export type VerseExerciseLevel = 1 | 2 | 3 | 4 | 5;

export interface VerseState {
  /** Highest exercise passed (0 = never passed). */
  readonly level: number;
  readonly intervalDays: number;
  readonly dueAt: number;
  readonly lapses: number;
  readonly attempts: number;
  readonly correct: number;
  readonly lastAt: number;
}

export interface VerseDaily {
  readonly day: string;
  readonly practiced: number;
  readonly newStarted: number;
  readonly xp: number;
  readonly goalMet: boolean;
}

/** Persisted gamified memorisation progress (survives reloads, backups and merges). */
export interface VerseQuestProgress {
  readonly xp: number;
  readonly streakDays: number;
  readonly bestStreakDays: number;
  readonly lastDay: string;
  readonly goal: number;
  readonly daily: VerseDaily;
  readonly verses: Readonly<Record<string, VerseState>>;
  readonly badges: readonly string[];
  readonly bossWins: readonly number[];
  readonly bestCombo: number;
  readonly totalAnswers: number;
  readonly totalCorrect: number;
  /** Self-rated confidence before answering, and how often that rating was right. */
  readonly calibration: Readonly<Record<ConfidenceLevel, ConfidenceStat>>;
  /** Response time per exercise kind ("1".."5" for verses, "tetrad" for the four criteria). */
  readonly timing: Readonly<Record<string, TimingStat>>;
  /** Four-criteria recall items, keyed "<tileId>:<side>". */
  readonly tetrads: Readonly<Record<string, VerseState>>;
  /** Result of each checkpoint test, keyed by checkpoint id. */
  readonly checkpoints: Readonly<Record<string, CheckpointResult>>;
  /** Wrong choices counted per unordered pair of items ("verse:12|verse:40"). */
  readonly confusions: Readonly<Record<string, number>>;
}

export type ConfidenceLevel = "sure" | "unsure" | "guess";

export interface ConfidenceStat {
  readonly n: number;
  readonly correct: number;
}

export interface TimingStat {
  readonly n: number;
  readonly ms: number;
}

export interface CheckpointResult {
  readonly passed: boolean;
  readonly score: number;
  readonly at: number;
}
