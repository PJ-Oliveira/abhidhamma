import type {
  AbhidhammaCard,
  AbhidhammaChapterMeta,
  AnkiCardState,
  AnkiConfig,
  AnkiRating,
  AnkiStats,
  ChapterProgress,
  Lang,
  PaceHorizonDays,
  PacePlanSummary,
  StudyFilterMode,
} from "./types.js";

export const MINUTE_MS = 60_000;
export const DAY_MS = 86_400_000;
export const DEFAULT_LEARN_AHEAD_MS = 20 * MINUTE_MS;

export const MAX_NEW_CARDS_PER_DAY = 12;
export const MAX_REVIEWS_PER_DAY = 9999;
export const PACE_HORIZON_OPTIONS: readonly PaceHorizonDays[] = [30, 60, 90] as const;
export const PACE_DEFAULT_HORIZON_DAYS: PaceHorizonDays = 30;
export const PACE_RESERVE_DAYS = 12;
export const PACE_MIN_NEW = 1;
export const PACE_MAX_NEW = MAX_NEW_CARDS_PER_DAY;
export const LEECH_THRESHOLD = 4;

export function normalizeHorizonDays(days: unknown): PaceHorizonDays {
  if (days === 30 || days === 60 || days === 90) return days;
  return PACE_DEFAULT_HORIZON_DAYS;
}

export function getReserveDaysForHorizon(horizonDays: PaceHorizonDays): number {
  if (horizonDays === 30) return 0;
  if (horizonDays === 60) return 6;
  return PACE_RESERVE_DAYS;
}

export function getMaxIntervalForHorizon(horizonDays: PaceHorizonDays): number {
  if (horizonDays === 30) return 10;
  if (horizonDays === 60) return 15;
  return 21;
}

export const DEFAULT_ANKI_CONFIG: AnkiConfig = {
  learningStepsMin: [1, 10],
  relearningStepsMin: [10],
  graduatingIntervalDays: 1,
  easyIntervalDays: 4,
  startingEase: 2.5,
  minEase: 1.3,
  hardIntervalMultiplier: 1.2,
  easyBonus: 1.3,
  lapseIntervalMultiplier: 0.5,
  newCardsPerDay: MAX_NEW_CARDS_PER_DAY,
  maxReviewsPerDay: MAX_REVIEWS_PER_DAY,
  adaptivePace: true,
  paceHorizonDays: PACE_DEFAULT_HORIZON_DAYS,
  paceTargetMs: 0,
  maxIntervalDays: getMaxIntervalForHorizon(PACE_DEFAULT_HORIZON_DAYS),
  strictClinicalGrading: true,
  extraNewDate: "",
  extraNewCount: 0,
};

export function normalizeAnkiConfig(raw?: Partial<AnkiConfig> | null): AnkiConfig {
  const merged = {
    ...DEFAULT_ANKI_CONFIG,
    ...(raw ?? {}),
  };
  const paceHorizonDays = normalizeHorizonDays(merged.paceHorizonDays);
  const rawNew = Number.isFinite(merged.newCardsPerDay)
    ? Math.floor(merged.newCardsPerDay)
    : MAX_NEW_CARDS_PER_DAY;
  const newCardsPerDay = Math.max(0, Math.min(MAX_NEW_CARDS_PER_DAY, rawNew));
  const defaultMaxIv = getMaxIntervalForHorizon(paceHorizonDays);
  const rawMaxIv =
    Number.isFinite(merged.maxIntervalDays) && merged.maxIntervalDays > 0
      ? Math.floor(merged.maxIntervalDays)
      : defaultMaxIv;
  const maxIntervalDays = Math.max(1, Math.min(defaultMaxIv, rawMaxIv));
  const extraNewCount = Number.isFinite(merged.extraNewCount) ? Math.max(0, Math.floor(merged.extraNewCount)) : 0;

  return {
    ...merged,
    paceHorizonDays,
    newCardsPerDay,
    maxReviewsPerDay: MAX_REVIEWS_PER_DAY,
    maxIntervalDays,
    strictClinicalGrading: merged.strictClinicalGrading !== false,
    extraNewCount,
  };
}

export function setPaceHorizon(
  config: AnkiConfig,
  horizonDays: PaceHorizonDays,
  nowMs = Date.now()
): AnkiConfig {
  const safeHorizon = normalizeHorizonDays(horizonDays);
  return normalizeAnkiConfig({
    ...config,
    adaptivePace: true,
    paceHorizonDays: safeHorizon,
    paceTargetMs: nowMs + safeHorizon * DAY_MS,
    maxIntervalDays: getMaxIntervalForHorizon(safeHorizon),
  });
}

export const STORAGE_STATES_KEY = "atp.abhidhamma.anki.cards.v1";
export const STORAGE_STATS_KEY = "atp.abhidhamma.anki.stats.v1";
export const STORAGE_CONFIG_KEY = "atp.abhidhamma.anki.config.v1";
export const STORAGE_MNEMONICS_KEY = "atp.abhidhamma.anki.mnemonics.v1";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function createInitialAnkiCardState(
  id: string,
  config: AnkiConfig = DEFAULT_ANKI_CONFIG
): AnkiCardState {
  return {
    id,
    phase: "new",
    step: 0,
    intervalDays: 0,
    lapsedIntervalDays: 1,
    easeFactor: config.startingEase,
    reps: 0,
    lapses: 0,
    dueAt: 0,
    lastReviewAt: 0,
  };
}

/**
 * Calendar day (YYYY-MM-DD) in the user's LOCAL timezone.
 * "Today" for streaks, daily new-card quotas and due-date comparison must roll over at local
 * midnight; using the UTC date shifted the rollover by up to 14h (e.g. 21:00 in UTC-3).
 */
export function localDayString(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Local calendar day preceding the one that contains `ms` (DST-safe: uses calendar arithmetic, not -24h). */
export function previousLocalDayString(ms: number): string {
  const d = new Date(ms);
  d.setDate(d.getDate() - 1);
  return localDayString(d.getTime());
}

export function createInitialAnkiStats(todayStr = localDayString(Date.now())): AnkiStats {
  return {
    totalReviewed: 0,
    reviewedToday: 0,
    correctToday: 0,
    newStudiedToday: 0,
    streak: 0,
    lastSessionDate: todayStr,
  };
}

export function loadAnkiCardStates(): Record<string, AnkiCardState> {
  try {
    const raw = localStorage.getItem(STORAGE_STATES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, AnkiCardState>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveAnkiCardStates(states: Record<string, AnkiCardState>): void {
  try {
    localStorage.setItem(STORAGE_STATES_KEY, JSON.stringify(states));
  } catch {
    // ignore storage quota errors
  }
}

export function loadAnkiStats(nowMs = Date.now()): AnkiStats {
  const today = localDayString(nowMs);
  const yesterday = previousLocalDayString(nowMs);
  try {
    const raw = localStorage.getItem(STORAGE_STATS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AnkiStats> | null;
      if (parsed && typeof parsed === "object") {
        if (parsed.lastSessionDate === today) {
          // Coalesce missing/corrupted counters so a partial payload can never yield NaN downstream.
          const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
          return {
            totalReviewed: num(parsed.totalReviewed),
            reviewedToday: num(parsed.reviewedToday),
            correctToday: num(parsed.correctToday),
            newStudiedToday: num(parsed.newStudiedToday),
            streak: num(parsed.streak),
            lastSessionDate: today,
          };
        }
      }
      if (!parsed || typeof parsed !== "object") return createInitialAnkiStats(today);
      return {
        totalReviewed: parsed.totalReviewed ?? 0,
        reviewedToday: 0,
        correctToday: 0,
        newStudiedToday: 0,
        streak: parsed.lastSessionDate === yesterday ? (parsed.streak ?? 0) : 0,
        lastSessionDate: today,
      };
    }
  } catch {
    // ignore
  }
  return createInitialAnkiStats(today);
}

export function saveAnkiStats(stats: AnkiStats): void {
  try {
    localStorage.setItem(STORAGE_STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore
  }
}

export function loadAnkiConfig(): AnkiConfig {
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AnkiConfig>;
      return normalizeAnkiConfig(parsed);
    }
  } catch {
    // ignore
  }
  return DEFAULT_ANKI_CONFIG;
}

export function saveAnkiConfig(config: AnkiConfig): void {
  try {
    localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(normalizeAnkiConfig(config)));
  } catch {
    // ignore
  }
}

export function loadMnemonicNotes(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_MNEMONICS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveMnemonicNote(cardId: string, note: string): Record<string, string> {
  const all = loadMnemonicNotes();
  const trimmed = note.trim();
  if (trimmed) all[cardId] = trimmed;
  else delete all[cardId];
  try {
    localStorage.setItem(STORAGE_MNEMONICS_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
  return all;
}

export function isRecitationCard(card: AbhidhammaCard): boolean {
  return card.axis === "recitation";
}

export function isLeech(state: AnkiCardState | undefined, threshold = LEECH_THRESHOLD): boolean {
  return state !== undefined && state.lapses >= threshold;
}

export function countLeeches(
  states: Readonly<Record<string, AnkiCardState>>,
  threshold = LEECH_THRESHOLD
): number {
  let n = 0;
  for (const st of Object.values(states)) {
    if (isLeech(st, threshold)) n++;
  }
  return n;
}

/** Silently initializes the target timestamp for automatic pacing on first session (idempotent). */
export function ensurePaceTarget(config: AnkiConfig, nowMs = Date.now()): AnkiConfig {
  const normalized = normalizeAnkiConfig(config);
  if (!normalized.adaptivePace || normalized.paceTargetMs > 0) return normalized;
  return { ...normalized, paceTargetMs: nowMs + normalized.paceHorizonDays * DAY_MS };
}

function toDayString(nowMs: number): string {
  return localDayString(nowMs);
}

/**
 * Determines whether a previously studied card is due for review now.
 * For cards in `review`, considers all cards scheduled for the current day as due (daily rollover),
 * ensuring no pending review remains hidden until late in the day.
 */
export function isReviewDue(state: AnkiCardState | undefined, nowMs = Date.now()): boolean {
  if (!state || state.phase === "new") return false;
  if (state.phase === "review") {
    return state.dueAt <= nowMs || toDayString(state.dueAt) <= toDayString(nowMs);
  }
  return state.dueAt <= nowMs;
}

/** Counts due cards in learning/review (daily workload meter). */
export function countDueCards(
  cards: readonly AbhidhammaCard[],
  states: Readonly<Record<string, AnkiCardState>>,
  nowMs = Date.now()
): number {
  let due = 0;
  for (const c of cards) {
    if (isReviewDue(states[c.id], nowMs)) due++;
  }
  return due;
}

/**
 * Computes the daily quota of new cards, strictly capped at a maximum of 12/day.
 * - In manual mode (or before target timestamp initialization): `config.newCardsPerDay` (≤ 12).
 * - In automatic mode (30, 60, or 90 days): distributes remaining new cards across remaining active days
 *   with a final consolidation reserve (0d in 30d, 6d in 60d, 12d in 90d), automatically throttled
 *   if there is an excessive backlog of due reviews.
 * Adds manually unlocked extra cards only for the current date, never exceeding 12/day.
 */
export function computeDailyNewQuota(
  cards: readonly AbhidhammaCard[],
  states: Readonly<Record<string, AnkiCardState>>,
  stats: AnkiStats,
  config: AnkiConfig,
  nowMs = Date.now()
): number {
  const safe = normalizeAnkiConfig(config);
  const extra = safe.extraNewDate === toDayString(nowMs) ? Math.max(0, safe.extraNewCount) : 0;
  if (!safe.adaptivePace || safe.paceTargetMs <= 0) {
    return Math.min(MAX_NEW_CARDS_PER_DAY, safe.newCardsPerDay + extra);
  }

  let remaining = 0;
  for (const c of cards) {
    const st = states[c.id];
    if (!st || st.phase === "new") remaining++;
  }
  if (remaining === 0) return 0;

  const reserveDays = getReserveDaysForHorizon(safe.paceHorizonDays);
  const msLeft = safe.paceTargetMs - reserveDays * DAY_MS - nowMs;
  let base: number;
  if (msLeft <= 0) {
    const totalDaysLeft = Math.max(1, Math.ceil((safe.paceTargetMs - nowMs) / DAY_MS));
    base = Math.ceil((remaining + stats.newStudiedToday) / totalDaysLeft);
  } else {
    const daysLeft = Math.max(1, Math.ceil(msLeft / DAY_MS));
    base = Math.ceil((remaining + stats.newStudiedToday) / daysLeft);
  }
  base = base > 0 ? Math.min(PACE_MAX_NEW, Math.max(PACE_MIN_NEW, base)) : 0;

  const due = countDueCards(cards, states, nowMs);
  if (due >= 300) base = Math.ceil(base * 0.4);
  else if (due >= 200) base = Math.ceil(base * 0.6);
  else if (due >= 120) base = Math.ceil(base * 0.8);

  return Math.min(MAX_NEW_CARDS_PER_DAY, base + extra);
}

/** Real-time summary of the structured track (30, 60, or 90 days) across the entire deck. */
export function computePlan90Summary(
  cards: readonly AbhidhammaCard[],
  states: Readonly<Record<string, AnkiCardState>>,
  stats: AnkiStats,
  config: AnkiConfig,
  nowMs = Date.now()
): PacePlanSummary {
  const effective = ensurePaceTarget({ ...config, adaptivePace: true }, nowMs);
  const totalDays = effective.paceHorizonDays;
  const reserveDays = getReserveDaysForHorizon(totalDays);
  const maxIntervalDays = effective.maxIntervalDays;
  const startMs = effective.paceTargetMs - totalDays * DAY_MS;
  const elapsedDays = Math.floor(Math.max(0, nowMs - startMs) / DAY_MS);
  const currentDay = Math.min(totalDays, elapsedDays + 1);
  const daysRemaining = Math.max(0, Math.ceil((effective.paceTargetMs - nowMs) / DAY_MS));

  let memorizedCards = 0;
  let remainingNewCards = 0;
  let dueNowCount = 0;
  for (const c of cards) {
    const st = states[c.id];
    if (!st || st.phase === "new") {
      remainingNewCards++;
    } else {
      if (isCardMemorized(st)) memorizedCards++;
      if (isReviewDue(st, nowMs)) dueNowCount++;
    }
  }

  const isConsolidationPhase = remainingNewCards === 0 || (reserveDays > 0 && daysRemaining <= reserveDays);
  const dailyNewTarget = computeDailyNewQuota(cards, states, stats, effective, nowMs);
  const newRemainingToday = Math.max(0, Math.min(remainingNewCards, dailyNewTarget - stats.newStudiedToday));
  const progressPct = cards.length > 0 ? Math.round((memorizedCards / cards.length) * 100) : 100;

  return {
    currentDay,
    totalDays,
    reserveDays,
    maxIntervalDays,
    daysRemaining,
    isConsolidationPhase,
    totalCards: cards.length,
    memorizedCards,
    remainingNewCards,
    dailyNewTarget,
    newRemainingToday,
    dueNowCount,
    progressPct,
  };
}

export const computePacePlanSummary = computePlan90Summary;

/** Interleaves reviews across chapters (round-robin), preserving internal due-date ordering. */
export function interleaveByChapter<T extends { chapter: number }>(items: readonly T[]): T[] {
  const buckets = new Map<number, T[]>();
  for (const it of items) {
    const arr = buckets.get(it.chapter);
    if (arr) arr.push(it);
    else buckets.set(it.chapter, [it]);
  }
  const lists = [...buckets.keys()].sort((a, b) => a - b).map((k) => buckets.get(k)!);
  const out: T[] = [];
  for (let i = 0; out.length < items.length; i++) {
    for (const l of lists) {
      if (i < l.length) out.push(l[i]!);
    }
  }
  return out;
}

/**
 * Generates the 3-stage progressive cloze for verbatim Pāli recitation:
 * - Stage 1: masks content keywords (≥ 5 letters, alternating), preserving anchor words.
 * - Stage 2: displays only the initial letter of each word (preserving punctuation and `/`).
 * - Stage 3: blank (only the opening cue and total word count).
 */
export function buildProgressiveCloze(paliText: string, stage: 1 | 2 | 3): string {
  const tokens = paliText.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return "";

  if (stage === 3) {
    const nonSlash = tokens.filter((t) => t !== "/");
    const cueLen = Math.min(2, Math.max(1, nonSlash.length - 1));
    const cue = nonSlash.slice(0, cueLen).join(" ").replace(/[.,;:?!]+$/, "");
    return `${cue} … [${nonSlash.length}]`;
  }

  if (stage === 2) {
    return tokens
      .map((tok) => {
        if (tok === "/") return "/";
        const m = /^([^A-Za-zĀĪŪṄÑṬḌṆḶṂāīūṅñṭḍṇḷṃ]*)([A-Za-zĀĪŪṄÑṬḌṆḶṂāīūṅñṭḍṇḷṃ])([A-Za-zĀĪŪṄÑṬḌṆḶṂāīūṅñṭḍṇḷṃ-]*)([^A-Za-zĀĪŪṄÑṬḌṆḶṂāīūṅñṭḍṇḷṃ]*)$/.exec(
          tok
        );
        if (!m) return tok;
        const [, pre, first, rest, post] = m;
        return rest && rest.length > 0 ? `${pre}${first}…${post}` : tok;
      })
      .join(" ");
  }

  // Stage 1: mask content words (≥ 5 characters), keeping the 1st word and short connectors
  let masked = 0;
  const out = tokens.map((tok, idx) => {
    if (tok === "/" || idx === 0) return tok;
    const stripped = tok.replace(/[^A-Za-zĀĪŪṄÑṬḌṆḶṂāīūṅñṭḍṇḷṃ]/g, "");
    if (stripped.length >= 5 && idx % 2 === 1) {
      masked++;
      const trail = tok.match(/[.,;:?!]+$/)?.[0] ?? "";
      return `_____${trail}`;
    }
    return tok;
  });
  // Ensure at least 1 blank even in very short phrases
  if (masked === 0 && tokens.length > 1) {
    const lastIdx = tokens.length - 1;
    const trail = tokens[lastIdx]!.match(/[.,;:?!]+$/)?.[0] ?? "";
    out[lastIdx] = `_____${trail}`;
  }
  return out.join(" ");
}

/** Determines the automatic progressive cloze stage from consolidated repetitions. */
export function defaultClozeStage(state: AnkiCardState | undefined): 1 | 2 | 3 {
  const reps = state?.reps ?? 0;
  if (reps <= 0) return 1;
  if (reps === 1) return 2;
  return 3;
}

/**
 * Anki SM-2 scheduling engine:
 * - `new` / `learning`: intra-session steps in minutes; `Easy` graduates immediately (4d);
 *   `Good` advances steps and graduates on completion (1d); `Hard` repeats / averages the first two steps;
 *   `Again` resets to step 0 (1 min).
 * - `review`: `Again` triggers a lapse (lapses++, ease -0.20, reduced interval entering relearning);
 *   `Hard` multiplies by 1.2 and reduces ease by 0.15; `Good` multiplies by easeFactor;
 *   `Easy` multiplies by easeFactor * 1.3 and increases ease by 0.15.
 * - `relearning`: relearning steps; upon graduation returns to `review` with `lapsedIntervalDays`.
 */
export function scheduleAnkiCard(
  prev: AnkiCardState,
  rating: AnkiRating,
  nowMs = Date.now(),
  config: AnkiConfig = DEFAULT_ANKI_CONFIG
): AnkiCardState {
  const safeCfg = normalizeAnkiConfig(config);
  const steps = safeCfg.learningStepsMin.length > 0 ? safeCfg.learningStepsMin : [1, 10];
  const relearnSteps = safeCfg.relearningStepsMin.length > 0 ? safeCfg.relearningStepsMin : [10];
  const capInterval = (days: number): number => Math.max(1, Math.min(safeCfg.maxIntervalDays, days));

  if (prev.phase === "new" || prev.phase === "learning") {
    const currentStep = Math.max(0, Math.min(prev.step, steps.length - 1));
    const step0Min = steps[0] ?? 1;
    const stepCurrMin = steps[currentStep] ?? step0Min;

    if (rating === 1) {
      return {
        ...prev,
        phase: "learning",
        step: 0,
        intervalDays: 0,
        dueAt: nowMs + step0Min * MINUTE_MS,
        lastReviewAt: nowMs,
      };
    }

    if (rating === 2) {
      const hardMin =
        currentStep === 0 && steps.length >= 2
          ? Math.max(1, Math.round((step0Min + (steps[1] ?? 10)) / 2))
          : stepCurrMin;
      return {
        ...prev,
        phase: "learning",
        step: currentStep,
        intervalDays: 0,
        dueAt: nowMs + hardMin * MINUTE_MS,
        lastReviewAt: nowMs,
      };
    }

    if (rating === 3) {
      const nextStep = prev.phase === "new" ? 1 : currentStep + 1;
      if (nextStep >= steps.length) {
        const days = capInterval(safeCfg.graduatingIntervalDays);
        return {
          ...prev,
          phase: "review",
          step: 0,
          intervalDays: days,
          reps: prev.reps + 1,
          dueAt: nowMs + days * DAY_MS,
          lastReviewAt: nowMs,
        };
      }
      const nextMin = steps[nextStep] ?? 10;
      return {
        ...prev,
        phase: "learning",
        step: nextStep,
        intervalDays: 0,
        dueAt: nowMs + nextMin * MINUTE_MS,
        lastReviewAt: nowMs,
      };
    }

    // rating === 4 (Easy)
    const easyDays = capInterval(safeCfg.easyIntervalDays);
    return {
      ...prev,
      phase: "review",
      step: 0,
      intervalDays: easyDays,
      reps: prev.reps + 1,
      dueAt: nowMs + easyDays * DAY_MS,
      lastReviewAt: nowMs,
    };
  }

  if (prev.phase === "review") {
    const baseInterval = Math.max(1, prev.intervalDays);

    if (rating === 1) {
      const nextEase = Math.max(safeCfg.minEase, round2(prev.easeFactor - 0.2));
      const nextLapsedDays = capInterval(Math.round(baseInterval * safeCfg.lapseIntervalMultiplier));
      const relearnMin = relearnSteps[0] ?? 10;
      return {
        ...prev,
        phase: "relearning",
        step: 0,
        intervalDays: 0,
        lapsedIntervalDays: nextLapsedDays,
        easeFactor: nextEase,
        lapses: prev.lapses + 1,
        dueAt: nowMs + relearnMin * MINUTE_MS,
        lastReviewAt: nowMs,
      };
    }

    // Early review (due on a future day): reinforces memory proportionally to elapsed time
    // without artificially inflating the SM-2 interval.
    if (
      toDayString(prev.dueAt) > toDayString(nowMs) &&
      prev.dueAt > nowMs &&
      prev.lastReviewAt > 0 &&
      prev.dueAt > prev.lastReviewAt
    ) {
      const elapsedRatio = Math.max(0, Math.min(1, (nowMs - prev.lastReviewAt) / (prev.dueAt - prev.lastReviewAt)));
      if (rating === 2) {
        const nextEase = Math.max(safeCfg.minEase, round2(prev.easeFactor - 0.05));
        const cappedBase = capInterval(baseInterval);
        return {
          ...prev,
          easeFactor: nextEase,
          reps: prev.reps + 1,
          dueAt: Math.max(prev.dueAt, nowMs + cappedBase * DAY_MS),
          lastReviewAt: nowMs,
        };
      }
      const fullNext =
        rating === 4
          ? capInterval(Math.max(baseInterval + 2, Math.round(baseInterval * round2(prev.easeFactor + 0.15) * safeCfg.easyBonus)))
          : capInterval(Math.max(baseInterval + 1, Math.round(baseInterval * prev.easeFactor)));
      const nextDays = capInterval(Math.max(baseInterval, Math.round(baseInterval + (fullNext - baseInterval) * elapsedRatio)));
      const nextEase = rating === 4 ? round2(prev.easeFactor + 0.05 * elapsedRatio) : prev.easeFactor;
      return {
        ...prev,
        intervalDays: nextDays,
        easeFactor: nextEase,
        reps: prev.reps + 1,
        dueAt: Math.max(prev.dueAt, nowMs + nextDays * DAY_MS),
        lastReviewAt: nowMs,
      };
    }

    if (rating === 2) {
      const nextEase = Math.max(safeCfg.minEase, round2(prev.easeFactor - 0.15));
      const nextDays = capInterval(Math.max(baseInterval + 1, Math.round(baseInterval * safeCfg.hardIntervalMultiplier)));
      return {
        ...prev,
        phase: "review",
        step: 0,
        intervalDays: nextDays,
        easeFactor: nextEase,
        reps: prev.reps + 1,
        dueAt: nowMs + nextDays * DAY_MS,
        lastReviewAt: nowMs,
      };
    }

    if (rating === 3) {
      const nextDays = capInterval(Math.max(baseInterval + 1, Math.round(baseInterval * prev.easeFactor)));
      return {
        ...prev,
        phase: "review",
        step: 0,
        intervalDays: nextDays,
        reps: prev.reps + 1,
        dueAt: nowMs + nextDays * DAY_MS,
        lastReviewAt: nowMs,
      };
    }

    // rating === 4 (Easy): interval uses OLD ease factor (Anki SM-2 spec); ease is updated after
    const nextEase = round2(prev.easeFactor + 0.15);
    const nextDays = capInterval(
      Math.max(
        baseInterval + 2,
        Math.round(baseInterval * prev.easeFactor * safeCfg.easyBonus)
      )
    );
    return {
      ...prev,
      phase: "review",
      step: 0,
      intervalDays: nextDays,
      easeFactor: nextEase,
      reps: prev.reps + 1,
      dueAt: nowMs + nextDays * DAY_MS,
      lastReviewAt: nowMs,
    };
  }

  // phase === "relearning"
  const currentStep = Math.max(0, Math.min(prev.step, relearnSteps.length - 1));
  const step0Min = relearnSteps[0] ?? 10;
  const stepCurrMin = relearnSteps[currentStep] ?? step0Min;

  if (rating === 1) {
    return {
      ...prev,
      phase: "relearning",
      step: 0,
      intervalDays: 0,
      dueAt: nowMs + step0Min * MINUTE_MS,
      lastReviewAt: nowMs,
    };
  }

  if (rating === 2) {
    const hardMin = Math.max(stepCurrMin + 1, Math.round(stepCurrMin * 1.5));
    return {
      ...prev,
      phase: "relearning",
      step: currentStep,
      intervalDays: 0,
      dueAt: nowMs + hardMin * MINUTE_MS,
      lastReviewAt: nowMs,
    };
  }

  if (rating === 3) {
    const nextStep = currentStep + 1;
    if (nextStep >= relearnSteps.length) {
      const days = capInterval(prev.lapsedIntervalDays);
      return {
        ...prev,
        phase: "review",
        step: 0,
        intervalDays: days,
        reps: prev.reps + 1,
        dueAt: nowMs + days * DAY_MS,
        lastReviewAt: nowMs,
      };
    }
    const nextMin = relearnSteps[nextStep] ?? 10;
    return {
      ...prev,
      phase: "relearning",
      step: nextStep,
      intervalDays: 0,
      dueAt: nowMs + nextMin * MINUTE_MS,
      lastReviewAt: nowMs,
    };
  }

  // rating === 4 (Easy)
  const easyDays = capInterval(Math.max(4, prev.lapsedIntervalDays + 1));
  return {
    ...prev,
    phase: "review",
    step: 0,
    intervalDays: easyDays,
    reps: prev.reps + 1,
    dueAt: nowMs + easyDays * DAY_MS,
    lastReviewAt: nowMs,
  };
}

export function formatIntervalDuration(deltaMs: number, lang: Lang): string {
  const safeMs = Math.max(MINUTE_MS, deltaMs);
  const mins = Math.round(safeMs / MINUTE_MS);
  if (mins < 60) {
    return `${mins} min`;
  }
  const hours = Math.round(safeMs / (60 * MINUTE_MS));
  if (hours < 24) {
    return `${hours} h`;
  }
  const days = Math.round(safeMs / DAY_MS);
  if (days < 30) {
    return `${days} d`;
  }
  if (days < 365) {
    const months = Math.round((days / 30) * 10) / 10;
    return `${months} ${lang === "pt" ? "m" : lang === "es" ? (months === 1 ? "mes" : "meses") : "mo"}`;
  }
  const years = Math.round((days / 365) * 10) / 10;
  return `${years} ${lang === "pt" || lang === "es" ? "a" : "y"}`;
}

export function previewAnkiIntervals(
  state: AnkiCardState,
  lang: Lang,
  nowMs = Date.now(),
  config: AnkiConfig = DEFAULT_ANKI_CONFIG
): Record<AnkiRating, string> {
  return {
    1: formatIntervalDuration(scheduleAnkiCard(state, 1, nowMs, config).dueAt - nowMs, lang),
    2: formatIntervalDuration(scheduleAnkiCard(state, 2, nowMs, config).dueAt - nowMs, lang),
    3: formatIntervalDuration(scheduleAnkiCard(state, 3, nowMs, config).dueAt - nowMs, lang),
    4: formatIntervalDuration(scheduleAnkiCard(state, 4, nowMs, config).dueAt - nowMs, lang),
  };
}

// ── Conditional Progression & Brick-to-House Unlocking ──────────────────────

/**
 * A card is empirically memorized/consolidated when it has graduated to the `review` phase
 * (i.e., completed the initial learning cycle and has no pending lapse in `relearning`).
 */
export function isCardMemorized(state: AnkiCardState | undefined): boolean {
  return state !== undefined && state.phase === "review";
}

export function computeAllChapterProgress(
  chapters: readonly AbhidhammaChapterMeta[],
  cards: readonly AbhidhammaCard[],
  states: Readonly<Record<string, AnkiCardState>>,
  nowMs = Date.now()
): Map<number, ChapterProgress> {
  const byChapter = new Map<number, AbhidhammaCard[]>();
  for (const ch of chapters) {
    byChapter.set(ch.chapter, []);
  }
  for (const card of cards) {
    const arr = byChapter.get(card.chapter);
    if (arr) arr.push(card);
    else byChapter.set(card.chapter, [card]);
  }

  const ordered = [...chapters].sort((a, b) => a.chapter - b.chapter);
  const result = new Map<number, ChapterProgress>();

  for (let i = 0; i < ordered.length; i++) {
    const meta = ordered[i]!;
    const chCards = byChapter.get(meta.chapter)!; // every listed chapter was registered above

    let atomTotal = 0;
    let atomMemorized = 0;
    let structureTotal = 0;
    let structureMemorized = 0;
    let houseTotal = 0;
    let houseMemorized = 0;
    let recitationTotal = 0;
    let recitationMemorized = 0;
    let leechCount = 0;

    for (const c of chCards) {
      const st = states[c.id];
      const mem = isCardMemorized(st);
      if (isLeech(st)) leechCount++;
      if (isRecitationCard(c)) {
        recitationTotal++;
        if (mem) recitationMemorized++;
        continue;
      }
      if (c.tier === "atom") {
        atomTotal++;
        if (mem) atomMemorized++;
      } else if (c.tier === "structure") {
        structureTotal++;
        if (mem) structureMemorized++;
      } else {
        houseTotal++;
        if (mem) houseMemorized++;
      }
    }

    const totalCards = chCards.length;
    const totalMemorized = atomMemorized + structureMemorized + houseMemorized + recitationMemorized;
    const atomMasteryPct = atomTotal > 0 ? Math.round((atomMemorized / atomTotal) * 100) : 100;
    const totalMasteryPct = totalCards > 0 ? Math.round((totalMemorized / totalCards) * 100) : 100;

    let unlocked = true;
    let lockedRemainingPrevAtoms = 0;
    if (i > 0) {
      const prevMeta = ordered[i - 1]!;
      // The previous chapter was computed on the previous iteration.
      const prevProgress = result.get(prevMeta.chapter)!;
      const requiredAtoms = Math.ceil((prevProgress.atomTotal * meta.unlockPrevAtomPct) / 100);
      unlocked = prevProgress.unlocked && prevProgress.atomMemorized >= requiredAtoms;
      lockedRemainingPrevAtoms = Math.max(0, requiredAtoms - prevProgress.atomMemorized);
    }

    const houseUnlocked = unlocked && atomMasteryPct >= meta.houseUnlockAtomPct;

    let newAvailableCount = 0;
    let learningDueCount = 0;
    let reviewDueCount = 0;

    if (unlocked) {
      for (const c of chCards) {
        const st = states[c.id];
        if (!st || st.phase === "new") {
          if (isCardUnlocked(c, chCards, meta, states, unlocked)) {
            newAvailableCount++;
          }
        } else if (st.phase === "learning" || st.phase === "relearning") {
          if (st.dueAt <= nowMs) {
            learningDueCount++;
          }
        } else if (st.phase === "review") {
          if (isReviewDue(st, nowMs)) {
            reviewDueCount++;
          }
        }
      }
    }

    result.set(meta.chapter, {
      chapter: meta.chapter,
      unlocked,
      totalCards,
      atomTotal,
      atomMemorized,
      atomMasteryPct,
      structureTotal,
      structureMemorized,
      houseTotal,
      houseMemorized,
      houseUnlocked,
      recitationTotal,
      recitationMemorized,
      leechCount,
      totalMemorized,
      totalMasteryPct,
      newAvailableCount,
      learningDueCount,
      reviewDueCount,
      lockedRemainingPrevAtoms,
    });
  }

  return result;
}

export function isCardUnlocked(
  card: AbhidhammaCard,
  chapterCards: readonly AbhidhammaCard[],
  chapterMeta: AbhidhammaChapterMeta,
  states: Readonly<Record<string, AnkiCardState>>,
  chapterIsUnlocked: boolean
): boolean {
  if (!chapterIsUnlocked) return false;

  // 1. Explicit DAG prerequisite cards must all be empirically consolidated in `review`
  for (const reqId of card.requires) {
    if (!isCardMemorized(states[reqId])) {
      return false;
    }
  }

  // 2. Cumulative "Bricks -> House" empirical gate within the chapter
  if (card.tier === "atom" || isRecitationCard(card)) return true;

  let atomTotal = 0;
  let atomMemorized = 0;
  for (const c of chapterCards) {
    if (!isRecitationCard(c) && c.tier === "atom") {
      atomTotal++;
      if (isCardMemorized(states[c.id])) atomMemorized++;
    }
  }
  if (atomTotal === 0) return true;
  const pct = Math.round((atomMemorized / atomTotal) * 100);

  if (card.tier === "house") {
    return pct >= chapterMeta.houseUnlockAtomPct;
  }

  // `structure` requires at least 25% of chapter atoms memorized (or no atoms) plus explicit `requires`
  return pct >= 25;
}

export interface StudyQueueResult {
  readonly dueLearning: readonly AbhidhammaCard[];
  readonly dueReview: readonly AbhidhammaCard[];
  readonly newUnlocked: readonly AbhidhammaCard[];
  readonly learnAhead: readonly AbhidhammaCard[];
  readonly queue: readonly AbhidhammaCard[];
}

const TIER_ORDER: Record<AbhidhammaCard["tier"], number> = {
  atom: 0,
  structure: 1,
  house: 2,
};

/**
 * Builds the Anki study queue respecting:
 * 1) Due `learning`/`relearning` cards (dueAt <= nowMs)
 * 2) Due `review` cards (dueAt <= nowMs)
 * 3) Unlocked new cards (atoms/bricks -> structures -> house), capped by the daily quota
 * 4) Learn-ahead for in-progress learning cards within the session window if nothing else is due
 */
export function buildStudyQueue(
  chapters: readonly AbhidhammaChapterMeta[],
  cards: readonly AbhidhammaCard[],
  states: Readonly<Record<string, AnkiCardState>>,
  stats: AnkiStats,
  config: AnkiConfig = DEFAULT_ANKI_CONFIG,
  scopeChapter: number | null = null,
  nowMs = Date.now(),
  filterMode: StudyFilterMode = "all"
): StudyQueueResult {
  const progressMap = computeAllChapterProgress(chapters, cards, states, nowMs);
  const metaByChapter = new Map(chapters.map((m) => [m.chapter, m]));
  const cardsByChapter = new Map<number, AbhidhammaCard[]>();
  for (const c of cards) {
    const arr = cardsByChapter.get(c.chapter);
    if (arr) arr.push(c);
    else cardsByChapter.set(c.chapter, [c]);
  }

  let scopedCards =
    scopeChapter === null ? cards : cards.filter((c) => c.chapter === scopeChapter);

  if (filterMode === "concepts") {
    scopedCards = scopedCards.filter((c) => !isRecitationCard(c));
  } else if (filterMode === "recitation") {
    scopedCards = scopedCards.filter(isRecitationCard);
  } else if (filterMode === "leeches") {
    scopedCards = scopedCards.filter((c) => isLeech(states[c.id]));
  }

  const dueLearning: { card: AbhidhammaCard; dueAt: number }[] = [];
  const learnAhead: { card: AbhidhammaCard; dueAt: number }[] = [];
  const dueReview: { card: AbhidhammaCard; dueAt: number }[] = [];
  const newUnlocked: AbhidhammaCard[] = [];

  for (const card of scopedCards) {
    // A card whose chapter is not in the list has no progress entry and is skipped.
    const prog = progressMap.get(card.chapter);
    if (!prog?.unlocked) continue;
    const meta = metaByChapter.get(card.chapter)!;
    const chCards = cardsByChapter.get(card.chapter)!;

    const st = states[card.id];
    if (filterMode === "leeches") {
      // In leeches mode, allow immediate review even if not yet due
      dueReview.push({ card, dueAt: st?.dueAt ?? nowMs });
      continue;
    }

    if (!st || st.phase === "new") {
      if (isCardUnlocked(card, chCards, meta, states, prog.unlocked)) {
        newUnlocked.push(card);
      }
    } else if (st.phase === "learning" || st.phase === "relearning") {
      if (st.dueAt <= nowMs) {
        dueLearning.push({ card, dueAt: st.dueAt });
      } else if (st.dueAt <= nowMs + DEFAULT_LEARN_AHEAD_MS) {
        learnAhead.push({ card, dueAt: st.dueAt });
      }
    } else if (st.phase === "review") {
      if (isReviewDue(st, nowMs)) {
        dueReview.push({ card, dueAt: st.dueAt });
      }
    }
  }

  dueLearning.sort((a, b) => a.dueAt - b.dueAt);
  learnAhead.sort((a, b) => a.dueAt - b.dueAt);
  dueReview.sort((a, b) => a.dueAt - b.dueAt);
  newUnlocked.sort((a, b) => {
    if (a.chapter !== b.chapter) return a.chapter - b.chapter;
    const recA = isRecitationCard(a) ? 1 : 0;
    const recB = isRecitationCard(b) ? 1 : 0;
    if (recA !== recB) return recA - recB;
    return TIER_ORDER[a.tier] - TIER_ORDER[b.tier];
  });

  const dailyQuota = computeDailyNewQuota(cards, states, stats, config, nowMs);
  const remainingNewQuota = Math.max(0, Math.min(MAX_NEW_CARDS_PER_DAY, dailyQuota) - stats.newStudiedToday);
  const cappedNew = newUnlocked.slice(0, remainingNewQuota);

  const learningCards = dueLearning.map((x) => x.card);
  const reviewCards = interleaveByChapter(dueReview.map((x) => x.card)).slice(0, MAX_REVIEWS_PER_DAY);
  const aheadCards = learnAhead.map((x) => x.card);

  const queue: AbhidhammaCard[] = [...learningCards, ...reviewCards, ...cappedNew];
  if (queue.length === 0 && aheadCards.length > 0) {
    queue.push(...aheadCards);
  }

  return {
    dueLearning: learningCards,
    dueReview: reviewCards,
    newUnlocked: cappedNew,
    learnAhead: aheadCards,
    queue,
  };
}

/**
 * Selects previously studied cards for maximum/early review (without artificial cap by default),
 * prioritizing the most fragile cards (lowest ease / most lapses) and closest to due date, interleaved by chapter.
 */
export function buildEarlyReviewQueue(
  chapters: readonly AbhidhammaChapterMeta[],
  cards: readonly AbhidhammaCard[],
  states: Readonly<Record<string, AnkiCardState>>,
  scopeChapter: number | null = null,
  limit = MAX_REVIEWS_PER_DAY,
  nowMs = Date.now()
): AbhidhammaCard[] {
  const progressMap = computeAllChapterProgress(chapters, cards, states, nowMs);
  const scoped = scopeChapter === null ? cards : cards.filter((c) => c.chapter === scopeChapter);

  const candidates: { card: AbhidhammaCard; score: number; dueAt: number }[] = [];
  for (const card of scoped) {
    const prog = progressMap.get(card.chapter);
    if (!prog || !prog.unlocked) continue;
    const st = states[card.id];
    if (!st || st.phase === "new") continue;
    // Priority: pending learning/relearning first, then fragile cards and cards closest to due date
    const daysUntilDue = Math.max(0, (st.dueAt - nowMs) / DAY_MS);
    const fragility = (3 - st.easeFactor) * 4 + st.lapses * 2;
    const score = (st.phase === "review" ? 10 : 0) + daysUntilDue - fragility;
    candidates.push({ card, score, dueAt: st.dueAt });
  }

  candidates.sort((a, b) => a.score - b.score || a.dueAt - b.dueAt);
  return interleaveByChapter(candidates.slice(0, Math.max(1, limit)).map((x) => x.card));
}

/**
 * Computes an extra batch after today's dose, strictly respecting the maximum cap of 12 new cards/day
 * and unlocking MAXIMUM reviews (all previously studied cards in scope) for full retention.
 */
export function computeProportionalExtraBatch(
  chapters: readonly AbhidhammaChapterMeta[],
  cards: readonly AbhidhammaCard[],
  states: Readonly<Record<string, AnkiCardState>>,
  scopeChapter: number | null = null,
  nowMs = Date.now(),
  stats?: AnkiStats
): { readonly extraNew: number; readonly earlyReviews: number; readonly hasMoreNew: boolean; readonly hasReviewable: boolean } {
  const progressMap = computeAllChapterProgress(chapters, cards, states, nowMs);
  const metaByChapter = new Map(chapters.map((m) => [m.chapter, m]));
  const cardsByChapter = new Map<number, AbhidhammaCard[]>();
  for (const c of cards) {
    const arr = cardsByChapter.get(c.chapter);
    if (arr) arr.push(c);
    else cardsByChapter.set(c.chapter, [c]);
  }
  const scoped = scopeChapter === null ? cards : cards.filter((c) => c.chapter === scopeChapter);

  let unlockedNew = 0;
  let studied = 0;
  let fragile = 0;
  for (const card of scoped) {
    // A card whose chapter is not in the list has no progress entry and is skipped.
    const prog = progressMap.get(card.chapter);
    if (!prog?.unlocked) continue;
    const meta = metaByChapter.get(card.chapter)!;
    const chCards = cardsByChapter.get(card.chapter)!;
    const st = states[card.id];
    if (!st || st.phase === "new") {
      if (isCardUnlocked(card, chCards, meta, states, prog.unlocked)) unlockedNew++;
    } else {
      studied++;
      if (st.lapses >= 2 || st.easeFactor < 2.1 || st.phase !== "review") fragile++;
    }
  }

  // Strictly respects the maximum cap of 12 new cards/day; the remainder is 100% maximum review.
  const remainingCapToday = Math.max(0, MAX_NEW_CARDS_PER_DAY - (stats?.newStudiedToday ?? 0));
  const extraNew =
    unlockedNew === 0 || remainingCapToday === 0
      ? 0
      : Math.min(unlockedNew, remainingCapToday, fragile >= 20 ? 3 : 6);
  const earlyReviews = Math.min(studied, MAX_REVIEWS_PER_DAY);

  return {
    extraNew,
    earlyReviews,
    hasMoreNew: unlockedNew > 0 && remainingCapToday > 0,
    hasReviewable: studied > 0,
  };
}
