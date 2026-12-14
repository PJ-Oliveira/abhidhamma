const MAX_PAIRS = 5000;
export function pairKey(a, b) {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
}
export function recordConfusion(log, a, b) {
    if (a === b)
        return log;
    const k = pairKey(a, b);
    return { ...log, [k]: (log[k] ?? 0) + 1 };
}
export function isConfused(log, a, b) {
    return a !== b && (log[pairKey(a, b)] ?? 0) > 0;
}
export function spreadConfusables(items, keyOf, log) {
    if (Object.keys(log).length === 0 || items.length < 3)
        return [...items];
    const rest = [...items];
    const out = [];
    while (rest.length > 0) {
        const prev = out.length > 0 ? keyOf(out[out.length - 1]) : null;
        let idx = prev === null ? 0 : rest.findIndex((it) => !isConfused(log, prev, keyOf(it)));
        if (idx < 0)
            idx = 0;
        out.push(rest.splice(idx, 1)[0]);
    }
    return out;
}
export function sanitizeConfusionLog(raw) {
    const out = {};
    if (!raw || typeof raw !== "object")
        return out;
    for (const [k, v] of Object.entries(raw)) {
        if (Object.keys(out).length >= MAX_PAIRS)
            break;
        if (!k.includes("|") || typeof v !== "number" || !Number.isFinite(v) || v <= 0)
            continue;
        out[k] = Math.floor(v);
    }
    return out;
}
export function mergeConfusionLogs(a, b) {
    const out = { ...a };
    for (const [k, v] of Object.entries(b))
        out[k] = Math.max(out[k] ?? 0, v);
    return out;
}
//# sourceMappingURL=confusion-engine.js.map