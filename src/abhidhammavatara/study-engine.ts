import { applyVerseOutcome, MASTERED_INTERVAL_DAYS } from "./verse-quest-engine.js";
import type { VerseExerciseLevel, VerseState } from "./verse-quest-types.js";
import type {
  AvataraCardPhase,
  AvataraDataset,
  AvataraProgressSnapshot,
  AvataraRating,
  AvataraSrsCard,
  AvataraSrsCardState,
  MacroActId,
  StudyDimension,
  StudyStats,
} from "./types.js";


export interface StudyFilter {
  readonly act?: MacroActId | null;
  readonly chapter?: number | null;
  readonly dimension?: StudyDimension | null;
}

export interface ChapterStudySummary {
  readonly chapter: number;
  readonly totalUnits: number;
  readonly readUnits: number;
  readonly totalCards: number;
  readonly masteredCards: number;
  readonly dueCards: number;
  readonly noteCount: number;
  readonly progressPct: number;
}

export interface GlobalStudySummary {
  readonly totalUnits: number;
  readonly readUnits: number;
  readonly totalCards: number;
  readonly masteredCards: number;
  readonly dueCards: number;
  readonly streakDays: number;
  readonly totalReviews: number;
}

export function localDayString(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function previousLocalDayString(ms: number): string {
  const d = new Date(ms);
  d.setDate(d.getDate() - 1);
  return localDayString(d.getTime());
}

export function isCardMastered(state: AvataraSrsCardState | undefined): boolean {
  if (!state) return false;
  return state.level >= 5 && state.intervalDays >= MASTERED_INTERVAL_DAYS;
}

export function isCardDue(state: AvataraSrsCardState | undefined, now: number = Date.now()): boolean {
  if (!state) return true;
  return state.dueAt <= now;
}

/**
 * Each rating maps to one answer on the shared ladder used by the verse quest:
 * 1 (again) fails at exercise 3; 2 (hard) passes at 2; 3 (good) passes at 4; 4 (easy) passes at 5.
 */
const RATING_TO_LADDER: Record<AvataraRating, { level: VerseExerciseLevel; passed: boolean }> = {
  1: { level: 3, passed: false },
  2: { level: 2, passed: true },
  3: { level: 4, passed: true },
  4: { level: 5, passed: true },
};

export function scheduleAvataraCard(
  prev: AvataraSrsCardState | undefined,
  cardId: string,
  rating: AvataraRating,
  now: number = Date.now()
): AvataraSrsCardState {
  const base: VerseState | undefined = prev
    ? {
        level: prev.level,
        intervalDays: prev.intervalDays,
        dueAt: prev.dueAt,
        lapses: prev.lapses,
        attempts: prev.reps,
        correct: prev.reps,
        lastAt: prev.lastReviewAt,
      }
    : undefined;
  const step = RATING_TO_LADDER[rating];
  const next = applyVerseOutcome(base, step.level, { passed: step.passed, accuracy: step.passed ? 1 : 0, exact: step.passed }, now);
  const phase: AvataraCardPhase = step.passed
    ? "review"
    : prev && (prev.phase === "review" || prev.phase === "relearning")
      ? "relearning"
      : "learning";
  return {
    cardId,
    phase,
    level: next.level,
    intervalDays: next.intervalDays,
    easeFactor: prev ? prev.easeFactor : 2.5,
    reps: next.correct,
    lapses: next.lapses,
    dueAt: next.dueAt,
    lastReviewAt: now,
  };
}

function updateStudyStats(prev: StudyStats, rating: AvataraRating, now: number): StudyStats {
  const today = localDayString(now);
  const yesterday = previousLocalDayString(now);
  const isSameDay = prev.lastStudyDate === today;

  let nextStreak = prev.streakDays;
  if (!isSameDay) {
    nextStreak = prev.lastStudyDate === yesterday ? prev.streakDays + 1 : 1;
  } else if (nextStreak === 0) {
    nextStreak = 1;
  }

  return {
    totalReviews: prev.totalReviews + 1,
    reviewedToday: isSameDay ? prev.reviewedToday + 1 : 1,
    correctToday: (isSameDay ? prev.correctToday : 0) + (rating >= 3 ? 1 : 0),
    streakDays: nextStreak,
    lastStudyDate: today,
  };
}

export function applyCardReview(
  progress: AvataraProgressSnapshot,
  cardId: string,
  rating: AvataraRating,
  now: number = Date.now()
): AvataraProgressSnapshot {
  const nextCard = scheduleAvataraCard(progress.cardStates[cardId], cardId, rating, now);
  return {
    ...progress,
    updatedAt: now,
    cardStates: {
      ...progress.cardStates,
      [cardId]: nextCard,
    },
    studyStats: updateStudyStats(progress.studyStats, rating, now),
  };
}

export function toggleUnitRead(
  progress: AvataraProgressSnapshot,
  unitId: string,
  now: number = Date.now()
): AvataraProgressSnapshot {
  const exists = progress.readUnitIds.includes(unitId);
  const readUnitIds = exists
    ? progress.readUnitIds.filter((id) => id !== unitId)
    : [...progress.readUnitIds, unitId];
  return {
    ...progress,
    updatedAt: now,
    readUnitIds,
  };
}

export function upsertExegeticalNote(
  progress: AvataraProgressSnapshot,
  unitId: string,
  text: string,
  now: number = Date.now()
): AvataraProgressSnapshot {
  const trimmed = text.trim();
  const nextNotes = { ...progress.notes };
  if (!trimmed) {
    delete nextNotes[unitId];
  } else {
    nextNotes[unitId] = { unitId, text: trimmed, updatedAt: now };
  }
  return {
    ...progress,
    updatedAt: now,
    notes: nextNotes,
  };
}

export function getDueAvataraCards(
  dataset: AvataraDataset,
  progress: AvataraProgressSnapshot,
  filter: StudyFilter = {},
  now: number = Date.now()
): AvataraSrsCard[] {
  const chapterActMap = new Map<number, MacroActId>(
    dataset.chapters.map((c) => [c.chapter, c.act])
  );

  const filtered = dataset.cards.filter((card) => {
    if (filter.chapter != null && card.chapter !== filter.chapter) return false;
    if (filter.act && chapterActMap.get(card.chapter) !== filter.act) return false;
    if (filter.dimension && card.dimension !== filter.dimension) return false;
    return isCardDue(progress.cardStates[card.id], now);
  });

  // Priority: relearning/learning due -> review due -> new cards
  return [...filtered].sort((a, b) => {
    const sa = progress.cardStates[a.id];
    const sb = progress.cardStates[b.id];
    const rank = (s: AvataraSrsCardState | undefined): number => {
      if (!s) return 2;
      if (s.phase === "relearning" || s.phase === "learning") return 0;
      return 1;
    };
    const ra = rank(sa);
    const rb = rank(sb);
    if (ra !== rb) return ra - rb;
    const dueDiff = (sa?.dueAt ?? 0) - (sb?.dueAt ?? 0);
    if (dueDiff !== 0) return dueDiff;
    return a.chapter - b.chapter;
  });
}

export function computeChapterStudySummary(
  dataset: AvataraDataset,
  progress: AvataraProgressSnapshot,
  chapter: number,
  now: number = Date.now()
): ChapterStudySummary {
  const readSet = new Set(progress.readUnitIds);
  const units = dataset.units.filter((u) => u.chapter === chapter);
  const cards = dataset.cards.filter((c) => c.chapter === chapter);

  const readUnits = units.filter((u) => readSet.has(u.id)).length;
  const masteredCards = cards.filter((c) => isCardMastered(progress.cardStates[c.id])).length;
  const dueCards = cards.filter((c) => isCardDue(progress.cardStates[c.id], now)).length;
  const noteCount = units.filter((u) => Boolean(progress.notes[u.id]?.text)).length;

  const totalItems = units.length + cards.length;
  const completedItems = readUnits + masteredCards;
  const progressPct = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;

  return {
    chapter,
    totalUnits: units.length,
    readUnits,
    totalCards: cards.length,
    masteredCards,
    dueCards,
    noteCount,
    progressPct,
  };
}

/** Days in a row up to today; a streak whose last day is before yesterday is already broken. */
export function currentStudyStreak(stats: AvataraProgressSnapshot["studyStats"], now: number = Date.now()): number {
  const today = localDayString(now);
  const yesterday = previousLocalDayString(now);
  return stats.lastStudyDate === today || stats.lastStudyDate === yesterday ? stats.streakDays : 0;
}

export function computeGlobalStudySummary(
  dataset: AvataraDataset,
  progress: AvataraProgressSnapshot,
  now: number = Date.now()
): GlobalStudySummary {
  const readSet = new Set(progress.readUnitIds);
  const readUnits = dataset.units.filter((u) => readSet.has(u.id)).length;
  const masteredCards = dataset.cards.filter((c) => isCardMastered(progress.cardStates[c.id])).length;
  const dueCards = dataset.cards.filter((c) => isCardDue(progress.cardStates[c.id], now)).length;

  return {
    totalUnits: dataset.units.length,
    readUnits,
    totalCards: dataset.cards.length,
    masteredCards,
    dueCards,
    streakDays: currentStudyStreak(progress.studyStats, now),
    totalReviews: progress.studyStats.totalReviews,
  };
}
