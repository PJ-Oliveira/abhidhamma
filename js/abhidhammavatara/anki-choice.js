export const CHOICE_DISTRACTORS = 3;
const NEAREST_POOL = 12;
export function seededRandom(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function shuffled(items, rnd) {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}
function distance(card, other) {
    const chapter = card.chapter === other.chapter ? 0 : 1;
    return chapter * 1e9 + Math.abs(card.words - other.words) * 1e4 + Math.abs(card.n - other.n);
}
export function buildAvataraChoice(deck, card, lang, rnd = seededRandom(card.n)) {
    const right = card.tr[lang];
    const seen = new Set([right]);
    const near = [];
    const ranked = deck.cards
        .filter((c) => c.n !== card.n)
        .slice()
        .sort((a, b) => distance(card, a) - distance(card, b) || a.n - b.n);
    for (const other of ranked) {
        if (near.length >= NEAREST_POOL)
            break;
        const text = other.tr[lang];
        if (!text || seen.has(text))
            continue;
        seen.add(text);
        near.push(text);
    }
    const wrong = shuffled(near, rnd).slice(0, CHOICE_DISTRACTORS);
    const options = shuffled([right, ...wrong], rnd);
    return { correct: options.indexOf(right), options };
}
//# sourceMappingURL=anki-choice.js.map