export const PALI_WORD_SRC = "[A-Za-zāīūṃṁṅñṭḍṇḷĀĪŪṂṀṄÑṬḌṆḶçÇéáíóúüãõâêôÁÉÍÓÚÜÃÕÂÊÔ]+(?:[’'][A-Za-zāīūṃṁṅñṭḍṇḷĀĪŪṂṀṄÑṬḌṆḶçÇéáíóúüãõâêôÁÉÍÓÚÜÃÕÂÊÔ]+)*";
const FLAGS = new Set(["r", "t", "d"]);
const isRecord = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const isLabel = (x) => isRecord(x) && typeof x.pt === "string" && typeof x.en === "string" && typeof x.es === "string";
export function parseWordGloss(raw) {
    if (!isRecord(raw) || raw.schemaVersion !== 1 || !isRecord(raw.forms))
        return null;
    const out = new Map();
    for (const [word, value] of Object.entries(raw.forms)) {
        if (!Array.isArray(value) || value.length !== 4)
            continue;
        const [pt, en, es, flag] = value;
        if (typeof pt !== "string" || typeof en !== "string" || typeof es !== "string" || typeof flag !== "string" || !FLAGS.has(flag))
            continue;
        out.set(word, { text: { pt, en, es }, flag: flag });
    }
    return out;
}
export function glossOf(map, word) {
    return map.get(word) ?? map.get(word.toLowerCase()) ?? null;
}
export function parseSkeleton(raw) {
    if (!isRecord(raw) || raw.schemaVersion !== 1 || !Array.isArray(raw.nodes) || !Array.isArray(raw.verses))
        return null;
    const nodes = new Map();
    for (const x of raw.nodes) {
        if (!isRecord(x) || typeof x.id !== "string" || typeof x.pali !== "string" || !isLabel(x.label))
            return null;
        if (x.parent !== null && typeof x.parent !== "string")
            return null;
        const tiles = x.tiles === undefined ? [] : x.tiles;
        if (!Array.isArray(tiles) || !tiles.every((t) => typeof t === "string"))
            return null;
        nodes.set(x.id, { id: x.id, parent: x.parent, pali: x.pali, label: x.label, tiles: tiles });
    }
    const children = new Map();
    const roots = new Map();
    for (const node of nodes.values()) {
        if (node.parent === null) {
            const m = /^c(\d+)$/.exec(node.id);
            if (!m)
                return null;
            roots.set(Number(m[1]), node.id);
            continue;
        }
        if (!nodes.has(node.parent))
            return null;
        const list = children.get(node.parent) ?? [];
        list.push(node.id);
        children.set(node.parent, list);
    }
    const verses = new Map();
    const versesByNode = new Map();
    for (const x of raw.verses) {
        if (!isRecord(x) || typeof x.n !== "number" || typeof x.node !== "string" || !nodes.has(x.node))
            return null;
        const tiles = x.tiles === undefined ? [] : x.tiles;
        if (!Array.isArray(tiles) || !tiles.every((t) => typeof t === "string"))
            return null;
        if (x.cue !== undefined && typeof x.cue !== "string")
            return null;
        verses.set(x.n, { n: x.n, node: x.node, tiles: tiles, cue: x.cue ?? null });
        const list = versesByNode.get(x.node) ?? [];
        list.push(x.n);
        versesByNode.set(x.node, list);
    }
    for (const list of versesByNode.values())
        list.sort((a, b) => a - b);
    return { nodes, children, verses, versesByNode, roots };
}
export function nodePath(sk, id) {
    const path = [];
    let cur = sk.nodes.get(id);
    const seen = new Set();
    while (cur && !seen.has(cur.id)) {
        seen.add(cur.id);
        path.unshift(cur);
        cur = cur.parent === null ? undefined : sk.nodes.get(cur.parent);
    }
    return path;
}
export function groupNodeOf(sk, id) {
    const path = nodePath(sk, id);
    for (let i = path.length - 1; i >= 0; i--) {
        if (path[i].tiles.length > 0)
            return path[i];
    }
    return null;
}
export function tokenizeLine(line) {
    const re = new RegExp(PALI_WORD_SRC, "g");
    const out = [];
    let last = 0;
    for (const m of line.matchAll(re)) {
        const at = m.index ?? 0;
        if (at > last)
            out.push({ text: line.slice(last, at), word: false });
        out.push({ text: m[0], word: true });
        last = at + m[0].length;
    }
    if (last < line.length)
        out.push({ text: line.slice(last), word: false });
    return out;
}
//# sourceMappingURL=skeleton-engine.js.map