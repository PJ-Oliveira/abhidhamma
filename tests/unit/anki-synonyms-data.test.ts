import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseSynonyms, synonymsOf, SYNONYM_MAX } from "../../src/abhidhammavatara/synonyms";

const ROOT = resolve(__dirname, "../..");
const raw = JSON.parse(
  readFileSync(resolve(ROOT, "data/srs/abhidhammavatara_synonyms.json"), "utf-8"),
);
const maps = parseSynonyms(raw);
const pt = maps?.get("pt");

describe("Verse Quest / Anki synonym data (pt)", () => {
  it("is a schema v1 file with a pt map", () => {
    expect(raw.schemaVersion).toBe(1);
    expect(maps).not.toBeNull();
    expect(pt).toBeDefined();
  });

  it("gives every entry 2 to 3 short, distinct synonyms", () => {
    const entries = Object.entries(raw.pt as Record<string, string[]>);
    expect(entries.length).toBeGreaterThan(6000);
    for (const [word, list] of entries) {
      expect(list.length, word).toBeGreaterThanOrEqual(2);
      expect(list.length, word).toBeLessThanOrEqual(SYNONYM_MAX);
      expect(new Set(list.map((s) => s.toLowerCase())).size, word).toBe(list.length);
      for (const s of list) {
        expect(s.trim().length, word).toBeGreaterThan(0);
        expect(s.length, `${word}: ${s}`).toBeLessThanOrEqual(40);
      }
    }
  });

  it("covers every Pāli word that appears in the verses", () => {
    const verses = JSON.parse(
      readFileSync(resolve(ROOT, "data/srs/abhidhammavatara_verses.json"), "utf-8"),
    ).verses as Array<{ p?: string[]; lines?: string[] }>;
    const wordRe = /[\p{L}\p{M}]+/gu;
    const missing = new Set<string>();
    for (const v of verses) {
      const lines = v.p ?? v.lines ?? [];
      for (const w of lines.join(" ").match(wordRe) ?? []) {
        if (synonymsOf(pt!, w).length === 0) missing.add(w);
      }
    }
    expect([...missing]).toEqual([]);
  });
});
