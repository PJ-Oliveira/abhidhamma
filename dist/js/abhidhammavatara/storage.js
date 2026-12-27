import { PARAMATTHA_TILE_MAP } from "./synthesis-catalog.js?v=55c05526";
import { sanitizeChallengeStats, mergeChallengeStats } from "./synthesis-challenge.js?v=55c05526";
import { createEmptySynthesisProgress } from "./synthesis-engine.js?v=55c05526";
import { mergeVerseQuest, sanitizeVerseQuest } from "./verse-quest-engine.js?v=55c05526";
export const AVATARA_IDB_NAME = "abhidhammavatara-study-vault-v1";
export const AVATARA_IDB_VERSION = 1;
const AVATARA_IDB_STORE = "snapshots";
const AVATARA_IDB_RECORD_KEY = "primary";
export const AVATARA_META_STORAGE_KEY = "abhidhammavatara.meta.v1";
export const AVATARA_FALLBACK_STORAGE_KEY = "abhidhammavatara.snapshot.fallback.v1";
export const AVATARA_SYNC_CHANNEL = "abhidhammavatara-progress-sync-v1";
const GAME_MODES = [
    "gatha_forge",
    "ekavidhadi_matrix",
    "codana_arena",
    "lakkhana_upama",
];
const VALID_PHASES = new Set(["new", "learning", "review", "relearning"]);
const MAX_RECENT_SESSIONS = 100;
const MAX_MISSED_QUEUE = 60;
function finiteNum(val, fallback = 0) {
    return typeof val === "number" && Number.isFinite(val) ? val : fallback;
}
function emptyModeStats() {
    return {
        played: 0,
        correct: 0,
        totalScore: 0,
        bestStreak: 0,
        currentStreak: 0,
        lastPlayedAt: 0,
    };
}
export function createEmptyGameProgress() {
    return {
        records: {},
        modeStats: {
            gatha_forge: emptyModeStats(),
            ekavidhadi_matrix: emptyModeStats(),
            codana_arena: emptyModeStats(),
            lakkhana_upama: emptyModeStats(),
        },
        missedQueue: [],
        recentSessions: [],
    };
}
export function createEmptyAvataraProgress(now = Date.now()) {
    return {
        schemaVersion: 1,
        module: "study-abhidhammavatara",
        updatedAt: now,
        readUnitIds: [],
        cardStates: {},
        studyStats: {
            totalReviews: 0,
            reviewedToday: 0,
            correctToday: 0,
            streakDays: 0,
            lastStudyDate: "",
        },
        notes: {},
        game: createEmptyGameProgress(),
        synthesis: createEmptySynthesisProgress(),
    };
}
function sanitizeSynthesisProgress(raw) {
    if (!raw || typeof raw !== "object") {
        return createEmptySynthesisProgress();
    }
    const obj = raw;
    const placedTiles = [];
    if (Array.isArray(obj.placedTiles)) {
        const seenInst = new Set();
        for (const item of obj.placedTiles) {
            if (item && typeof item === "object") {
                const rec = item;
                const instanceId = typeof rec.instanceId === "string" ? rec.instanceId : "";
                const tileId = typeof rec.tileId === "string" ? rec.tileId : "";
                if (instanceId && !seenInst.has(instanceId) && PARAMATTHA_TILE_MAP.has(tileId)) {
                    seenInst.add(instanceId);
                    placedTiles.push({
                        instanceId,
                        tileId,
                        x: finiteNum(rec.x, 24),
                        y: finiteNum(rec.y, 24),
                    });
                }
            }
        }
    }
    const discoveredRuleCodes = Array.isArray(obj.discoveredRuleCodes)
        ? [...new Set(obj.discoveredRuleCodes.filter((x) => typeof x === "string"))]
        : [];
    const discoveredMilestones = Array.isArray(obj.discoveredMilestones)
        ? [...new Set(obj.discoveredMilestones.filter((x) => typeof x === "string"))]
        : [];
    return {
        placedTiles,
        discoveredRuleCodes,
        discoveredMilestones,
        validBondsFormed: Math.max(0, Math.floor(finiteNum(obj.validBondsFormed))),
        invalidAttempts: Math.max(0, Math.floor(finiteNum(obj.invalidAttempts))),
        ...(obj.challenge !== undefined ? { challenge: sanitizeChallengeStats(obj.challenge) } : {}),
    };
}
function legacyCardLevel(phase, intervalDays) {
    if (phase !== "review")
        return 0;
    if (intervalDays >= 14)
        return 5;
    if (intervalDays >= 7)
        return 4;
    if (intervalDays >= 3)
        return 3;
    if (intervalDays >= 1)
        return 2;
    return 0;
}
function sanitizeCardState(id, raw) {
    if (!raw || typeof raw !== "object")
        return null;
    const r = raw;
    const phase = typeof r.phase === "string" && VALID_PHASES.has(r.phase)
        ? r.phase
        : "new";
    return {
        cardId: typeof r.cardId === "string" && r.cardId ? r.cardId : id,
        phase,
        level: typeof r.level === "number"
            ? Math.min(5, Math.max(0, Math.floor(finiteNum(r.level, 0))))
            : legacyCardLevel(phase, Math.max(0, finiteNum(r.intervalDays, 0))),
        intervalDays: Math.max(0, finiteNum(r.intervalDays, 0)),
        easeFactor: Math.max(1.3, finiteNum(r.easeFactor, 2.5)),
        reps: Math.max(0, Math.floor(finiteNum(r.reps, 0))),
        lapses: Math.max(0, Math.floor(finiteNum(r.lapses, 0))),
        dueAt: Math.max(0, finiteNum(r.dueAt, 0)),
        lastReviewAt: Math.max(0, finiteNum(r.lastReviewAt, 0)),
    };
}
function sanitizeModeStats(raw) {
    if (!raw || typeof raw !== "object")
        return emptyModeStats();
    const r = raw;
    return {
        played: Math.max(0, Math.floor(finiteNum(r.played))),
        correct: Math.max(0, Math.floor(finiteNum(r.correct))),
        totalScore: Math.max(0, Math.floor(finiteNum(r.totalScore))),
        bestStreak: Math.max(0, Math.floor(finiteNum(r.bestStreak))),
        currentStreak: Math.max(0, Math.floor(finiteNum(r.currentStreak))),
        lastPlayedAt: Math.max(0, finiteNum(r.lastPlayedAt)),
    };
}
function isGameMode(v) {
    return typeof v === "string" && GAME_MODES.includes(v);
}
export function normalizeAvataraProgress(raw) {
    if (!raw || typeof raw !== "object") {
        return createEmptyAvataraProgress();
    }
    const obj = raw;
    const readUnitIds = Array.isArray(obj.readUnitIds)
        ? [...new Set(obj.readUnitIds.filter((x) => typeof x === "string" && x.length > 0))]
        : [];
    const cardStates = {};
    if (obj.cardStates && typeof obj.cardStates === "object") {
        for (const [k, v] of Object.entries(obj.cardStates)) {
            const clean = sanitizeCardState(k, v);
            if (clean)
                cardStates[clean.cardId] = clean;
        }
    }
    const rawStats = (obj.studyStats && typeof obj.studyStats === "object"
        ? obj.studyStats
        : {});
    const studyStats = {
        totalReviews: Math.max(0, Math.floor(finiteNum(rawStats.totalReviews))),
        reviewedToday: Math.max(0, Math.floor(finiteNum(rawStats.reviewedToday))),
        correctToday: Math.max(0, Math.floor(finiteNum(rawStats.correctToday))),
        streakDays: Math.max(0, Math.floor(finiteNum(rawStats.streakDays))),
        lastStudyDate: typeof rawStats.lastStudyDate === "string" ? rawStats.lastStudyDate : "",
    };
    const notes = {};
    if (obj.notes && typeof obj.notes === "object") {
        for (const [uid, val] of Object.entries(obj.notes)) {
            if (val && typeof val === "object") {
                const n = val;
                if (typeof n.text === "string" && n.text.trim().length > 0) {
                    notes[uid] = {
                        unitId: typeof n.unitId === "string" && n.unitId ? n.unitId : uid,
                        text: n.text,
                        updatedAt: Math.max(0, finiteNum(n.updatedAt)),
                    };
                }
            }
        }
    }
    const rawGame = (obj.game && typeof obj.game === "object" ? obj.game : {});
    const records = {};
    if (rawGame.records && typeof rawGame.records === "object") {
        for (const [cid, val] of Object.entries(rawGame.records)) {
            if (val && typeof val === "object") {
                const r = val;
                if (isGameMode(r.mode)) {
                    records[cid] = {
                        challengeId: typeof r.challengeId === "string" && r.challengeId ? r.challengeId : cid,
                        mode: r.mode,
                        chapter: Math.max(1, Math.min(24, Math.floor(finiteNum(r.chapter, 1)))),
                        attempts: Math.max(0, Math.floor(finiteNum(r.attempts))),
                        correct: Math.max(0, Math.floor(finiteNum(r.correct))),
                        bestScore: Math.max(0, Math.floor(finiteNum(r.bestScore))),
                        mastered: Boolean(r.mastered),
                        lastPlayedAt: Math.max(0, finiteNum(r.lastPlayedAt)),
                    };
                }
            }
        }
    }
    const rawModeStats = (rawGame.modeStats && typeof rawGame.modeStats === "object"
        ? rawGame.modeStats
        : {});
    const modeStats = {
        gatha_forge: sanitizeModeStats(rawModeStats.gatha_forge),
        ekavidhadi_matrix: sanitizeModeStats(rawModeStats.ekavidhadi_matrix),
        codana_arena: sanitizeModeStats(rawModeStats.codana_arena),
        lakkhana_upama: sanitizeModeStats(rawModeStats.lakkhana_upama),
    };
    const missedQueue = Array.isArray(rawGame.missedQueue)
        ? [...new Set(rawGame.missedQueue.filter((k) => typeof k === "string"))].slice(0, MAX_MISSED_QUEUE)
        : [];
    const recentSessions = [];
    if (Array.isArray(rawGame.recentSessions)) {
        for (const entry of rawGame.recentSessions) {
            if (entry && typeof entry === "object") {
                const e = entry;
                if (typeof e.id === "string" && isGameMode(e.mode)) {
                    recentSessions.push({
                        id: e.id,
                        mode: e.mode,
                        chapterFilter: typeof e.chapterFilter === "number" ? e.chapterFilter : null,
                        score: Math.max(0, Math.floor(finiteNum(e.score))),
                        correct: Math.max(0, Math.floor(finiteNum(e.correct))),
                        total: Math.max(0, Math.floor(finiteNum(e.total))),
                        playedAt: Math.max(0, finiteNum(e.playedAt)),
                    });
                }
            }
        }
    }
    return {
        schemaVersion: 1,
        module: "study-abhidhammavatara",
        updatedAt: Math.max(0, finiteNum(obj.updatedAt, Date.now())),
        readUnitIds,
        cardStates,
        studyStats,
        notes,
        game: {
            records,
            modeStats,
            missedQueue,
            recentSessions: recentSessions.slice(0, MAX_RECENT_SESSIONS),
        },
        synthesis: sanitizeSynthesisProgress(obj.synthesis),
        ...(obj.verseQuest !== undefined ? { verseQuest: sanitizeVerseQuest(obj.verseQuest) } : {}),
    };
}
export function serializeAvataraBackupJson(snapshot, anki) {
    return JSON.stringify({ ...normalizeAvataraProgress(snapshot), ...(anki ? { anki } : {}) }, null, 2);
}
export function parseAvataraBackupJson(jsonText) {
    let parsed;
    try {
        parsed = JSON.parse(jsonText);
    }
    catch {
        throw new Error("Backup file is not valid JSON.");
    }
    if (!parsed || typeof parsed !== "object") {
        throw new Error("Backup payload must be a JSON object.");
    }
    const obj = parsed;
    if (obj.schemaVersion !== 1 || obj.module !== "study-abhidhammavatara") {
        throw new Error("Incompatible backup schema or module identifier.");
    }
    return normalizeAvataraProgress(obj);
}
function pickNewerCard(a, b) {
    if (a.lastReviewAt !== b.lastReviewAt) {
        return a.lastReviewAt > b.lastReviewAt ? a : b;
    }
    return a.reps >= b.reps ? a : b;
}
export function synthesisOf(snapshot) {
    return snapshot.synthesis ?? createEmptySynthesisProgress();
}
export function mergeAvataraProgress(current, incoming) {
    const a = normalizeAvataraProgress(current);
    const b = normalizeAvataraProgress(incoming);
    const readUnitIds = [...new Set([...a.readUnitIds, ...b.readUnitIds])];
    const cardStates = { ...a.cardStates };
    for (const [id, stB] of Object.entries(b.cardStates)) {
        const stA = cardStates[id];
        cardStates[id] = stA ? pickNewerCard(stA, stB) : stB;
    }
    const sameStudyDay = a.studyStats.lastStudyDate === b.studyStats.lastStudyDate;
    const newerStudy = a.studyStats.lastStudyDate >= b.studyStats.lastStudyDate ? a.studyStats : b.studyStats;
    const studyStats = sameStudyDay
        ? {
            totalReviews: Math.max(a.studyStats.totalReviews, b.studyStats.totalReviews),
            reviewedToday: Math.max(a.studyStats.reviewedToday, b.studyStats.reviewedToday),
            correctToday: Math.max(a.studyStats.correctToday, b.studyStats.correctToday),
            streakDays: Math.max(a.studyStats.streakDays, b.studyStats.streakDays),
            lastStudyDate: a.studyStats.lastStudyDate,
        }
        : {
            ...newerStudy,
            totalReviews: Math.max(a.studyStats.totalReviews, b.studyStats.totalReviews),
            streakDays: Math.max(a.studyStats.streakDays, b.studyStats.streakDays),
        };
    const notes = { ...a.notes };
    for (const [uid, noteB] of Object.entries(b.notes)) {
        const noteA = notes[uid];
        if (!noteA || noteB.updatedAt >= noteA.updatedAt) {
            notes[uid] = noteB;
        }
    }
    const records = { ...a.game.records };
    for (const [cid, recB] of Object.entries(b.game.records)) {
        const recA = records[cid];
        if (!recA) {
            records[cid] = recB;
        }
        else {
            records[cid] = {
                ...recA,
                attempts: Math.max(recA.attempts, recB.attempts),
                correct: Math.max(recA.correct, recB.correct),
                bestScore: Math.max(recA.bestScore, recB.bestScore),
                mastered: recA.mastered || recB.mastered,
                lastPlayedAt: Math.max(recA.lastPlayedAt, recB.lastPlayedAt),
            };
        }
    }
    const modeStats = {};
    for (const mode of GAME_MODES) {
        const ma = a.game.modeStats[mode];
        const mb = b.game.modeStats[mode];
        const newerStreak = ma.lastPlayedAt >= mb.lastPlayedAt ? ma.currentStreak : mb.currentStreak;
        modeStats[mode] = {
            played: Math.max(ma.played, mb.played),
            correct: Math.max(ma.correct, mb.correct),
            totalScore: Math.max(ma.totalScore, mb.totalScore),
            bestStreak: Math.max(ma.bestStreak, mb.bestStreak),
            currentStreak: newerStreak,
            lastPlayedAt: Math.max(ma.lastPlayedAt, mb.lastPlayedAt),
        };
    }
    const sessionsById = new Map();
    for (const s of [...a.game.recentSessions, ...b.game.recentSessions]) {
        sessionsById.set(s.id, s);
    }
    const recentSessions = [...sessionsById.values()]
        .sort((x, y) => y.playedAt - x.playedAt)
        .slice(0, MAX_RECENT_SESSIONS);
    const missedQueue = [...new Set([...a.game.missedQueue, ...b.game.missedQueue])].slice(0, MAX_MISSED_QUEUE);
    const synthA = synthesisOf(a);
    const synthB = synthesisOf(b);
    const newerPlaced = a.updatedAt >= b.updatedAt ? synthA.placedTiles : synthB.placedTiles;
    const mergedSynthesis = {
        placedTiles: newerPlaced.length > 0 ? newerPlaced : (synthA.placedTiles.length > 0 ? synthA.placedTiles : synthB.placedTiles),
        discoveredRuleCodes: [...new Set([...synthA.discoveredRuleCodes, ...synthB.discoveredRuleCodes])],
        discoveredMilestones: [...new Set([...synthA.discoveredMilestones, ...synthB.discoveredMilestones])],
        validBondsFormed: Math.max(synthA.validBondsFormed, synthB.validBondsFormed),
        invalidAttempts: Math.max(synthA.invalidAttempts, synthB.invalidAttempts),
        ...(synthA.challenge || synthB.challenge
            ? {
                challenge: synthA.challenge && synthB.challenge
                    ? a.updatedAt >= b.updatedAt
                        ? mergeChallengeStats(synthA.challenge, synthB.challenge)
                        : mergeChallengeStats(synthB.challenge, synthA.challenge)
                    : (synthA.challenge ?? synthB.challenge),
            }
            : {}),
    };
    return {
        schemaVersion: 1,
        module: "study-abhidhammavatara",
        updatedAt: Math.max(a.updatedAt, b.updatedAt, Date.now()),
        readUnitIds,
        cardStates,
        studyStats,
        notes,
        game: {
            records,
            modeStats,
            missedQueue,
            recentSessions,
        },
        synthesis: mergedSynthesis,
        ...(a.verseQuest || b.verseQuest
            ? {
                verseQuest: a.verseQuest && b.verseQuest
                    ? a.updatedAt >= b.updatedAt
                        ? mergeVerseQuest(a.verseQuest, b.verseQuest)
                        : mergeVerseQuest(b.verseQuest, a.verseQuest)
                    : (a.verseQuest ?? b.verseQuest),
            }
            : {}),
    };
}
export function applyImportedProgress(current, incoming, strategy) {
    if (strategy === "replace") {
        return normalizeAvataraProgress({ ...incoming, updatedAt: Date.now() });
    }
    return mergeAvataraProgress(current, incoming);
}
export function buildProgressMetaMirror(snapshot) {
    let totalGameScore = 0;
    for (const mode of GAME_MODES) {
        totalGameScore += snapshot.game.modeStats[mode].totalScore;
    }
    return {
        schemaVersion: 1,
        updatedAt: snapshot.updatedAt,
        readUnitsCount: snapshot.readUnitIds.length,
        reviewedCardsCount: Object.keys(snapshot.cardStates).length,
        totalGameScore,
        streakDays: snapshot.studyStats.streakDays,
    };
}
function openAvataraDb() {
    if (typeof indexedDB === "undefined") {
        return Promise.resolve(null);
    }
    return new Promise((resolve) => {
        try {
            const req = indexedDB.open(AVATARA_IDB_NAME, AVATARA_IDB_VERSION);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(AVATARA_IDB_STORE)) {
                    db.createObjectStore(AVATARA_IDB_STORE);
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
        }
        catch {
            resolve(null);
        }
    });
}
async function readIdbSnapshot() {
    const db = await openAvataraDb();
    if (!db)
        return null;
    return new Promise((resolve) => {
        try {
            const tx = db.transaction(AVATARA_IDB_STORE, "readonly");
            const req = tx.objectStore(AVATARA_IDB_STORE).get(AVATARA_IDB_RECORD_KEY);
            req.onsuccess = () => {
                db.close();
                if (req.result) {
                    resolve(normalizeAvataraProgress(req.result));
                }
                else {
                    resolve(null);
                }
            };
            req.onerror = () => {
                db.close();
                resolve(null);
            };
            tx.onabort = () => {
                db.close();
                resolve(null);
            };
        }
        catch {
            db.close();
            resolve(null);
        }
    });
}
async function writeIdbSnapshot(snapshot) {
    const db = await openAvataraDb();
    if (!db)
        return false;
    return new Promise((resolve) => {
        try {
            const tx = db.transaction(AVATARA_IDB_STORE, "readwrite");
            tx.objectStore(AVATARA_IDB_STORE).put(snapshot, AVATARA_IDB_RECORD_KEY);
            tx.oncomplete = () => {
                db.close();
                resolve(true);
            };
            tx.onerror = () => {
                db.close();
                resolve(false);
            };
            tx.onabort = () => {
                db.close();
                resolve(false);
            };
        }
        catch {
            db.close();
            resolve(false);
        }
    });
}
function getSafeLocalStorage(injected) {
    if (injected)
        return injected;
    try {
        if (typeof window !== "undefined" && window.localStorage) {
            return window.localStorage;
        }
    }
    catch {
    }
    return null;
}
function readFallbackLocalStorage(storage) {
    if (!storage)
        return null;
    try {
        const raw = storage.getItem(AVATARA_FALLBACK_STORAGE_KEY);
        if (!raw)
            return null;
        return parseAvataraBackupJson(raw);
    }
    catch {
        return null;
    }
}
function writeFallbackLocalStorage(snapshot, storage) {
    if (!storage)
        return;
    try {
        storage.setItem(AVATARA_FALLBACK_STORAGE_KEY, JSON.stringify(snapshot));
    }
    catch {
    }
}
function writeMetaMirror(snapshot, storage) {
    if (!storage)
        return;
    try {
        storage.setItem(AVATARA_META_STORAGE_KEY, JSON.stringify(buildProgressMetaMirror(snapshot)));
    }
    catch {
    }
}
export class AvataraProgressStore {
    channel = null;
    injectedStorage;
    constructor(storage) {
        this.injectedStorage = storage ?? null;
        try {
            if (typeof BroadcastChannel !== "undefined") {
                this.channel = new BroadcastChannel(AVATARA_SYNC_CHANNEL);
            }
        }
        catch {
            this.channel = null;
        }
    }
    get storage() {
        return getSafeLocalStorage(this.injectedStorage);
    }
    async load() {
        const [idbSnap, lsSnap] = await Promise.all([
            readIdbSnapshot(),
            Promise.resolve(readFallbackLocalStorage(this.storage)),
        ]);
        if (idbSnap && lsSnap) {
            return idbSnap.updatedAt >= lsSnap.updatedAt ? idbSnap : mergeAvataraProgress(idbSnap, lsSnap);
        }
        return idbSnap ?? lsSnap ?? createEmptyAvataraProgress();
    }
    async save(snapshot) {
        const normalized = normalizeAvataraProgress({ ...snapshot, updatedAt: Date.now() });
        await writeIdbSnapshot(normalized);
        writeFallbackLocalStorage(normalized, this.storage);
        writeMetaMirror(normalized, this.storage);
        try {
            this.channel?.postMessage({ type: "updated", updatedAt: normalized.updatedAt });
        }
        catch {
        }
        return normalized;
    }
    async clear() {
        const empty = createEmptyAvataraProgress();
        await writeIdbSnapshot(empty);
        const st = this.storage;
        if (!st)
            return;
        try {
            st.removeItem(AVATARA_FALLBACK_STORAGE_KEY);
            st.removeItem(AVATARA_META_STORAGE_KEY);
        }
        catch {
        }
    }
    subscribeExternal(onExternalUpdate) {
        if (!this.channel)
            return () => { };
        const handler = () => onExternalUpdate();
        this.channel.addEventListener("message", handler);
        return () => {
            this.channel?.removeEventListener("message", handler);
        };
    }
}
//# sourceMappingURL=storage.js.map