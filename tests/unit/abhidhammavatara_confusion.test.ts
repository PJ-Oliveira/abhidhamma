import { describe, expect, it } from "vitest";
import {
  isConfused,
  mergeConfusionLogs,
  pairKey,
  recordConfusion,
  sanitizeConfusionLog,
  spreadConfusables,
} from "../../src/abhidhammavatara/confusion-engine.js";
import { mulberry32 } from "../../src/abhidhammavatara/synthesis-challenge.js";
import { PARAMATTHA_TILES_170 } from "../../src/abhidhammavatara/synthesis-catalog.js";
import {
  allTetradItems,
  applyTetradOutcome,
  buildTetradSession,
  tetradKey,
  tetradKeyForText,
} from "../../src/abhidhammavatara/tetrad-engine.js";
import {
  buildDailySession,
  createEmptyVerseQuest,
  evaluateMeaning,
  mergeVerseQuest,
  parseVerseBank,
  recordVerseAnswer,
  sanitizeVerseQuest,
} from "../../src/abhidhammavatara/verse-quest-engine.js";
import type { ExerciseResult } from "../../src/abhidhammavatara/verse-quest-engine.js";
import type { VerseQuestProgress } from "../../src/abhidhammavatara/verse-quest-types.js";

const T0 = new Date(2026, 0, 10, 12, 0, 0).getTime();
const line = "Ekaṃ pādā, dve pādā.";
const bank = parseVerseBank({
  schemaVersion: 1,
  work: "t",
  count: 6,
  verses: [1, 2, 3, 4, 5, 6].map((n) => ({ n, c: 1, p: [line, line], t: { pt: `pt${n}`, en: `en${n}`, es: `es${n}` } })),
})!;
const wrong: ExerciseResult = { passed: false, accuracy: 0, exact: false };
const right: ExerciseResult = { passed: true, accuracy: 1, exact: true };

describe("confusion log", () => {
  it("builds order-independent pair keys", () => {
    expect(pairKey("verse:2", "verse:10")).toBe(pairKey("verse:10", "verse:2"));
    expect(pairKey("a", "b")).toBe("a|b");
  });

  it("counts confusions, ignores self-pairs, and answers isConfused both ways", () => {
    const once = recordConfusion({}, "verse:1", "verse:2");
    const twice = recordConfusion(once, "verse:2", "verse:1");
    expect(twice).toEqual({ "verse:1|verse:2": 2 });
    expect(recordConfusion(once, "verse:1", "verse:1")).toBe(once);
    expect(isConfused(twice, "verse:1", "verse:2")).toBe(true);
    expect(isConfused(twice, "verse:2", "verse:1")).toBe(true);
    expect(isConfused(twice, "verse:1", "verse:3")).toBe(false);
    expect(isConfused(twice, "verse:1", "verse:1")).toBe(false);
  });

  it("spreads confusable items apart without changing the items", () => {
    const items = ["a", "b", "c", "d"];
    const log = { "a|b": 1 };
    const out = spreadConfusables(items, (x) => x, log);
    expect([...out].sort()).toEqual(items);
    expect(out.findIndex((x) => x === "a") - out.findIndex((x) => x === "b")).not.toBe(1);
    expect(out.findIndex((x) => x === "b") - out.findIndex((x) => x === "a")).not.toBe(1);
  });

  it("returns a plain copy when there is nothing to separate", () => {
    const items = ["a", "b", "c"];
    const out = spreadConfusables(items, (x) => x, {});
    expect(out).toEqual(items);
    expect(out).not.toBe(items);
    expect(spreadConfusables(["a", "b"], (x) => x, { "a|b": 1 })).toEqual(["a", "b"]);
  });

  it("keeps the order when every remaining item is confusable with the previous one", () => {
    const log = { "a|b": 1, "a|c": 1 };
    expect(spreadConfusables(["a", "b", "c"], (x) => x, log)).toEqual(["a", "b", "c"]);
  });

  it("sanitizes stored logs and drops malformed entries", () => {
    expect(sanitizeConfusionLog(null)).toEqual({});
    expect(sanitizeConfusionLog("x")).toEqual({});
    expect(sanitizeConfusionLog({ "a|b": 2.9, nopipe: 3, "c|d": -1, "e|f": "2", "g|h": Infinity })).toEqual({ "a|b": 2 });
  });

  it("caps the number of stored pairs", () => {
    const big: Record<string, number> = {};
    for (let i = 0; i < 5200; i++) big[`k${i}|x`] = 1;
    expect(Object.keys(sanitizeConfusionLog(big))).toHaveLength(5000);
  });

  it("merges logs by the larger count per pair", () => {
    expect(mergeConfusionLogs({ "a|b": 1, "c|d": 4 }, { "a|b": 3, "e|f": 2 })).toEqual({ "a|b": 3, "c|d": 4, "e|f": 2 });
  });
});

describe("verse quest confusions", () => {
  it("records a wrong meaning choice as a confusion between the two verses", () => {
    const wrongChoice = evaluateMeaning({ level: 1, verseN: 1, optionVerseNs: [1, 2] } as never, 2);
    const out = recordVerseAnswer(bank, createEmptyVerseQuest(T0), 1, 1, wrongChoice, 0, T0, {
      confidence: "unsure",
      ms: 1000,
      confusedWith: 2,
    });
    expect(out.progress.confusions).toEqual({ "verse:1|verse:2": 1 });
  });

  it("does not record a confusion for a right answer or when no verse was chosen", () => {
    const ok = recordVerseAnswer(bank, createEmptyVerseQuest(T0), 1, 1, right, 0, T0, {
      confidence: "sure",
      ms: 1000,
      confusedWith: 1,
    });
    expect(ok.progress.confusions).toEqual({});
    const typed = recordVerseAnswer(bank, createEmptyVerseQuest(T0), 1, 3, wrong, 0, T0, { confidence: "sure", ms: 1000 });
    expect(typed.progress.confusions).toEqual({});
  });

  it("keeps fresh confusable verses apart in the daily session", () => {
    const progress = { ...createEmptyVerseQuest(T0), confusions: { "verse:1|verse:2": 3 } };
    const s = buildDailySession(bank, progress, T0, { size: 6, newLimit: 6 });
    expect(s).toHaveLength(6);
    const ns = s.map((x) => x.verseN);
    for (let i = 1; i < ns.length; i++) {
      expect(new Set([ns[i - 1], ns[i]])).not.toEqual(new Set([1, 2]));
    }
  });

  it("sanitizes and merges the confusion log with the rest of the progress", () => {
    const raw = { confusions: { "verse:1|verse:2": 2, bad: 1 } };
    const clean = sanitizeVerseQuest(raw, T0);
    expect(clean.confusions).toEqual({ "verse:1|verse:2": 2 });
    expect(sanitizeVerseQuest({}, T0).confusions).toEqual({});

    const older: VerseQuestProgress = { ...createEmptyVerseQuest(T0), confusions: { "verse:1|verse:2": 5 } };
    const newer: VerseQuestProgress = { ...createEmptyVerseQuest(T0 + 1), confusions: { "verse:3|verse:4": 1 } };
    expect(mergeVerseQuest(newer, older).confusions).toEqual({ "verse:1|verse:2": 5, "verse:3|verse:4": 1 });
  });
});

describe("four-criteria confusions", () => {
  it("finds the criterion whose text was chosen, on the same side", () => {
    const item = allTetradItems()[0]!;
    const own = PARAMATTHA_TILES_170.find((t) => t.id === item.tileId)!.edges[item.side].attribute.pt;
    const other = PARAMATTHA_TILES_170.find((t) => t.edges[item.side].attribute.pt !== own)!;
    const text = other.edges[item.side].attribute.pt;
    const found = tetradKeyForText(item, "pt", text)!;
    expect(found.endsWith(`:${item.side}`)).toBe(true);
    expect(PARAMATTHA_TILES_170.find((t) => found === tetradKey(t.id, item.side))!.edges[item.side].attribute.pt).toBe(text);
    expect(tetradKeyForText(item, "pt", "texto que não existe")).toBeUndefined();
  });

  it("records a confusion only for a wrong choice", () => {
    const item = allTetradItems()[0]!;
    const wrongT = applyTetradOutcome(createEmptyVerseQuest(T0), item, 1, wrong, T0, "ci_99:top");
    expect(wrongT.confusions).toEqual({ [pairKey(item.key, "ci_99:top")]: 1 });
    const rightT = applyTetradOutcome(createEmptyVerseQuest(T0), item, 1, right, T0, "ci_99:top");
    expect(rightT.confusions).toEqual({});
    const noChoice = applyTetradOutcome(createEmptyVerseQuest(T0), item, 3, wrong, T0);
    expect(noChoice.confusions).toEqual({});
  });

  it("keeps confusable criteria apart in the recall session", () => {
    const items = allTetradItems();
    const a = items[0]!.key;
    const b = items[1]!.key;
    const progress = { ...createEmptyVerseQuest(T0), confusions: { [pairKey(a, b)]: 1 } };
    const s = buildTetradSession(progress, T0, 10, mulberry32(7));
    expect(s).toHaveLength(10);
    for (let i = 1; i < s.length; i++) {
      expect(isConfused(progress.confusions, s[i - 1]!.key, s[i]!.key)).toBe(false);
    }
  });
});
