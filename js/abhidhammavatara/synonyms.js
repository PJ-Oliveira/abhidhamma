export const SYNONYM_MAX = 3;
const LANGS = ["pt", "en", "es"];
function isRecord(v) {
    return typeof v === "object" && v !== null && !Array.isArray(v);
}
export function parseSynonyms(raw) {
    if (!isRecord(raw) || raw.schemaVersion !== 1)
        return null;
    const out = new Map();
    for (const lang of LANGS) {
        const table = raw[lang];
        const map = new Map();
        if (isRecord(table)) {
            for (const [word, list] of Object.entries(table)) {
                if (!Array.isArray(list))
                    continue;
                const alts = list.filter((x) => typeof x === "string" && x.trim() !== "").slice(0, SYNONYM_MAX);
                if (alts.length > 0)
                    map.set(word, alts);
            }
        }
        out.set(lang, map);
    }
    return out;
}
export function synonymsOf(map, word) {
    if (!map)
        return [];
    return map.get(word) ?? map.get(word.toLowerCase()) ?? [];
}
//# sourceMappingURL=synonyms.js.map