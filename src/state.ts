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

const storedSettings = load<Partial<Settings> | null>(SETTINGS_KEY, null);
export const settings: Settings = {
  ...DEFAULT_SETTINGS,
  ...(storedSettings && typeof storedSettings === "object" ? storedSettings : {}),
};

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

export function toggleBookmark(entry: Omit<BookmarkEntry, "ts">): boolean {
  const list = getBookmarks();
  const key = `${entry.workId}/${entry.partKey}/${entry.segId}`;
  const idx = list.findIndex((e) => `${e.workId}/${e.partKey}/${e.segId}` === key);
  if (idx >= 0) {
    list.splice(idx, 1);
    save(BOOKMARKS_KEY, list);
    return false;
  }
  list.unshift({ ...entry, ts: Date.now() });
  save(BOOKMARKS_KEY, list);
  return true;
}

export function isBookmarked(workId: string, partKey: string, segId: number): boolean {
  return getBookmarks().some((e) => e.workId === workId && e.partKey === partKey && e.segId === segId);
}
