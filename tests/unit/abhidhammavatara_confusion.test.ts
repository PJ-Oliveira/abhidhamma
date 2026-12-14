import { readFileSync } from "node:fs";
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
  clozeConfusionTarget,
  typedConfusionTarget,
  buildBossSession,
  buildCheckpointSession,
  CHECKPOINTS,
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
const DAY = 86_400_000;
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

describe("confusable items in boss and checkpoint sessions", () => {
  const realBank = parseVerseBank(JSON.parse(readFileSync("data/srs/abhidhammavatara_verses.json", "utf-8")))!;
  const levelThree = (n: number) => ({ level: 3, intervalDays: 3, dueAt: T0 + DAY, lapses: 0, attempts: 3, correct: 3, lastAt: T0 });

  it("does not put a confusable pair side by side in a boss session", () => {
    const boss = bank.map((v) => v.n);
    const progress = Object.fromEntries(boss.map((n) => [String(n), { ...levelThree(n), level: 1 }]));
    const base = { ...createEmptyVerseQuest(T0), verses: progress };
    const plain = buildBossSession(bank, base, 1, mulberry32(3));
    const pair = [plain[0]!.verseN, plain[1]!.verseN];
    const withLog = { ...base, confusions: { [pairKey(`verse:${pair[0]}`, `verse:${pair[1]}`)]: 1 } };
    const s = buildBossSession(bank, withLog, 1, mulberry32(3));
    expect(s).toHaveLength(plain.length);
    for (let i = 1; i < s.length; i++) {
      expect(new Set([s[i - 1]!.verseN, s[i]!.verseN])).not.toEqual(new Set(pair));
    }
  });

  it("alternates levels 4 and 5 across the checkpoint session and keeps confusables apart", () => {
    const cp = CHECKPOINTS[0]!;
    const progress: VerseQuestProgress = {
      ...createEmptyVerseQuest(T0),
      verses: Object.fromEntries(realBank.map((v) => [String(v.n), levelThree(v.n)])),
    };
    const plain = buildCheckpointSession(realBank, progress, cp, mulberry32(11));
    expect(plain.map((x) => x.level)).toEqual(plain.map((_, i) => (i % 2 === 0 ? 4 : 5)));
    const pair = [plain[0]!.verseN, plain[1]!.verseN];
    const withLog: VerseQuestProgress = { ...progress, confusions: { [pairKey(`verse:${pair[0]}`, `verse:${pair[1]}`)]: 1 } };
    const s = buildCheckpointSession(realBank, withLog, cp, mulberry32(11));
    expect(s).toHaveLength(plain.length);
    expect(s.map((x) => x.level)).toEqual(s.map((_, i) => (i % 2 === 0 ? 4 : 5)));
    for (let i = 1; i < s.length; i++) {
      expect(new Set([s[i - 1]!.verseN, s[i]!.verseN])).not.toEqual(new Set(pair));
    }
  });
});

describe("confusions from cloze and typed answers", () => {
  const verseWith = (n: number, chapter: number, text: string) => ({
    n,
    chapter,
    lines: [text, "Dve tatiyā pādā."],
    tr: { pt: "p", en: "e", es: "x" },
  });
  const small = [
    verseWith(1, 1, "Ekaṃ dve tīṇi cattāri pañca"),
    verseWith(2, 1, "Cha satta aṭṭha nava dasa"),
    verseWith(3, 2, "Ekaṃ dve tīṇi cattāri pañca"),
  ];
  const cloze = (verseN: number, hidden: number[]) => ({ level: 2 as const, verseN, hidden, optionWords: [] });

  it("finds the chapter verse that owns a wrong cloze word", () => {
    // verse 1 hides word 0 ("Ekaṃ"); the learner picks "Cha", which belongs to verse 2 in the same chapter
    expect(clozeConfusionTarget(small, cloze(1, [0]), ["Cha"])).toBe(2);
  });

  it("ignores right picks, words of the verse itself, and words from other chapters", () => {
    expect(clozeConfusionTarget(small, cloze(1, [0]), ["Ekaṃ"])).toBeUndefined();
    expect(clozeConfusionTarget(small, cloze(1, [0]), ["dve"])).toBeUndefined();
    // "Cha" exists only in verse 2 (chapter 1); verse 3 is chapter 2, so no chapter-mate owns it
    expect(clozeConfusionTarget(small, cloze(3, [0]), ["Cha"])).toBeUndefined();
    expect(clozeConfusionTarget(small, cloze(1, [0]), ["zzz"])).toBeUndefined();
    expect(clozeConfusionTarget(small, cloze(1, [0]), [])).toBeUndefined();
    expect(clozeConfusionTarget(small, cloze(99, [0]), ["Cha"])).toBeUndefined();
  });

  it("finds the verse a typed answer really belongs to, needing three contiguous words", () => {
    expect(typedConfusionTarget(small, 1, "Cha satta aṭṭha")).toBe(2);
    expect(typedConfusionTarget(small, 1, "Ekaṃ dve tīṇi")).toBeUndefined();
    expect(typedConfusionTarget(small, 1, "Cha satta")).toBeUndefined();
    expect(typedConfusionTarget(small, 1, "tudo errado aqui")).toBeUndefined();
    expect(typedConfusionTarget(small, 99, "Cha satta aṭṭha")).toBe(2);
  });

  it("records the confusion when a typed or cloze answer is wrong", () => {
    const wrong: ExerciseResult = { passed: false, accuracy: 0.2, exact: false };
    const out = recordVerseAnswer(small, createEmptyVerseQuest(T0), 1, 3, wrong, 0, T0, {
      confidence: "guess",
      ms: 900,
      confusedWith: typedConfusionTarget(small, 1, "Cha satta aṭṭha")!,
    });
    expect(out.progress.confusions).toEqual({ "verse:1|verse:2": 1 });
  });
});
