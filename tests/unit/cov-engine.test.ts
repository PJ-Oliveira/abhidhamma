/**
 * Rigorous unit coverage for src/mnemonic-lab/engine.ts.
 * Every expected value is derived by hand from the rule in engine.ts or from the
 * source data (src/mnemonic-lab/data.ts, nary-chapters-data.ts); the derivation is
 * documented next to each assertion.
 */
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import {
  MNEMONIC_STORAGE_KEY,
  CHEMICAL_CHALLENGE_CITTA_IDS,
  buildReverseChoices,
  cittaProgressKey,
  naryProgressKey,
  computeChapterProgress,
  computeChapterProgressForLevel,
  computeChapterScopeProgress,
  computeMnemonicProgressSummary,
  computePeriodicProgress,
  computeProgressMetric,
  createInitialProgress,
  defaultNarySwitchesForChapter,
  defaultNarySwitchesForSubmatrix,
  defaultSwitchStateForFamily,
  detectOntologicalCollisions,
  evaluateChemicalSynthesis,
  evaluateNaryChallenge,
  getCetasikaElementBySubId,
  getMasteryScoreForLevel,
  getNaryItemsForChapter,
  getSynthesizableCittas,
  hasMnemonicProgressData,
  loadMnemonicProgress,
  mergeMnemonicProgress,
  normalizeMnemonicProgress,
  pickNextBinaryChallenge,
  pickNextNaryChapterChallenge,
  pickNextPeriodicChallenge,
  recordMnemonicAttempt,
  resolveCittaFromSwitches,
  saveMnemonicProgress,
  type BinarySwitchState,
  type MnemonicProgressState,
} from "../../src/mnemonic-lab/engine";
import { CANONICAL_CITTAS_89, CANONICAL_CITTAS_121 } from "../../src/mnemonic-lab/data";
import {
  CHAPTER_2_ITEMS,
  CHAPTER_4_ITEMS,
  CHAPTER_9_ITEMS,
  CANONICAL_SUBMATRICES,
} from "../../src/mnemonic-lab/nary-chapters-data";

const cit = (id: number) => CANONICAL_CITTAS_121.find((c) => c.id === id)!;
const cit89 = (id: number) => CANONICAL_CITTAS_89.find((c) => c.id === id)!;
const setOf = (...ids: number[]) => new Set<number>(ids);
const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const ids = (rules: readonly { id: string }[]) => rules.map((r) => r.id);

// The engine talks to the global `localStorage`; the shared setup only clears window.localStorage,
// so isolate persistence explicitly between tests.
beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

// ─────────────────────────────────────────────────────────────────────────────
describe("engine: mastery score lookup (getMasteryScoreForLevel)", () => {
  const base = createInitialProgress();

  it("returns the per-level score when present", () => {
    const p: MnemonicProgressState = { ...base, masteredByLevel: { 1: {}, 2: { "citta:5": 4 }, 3: {} } };
    expect(getMasteryScoreForLevel(p, "citta:5", 2)).toBe(4);
  });

  it("defaults the level to progress.level", () => {
    const p: MnemonicProgressState = { ...base, level: 3, masteredByLevel: { 1: { k: 9 }, 2: {}, 3: { k: 2 } } };
    expect(getMasteryScoreForLevel(p, "k")).toBe(2);
  });

  it("does NOT fall back to legacy masteredBinary when masteredByLevel exists (L1 key missing -> 0)", () => {
    const p: MnemonicProgressState = { ...base, masteredBinary: { k: 7 }, masteredByLevel: { 1: {}, 2: {}, 3: {} } };
    expect(getMasteryScoreForLevel(p, "k", 1)).toBe(0);
  });

  it("uses legacy masteredBinary at level 1 only when masteredByLevel is absent", () => {
    const p = { ...base, masteredBinary: { k: 7 }, masteredByLevel: undefined } as MnemonicProgressState;
    expect(getMasteryScoreForLevel(p, "k", 1)).toBe(7);
    expect(getMasteryScoreForLevel(p, "missing", 1)).toBe(0);
    // level 2 never reads the legacy map
    expect(getMasteryScoreForLevel(p, "k", 2)).toBe(0);
  });

  it("ignores non-numeric stored scores", () => {
    const p = { ...base, masteredByLevel: { 1: { k: "x" }, 2: {}, 3: {} } } as unknown as MnemonicProgressState;
    expect(getMasteryScoreForLevel(p, "k", 1)).toBe(0);
  });
});

describe("engine: createInitialProgress / normalizeMnemonicProgress", () => {
  it("initial progress is fully zeroed", () => {
    expect(createInitialProgress()).toEqual({
      level: 1,
      streak: 0,
      bestStreak: 0,
      totalCorrect: 0,
      totalAttempts: 0,
      masteredBinary: {},
      masteredPeriodic: {},
      masteredByLevel: { 1: {}, 2: {}, 3: {} },
      missedQueue: [],
    });
  });

  it.each([undefined, null, "str", 5, true])("falls back to the initial state for %s", (bad) => {
    expect(normalizeMnemonicProgress(bad as any)).toEqual(createInitialProgress());
  });

  it("accepts level 1/2/3 and replaces anything else by 1", () => {
    expect(normalizeMnemonicProgress({ level: 1 }).level).toBe(1);
    expect(normalizeMnemonicProgress({ level: 2 }).level).toBe(2);
    expect(normalizeMnemonicProgress({ level: 3 }).level).toBe(3);
    expect(normalizeMnemonicProgress({ level: 7 as any }).level).toBe(1);
    expect(normalizeMnemonicProgress({ level: "2" as any }).level).toBe(1);
  });

  it("replaces non-object maps by {} and non-number counters by 0", () => {
    const n = normalizeMnemonicProgress({
      masteredBinary: "x" as any,
      masteredPeriodic: null as any,
      streak: "a" as any,
      bestStreak: null as any,
      totalCorrect: {} as any,
      totalAttempts: undefined,
    });
    expect(n.masteredBinary).toEqual({});
    expect(n.masteredPeriodic).toEqual({});
    expect([n.streak, n.bestStreak, n.totalCorrect, n.totalAttempts]).toEqual([0, 0, 0, 0]);
  });

  it("keeps valid counters and maps", () => {
    const n = normalizeMnemonicProgress({
      streak: 3,
      bestStreak: 9,
      totalCorrect: 20,
      totalAttempts: 30,
      masteredPeriodic: { "chem:1": 2 },
    });
    expect([n.streak, n.bestStreak, n.totalCorrect, n.totalAttempts]).toEqual([3, 9, 20, 30]);
    expect(n.masteredPeriodic).toEqual({ "chem:1": 2 });
  });

  it("sanitizes per-level maps: only finite numbers > 0 survive; missing levels become {}", () => {
    const n = normalizeMnemonicProgress({
      masteredByLevel: {
        1: { a: 2, b: 0, c: -1, d: NaN, e: Infinity, f: "3" },
        // level 2 missing, level 3 not an object
        3: "oops",
      } as any,
    });
    expect(n.masteredByLevel).toEqual({ 1: { a: 2 }, 2: {}, 3: {} });
  });

  it("legacy migration: no masteredByLevel -> level 1 hydrated from sanitized masteredBinary", () => {
    const n = normalizeMnemonicProgress({ masteredBinary: { a: 2, b: "x", c: -1, d: 4 } as any });
    expect(n.masteredByLevel).toEqual({ 1: { a: 2, d: 4 }, 2: {}, 3: {} });
    // the raw legacy map is kept as-is
    expect(n.masteredBinary).toEqual({ a: 2, b: "x", c: -1, d: 4 });
  });

  it("legacy migration also happens when masteredByLevel exists but is entirely empty", () => {
    const n = normalizeMnemonicProgress({
      masteredBinary: { a: 5 },
      masteredByLevel: { 1: {}, 2: {}, 3: {} },
    });
    expect(n.masteredByLevel![1]).toEqual({ a: 5 });
  });

  it("does NOT migrate when masteredByLevel has any data (level 2 only)", () => {
    const n = normalizeMnemonicProgress({
      masteredBinary: { a: 5 },
      masteredByLevel: { 1: {}, 2: { z: 1 }, 3: {} },
    });
    expect(n.masteredByLevel).toEqual({ 1: {}, 2: { z: 1 }, 3: {} });
  });

  it("with neither legacy data nor byLevel data, level 1 is empty", () => {
    expect(normalizeMnemonicProgress({}).masteredByLevel).toEqual({ 1: {}, 2: {}, 3: {} });
  });

  it("missedQueue: non-array -> []; non-strings dropped; capped at 40", () => {
    expect(normalizeMnemonicProgress({ missedQueue: "x" as any }).missedQueue).toEqual([]);
    expect(normalizeMnemonicProgress({ missedQueue: ["a", 1, null, "b"] as any }).missedQueue).toEqual(["a", "b"]);
    const long = Array.from({ length: 50 }, (_, i) => `k${i}`);
    const q = normalizeMnemonicProgress({ missedQueue: long }).missedQueue!;
    expect(q).toHaveLength(40);
    expect(q[0]).toBe("k0");
    expect(q[39]).toBe("k39");
  });
});

describe("engine: hasMnemonicProgressData", () => {
  const empty = createInitialProgress();
  it("false for null/undefined/pristine state", () => {
    expect(hasMnemonicProgressData(null)).toBe(false);
    expect(hasMnemonicProgressData(undefined)).toBe(false);
    expect(hasMnemonicProgressData(empty)).toBe(false);
  });
  it("true for each independent source of data", () => {
    expect(hasMnemonicProgressData({ ...empty, totalAttempts: 1 })).toBe(true);
    expect(hasMnemonicProgressData({ ...empty, masteredBinary: { a: 1 } })).toBe(true);
    expect(hasMnemonicProgressData({ ...empty, masteredPeriodic: { a: 1 } })).toBe(true);
    expect(hasMnemonicProgressData({ ...empty, masteredByLevel: { 1: { a: 1 }, 2: {}, 3: {} } })).toBe(true);
    expect(hasMnemonicProgressData({ ...empty, masteredByLevel: { 1: {}, 2: { a: 1 }, 3: {} } })).toBe(true);
    expect(hasMnemonicProgressData({ ...empty, masteredByLevel: { 1: {}, 2: {}, 3: { a: 1 } } })).toBe(true);
  });
  it("a state without masteredByLevel and without other data is false", () => {
    const legacy = { ...empty, masteredByLevel: undefined } as MnemonicProgressState;
    expect(hasMnemonicProgressData(legacy)).toBe(false);
  });
});

describe("engine: mergeMnemonicProgress", () => {
  const mk = (o: Partial<MnemonicProgressState>) => normalizeMnemonicProgress(o);

  it("both empty -> normalized empty state", () => {
    expect(mergeMnemonicProgress(null, undefined)).toEqual(createInitialProgress());
  });

  it("only b has data -> b is returned", () => {
    const b = mk({ totalAttempts: 4, totalCorrect: 2, streak: 2, bestStreak: 2 });
    expect(mergeMnemonicProgress(createInitialProgress(), b)).toEqual(b);
  });

  it("only a has data -> a is returned", () => {
    const a = mk({ totalAttempts: 4, totalCorrect: 2, streak: 1, bestStreak: 3 });
    expect(mergeMnemonicProgress(a, null)).toEqual(a);
  });

  it("takes the max per key in every map and picks the primary by attempts (a >= b)", () => {
    const a = mk({
      level: 2,
      streak: 4,
      bestStreak: 6,
      totalCorrect: 10,
      totalAttempts: 20,
      masteredBinary: { x: 1, y: 5 },
      masteredPeriodic: { p: 2 },
      masteredByLevel: { 1: { x: 1 }, 2: { y: 5 }, 3: {} },
      missedQueue: ["m1", "m2"],
    });
    const b = mk({
      level: 3,
      streak: 9,
      bestStreak: 5,
      totalCorrect: 12,
      totalAttempts: 15,
      masteredBinary: { x: 3, z: 1 },
      masteredPeriodic: { p: 1, q: 4 },
      masteredByLevel: { 1: { x: 3 }, 2: {}, 3: { w: 2 } },
      missedQueue: ["m2", "m3"],
    });
    const m = mergeMnemonicProgress(a, b);
    // primary = a (20 >= 15): level and streak come from a
    expect(m.level).toBe(2);
    expect(m.streak).toBe(4);
    // bestStreak = max(6, 5, primary.streak=4) = 6
    expect(m.bestStreak).toBe(6);
    expect(m.totalCorrect).toBe(12); // max(10, 12)
    expect(m.totalAttempts).toBe(20); // max(20, 15, 12)
    expect(m.masteredBinary).toEqual({ x: 3, y: 5, z: 1 });
    expect(m.masteredPeriodic).toEqual({ p: 2, q: 4 });
    expect(m.masteredByLevel).toEqual({ 1: { x: 3 }, 2: { y: 5 }, 3: { w: 2 } });
    expect(m.missedQueue).toEqual(["m1", "m2", "m3"]); // union, order kept, no duplicates
  });

  it("primary is b when b has more attempts; bestStreak includes the primary streak", () => {
    const a = mk({ level: 1, streak: 1, bestStreak: 1, totalCorrect: 1, totalAttempts: 2, masteredBinary: { a: 1 } });
    const b = mk({ level: 3, streak: 8, bestStreak: 2, totalCorrect: 5, totalAttempts: 9, masteredBinary: { b: 1 } });
    const m = mergeMnemonicProgress(a, b);
    expect(m.level).toBe(3);
    expect(m.streak).toBe(8);
    expect(m.bestStreak).toBe(8); // max(1, 2, 8)
  });

  it("totalAttempts is never lower than totalCorrect", () => {
    const a = mk({ totalAttempts: 1, totalCorrect: 1 });
    const b = mk({ totalAttempts: 2, totalCorrect: 30 });
    expect(mergeMnemonicProgress(a, b).totalAttempts).toBe(30);
  });

  it("caps the merged missed queue at 40 entries", () => {
    const qa = range(0, 29).map((i) => `a${i}`);
    const qb = range(0, 29).map((i) => `b${i}`);
    const m = mergeMnemonicProgress(mk({ totalAttempts: 1, missedQueue: qa }), mk({ totalAttempts: 1, missedQueue: qb }));
    expect(m.missedQueue).toHaveLength(40);
    expect(m.missedQueue![29]).toBe("a29");
    expect(m.missedQueue![30]).toBe("b0");
  });

  it("non-numeric values in b's maps count as 0 and do not beat a's numbers", () => {
    const a = mk({ totalAttempts: 1, masteredBinary: { keep: 2 } });
    const b = mk({ totalAttempts: 1, masteredBinary: { keep: "x", fresh: "y" } as any });
    const m = mergeMnemonicProgress(a, b);
    expect(m.masteredBinary).toEqual({ keep: 2, fresh: 0 });
  });
});

describe("engine: load / save persistence", () => {
  it("load: empty storage -> initial state", () => {
    expect(loadMnemonicProgress()).toEqual(createInitialProgress());
  });

  it("save then load round-trips and uses the documented storage key", () => {
    const p = normalizeMnemonicProgress({ level: 2, streak: 3, totalAttempts: 5, masteredPeriodic: { "chem:1": 1 } });
    saveMnemonicProgress(p);
    expect(JSON.parse(localStorage.getItem(MNEMONIC_STORAGE_KEY)!)).toEqual(p);
    expect(loadMnemonicProgress()).toEqual(p);
    expect(MNEMONIC_STORAGE_KEY).toBe("abhidhamma_mnemonic_lab_v1");
  });

  it("load: corrupt JSON -> initial state", () => {
    localStorage.setItem(MNEMONIC_STORAGE_KEY, "{not json");
    expect(loadMnemonicProgress()).toEqual(createInitialProgress());
  });

  it("load: normalizes legacy payloads (migrates masteredBinary into level 1)", () => {
    localStorage.setItem(MNEMONIC_STORAGE_KEY, JSON.stringify({ masteredBinary: { "citta:1": 2 }, totalAttempts: 2 }));
    const p = loadMnemonicProgress();
    expect(p.masteredByLevel![1]).toEqual({ "citta:1": 2 });
    expect(p.totalAttempts).toBe(2);
  });

  it("load: a storage that throws yields the initial state", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(loadMnemonicProgress()).toEqual(createInitialProgress());
  });

  it("save: a quota error leaves storage untouched (and the write was attempted exactly once)", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    saveMnemonicProgress(createInitialProgress());
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]![0]).toBe(MNEMONIC_STORAGE_KEY);
    spy.mockRestore();
    expect(localStorage.getItem(MNEMONIC_STORAGE_KEY)).toBeNull();
  });
});

describe("engine: recordMnemonicAttempt", () => {
  it("correct binary attempt at level 1: counters, level map and storage", () => {
    const s0 = createInitialProgress();
    const s1 = recordMnemonicAttempt(s0, "binary", "citta:1", true);
    expect(s1.streak).toBe(1);
    expect(s1.bestStreak).toBe(1);
    expect(s1.totalCorrect).toBe(1);
    expect(s1.totalAttempts).toBe(1);
    expect(s1.masteredBinary).toEqual({ "citta:1": 1 });
    expect(s1.masteredByLevel).toEqual({ 1: { "citta:1": 1 }, 2: {}, 3: {} });
    expect(s1.masteredPeriodic).toEqual({});
    expect(s1.missedQueue).toEqual([]);
    expect(JSON.parse(localStorage.getItem(MNEMONIC_STORAGE_KEY)!)).toEqual(s1);
    // the input state is not mutated
    expect(s0.masteredBinary).toEqual({});
  });

  it("wrong attempt: streak resets, best streak kept, score floors at 0, key queued", () => {
    let s = createInitialProgress();
    s = recordMnemonicAttempt(s, "binary", "citta:1", true);
    s = recordMnemonicAttempt(s, "binary", "citta:1", true);
    expect(s.streak).toBe(2);
    s = recordMnemonicAttempt(s, "binary", "citta:1", false); // 2 -> 1
    expect(s.streak).toBe(0);
    expect(s.bestStreak).toBe(2);
    expect(s.totalCorrect).toBe(2);
    expect(s.totalAttempts).toBe(3);
    expect(s.masteredBinary["citta:1"]).toBe(1);
    expect(s.masteredByLevel![1]["citta:1"]).toBe(1);
    expect(s.missedQueue).toEqual(["citta:1"]);
    s = recordMnemonicAttempt(s, "binary", "citta:1", false); // 1 -> 0
    s = recordMnemonicAttempt(s, "binary", "citta:1", false); // 0 stays 0 (not -1)
    expect(s.masteredBinary["citta:1"]).toBe(0);
    expect(s.masteredByLevel![1]["citta:1"]).toBe(0);
  });

  it("missed queue: re-miss moves the key to the end without duplication; a correct answer removes it; cap 40", () => {
    let s = createInitialProgress();
    s = recordMnemonicAttempt(s, "binary", "a", false);
    s = recordMnemonicAttempt(s, "binary", "b", false);
    s = recordMnemonicAttempt(s, "binary", "a", false);
    expect(s.missedQueue).toEqual(["b", "a"]);
    s = recordMnemonicAttempt(s, "binary", "b", true);
    expect(s.missedQueue).toEqual(["a"]);
    let t = createInitialProgress();
    for (let i = 0; i < 45; i++) t = recordMnemonicAttempt(t, "binary", `k${i}`, false);
    expect(t.missedQueue).toHaveLength(40);
    expect(t.missedQueue![0]).toBe("k5");
    expect(t.missedQueue![39]).toBe("k44");
  });

  it("levelOverride writes to that level only; others are copied untouched", () => {
    const s0 = normalizeMnemonicProgress({ level: 1, masteredByLevel: { 1: { a: 1 }, 2: { a: 5 }, 3: { a: 9 } } });
    const s2 = recordMnemonicAttempt(s0, "binary", "a", true, 2);
    expect(s2.masteredByLevel).toEqual({ 1: { a: 1 }, 2: { a: 6 }, 3: { a: 9 } });
    const s3 = recordMnemonicAttempt(s0, "binary", "a", true, 3);
    expect(s3.masteredByLevel).toEqual({ 1: { a: 1 }, 2: { a: 5 }, 3: { a: 10 } });
    // default level is state.level
    const sLvl = recordMnemonicAttempt({ ...s0, level: 3 }, "binary", "a", true);
    expect(sLvl.masteredByLevel![3].a).toBe(10);
  });

  it("periodic pillar only touches its own map and keeps masteredByLevel identity", () => {
    const s0 = createInitialProgress();
    const sp = recordMnemonicAttempt(s0, "periodic", "chem:1", true);
    expect(sp.masteredPeriodic).toEqual({ "chem:1": 1 });
    expect(sp.masteredBinary).toEqual({});
    expect(sp.masteredByLevel).toBe(s0.masteredByLevel);
  });

  it("legacy state without masteredByLevel/missedQueue is upgraded from masteredBinary", () => {
    const legacy = {
      level: 1,
      streak: 0,
      bestStreak: 0,
      totalCorrect: 0,
      totalAttempts: 0,
      masteredBinary: { old: 3 },
      masteredPeriodic: {},
    } as MnemonicProgressState;
    // binary: level-1 map seeded from legacy masteredBinary copy {old:3}, then +1 for "new"
    const s = recordMnemonicAttempt(legacy, "binary", "new", true);
    expect(s.masteredByLevel).toEqual({ 1: { old: 3, new: 1 }, 2: {}, 3: {} });
    expect(s.masteredBinary).toEqual({ old: 3, new: 1 });
    expect(s.missedQueue).toEqual([]); // undefined queue treated as []
    const sMiss = recordMnemonicAttempt(legacy, "binary", "new", false);
    expect(sMiss.missedQueue).toEqual(["new"]);
    // periodic keeps the synthesized byLevel as is
    const sPer = recordMnemonicAttempt(legacy, "periodic", "chem:2", true);
    expect(sPer.masteredByLevel).toEqual({ 1: { old: 3 }, 2: {}, 3: {} });
  });

  it("partially populated masteredByLevel (missing levels) is tolerated for every target level", () => {
    const part = (m: unknown): MnemonicProgressState => ({ ...createInitialProgress(), masteredByLevel: m as any });
    // target level 1, only level 2 present
    expect(recordMnemonicAttempt(part({ 2: { x: 2 } }), "binary", "k", true, 1).masteredByLevel).toEqual({
      1: { k: 1 },
      2: { x: 2 },
      3: {},
    });
    // target level 2, level 1 missing and level 2 missing
    expect(recordMnemonicAttempt(part({}), "binary", "k", true, 2).masteredByLevel).toEqual({
      1: {},
      2: { k: 1 },
      3: {},
    });
    // target level 3, only level 1 present
    expect(recordMnemonicAttempt(part({ 1: { a: 1 } }), "binary", "k", true, 3).masteredByLevel).toEqual({
      1: { a: 1 },
      2: {},
      3: { k: 1 },
    });
    // target level 3 with level 3 missing but 2 present
    expect(recordMnemonicAttempt(part({ 2: { b: 1 } }), "binary", "k", true, 3).masteredByLevel).toEqual({
      1: {},
      2: { b: 1 },
      3: { k: 1 },
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("engine: defaultSwitchStateForFamily", () => {
  it("lobha: akusala, vedana 1, ditthi-sampayutta 1, asankharika 1", () => {
    expect(defaultSwitchStateForFamily("lobha")).toMatchObject({
      family: "lobha", jati: "akusala", bitVedana: 1, bitCognitive: 1, bitSankhara: 1,
    });
  });
  it("dosa: domanassa + patigha", () => {
    expect(defaultSwitchStateForFamily("dosa")).toMatchObject({
      family: "dosa", jati: "akusala", bitVedana: "domanassa", bitCognitive: "patigha", bitSankhara: 1,
    });
  });
  it("moha: upekkha 0, vicikiccha, fixed", () => {
    expect(defaultSwitchStateForFamily("moha")).toMatchObject({
      family: "moha", jati: "akusala", bitVedana: 0, bitCognitive: "vicikiccha", bitSankhara: "fixed",
    });
  });
  it("ahetuka: vipaka, slot 0, akusala_vipaka subgroup", () => {
    expect(defaultSwitchStateForFamily("ahetuka")).toMatchObject({
      family: "ahetuka", jati: "vipaka", ahetukaSubgroup: "akusala_vipaka", ahetukaSlot: 0, bitSankhara: "fixed",
    });
  });
  it("kamasobhana: kusala 1/1/1", () => {
    expect(defaultSwitchStateForFamily("kamasobhana")).toMatchObject({
      family: "kamasobhana", jati: "kusala", bitVedana: 1, bitCognitive: 1, bitSankhara: 1,
    });
  });
  it("rupavacara: kusala, jhana stage 1", () => {
    expect(defaultSwitchStateForFamily("rupavacara")).toMatchObject({
      family: "rupavacara", jati: "kusala", jhanaStage: 1, bitSankhara: "fixed",
    });
  });
  it("arupavacara: kusala, 5th jhana, base 1, upekkha 0", () => {
    expect(defaultSwitchStateForFamily("arupavacara")).toMatchObject({
      family: "arupavacara", jati: "kusala", jhanaStage: 5, arupaBase: 1, bitVedana: 0,
    });
  });
  it("lokuttara and unknown families map to lokuttara kusala magga 1", () => {
    expect(defaultSwitchStateForFamily("lokuttara")).toMatchObject({ family: "lokuttara", jati: "kusala", maggaStage: 1 });
    expect(defaultSwitchStateForFamily("bogus" as any)).toMatchObject({ family: "lokuttara", jati: "kusala", maggaStage: 1 });
  });
  it("every default state resolves to a real citta of its own family (121 mode)", () => {
    const fams = ["lobha", "dosa", "moha", "ahetuka", "kamasobhana", "rupavacara", "arupavacara", "lokuttara"] as const;
    const resolvedIds = fams.map((f) => resolveCittaFromSwitches(defaultSwitchStateForFamily(f))!.id);
    // lobha 1/1/1 -> #1; dosa asankharika -> #9; moha vicikiccha -> #11; ahetuka slot0 akusala_vipaka -> #13;
    // kamasobhana kusala 1/1/1 -> #31; rupa kusala J1 -> #55; arupa kusala base1 -> #70; lokuttara kusala magga1 J1 -> #82
    expect(resolvedIds).toEqual([1, 9, 11, 13, 31, 55, 70, 82]);
  });
});

describe("engine: resolveCittaFromSwitches", () => {
  const sw = (o: Partial<BinarySwitchState>): BinarySwitchState => ({
    ...defaultSwitchStateForFamily((o.family as any) ?? "lobha"),
    ...o,
  } as BinarySwitchState);

  it("lobha: the 3 bits address ids 1..8 (v1c1s1 -> 1, v1c1s0 -> 2, v1c0s1 -> 3, v0c0s0 -> 8)", () => {
    expect(resolveCittaFromSwitches(sw({ family: "lobha", bitVedana: 1, bitCognitive: 1, bitSankhara: 1 }))!.id).toBe(1);
    expect(resolveCittaFromSwitches(sw({ family: "lobha", bitVedana: 1, bitCognitive: 1, bitSankhara: 0 }))!.id).toBe(2);
    expect(resolveCittaFromSwitches(sw({ family: "lobha", bitVedana: 1, bitCognitive: 0, bitSankhara: 1 }))!.id).toBe(3);
    expect(resolveCittaFromSwitches(sw({ family: "lobha", bitVedana: 0, bitCognitive: 1, bitSankhara: 1 }))!.id).toBe(5);
    expect(resolveCittaFromSwitches(sw({ family: "lobha", bitVedana: 0, bitCognitive: 0, bitSankhara: 0 }), 89)!.id).toBe(8);
  });
  it("lobha: impossible combination returns null", () => {
    expect(resolveCittaFromSwitches(sw({ family: "lobha", bitVedana: "sukha" }))).toBeNull();
  });

  it("dosa depends only on the sankhara bit (1 -> #9, 0 -> #10); unknown bit -> null", () => {
    expect(resolveCittaFromSwitches(sw({ family: "dosa", bitSankhara: 1 }))!.id).toBe(9);
    expect(resolveCittaFromSwitches(sw({ family: "dosa", bitSankhara: 0 }))!.id).toBe(10);
    expect(resolveCittaFromSwitches(sw({ family: "dosa", bitSankhara: "fixed" }))).toBeNull();
  });

  it("moha depends only on the cognitive bit (vicikiccha -> #11, uddhacca -> #12); other -> null", () => {
    expect(resolveCittaFromSwitches(sw({ family: "moha", bitCognitive: "vicikiccha" }))!.id).toBe(11);
    expect(resolveCittaFromSwitches(sw({ family: "moha", bitCognitive: "uddhacca" }))!.id).toBe(12);
    expect(resolveCittaFromSwitches(sw({ family: "moha", bitCognitive: 1 }))).toBeNull();
  });

  it("ahetuka: id = 13 + slot (akusala_vipaka), 20 + slot (kusala_vipaka), 28 + slot (kiriya), slot clamped", () => {
    const a = (sub: any, slot: number) =>
      resolveCittaFromSwitches(sw({ family: "ahetuka", ahetukaSubgroup: sub, ahetukaSlot: slot }))!.id;
    expect(a("akusala_vipaka", 0)).toBe(13);
    expect(a("akusala_vipaka", 3)).toBe(16);
    expect(a("akusala_vipaka", 6)).toBe(19);
    expect(a("akusala_vipaka", 99)).toBe(19); // clamped to 6
    expect(a("akusala_vipaka", -4)).toBe(13); // clamped to 0
    expect(a("kusala_vipaka", 0)).toBe(20);
    expect(a("kusala_vipaka", 7)).toBe(27);
    expect(a("kusala_vipaka", 50)).toBe(27); // clamped to 7
    expect(a("kusala_vipaka", -1)).toBe(20);
    expect(a("kiriya", 0)).toBe(28);
    expect(a("kiriya", 2)).toBe(30);
    expect(a("kiriya", 9)).toBe(30); // clamped to 2
    expect(resolveCittaFromSwitches(sw({ family: "ahetuka", ahetukaSubgroup: "kiriya", ahetukaSlot: 1 }), 89)!.id).toBe(29);
  });
  it("ahetuka: a NaN slot cannot address any citta -> null", () => {
    expect(resolveCittaFromSwitches(sw({ family: "ahetuka", ahetukaSlot: NaN }))).toBeNull();
  });

  it("kamasobhana: jati x v x c x s addresses ids 31..54", () => {
    const k = (jati: any, v: any, c: any, s: any) =>
      resolveCittaFromSwitches(sw({ family: "kamasobhana", jati, bitVedana: v, bitCognitive: c, bitSankhara: s }))!.id;
    expect(k("kusala", 1, 1, 1)).toBe(31);
    expect(k("vipaka", 0, 0, 0)).toBe(46);
    expect(k("kiriya", 1, 0, 1)).toBe(49);
    expect(resolveCittaFromSwitches(sw({ family: "kamasobhana", jati: "akusala" }))).toBeNull();
  });

  it("rupavacara: jati + jhana stage addresses 55..69", () => {
    const r = (jati: any, j: any) => resolveCittaFromSwitches(sw({ family: "rupavacara", jati, jhanaStage: j }))!.id;
    expect(r("kusala", 1)).toBe(55);
    expect(r("kusala", 5)).toBe(59);
    expect(r("vipaka", 3)).toBe(62);
    expect(r("kiriya", 4)).toBe(68);
    expect(resolveCittaFromSwitches(sw({ family: "rupavacara", jati: "akusala" }))).toBeNull();
  });

  it("arupavacara: jati + base addresses 70..81", () => {
    const a = (jati: any, b: any) => resolveCittaFromSwitches(sw({ family: "arupavacara", jati, arupaBase: b }))!.id;
    expect(a("kusala", 1)).toBe(70);
    expect(a("kusala", 2)).toBe(71);
    expect(a("vipaka", 4)).toBe(77);
    expect(a("kiriya", 4)).toBe(81);
    expect(resolveCittaFromSwitches(sw({ family: "arupavacara", jati: "akusala" }))).toBeNull();
  });

  it("lokuttara (121): jati + magga + jhana stage -> 20 kusala (82..101) + 20 vipaka (102..121)", () => {
    const l = (jati: any, m: any, j: any) =>
      resolveCittaFromSwitches(sw({ family: "lokuttara", jati, maggaStage: m, jhanaStage: j }), 121)!.id;
    expect(l("kusala", 1, 1)).toBe(82);
    expect(l("kusala", 2, 3)).toBe(89); // 82 + 5*(2-1) + (3-1)
    expect(l("kusala", 4, 5)).toBe(101);
    expect(l("vipaka", 1, 1)).toBe(102);
    expect(l("vipaka", 4, 5)).toBe(121);
    // default mode is 121
    expect(resolveCittaFromSwitches(sw({ family: "lokuttara", jati: "kusala", maggaStage: 3, jhanaStage: 2 }))!.id).toBe(93);
    // an undefined jhanaStage is treated as stage 1
    const noJhana = { ...sw({ family: "lokuttara", jati: "kusala", maggaStage: 3 }), jhanaStage: undefined } as any;
    expect(resolveCittaFromSwitches(noJhana, 121)!.id).toBe(92);
    expect(resolveCittaFromSwitches(sw({ family: "lokuttara", jati: "akusala" }), 121)).toBeNull();
  });

  it("lokuttara (89): ignores the jhana stage; 4 kusala magga (82..85) + 4 vipaka phala (86..89)", () => {
    const l = (jati: any, m: any, j: any = 1) =>
      resolveCittaFromSwitches(sw({ family: "lokuttara", jati, maggaStage: m, jhanaStage: j }), 89)!.id;
    expect(l("kusala", 1)).toBe(82);
    expect(l("kusala", 4, 5)).toBe(85);
    expect(l("vipaka", 1)).toBe(86);
    expect(l("vipaka", 4, 3)).toBe(89);
    expect(resolveCittaFromSwitches(sw({ family: "lokuttara", jati: "akusala" }), 89)).toBeNull();
  });

  it("unknown family -> null", () => {
    expect(resolveCittaFromSwitches({ ...sw({}), family: "bogus" } as any)).toBeNull();
  });

  it("89-mode and 121-mode pools both resolve non-lokuttara families to the same citta", () => {
    const s = sw({ family: "kamasobhana", jati: "kiriya", bitVedana: 0, bitCognitive: 1, bitSankhara: 0 });
    expect(resolveCittaFromSwitches(s, 89)!.id).toBe(52);
    expect(resolveCittaFromSwitches(s, 121)!.id).toBe(52);
  });
});

describe("engine: getSynthesizableCittas", () => {
  it("no filter / 'all' -> a copy of the whole pool (121 by default, 89 on request)", () => {
    const all = getSynthesizableCittas();
    expect(all).toHaveLength(121);
    expect(all).not.toBe(CANONICAL_CITTAS_121);
    all.pop();
    expect(CANONICAL_CITTAS_121).toHaveLength(121);
    expect(getSynthesizableCittas("all", 89)).toHaveLength(89);
    expect(getSynthesizableCittas(undefined, 89)).toHaveLength(89);
  });
  it("family sizes: 8+2+2+18+24+15+12 non-lokuttara, lokuttara 8 (89) or 40 (121)", () => {
    const n = (f: any, m?: 89 | 121) => getSynthesizableCittas(f, m).length;
    expect([n("lobha"), n("dosa"), n("moha"), n("ahetuka"), n("kamasobhana"), n("rupavacara"), n("arupavacara")]).toEqual([
      8, 2, 2, 18, 24, 15, 12,
    ]);
    expect(n("lokuttara", 89)).toBe(8);
    expect(n("lokuttara", 121)).toBe(40);
    expect(n("lokuttara")).toBe(40);
  });
  it("the filtered pool contains only that family", () => {
    expect(getSynthesizableCittas("dosa").map((c) => c.id)).toEqual([9, 10]);
  });
});

describe("engine: pickNextBinaryChallenge", () => {
  const fresh = createInitialProgress();
  const withAttempts = (n: number, o: Partial<MnemonicProgressState> = {}): MnemonicProgressState => ({
    ...fresh,
    totalAttempts: n,
    ...o,
  });

  it("an empty pool falls back to the first canonical citta", () => {
    expect(pickNextBinaryChallenge(fresh, "bogus" as any).id).toBe(1);
  });

  it("fresh state: all scores equal -> cycle by totalAttempts % pool size (lobha: ids 1..8)", () => {
    expect(pickNextBinaryChallenge(withAttempts(0), "lobha").id).toBe(1);
    expect(pickNextBinaryChallenge(withAttempts(3), "lobha").id).toBe(4);
    expect(pickNextBinaryChallenge(withAttempts(10), "lobha").id).toBe(3); // 10 % 8 = 2 -> id 3
  });

  it("with a current citta: returns the next one in the cycle and wraps around", () => {
    expect(pickNextBinaryChallenge(withAttempts(0), "lobha", 1).id).toBe(2);
    expect(pickNextBinaryChallenge(withAttempts(0), "lobha", 7).id).toBe(8);
    expect(pickNextBinaryChallenge(withAttempts(0), "lobha", 8).id).toBe(1);
  });

  it("a current id outside the pool is ignored (index by attempts)", () => {
    // lobha pool ids 1..8, attempts 2 -> id 3
    expect(pickNextBinaryChallenge(withAttempts(2), "lobha", 100).id).toBe(3);
  });

  it("least-mastered first: all mastered except one -> that one is served; next is the lowest id", () => {
    const m: Record<string, number> = {};
    for (const i of [1, 2, 3, 4, 6, 7, 8]) m[`citta:${i}`] = 1;
    const p = withAttempts(0, { masteredByLevel: { 1: m, 2: {}, 3: {} } });
    // sorted by (score, id): [5, 1, 2, 3, 4, 6, 7, 8]; single lowest -> whole sorted list is the cycle
    expect(pickNextBinaryChallenge(p, "lobha").id).toBe(5);
    expect(pickNextBinaryChallenge(p, "lobha", 5).id).toBe(1);
    for (const id of [1, 2, 3, 4, 6, 7, 8]) expect(pickNextBinaryChallenge(p, "lobha", id).id).toBe(5);
  });

  it("only the lowest-score tier is cycled when it has more than one member", () => {
    const p = withAttempts(0, { masteredByLevel: { 1: { "citta:1": 2, "citta:2": 1 }, 2: {}, 3: {} } });
    // ids 3..8 have score 0 -> pool [3..8]
    expect(pickNextBinaryChallenge(p, "lobha").id).toBe(3);
    expect(pickNextBinaryChallenge(p, "lobha", 8).id).toBe(3);
    expect(pickNextBinaryChallenge(p, "lobha", 4).id).toBe(5);
  });

  it("is level aware: level 2 progress ranks by the level-2 map", () => {
    const p = withAttempts(0, { level: 2, masteredByLevel: { 1: {}, 2: { "citta:1": 3 }, 3: {} } });
    expect(pickNextBinaryChallenge(p, "lobha").id).toBe(2); // id 1 is mastered at level 2 -> skipped
    expect(pickNextBinaryChallenge({ ...p, level: 1 }, "lobha").id).toBe(1);
  });

  it("missed queue resurfaces after an odd number of attempts, skipping non-citta keys and the current one", () => {
    const q = ["nary:cet:1", "citta:3", "citta:5"];
    const p = withAttempts(1, { missedQueue: q });
    expect(pickNextBinaryChallenge(p, "lobha").id).toBe(3); // first citta key
    expect(pickNextBinaryChallenge(p, "lobha", 3).id).toBe(5); // 3 is the current: skip to 5
  });

  it("missed queue is ignored after an even number of attempts", () => {
    const p = withAttempts(2, { missedQueue: ["citta:7"] });
    expect(pickNextBinaryChallenge(p, "lobha").id).toBe(3); // 2 % 8 -> id 3, not 7
  });

  it("missed keys outside the filtered pool are skipped (falls through to the cycle)", () => {
    // pool dosa = [9, 10]; attempts 1 -> 1 % 2 = 1 -> id 10
    const p = withAttempts(1, { missedQueue: ["citta:3"] });
    expect(pickNextBinaryChallenge(p, "dosa").id).toBe(10);
  });

  it("a missed queue whose only entry is the current citta falls through to the cycle", () => {
    const p = withAttempts(1, { missedQueue: ["citta:4"] });
    // current 4 is skipped; cycle from current 4 in lobha -> 5
    expect(pickNextBinaryChallenge(p, "lobha", 4).id).toBe(5);
  });

  it("mode 89 vs 121 uses different lokuttara pools", () => {
    expect(pickNextBinaryChallenge(withAttempts(0), "lokuttara", undefined, 89).id).toBe(82);
    // 121 pool: ids 82..121; attempts 5 -> index 5 -> id 87
    expect(pickNextBinaryChallenge(withAttempts(5), "lokuttara", undefined, 121).id).toBe(87);
    expect(pickNextBinaryChallenge(withAttempts(5), "lokuttara").id).toBe(87);
  });

  it("'all' filter serves from the whole pool", () => {
    expect(pickNextBinaryChallenge(withAttempts(0), "all").id).toBe(1);
    expect(pickNextBinaryChallenge(withAttempts(120), "all").id).toBe(121);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("engine: getCetasikaElementBySubId", () => {
  it("returns the cetasika element for a valid id", () => {
    const e = getCetasikaElementBySubId(12)!;
    expect(e.paramattha).toBe("cetasika");
    expect(e.subId).toBe(12);
    expect(e.pali).toBe("Pīti");
    expect(getCetasikaElementBySubId(1)!.pali).toBe("Phassa");
  });
  it("unknown id -> undefined", () => {
    expect(getCetasikaElementBySubId(999)).toBeUndefined();
  });
});

describe("engine: detectOntologicalCollisions (one rule at a time)", () => {
  it("empty selection -> no collisions", () => {
    expect(detectOntologicalCollisions(setOf())).toEqual([]);
  });

  it("1. akusala (14..27) with sobhana (28..52)", () => {
    expect(ids(detectOntologicalCollisions(setOf(14, 28)))).toEqual(["akusala_sobhana"]);
    expect(ids(detectOntologicalCollisions(setOf(27, 52)))).toEqual(["akusala_sobhana"]);
    // sobhana alone / akusala alone are fine
    expect(detectOntologicalCollisions(setOf(28, 52))).toEqual([]);
    expect(detectOntologicalCollisions(setOf(14, 17))).toEqual([]);
    // 13 and 53 are outside both ranges
    expect(detectOntologicalCollisions(setOf(13, 28))).toEqual([]);
  });

  it("2. ditthi (19) x mana (20)", () => {
    expect(ids(detectOntologicalCollisions(setOf(19, 20)))).toEqual(["ditthi_mana"]);
    expect(detectOntologicalCollisions(setOf(19))).toEqual([]);
    expect(detectOntologicalCollisions(setOf(20))).toEqual([]);
  });

  it("3. lobha-trika (18..20) x dosa-catukka (21..24)", () => {
    expect(ids(detectOntologicalCollisions(setOf(18, 21)))).toEqual(["lobha_dosa"]);
    expect(ids(detectOntologicalCollisions(setOf(20, 24)))).toEqual(["lobha_dosa"]);
    expect(detectOntologicalCollisions(setOf(21, 22))).toEqual([]);
    expect(detectOntologicalCollisions(setOf(18, 19))).toEqual([]);
  });

  it("4. adhimokkha (10) x vicikiccha (27)", () => {
    expect(ids(detectOntologicalCollisions(setOf(10, 27)))).toEqual(["adhimokkha_vicikiccha"]);
    expect(detectOntologicalCollisions(setOf(10))).toEqual([]);
    expect(detectOntologicalCollisions(setOf(27))).toEqual([]);
  });

  it("5. piti (12) with dosa-catukka or vicikiccha, with no target", () => {
    expect(ids(detectOntologicalCollisions(setOf(12, 21)))).toEqual(["piti_feeling"]);
    expect(ids(detectOntologicalCollisions(setOf(12, 24)))).toEqual(["piti_feeling"]);
    expect(ids(detectOntologicalCollisions(setOf(12, 27)))).toEqual(["piti_feeling"]);
    expect(detectOntologicalCollisions(setOf(12))).toEqual([]); // no target -> nothing forbids it
    expect(detectOntologicalCollisions(setOf(21))).toEqual([]);
  });

  it("5. piti (12) against a target citta", () => {
    // Lobha #5 (upekkha): 12 is neither fixed nor optional -> forbidden
    expect(ids(detectOntologicalCollisions(setOf(12), cit(5)))).toEqual(["piti_feeling"]);
    // Lobha #1 (somanassa): 12 is fixed -> allowed
    expect(detectOntologicalCollisions(setOf(12), cit(1))).toEqual([]);
    // custom target with 12 only optional -> allowed too
    const optional12 = { ...cit(5), fixedCetasikas: [1], optionalCetasikas: [12] };
    expect(detectOntologicalCollisions(setOf(12), optional12)).toEqual([]);
  });

  it("6. thina/middha (25,26) in an asankharika target", () => {
    // Lobha #1 is asankharika (bitSankhara === 1)
    expect(ids(detectOntologicalCollisions(setOf(25, 26), cit(1)))).toEqual(["thina_asankharika"]);
    // Lobha #2 is sasankharika with 25/26 optional -> fine
    expect(detectOntologicalCollisions(setOf(25, 26), cit(2))).toEqual([]);
    // Dosa #9 asankharika -> collision; Dosa #10 sasankharika (optional 25/26) -> fine
    expect(ids(detectOntologicalCollisions(setOf(25, 26), cit(9)))).toEqual(["thina_asankharika"]);
    expect(detectOntologicalCollisions(setOf(25, 26), cit(10))).toEqual([]);
    // no target -> rule 6 cannot fire
    expect(detectOntologicalCollisions(setOf(25, 26))).toEqual([]);
  });

  it("6. sasankharika target that does not admit thina at all also collides; fixed 25 rescues it", () => {
    const noThina = { ...cit(2), optionalCetasikas: [] as number[] };
    expect(ids(detectOntologicalCollisions(setOf(25, 26), noThina))).toEqual(["thina_asankharika"]);
    const fixedThina = { ...cit(2), optionalCetasikas: [] as number[], fixedCetasikas: [25] };
    expect(detectOntologicalCollisions(setOf(25, 26), fixedThina)).toEqual([]);
  });

  it("7. issa/macchariya/kukkucca together outside a dosa citta", () => {
    expect(ids(detectOntologicalCollisions(setOf(22, 23)))).toEqual(["dosa_secondaries"]);
    expect(ids(detectOntologicalCollisions(setOf(22, 23, 24), cit(1)))).toEqual(["dosa_secondaries"]);
    expect(detectOntologicalCollisions(setOf(22))).toEqual([]);
    // inside a dosa citta (Saṅgaha-naya mode) they are tolerated
    expect(detectOntologicalCollisions(setOf(22, 23), cit(10))).toEqual([]);
  });

  it("8. karuna (50) / muditā (51) when the target forbids appamaññā", () => {
    // no target: needs both
    expect(ids(detectOntologicalCollisions(setOf(50, 51)))).toEqual(["karuna_mudita"]);
    expect(detectOntologicalCollisions(setOf(50))).toEqual([]);
    // target Lobha #5 does not admit 50 -> a single one already collides
    expect(ids(detectOntologicalCollisions(setOf(50), cit(5)))).toEqual(["karuna_mudita"]);
    // target kamasobhana #31 admits appamañña (optional 47..51) -> fine, even with both
    expect(detectOntologicalCollisions(setOf(50), cit(31))).toEqual([]);
    expect(detectOntologicalCollisions(setOf(50, 51), cit(31))).toEqual([]);
    // lokuttara #82 has no optional cetasikas -> collision
    expect(ids(detectOntologicalCollisions(setOf(51), cit(82)))).toEqual(["karuna_mudita"]);
    // no appamaññā selected -> nothing even with a restrictive target
    expect(detectOntologicalCollisions(setOf(), cit(82))).toEqual([]);
  });

  it("9. thina (25) and middha (26) must stay together", () => {
    expect(ids(detectOntologicalCollisions(setOf(25)))).toEqual(["thina_pair_split"]);
    expect(ids(detectOntologicalCollisions(setOf(26)))).toEqual(["thina_pair_split"]);
    expect(detectOntologicalCollisions(setOf(25, 26))).toEqual([]);
  });

  it("several rules at once are reported in rule order", () => {
    // 19+20 (ditthi x mana), 21 (lobha x dosa), 28 (akusala x sobhana)
    expect(ids(detectOntologicalCollisions(setOf(19, 20, 21, 28)))).toEqual([
      "akusala_sobhana",
      "ditthi_mana",
      "lobha_dosa",
    ]);
    // 25 alone on Lobha #1: thina_asankharika then thina_pair_split
    expect(ids(detectOntologicalCollisions(setOf(25), cit(1)))).toEqual(["thina_asankharika", "thina_pair_split"]);
  });
});

describe("engine: evaluateChemicalSynthesis", () => {
  it("exact fixed set of Lobha #1 -> valid, exact fixed and exact full (no optionals exist)", () => {
    const r = evaluateChemicalSynthesis(cit(1), new Set(range(1, 19)));
    expect(r.isExactFixedMatch).toBe(true);
    expect(r.isExactFullSangahaMatch).toBe(true);
    expect(r.isValidConfiguration).toBe(true);
    expect(r.collisions).toEqual([]);
    expect(r.missingFixed).toEqual([]);
    expect(r.extraForbidden).toEqual([]);
    expect(r.selectedOptional).toEqual([]);
    expect(r.missingOptional).toEqual([]);
    expect(r.simultaneousOptionalNote).toBe(false);
  });

  it("missing fixed element is reported with its identity and invalidates the configuration", () => {
    const r = evaluateChemicalSynthesis(cit(1), new Set(range(1, 19).filter((i) => i !== 5)));
    expect(r.missingFixed.map((e) => e.subId)).toEqual([5]);
    expect(r.missingFixed[0]!.pali).toBe("Ekaggatā");
    expect(r.isExactFixedMatch).toBe(false);
    expect(r.isExactFullSangahaMatch).toBe(false);
    expect(r.isValidConfiguration).toBe(false);
  });

  it("an element outside the allowed set is reported as forbidden and collides (akusala x sobhana)", () => {
    const r = evaluateChemicalSynthesis(cit(1), new Set([...range(1, 19), 28]));
    expect(r.extraForbidden.map((e) => e.subId)).toEqual([28]);
    expect(ids(r.collisions)).toEqual(["akusala_sobhana"]);
    expect(r.isValidConfiguration).toBe(false);
    expect(r.isExactFixedMatch).toBe(false);
  });

  it("optional elements: Lobha #2 admits 25/26 (thina-middha)", () => {
    const fixed = range(1, 19);
    const onlyFixed = evaluateChemicalSynthesis(cit(2), new Set(fixed));
    expect(onlyFixed.isExactFixedMatch).toBe(true);
    expect(onlyFixed.isExactFullSangahaMatch).toBe(false);
    expect(onlyFixed.missingOptional.map((e) => e.subId)).toEqual([25, 26]);
    expect(onlyFixed.selectedOptional).toEqual([]);
    expect(onlyFixed.isValidConfiguration).toBe(true);

    const full = evaluateChemicalSynthesis(cit(2), new Set([...fixed, 25, 26]));
    expect(full.isExactFixedMatch).toBe(false); // optionals selected
    expect(full.isExactFullSangahaMatch).toBe(true);
    expect(full.selectedOptional.map((e) => e.subId)).toEqual([25, 26]);
    expect(full.missingOptional).toEqual([]);
    expect(full.isValidConfiguration).toBe(true);
  });

  it("splitting thina from middha invalidates the configuration even though both are allowed", () => {
    const r = evaluateChemicalSynthesis(cit(2), new Set([...range(1, 19), 25]));
    expect(ids(r.collisions)).toEqual(["thina_pair_split"]);
    expect(r.extraForbidden).toEqual([]);
    expect(r.missingFixed).toEqual([]);
    expect(r.isValidConfiguration).toBe(false);
    // selecting only 26 is symmetric
    const r2 = evaluateChemicalSynthesis(cit(2), new Set([...range(1, 19), 26]));
    expect(r2.isValidConfiguration).toBe(false);
  });

  it("simultaneousOptionalNote: two dosa secondaries in a dosa citta (valid, but flagged)", () => {
    const fixed = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17, 21];
    const two = evaluateChemicalSynthesis(cit(10), new Set([...fixed, 22, 23]));
    expect(two.isValidConfiguration).toBe(true);
    expect(two.simultaneousOptionalNote).toBe(true);
    const one = evaluateChemicalSynthesis(cit(10), new Set([...fixed, 22]));
    expect(one.simultaneousOptionalNote).toBe(false);
  });

  it("simultaneousOptionalNote: karuna+mudita together in a kiriya citta; virati counted only in kama bhumi", () => {
    const f47 = cit(47).fixedCetasikas;
    const both = evaluateChemicalSynthesis(cit(47), new Set([...f47, 50, 51]));
    expect(both.isValidConfiguration).toBe(true); // target admits appamañña
    expect(both.simultaneousOptionalNote).toBe(true); // appaCount = 2 > 1
    const single = evaluateChemicalSynthesis(cit(47), new Set([...f47, 50]));
    expect(single.simultaneousOptionalNote).toBe(false); // 1

    // kama sobhana #31: appamañña (50) + one virati (47) = 1 + 1 > 1
    const f31 = cit(31).fixedCetasikas;
    const mix = evaluateChemicalSynthesis(cit(31), new Set([...f31, 47, 50]));
    expect(mix.simultaneousOptionalNote).toBe(true);
    // two viratis only: appa 0 + virati 2 > 1
    const vir = evaluateChemicalSynthesis(cit(31), new Set([...f31, 47, 48]));
    expect(vir.simultaneousOptionalNote).toBe(true);
    // a single virati: 0 + 1 -> false
    expect(evaluateChemicalSynthesis(cit(31), new Set([...f31, 47])).simultaneousOptionalNote).toBe(false);

    // rupavacara (non-kama): selected viratis are forbidden but do not count towards the note
    const f55 = cit(55).fixedCetasikas;
    const rupa = evaluateChemicalSynthesis(cit(55), new Set([...f55, 47, 48]));
    expect(rupa.extraForbidden.map((e) => e.subId)).toEqual([47, 48]);
    expect(rupa.simultaneousOptionalNote).toBe(false);
  });

  it("elements unknown to the periodic table are silently left out of the reports (custom citta)", () => {
    const custom = { ...cit(1), fixedCetasikas: [1, 999], optionalCetasikas: [998] };
    const r = evaluateChemicalSynthesis(custom, new Set([888]));
    // fixed 1 is missing (known element); fixed 999 is missing but has no element
    expect(r.missingFixed.map((e) => e.subId)).toEqual([1]);
    // 888 is not allowed but has no element -> not reported
    expect(r.extraForbidden).toEqual([]);
    // optional 998 has no element -> in neither list
    expect(r.selectedOptional).toEqual([]);
    expect(r.missingOptional).toEqual([]);
    // optional 998 selected: still no element -> still not listed
    const r2 = evaluateChemicalSynthesis(custom, new Set([998]));
    expect(r2.selectedOptional).toEqual([]);
  });
});

describe("engine: pickNextPeriodicChallenge", () => {
  const ORDER = [1, 2, 3, 5, 8, 9, 10, 11, 12, 13, 18, 27, 29, 30, 31, 33, 35, 39, 47, 55, 56, 57, 58, 59, 70, 82, 86];
  const fresh = createInitialProgress();
  const snapshot = [...CHEMICAL_CHALLENGE_CITTA_IDS];

  afterEach(() => {
    CHEMICAL_CHALLENGE_CITTA_IDS.splice(0, CHEMICAL_CHALLENGE_CITTA_IDS.length, ...snapshot);
  });

  it("curated list is the documented 27 archetypes", () => {
    expect([...CHEMICAL_CHALLENGE_CITTA_IDS]).toEqual(ORDER);
  });

  it("fresh state cycles by attempts over the curated list", () => {
    expect(pickNextPeriodicChallenge(fresh).id).toBe(1);
    expect(pickNextPeriodicChallenge({ ...fresh, totalAttempts: 5 }).id).toBe(9); // ORDER[5]
    expect(pickNextPeriodicChallenge({ ...fresh, totalAttempts: 27 }).id).toBe(1); // wraps
  });

  it("with a current citta: next in cycle and wrap-around", () => {
    expect(pickNextPeriodicChallenge(fresh, 13).id).toBe(18);
    expect(pickNextPeriodicChallenge(fresh, 86).id).toBe(1);
  });

  it("a current id outside the curated pool is ignored", () => {
    expect(pickNextPeriodicChallenge({ ...fresh, totalAttempts: 3 }, 4).id).toBe(5);
  });

  it("serves the least-mastered tier first (score ascending, then id)", () => {
    const mastered: Record<string, number> = {};
    for (const id of ORDER) if (id !== 18) mastered[`chem:${id}`] = 1;
    const p = { ...fresh, masteredPeriodic: mastered };
    expect(pickNextPeriodicChallenge(p).id).toBe(18); // sole lowest
    expect(pickNextPeriodicChallenge(p, 18).id).toBe(1); // sorted[1]
    // two tiers: ids 1 and 2 are at score 0, the rest at 2 -> cycle only inside {1,2}
    const m2: Record<string, number> = {};
    for (const id of ORDER) if (id > 2) m2[`chem:${id}`] = 2;
    const p2 = { ...fresh, masteredPeriodic: m2 };
    expect(pickNextPeriodicChallenge(p2).id).toBe(1);
    expect(pickNextPeriodicChallenge(p2, 1).id).toBe(2);
    expect(pickNextPeriodicChallenge(p2, 2).id).toBe(1);
  });

  it("score ordering across several tiers uses the lowest score first", () => {
    const m: Record<string, number> = {};
    for (const id of ORDER) m[`chem:${id}`] = 3;
    m["chem:55"] = 1;
    m["chem:56"] = 2;
    expect(pickNextPeriodicChallenge({ ...fresh, masteredPeriodic: m }).id).toBe(55);
  });

  it("empty curated list -> falls back to the first 89-pool citta", () => {
    CHEMICAL_CHALLENGE_CITTA_IDS.splice(0, CHEMICAL_CHALLENGE_CITTA_IDS.length);
    expect(pickNextPeriodicChallenge(fresh).id).toBe(CANONICAL_CITTAS_89[0]!.id);
  });

  it("curated ids that do not exist in the 89 pool are dropped", () => {
    CHEMICAL_CHALLENGE_CITTA_IDS.splice(0, CHEMICAL_CHALLENGE_CITTA_IDS.length, 5, 9999, 9);
    expect(pickNextPeriodicChallenge(fresh).id).toBe(5);
    expect(pickNextPeriodicChallenge(fresh, 5).id).toBe(9);
    expect(pickNextPeriodicChallenge(fresh, 9).id).toBe(5);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("engine: N-ary chapters", () => {
  const fresh = createInitialProgress();

  it("getNaryItemsForChapter returns the chapter's data set (sizes 97/73/43/96/84/196/72/106)", () => {
    const sizes = ([2, 3, 4, 5, 6, 7, 8, 9] as const).map((c) => getNaryItemsForChapter(c).length);
    expect(sizes).toEqual([97, 73, 43, 96, 84, 196, 72, 106]);
    expect(getNaryItemsForChapter(4)).toBe(CHAPTER_4_ITEMS);
    expect(getNaryItemsForChapter(2).every((i) => i.chapter === 2)).toBe(true);
  });

  it("chapter 1 (or any chapter without n-ary data) yields no items", () => {
    expect(getNaryItemsForChapter(1)).toEqual([]);
    expect(getNaryItemsForChapter(1, "x")).toEqual([]);
  });

  it("submatrix filtering: 'all'/undefined keep everything; a known id filters; unknown id falls back to all", () => {
    expect(getNaryItemsForChapter(2, "all")).toBe(CHAPTER_2_ITEMS);
    expect(getNaryItemsForChapter(2, undefined)).toBe(CHAPTER_2_ITEMS);
    const sampayoga = getNaryItemsForChapter(2, "sampayoga_52");
    expect(sampayoga).toHaveLength(52);
    expect(sampayoga.every((i) => i.submatrix === "sampayoga_52")).toBe(true);
    expect(getNaryItemsForChapter(2, "sangaha_33")).toHaveLength(33);
    expect(getNaryItemsForChapter(2, "does_not_exist")).toBe(CHAPTER_2_ITEMS);
    expect(getNaryItemsForChapter(9, "kammatthana_details")).toHaveLength(23);
  });

  describe("items without a submatrix are matched by primaryGroup", () => {
    const extra = {
      id: "test:nogroup",
      chapter: 9 as const,
      asRef: "x",
      code: "x",
      pali: "x",
      name: { pt: "x", en: "x", es: "x" },
      formulaNote: { pt: "x", en: "x", es: "x" },
      primaryGroup: "zz_group",
      switches: {},
    };
    afterEach(() => {
      const idx = (CHAPTER_9_ITEMS as any[]).indexOf(extra);
      if (idx >= 0) (CHAPTER_9_ITEMS as any[]).splice(idx, 1);
    });
    it("matches by primaryGroup when submatrix is absent", () => {
      (CHAPTER_9_ITEMS as any[]).push(extra);
      expect(getNaryItemsForChapter(9, "zz_group")).toEqual([extra]);
      // and the real items still do not match that group
      expect(getNaryItemsForChapter(9, "samatha_40")).toHaveLength(40);
    });
  });

  describe("pickNextNaryChapterChallenge", () => {
    it("chapter without items falls back to the first chapter-2 item", () => {
      expect(pickNextNaryChapterChallenge(1, fresh).id).toBe("cet:1");
    });

    it("fresh state: cycles in id order (localeCompare) by attempts", () => {
      // sampayoga_52 ids sorted: cet:1, cet:10, cet:11, cet:12 ...
      expect(pickNextNaryChapterChallenge(2, fresh, undefined, "sampayoga_52").id).toBe("cet:1");
      expect(pickNextNaryChapterChallenge(2, { ...fresh, totalAttempts: 2 }, undefined, "sampayoga_52").id).toBe("cet:11");
    });

    it("current item -> next in sorted cycle; last wraps to first", () => {
      expect(pickNextNaryChapterChallenge(2, fresh, "cet:1", "sampayoga_52").id).toBe("cet:10");
      expect(pickNextNaryChapterChallenge(2, fresh, "cet:9", "sampayoga_52").id).toBe("cet:1");
    });

    it("current item outside the pool is ignored (index by attempts)", () => {
      expect(pickNextNaryChapterChallenge(2, { ...fresh, totalAttempts: 1 }, "nope", "sampayoga_52").id).toBe("cet:10");
    });

    it("serves the least-mastered tier (per level); single lowest -> served then sorted order", () => {
      const m: Record<string, number> = {};
      for (const it of getNaryItemsForChapter(2, "sampayoga_52")) if (it.id !== "cet:52") m[`nary:${it.id}`] = 1;
      const p: MnemonicProgressState = { ...fresh, masteredByLevel: { 1: m, 2: {}, 3: {} } };
      expect(pickNextNaryChapterChallenge(2, p, undefined, "sampayoga_52").id).toBe("cet:52");
      expect(pickNextNaryChapterChallenge(2, p, "cet:52", "sampayoga_52").id).toBe("cet:1");
      // at level 2 nothing is mastered -> back to the plain cycle
      expect(pickNextNaryChapterChallenge(2, { ...p, level: 2 }, undefined, "sampayoga_52").id).toBe("cet:1");
    });

    it("lowest tier with several members is cycled alone", () => {
      const p: MnemonicProgressState = {
        ...fresh,
        masteredByLevel: { 1: { "nary:cet:1": 1, "nary:cet:10": 1 }, 2: {}, 3: {} },
      };
      expect(pickNextNaryChapterChallenge(2, p, undefined, "sampayoga_52").id).toBe("cet:11");
    });

    it("missed queue: odd attempts resurface 'nary:' keys, skipping others and the current item", () => {
      const q = ["citta:3", "nary:cet:7", "nary:cet:8"];
      const p = { ...fresh, totalAttempts: 1, missedQueue: q };
      expect(pickNextNaryChapterChallenge(2, p, undefined, "sampayoga_52").id).toBe("cet:7");
      expect(pickNextNaryChapterChallenge(2, p, "cet:7", "sampayoga_52").id).toBe("cet:8");
    });

    it("missed queue is ignored for even attempts and for items outside the submatrix", () => {
      const even = { ...fresh, totalAttempts: 2, missedQueue: ["nary:cet:7"] };
      expect(pickNextNaryChapterChallenge(2, even, undefined, "sampayoga_52").id).toBe("cet:11");
      // 'cet:7' is not in sangaha_33; falls through to the plain cycle (1 % 33 -> sorted[1])
      const odd = { ...fresh, totalAttempts: 1, missedQueue: ["nary:cet:7"] };
      const picked = pickNextNaryChapterChallenge(2, odd, undefined, "sangaha_33");
      expect(picked.submatrix).toBe("sangaha_33");
      expect(picked.id).not.toBe("cet:7");
    });

    it("works for other chapters (chapter 9: first sorted id is kam:ari:1)", () => {
      expect(pickNextNaryChapterChallenge(9, fresh).id).toBe("kam:ari:1");
      expect(pickNextNaryChapterChallenge(9, fresh, "kam:ari:1").id).toBe("kam:ari:2");
    });
  });

  describe("buildReverseChoices", () => {
    type T = { id: string; g: string };
    const pool: T[] = [
      { id: "a1", g: "A" }, { id: "a2", g: "A" }, { id: "a3", g: "A" },
      { id: "b1", g: "B" }, { id: "b2", g: "B" }, { id: "b3", g: "B" },
    ];
    const getId = (x: T) => x.id;
    const sim = (c: T, t: T) => (c.g === t.g ? 1 : 0);
    // independent reference implementation of the documented 32-bit FNV-1a used for tie-breaking
    const fnv = (s: string): number => {
      let h = 2166136261;
      for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return h >>> 0;
    };

    it("contains the target plus the most similar distractors, never duplicating the target", () => {
      const out = buildReverseChoices(pool[0]!, pool, 3, getId, sim, 1);
      expect(out).toHaveLength(3);
      expect(out.map(getId)).toContain("a1");
      // the two distractors are the two other A items (highest similarity)
      expect(out.map(getId).sort()).toEqual(["a1", "a2", "a3"]);
    });

    it("order and distractor choice follow FNV-1a hashes with the seed (derived independently)", () => {
      for (const seed of [0, 1, 7, 12345]) {
        const target = pool[3]!; // b1
        const ranked = pool
          .filter((x) => x.id !== "b1")
          .sort((a, b) => {
            const sa = sim(a, target);
            const sb = sim(b, target);
            if (sb !== sa) return sb - sa;
            return fnv(`${a.id}:${seed}`) - fnv(`${b.id}:${seed}`);
          });
        const chosen = [target, ...ranked.slice(0, 3)];
        const expected = chosen.sort((a, b) => fnv(`${a.id}:pos:${seed}`) - fnv(`${b.id}:pos:${seed}`)).map(getId);
        expect(buildReverseChoices(target, pool, 4, getId, sim, seed).map(getId)).toEqual(expected);
      }
    });

    it("is deterministic for the same seed", () => {
      const a = buildReverseChoices(pool[1]!, pool, 4, getId, sim, 5).map(getId);
      const b = buildReverseChoices(pool[1]!, pool, 4, getId, sim, 5).map(getId);
      expect(a).toEqual(b);
    });

    it("count <= 1 returns just the target; count larger than the pool returns everything", () => {
      expect(buildReverseChoices(pool[0]!, pool, 1, getId, sim, 3)).toEqual([pool[0]]);
      expect(buildReverseChoices(pool[0]!, pool, 0, getId, sim, 3)).toEqual([pool[0]]);
      expect(buildReverseChoices(pool[0]!, pool, 99, getId, sim, 3).map(getId).sort()).toEqual(
        ["a1", "a2", "a3", "b1", "b2", "b3"]
      );
    });

    it("a target absent from the pool is still included", () => {
      const ghost = { id: "zz", g: "A" };
      const out = buildReverseChoices(ghost, pool, 2, getId, sim, 1).map(getId);
      expect(out).toHaveLength(2);
      expect(out).toContain("zz");
    });
  });

  describe("default switch tables", () => {
    it("defaultNarySwitchesForChapter per chapter", () => {
      expect(defaultNarySwitchesForChapter(2)).toEqual({ lens: "sampayoga", group: "aññasamana", sub: "sabbacitta", slot: 1, yogita: "niyata", sampayoga: 121 });
      expect(defaultNarySwitchesForChapter(3)).toEqual({ category: "vedana", item: "somanassa", count: 62 });
      expect(defaultNarySwitchesForChapter(4)).toEqual({ door: "pancadvara", vara: "tadarammana", vithicittas: 14 });
      expect(defaultNarySwitchesForChapter(5)).toEqual({ tetrad: "bhumi_31", planeGroup: "apaya", slot: 1, lifespan: "unfixed" });
      expect(defaultNarySwitchesForChapter(6)).toEqual({ section: "rupa_28", heading: "mahabhuta", slot: 1, samutthana: "catusamutthana" });
      expect(defaultNarySwitchesForChapter(7)).toEqual({ compendium: "akusala_9", group: "asava", vatthuto: 3 });
      expect(defaultNarySwitchesForChapter(8)).toEqual({ method: "paticcasamuppada", psMode: "links12", slot: 1, addha: "atita", vatta: "kilesavatta" });
      expect(defaultNarySwitchesForChapter(9)).toEqual({ wing: "samatha_40", group: "kasina", slot: 1, reach: "jhana_5", nimitta: 3 });
    });

    it("chapter 1 (no n-ary table) uses the chapter-9 default branch", () => {
      expect(defaultNarySwitchesForChapter(1)).toEqual(defaultNarySwitchesForChapter(9));
    });

    it("defaultNarySwitchesForSubmatrix: a known submatrix returns a copy of its own defaults", () => {
      const sm = defaultNarySwitchesForSubmatrix(2, "sangaha_33");
      expect(sm).toEqual({ lens: "sangaha", sphere: "lokuttara", slot: 1, cetasikas: 36 });
      const meta = CANONICAL_SUBMATRICES.find((m) => m.id === "sangaha_33")!;
      expect(sm).not.toBe(meta.defaultSwitches); // defensive copy
      sm.slot = 99;
      expect(meta.defaultSwitches.slot).toBe(1);
    });

    it("'all', undefined, or an unknown / wrong-chapter submatrix fall back to the chapter default", () => {
      expect(defaultNarySwitchesForSubmatrix(3, "all")).toEqual({ category: "vedana", item: "somanassa", count: 62 });
      expect(defaultNarySwitchesForSubmatrix(3)).toEqual({ category: "vedana", item: "somanassa", count: 62 });
      expect(defaultNarySwitchesForSubmatrix(3, "nonexistent")).toEqual({ category: "vedana", item: "somanassa", count: 62 });
      // 'sangaha_33' belongs to chapter 2, not 3
      expect(defaultNarySwitchesForSubmatrix(3, "sangaha_33")).toEqual({ category: "vedana", item: "somanassa", count: 62 });
    });
  });

  describe("evaluateNaryChallenge", () => {
    const target = { switches: { a: 1, b: "x", c: 3 } } as any;
    it("all keys match (string/number equivalence) -> correct", () => {
      const r = evaluateNaryChallenge(target, { a: "1", b: "x", c: 3, extra: "ignored" });
      expect(r).toEqual({ isCorrect: true, matchedKeys: ["a", "b", "c"], mismatchedKeys: [] });
    });
    it("a wrong or missing key is reported as mismatched and fails the challenge", () => {
      const r = evaluateNaryChallenge(target, { a: 2, b: "x" });
      expect(r.isCorrect).toBe(false);
      expect(r.matchedKeys).toEqual(["b"]);
      expect(r.mismatchedKeys).toEqual(["a", "c"]);
    });
    it("an empty target is trivially correct", () => {
      expect(evaluateNaryChallenge({ switches: {} } as any, { z: 1 })).toEqual({ isCorrect: true, matchedKeys: [], mismatchedKeys: [] });
    });
    it("works on a real item (chapter 4 'vit:mahanta' against its own switches and a perturbed copy)", () => {
      const item = CHAPTER_4_ITEMS.find((i) => i.id === "vit:mahanta")!;
      expect(evaluateNaryChallenge(item, { ...item.switches }).isCorrect).toBe(true);
      const firstKey = Object.keys(item.switches)[0]!;
      const bad = { ...item.switches, [firstKey]: "__wrong__" };
      const r = evaluateNaryChallenge(item, bad);
      expect(r.isCorrect).toBe(false);
      expect(r.mismatchedKeys).toEqual([firstKey]);
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("engine: progress metrics", () => {
  describe("computeProgressMetric", () => {
    it("0 mastered or 0 total -> percent 0", () => {
      expect(computeProgressMetric(0, 10)).toEqual({ mastered: 0, total: 10, percent: 0 });
      expect(computeProgressMetric(5, 0)).toEqual({ mastered: 0, total: 0, percent: 0 });
    });
    it("full mastery -> exactly 100, over-mastery is clamped to the total", () => {
      expect(computeProgressMetric(10, 10)).toEqual({ mastered: 10, total: 10, percent: 100 });
      expect(computeProgressMetric(11, 10)).toEqual({ mastered: 10, total: 10, percent: 100 });
    });
    it("negative inputs are clamped to zero", () => {
      expect(computeProgressMetric(-3, 10)).toEqual({ mastered: 0, total: 10, percent: 0 });
      expect(computeProgressMetric(3, -10)).toEqual({ mastered: 0, total: 0, percent: 0 });
    });
    it("rounds to one decimal: 1/3 -> 33.3, 2/3 -> 66.7, 1/1000 -> 0.1", () => {
      expect(computeProgressMetric(1, 3).percent).toBe(33.3);
      expect(computeProgressMetric(2, 3).percent).toBe(66.7);
      expect(computeProgressMetric(1, 1000).percent).toBe(0.1);
    });
    it("never reports 0 below total mastery nor 100 below it (clamped to [0.1, 99.9])", () => {
      expect(computeProgressMetric(1, 100000).percent).toBe(0.1); // raw 0.0 -> 0.1
      expect(computeProgressMetric(99999, 100000).percent).toBe(99.9); // raw 100.0 -> 99.9
    });
  });

  const progress = (o: Partial<MnemonicProgressState>): MnemonicProgressState => ({ ...createInitialProgress(), ...o });

  describe("computeChapterProgress", () => {
    it("chapter 1 counts cittas with masteredBinary >= 1 in the chosen pool (4/121 -> 3.3, 4/89 -> 4.5)", () => {
      const p = progress({ masteredBinary: { "citta:1": 1, "citta:2": 3, "citta:3": 1, "citta:4": 1, "citta:5": 0 } });
      expect(computeChapterProgress(p, 1)).toEqual({ mastered: 4, total: 121, percent: 3.3 }); // 4/121 = 3.3057%
      expect(computeChapterProgress(p, 1, 121)).toEqual({ mastered: 4, total: 121, percent: 3.3 });
      expect(computeChapterProgress(p, 1, 89)).toEqual({ mastered: 4, total: 89, percent: 4.5 }); // 4/89 = 4.494%
    });
    it("other chapters count nary items (1/43 -> 2.3)", () => {
      const p = progress({ masteredBinary: { "nary:vit:mahanta": 2, "nary:vit:paritta": 0, "nary:unknown": 5 } });
      expect(computeChapterProgress(p, 4)).toEqual({ mastered: 1, total: 43, percent: 2.3 }); // 2.3256%
    });
    it("a fully mastered chapter is exactly 100%", () => {
      const m: Record<string, number> = {};
      for (const it of CHAPTER_4_ITEMS) m[`nary:${it.id}`] = 1;
      expect(computeChapterProgress(progress({ masteredBinary: m }), 4)).toEqual({ mastered: 43, total: 43, percent: 100 });
    });
  });

  describe("computeChapterProgressForLevel", () => {
    const p = progress({
      masteredByLevel: { 1: { "citta:1": 1 }, 2: { "citta:1": 1, "citta:2": 0, "nary:vit:mahanta": 1 }, 3: {} },
    });
    it("chapter 1 uses the per-level map (1/89 -> 1.1 at level 2)", () => {
      expect(computeChapterProgressForLevel(p, 1, 2, 89)).toEqual({ mastered: 1, total: 89, percent: 1.1 }); // 1.1236%
      expect(computeChapterProgressForLevel(p, 1, 2)).toEqual({ mastered: 1, total: 121, percent: 0.8 }); // 0.826%
      expect(computeChapterProgressForLevel(p, 1, 3)).toEqual({ mastered: 0, total: 121, percent: 0 });
    });
    it("other chapters use nary keys at that level", () => {
      expect(computeChapterProgressForLevel(p, 4, 2)).toEqual({ mastered: 1, total: 43, percent: 2.3 });
      expect(computeChapterProgressForLevel(p, 4, 1)).toEqual({ mastered: 0, total: 43, percent: 0 });
    });
  });

  describe("computeChapterScopeProgress", () => {
    const p = progress({ masteredBinary: { "citta:1": 1, "citta:2": 1, "citta:9": 1, "nary:cet:1": 1 } });
    it("chapter 1 scoped by family (lobha: 2/8 = 25%; dosa: 1/2 = 50%; all 121: 3/121 = 2.5%)", () => {
      expect(computeChapterScopeProgress(p, 1, "lobha")).toEqual({ mastered: 2, total: 8, percent: 25 });
      expect(computeChapterScopeProgress(p, 1, "dosa")).toEqual({ mastered: 1, total: 2, percent: 50 });
      expect(computeChapterScopeProgress(p, 1, "all", 121)).toEqual({ mastered: 3, total: 121, percent: 2.5 });
      expect(computeChapterScopeProgress(p, 1, "all", 89)).toEqual({ mastered: 3, total: 89, percent: 3.4 }); // 3.37%
    });
    it("other chapters scoped by submatrix (1/52 -> 1.9); unknown scope = whole chapter (1/97 -> 1)", () => {
      expect(computeChapterScopeProgress(p, 2, "sampayoga_52")).toEqual({ mastered: 1, total: 52, percent: 1.9 });
      expect(computeChapterScopeProgress(p, 2, "sangaha_33")).toEqual({ mastered: 0, total: 33, percent: 0 });
      expect(computeChapterScopeProgress(p, 2, "nonexistent")).toEqual({ mastered: 1, total: 97, percent: 1 });
      expect(computeChapterScopeProgress(p, 2, "all")).toEqual({ mastered: 1, total: 97, percent: 1 });
    });
  });

  describe("computePeriodicProgress", () => {
    it("periodic counts only curated ids with score >= 1 (2/27 -> 7.4)", () => {
      const p = progress({ masteredPeriodic: { "chem:1": 1, "chem:2": 0, "chem:3": 3, "chem:4": 9 } }); // 4 is not curated
      expect(computePeriodicProgress(p)).toEqual({ mastered: 2, total: 27, percent: 7.4 });
    });
  });

  describe("computeMnemonicProgressSummary", () => {
    it("pristine progress: all zero, totals 888 (121 + 767) + 27 = 915", () => {
      const s = computeMnemonicProgressSummary(createInitialProgress());
      expect(s.overall).toEqual({ mastered: 0, total: 915, percent: 0 });
      expect(s.naryGlobal).toEqual({ mastered: 0, total: 888, percent: 0 });
      expect(s.periodic).toEqual({ mastered: 0, total: 27, percent: 0 });
      expect(s.naryChaptersCompleted).toBe(0);
      expect(Object.keys(s.chapters)).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
      expect(s.chapters[7]).toEqual({ mastered: 0, total: 196, percent: 0 });
      expect(computeMnemonicProgressSummary(createInitialProgress(), 89).naryGlobal.total).toBe(856);
    });

    it("mixed progress without masteredByLevel: level 1 falls back to legacy masteredBinary", () => {
      const p = {
        ...createInitialProgress(),
        masteredByLevel: undefined,
        masteredBinary: { "citta:1": 1, "citta:2": 2, "citta:3": 0, "nary:cet:1": 1, "nary:vit:mahanta": 1 },
        masteredPeriodic: { "chem:1": 1, "chem:3": 3, "chem:2": 0 },
      } as MnemonicProgressState;
      const s = computeMnemonicProgressSummary(p);
      expect(s.chapters[1]).toEqual({ mastered: 2, total: 121, percent: 1.7 }); // 1.65%
      expect(s.chapters[2]).toEqual({ mastered: 1, total: 97, percent: 1 }); // 1.03%
      expect(s.chapters[4]).toEqual({ mastered: 1, total: 43, percent: 2.3 });
      expect(s.naryGlobal).toEqual({ mastered: 4, total: 888, percent: 0.5 }); // 0.45%
      expect(s.periodic).toEqual({ mastered: 2, total: 27, percent: 7.4 });
      expect(s.overall).toEqual({ mastered: 6, total: 915, percent: 0.7 }); // 6/915 = 0.656%
      expect(s.naryByLevel[1]).toEqual({ mastered: 4, total: 888, percent: 0.5 });
      expect(s.naryByLevel[2]).toEqual({ mastered: 0, total: 888, percent: 0 });
      expect(s.naryByLevel[3]).toEqual({ mastered: 0, total: 888, percent: 0 });
      expect(s.naryChaptersCompleted).toBe(0);
    });

    it("per-level maps drive naryByLevel when masteredByLevel exists; completed chapters are counted", () => {
      const all4: Record<string, number> = {};
      for (const it of CHAPTER_4_ITEMS) all4[`nary:${it.id}`] = 1;
      const p: MnemonicProgressState = {
        ...createInitialProgress(),
        masteredBinary: all4,
        masteredByLevel: { 1: {}, 2: { "citta:1": 1, "nary:cet:1": 1 }, 3: {} },
      };
      const s = computeMnemonicProgressSummary(p);
      expect(s.chapters[4]).toEqual({ mastered: 43, total: 43, percent: 100 });
      expect(s.naryChaptersCompleted).toBe(1);
      expect(s.naryGlobal.mastered).toBe(43);
      expect(s.naryByLevel[1]).toEqual({ mastered: 0, total: 888, percent: 0 });
      expect(s.naryByLevel[2]).toEqual({ mastered: 2, total: 888, percent: 0.2 }); // 0.225% -> 0.2
      expect(s.naryByLevel[3].mastered).toBe(0);
    });

    it("enumMode 89 shrinks the citta chapter total", () => {
      const s = computeMnemonicProgressSummary(createInitialProgress(), 89);
      expect(s.chapters[1].total).toBe(89);
      expect(s.overall.total).toBe(856 + 27);
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("engine: legacy states and corrupted counters in the pickers", () => {
  const legacy = (o: Partial<MnemonicProgressState> = {}): MnemonicProgressState =>
    ({ ...createInitialProgress(), missedQueue: undefined, ...o } as MnemonicProgressState);

  it("a state without a missedQueue behaves like an empty queue (binary and n-ary pickers)", () => {
    // odd attempts would trigger the resurfacing logic if a queue existed; with none, plain cycle: 1 % 8 -> id 2
    expect(pickNextBinaryChallenge(legacy({ totalAttempts: 1 }), "lobha").id).toBe(2);
    // sampayoga_52 sorted ids: cet:1, cet:10, ... ; 1 % 52 -> second element
    expect(pickNextNaryChapterChallenge(2, legacy({ totalAttempts: 1 }), undefined, "sampayoga_52").id).toBe("cet:10");
  });

  it("a negative attempt counter (corrupted storage) cannot index the pool: the first pool entry is served", () => {
    const m: Record<string, number> = { "citta:1": 1 };
    const p = { ...createInitialProgress(), totalAttempts: -3, masteredByLevel: { 1: m, 2: {}, 3: {} } } as MnemonicProgressState;
    // sorted lobha order starts at id 2 (id 1 is mastered); -3 % 7 = -3 -> no element -> pool[0] = id 1
    expect(pickNextBinaryChallenge(p, "lobha").id).toBe(1);

    const per = { ...createInitialProgress(), totalAttempts: -1, masteredPeriodic: { "chem:1": 1 } };
    // curated pool starts at id 1 (even though it is the most mastered, the fallback is pool[0])
    expect(pickNextPeriodicChallenge(per).id).toBe(1);

    const ny = {
      ...createInitialProgress(),
      totalAttempts: -5,
      masteredByLevel: { 1: { "nary:cet:1": 1 }, 2: {}, 3: {} },
    } as MnemonicProgressState;
    // sorted sampayoga_52 would start at cet:10; the fallback is the data order: cet:1
    expect(pickNextNaryChapterChallenge(2, ny, undefined, "sampayoga_52").id).toBe("cet:1");
  });

  it("a NaN attempt counter is handled the same way", () => {
    const p = { ...createInitialProgress(), totalAttempts: NaN };
    expect(pickNextBinaryChallenge(p, "dosa").id).toBe(9);
  });
});

describe("engine: a learner who answers every question right", () => {
  const right = (p: MnemonicProgressState, key: string) => recordMnemonicAttempt(p, "binary", key, true);

  it("meets every item once before any item comes back, whichever question comes first", () => {
    for (const start of [1, 40, 121]) {
      let p = createInitialProgress();
      let id = start;
      const seen = new Set<number>();
      while (!seen.has(id)) {
        seen.add(id);
        p = right(p, cittaProgressKey(id, 121));
        id = pickNextBinaryChallenge(p, "all", id).id;
      }
      expect(seen.size).toBe(121);
    }
    for (const chapter of [2, 5, 9] as const) {
      const items = getNaryItemsForChapter(chapter);
      let p = createInitialProgress();
      let id = items[3]!.id;
      const seen = new Set<string>();
      while (!seen.has(id)) {
        seen.add(id);
        p = right(p, naryProgressKey(id));
        id = pickNextNaryChapterChallenge(chapter, p, id).id;
      }
      expect(seen.size).toBe(items.length);
    }
    let p = createInitialProgress();
    let id = 9;
    const seen = new Set<number>();
    while (!seen.has(id)) {
      seen.add(id);
      p = recordMnemonicAttempt(p, "periodic", `chem:${id}`, true);
      id = pickNextPeriodicChallenge(p, id).id;
    }
    expect(seen.size).toBe(CHEMICAL_CHALLENGE_CITTA_IDS.length);
  });
});
