// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PALI_WORD_SRC, glossOf, parseWordGloss } from "../../src/abhidhammavatara/skeleton-engine.js";

// Rule for the Anki verse back: every Pāli word has its meaning, except at most one word per verse,
// and that word is the one the verse's key-word hints explain.
const root = resolve(__dirname, "../..");
const read = (p: string) => JSON.parse(readFileSync(resolve(root, p), "utf-8"));

describe("Abhi-Avatāra Anki back: one unglossed word per verse at most, and it has a hint", () => {
  const words = parseWordGloss(read("data/srs/abhidhammavatara_words.json"));
  const verses = read("data/srs/abhidhammavatara_verses.json").verses as { n: number; p: string[] }[];
  const hints = new Map<number, { word: string }[]>(
    (read("data/srs/abhidhammavatara_hints.json").verses as { n: number; hints: { word: string }[] }[]).map((h) => [h.n, h.hints])
  );

  it("loads the word meanings", () => {
    expect(words).not.toBeNull();
  });

  it("leaves at most one word without a meaning in every verse, and hints it", () => {
    const re = new RegExp(PALI_WORD_SRC, "g");
    const offenders: string[] = [];
    for (const v of verses) {
      const missing = new Set<string>();
      for (const line of v.p) {
        for (const m of line.matchAll(re)) {
          const g = words && glossOf(words, m[0]);
          if (!g) missing.add(m[0]);
        }
      }
      if (missing.size > 1) offenders.push(`${v.n}: ${[...missing].join(", ")}`);
      for (const w of missing) {
        const hinted = (hints.get(v.n) ?? []).some((h) => h.word === w);
        if (!hinted) offenders.push(`${v.n}: ${w} has no hint`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
