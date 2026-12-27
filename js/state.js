import { createLogger } from "./logger.js?v=f22494e1";
const log = createLogger("state");
const SETTINGS_KEY = "atp.settings.v1";
const HISTORY_KEY = "atp.history.v1";
const BOOKMARKS_KEY = "atp.bookmarks.v1";
const HISTORY_LIMIT = 50;
function detectDefaultLang() {
    try {
        const nav = typeof navigator !== "undefined" ? navigator : null;
        const lang = (nav?.language || nav?.userLanguage || "").toLowerCase();
        if (lang.startsWith("pt")) {
            return { translationLang: "pt", uiLang: "pt", commentaryMode: "en+pt" };
        }
        if (lang.startsWith("es")) {
            return { translationLang: "es", uiLang: "es", commentaryMode: "en+es" };
        }
    }
    catch { }
    return { translationLang: "en", uiLang: "en", commentaryMode: "en+pt" };
}
const detected = detectDefaultLang();
const DEFAULT_SETTINGS = {
    translationLang: detected.translationLang,
    uiLang: detected.uiLang,
    fontSize: 17,
    showPali: true,
    showTranslation: true,
    commentaryMode: detected.commentaryMode,
};
function load(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        if (!raw)
            return fallback;
        const parsed = JSON.parse(raw);
        if (parsed === null || parsed === undefined)
            return fallback;
        if (Array.isArray(fallback) && !Array.isArray(parsed))
            return fallback;
        return parsed;
    }
    catch (err) {
        log.warn(`falha ao ler "${key}" do localStorage, usando padrão`, err);
        return fallback;
    }
}
function save(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    }
    catch (err) {
        log.warn(`falha ao salvar "${key}" no localStorage`, err);
    }
}
export const MIN_FONT_SIZE = 12;
export const MAX_FONT_SIZE = 28;
const LANGS = ["pt", "en", "es"];
const COMMENTARY_MODES = ["en", "en+pt", "en+es", "pt", "es"];
function validSettings(stored) {
    const result = { ...DEFAULT_SETTINGS };
    if (!stored || typeof stored !== "object")
        return result;
    if (LANGS.includes(stored.translationLang))
        result.translationLang = stored.translationLang;
    if (LANGS.includes(stored.uiLang))
        result.uiLang = stored.uiLang;
    result.commentaryMode = result.translationLang === "es" ? "en+es" : "en+pt";
    if (COMMENTARY_MODES.includes(stored.commentaryMode))
        result.commentaryMode = stored.commentaryMode;
    if (typeof stored.fontSize === "number" && Number.isFinite(stored.fontSize)) {
        result.fontSize = Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, stored.fontSize));
    }
    if (typeof stored.showPali === "boolean")
        result.showPali = stored.showPali;
    if (typeof stored.showTranslation === "boolean")
        result.showTranslation = stored.showTranslation;
    if (!result.showPali && !result.showTranslation)
        result.showPali = true;
    return result;
}
export const settings = validSettings(load(SETTINGS_KEY, null));
export function updateSettings(patch) {
    Object.assign(settings, patch);
    save(SETTINGS_KEY, settings);
}
export function getHistory() {
    return load(HISTORY_KEY, []);
}
export function pushHistory(entry) {
    const list = getHistory();
    const filtered = list.filter((e) => !(e.workId === entry.workId && e.partKey === entry.partKey && e.chunk === entry.chunk));
    filtered.unshift({ ...entry, ts: Date.now() });
    save(HISTORY_KEY, filtered.slice(0, HISTORY_LIMIT));
}
export function getBookmarks() {
    return load(BOOKMARKS_KEY, []);
}
function sameSegment(a, b) {
    return a.workId === b.workId && a.partKey === b.partKey && a.chunk === b.chunk && a.segId === b.segId;
}
export function toggleBookmark(entry) {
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
export function isBookmarked(workId, partKey, chunk, segId) {
    return getBookmarks().some((e) => sameSegment(e, { workId, partKey, chunk, segId }));
}
//# sourceMappingURL=state.js.map