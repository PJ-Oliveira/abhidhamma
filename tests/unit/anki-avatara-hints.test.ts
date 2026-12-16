import { describe, it, expect, vi } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  buildAvataraAnkiDeck,
  createEmptyAvataraAnkiState,
  parseVerseHints,
} from "../../src/abhidhammavatara/anki-engine.js";
import { AvataraAnkiView, type AvataraAnkiViewData } from "../../src/abhidhammavatara/anki-view.js";
import { parseVerseBank } from "../../src/abhidhammavatara/verse-quest-engine.js";
import type { VerseItem } from "../../src/abhidhammavatara/verse-quest-types.js";

const ROOT = path.resolve(__dirname, "../..");
const readJson = (rel: string): unknown => JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));

const VERSES: readonly VerseItem[] = (() => {
  const bank = parseVerseBank(readJson("data/srs/abhidhammavatara_verses.json"));
  if (!bank) throw new Error("verse bank failed to parse");
  return bank;
})();

const NOW = Date.UTC(2026, 0, 10, 12, 0, 0);

const gloss = (pt: string, en: string, es: string) => ({ pt, en, es });

describe("parseVerseHints", () => {
  it("reads well-formed hints keyed by verse number", () => {
    const map = parseVerseHints({
      verses: [{ n: 9, hints: [{ word: "rūpaṃ", gloss: gloss("matéria", "matter", "materia") }] }],
    });
    expect(map?.get(9)).toEqual([{ word: "rūpaṃ", gloss: gloss("matéria", "matter", "materia") }]);
  });

  it("skips malformed hints and verses without usable hints instead of failing", () => {
    const map = parseVerseHints({
      verses: [
        { n: 1, hints: [{ word: "", gloss: gloss("a", "a", "a") }, { word: "x", gloss: { pt: "só português" } }] },
        { n: 2, hints: [{ word: "ok", gloss: gloss("bom", "good", "bueno") }, null] },
        { n: "3", hints: [] },
      ],
    });
    expect(map?.has(1)).toBe(false);
    expect(map?.get(2)).toHaveLength(1);
    expect(map?.has(3)).toBe(false);
  });

  it("returns null when the file is not the expected shape", () => {
    expect(parseVerseHints(null)).toBeNull();
    expect(parseVerseHints({ verses: "nope" })).toBeNull();
  });
});

describe("generated hints file (data/srs/abhidhammavatara_hints.json)", () => {
  const file = readJson("data/srs/abhidhammavatara_hints.json") as {
    verses: { n: number; hints: { line: number; word: string; gloss: Record<string, string> }[] }[];
  };
  const byN = new Map(VERSES.map((v) => [v.n, v]));
  const fold = (w: string) => w.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const POLICY = ["kilesa", "kusala", "akusala", "vedana", "sanna", "panna", "dukkha", "tanha", "upadana", "samadhi", "jhana", "ottappa", "sahajata", "sappatigha", "piti", "paticcasamuppada"];
  const UNTRANSLATABLE = ["buddha", "dhamma", "tathāgata", "abhidhamma", "piṭaka", "bhikkhu", "deva", "saṅgha", "citta", "cetasika"];

  it("covers every verse once", () => {
    expect(file.verses).toHaveLength(VERSES.length);
    expect(new Set(file.verses.map((v) => v.n)).size).toBe(VERSES.length);
  });

  it("points each hint at a real word in its verse, never the first word of a pāda", () => {
    for (const entry of file.verses) {
      const verse = byN.get(entry.n)!;
      for (const h of entry.hints) {
        const line = verse.lines[h.line];
        expect(line, `verse ${entry.n} line ${h.line}`).toBeDefined();
        if (entry.n <= 7) {
          // Hand-curated chapter 0 may point inside a compound (e.g. "anuttaraṃ" in "tathāgatamanuttaraṃ").
          expect(line!.includes(h.word), `verse ${entry.n}`).toBe(true);
          continue;
        }
        const words = line!.match(/[A-Za-zāīūṃṁṅñṭḍṇḷĀĪŪṂṀṄÑṬḌṆḶ]+/g) ?? [];
        expect(words.slice(1), `verse ${entry.n}`).toContain(h.word);
      }
    }
  });

  it("gives every hint a gloss in pt, en and es, and never hints the already-known words", () => {
    for (const entry of file.verses) {
      for (const h of entry.hints) {
        expect(h.gloss.pt && h.gloss.en && h.gloss.es, `verse ${entry.n} ${h.word}`).toBeTruthy();
        // Known words (and forms or compounds built on them) are never hinted.
        expect(UNTRANSLATABLE.some((stem) => h.word.toLowerCase().includes(stem)), `verse ${entry.n} ${h.word}`).toBe(false);
        // Terms of the "never translated" policy are never hinted either.
        expect(POLICY.some((term) => fold(h.word).startsWith(term)), `verse ${entry.n} ${h.word}`).toBe(false);
      }
    }
  });

  it("hints at least a quarter of each verse's unknown words, as the generator reports", () => {
    const q = (file as unknown as { quality: Record<string, number> }).quality;
    const none = new Set(q.versesWithNothingToHint as unknown as number[]);
    // Generated verses (1–7 are hand-curated) minus the ones with nothing to hint.
    expect(q.versesChecked + none.size).toBe(VERSES.length - 7);
    expect(q.minHintShare).toBeGreaterThanOrEqual(0.25);
    expect(q.versesBelowTarget).toBe(0);
    // A verse may have no hint only when every content word is known, grammar or pāda-initial.
    expect(q.versesWithoutHints).toBe((q.versesWithNothingToHint as unknown as number[]).length);
    expect(q.versesWithoutHints).toBeLessThanOrEqual(5);
    expect(q.hintCount).toBe(file.verses.reduce((sum, v) => sum + v.hints.length, 0));
  });

  it("gives every verse at least one hint and never more hints than the verse has words", () => {
    for (const entry of file.verses) {
      const none = new Set((file as unknown as { quality: { versesWithNothingToHint: number[] } }).quality.versesWithNothingToHint);
      expect(entry.hints.length, `verse ${entry.n}`).toBeGreaterThanOrEqual(none.has(entry.n) ? 0 : 1);
      const wordCount = byN.get(entry.n)!.lines.join(" ").match(/[A-Za-zāīūṃṁṅñṭḍṇḷĀĪŪṂṀṄÑṬḌṆḶ]+/g)!.length;
      expect(entry.hints.length, `verse ${entry.n}`).toBeLessThanOrEqual(wordCount);
    }
  });
});

describe("Anki card shows key-word hints on the front", () => {
  const deck = buildAvataraAnkiDeck(VERSES);

  function data(hints: AvataraAnkiViewData["hints"], lang: AvataraAnkiViewData["lang"] = "pt"): AvataraAnkiViewData {
    return {
      deck,
      state: createEmptyAvataraAnkiState(NOW),
      lang,
      chapterInfo: new Map(),
      loadFailed: false,
      nowMs: NOW,
      hints,
    };
  }

  /** Opens the first card of chapter 0 (the easiest prologue verse) and returns its verse number. */
  function openFirstPrologueCard(view: AvataraAnkiView, host: HTMLElement, d: AvataraAnkiViewData): number {
    const first = deck.byChapter.get(0)![0]!;
    view.render(host, d, { onUpdate: vi.fn() });
    host.querySelector<HTMLButtonElement>('[data-anki-start="0"]')!.click();
    return first.n;
  }

  it("lists the verse's hints in the UI language before the translation is revealed", () => {
    const host = document.createElement("div");
    const view = new AvataraAnkiView();
    const n = deck.byChapter.get(0)![0]!.n;
    const hints = new Map([[n, [{ word: "anuttaraṃ", gloss: gloss("insuperável", "unsurpassed", "insuperable") }]]]);
    openFirstPrologueCard(view, host, data(hints, "en"));
    const box = host.querySelector(".av-anki-hints");
    expect(box).not.toBeNull();
    expect(box!.textContent).toContain("anuttaraṃ");
    expect(box!.textContent).toContain("unsurpassed");
    expect(box!.textContent).not.toContain("insuperável");
    expect(host.querySelector("[data-anki-reveal]")).not.toBeNull();
  });

  it("shows no hint box when the verse has no hints", () => {
    const host = document.createElement("div");
    openFirstPrologueCard(new AvataraAnkiView(), host, data(new Map()));
    expect(host.querySelector(".av-anki-hints")).toBeNull();
  });
});
