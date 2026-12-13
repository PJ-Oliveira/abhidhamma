import type {
  AvataraDataset,
  AvataraGameMode,
  AvataraGameProgress,
  AvataraProgressSnapshot,
  CodanaArenaChallenge,
  EkavidhadiMatrixChallenge,
  GameChallengeRecord,
  GameSessionHistoryEntry,
  GathaForgeChallenge,
  LakkhanaUpamaChallenge,
} from "./types.js";

export interface GameEvaluationResult {
  readonly isCorrect: boolean;
  readonly partialCorrect: boolean;
  readonly baseScore: number;
  readonly details: Readonly<{
    tokensCorrect?: boolean;
    tikaCorrect?: boolean;
    fallacyCorrect?: boolean;
    refutationCorrect?: boolean;
  }>;
}

export interface GameModeOverview {
  readonly mode: AvataraGameMode;
  readonly totalChallenges: number;
  readonly masteredChallenges: number;
  readonly played: number;
  readonly accuracyPct: number;
  readonly totalScore: number;
  readonly bestStreak: number;
}

export interface RecordedAttemptResult {
  readonly progress: AvataraProgressSnapshot;
  readonly awardedScore: number;
  readonly newStreak: number;
}

const MAX_RECENT_SESSIONS = 100;
const MAX_MISSED_QUEUE = 60;

export function evaluateGathaForge(
  challenge: GathaForgeChallenge,
  chosenTokens: readonly string[],
  chosenTikaIndex: number
): GameEvaluationResult {
  const tokensCorrect =
    chosenTokens.length === challenge.missingTokens.length &&
    chosenTokens.every((tok, idx) => tok === challenge.missingTokens[idx]);
  const tikaCorrect = chosenTikaIndex === challenge.correctTikaIndex;

  const isCorrect = tokensCorrect && tikaCorrect;
  const partialCorrect = !isCorrect && (tokensCorrect || tikaCorrect);
  const baseScore = isCorrect ? 140 : partialCorrect ? 45 : 0;

  return {
    isCorrect,
    partialCorrect,
    baseScore,
    details: { tokensCorrect, tikaCorrect },
  };
}

export function evaluateEkavidhadiMatrix(
  challenge: EkavidhadiMatrixChallenge,
  chosenIndex: number
): GameEvaluationResult {
  const isCorrect = chosenIndex === challenge.correctIndex;
  return {
    isCorrect,
    partialCorrect: false,
    baseScore: isCorrect ? 110 : 0,
    details: {},
  };
}

export function evaluateCodanaArena(
  challenge: CodanaArenaChallenge,
  fallacyIndex: number,
  refutationIndex: number
): GameEvaluationResult {
  const fallacyCorrect = fallacyIndex === challenge.correctFallacyIndex;
  const refutationCorrect = refutationIndex === challenge.correctRefutationIndex;
  const isCorrect = fallacyCorrect && refutationCorrect;
  const partialCorrect = !isCorrect && (fallacyCorrect || refutationCorrect);
  const baseScore = isCorrect ? 160 : partialCorrect ? 55 : 0;

  return {
    isCorrect,
    partialCorrect,
    baseScore,
    details: { fallacyCorrect, refutationCorrect },
  };
}

export function evaluateLakkhanaUpama(
  challenge: LakkhanaUpamaChallenge,
  chosenIndex: number
): GameEvaluationResult {
  const isCorrect = chosenIndex === challenge.correctIndex;
  return {
    isCorrect,
    partialCorrect: false,
    baseScore: isCorrect ? 100 : 0,
    details: {},
  };
}

export function selectGameQueue<T extends { readonly id: string; readonly chapter: number }>(
  pool: readonly T[],
  gameProgress: AvataraGameProgress,
  chapterFilter: number | null,
  limit: number = 6
): T[] {
  const filtered =
    chapterFilter == null ? [...pool] : pool.filter((item) => item.chapter === chapterFilter);
  if (filtered.length === 0) return [];

  const missedSet = new Set(gameProgress.missedQueue);

  const scored = filtered.map((item, idx) => {
    const rec = gameProgress.records[item.id];
    const isMissed = missedSet.has(item.id) ? 0 : 1;
    const isMastered = rec?.mastered ? 1 : 0;
    const attempts = rec?.attempts ?? 0;
    const lastPlayed = rec?.lastPlayedAt ?? 0;
    return { item, isMissed, isMastered, attempts, lastPlayed, idx };
  });

  scored.sort((a, b) => {
    if (a.isMissed !== b.isMissed) return a.isMissed - b.isMissed;
    if (a.isMastered !== b.isMastered) return a.isMastered - b.isMastered;
    if (a.attempts !== b.attempts) return a.attempts - b.attempts;
    if (a.lastPlayed !== b.lastPlayed) return a.lastPlayed - b.lastPlayed;
    return a.idx - b.idx;
  });

  return scored.slice(0, Math.min(limit, scored.length)).map((s) => s.item);
}

export function recordGameAttempt(
  progress: AvataraProgressSnapshot,
  params: Readonly<{
    challengeId: string;
    mode: AvataraGameMode;
    chapter: number;
    isCorrect: boolean;
    baseScore: number;
    now?: number;
  }>
): RecordedAttemptResult {
  const now = params.now ?? Date.now();
  const prevModeStats = progress.game.modeStats[params.mode];
  const newStreak = params.isCorrect ? prevModeStats.currentStreak + 1 : 0;
  const streakBonus = params.isCorrect ? Math.min(100, (newStreak - 1) * 15) : 0;
  const awardedScore = params.baseScore + streakBonus;

  const prevRec = progress.game.records[params.challengeId];
  const nextCorrect = (prevRec?.correct ?? 0) + (params.isCorrect ? 1 : 0);
  const nextAttempts = (prevRec?.attempts ?? 0) + 1;
  const nextBest = Math.max(prevRec?.bestScore ?? 0, awardedScore);
  const mastered = Boolean(prevRec?.mastered) || nextCorrect >= 2 || (params.isCorrect && params.baseScore >= 140);

  const nextRec: GameChallengeRecord = {
    challengeId: params.challengeId,
    mode: params.mode,
    chapter: params.chapter,
    attempts: nextAttempts,
    correct: nextCorrect,
    bestScore: nextBest,
    mastered,
    lastPlayedAt: now,
  };

  const withoutId = progress.game.missedQueue.filter((id) => id !== params.challengeId);
  const nextMissedQueue = params.isCorrect
    ? withoutId
    : [params.challengeId, ...withoutId].slice(0, MAX_MISSED_QUEUE);

  const nextModeStats = {
    ...progress.game.modeStats,
    [params.mode]: {
      played: prevModeStats.played + 1,
      correct: prevModeStats.correct + (params.isCorrect ? 1 : 0),
      totalScore: prevModeStats.totalScore + awardedScore,
      bestStreak: Math.max(prevModeStats.bestStreak, newStreak),
      currentStreak: newStreak,
      lastPlayedAt: now,
    },
  };

  return {
    awardedScore,
    newStreak,
    progress: {
      ...progress,
      updatedAt: now,
      game: {
        ...progress.game,
        records: {
          ...progress.game.records,
          [params.challengeId]: nextRec,
        },
        modeStats: nextModeStats,
        missedQueue: nextMissedQueue,
      },
    },
  };
}

export function recordGameSessionSummary(
  progress: AvataraProgressSnapshot,
  session: Readonly<{
    mode: AvataraGameMode;
    chapterFilter: number | null;
    score: number;
    correct: number;
    total: number;
  }>,
  now: number = Date.now()
): AvataraProgressSnapshot {
  const entry: GameSessionHistoryEntry = {
    id: `gs_${session.mode}_${now}_${progress.game.recentSessions.length}`,
    mode: session.mode,
    chapterFilter: session.chapterFilter,
    score: session.score,
    correct: session.correct,
    total: session.total,
    playedAt: now,
  };
  return {
    ...progress,
    updatedAt: now,
    game: {
      ...progress.game,
      recentSessions: [entry, ...progress.game.recentSessions].slice(0, MAX_RECENT_SESSIONS),
    },
  };
}

export function getPoolForMode(
  dataset: AvataraDataset,
  mode: AvataraGameMode
): readonly { readonly id: string; readonly chapter: number }[] {
  switch (mode) {
    case "gatha_forge":
      return dataset.games.gathaForge;
    case "ekavidhadi_matrix":
      return dataset.games.ekavidhadiMatrix;
    case "codana_arena":
      return dataset.games.codanaArena;
    case "lakkhana_upama":
      return dataset.games.lakkhanaUpama;
  }
}

export function computeModeSummary(
  dataset: AvataraDataset,
  progress: AvataraProgressSnapshot,
  mode: AvataraGameMode
): GameModeOverview {
  const pool = getPoolForMode(dataset, mode);
  const stats = progress.game.modeStats[mode];
  const masteredChallenges = pool.filter((item) => progress.game.records[item.id]?.mastered).length;
  const accuracyPct = stats.played > 0 ? Math.round((stats.correct / stats.played) * 100) : 0;

  return {
    mode,
    totalChallenges: pool.length,
    masteredChallenges,
    played: stats.played,
    accuracyPct,
    totalScore: stats.totalScore,
    bestStreak: stats.bestStreak,
  };
}
