/**
 * Anki-style flashcards over the full Abhidhammāvatāra verse text (vv. 1–1416).
 *
 * Reuses the same SM-2 scheduler as the Abhidhamma Anki deck (`abhidhamma-srs/scheduler`):
 * learning steps, graduating intervals, ease factors and the daily new-card cap.
 * Only the deck (what the cards are) and its storage key are specific to this work.
 *
 * Ordering: chapters in textual order (prologue first); inside each chapter, cards go from
 * the easiest to the hardest verse. Difficulty is measured by the Pāli itself: the number
 * of words first, then the number of letters, then the verse number as a stable tie-breaker.
 */
import {
  DEFAULT_ANKI_CONFIG,
  DEFAULT_LEARN_AHEAD_MS,
  createInitialAnkiCardState,
  isCardMemorized,
  localDayString,
  normalizeAnkiConfig,
  scheduleAnkiCard,
} from "../abhidhamma-srs/scheduler.js";
import type { AnkiCardState, AnkiConfig, AnkiRating } from "../abhidhamma-srs/types.js";
import type { VerseItem } from "./verse-quest-types.js";
import type { AvataraLang } from "./types.js";

export const AVATARA_ANKI_STORAGE_KEY = "abhidhammavatara.anki.v1";

export interface AvataraAnkiCard {
  /** Stable id: `avk-<verse number>`. */
  readonly id: string;
  readonly n: number;
  readonly chapter: number;
  readonly lines: readonly string[];
  readonly tr: VerseItem["tr"];
  readonly words: number;
  readonly letters: number;
}

/** A key-word hint shown on a verse card: one strategic Pāli word and its gloss in each UI language. */
export interface AvataraAnkiHint {
  readonly word: string;
  readonly gloss: Readonly<Record<AvataraLang, string>>;
}

export interface AvataraAnkiDeck {
  /** Every card in study order: chapter by chapter, easiest to hardest inside each chapter. */
  readonly cards: readonly AvataraAnkiCard[];
  readonly byChapter: ReadonlyMap<number, readonly AvataraAnkiCard[]>;
  /** Chapter numbers in textual order (0 = prologue). */
  readonly chapters: readonly number[];
  readonly byId: ReadonlyMap<string, AvataraAnkiCard>;
}

export interface AvataraAnkiState {
  readonly version: 1;
  readonly config: AnkiConfig;
  /** Only cards that have been rated at least once; absent ids are still new. */
  readonly cards: Readonly<Record<string, AnkiCardState>>;
  /** Local day (YYYY-MM-DD) that `newToday` refers to. */
  readonly newDay: string;
  /** New cards started on `newDay` (drives the daily new-card cap). */
  readonly newToday: number;
}

const WORD_RE = /[\p{L}\p{M}]+/gu;

export function paliDifficulty(lines: readonly string[]): { words: number; letters: number } {
  const words = lines.join(" ").match(WORD_RE) ?? [];
  let letters = 0;
  for (const w of words) letters += [...w].length;
  return { words: words.length, letters };
}

function compareDifficulty(a: AvataraAnkiCard, b: AvataraAnkiCard): number {
  return a.words - b.words || a.letters - b.letters || a.n - b.n;
}

export function buildAvataraAnkiDeck(verses: readonly VerseItem[]): AvataraAnkiDeck {
  const groups = new Map<number, AvataraAnkiCard[]>();
  const byId = new Map<string, AvataraAnkiCard>();
  for (const v of verses) {
    const { words, letters } = paliDifficulty(v.lines);
    const card: AvataraAnkiCard = {
      id: `avk-${v.n}`,
      n: v.n,
      chapter: v.chapter,
      lines: v.lines,
      tr: v.tr,
      words,
      letters,
    };
    const group = groups.get(v.chapter) ?? [];
    group.push(card);
    groups.set(v.chapter, group);
    byId.set(card.id, card);
  }
  const chapters = [...groups.keys()].sort((a, b) => a - b);
  const byChapter = new Map<number, readonly AvataraAnkiCard[]>();
  const cards: AvataraAnkiCard[] = [];
  for (const ch of chapters) {
    const sorted = groups.get(ch)!.slice().sort(compareDifficulty); // chapters come from the map's own keys
    byChapter.set(ch, sorted);
    cards.push(...sorted);
  }
  return { cards, byChapter, chapters, byId };
}

const HINT_LANGS: readonly AvataraLang[] = ["pt", "en", "es"];

/**
 * Tolerant reader for data/srs/abhidhammavatara_hints.json. Malformed entries are skipped so one bad
 * verse never blocks the others; returns null only when the file is not the expected shape at all.
 */
export function parseVerseHints(raw: unknown): ReadonlyMap<number, readonly AvataraAnkiHint[]> | null {
  if (!isRecord(raw) || !Array.isArray(raw.verses)) return null;
  const out = new Map<number, readonly AvataraAnkiHint[]>();
  for (const item of raw.verses) {
    if (!isRecord(item) || typeof item.n !== "number" || !Array.isArray(item.hints)) continue;
    const hints: AvataraAnkiHint[] = [];
    for (const h of item.hints) {
      if (!isRecord(h) || typeof h.word !== "string" || !h.word || !isRecord(h.gloss)) continue;
      const gloss = h.gloss;
      if (!HINT_LANGS.every((l) => typeof gloss[l] === "string" && gloss[l] !== "")) continue;
      hints.push({
        word: h.word,
        gloss: { pt: gloss.pt as string, en: gloss.en as string, es: gloss.es as string },
      });
    }
    if (hints.length > 0) out.set(item.n, hints);
  }
  return out;
}

export function createEmptyAvataraAnkiState(nowMs: number = Date.now()): AvataraAnkiState {
  return {
    version: 1,
    config: DEFAULT_ANKI_CONFIG,
    cards: {},
    newDay: localDayString(nowMs),
    newToday: 0,
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isCardState(v: unknown): v is AnkiCardState {
  if (!isRecord(v)) return false;
  return (
    typeof v.id === "string" &&
    (v.phase === "new" || v.phase === "learning" || v.phase === "review" || v.phase === "relearning") &&
    typeof v.step === "number" &&
    typeof v.intervalDays === "number" &&
    typeof v.lapsedIntervalDays === "number" &&
    typeof v.easeFactor === "number" &&
    typeof v.reps === "number" &&
    typeof v.lapses === "number" &&
    typeof v.dueAt === "number" &&
    typeof v.lastReviewAt === "number"
  );
}

/** Tolerant reader: anything malformed falls back to a fresh state instead of breaking the tab. */
export function normalizeAvataraAnkiState(raw: unknown, nowMs: number = Date.now()): AvataraAnkiState {
  const empty = createEmptyAvataraAnkiState(nowMs);
  if (!isRecord(raw) || raw.version !== 1) return empty;
  const cards: Record<string, AnkiCardState> = {};
  if (isRecord(raw.cards)) {
    for (const [id, state] of Object.entries(raw.cards)) {
      if (isCardState(state) && state.id === id) cards[id] = state;
    }
  }
  const newDay = typeof raw.newDay === "string" ? raw.newDay : empty.newDay;
  const newToday = typeof raw.newToday === "number" && Number.isFinite(raw.newToday) ? Math.max(0, raw.newToday) : 0;
  return {
    version: 1,
    config: normalizeAnkiConfig(isRecord(raw.config) ? (raw.config as Partial<AnkiConfig>) : null),
    cards,
    newDay,
    newToday,
  };
}

/** The Anki part of a backup file; null when the file has none (backups made before it was included). */
export function parseAvataraAnkiBackup(jsonText: string, nowMs: number = Date.now()): AvataraAnkiState | null {
  const raw: unknown = JSON.parse(jsonText);
  const anki = isRecord(raw) ? raw.anki : null;
  return isRecord(anki) && anki.version === 1 ? normalizeAvataraAnkiState(anki, nowMs) : null;
}

/** Joins two Anki states card by card: the most recent review wins. Settings of `current` are kept. */
export function mergeAvataraAnkiStates(current: AvataraAnkiState, incoming: AvataraAnkiState): AvataraAnkiState {
  const cards: Record<string, AnkiCardState> = { ...current.cards };
  for (const [id, b] of Object.entries(incoming.cards)) {
    const a = cards[id];
    if (!a || b.lastReviewAt > a.lastReviewAt || (b.lastReviewAt === a.lastReviewAt && b.reps > a.reps)) cards[id] = b;
  }
  const sameDay = current.newDay === incoming.newDay;
  const later = current.newDay >= incoming.newDay ? current : incoming;
  return {
    ...current,
    cards,
    newDay: later.newDay,
    newToday: sameDay ? Math.max(current.newToday, incoming.newToday) : later.newToday,
  };
}

export function loadAvataraAnkiState(
  storage: Pick<Storage, "getItem"> | null = safeLocalStorage(),
  nowMs: number = Date.now()
): AvataraAnkiState {
  if (!storage) return createEmptyAvataraAnkiState(nowMs);
  try {
    const text = storage.getItem(AVATARA_ANKI_STORAGE_KEY);
    return normalizeAvataraAnkiState(text ? JSON.parse(text) : null, nowMs);
  } catch {
    return createEmptyAvataraAnkiState(nowMs);
  }
}

export function saveAvataraAnkiState(
  state: AvataraAnkiState,
  storage: Pick<Storage, "setItem"> | null = safeLocalStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(AVATARA_ANKI_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Quota or private-mode failures: the session keeps working in memory.
  }
}

function safeLocalStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function cardStateOf(state: AvataraAnkiState, cardId: string): AnkiCardState {
  return state.cards[cardId] ?? createInitialAnkiCardState(cardId, state.config);
}

export function newCardsLeftToday(state: AvataraAnkiState, nowMs: number = Date.now()): number {
  const used = state.newDay === localDayString(nowMs) ? state.newToday : 0;
  return Math.max(0, state.config.newCardsPerDay - used);
}

/** Learning cards are shown again in the same sitting if they come due within the learn-ahead window. */
export function isDueInSession(card: AnkiCardState, nowMs: number): boolean {
  if (card.phase === "new") return false;
  const ahead = card.phase === "learning" || card.phase === "relearning" ? DEFAULT_LEARN_AHEAD_MS : 0;
  return card.dueAt <= nowMs + ahead;
}

/**
 * Builds the queue for a sitting: every card already due (most overdue first), then new cards
 * in deck order until today's new-card cap is reached.
 */
export function buildAvataraAnkiQueue(
  deck: AvataraAnkiDeck,
  state: AvataraAnkiState,
  nowMs: number = Date.now(),
  chapter: number | null = null
): string[] {
  const pool = chapter === null ? deck.cards : deck.byChapter.get(chapter) ?? [];
  const due: { id: string; dueAt: number }[] = [];
  const fresh: string[] = [];
  for (const card of pool) {
    const s = state.cards[card.id];
    if (!s || s.phase === "new") {
      fresh.push(card.id);
    } else if (isDueInSession(s, nowMs)) {
      due.push({ id: card.id, dueAt: s.dueAt });
    }
  }
  due.sort((a, b) => a.dueAt - b.dueAt);
  return [...due.map((d) => d.id), ...fresh.slice(0, newCardsLeftToday(state, nowMs))];
}

export function applyAvataraAnkiRating(
  state: AvataraAnkiState,
  cardId: string,
  rating: AnkiRating,
  nowMs: number = Date.now()
): AvataraAnkiState {
  const prev = cardStateOf(state, cardId);
  const next = scheduleAnkiCard(prev, rating, nowMs, state.config);
  const today = localDayString(nowMs);
  const sameDay = state.newDay === today;
  const startedNew = prev.phase === "new" ? 1 : 0;
  return {
    ...state,
    cards: { ...state.cards, [cardId]: next },
    newDay: today,
    newToday: (sameDay ? state.newToday : 0) + startedNew,
  };
}

export interface AvataraAnkiChapterSummary {
  readonly chapter: number;
  readonly total: number;
  readonly started: number;
  readonly memorized: number;
  readonly dueNow: number;
  readonly newLeft: number;
}

export function summarizeChapter(
  deck: AvataraAnkiDeck,
  state: AvataraAnkiState,
  chapter: number,
  nowMs: number = Date.now()
): AvataraAnkiChapterSummary {
  const cards = deck.byChapter.get(chapter) ?? [];
  let started = 0;
  let memorized = 0;
  let dueNow = 0;
  let newLeft = 0;
  for (const card of cards) {
    const s = state.cards[card.id];
    if (!s || s.phase === "new") {
      newLeft++;
      continue;
    }
    started++;
    if (isCardMemorized(s)) memorized++;
    if (isDueInSession(s, nowMs)) dueNow++;
  }
  return { chapter, total: cards.length, started, memorized, dueNow, newLeft };
}

export function summarizeDeck(
  deck: AvataraAnkiDeck,
  state: AvataraAnkiState,
  nowMs: number = Date.now()
): AvataraAnkiChapterSummary {
  let total = 0;
  let started = 0;
  let memorized = 0;
  let dueNow = 0;
  let newLeft = 0;
  for (const ch of deck.chapters) {
    const s = summarizeChapter(deck, state, ch, nowMs);
    total += s.total;
    started += s.started;
    memorized += s.memorized;
    dueNow += s.dueNow;
    newLeft += s.newLeft;
  }
  return { chapter: -1, total, started, memorized, dueNow, newLeft };
}
