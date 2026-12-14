import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CHECKPOINTS,
  buildCheckpointSession,
  checkpointReadiness,
  checkpointVerses,
  createEmptyVerseQuest,
  mergeVerseQuest,
  meanSeconds,
  parseVerseBank,
  recordCheckpointResult,
  recordMetrics,
  recordVerseAnswer,
  sanitizeVerseQuest,
  sureErrorRate,
} from "../../src/abhidhammavatara/verse-quest-engine.js";
import { mulberry32 } from "../../src/abhidhammavatara/synthesis-challenge.js";
import type { VerseQuestProgress, VerseState } from "../../src/abhidhammavatara/verse-quest-types.js";

const BANK = parseVerseBank(JSON.parse(readFileSync("data/srs/abhidhammavatara_verses.json", "utf-8")))!;
const NOW = 1_800_000_000_000;
const ok = { passed: true, accuracy: 1, exact: true } as const;
const bad = { passed: false, accuracy: 0, exact: false } as const;
const st = (level: number): VerseState => ({ level, intervalDays: 3, dueAt: NOW, lapses: 0, attempts: 1, correct: 1, lastAt: NOW });

describe("calibration and timing", () => {
  it("recordMetrics counts each confidence level and the response time per kind; negative time is clamped", () => {
    let p = createEmptyVerseQuest(NOW);
    p = recordMetrics(p, "1", { confidence: "sure", ms: 1200 }, true);
    p = recordMetrics(p, "1", { confidence: "sure", ms: 800 }, false);
    p = recordMetrics(p, "tetrad", { confidence: "guess", ms: -50 }, true);
    expect(p.calibration.sure).toEqual({ n: 2, correct: 1 });
    expect(p.calibration.guess).toEqual({ n: 1, correct: 1 });
    expect(p.calibration.unsure).toEqual({ n: 0, correct: 0 });
    expect(p.timing["1"]).toEqual({ n: 2, ms: 2000 });
    expect(p.timing.tetrad).toEqual({ n: 1, ms: 0 });
  });

  it("sureErrorRate is null before any sure answer, then the share of sure answers that were wrong", () => {
    const p = createEmptyVerseQuest(NOW);
    expect(sureErrorRate(p)).toBeNull();
    expect(sureErrorRate(recordMetrics(p, "1", { confidence: "sure", ms: 1 }, false))).toBe(1);
    const mixed = recordMetrics(recordMetrics(p, "1", { confidence: "sure", ms: 1 }, true), "1", { confidence: "sure", ms: 1 }, false);
    expect(sureErrorRate(mixed)).toBe(0.5);
  });

  it("meanSeconds is null with no data and converts milliseconds to seconds", () => {
    const p = createEmptyVerseQuest(NOW);
    expect(meanSeconds(p, "3")).toBeNull();
    const q = recordMetrics(recordMetrics(p, "3", { confidence: "unsure", ms: 2000 }, true), "3", { confidence: "unsure", ms: 4000 }, true);
    expect(meanSeconds(q, "3")).toBe(3);
  });

  it("recordVerseAnswer with meta records calibration and timing; without meta it does not", () => {
    const p = createEmptyVerseQuest(NOW);
    const withMeta = recordVerseAnswer(BANK, p, 1, 1, ok, 0, NOW, { confidence: "sure", ms: 900 });
    expect(withMeta.progress.calibration.sure).toEqual({ n: 1, correct: 1 });
    expect(withMeta.progress.timing["1"]).toEqual({ n: 1, ms: 900 });
    const noMeta = recordVerseAnswer(BANK, p, 1, 1, bad, 0, NOW);
    expect(noMeta.progress.calibration.sure.n).toBe(0);
    expect(noMeta.progress.timing).toEqual({});
  });
});

describe("checkpoints", () => {
  it("A covers chapters 1–13 and B the whole treatise (prologue included)", () => {
    const [a, b] = CHECKPOINTS;
    expect(checkpointVerses(BANK, a!).every((v) => v.chapter >= 1 && v.chapter <= 13)).toBe(true);
    expect(checkpointVerses(BANK, b!)).toHaveLength(BANK.length);
    expect(checkpointVerses(BANK, a!)[0]!.n).toBe(8);
  });

  it("readiness needs 90% of the range at exercise 3 or above", () => {
    const a = CHECKPOINTS[0]!;
    const inRange = checkpointVerses(BANK, a);
    const need = Math.ceil(inRange.length * 0.9);
    const almost = { ...createEmptyVerseQuest(NOW), verses: Object.fromEntries(inRange.slice(0, need - 1).map((v) => [String(v.n), st(3)])) };
    expect(checkpointReadiness(BANK, almost, a)).toMatchObject({ ready: false, reached: need - 1, total: inRange.length });
    const enough = { ...createEmptyVerseQuest(NOW), verses: Object.fromEntries(inRange.slice(0, need).map((v) => [String(v.n), st(3)])) };
    expect(checkpointReadiness(BANK, enough, a).ready).toBe(true);
    expect(checkpointReadiness([], enough, a)).toMatchObject({ ready: false, total: 0 });
  });

  it("the checkpoint session draws from the range, only learned verses, 10 items alternating 4/5", () => {
    const a = CHECKPOINTS[0]!;
    const inRange = checkpointVerses(BANK, a);
    const progress = { ...createEmptyVerseQuest(NOW), verses: Object.fromEntries(inRange.map((v) => [String(v.n), st(3)])) };
    const s = buildCheckpointSession(BANK, progress, a, mulberry32(2));
    expect(s).toHaveLength(10);
    expect(s.map((x) => x.level)).toEqual([4, 5, 4, 5, 4, 5, 4, 5, 4, 5]);
    expect(s.every((x) => inRange.some((v) => v.n === x.verseN))).toBe(true);
    expect(buildCheckpointSession(BANK, createEmptyVerseQuest(NOW), a, mulberry32(2))).toEqual([]);
    expect(buildCheckpointSession(BANK, progress, a)).toHaveLength(10); // Math.random default
  });

  it("recordCheckpointResult passes at exactly 90% and stores the result per checkpoint", () => {
    const a = CHECKPOINTS[0]!;
    const pass = recordCheckpointResult(createEmptyVerseQuest(NOW), a, 9, 10, NOW);
    expect(pass.result).toEqual({ passed: true, score: 0.9, at: NOW });
    expect(pass.progress.checkpoints.A).toEqual(pass.result);
    const fail = recordCheckpointResult(pass.progress, a, 8, 10, NOW + 1);
    expect(fail.result.passed).toBe(false);
    expect(fail.progress.checkpoints.A!.passed).toBe(false);
    expect(recordCheckpointResult(createEmptyVerseQuest(NOW), CHECKPOINTS[1]!, 0, 0, NOW).result).toEqual({ passed: false, score: 0, at: NOW });
  });
});

describe("persistence of the new fields", () => {
  it("sanitize keeps valid calibration, timing, four-criteria items and checkpoints; drops garbage", () => {
    const raw = {
      calibration: { sure: { n: 3, correct: 9 }, unsure: "x", guess: { n: -2, correct: 1 } },
      timing: { "1": { n: 2, ms: 500 }, tetrad: { n: 1, ms: 9 }, "9": { n: 1, ms: 1 }, "2": null },
      tetrads: {
        "ct_01:top": { level: 2, intervalDays: 3, dueAt: 5, lapses: 0, attempts: 4, correct: 9, lastAt: 1 },
        "bad key": { level: 1 },
        "ct_01:middle": { level: 1 },
        "ct_02:left": null,
      },
      checkpoints: { A: { passed: true, score: 1.7, at: 4 }, C: { passed: true, score: 1, at: 1 }, B: { passed: 1, score: "x" } }, // C is not a checkpoint
    };
    const s = sanitizeVerseQuest(raw, NOW);
    expect(s.calibration.sure).toEqual({ n: 3, correct: 3 });
    expect(s.calibration.unsure).toEqual({ n: 0, correct: 0 });
    expect(s.calibration.guess).toEqual({ n: 0, correct: 0 });
    expect(s.timing).toEqual({ "1": { n: 2, ms: 500 }, tetrad: { n: 1, ms: 9 } });
    expect(Object.keys(s.tetrads)).toEqual(["ct_01:top"]);
    expect(s.tetrads["ct_01:top"]!.correct).toBe(4);
    expect(s.checkpoints).toEqual({ A: { passed: true, score: 1, at: 4 }, B: { passed: false, score: 0, at: 0 } });
    expect(sanitizeVerseQuest({ checkpoints: { A: 5, B: null } }, NOW).checkpoints).toEqual({});
    expect(sanitizeVerseQuest({}, NOW).calibration.sure).toEqual({ n: 0, correct: 0 });
  });

  it("merge: calibration/timing keep the richer side, tetrads keep the latest practice, checkpoints prefer the newer side", () => {
    const a: VerseQuestProgress = {
      ...createEmptyVerseQuest(NOW),
      calibration: { sure: { n: 5, correct: 4 }, unsure: { n: 0, correct: 0 }, guess: { n: 1, correct: 0 } },
      timing: { "1": { n: 9, ms: 90 }, "2": { n: 1, ms: 5 } },
      tetrads: { "a:top": { ...st(1), lastAt: 10 }, "b:top": { ...st(2), lastAt: 1 } },
      checkpoints: { A: { passed: false, score: 0.5, at: 1 } },
    };
    const b: VerseQuestProgress = {
      ...createEmptyVerseQuest(NOW),
      calibration: { sure: { n: 2, correct: 2 }, unsure: { n: 3, correct: 1 }, guess: { n: 1, correct: 1 } },
      timing: { "1": { n: 3, ms: 30 } },
      tetrads: { "a:top": { ...st(3), lastAt: 5 }, "b:top": { ...st(4), lastAt: 7 } },
      checkpoints: { A: { passed: true, score: 0.95, at: 9 }, B: { passed: false, score: 0.2, at: 2 } },
    };
    const m = mergeVerseQuest(b, a);
    expect(m.calibration.sure).toEqual({ n: 5, correct: 4 });
    expect(m.calibration.unsure).toEqual({ n: 3, correct: 1 });
    expect(m.timing["1"]).toEqual({ n: 9, ms: 90 });
    expect(m.timing["2"]).toEqual({ n: 1, ms: 5 });
    expect(m.tetrads["a:top"]!.level).toBe(1); // a's lastAt 10 beats b's 5
    expect(m.tetrads["b:top"]!.level).toBe(4); // b's lastAt 7 beats a's 1
    expect(m.checkpoints.A!.passed).toBe(true); // newer side (b) wins where both have it
    expect(m.checkpoints.B!.passed).toBe(false);
    const m2 = mergeVerseQuest(a, b);
    expect(m2.timing["1"]).toEqual({ n: 9, ms: 90 });
    expect(m2.tetrads["a:top"]!.level).toBe(1);
    expect(m2.tetrads["b:top"]!.level).toBe(4);
    expect(m2.checkpoints.A!.passed).toBe(false); // a is the newer one here, so its checkpoint wins
  });
});
