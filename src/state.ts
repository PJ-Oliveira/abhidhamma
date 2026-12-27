import type { Settings, HistoryEntry, BookmarkEntry, TranslationLang, UiLang, CommentaryMode } from "./types.js";
import { createLogger } from "./logger.js";

const log = createLogger("state");

const SETTINGS_KEY = "atp.settings.v1";
const HISTORY_KEY = "atp.history.v1";
const BOOKMARKS_KEY = "atp.bookmarks.v1";
const HISTORY_LIMIT = 50;

function detectDefaultLang(): { translationLang: TranslationLang; uiLang: UiLang; commentaryMode: CommentaryMode } {
  try {
    const nav = typeof navigator !== "undefined" ? navigator : null;
    const lang = (nav?.language || (nav as any)?.userLanguage || "").toLowerCase();
    if (lang.startsWith("pt")) {
      return { translationLang: "pt", uiLang: "pt", commentaryMode: "en+pt" };
    }
    if (lang.startsWith("es")) {
      return { translationLang: "es", uiLang: "es", commentaryMode: "en+es" };
    }
  } catch {}
  return { translationLang: "en", uiLang: "en", commentaryMode: "en+pt" };
}

const detected = detectDefaultLang();

const DEFAULT_SETTINGS: Settings = {
  translationLang: detected.translationLang,
  uiLang: detected.uiLang,
  fontSize: 17,
  showPali: true,
  showTranslation: true,
  commentaryMode: detected.commentaryMode,
};

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T | null;
    // Valid JSON of the wrong shape ("null", "{}" where an array is expected) must not leak out and crash callers.
    if (parsed === null || parsed === undefined) return fallback;
    if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
    return parsed;
  } catch (err) {
    log.warn(`falha ao ler "${key}" do localStorage, usando padrão`, err);
    return fallback;
  }
}

function save<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    log.warn(`falha ao salvar "${key}" no localStorage`, err);
  }
}

export const MIN_FONT_SIZE = 12;
export const MAX_FONT_SIZE = 28;
const LANGS: readonly unknown[] = ["pt", "en", "es"] satisfies TranslationLang[];
const COMMENTARY_MODES: readonly unknown[] = ["en", "en+pt", "en+es", "pt", "es"] satisfies CommentaryMode[];

/** Keeps each stored setting only if it still has a value the app understands. */
function validSettings(stored: Partial<Settings> | null): Settings {
  const result: Settings = { ...DEFAULT_SETTINGS };
  if (!stored || typeof stored !== "object") return result;
  if (LANGS.includes(stored.translationLang)) result.translationLang = stored.translationLang!;
  if (LANGS.includes(stored.uiLang)) result.uiLang = stored.uiLang!;
  result.commentaryMode = result.translationLang === "es" ? "en+es" : "en+pt";
  if (COMMENTARY_MODES.includes(stored.commentaryMode)) result.commentaryMode = stored.commentaryMode!;
  if (typeof stored.fontSize === "number" && Number.isFinite(stored.fontSize)) {
    result.fontSize = Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, stored.fontSize));
  }
  if (typeof stored.showPali === "boolean") result.showPali = stored.showPali;
  if (typeof stored.showTranslation === "boolean") result.showTranslation = stored.showTranslation;
  // With both off the reader would open on an empty page.
  if (!result.showPali && !result.showTranslation) result.showPali = true;
  return result;
}

export const settings: Settings = validSettings(load<Partial<Settings> | null>(SETTINGS_KEY, null));

export function updateSettings(patch: Partial<Settings>): void {
  Object.assign(settings, patch);
  save(SETTINGS_KEY, settings);
}

export function getHistory(): HistoryEntry[] {
  return load(HISTORY_KEY, [] as HistoryEntry[]);
}

export function pushHistory(entry: Omit<HistoryEntry, "ts">): void {
  const list = getHistory();
  const filtered = list.filter(
    (e) => !(e.workId === entry.workId && e.partKey === entry.partKey && e.chunk === entry.chunk)
  );
  filtered.unshift({ ...entry, ts: Date.now() });
  save(HISTORY_KEY, filtered.slice(0, HISTORY_LIMIT));
}

export function getBookmarks(): BookmarkEntry[] {
  return load(BOOKMARKS_KEY, [] as BookmarkEntry[]);
}

// Segment ids start again in several works (Paṭṭhāna, Yamaka), so a bookmark also needs its chunk.
function sameSegment(a: Omit<BookmarkEntry, "ts" | "snippet">, b: Omit<BookmarkEntry, "ts" | "snippet">): boolean {
  return a.workId === b.workId && a.partKey === b.partKey && a.chunk === b.chunk && a.segId === b.segId;
}

export function toggleBookmark(entry: Omit<BookmarkEntry, "ts">): boolean {
  const list = getBookmarks();
  const idx = list.findIndex((e) => sameSegment(e, entry));
  if (idx >= 0) {
    list.splice(idx, 1);
    save(BOOKMARKS_KEY, list);
    return false;
  }
  list.unshift({ ...entry, ts: Date.now() });
  save(BOOKMARKS_KEY, list);
  return true;
}

export function isBookmarked(workId: string, partKey: string, chunk: number, segId: number): boolean {
  return getBookmarks().some((e) => sameSegment(e, { workId, partKey, chunk, segId }));
}
