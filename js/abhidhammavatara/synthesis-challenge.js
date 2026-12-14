import { CITTA_TILES_89, PARAMATTHA_TILE_MAP, PARAMATTHA_TILES_170 } from "./synthesis-catalog.js?v=10e040af";
import { CETASIKA_TILES_52 } from "./synthesis-catalog-dhammas.js?v=10e040af";
import { evaluateEdgeCompatibility, oppositeEdge } from "./synthesis-engine.js?v=10e040af";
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
export function evaluatePair(challenge, answerCompatible) {
    const correct = answerCompatible === challenge.verdict.compatible;
    return { correct, score: correct ? PAIR_CORRECT_SCORE : 0, verdict: challenge.verdict };
}
//# sourceMappingURL=synthesis-challenge.js.map