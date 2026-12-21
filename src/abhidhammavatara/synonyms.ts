import type { AvataraLang } from "./types.js";

/** Per word (as it appears in the Pāli text): 2 to 3 near-synonyms in one language. */
export type SynonymMap = ReadonlyMap<string, readonly string[]>;

export const SYNONYM_MAX = 3;

const LANGS: readonly AvataraLang[] = ["pt", "en", "es"];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Tolerant reader for data/srs/abhidhammavatara_synonyms.json. Shape: `{ schemaVersion: 1, pt: { word: [...] } }`.
 * Malformed entries are skipped; returns null only when the file is not the expected shape at all.
 */
export function parseSynonyms(raw: unknown): ReadonlyMap<AvataraLang, SynonymMap> | null {
  if (!isRecord(raw) || raw.schemaVersion !== 1) return null;
  const out = new Map<AvataraLang, SynonymMap>();
  for (const lang of LANGS) {
    const table = raw[lang];
    const map = new Map<string, readonly string[]>();
    if (isRecord(table)) {
      for (const [word, list] of Object.entries(table)) {
        if (!Array.isArray(list)) continue;
        const alts = list.filter((x): x is string => typeof x === "string" && x.trim() !== "").slice(0, SYNONYM_MAX);
        if (alts.length > 0) map.set(word, alts);
      }
    }
    out.set(lang, map);
  }
  return out;
}

/** Synonyms for one word; exact spelling first, then lowercase, like the word-gloss lookup. */
export function synonymsOf(map: SynonymMap | null | undefined, word: string): readonly string[] {
  if (!map) return [];
  return map.get(word) ?? map.get(word.toLowerCase()) ?? [];
}
