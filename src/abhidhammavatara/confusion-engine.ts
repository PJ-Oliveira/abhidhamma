/**
 * Confusion log: which two items the learner mixed up, counted per unordered pair.
 * Used to keep confusable items apart inside one session (interleaving).
 */

export type ConfusionLog = Readonly<Record<string, number>>;

const MAX_PAIRS = 5000;

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Counts one confusion between `a` (the item asked) and `b` (the item wrongly chosen). */
export function recordConfusion(log: ConfusionLog, a: string, b: string): ConfusionLog {
  if (a === b) return log;
  const k = pairKey(a, b);
  return { ...log, [k]: (log[k] ?? 0) + 1 };
}

export function isConfused(log: ConfusionLog, a: string, b: string): boolean {
  return a !== b && (log[pairKey(a, b)] ?? 0) > 0;
}

/**
 * Reorders items so that no two adjacent items form a confusable pair, when the
 * order allows it. Items keep their identity; the count never changes.
 * If no non-confusable item is left, the next item is used anyway.
 */
export function spreadConfusables<T>(items: readonly T[], keyOf: (item: T) => string, log: ConfusionLog): T[] {
  if (Object.keys(log).length === 0 || items.length < 3) return [...items];
  const rest = [...items];
  const out: T[] = [];
  while (rest.length > 0) {
    const prev = out.length > 0 ? keyOf(out[out.length - 1]!) : null;
    let idx = prev === null ? 0 : rest.findIndex((it) => !isConfused(log, prev, keyOf(it)));
    if (idx < 0) idx = 0;
    out.push(rest.splice(idx, 1)[0]!);
  }
  return out;
}

export function sanitizeConfusionLog(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (Object.keys(out).length >= MAX_PAIRS) break;
    if (!k.includes("|") || typeof v !== "number" || !Number.isFinite(v) || v <= 0) continue;
    out[k] = Math.floor(v);
  }
  return out;
}

export function mergeConfusionLogs(a: ConfusionLog, b: ConfusionLog): Record<string, number> {
  const out: Record<string, number> = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = Math.max(out[k] ?? 0, v);
  return out;
}
