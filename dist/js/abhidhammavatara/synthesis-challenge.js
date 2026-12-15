import { CITTA_TILES_89, getCascadeFilterOptions, PARAMATTHA_TILE_MAP, PARAMATTHA_TILES_170, } from "./synthesis-catalog.js?v=2592b205";
import { CETASIKA_TILES_52 } from "./synthesis-catalog-dhammas.js?v=2592b205";
import { evaluateEdgeCompatibility, oppositeEdge } from "./synthesis-engine.js?v=2592b205";
import { CHALLENGE_KINDS, } from "./synthesis-types.js?v=2592b205";
export function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function pick(arr, rng) {
    return arr[Math.floor(rng() * arr.length)];
}
function shuffle(arr, rng) {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}
export const CONCOMITANCE_OPTION_COUNT = 8;
export function generateConcomitanceChallenge(rng = Math.random) {
    const citta = pick(CITTA_TILES_89, rng);
    const allowed = citta.profile.allowedCetasikaIds.filter((id) => PARAMATTHA_TILE_MAP.has(id));
    const allowedSet = new Set(allowed);
    const invalidPool = CETASIKA_TILES_52.map((t) => t.id).filter((id) => !allowedSet.has(id));
    let nValid = Math.min(allowed.length, 3 + Math.floor(rng() * 2));
    const nInvalid = Math.min(invalidPool.length, CONCOMITANCE_OPTION_COUNT - nValid);
    nValid = Math.min(allowed.length, CONCOMITANCE_OPTION_COUNT - nInvalid);
    const validIds = shuffle(allowed, rng).slice(0, nValid);
    const invalidIds = shuffle(invalidPool, rng).slice(0, nInvalid);
    return {
        kind: "concomitance",
        cittaId: citta.id,
        optionIds: shuffle([...validIds, ...invalidIds], rng),
        validIds,
    };
}
export function evaluateConcomitance(challenge, selectedIds) {
    const citta = PARAMATTHA_TILE_MAP.get(challenge.cittaId);
    const valid = new Set(challenge.validIds);
    const selected = new Set(selectedIds);
    const options = challenge.optionIds.map((id) => {
        const tile = PARAMATTHA_TILE_MAP.get(id);
        const isValid = valid.has(id);
        return {
            id,
            selected: selected.has(id),
            valid: isValid,
            correct: selected.has(id) === isValid,
            verdict: evaluateEdgeCompatibility(tile, "left", citta, "right"),
        };
    });
    const total = options.length;
    const correctCount = options.filter((o) => o.correct).length;
    const perfect = correctCount === total;
    const score = Math.max(0, Math.round((100 * (2 * correctCount - total)) / total));
    return { perfect, correctCount, total, score, options };
}
export const PAIR_CORRECT_SCORE = 60;
const BY_KIND = (kind) => PARAMATTHA_TILES_170.filter((t) => t.profile.kind === kind);
const CITTAS = BY_KIND("citta");
const CETASIKAS = BY_KIND("cetasika");
const RUPAS = BY_KIND("rupa");
const SIDES = ["top", "right", "bottom", "left"];
const VALID_SCENARIOS = [
    [CITTAS, CETASIKAS],
    [CETASIKAS, CETASIKAS],
    [RUPAS, RUPAS],
];
const ANY_SCENARIOS = [
    ...VALID_SCENARIOS,
    [PARAMATTHA_TILES_170, PARAMATTHA_TILES_170],
    [CITTAS, RUPAS],
];
export function generatePairChallenge(rng = Math.random) {
    const wantCompatible = rng() < 0.5;
    const scenarios = wantCompatible ? VALID_SCENARIOS : ANY_SCENARIOS;
    let last;
    for (let attempt = 0; attempt < 400; attempt++) {
        const [poolA, poolB] = pick(scenarios, rng);
        const a = pick(poolA, rng);
        const b = pick(poolB, rng);
        if (a.id === b.id)
            continue;
        const movingSide = pick(SIDES, rng);
        const anchorSide = oppositeEdge(movingSide);
        const verdict = evaluateEdgeCompatibility(a, movingSide, b, anchorSide);
        last = { kind: "pair", movingId: a.id, movingSide, anchorId: b.id, anchorSide, verdict };
        if (verdict.compatible === wantCompatible)
            return last;
    }
    if (last)
        return last;
    const a = CETASIKAS[0];
    const b = CITTAS[0];
    return { kind: "pair", movingId: a.id, movingSide: "left", anchorId: b.id, anchorSide: "right", verdict: evaluateEdgeCompatibility(a, "left", b, "right") };
}
export const CLASSIFY_CATEGORY_SCORE = 20;
export const CLASSIFY_DIVISION_SCORE = 40;
export const CLASSIFY_CATEGORIES = ["citta", "cetasika", "rupa", "nibbana"];
const CLASSIFY_WEIGHTS = [
    ["citta", 35],
    ["cetasika", 32],
    ["rupa", 28],
    ["nibbana", 5],
];
export function generateClassifyChallenge(rng = Math.random) {
    let roll = rng() * 100;
    let category = "nibbana";
    for (const [cat, weight] of CLASSIFY_WEIGHTS) {
        if (roll < weight) {
            category = cat;
            break;
        }
        roll -= weight;
    }
    const pool = PARAMATTHA_TILES_170.filter((t) => t.hierarchy.category === category);
    return { kind: "classify", tileId: pick(pool, rng).id };
}
export function getClassifyDivisionOptions(category, lang) {
    return getCascadeFilterOptions({ category, divisionId: "all", subgroupId: "all", query: "" }, lang).divisions;
}
export function evaluateClassify(challenge, category, divisionId, usedHint) {
    const tile = PARAMATTHA_TILE_MAP.get(challenge.tileId);
    const categoryCorrect = category === tile.hierarchy.category;
    const divisionCorrect = categoryCorrect && divisionId === tile.hierarchy.divisionId;
    const raw = (categoryCorrect ? CLASSIFY_CATEGORY_SCORE : 0) + (divisionCorrect ? CLASSIFY_DIVISION_SCORE : 0);
    return {
        categoryCorrect,
        divisionCorrect,
        correct: categoryCorrect && divisionCorrect,
        score: usedHint ? Math.round(raw / 2) : raw,
        correctCategory: tile.hierarchy.category,
        correctDivisionId: tile.hierarchy.divisionId,
    };
}
export function createEmptyChallengeStats() {
    return {
        streak: 0,
        bestStreak: 0,
        kinds: {
            concomitance: { answered: 0, correct: 0, score: 0 },
            pair: { answered: 0, correct: 0, score: 0 },
            classify: { answered: 0, correct: 0, score: 0 },
        },
    };
}
export function recordChallengeResult(stats, kind, correct, points) {
    const prev = stats.kinds[kind];
    const streak = correct ? stats.streak + 1 : 0;
    return {
        streak,
        bestStreak: Math.max(stats.bestStreak, streak),
        kinds: {
            ...stats.kinds,
            [kind]: { answered: prev.answered + 1, correct: prev.correct + (correct ? 1 : 0), score: prev.score + points },
        },
    };
}
export function summarizeChallengeStats(stats) {
    return CHALLENGE_KINDS.reduce((acc, k) => ({
        score: acc.score + stats.kinds[k].score,
        answered: acc.answered + stats.kinds[k].answered,
        correct: acc.correct + stats.kinds[k].correct,
    }), { score: 0, answered: 0, correct: 0 });
}
export function sanitizeChallengeStats(raw) {
    const empty = createEmptyChallengeStats();
    if (!raw || typeof raw !== "object")
        return empty;
    const obj = raw;
    const int = (v) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
    const kindsRaw = obj.kinds && typeof obj.kinds === "object" ? obj.kinds : {};
    const kinds = { ...empty.kinds };
    for (const k of CHALLENGE_KINDS) {
        const r = kindsRaw[k] && typeof kindsRaw[k] === "object" ? kindsRaw[k] : {};
        const answered = int(r.answered);
        kinds[k] = { answered, correct: Math.min(int(r.correct), answered), score: int(r.score) };
    }
    const streak = int(obj.streak);
    return { streak, bestStreak: Math.max(int(obj.bestStreak), streak), kinds };
}
export function mergeChallengeStats(newer, older) {
    const kinds = { ...newer.kinds };
    for (const k of CHALLENGE_KINDS) {
        const a = newer.kinds[k];
        const b = older.kinds[k];
        kinds[k] = {
            answered: Math.max(a.answered, b.answered),
            correct: Math.max(a.correct, b.correct),
            score: Math.max(a.score, b.score),
        };
    }
    return { streak: newer.streak, bestStreak: Math.max(newer.bestStreak, older.bestStreak), kinds };
}
export function evaluatePair(challenge, answerCompatible) {
    const correct = answerCompatible === challenge.verdict.compatible;
    return { correct, score: correct ? PAIR_CORRECT_SCORE : 0, verdict: challenge.verdict };
}
//# sourceMappingURL=synthesis-challenge.js.map