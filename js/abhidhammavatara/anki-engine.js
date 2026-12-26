import { DEFAULT_ANKI_CONFIG, DEFAULT_LEARN_AHEAD_MS, createInitialAnkiCardState, isCardMemorized, localDayString, normalizeAnkiConfig, scheduleAnkiCard, } from "../abhidhamma-srs/scheduler.js?v=1ee95724";
export const AVATARA_ANKI_STORAGE_KEY = "abhidhammavatara.anki.v1";
const WORD_RE = /[\p{L}\p{M}]+/gu;
export function paliDifficulty(lines) {
    const words = lines.join(" ").match(WORD_RE) ?? [];
    let letters = 0;
    for (const w of words)
        letters += [...w].length;
    return { words: words.length, letters };
}
function compareDifficulty(a, b) {
    return a.words - b.words || a.letters - b.letters || a.n - b.n;
}
export function buildAvataraAnkiDeck(verses) {
    const groups = new Map();
    const byId = new Map();
    for (const v of verses) {
        const { words, letters } = paliDifficulty(v.lines);
        const card = {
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
    const byChapter = new Map();
    const cards = [];
    for (const ch of chapters) {
        const sorted = groups.get(ch).slice().sort(compareDifficulty);
        byChapter.set(ch, sorted);
        cards.push(...sorted);
    }
    return { cards, byChapter, chapters, byId };
}
const HINT_LANGS = ["pt", "en", "es"];
export function parseVerseHints(raw) {
    if (!isRecord(raw) || !Array.isArray(raw.verses))
        return null;
    const out = new Map();
    for (const item of raw.verses) {
        if (!isRecord(item) || typeof item.n !== "number" || !Array.isArray(item.hints))
            continue;
        const hints = [];
        for (const h of item.hints) {
            if (!isRecord(h) || typeof h.word !== "string" || !h.word || !isRecord(h.gloss))
                continue;
            const gloss = h.gloss;
            if (!HINT_LANGS.every((l) => typeof gloss[l] === "string" && gloss[l] !== ""))
                continue;
            hints.push({
                word: h.word,
                gloss: { pt: gloss.pt, en: gloss.en, es: gloss.es },
            });
        }
        if (hints.length > 0)
            out.set(item.n, hints);
    }
    return out;
}
export function createEmptyAvataraAnkiState(nowMs = Date.now()) {
    return {
        version: 1,
        config: DEFAULT_ANKI_CONFIG,
        cards: {},
        newDay: localDayString(nowMs),
        newToday: 0,
    };
}
function isRecord(v) {
    return typeof v === "object" && v !== null && !Array.isArray(v);
}
function isCardState(v) {
    if (!isRecord(v))
        return false;
    return (typeof v.id === "string" &&
        (v.phase === "new" || v.phase === "learning" || v.phase === "review" || v.phase === "relearning") &&
        typeof v.step === "number" &&
        typeof v.intervalDays === "number" &&
        typeof v.lapsedIntervalDays === "number" &&
        typeof v.easeFactor === "number" &&
        typeof v.reps === "number" &&
        typeof v.lapses === "number" &&
        typeof v.dueAt === "number" &&
        typeof v.lastReviewAt === "number");
}
export function normalizeAvataraAnkiState(raw, nowMs = Date.now()) {
    const empty = createEmptyAvataraAnkiState(nowMs);
    if (!isRecord(raw) || raw.version !== 1)
        return empty;
    const cards = {};
    if (isRecord(raw.cards)) {
        for (const [id, state] of Object.entries(raw.cards)) {
            if (isCardState(state) && state.id === id)
                cards[id] = state;
        }
    }
    const newDay = typeof raw.newDay === "string" ? raw.newDay : empty.newDay;
    const newToday = typeof raw.newToday === "number" && Number.isFinite(raw.newToday) ? Math.max(0, raw.newToday) : 0;
    return {
        version: 1,
        config: normalizeAnkiConfig(isRecord(raw.config) ? raw.config : null),
        cards,
        newDay,
        newToday,
    };
}
export function parseAvataraAnkiBackup(jsonText, nowMs = Date.now()) {
    const raw = JSON.parse(jsonText);
    const anki = isRecord(raw) ? raw.anki : null;
    return isRecord(anki) && anki.version === 1 ? normalizeAvataraAnkiState(anki, nowMs) : null;
}
export function mergeAvataraAnkiStates(current, incoming) {
    const cards = { ...current.cards };
    for (const [id, b] of Object.entries(incoming.cards)) {
        const a = cards[id];
        if (!a || b.lastReviewAt > a.lastReviewAt || (b.lastReviewAt === a.lastReviewAt && b.reps > a.reps))
            cards[id] = b;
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
export function loadAvataraAnkiState(storage = safeLocalStorage(), nowMs = Date.now()) {
    if (!storage)
        return createEmptyAvataraAnkiState(nowMs);
    try {
        const text = storage.getItem(AVATARA_ANKI_STORAGE_KEY);
        return normalizeAvataraAnkiState(text ? JSON.parse(text) : null, nowMs);
    }
    catch {
        return createEmptyAvataraAnkiState(nowMs);
    }
}
export function saveAvataraAnkiState(state, storage = safeLocalStorage()) {
    if (!storage)
        return;
    try {
        storage.setItem(AVATARA_ANKI_STORAGE_KEY, JSON.stringify(state));
    }
    catch {
    }
}
function safeLocalStorage() {
    try {
        return typeof localStorage === "undefined" ? null : localStorage;
    }
    catch {
        return null;
    }
}
export function cardStateOf(state, cardId) {
    return state.cards[cardId] ?? createInitialAnkiCardState(cardId, state.config);
}
export function newCardsLeftToday(state, nowMs = Date.now()) {
    const used = state.newDay === localDayString(nowMs) ? state.newToday : 0;
    return Math.max(0, state.config.newCardsPerDay - used);
}
export function isDueInSession(card, nowMs) {
    if (card.phase === "new")
        return false;
    const ahead = card.phase === "learning" || card.phase === "relearning" ? DEFAULT_LEARN_AHEAD_MS : 0;
    return card.dueAt <= nowMs + ahead;
}
export function buildAvataraAnkiQueue(deck, state, nowMs = Date.now(), chapter = null) {
    const pool = chapter === null ? deck.cards : deck.byChapter.get(chapter) ?? [];
    const due = [];
    const fresh = [];
    for (const card of pool) {
        const s = state.cards[card.id];
        if (!s || s.phase === "new") {
            fresh.push(card.id);
        }
        else if (isDueInSession(s, nowMs)) {
            due.push({ id: card.id, dueAt: s.dueAt });
        }
    }
    due.sort((a, b) => a.dueAt - b.dueAt);
    return [...due.map((d) => d.id), ...fresh.slice(0, newCardsLeftToday(state, nowMs))];
}
export function applyAvataraAnkiRating(state, cardId, rating, nowMs = Date.now()) {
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
export function summarizeChapter(deck, state, chapter, nowMs = Date.now()) {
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
        if (isCardMemorized(s))
            memorized++;
        if (isDueInSession(s, nowMs))
            dueNow++;
    }
    return { chapter, total: cards.length, started, memorized, dueNow, newLeft };
}
export function summarizeDeck(deck, state, nowMs = Date.now()) {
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
//# sourceMappingURL=anki-engine.js.map