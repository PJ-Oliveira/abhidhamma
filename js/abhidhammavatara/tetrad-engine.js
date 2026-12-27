import { PARAMATTHA_TILES_170 } from "./synthesis-catalog.js?v=f22494e1";
import { applyVerseOutcome, isDue } from "./verse-quest-engine.js?v=f22494e1";
import { recordConfusion, spreadConfusables } from "./confusion-engine.js?v=f22494e1";
export const TETRAD_SIDES = ["top", "right", "bottom", "left"];
export const TETRAD_LABELS = {
    top: { pt: "Característica (lakkhaṇa)", en: "Characteristic (lakkhaṇa)", es: "Característica (lakkhaṇa)" },
    right: { pt: "Função (rasa)", en: "Function (rasa)", es: "Función (rasa)" },
    bottom: { pt: "Manifestação (paccupaṭṭhāna)", en: "Manifestation (paccupaṭṭhāna)", es: "Manifestación (paccupaṭṭhāna)" },
    left: { pt: "Causa próxima (padaṭṭhāna)", en: "Proximate cause (padaṭṭhāna)", es: "Causa próxima (padaṭṭhāna)" },
};
export const TETRAD_CHOOSE_LEVEL = 1;
export const TETRAD_TYPE_LEVEL = 3;
export const TETRAD_SESSION = 10;
const TILE = new Map(PARAMATTHA_TILES_170.map((t) => [t.id, t]));
export function tetradKey(tileId, side) {
    return `${tileId}:${side}`;
}
export function allTetradItems() {
    return PARAMATTHA_TILES_170.flatMap((t) => TETRAD_SIDES.map((side) => ({ key: tetradKey(t.id, side), tileId: t.id, side })));
}
export function tetradTile(item) {
    return TILE.get(item.tileId);
}
export function tetradModeFor(state) {
    return state && state.level >= 1 ? "type" : "choose";
}
export function tetradMastered(state) {
    return !!state && state.level >= TETRAD_TYPE_LEVEL && state.intervalDays >= 14;
}
export function tetradChoices(item, lang, rng = Math.random) {
    const tile = tetradTile(item);
    const correct = tile.edges[item.side].attribute[lang];
    const pool = PARAMATTHA_TILES_170.filter((t) => t.id !== item.tileId)
        .map((t) => t.edges[item.side].attribute[lang])
        .filter((text, i, all) => text !== correct && all.indexOf(text) === i);
    const picked = [];
    const copy = [...pool];
    while (picked.length < 3 && copy.length > 0) {
        const j = Math.floor(rng() * copy.length);
        picked.push(copy.splice(j, 1)[0]);
    }
    const all = [correct, ...picked];
    for (let i = all.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [all[i], all[j]] = [all[j], all[i]];
    }
    return all;
}
export function foldTerm(text) {
    return text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}]+/gu, "").toLowerCase();
}
export function acceptTerm(typed, paliLabel) {
    const t = foldTerm(typed);
    if (t.length === 0)
        return false;
    if (t === foldTerm(paliLabel))
        return true;
    return paliLabel.split(/[·/,;]/).some((seg) => foldTerm(seg) !== "" && foldTerm(seg) === t);
}
export function evaluateTetradChoose(item, lang, chosenText) {
    const ok = chosenText === tetradTile(item).edges[item.side].attribute[lang];
    return { passed: ok, accuracy: ok ? 1 : 0, exact: ok };
}
export function evaluateTetradType(item, typed) {
    const ok = acceptTerm(typed, tetradTile(item).edges[item.side].paliLabel);
    return { passed: ok, accuracy: ok ? 1 : 0, exact: ok };
}
export function buildTetradSession(progress, now, size = TETRAD_SESSION, rng = Math.random) {
    const all = allTetradItems();
    const due = all
        .filter((it) => isDue(progress.tetrads[it.key], now))
        .sort((a, b) => progress.tetrads[a.key].dueAt - progress.tetrads[b.key].dueAt);
    const fresh = all.filter((it) => progress.tetrads[it.key] === undefined);
    const ordered = [...due.slice(0, size)];
    if (ordered.length < size) {
        const bySide = new Map(TETRAD_SIDES.map((s) => [s, []]));
        for (const it of fresh)
            bySide.get(it.side).push(it);
        for (const list of bySide.values()) {
            for (let i = list.length - 1; i > 0; i--) {
                const j = Math.floor(rng() * (i + 1));
                [list[i], list[j]] = [list[j], list[i]];
            }
        }
        while (ordered.length < size && [...bySide.values()].some((l) => l.length > 0)) {
            for (const side of TETRAD_SIDES) {
                const next = bySide.get(side).shift();
                if (next && ordered.length < size)
                    ordered.push(next);
            }
        }
    }
    return spreadConfusables(ordered, (it) => it.key, progress.confusions);
}
export function tetradKeyForText(item, lang, text) {
    const hit = PARAMATTHA_TILES_170.find((t) => t.edges[item.side].attribute[lang] === text);
    return hit ? tetradKey(hit.id, item.side) : undefined;
}
export function translateTetradChoice(item, text, from, to) {
    const own = tetradTile(item);
    const tile = own.edges[item.side].attribute[from] === text
        ? own
        : PARAMATTHA_TILES_170.find((t) => t.edges[item.side].attribute[from] === text);
    return tile ? tile.edges[item.side].attribute[to] : text;
}
export function applyTetradOutcome(progress, item, level, result, now, confusedWith) {
    const state = applyVerseOutcome(progress.tetrads[item.key], level, result, now);
    const confusions = confusedWith !== undefined && !result.passed
        ? recordConfusion(progress.confusions, item.key, confusedWith)
        : progress.confusions;
    return { ...progress, tetrads: { ...progress.tetrads, [item.key]: state }, confusions };
}
export function countTetradMastered(progress) {
    return Object.values(progress.tetrads).filter(tetradMastered).length;
}
//# sourceMappingURL=tetrad-engine.js.map